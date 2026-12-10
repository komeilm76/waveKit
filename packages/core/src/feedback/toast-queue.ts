/**
 * Framework-agnostic snackbar / toast queue.
 *
 * Design rules (M3 snackbar guidance + WCAG 2.2.1 "Timing Adjustable"):
 *  - by default one message is visible at a time; the rest wait in FIFO order, so messages never
 *    stack up over content and every one is announced by screen readers. `maxVisible` > 1 allows a
 *    stack (several at once, still queued beyond that); each visible message keeps its own clock
 *  - `mode: 'instant'` shows every new message straight away: when there is no room, the oldest
 *    visible one makes way (reason `replaced`). `queue` (default) lets it wait its turn
 *  - auto-dismiss after `duration` (4 s; 7 s when there is an action, because the user has
 *    to read *and* decide); `duration: 0` = stays until dismissed
 *  - the timer pauses while the user hovers / focuses / touches the message and while the
 *    page is hidden, and resumes with the *remaining* time (a pause holds every visible clock)
 *  - pauses come in two kinds: unnamed `pause()` calls are counted and belong to the visible
 *    message(s) (cleared once none is left); named holds — `pause('hidden')` — are idempotent per
 *    name and belong to the page / user, so they carry over to the next message (a message promoted
 *    while the tab is hidden must not start its clock in the background)
 *  - identical messages are de-duplicated (a failing save retried 5× shows one snackbar)
 *  - `urgent` messages are shown immediately, replacing the oldest visible one if there is no room
 *  - every message reports how it ended exactly once (`onDismiss`): also when it is removed while
 *    waiting, dropped by `maxQueue` (`dropped`) or removed by `clear()` (`cleared`)
 */

export type ToastDismissReason = 'timeout' | 'action' | 'close' | 'swipe' | 'replaced' | 'programmatic' | 'cleared' | 'dropped'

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
  /** Show it now: replace the oldest visible message when there is no room. */
  urgent?: boolean
  onDismiss?: (reason: ToastDismissReason) => void
  id?: string
  /** Rendered by its own component (e.g. a `WSnackbar`), not by hosts. Owned messages share the
   *  queue's slot and timing but are never merged with an identical message. */
  owner?: string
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
  /** Max queued (not yet visible) messages; the oldest are dropped beyond it (reason `dropped`). */
  maxQueue?: number
  /** Messages on screen at once (default 1, the M3 rule). Above 1 they stack. */
  maxVisible?: number
  /** `queue` (default): a new message waits for room. `instant`: it is shown at once, and the
   *  oldest visible message makes way (reason `replaced`). */
  mode?: 'queue' | 'instant'
}

export interface ToastQueue {
  show(options: ToastOptions | string): string
  /** Dismiss a message (visible or waiting); without an id, the oldest visible one. */
  dismiss(id?: string, reason?: ToastDismissReason): void
  /** Activate the action of a visible toast (calls onAction, then dismisses); default the oldest. */
  action(id?: string): void
  /** Pause the clock. Unnamed calls are counted (match each with `resume()`) and end with the
   *  visible message(s); a named hold (`'hover'`, `'hidden'`…) is set once and outlives messages. */
  pause(hold?: string): void
  resume(hold?: string): void
  /** Whether the clock is held right now. */
  readonly paused: boolean
  /** Dismiss everything, visible and waiting (reason `cleared`). */
  clear(): void
  /** The oldest visible message (the only one with `maxVisible: 1`). */
  readonly current: Toast | null
  /** Every visible message, oldest first. */
  readonly visible: readonly Toast[]
  readonly pending: readonly Toast[]
  readonly maxVisible: number
  /** Called whenever the visible messages change (with the oldest visible one). */
  subscribe(listener: (current: Toast | null) => void): () => void
}

let counter = 0

interface Slot {
  toast: Toast
  remaining: number
  startedAt: number
  timer: ReturnType<typeof setTimeout> | undefined
}

export function createToastQueue(options: ToastQueueOptions = {}): ToastQueue {
  const baseDuration = options.duration ?? 4000
  const actionDuration = options.actionDuration ?? 7000
  const maxQueue = options.maxQueue ?? 10
  const maxVisible = Math.max(1, Math.floor(options.maxVisible ?? 1))
  const instant = options.mode === 'instant'
  const listeners = new Set<(t: Toast | null) => void>()
  let visible: Slot[] = []
  let queue: Toast[] = []
  let pauses = 0
  const holds = new Set<string>()
  const isPaused = () => pauses > 0 || holds.size > 0

  const current = () => visible[0]?.toast ?? null
  const emit = () => {
    const c = current()
    listeners.forEach((l) => l(c))
  }

  function arm(s: Slot) {
    clearTimeout(s.timer)
    s.timer = undefined
    if (s.toast.duration <= 0 || isPaused()) return
    s.startedAt = Date.now()
    const id = s.toast.id
    s.timer = setTimeout(() => dismiss(id, 'timeout'), s.remaining)
  }
  function freeze(s: Slot) {
    if (s.timer === undefined) return
    clearTimeout(s.timer)
    s.timer = undefined
    s.remaining = Math.max(0, s.remaining - (Date.now() - s.startedAt))
  }

  /** Move waiting messages on screen while there is room. */
  function fill(): boolean {
    let changed = false
    while (visible.length < maxVisible && queue.length) {
      const toast = queue.shift()!
      const s: Slot = { toast, remaining: toast.duration, startedAt: 0, timer: undefined }
      visible.push(s)
      arm(s)
      changed = true
    }
    return changed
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
    const same = (x: Toast) => !t.owner && !x.owner && x.message === t.message && x.action === t.action
    const shown = visible.find((s) => same(s.toast))
    if (shown && !t.urgent) {
      shown.remaining = shown.toast.duration // restart the clock instead of showing it twice
      arm(shown)
      return shown.toast.id
    }
    const dup = queue.find(same)
    if (dup && !t.urgent) return dup.id
    if (t.urgent || instant) {
      queue.unshift(t)
      if (visible.length >= maxVisible) dismiss(visible[0]!.toast.id, 'replaced') // fills in t
      else if (fill()) emit()
      return t.id
    }
    queue.push(t)
    if (queue.length > maxQueue) queue.shift()!.onDismiss?.('dropped')
    if (fill()) emit()
    return t.id
  }

  function dismiss(id?: string, reason: ToastDismissReason = 'programmatic') {
    const key = id ?? visible[0]?.toast.id
    if (key === undefined) return
    const i = visible.findIndex((s) => s.toast.id === key)
    if (i < 0) {
      const q = queue.findIndex((t) => t.id === key)
      if (q >= 0) queue.splice(q, 1)[0]!.onDismiss?.(reason)
      return
    }
    const [s] = visible.splice(i, 1) as [Slot]
    clearTimeout(s.timer)
    if (!visible.length) pauses = 0 // unnamed pauses belonged to the visible message(s); named holds stay
    // Promote before the callback: a message shown from onDismiss queues behind the waiting ones
    // (promoting after it would skip — and silently lose — the message promoted in between).
    fill()
    s.toast.onDismiss?.(reason)
    emit()
  }

  return {
    show,
    dismiss,
    action(id) {
      const s = id === undefined ? visible[0] : visible.find((v) => v.toast.id === id)
      if (!s) return
      s.toast.onAction?.()
      dismiss(s.toast.id, 'action')
    },
    pause(hold) {
      if (hold !== undefined) {
        if (holds.has(hold)) return
        holds.add(hold)
      } else pauses++
      visible.forEach(freeze)
    },
    resume(hold) {
      if (hold !== undefined) {
        if (!holds.delete(hold)) return
      } else {
        if (pauses === 0) return
        pauses--
      }
      if (!isPaused()) visible.forEach(arm)
    },
    get paused() {
      return isPaused()
    },
    clear() {
      const waiting = queue
      queue = []
      waiting.forEach((t) => t.onDismiss?.('cleared'))
      while (visible.length) dismiss(visible[0]!.toast.id, 'cleared')
    },
    get current() {
      return current()
    },
    get visible() {
      return visible.map((s) => s.toast)
    },
    get pending() {
      return queue
    },
    maxVisible,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
