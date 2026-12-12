/**
 * WSlider — single-value slider (WAI-ARIA slider pattern).
 *
 * - Pointer: press anywhere on the track to jump, then drag (pointer capture keeps tracking
 *   outside the element). Touch uses `touch-action: pan-y` so vertical page scroll still works.
 * - The thumb squashes into a pill while dragging (shape morph on a spatial spring) and a value
 *   bubble pops up above the finger, where it is not hidden by the thumb.
 * - Keyboard: arrows ±step, PageUp/PageDown ±10 %, Home/End min/max. RTL aware.
 * - Haptic tick on step changes for touch (where supported).
 * - `onValueChange` fires live; `onValueCommit` once per gesture or key press, only when the value changed.
 * - `glass` (or the site-wide setting): Liquid Glass. The handle is a white knob that swells into a
 *   clear lens while dragged, so the fill refracts through it (laid out at its swollen size and scaled
 *   down at rest, so it is drawn 1:1); the track is translucent and leaves half a knob at each end.
 */
import { clamp, sliderKeyTarget, snapToStep, trackRatio } from '@wavekit/core'
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type HTMLAttributes } from 'react'
import type { GlassPreference } from '@wavekit/core'
import { useGlass } from '../../hooks/useGlass.tsx'
import { cx } from '../../internal/cx.ts'
import { withHandlers } from '../../internal/events.ts'
import { focusFromPointer } from '../../internal/focus.ts'
import { useControllable } from '../../internal/useControllable.ts'
import { WGlass } from '../WGlass/WGlass.tsx'

export interface WSliderProps extends Omit<HTMLAttributes<HTMLElement>, 'bubble' | 'children' | 'className' | 'defaultValue' | 'disabled' | 'format' | 'glass' | 'label' | 'max' | 'min' | 'name' | 'onValueChange' | 'onValueCommit' | 'step' | 'ticks' | 'value'> {
  value?: number
  defaultValue?: number
  onValueChange?: (value: number) => void
  /** Fired when a drag ends or after a key press (Vue's `change`). */
  onValueCommit?: (value: number) => void
  min?: number
  max?: number
  step?: number
  label?: string
  disabled?: boolean
  /** Show the value bubble while interacting. */
  bubble?: boolean
  /** Show tick marks for each step (only when there are ≤ 20 steps). */
  ticks?: boolean
  format?: (value: number) => string
  name?: string
  /** Liquid Glass knob (`true`, `'dark'` for white text); `false` opts out of the site-wide setting. */
  glass?: GlassPreference
  className?: string
}

/** The knob's thickness (track + 8 px, as in slider.css): the lens's bezel and depth scale with it. */
const KNOB = 24

export function WSlider({
  value: valueProp,
  defaultValue = 0,
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step = 1,
  label,
  disabled = false,
  bubble = true,
  ticks = false,
  format,
  name,
  glass,
  className,
  style,
  ...rest
}: WSliderProps) {
  const [model, setModel] = useControllable(valueProp, defaultValue, onValueChange)
  const uid = useId()
  const track = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const glassTint = useGlass(glass)
  const [focused, setFocused] = useState(false)
  /**
   * The thumb is being driven from the keyboard. Focus that came from a pointer is not :focus-visible,
   * and stays so when arrow keys follow, so this shows the ring and the value bubble instead.
   */
  const [keyed, setKeyed] = useState(false)
  const pointerType = useRef('')
  // The latest value within one event loop (several pointer moves can arrive before a render).
  const live = useRef(model)
  live.current = model

  const range = Math.max(max - min, Number.EPSILON)
  const value = clamp(model, min, max)
  const percent = ((value - min) / range) * 100
  const display = format ? format(value) : String(value)
  const n = Math.round(range / step)
  const tickCount = ticks && n <= 20 ? n : 0

  const bounds = { min, max, step }
  const isRtl = () => (track.current ? getComputedStyle(track.current).direction === 'rtl' : false)
  /** Value when the current drag started — `onValueCommit` only fires when the release differs. */
  const dragStart = useRef<number | null>(null)
  const set = (v: number) => {
    const next = snapToStep(v, bounds)
    if (next === live.current) return next
    live.current = next
    setModel(next)
    if (pointerType.current === 'touch') navigator.vibrate?.(4)
    return next
  }
  const fromPointer = (e: PointerEvent) => {
    const el = track.current
    if (!el) return
    set(min + trackRatio(e.clientX, el.getBoundingClientRect(), isRtl()) * range)
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button > 0) return
    // No compatibility mousedown: its default would move focus off the thumb (to the body, for a
    // press on the track) right after it was focused, and start a text selection.
    e.preventDefault()
    setKeyed(false)
    pointerType.current = e.pointerType
    setDragging(true)
    dragStart.current = clamp(live.current, min, max)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    focusFromPointer(e.currentTarget.querySelector<HTMLElement>('[role="slider"]'))
    fromPointer(e)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) fromPointer(e)
  }
  const onUp = () => {
    if (!dragging) return
    setDragging(false)
    const committed = clamp(live.current, min, max)
    const changed = dragStart.current !== committed
    dragStart.current = null
    if (changed) onValueCommit?.(committed)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (disabled) return
    const next = sliderKeyTarget(e.key, value, bounds, isRtl())
    if (next === null) return
    e.preventDefault()
    setKeyed(true)
    pointerType.current = 'keyboard'
    const before = live.current
    // Not `onValueCommit?.(set(next))`: optional calls skip evaluating their arguments.
    const committed = set(next)
    // Like a native range input: no commit when the key did not change anything (End at max).
    if (committed !== before) onValueCommit?.(committed)
  }

  return (
    // className/style style the wrapper; every other prop (aria-*, data-*, handlers…) goes to the
    // focusable thumb — the element assistive tech actually announces. Mirrors Vue.
    <div className={cx('wk-slider', { 'wk-slider--disabled': disabled, 'wk-slider--active': dragging, 'wk-slider--focused': focused, 'wk-slider--glass': glassTint, 'wk-slider--glass-dark': glassTint === 'dark' }, className)} style={style}>
      {label && (
        <span id={`wk-slider-label-${uid}`} className="wk-slider__label">
          {label}
        </span>
      )}
      <div
        ref={track}
        className="wk-slider__hit"
        style={{ '--_p': `${percent}%` } as CSSProperties}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={(e) => {
          // A descendant losing its implicit touch capture bubbles here; only our own capture ends the drag.
          if (e.target === e.currentTarget) onUp()
        }}
      >
        <span className="wk-slider__track" aria-hidden="true">
          <span className="wk-slider__fill" />
          {Array.from({ length: Math.max(0, tickCount - 1) }, (_, k) => k + 1).map((i) => (
            <span key={i} className="wk-slider__tick" style={{ insetInlineStart: `${(i / tickCount) * 100}%` }} />
          ))}
        </span>
        <span
          {...withHandlers(rest, { onKeyDown, onFocus: () => setFocused(true), onBlur: () => { setFocused(false); setKeyed(false) } })}
          className={cx('wk-slider__thumb', { 'wk-slider__thumb--keyboard': keyed })}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={format ? display : undefined}
          aria-labelledby={label ? `wk-slider-label-${uid}` : undefined}
          aria-disabled={disabled ? 'true' : undefined}
          aria-orientation="horizontal"
        >
          {glassTint && (
            <WGlass
              as="span"
              className="wk-slider__lens"
              edge="magnify"
              surface="convex-circle"
              radius="auto"
              bezel={Math.round(KNOB * 0.67)}
              thickness={Math.round(KNOB * 0.58)}
              minScale={0.5}
              blur={0}
              specular={0.7}
              dispersion={0.3}
              tint="none"
            />
          )}
          {bubble && (
            <span className="wk-slider__bubble" aria-hidden="true">
              {display}
            </span>
          )}
        </span>
      </div>
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  )
}
