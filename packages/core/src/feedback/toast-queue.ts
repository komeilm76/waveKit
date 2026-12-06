/**
 * Framework-agnostic snackbar / toast queue.
 *
 * Design rules (M3 snackbar guidance + WCAG 2.2.1 "Timing Adjustable"):
 *  - one message visible at a time; the rest wait in FIFO order, so messages never stack up
 *    over content and every one is announced by screen readers
 *  - auto-dismiss after `duration` (4 s; 7 s when there is an action, because the user has
 *    to read *and* decide); `duration: 0` = stays until dismissed
 *  - the timer pauses while the user hovers / focuses / touches the message and while the
 *    page is hidden, and resumes with the *remaining* time
 *  - identical messages are de-duplicated (a failing save retried 5× shows one snackbar)
 *  - `urgent` messages replace the current one immediately
 */

export type ToastDismissReason = 'timeout' | 'action' | 'close' | 'swipe' | 'replaced' | 'programmatic'

export interface ToastOptions {
  message: string
  /** Label of the single action button. */
  action?: string
  onAction?: () => void
  /** Show a close (×) button. Defaults to true for persistent messages. */
  closable?: boolean
  /** Auto-dismiss delay in ms; 0 = never. */
  duration?: number
  /** `assertive` (errors) interrupts the screen reader; `polite` (default) waits. */
  politeness?: 'polite' | 'assertive'
  /** Replace the current message instead of waiting in the queue. */
  urgent?: boolean
  onDismiss?: (reason: ToastDismissReason) => void
  id?: string
}

export interface Toast extends ToastOptions {
  id: string
  duration: number
  closable: boolean
  politeness: 'polite' | 'assertive'
}

export interface ToastQueueOptions {
  duration?: number
  actionDuration?: number
  /** Max queued (not yet visible) messages; oldest are dropped beyond it. */
  maxQueue?: number
}

export interface ToastQueue {
  show(options: ToastOptions | string): string
  dismiss(id?: string, reason?: ToastDismissReason): void
  /** Activate the action of the current toast (calls onAction, then dismisses). */
  action(id?: string): void
  pause(): void
  resume(): void
  clear(): void
  readonly current: Toast | null
  readonly pending: readonly Toast[]
  subscribe(listener: (current: Toast | null) => void): () => void
}

let counter = 0

export function createToastQueue(options: ToastQueueOptions = {}): ToastQueue {
  const baseDuration = options.duration ?? 4000
  const actionDuration = options.actionDuration ?? 7000
  const maxQueue = options.maxQueue ?? 10
  const listeners = new Set<(t: Toast | null) => void>()
  let current: Toast | null = null
  let queue: Toast[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let remaining = 0
  let startedAt = 0
  let pauses = 0

  const emit = () => listeners.forEach((l) => l(current))

  function startTimer() {
    clearTimeout(timer)
    timer = undefined
    if (!current || current.duration <= 0 || pauses > 0) return
    startedAt = Date.now()
    const id = current.id
    timer = setTimeout(() => dismiss(id, 'timeout'), remaining)
  }

  function promote() {
    current = queue.shift() ?? null
    remaining = current?.duration ?? 0
    startTimer()
    emit()
  }

  function normalise(o: ToastOptions | string): Toast {
    const opts = typeof o === 'string' ? { message: o } : o
    const duration = opts.duration ?? (opts.action ? actionDuration : baseDuration)
    return {
      ...opts,
      id: opts.id ?? `wk-toast-${++counter}`,
      duration,
      closable: opts.closable ?? duration <= 0,
      politeness: opts.politeness ?? 'polite',
    }
  }

  function show(o: ToastOptions | string): string {
    const t = normalise(o)
    const same = (x: Toast) => x.message === t.message && x.action === t.action
    if (current && same(current) && !t.urgent) {
      remaining = current.duration // restart the clock instead of showing it twice
      startTimer()
      return current.id
    }
    const dup = queue.find(same)
    if (dup && !t.urgent) return dup.id
    if (t.urgent) {
      queue.unshift(t)
      if (current) dismiss(current.id, 'replaced')
      else promote()
      return t.id
    }
    queue.push(t)
    if (queue.length > maxQueue) queue.shift()
    if (!current) promote()
    return t.id
  }

  function dismiss(id?: string, reason: ToastDismissReason = 'programmatic') {
    if (!current) return
    if (id && id !== current.id) {
      queue = queue.filter((t) => t.id !== id)
      return
    }
    clearTimeout(timer)
    timer = undefined
    const t = current
    current = null
    pauses = 0
    t.onDismiss?.(reason)
    promote()
  }

  return {
    show,
    dismiss,
    action(id) {
      if (!current || (id && id !== current.id)) return
      current.onAction?.()
      dismiss(current.id, 'action')
    },
    pause() {
      pauses++
      if (pauses === 1 && timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
        remaining = Math.max(0, remaining - (Date.now() - startedAt))
      }
    },
    resume() {
      if (pauses === 0) return
      pauses--
      if (pauses === 0) startTimer()
    },
    clear() {
      queue = []
      if (current) dismiss(current.id, 'programmatic')
    },
    get current() {
      return current
    },
    get pending() {
      return queue
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
