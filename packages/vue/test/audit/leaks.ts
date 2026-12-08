/**
 * Tracks global side effects between `start()` and `stop()`:
 *  - listeners added to window / document / <html> / <body> and never removed
 *  - intervals never cleared
 *  - rAF callbacks still being scheduled after `stop()` (a loop that outlives its component)
 */
type Key = { target: EventTarget; type: string; listener: unknown; capture: boolean }

export interface LeakTracker {
  start(): void
  stop(): string[]
  rafAfterStop(): number
  uninstall(): void
}

const targetName = (t: EventTarget) =>
  t === window ? 'window' : t === document ? 'document' : t === document.documentElement ? '<html>' : t === document.body ? '<body>' : 'other'

export function installLeakTracker(): LeakTracker {
  // In Vitest's jsdom environment `window`/`globalThis` carry *bound copies* of addEventListener,
  // requestAnimationFrame, setInterval … so patching EventTarget.prototype alone misses calls like
  // `window.addEventListener(…)`. Patch the prototype (document, <html>, <body>) and the own
  // properties of both global objects.
  const proto = EventTarget.prototype
  const origAdd = proto.addEventListener
  const origRemove = proto.removeEventListener
  const globals = [...new Set([window, globalThis])] as Array<Record<string, unknown>>
  const saved = globals.map((g) => ({
    g,
    add: Object.getOwnPropertyDescriptor(g, 'addEventListener'),
    remove: Object.getOwnPropertyDescriptor(g, 'removeEventListener'),
    setInterval: g.setInterval as typeof window.setInterval,
    clearInterval: g.clearInterval as typeof window.clearInterval,
    raf: g.requestAnimationFrame as typeof window.requestAnimationFrame,
    // the original bound functions: `window` here is Vitest's global, not a jsdom EventTarget
    boundAdd: g.addEventListener as typeof window.addEventListener,
    boundRemove: g.removeEventListener as typeof window.removeEventListener,
  }))
  const realSetInterval = saved[0]!.setInterval
  const realClearInterval = saved[0]!.clearInterval

  let active = false
  let afterStop = false
  let rafAfter = 0
  const live: Key[] = []
  const intervals = new Map<unknown, string>()
  const isGlobal = (t: EventTarget) => t === window || t === document || t === document.documentElement || t === document.body
  const cap = (o: unknown) => (typeof o === 'boolean' ? o : Boolean((o as AddEventListenerOptions | undefined)?.capture))

  const track = (target: EventTarget, type: string, listener: unknown, options: unknown) => {
    if (!active || !isGlobal(target) || !listener) return
    const once = typeof options === 'object' && (options as AddEventListenerOptions | null)?.once
    if (!once) live.push({ target, type, listener, capture: cap(options) })
  }
  const untrack = (target: EventTarget, type: string, listener: unknown, options: unknown) => {
    const c = cap(options)
    const i = live.findIndex((k) => k.target === target && k.type === type && k.listener === listener && k.capture === c)
    if (i >= 0) live.splice(i, 1)
  }

  proto.addEventListener = function (this: EventTarget, type: string, listener: unknown, options?: unknown) {
    track(this, type, listener, options)
    return origAdd.call(this, type, listener as EventListener, options as AddEventListenerOptions)
  } as typeof proto.addEventListener
  proto.removeEventListener = function (this: EventTarget, type: string, listener: unknown, options?: unknown) {
    untrack(this, type, listener, options)
    return origRemove.call(this, type, listener as EventListener, options as EventListenerOptions)
  } as typeof proto.removeEventListener

  for (const { g, raf, boundAdd, boundRemove } of saved) {
    g.addEventListener = (type: string, listener: unknown, options?: unknown) => {
      track(window, type, listener, options)
      return boundAdd(type, listener as EventListener, options as AddEventListenerOptions)
    }
    g.removeEventListener = (type: string, listener: unknown, options?: unknown) => {
      untrack(window, type, listener, options)
      return boundRemove(type, listener as EventListener, options as EventListenerOptions)
    }
    g.setInterval = (fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      const id = realSetInterval(fn, ms, ...args)
      // jsdom drives requestAnimationFrame with its own internal interval: not ours to track
      // (and clearing it would silently stop every later rAF callback).
      if (active && !new Error().stack?.includes('/node_modules/jsdom/')) intervals.set(id, `setInterval(${ms}ms)`)
      return id
    }
    g.clearInterval = (id?: number) => {
      intervals.delete(id)
      return realClearInterval(id)
    }
    g.requestAnimationFrame = (cb: FrameRequestCallback) => {
      if (afterStop) rafAfter++
      return raf(cb)
    }
  }

  return {
    start() {
      live.length = 0
      intervals.clear()
      afterStop = false
      rafAfter = 0
      active = true
    },
    stop() {
      active = false
      const out = live.map((k) => `${targetName(k.target)} "${k.type}"${k.capture ? ' (capture)' : ''} listener not removed`)
      // Report only; never clear here (a test must not change what it measures).
      for (const d of intervals.values()) out.push(`${d} not cleared`)
      live.length = 0
      intervals.clear()
      rafAfter = 0
      afterStop = true
      return out
    },
    rafAfterStop() {
      afterStop = false
      return rafAfter
    },
    uninstall() {
      proto.addEventListener = origAdd
      proto.removeEventListener = origRemove
      for (const s of saved) {
        if (s.add) Object.defineProperty(s.g, 'addEventListener', s.add)
        else delete s.g.addEventListener
        if (s.remove) Object.defineProperty(s.g, 'removeEventListener', s.remove)
        else delete s.g.removeEventListener
        s.g.setInterval = s.setInterval
        s.g.clearInterval = s.clearInterval
        s.g.requestAnimationFrame = s.raf
      }
    },
  }
}

/**
 * Waits ~`n` animation frames. Uses timers, not rAF, so the audit itself never shows up as a
 * "rAF loop still running" (jsdom runs rAF callbacks on a ~16 ms timer anyway).
 */
export async function advanceFrames(n: number): Promise<void> {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 17))
}
