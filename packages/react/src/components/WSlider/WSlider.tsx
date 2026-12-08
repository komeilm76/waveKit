/**
 * WSlider — single-value slider (WAI-ARIA slider pattern).
 *
 * - Pointer: press anywhere on the track to jump, then drag (pointer capture keeps tracking
 *   outside the element). Touch uses `touch-action: pan-y` so vertical page scroll still works.
 * - The thumb squashes into a pill while dragging (shape morph on a spatial spring) and a value
 *   bubble pops up above the finger, where it is not hidden by the thumb.
 * - Keyboard: arrows ±step, PageUp/PageDown ±10 %, Home/End min/max. RTL aware.
 * - Haptic tick on step changes for touch (where supported).
 * - `onValueChange` fires live; `onValueCommit` once per gesture or key press.
 */
import { clamp } from '@wavekit/core'
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'
import { withHandlers } from '../../internal/events.ts'
import { useControllable } from '../../internal/useControllable.ts'

export interface WSliderProps extends Omit<HTMLAttributes<HTMLElement>, 'bubble' | 'children' | 'className' | 'defaultValue' | 'disabled' | 'format' | 'label' | 'max' | 'min' | 'name' | 'onValueChange' | 'onValueCommit' | 'step' | 'ticks' | 'value'> {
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
  className?: string
}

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
  className,
  style,
  ...rest
}: WSliderProps) {
  const [model, setModel] = useControllable(valueProp, defaultValue, onValueChange)
  const uid = useId()
  const track = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const [focused, setFocused] = useState(false)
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

  const snap = (v: number) => {
    const stepped = Math.round((v - min) / step) * step + min
    const decimals = (String(step).split('.')[1] ?? '').length
    return clamp(Number(stepped.toFixed(decimals)), min, max)
  }
  const set = (v: number) => {
    const next = snap(v)
    if (next === live.current) return next
    live.current = next
    setModel(next)
    if (pointerType.current === 'touch') navigator.vibrate?.(4)
    return next
  }
  const fromPointer = (e: PointerEvent) => {
    const el = track.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const rtl = getComputedStyle(el).direction === 'rtl'
    let ratio = r.width ? (e.clientX - r.left) / r.width : 0
    if (rtl) ratio = 1 - ratio
    set(min + clamp(ratio, 0, 1) * range)
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button > 0) return
    pointerType.current = e.pointerType
    setDragging(true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    e.currentTarget.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true })
    fromPointer(e)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) fromPointer(e)
  }
  const onUp = () => {
    if (!dragging) return
    setDragging(false)
    onValueCommit?.(clamp(live.current, min, max))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (disabled) return
    const rtl = track.current ? getComputedStyle(track.current).direction === 'rtl' : false
    const big = Math.max(step, range / 10)
    const map: Record<string, number> = {
      ArrowUp: step,
      ArrowDown: -step,
      ArrowRight: rtl ? -step : step,
      ArrowLeft: rtl ? step : -step,
      PageUp: big,
      PageDown: -big,
    }
    let next: number | null = null
    if (e.key in map) next = value + (map[e.key] ?? 0)
    else if (e.key === 'Home') next = min
    else if (e.key === 'End') next = max
    if (next === null) return
    e.preventDefault()
    pointerType.current = 'keyboard'
    // Not `onValueCommit?.(set(next))`: optional calls skip evaluating their arguments.
    const committed = set(next)
    onValueCommit?.(committed)
  }

  return (
    // className/style style the wrapper; every other prop (aria-*, data-*, handlers…) goes to the
    // focusable thumb — the element assistive tech actually announces. Mirrors Vue.
    <div className={cx('wk-slider', { 'wk-slider--disabled': disabled, 'wk-slider--active': dragging, 'wk-slider--focused': focused }, className)} style={style}>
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
        onLostPointerCapture={onUp}
      >
        <span className="wk-slider__track" aria-hidden="true">
          <span className="wk-slider__fill" />
          {Array.from({ length: Math.max(0, tickCount - 1) }, (_, k) => k + 1).map((i) => (
            <span key={i} className="wk-slider__tick" style={{ insetInlineStart: `${(i / tickCount) * 100}%` }} />
          ))}
        </span>
        <span
          {...withHandlers(rest, { onKeyDown, onFocus: () => setFocused(true), onBlur: () => setFocused(false) })}
          className="wk-slider__thumb"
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
