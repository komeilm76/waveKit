/**
 * WDialog — modal dialog that adapts to the device.
 *
 * - expanded/medium windows: centred dialog that grows *from the point the user tapped*
 *   (spatial continuity), with a spatial spring.
 * - compact windows (phones): bottom sheet with a grab handle and drag-to-dismiss (distance OR
 *   flick velocity), rubber-banding when dragged upward.
 * - WAI-ARIA dialog pattern: role="dialog", aria-modal, labelled/described, focus trap, focus
 *   restore, Esc to close (top-most dialog only), body scroll lock without layout shift.
 * - `persistent`: outside click / Esc gives a gentle "nope" pulse instead of closing.
 */
import {
  dragSlop,
  createFocusTrap,
  createVelocityTracker,
  getDirection,
  getSpring,
  lockScroll,
  rubberBand,
  settleTime,
  shouldDismiss,
  type FocusTrap,
} from '@wavekit/core'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react'
import { useWaveKit } from '../../context.tsx'
import { useReducedMotion } from '../../hooks/useReducedMotion.ts'
import { useThemeScope } from '../../hooks/useThemeScope.ts'
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass.ts'
import { CssTransition } from '../../internal/CssTransition.tsx'
import { cx } from '../../internal/cx.ts'
import { useIsoLayoutEffect } from '../../internal/env.ts'
import { Portal } from '../../internal/Portal.tsx'
import { useControllable } from '../../internal/useControllable.ts'
import { WButton } from '../WButton/WButton.tsx'
import { WGlass } from '../WGlass/WGlass.tsx'
import { GlassSurface, useGlass } from '../../hooks/useGlass.tsx'

export type DialogCloseReason = 'esc' | 'backdrop' | 'drag' | 'close-button' | 'action'
type Close = (reason?: DialogCloseReason) => void

export interface WDialogActivatorProps {
  onClick: () => void
  'aria-haspopup': 'dialog'
  'aria-expanded': 'true' | 'false'
}

export interface WDialogProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onClose?: (reason: DialogCloseReason) => void
  /** After the enter animation. */
  onOpened?: () => void
  /** After the leave animation. */
  onClosed?: () => void
  title?: ReactNode
  description?: string
  persistent?: boolean
  size?: 'sm' | 'md' | 'lg' | 'full'
  /** `auto` = bottom sheet on compact (phone) windows. */
  sheet?: 'auto' | 'always' | 'never'
  closeOnEsc?: boolean
  closeOnBackdrop?: boolean
  hideClose?: boolean
  closeLabel?: string
  /** Liquid Glass panel: `true` adaptive, `'dark'` (white text), `false` to opt out of the provider's `glass`. */
  glass?: boolean | 'light' | 'dark'
  /** Portal target. `false` renders in place. */
  teleport?: string | false
  /** Renders the trigger: `activator={(props) => <WButton {...props}>Open</WButton>}`. */
  activator?: (props: WDialogActivatorProps, open: boolean) => ReactNode
  children?: ReactNode | ((close: Close) => ReactNode)
  actions?: ReactNode | ((close: Close) => ReactNode)
}

/** Open dialogs, top-most last; only the top one reacts to Esc. */
const stack: symbol[] = []
/** Last pointer-down position on the page; centred dialogs grow from here. */
let lastPointer: { x: number; y: number; t: number } | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => (lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() }), { capture: true, passive: true })
}

const closeIcon = 'M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z'

export function WDialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onClose,
  onOpened,
  onClosed,
  title,
  description,
  persistent = false,
  size = 'md',
  sheet = 'auto',
  closeOnEsc = true,
  closeOnBackdrop = true,
  hideClose = false,
  closeLabel = 'Close',
  glass,
  teleport = 'body',
  activator,
  children,
  actions,
  className,
  ...panelAttrs
}: WDialogProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange)
  const config = useWaveKit()
  // A floating layer: follows the site-wide glass even when opened from inside a glass surface.
  const glassTint = useGlass(glass, { layer: true })
  const reduced = useReducedMotion()
  const sizeClass = useWindowSizeClass()
  const scope = useThemeScope()
  const uid = useId()
  const token = useMemo(() => Symbol('wk-dialog'), [])
  const titleId = `wk-dialog-title-${uid}`
  const descId = `wk-dialog-desc-${uid}`
  const panel = useRef<HTMLDivElement | null>(null)
  const trap = useRef<FocusTrap | null>(null)
  const [bouncing, setBouncing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [dragY, setDragY] = useState(0)
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr')

  const asSheet = sheet === 'always' || (sheet === 'auto' && sizeClass === 'compact')
  const durations = useMemo(() => {
    if (reduced) return { enter: 150, leave: 120 }
    const spring = getSpring(asSheet ? 'default-spatial' : 'fast-spatial', config.motion)
    return { enter: Math.round(settleTime(spring) * 1000), leave: 200 }
  }, [reduced, asSheet, config.motion])

  const latest = useRef({ open, persistent, closeOnEsc })
  latest.current = { open, persistent, closeOnEsc }

  const close: Close = (reason = 'action') => {
    if (!latest.current.open) return
    latest.current.open = false
    setOpen(false)
    onClose?.(reason)
  }
  const closeRef = useRef(close)
  closeRef.current = close

  const rejectClose = () => {
    setBouncing(false)
    setTimeout(() => setBouncing(true), 0)
  }
  const onBackdrop = () => (persistent || !closeOnBackdrop ? rejectClose() : close('backdrop'))

  // Portalled to <body>: keep the writing direction of where the dialog was opened from.
  useIsoLayoutEffect(() => {
    if (open && typeof document !== 'undefined') setDir(getDirection(document.activeElement))
  }, [open])

  useEffect(() => {
    if (!open) return
    stack.push(token)
    const unlock = lockScroll()
    const onKeyDown = (e: KeyboardEvent) => {
      // Esc while an input method composes in a field cancels the composition, not the dialog.
      if (e.key !== 'Escape' || e.isComposing || stack[stack.length - 1] !== token) return
      e.stopPropagation()
      if (latest.current.persistent || !latest.current.closeOnEsc) return rejectClose()
      closeRef.current('esc')
    }
    document.addEventListener('keydown', onKeyDown)
    // Re-opened while the leave animation still shows the old panel: the ref callback won't run again.
    if (panel.current && !trap.current) activateTrap(panel.current)
    return () => {
      const i = stack.indexOf(token)
      if (i >= 0) stack.splice(i, 1)
      document.removeEventListener('keydown', onKeyDown)
      // Release focus as soon as the dialog closes (not after the leave animation).
      trap.current?.deactivate()
      trap.current = null
      unlock()
      setDragY(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token])

  // The panel mounts one render after `open` flips (CssTransition), so the trap is attached from
  // the panel's own ref callback rather than from the `open` effect.
  const activateTrap = (el: HTMLElement) => {
    trap.current = createFocusTrap(el)
    trap.current.activate()
  }
  const panelRef = useCallback((el: HTMLDivElement | null) => {
    panel.current = el
    if (el && latest.current.open && !trap.current) activateTrap(el)
    return () => {
      trap.current?.deactivate()
      trap.current = null
      panel.current = null
    }
  }, [])

  /* Grow from the tap/click point for centred dialogs */
  const onEnter = (el: HTMLElement) => {
    const node = el.querySelector<HTMLElement>('.wk-dialog__panel')
    if (!node || asSheet) return
    const p = lastPointer
    node.style.transformOrigin = p && performance.now() - p.t < 1500 ? `${p.x - node.offsetLeft}px ${p.y - node.offsetTop}px` : ''
  }

  /* ── drag to dismiss (sheet) ── */
  const drag = useRef<{ startY: number; id: number; slop: number } | null>(null)
  const velocity = useMemo(() => createVelocityTracker(), [])
  const dragYRef = useRef(0)
  const onDragStart = (e: PointerEvent<HTMLElement>) => {
    // A press on a header button (close, actions) is that button's click, never a drag. Capturing
    // here would retarget its click to the header and swallow it (mouse) — capture once dragging.
    if (!asSheet || e.button > 0 || drag.current) return
    if ((e.target as Element).closest?.('button, a[href], input, select, textarea, [role="button"]')) return
    drag.current = { startY: e.clientY, id: e.pointerId, slop: dragSlop(e.pointerType) }
    velocity.reset()
    velocity.add(e.clientY, e.timeStamp)
  }
  const onDragMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dy = e.clientY - d.startY
    velocity.add(e.clientY, e.timeStamp)
    if (!dragging && Math.abs(dy) < d.slop) return
    if (!dragging) e.currentTarget.setPointerCapture?.(e.pointerId)
    setDragging(true)
    // Rubber band upward: resistance grows the further you pull.
    dragYRef.current = dy >= 0 ? dy : rubberBand(dy)
    setDragY(dragYRef.current)
  }
  const onDragEnd = () => {
    if (!drag.current) return
    drag.current = null
    if (!dragging) return
    setDragging(false)
    const height = panel.current?.offsetHeight ?? 400
    // Shared thresholds (core/dom/gesture.ts): > 30 % of the height or a > 0.6 px/ms flick.
    if (!persistent && dragYRef.current > 0 && shouldDismiss(dragYRef.current, height, velocity.velocity())) close('drag')
    else {
      dragYRef.current = 0
      setDragY(0)
    }
  }
  /** pointercancel / lostpointercapture: the gesture was taken away — snap back, never dismiss.
   * lostpointercapture also follows every pointerup, when this is a no-op. */
  const onDragCancel = () => {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    dragYRef.current = 0
    setDragY(0)
  }
  const dragHandlers = { onPointerDown: onDragStart, onPointerMove: onDragMove, onPointerUp: onDragEnd, onPointerCancel: onDragCancel,
    // A descendant losing its implicit touch capture bubbles here; only our own capture ends the drag.
    onLostPointerCapture: (e: { target: EventTarget; currentTarget: EventTarget }) => e.target === e.currentTarget && onDragCancel() }

  const activatorProps: WDialogActivatorProps = {
    onClick: () => setOpen(true),
    'aria-haspopup': 'dialog',
    'aria-expanded': open ? 'true' : 'false',
  }
  const body = typeof children === 'function' ? children(close) : children
  const footer = typeof actions === 'function' ? actions(close) : actions

  return (
    <>
      {activator?.(activatorProps, open)}
      <Portal to={teleport}>
        <CssTransition name={asSheet ? 'wk-dialog-sheet' : 'wk-dialog'} show={open} duration={durations} onEnter={onEnter} onAfterEnter={() => onOpened?.()} onAfterLeave={() => onClosed?.()}>
          <div
            {...scope.attrs}
            dir={dir}
            className={cx('wk-dialog', { 'wk-dialog--sheet': asSheet, 'wk-dialog--dragging': dragging })}
            style={{ ...scope.style, '--_drag': `${dragY}px`, '--_enter': `${durations.enter}ms`, '--_leave': `${durations.leave}ms` } as CSSProperties}
          >
            <div className="wk-dialog__scrim" aria-hidden="true" onClick={onBackdrop} />
            <div
              ref={panelRef}
              {...panelAttrs}
              className={cx('wk-dialog__panel', `wk-dialog__panel--${size}`, { 'wk-dialog__panel--glass': glassTint !== null, 'wk-dialog__panel--glass-dark': glassTint === 'dark', 'wk-dialog__panel--bounce': bouncing }, className)}
              role="dialog"
              aria-modal="true"
              aria-labelledby={title ? titleId : undefined}
              aria-describedby={description ? descId : undefined}
              tabIndex={-1}
              onAnimationEnd={() => setBouncing(false)}
            >
              {glassTint && <WGlass as="span" className="wk-glass-layer wk-glass-layer--thick" radius="auto" bezel={24} thickness={40} blur={8} specular={0.6} tint={glassTint} />}
              <GlassSurface on={glassTint !== null}>
              {asSheet && (
                <div className="wk-dialog__grabber" aria-hidden="true" {...dragHandlers}>
                  <span />
                </div>
              )}
              {(title || !hideClose) && (
                <header className="wk-dialog__header" {...dragHandlers}>
                  {title && (
                    <h2 id={titleId} className="wk-dialog__title">
                      {title}
                    </h2>
                  )}
                  {!hideClose && (
                    <WButton
                      className="wk-dialog__close"
                      variant="text"
                      color="secondary"
                      size="sm"
                      icon
                      aria-label={closeLabel}
                      onClick={() => close('close-button')}
                      leading={
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
                          <path d={closeIcon} />
                        </svg>
                      }
                    />
                  )}
                </header>
              )}
              {description && (
                <p id={descId} className="wk-dialog__description">
                  {description}
                </p>
              )}
              {body != null && <div className="wk-dialog__body">{body}</div>}
              {footer != null && <footer className="wk-dialog__actions">{footer}</footer>}
              </GlassSurface>
            </div>
          </div>
        </CssTransition>
      </Portal>
    </>
  )
}
