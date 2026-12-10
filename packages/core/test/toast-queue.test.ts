import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createToastQueue } from '../src/feedback/toast-queue.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('createToastQueue', () => {
  it('shows one at a time, FIFO, auto-dismissing', () => {
    const q = createToastQueue()
    const seen: Array<string | null> = []
    q.subscribe((t) => seen.push(t?.message ?? null))
    q.show('one')
    q.show('two')
    expect(q.current?.message).toBe('one')
    expect(q.pending).toHaveLength(1)
    vi.advanceTimersByTime(4000)
    expect(q.current?.message).toBe('two')
    vi.advanceTimersByTime(4000)
    expect(q.current).toBeNull()
    expect(seen).toEqual(['one', 'two', null])
  })

  it('gives messages with an action more time', () => {
    const q = createToastQueue()
    q.show({ message: 'Deleted', action: 'Undo' })
    vi.advanceTimersByTime(5000)
    expect(q.current).not.toBeNull()
    vi.advanceTimersByTime(2000)
    expect(q.current).toBeNull()
  })

  it('duration 0 persists and is closable', () => {
    const q = createToastQueue()
    q.show({ message: 'Offline', duration: 0 })
    vi.advanceTimersByTime(60_000)
    expect(q.current?.closable).toBe(true)
  })

  it('pause keeps the remaining time; nested pauses need matching resumes', () => {
    const q = createToastQueue({ duration: 1000 })
    q.show('hi')
    vi.advanceTimersByTime(600)
    q.pause()
    q.pause()
    vi.advanceTimersByTime(5000)
    q.resume()
    vi.advanceTimersByTime(5000)
    expect(q.current).not.toBeNull()
    q.resume()
    vi.advanceTimersByTime(399)
    expect(q.current).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(q.current).toBeNull()
  })

  it('named holds are idempotent and outlive the message; unnamed pauses end with it', () => {
    const q = createToastQueue({ duration: 1000 })
    q.show('one')
    q.show('two')
    q.pause('hidden')
    q.pause('hidden') // idempotent: one resume releases it
    q.pause() // unnamed, belongs to "one"
    expect(q.paused).toBe(true)
    q.dismiss() // "two" is promoted while the tab is still hidden
    expect(q.current?.message).toBe('two')
    vi.advanceTimersByTime(10_000)
    expect(q.current?.message).toBe('two') // its clock did not start in the background
    q.resume() // stray unnamed resume: no effect (the unnamed pause went with "one")
    expect(q.paused).toBe(true)
    q.resume('nope') // unknown hold: no effect
    q.resume('hidden')
    expect(q.paused).toBe(false)
    vi.advanceTimersByTime(999)
    expect(q.current?.message).toBe('two')
    vi.advanceTimersByTime(1)
    expect(q.current).toBeNull()
  })

  it('a hold mid-message keeps the remaining time across mixed pause kinds', () => {
    const q = createToastQueue({ duration: 1000 })
    q.show('hi')
    vi.advanceTimersByTime(300)
    q.pause('hover')
    vi.advanceTimersByTime(200)
    q.pause()
    q.resume('hover')
    vi.advanceTimersByTime(5000)
    expect(q.current).not.toBeNull() // still held by the unnamed pause
    q.resume()
    vi.advanceTimersByTime(699)
    expect(q.current).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(q.current).toBeNull()
  })

  it('de-duplicates and restarts the clock', () => {
    const q = createToastQueue({ duration: 1000 })
    const a = q.show('Saved')
    vi.advanceTimersByTime(900)
    expect(q.show('Saved')).toBe(a)
    vi.advanceTimersByTime(900)
    expect(q.current?.message).toBe('Saved')
    q.show('x')
    q.show('x')
    expect(q.pending).toHaveLength(1)
  })

  it('action runs the callback and reports the reason', () => {
    const q = createToastQueue()
    const onAction = vi.fn()
    const onDismiss = vi.fn()
    q.show({ message: 'Deleted', action: 'Undo', onAction, onDismiss })
    q.action()
    expect(onAction).toHaveBeenCalled()
    expect(onDismiss).toHaveBeenCalledWith('action')
  })

  it('urgent replaces the current message', () => {
    const q = createToastQueue()
    const onDismiss = vi.fn()
    q.show({ message: 'a', onDismiss })
    q.show('b')
    q.show({ message: 'Error!', urgent: true, politeness: 'assertive' })
    expect(onDismiss).toHaveBeenCalledWith('replaced')
    expect(q.current?.message).toBe('Error!')
    expect(q.pending.map((t) => t.message)).toEqual(['b'])
  })

  it('dismissing a queued id removes it; clear empties everything', () => {
    const q = createToastQueue()
    q.show('a')
    const b = q.show('b')
    q.show('c')
    q.dismiss(b)
    expect(q.pending.map((t) => t.message)).toEqual(['c'])
    q.clear()
    expect(q.current).toBeNull()
    expect(q.pending).toHaveLength(0)
  })

  it('caps the queue', () => {
    const q = createToastQueue({ maxQueue: 2 })
    ;['a', 'b', 'c', 'd'].forEach((m) => q.show(m))
    expect(q.pending.map((t) => t.message)).toEqual(['c', 'd'])
  })

  it('a message shown from onDismiss waits behind the queue (none is skipped or lost)', () => {
    const q = createToastQueue()
    const lost = vi.fn()
    q.show({ message: 'a', onDismiss: () => q.show('from callback') })
    q.show({ message: 'b', onDismiss: lost })
    q.dismiss()
    expect(q.current?.message).toBe('b')
    expect(q.pending.map((t) => t.message)).toEqual(['from callback'])
    expect(lost).not.toHaveBeenCalled()
  })

  it('every message reports its end once: removed while waiting, dropped by maxQueue, cleared', () => {
    const q = createToastQueue({ maxQueue: 1 })
    const r: string[] = []
    const track = (m: string) => ({ message: m, onDismiss: (why: string) => r.push(`${m}:${why}`) })
    q.show(track('a'))
    const b = q.show(track('b'))
    q.dismiss(b, 'close')
    q.show(track('c'))
    q.show(track('d')) // c is dropped
    q.clear()
    expect(r).toEqual(['b:close', 'c:dropped', 'd:cleared', 'a:cleared'])
  })

  describe('maxVisible (a stack)', () => {
    it('shows several at once, queues the rest, and fills the gap in order', () => {
      const q = createToastQueue({ maxVisible: 3 })
      const seen = vi.fn()
      q.subscribe(seen)
      ;['a', 'b', 'c', 'd', 'e'].forEach((m) => q.show(m))
      expect(q.maxVisible).toBe(3)
      expect(q.visible.map((t) => t.message)).toEqual(['a', 'b', 'c'])
      expect(q.current?.message).toBe('a')
      expect(q.pending.map((t) => t.message)).toEqual(['d', 'e'])
      q.dismiss(q.visible[1]!.id, 'close')
      expect(q.visible.map((t) => t.message)).toEqual(['a', 'c', 'd'])
      expect(seen).toHaveBeenCalledTimes(4) // a, b, c, then the swap — queueing d and e changed nothing visible
    })

    it('each visible message keeps its own clock; a pause holds all of them with their remaining time', () => {
      const q = createToastQueue({ maxVisible: 2 })
      q.show({ message: 'a', duration: 1000 })
      vi.advanceTimersByTime(600)
      q.show({ message: 'b', duration: 1000 })
      q.pause('hover')
      vi.advanceTimersByTime(5000)
      expect(q.visible).toHaveLength(2)
      q.resume('hover')
      vi.advanceTimersByTime(400)
      expect(q.visible.map((t) => t.message)).toEqual(['b'])
      vi.advanceTimersByTime(600)
      expect(q.visible).toHaveLength(0)
    })

    it('de-duplicates against every visible message; urgent replaces the oldest only when full', () => {
      const q = createToastQueue({ maxVisible: 2 })
      const a = q.show('a')
      expect(q.show('a')).toBe(a)
      const r = vi.fn()
      q.show({ message: 'now', urgent: true, onDismiss: r }) // room: no one is replaced
      expect(q.visible.map((t) => t.message)).toEqual(['a', 'now'])
      q.dismiss(a)
      q.show('x')
      expect(r).not.toHaveBeenCalled()
      q.show({ message: 'y', urgent: true }) // full: the oldest ('now') makes way
      expect(q.visible.map((t) => t.message)).toEqual(['x', 'y'])
      expect(r).toHaveBeenCalledWith('replaced')
    })

    it('dismiss() / action() without an id act on the oldest visible message', () => {
      const q = createToastQueue({ maxVisible: 2 })
      const onAction = vi.fn()
      q.show({ message: 'a', action: 'Undo', onAction })
      q.show('b')
      q.action()
      expect(onAction).toHaveBeenCalledOnce()
      expect(q.visible.map((t) => t.message)).toEqual(['b'])
      q.action('nope')
      q.dismiss()
      expect(q.visible).toHaveLength(0)
    })
  })

  describe("mode: 'instant'", () => {
    it('every new message is shown at once and the previous one makes way', () => {
      const q = createToastQueue({ mode: 'instant' })
      const r = vi.fn()
      q.show({ message: 'a', onDismiss: r })
      q.show('b')
      expect(q.current?.message).toBe('b')
      expect(q.pending).toHaveLength(0)
      expect(r).toHaveBeenCalledWith('replaced')
    })

    it('the same message again only restarts its clock', () => {
      const q = createToastQueue({ mode: 'instant' })
      const id = q.show({ message: 'Saved', duration: 1000 })
      vi.advanceTimersByTime(900)
      expect(q.show({ message: 'Saved', duration: 1000 })).toBe(id)
      vi.advanceTimersByTime(900)
      expect(q.current?.id).toBe(id)
    })
  })
})
