/**
 * WTooltip — short, non-interactive hint for a control.
 *
 * Works on every input type (most tooltip libraries ignore touch):
 *  - mouse: show after `delay` on hover, hide on leave (hovering the tooltip keeps it open)
 *  - keyboard: show immediately on focus-visible, hide on blur
 *  - touch: long-press (≈500 ms) shows it, auto-hides 1.5 s after release
 *  - Esc dismisses (WCAG 1.4.13 "dismissible, hoverable, persistent")
 * Positions itself with `position: fixed`, flips to the opposite side when it would overflow,
 * clamps to the viewport, and grows out of the trigger side.
 */
import { getDirection } from '@wavekit/core'
import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { useThemeScope } from '../../hooks/useThemeScope.ts'
import { CssTransition } from '../../internal/CssTransition.tsx'
import { cx } from '../../internal/cx.ts'
import { useIsoLayoutEffect } from '../../internal/env.ts'
import { Portal } from '../../internal/Portal.tsx'

type Placement = 'top' | 'bottom' | 'left' | 'right'

export interface WTooltipProps {
  text?: string
  /** Rich content (Vue's `content` slot). */
  content?: ReactNode
  placement?: Placement
  delay?: number
  disabled?: boolean
  offset?: number
  children?: ReactNode
}

const opposite: Record<Placement, Placement> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

export function WTooltip({ text, content, placement = 'top', delay = 400, disabled = false, offset = 8, children }: WTooltipProps) {
  const id = `wk-tooltip-${useId()}`
  const scope = useThemeScope()
  const trigger = useRef<HTMLSpanElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [actual, setActual] = useState<Placement>(placement)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr')
  const timers = useRef<{ show?: ReturnType<typeof setTimeout>; hide?: ReturnType<typeof setTimeout>; long?: ReturnType<typeof setTimeout> }>({})
  const openRef = useRef(open)
  openRef.current = open

  const clearTimers = () => {
    const t = timers.current
    clearTimeout(t.show)
    clearTimeout(t.hide)
    clearTimeout(t.long)
    timers.current = {}
  }
  const show = (ms = delay) => {
    if (disabled) return
    clearTimers()
    timers.current.show = setTimeout(() => setOpen(true), ms)
  }
  const hide = (ms = 0) => {
    clearTimeout(timers.current.show)
    clearTimeout(timers.current.hide)
    timers.current.hide = setTimeout(() => setOpen(false), ms)
  }
  const cancelHide = () => clearTimeout(timers.current.hide)

  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') show()
  }
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') hide(100)
  }
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return hide()
    clearTimers()
    timers.current.long = setTimeout(() => setOpen(true), 500)
  }
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return
    clearTimeout(timers.current.long)
    if (openRef.current) hide(1500)
  }
  const onFocus = (e: FocusEvent) => {
    const t = e.target as HTMLElement
    if (!t.matches || t.matches(':focus-visible')) show(0)
  }

  const place = () => {
    const t = trigger.current?.firstElementChild as HTMLElement | null
    const el = tip.current
    if (!t || !el) return
    const r = t.getBoundingClientRect()
    const w = el.offsetWidth
    const h = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const o = offset
    const fits: Record<Placement, boolean> = {
      top: r.top - h - o >= 4,
      bottom: r.bottom + h + o <= vh - 4,
      left: r.left - w - o >= 4,
      right: r.right + w + o <= vw - 4,
    }
    const p = fits[placement] || !fits[opposite[placement]] ? placement : opposite[placement]
    setActual(p)
    let x = p === 'left' ? r.left - w - o : p === 'right' ? r.right + o : r.left + r.width / 2 - w / 2
    let y = p === 'top' ? r.top - h - o : p === 'bottom' ? r.bottom + o : r.top + r.height / 2 - h / 2
    x = Math.min(Math.max(4, x), vw - w - 4)
    y = Math.min(Math.max(4, y), vh - h - 4)
    setPos({ x, y })
  }
  const placeRef = useRef(place)
  placeRef.current = place

  useIsoLayoutEffect(() => {
    if (!open) return
    setDir(getDirection(trigger.current?.firstElementChild ?? trigger.current))
    place()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    const t = trigger.current?.firstElementChild as HTMLElement | null
    if (t) {
      const ids = (t.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
      if (!ids.includes(id)) t.setAttribute('aria-describedby', [...ids, id].join(' '))
    }
    const reposition = () => openRef.current && placeRef.current()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openRef.current && !e.isComposing) {
        e.stopPropagation()
        hide()
      }
    }
    window.addEventListener('scroll', reposition, { passive: true, capture: true })
    window.addEventListener('resize', reposition, { passive: true })
    // Window, capture phase: runs before a surrounding dialog / menu, so one Esc dismisses only the tooltip.
    window.addEventListener('keydown', onKey, true)
    return () => {
      clearTimers()
      window.removeEventListener('scroll', reposition, { capture: true })
      window.removeEventListener('resize', reposition)
      window.removeEventListener('keydown', onKey, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  return (
    <>
      <span
        ref={trigger}
        className="wk-tooltip-trigger"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={clearTimers}
        onFocus={onFocus}
        onBlur={() => hide()}
        onContextMenu={(e) => open && e.preventDefault()}
      >
        {children}
      </span>
      <Portal>
        <CssTransition name="wk-tooltip" show={open} keepMounted>
          <div
            id={id}
            ref={tip}
            role="tooltip"
            dir={dir}
            {...scope.attrs}
            className={cx('wk-tooltip', `wk-tooltip--${actual}`)}
            style={{ ...scope.style, left: `${pos.x}px`, top: `${pos.y}px` } as CSSProperties}
            onPointerEnter={cancelHide}
            onPointerLeave={() => hide(100)}
          >
            {content ?? text}
          </div>
        </CssTransition>
      </Portal>
    </>
  )
}
