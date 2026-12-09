import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, withDirectives, type Directive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { vClickOutside, vIntersect, vMutate, vResize, vScroll } from '../../src/index.ts'
import { FakeIO } from '../motion/fake-waapi.ts'
import { pointer } from '../helpers.ts'

const wkState = (el: Element) => Object.getOwnPropertySymbols(el).filter((s) => s.description?.startsWith('wk-'))
const task = () => new Promise((r) => setTimeout(r, 0))
const frame = () => new Promise((r) => setTimeout(r, 32))

/** Mounts `<div class="host"><span class="inner" /></div>` + an outside button, with the directive on the host. */
function withHost<T>(dir: Directive, value: () => T, modifiers: Record<string, boolean> = {}, arg?: string) {
  return mount(
    defineComponent({
      setup: () => () => h('main', [withDirectives(h('div', { class: 'host' }, [h('span', { class: 'inner' })]), [[dir, value(), arg, modifiers]]), h('button', { class: 'outside' })]),
    }),
    { attachTo: document.body },
  )
}

describe('v-click-outside', () => {
  const press = (el: Element, init: PointerEventInit = {}) => el.dispatchEvent(pointer('pointerdown', init))
  const click = (el: Element, init: MouseEventInit = {}) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }))

  it('calls the handler after an outside click, deferred so the click reaches its own target first', async () => {
    const handler = vi.fn()
    const w = withHost(vClickOutside, () => handler)
    const out = w.find('.outside').element
    press(out)
    click(out)
    expect(handler).not.toHaveBeenCalled()
    await task()
    expect(handler).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('ignores clicks inside, and a press that started inside (text selection / slider drag released outside)', async () => {
    const handler = vi.fn()
    const w = withHost(vClickOutside, () => handler)
    press(w.find('.inner').element)
    click(w.find('.inner').element)
    press(w.find('.inner').element)
    click(w.find('.outside').element) // the click lands on the common ancestor / outside after a drag
    await task()
    expect(handler).not.toHaveBeenCalled()
    w.unmount()
  })

  it('`include` elements count as inside; `enabled` is checked at press time', async () => {
    const handler = vi.fn()
    const open = ref(false)
    let outside: Element | null = null
    const w = withHost(vClickOutside, () => ({ handler, include: () => [outside], enabled: () => open.value }))
    outside = w.find('.outside').element
    press(outside)
    click(outside)
    await task()
    expect(handler).not.toHaveBeenCalled()
    outside = null
    // the click that opens a panel must not close it: enabled was false when it was pressed
    press(document.body)
    open.value = true
    click(document.body)
    await task()
    expect(handler).not.toHaveBeenCalled()
    press(document.body)
    click(document.body)
    await task()
    expect(handler).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('long-press / right-click (`contextmenu`) counts once; middle click counts; right-click auxclick is not counted twice', async () => {
    const handler = vi.fn()
    const w = withHost(vClickOutside, () => handler)
    const out = w.find('.outside').element
    press(out, { button: 2 })
    out.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, button: 2 }))
    out.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }))
    await task()
    expect(handler).toHaveBeenCalledTimes(1)
    press(out, { button: 1 })
    out.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }))
    await task()
    expect(handler).toHaveBeenCalledTimes(2)
    w.unmount()
  })

  it('touch: a tap on a non-clickable area still counts (iOS sends no click), and a tap with a click counts once', async () => {
    vi.useFakeTimers()
    const handler = vi.fn()
    const w = withHost(vClickOutside, () => handler)
    press(document.body, { pointerType: 'touch' })
    document.body.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }))
    vi.advanceTimersByTime(400)
    expect(handler).toHaveBeenCalledTimes(1)
    press(document.body, { pointerType: 'touch' })
    document.body.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }))
    click(document.body)
    vi.advanceTimersByTime(400)
    expect(handler).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
    w.unmount()
  })

  it('a touch scroll is not a tap (pointercancel, no click, no pointerup)', async () => {
    vi.useFakeTimers()
    const handler = vi.fn()
    const w = withHost(vClickOutside, () => handler)
    press(document.body, { pointerType: 'touch' })
    document.body.dispatchEvent(pointer('pointercancel', { pointerType: 'touch' }))
    vi.advanceTimersByTime(400)
    expect(handler).not.toHaveBeenCalled()
    vi.useRealTimers()
    w.unmount()
  })

  it('inline handlers are swapped without losing a press in flight; unmount removes the listeners', async () => {
    const calls: number[] = []
    const n = ref(1)
    const w = withHost(vClickOutside, () => () => calls.push(n.value))
    press(document.body)
    n.value = 2
    await nextTick()
    click(document.body)
    await task()
    expect(calls).toEqual([2])
    const host = w.find('.host').element
    w.unmount()
    press(document.body)
    click(document.body)
    await task()
    expect(calls).toEqual([2])
    expect(wkState(host)).toHaveLength(0)
  })
})

describe('v-intersect', () => {
  afterEach(() => {
    delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
    FakeIO.all.length = 0
  })
  const install = () => ((globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO)

  it('reports (isIntersecting, entries, observer); `{ handler, options }` passes the options', () => {
    install()
    const handler = vi.fn()
    const w = withHost(vIntersect, () => ({ handler, options: { rootMargin: '10px', threshold: [0, 1] } }))
    expect(FakeIO.all[0]!.options).toEqual({ rootMargin: '10px', threshold: [0, 1] })
    FakeIO.all[0]!.trigger(true)
    expect(handler).toHaveBeenCalledWith(true, expect.any(Array), FakeIO.all[0])
    w.unmount()
    expect(FakeIO.all[0]!.disconnected).toBe(true)
  })

  it('`.quiet` skips the initial report; `.once` reports only becoming visible, then stops', () => {
    install()
    const quiet = vi.fn()
    const w1 = withHost(vIntersect, () => quiet, { quiet: true })
    FakeIO.all[0]!.trigger(false)
    expect(quiet).not.toHaveBeenCalled()
    FakeIO.all[0]!.trigger(true)
    expect(quiet).toHaveBeenCalledWith(true, expect.any(Array), expect.anything())
    w1.unmount()
    const once = vi.fn()
    const w2 = withHost(vIntersect, () => once, { once: true })
    FakeIO.all[1]!.trigger(false)
    expect(once).not.toHaveBeenCalled()
    FakeIO.all[1]!.trigger(true)
    expect(once).toHaveBeenCalledTimes(1)
    expect(FakeIO.all[1]!.disconnected).toBe(true)
    w2.unmount()
  })

  it('an inline handler does not re-create the observer (which would re-report and reset .once/.quiet); changed options do', async () => {
    install()
    const n = ref(0)
    const margin = ref('0px')
    const seen: number[] = []
    const w = withHost(vIntersect, () => ({ handler: () => seen.push(n.value), options: { rootMargin: margin.value } }), { quiet: true })
    FakeIO.all[0]!.trigger(true) // initial, quiet
    n.value = 5
    await nextTick()
    expect(FakeIO.all).toHaveLength(1)
    FakeIO.all[0]!.trigger(true)
    expect(seen).toEqual([5])
    margin.value = '20px'
    await nextTick()
    expect(FakeIO.all).toHaveLength(2)
    expect(FakeIO.all[0]!.disconnected).toBe(true)
    w.unmount()
  })
})

describe('v-mutate', () => {
  it('no modifiers: watches everything (children, attributes, text, subtree)', async () => {
    const handler = vi.fn()
    const w = withHost(vMutate, () => handler)
    const host = w.find('.host').element
    host.querySelector('.inner')!.setAttribute('data-x', '1')
    await task()
    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0]![0][0].type).toBe('attributes')
    w.unmount()
  })

  it('`.child` only: attribute changes are not reported', async () => {
    const handler = vi.fn()
    const w = withHost(vMutate, () => handler, { child: true })
    const host = w.find('.host').element
    host.setAttribute('data-x', '1')
    await task()
    expect(handler).not.toHaveBeenCalled()
    host.appendChild(document.createElement('i'))
    await task()
    expect(handler).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('`.immediate` calls on mount with no records; `.once` stops after the first change', async () => {
    const handler = vi.fn()
    const w = withHost(vMutate, () => handler, { attr: true, once: true, immediate: true })
    expect(handler).toHaveBeenCalledWith([], expect.anything())
    const host = w.find('.host').element
    host.setAttribute('data-x', '1')
    await task()
    host.setAttribute('data-x', '2')
    await task()
    expect(handler).toHaveBeenCalledTimes(2)
    w.unmount()
  })
})

describe('v-resize', () => {
  afterEach(() => {
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
  })

  it('`.window`: reports the window size on mount and on resize (batched per frame)', async () => {
    const handler = vi.fn()
    const w = withHost(vResize, () => handler, { window: true })
    await frame()
    expect(handler).toHaveBeenLastCalledWith({ width: window.innerWidth, height: window.innerHeight }, undefined)
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))
    await frame()
    expect(handler).toHaveBeenCalledTimes(2)
    w.unmount()
    window.dispatchEvent(new Event('resize'))
    await frame()
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('element size via ResizeObserver (content box, or `.border`); `.quiet` skips the first report', async () => {
    let cb: ResizeObserverCallback = () => {}
    const disconnect = vi.fn()
    ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      constructor(c: ResizeObserverCallback) {
        cb = c
      }
      observe() {}
      disconnect = disconnect
    }
    const handler = vi.fn()
    const w = withHost(vResize, () => handler, { border: true, quiet: true })
    const entry = (w: number) => ({ contentBoxSize: [{ inlineSize: w - 10, blockSize: 20 }], borderBoxSize: [{ inlineSize: w, blockSize: 30 }], contentRect: {} }) as unknown as ResizeObserverEntry
    cb([entry(100)], {} as ResizeObserver)
    await frame()
    expect(handler).not.toHaveBeenCalled()
    cb([entry(200)], {} as ResizeObserver)
    await frame()
    expect(handler).toHaveBeenCalledWith({ width: 200, height: 30 }, expect.anything())
    w.unmount()
    expect(disconnect).toHaveBeenCalled()
  })
})

describe('v-scroll', () => {
  it('window by default, with the scroll position', () => {
    const handler = vi.fn()
    const w = withHost(vScroll, () => handler)
    window.dispatchEvent(new Event('scroll'))
    expect(handler).toHaveBeenCalledWith(expect.any(Event), { x: window.scrollX, y: window.scrollY })
    w.unmount()
    window.dispatchEvent(new Event('scroll'))
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('`.self` listens on the element; `{ target }` on another container', () => {
    const self = vi.fn()
    const w1 = withHost(vScroll, () => self, { self: true })
    const host = w1.find('.host').element
    host.scrollTop = 40
    host.dispatchEvent(new Event('scroll'))
    expect(self).toHaveBeenCalledWith(expect.any(Event), { x: 0, y: 40 })
    window.dispatchEvent(new Event('scroll'))
    expect(self).toHaveBeenCalledTimes(1)
    w1.unmount()

    const box = document.createElement('div')
    box.id = 'scroller'
    document.body.appendChild(box)
    const target = vi.fn()
    const w2 = withHost(vScroll, () => ({ handler: target, target: '#scroller' }))
    box.dispatchEvent(new Event('scroll'))
    expect(target).toHaveBeenCalledTimes(1)
    w2.unmount()
    box.remove()
  })

  it('inline handlers are swapped in place', async () => {
    const n = ref(1)
    const seen: number[] = []
    const w = withHost(vScroll, () => () => seen.push(n.value))
    n.value = 2
    await nextTick()
    window.dispatchEvent(new Event('scroll'))
    expect(seen).toEqual([2])
    w.unmount()
  })
})
