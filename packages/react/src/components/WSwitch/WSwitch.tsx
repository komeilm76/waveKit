/**
 * WSwitch — binary on/off control (`role="switch"`).
 *
 * - Tap/click or Space/Enter to toggle; on touch & mouse you can also *drag* the thumb.
 * - The thumb grows while pressed and settles with a spatial spring; colours use an effects
 *   spring (no overshoot): the Material 3 Expressive motion recipe.
 * - Optional subtle haptic tick on touch devices that support `navigator.vibrate`.
 * - Native forms (`name`): submits "on" only while on and enabled — like a checkbox, an off switch sends nothing.
 * - `glass` (or the site-wide setting): Liquid Glass. The track loses its outline and the handle is
 *   a white knob; while pressed or dragged it swells into a clear convex bubble the track colour
 *   refracts through (laid out at its swollen size and scaled down at rest, so it is drawn 1:1).
 * - `glassCurvature`: `convex` (default) is that dome, which magnifies; `concave` is a dish that
 *   shrinks the track under it, its rim reaching outward, lit from below; at rest the knob is dimpled;
 *   `lip` is the switch's own profile (kube.io): convex on the outside, concave in the middle, so the
 *   centre zooms out while the edges refract — unlike the dish, its rim still refracts inward;
 *   `saddle` is convex from every direction, the rim wrapping outward round the whole edge (iOS 26's
 *   lifted bubble); `saddle-inverse` is concave along the travel (the ends reach outward) and convex
 *   across it, the rim crossing between the two bends through each corner.
 * - `glassBubble`: the pressed bubble's size against the track. `inset` sits inside it, `onset` is as
 *   thick as the track, `outset` (default) overhangs it. Every size works with either curvature.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type HTMLAttributes } from 'react'
import { switchBubbleOptics, type GlassPreference } from '@wavekit/core'
import { useGlass } from '../../hooks/useGlass.tsx'
import { cx } from '../../internal/cx.ts'
import { withHandlers } from '../../internal/events.ts'
import { useControllable } from '../../internal/useControllable.ts'
import { WGlass } from '../WGlass/WGlass.tsx'

export interface WSwitchProps extends Omit<HTMLAttributes<HTMLElement>, 'checked' | 'children' | 'className' | 'defaultChecked' | 'disabled' | 'glass' | 'glassBubble' | 'glassCurvature' | 'haptics' | 'icons' | 'id' | 'label' | 'labelPosition' | 'name' | 'onCheckedChange' | 'size' | 'style'> {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  label?: string
  disabled?: boolean
  size?: 'sm' | 'md'
  /** Show check / close icons inside the thumb. */
  icons?: boolean
  labelPosition?: 'start' | 'end'
  name?: string
  haptics?: boolean
  /** Liquid Glass thumb (`true`, `'dark'` for white text); `false` opts out of the site-wide setting. */
  glass?: GlassPreference
  /** The glass bubble's shape: `convex` (default) magnifies the track through a dome; `concave` is a dish that shrinks it (the rim reaches outward too) and the resting knob is dimpled; `lip` is kube.io's switch profile — convex on the outside, concave in the middle, so the centre zooms out while the edges refract; `saddle` is convex from every direction, its rim wrapping outward; `saddle-inverse` is concave along the travel and convex across it. */
  glassCurvature?: 'convex' | 'concave' | 'lip' | 'saddle' | 'saddle-inverse'
  /** The glass bubble's size: `inset` (inside the track), `onset` (as thick as the track) or `outset` (default: it overhangs the track). */
  glassBubble?: 'inset' | 'onset' | 'outset'
  id?: string
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

/** The concave bubble: clear, unfrosted, thin (its rim reaches outward only a little). */
const CONCAVE = { preset: 'clear', curvature: 'concave', thickness: 'thin', frost: 'none' } as const
/**
 * The lip bubble (kube.io's switch profile): a convex (magnifying) rim bevel with the whole-surface
 * lens overridden to minify — convex on the outside, concave in the middle, so the centre zooms out
 * while the edges refract. A true concave dish reaches outward at the rim too; the lip does not.
 * Composed fold-safely: at the rim the bevel's inward pull and the lens's outward pull oppose.
 */
const LIP = { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' } as const
/** How much the lip's centre zooms out (the concave middle of kube.io's lip bezel). */
/**
 * The saddle bubble: a clear convex material whose bend WGlass turns per axis. `saddle`
 * (`saddleCorner: 'outward'`) bends convex along both axes, so the rim wraps outward round the whole
 * edge (iOS 26's lifted bubble); `saddle-inverse` ('direct') is concave along the travel (saddle axis
 * `y`: convex across the track) and convex across it.
 */
const SADDLE = { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' } as const
const LIP_ZOOM = 0.95

export function WSwitch({
  checked,
  defaultChecked = false,
  onCheckedChange,
  label,
  disabled = false,
  size = 'md',
  icons = false,
  labelPosition = 'end',
  name,
  haptics = true,
  glass,
  glassCurvature = 'convex',
  glassBubble = 'outset',
  id,
  className,
  style,
  children,
  ...rest
}: WSwitchProps) {
  const [on, setOn] = useControllable(checked, defaultChecked, onCheckedChange)
  const autoId = useId()
  const switchId = id ?? `wk-switch-${autoId}`
  const [pressed, setPressed] = useState(false)
  const [dragX, setDragX] = useState<number | null>(null)
  const drag = useRef<{ x: number; offset: number; travel: number; pointerType: string; moved: number | null } | null>(null)
  const suppressClick = useRef(false)
  const lastPointer = useRef('mouse')
  const glassTint = useGlass(glass)
  /** Liquid Glass: the knob squashes and stretches through its travel (iOS 26's toggle). The
      motion belongs to the value *change*, never to the first render (as the Vue watch). */
  const [moving, setMoving] = useState(false)
  const prevOn = useRef(on)
  useEffect(() => {
    if (!glassTint || prevOn.current === on) return
    prevOn.current = on
    setMoving(true)
    const t = setTimeout(() => setMoving(false), 500)
    return () => clearTimeout(t)
  }, [on, glassTint])
  /** The nominal knob box and track thickness (px, as in switch.css: equal on this inset track); the
      bubble's bezel and depth scale with its thickness across the track. */
  const knob = size === 'sm' ? 24 : 32
  const optics = switchBubbleOptics(glassBubble, knob, knob)

  const setValue = (next: boolean, pointerType?: string) => {
    if (disabled || next === on) return
    setOn(next)
    if (haptics && pointerType === 'touch' && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(8)
  }
  const travel = size === 'sm' ? 16 : 20

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button > 0) return
    setPressed(true)
    drag.current = { x: e.clientX, offset: on ? travel : 0, travel, pointerType: e.pointerType, moved: null }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const s = drag.current
    if (!s) return
    const dx = e.clientX - s.x
    if (s.moved === null && Math.abs(dx) < 3) return
    const dir = getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1
    s.moved = Math.min(s.travel, Math.max(0, s.offset + dx * dir))
    setDragX(s.moved)
  }
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const s = drag.current
    if (!s) return
    drag.current = null
    setPressed(false)
    if (s.moved !== null) {
      setDragX(null)
      suppressClick.current = true // the click that follows a drag must not toggle again
      setValue(s.moved > s.travel / 2, s.pointerType)
      // Some browsers don't fire click after a captured drag; release the guard next tick.
      setTimeout(() => (suppressClick.current = false), 0)
    } else if (s.pointerType === 'touch') {
      lastPointer.current = 'touch'
    }
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }
  const onPointerCancel = () => {
    drag.current = null
    setPressed(false)
    setDragX(null)
  }
  /** Native click: fired by tap, mouse click, Space/Enter and label clicks. */
  const onClick = () => {
    const p = lastPointer.current
    lastPointer.current = 'mouse'
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    setValue(!on, p)
  }

  return (
    // Like Vue (`inheritAttrs: false`): className/style style the wrapper, every other prop
    // (aria-*, data-*, handlers…) belongs to the actual control.
    <label
      className={cx('wk-switch', `wk-switch--${size}`, { 'wk-switch--on': on, 'wk-switch--disabled': disabled, 'wk-switch--start': labelPosition === 'start', 'wk-switch--glass': glassTint, 'wk-switch--glass-dark': glassTint === 'dark', 'wk-switch--glass-concave': !!glassTint && glassCurvature === 'concave', 'wk-switch--moving': !!glassTint && moving, [`wk-switch--bubble-${glassBubble}`]: !!glassTint }, className)}
      style={style}
      htmlFor={switchId}
    >
      <button
        {...withHandlers(rest, { onClick, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture: (e: { target: EventTarget; currentTarget: EventTarget }) => e.target === e.currentTarget && onPointerCancel() })}
        id={switchId}
        type="button"
        role="switch"
        className="wk-switch__track"
        aria-checked={on ? 'true' : 'false'}
        disabled={disabled}
        data-pressed={pressed ? '' : undefined}
        data-dragging={dragX !== null ? '' : undefined}
      >
        <span className="wk-switch__thumb" style={dragX !== null ? { transform: `translateX(calc(${dragX}px * var(--_dir, 1)))`, transition: 'none' } : undefined}>
          <span className="wk-switch__handle">
            {icons && (
              <svg className="wk-switch__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {on ? (
                  <path d="M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z" />
                ) : (
                  <path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" />
                )}
              </svg>
            )}
          </span>
          {/* The pressed bubble, concave: a dish (a concave material: its rim reaches outward, which a
              filter on the element itself could not show, so it refracts on a padded inner layer). */}
          {glassTint && glassCurvature === 'concave' && <WGlass as="span" className="wk-switch__bubble" radius="auto" bezel={optics.bezel} material={CONCAVE} tint="none" />}
          {/* The pressed bubble, lip: a convex bevel whose whole-surface lens is overridden to minify
              (convex on the outside, concave in the middle — kube.io's switch). Unlike the dish, its
              rim still refracts inward; unlike the dome, its centre zooms out. */}
          {glassTint && glassCurvature === 'lip' && <WGlass as="span" className="wk-switch__bubble" radius="auto" bezel={optics.bezel} material={LIP} zoom={LIP_ZOOM} tint="none" />}
          {/* The pressed bubble, saddle / saddle-inverse: a convex bevel whose bend WGlass turns per
              axis — `saddle` stays convex every way (the rim wraps outward round the whole edge);
              `saddle-inverse` is concave along the travel and convex across it, its rim crossing
              between the two bends through each corner. */}
          {glassTint && (glassCurvature === 'saddle' || glassCurvature === 'saddle-inverse') && (
            <WGlass
              as="span"
              className="wk-switch__bubble"
              radius="auto"
              bezel={optics.bezel}
              material={SADDLE}
              saddle={glassCurvature === 'saddle' ? 'x' : 'y'}
              saddleCorner={glassCurvature === 'saddle' ? 'outward' : 'direct'}
              tint="none"
            />
          )}
          {/* The pressed bubble, convex: clear (no wash), a slight red/blue split at its rim. */}
          {glassTint && glassCurvature !== 'concave' && glassCurvature !== 'lip' && glassCurvature !== 'saddle' && glassCurvature !== 'saddle-inverse' && (
            <WGlass
              as="span"
              className="wk-switch__bubble"
              edge="magnify"
              surface="convex-circle"
              radius="auto"
              bezel={optics.bezel}
              thickness={optics.thickness}
              minScale={0.5}
              blur={0}
              specular={0.7}
              dispersion={0.3}
              tint="none"
            />
          )}
        </span>
      </button>
      {(label || children) && <span className="wk-switch__label">{children ?? label}</span>}
      {name && on && <input type="hidden" name={name} value="on" disabled={disabled} />}
    </label>
  )
}
