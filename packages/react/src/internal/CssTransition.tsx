/**
 * Vue's `<Transition>` class protocol for React, so the framework-neutral CSS in @wavekit/core
 * (`.wk-dialog-enter-active`, `.wk-tooltip-leave-to` …) drives React components unchanged.
 *
 *   enter: name-enter-from + name-enter-active → (2 frames) → name-enter-active + name-enter-to → end
 *   leave: name-leave-from + name-leave-active → (2 frames) → name-leave-active + name-leave-to → end
 *
 * Phase classes live in React state (not raw classList edits), so a re-render that changes the
 * child's own className mid-transition can't wipe them. The end is detected from the computed
 * transition/animation durations (or an explicit `duration`), plus the end events as a shortcut.
 */
import { cloneElement, isValidElement, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactElement, type Ref } from 'react'
import { cx } from './cx.ts'
import { nextFrame, useIsoLayoutEffect } from './env.ts'
import { useMergedRefs } from './refs.ts'

export interface TransitionHooks {
  onBeforeEnter?: (el: HTMLElement) => void
  onEnter?: (el: HTMLElement) => void
  onAfterEnter?: (el: HTMLElement) => void
  onBeforeLeave?: (el: HTMLElement) => void
  onAfterLeave?: (el: HTMLElement) => void
}

export interface CssTransitionProps extends TransitionHooks {
  /** Class prefix, e.g. `wk-dialog` → `wk-dialog-enter-active`. */
  name: string
  show: boolean
  /** Animate the initial render when `show` starts true. */
  appear?: boolean
  /** Keep the element mounted while hidden (`display: none`), like Vue's `v-show`. */
  keepMounted?: boolean
  /** Explicit durations in ms instead of reading computed styles. */
  duration?: number | { enter: number; leave: number }
  children: ReactElement<{ className?: string; style?: CSSProperties; ref?: Ref<HTMLElement> }>
}

type Phase = 'entered' | 'enter-from' | 'enter-to' | 'leave-from' | 'leave-to' | 'exited'

/** Longest transition/animation (delay + duration) on the element, in ms. */
export function cssTimeout(el: HTMLElement): number {
  const s = getComputedStyle(el)
  const longest = (delays: string, durations: string) => {
    const d = (delays || '0s').split(',')
    return Math.max(
      0,
      ...(durations || '0s').split(',').map((dur, i) => toMs(dur) + toMs(d[i % d.length] ?? '0s')),
    )
  }
  return Math.max(longest(s.transitionDelay, s.transitionDuration), longest(s.animationDelay, s.animationDuration))
}
const toMs = (v: string) => {
  const t = v.trim()
  const n = Number.parseFloat(t)
  if (Number.isNaN(n)) return 0
  return t.endsWith('ms') ? n : n * 1000
}

export function CssTransition({ name, show, appear = false, keepMounted = false, duration, children, ...hooks }: CssTransitionProps) {
  const [phase, setPhase] = useState<Phase>(show ? (appear ? 'enter-from' : 'entered') : 'exited')
  const el = useRef<HTMLElement | null>(null)
  const hooksRef = useRef(hooks)
  hooksRef.current = hooks
  const cancel = useRef<() => void>(() => {})

  const durationFor = (kind: 'enter' | 'leave') =>
    duration === undefined ? undefined : typeof duration === 'number' ? duration : duration[kind]

  const waitEnd = useCallback((node: HTMLElement, explicit: number | undefined, done: () => void) => {
    const ms = explicit ?? cssTimeout(node)
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      node.removeEventListener('transitionend', onEnd)
      node.removeEventListener('animationend', onEnd)
      done()
    }
    const onEnd = (e: Event) => {
      const elapsed = ((e as TransitionEvent).elapsedTime ?? 0) * 1000
      if (e.target === node && elapsed >= ms - 1) finish()
    }
    node.addEventListener('transitionend', onEnd)
    node.addEventListener('animationend', onEnd)
    const timer = setTimeout(finish, ms + 1)
    return () => {
      finished = true
      clearTimeout(timer)
      node.removeEventListener('transitionend', onEnd)
      node.removeEventListener('animationend', onEnd)
    }
  }, [])

  // React to `show` changes. Comparing with the previous value (instead of a "first run" flag)
  // keeps StrictMode's double-invoked effects from replaying the enter animation.
  const prevShow = useRef(show)
  useIsoLayoutEffect(() => {
    if (prevShow.current === show) return
    prevShow.current = show
    cancel.current()
    setPhase(show ? 'enter-from' : (p) => (p === 'exited' ? 'exited' : 'leave-from'))
  }, [show])

  // Drive the phases.
  useIsoLayoutEffect(() => {
    const node = el.current
    if (phase === 'enter-from' && node) {
      hooksRef.current.onBeforeEnter?.(node)
      hooksRef.current.onEnter?.(node)
      cancel.current = nextFrame(() => setPhase('enter-to'))
    } else if (phase === 'enter-to' && node) {
      cancel.current = waitEnd(node, durationFor('enter'), () => {
        setPhase('entered')
        hooksRef.current.onAfterEnter?.(node)
      })
    } else if (phase === 'leave-from' && node) {
      hooksRef.current.onBeforeLeave?.(node)
      void node.offsetHeight // force reflow so the "from" state is committed
      cancel.current = nextFrame(() => setPhase('leave-to'))
    } else if (phase === 'leave-to' && node) {
      cancel.current = waitEnd(node, durationFor('leave'), () => {
        setPhase('exited')
        hooksRef.current.onAfterLeave?.(node)
      })
    }
    return () => cancel.current()
  }, [phase])

  useEffect(() => () => cancel.current(), [])

  const childRef = isValidElement(children) ? children.props.ref : undefined
  const ref = useMergedRefs<HTMLElement>(el, childRef)

  if (phase === 'exited' && !keepMounted) return null
  const phaseClass =
    phase === 'enter-from'
      ? [`${name}-enter-from`, `${name}-enter-active`]
      : phase === 'enter-to'
        ? [`${name}-enter-active`, `${name}-enter-to`]
        : phase === 'leave-from'
          ? [`${name}-leave-from`, `${name}-leave-active`]
          : phase === 'leave-to'
            ? [`${name}-leave-active`, `${name}-leave-to`]
            : []
  const hidden = phase === 'exited'
  return cloneElement(children, {
    ref,
    className: cx(children.props.className, phaseClass) || undefined,
    style: hidden ? { ...children.props.style, display: 'none' } : children.props.style,
  })
}

/**
 * Keyed cross-transition with Vue's `mode="out-in"`: the old element leaves completely before
 * the new one enters. Used for tab panels and other content swaps.
 */
export function SwitchTransition({ name, children }: { name: string; children: ReactElement }) {
  const [rendered, setRendered] = useState(children)
  const [show, setShow] = useState(true)
  const pending = useRef<ReactElement | null>(null)

  if (children.key === rendered.key && children !== rendered && show) {
    // Same element, new props: update in place.
    setRendered(children)
  } else if (children.key !== rendered.key) {
    pending.current = children
    if (show) setShow(false)
  }

  return (
    <CssTransition
      name={name}
      show={show}
      onAfterLeave={() => {
        if (pending.current) setRendered(pending.current)
        pending.current = null
        setShow(true)
      }}
    >
      {rendered as ReactElement<{ className?: string }>}
    </CssTransition>
  )
}
