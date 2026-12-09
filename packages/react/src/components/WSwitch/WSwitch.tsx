/**
 * WSwitch — binary on/off control (`role="switch"`).
 *
 * - Tap/click or Space/Enter to toggle; on touch & mouse you can also *drag* the thumb.
 * - The thumb grows while pressed and settles with a spatial spring; colours use an effects
 *   spring (no overshoot): the Material 3 Expressive motion recipe.
 * - Optional subtle haptic tick on touch devices that support `navigator.vibrate`.
 * - Native forms (`name`): submits "on" only while on and enabled — like a checkbox, an off switch sends nothing.
 */
import { useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'
import { withHandlers } from '../../internal/events.ts'
import { useControllable } from '../../internal/useControllable.ts'

export interface WSwitchProps extends Omit<HTMLAttributes<HTMLElement>, 'checked' | 'children' | 'className' | 'defaultChecked' | 'disabled' | 'haptics' | 'icons' | 'id' | 'label' | 'labelPosition' | 'name' | 'onCheckedChange' | 'size' | 'style'> {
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
  id?: string
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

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
      className={cx('wk-switch', `wk-switch--${size}`, { 'wk-switch--on': on, 'wk-switch--disabled': disabled, 'wk-switch--start': labelPosition === 'start' }, className)}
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
        </span>
      </button>
      {(label || children) && <span className="wk-switch__label">{children ?? label}</span>}
      {name && on && <input type="hidden" name={name} value="on" disabled={disabled} />}
    </label>
  )
}
