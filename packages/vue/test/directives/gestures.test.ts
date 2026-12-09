import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, withDirectives, type Directive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { vDrag, vTouch, vTouchHold, type DragPosition } from '../../src/index.ts'
import { pointer } from '../helpers.ts'

function host(dir: Directive, value: () => unknown, modifiers: Record<string, boolean> = {}, children: () => unknown[] = () => []) {
  return mount(defineComponent({ setup: () => () => withDirectives(h('div', { class: 'host', tabindex: 0 }, children() as never), [[dir, value(), undefined, modifiers]]) }), { attachTo: document.body })
}

/** A TouchEvent with the fields the directive reads (jsdom has no Touch constructor). */
function touch(type: string, points: Array<[number, number]>, t: number, changed = points) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  const list = (p: Array<[number, number]>) => p.map(([clientX, clientY]) => ({ clientX, clientY }))
  Object.defineProperties(e, {
    touches: { value: type === 'touchend' || type === 'touchcancel' ? [] : list(points) },
    changedTouches: { value: list(changed) },
    timeStamp: { value: t },
  })
  return e
}

describe('v-touch', () => {
  const swipe = (el: Element, from: [number, number], to: [number, number], ms = 200) => {
    el.dispatchEvent(touch('touchstart', [from], 0))
    el.dispatchEvent(touch('touchmove', [to], ms / 2))
    el.dispatchEvent(touch('touchend', [], ms, [to]))
  }

  it('swipes in four directions (the WTabs/WCalendar rule: mostly one axis, long enough or a flick)', () => {
    const h4 = { left: vi.fn(), right: vi.fn(), up: vi.fn(), down: vi.fn(), start: vi.fn(), move: vi.fn(), end: vi.fn() }
    const w = host(vTouch, () => h4)
    swipe(w.element, [200, 100], [100, 110])
    swipe(w.element, [100, 100], [200, 90])
    swipe(w.element, [100, 300], [105, 200])
    swipe(w.element, [100, 100], [95, 200])
    expect([h4.left, h4.right, h4.up, h4.down].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1])
    expect(h4.start).toHaveBeenCalledTimes(4)
    expect(h4.end).toHaveBeenCalledTimes(4)
    expect(h4.left.mock.calls[0]![0]).toMatchObject({ dx: -100, dy: 10, duration: 200 })
    w.unmount()
  })

  it('short, slow or diagonal movements are not swipes', () => {
    const left = vi.fn()
    const w = host(vTouch, () => ({ left }))
    swipe(w.element, [100, 100], [80, 100]) // 20 px
    swipe(w.element, [200, 100], [140, 100], 2000) // 60 px in 2 s
    swipe(w.element, [200, 100], [120, 160]) // diagonal
    expect(left).not.toHaveBeenCalled()
    w.unmount()
  })

  it('a second finger (pinch) cancels; a native scroll inside cancels that axis', () => {
    const left = vi.fn()
    const w = host(vTouch, () => ({ left }), {}, () => [h('div', { class: 'scroller' })])
    const el = w.element
    el.dispatchEvent(touch('touchstart', [[200, 100]], 0))
    el.dispatchEvent(touch('touchstart', [[200, 100], [300, 100]], 10))
    el.dispatchEvent(touch('touchend', [], 100, [[100, 100]]))
    expect(left).not.toHaveBeenCalled()
    const scroller = w.find('.scroller').element as HTMLElement
    scroller.dispatchEvent(touch('touchstart', [[200, 100]], 0))
    scroller.scrollLeft = 50 // the inner carousel scrolled natively
    Object.defineProperty(scroller, 'scrollLeft', { value: 50, configurable: true })
    scroller.dispatchEvent(touch('touchend', [], 200, [[100, 100]]))
    expect(left).not.toHaveBeenCalled()
    w.unmount()
  })

  it('`.mouse`: mouse drags swipe too, and the click after a swipe is swallowed', () => {
    const left = vi.fn()
    const click = vi.fn()
    const w = host(vTouch, () => ({ left }), { mouse: true })
    w.element.addEventListener('click', click)
    w.element.dispatchEvent(pointer('pointerdown', { clientX: 200, clientY: 100 }))
    window.dispatchEvent(pointer('pointerup', { clientX: 100, clientY: 100 }))
    w.element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(left).toHaveBeenCalledTimes(1)
    expect(click).not.toHaveBeenCalled()
    w.unmount()
  })

  it('without `.mouse`, mouse drags are ignored; inline handlers are swapped mid-gesture', async () => {
    const n = ref(1)
    const seen: number[] = []
    const w = host(vTouch, () => ({ left: () => seen.push(n.value) }))
    w.element.dispatchEvent(pointer('pointerdown', { clientX: 200 }))
    window.dispatchEvent(pointer('pointerup', { clientX: 100 }))
    expect(seen).toEqual([])
    w.element.dispatchEvent(touch('touchstart', [[200, 100]], 0))
    n.value = 2
    await nextTick()
    w.element.dispatchEvent(touch('touchend', [], 200, [[100, 100]]))
    expect(seen).toEqual([2])
    w.unmount()
  })
})

describe('v-touch-hold', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const down = (el: Element, init: PointerEventInit = {}) => el.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', clientX: 10, clientY: 10, ...init }))
  const up = (init: PointerEventInit = {}) => window.dispatchEvent(pointer('pointerup', { pointerType: 'touch', clientX: 10, clientY: 10, ...init }))

  it('fires after the hold time; locks callout/selection only during the press', () => {
    const handler = vi.fn()
    const w = host(vTouchHold, () => ({ handler, duration: 400 }))
    const el = w.element as HTMLElement
    down(el)
    expect(el.style.userSelect).toBe('none')
    vi.advanceTimersByTime(399)
    expect(handler).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(handler).toHaveBeenCalledTimes(1)
    up()
    expect(el.style.userSelect).toBe('')
    w.unmount()
  })

  it('cancels on release, on moving past the touch slop (8 px), on a second finger and on pointercancel', () => {
    const handler = vi.fn()
    const cancel = vi.fn()
    const w = host(vTouchHold, () => ({ handler, cancel }))
    const el = w.element
    down(el)
    up()
    window.dispatchEvent(pointer('pointermove', { pointerType: 'touch', clientX: 17, clientY: 10 }))
    down(el)
    window.dispatchEvent(pointer('pointermove', { pointerType: 'touch', clientX: 17, clientY: 10 })) // 7 px: still a hold
    window.dispatchEvent(pointer('pointermove', { pointerType: 'touch', clientX: 19, clientY: 10 }))
    down(el)
    down(el, { pointerId: 2 })
    down(el)
    window.dispatchEvent(pointer('pointercancel', { pointerType: 'touch' }))
    vi.advanceTimersByTime(1000)
    expect(handler).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledTimes(4)
    w.unmount()
  })

  it('mouse presses are ignored unless `.mouse`', () => {
    const handler = vi.fn()
    const w1 = host(vTouchHold, () => handler)
    down(w1.element, { pointerType: 'mouse' })
    vi.advanceTimersByTime(600)
    expect(handler).not.toHaveBeenCalled()
    w1.unmount()
    const w2 = host(vTouchHold, () => handler, { mouse: true })
    down(w2.element, { pointerType: 'mouse' })
    vi.advanceTimersByTime(600)
    expect(handler).toHaveBeenCalledTimes(1)
    w2.unmount()
  })

  it('a hold never also activates the element: the following click and the long-press context menu are swallowed', () => {
    const click = vi.fn()
    const w = host(vTouchHold, () => () => {})
    const el = w.element
    el.addEventListener('click', click)
    down(el)
    vi.advanceTimersByTime(500)
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    el.dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(true)
    up()
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(click).not.toHaveBeenCalled()
    // …but a later, ordinary right-click is not swallowed
    vi.advanceTimersByTime(400)
    const later = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    el.dispatchEvent(later)
    expect(later.defaultPrevented).toBe(false)
    w.unmount()
  })

  it('nested holds: the innermost claims the press', () => {
    const outer = vi.fn()
    const inner = vi.fn()
    const w = mount(
      defineComponent({ setup: () => () => withDirectives(h('div', [withDirectives(h('span', { class: 'inner' }), [[vTouchHold, inner]])]), [[vTouchHold, outer]]) }),
      { attachTo: document.body },
    )
    down(w.find('.inner').element)
    vi.advanceTimersByTime(500)
    expect(inner).toHaveBeenCalledTimes(1)
    expect(outer).not.toHaveBeenCalled()
    up()
    w.unmount()
  })

  it('a re-render with a new inline handler does not cancel the press in progress', async () => {
    const n = ref(1)
    const seen: number[] = []
    const w = host(vTouchHold, () => () => seen.push(n.value))
    down(w.element)
    vi.advanceTimersByTime(200)
    n.value = 2
    await nextTick()
    vi.advanceTimersByTime(300)
    expect(seen).toEqual([2])
    up()
    w.unmount()
  })
})

describe('v-drag', () => {
  /** `translate` as [x, y] (CSSOM normalises "16px 0px" to "16px"). */
  const at = (el: HTMLElement) => {
    const [x = '0', y = '0'] = el.style.translate.split(' ')
    return [Math.round(parseFloat(x) || 0), Math.round(parseFloat(y) || 0)]
  }
  const press = (el: Element, x: number, y: number, init: PointerEventInit = {}) => el.dispatchEvent(pointer('pointerdown', { clientX: x, clientY: y, isPrimary: true, ...init }))
  const move = (el: Element, x: number, y: number, init: PointerEventInit = {}) => el.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y, ...init }))
  const release = (el: Element, x: number, y: number) => el.dispatchEvent(pointer('pointerup', { clientX: x, clientY: y }))

  it('moves with `translate` after the slop, starting where the slop ended (no jump); reports start/move/end', () => {
    const events: Array<[string, DragPosition]> = []
    const w = host(vDrag, () => ({ onStart: (p: DragPosition) => events.push(['start', p]), onMove: (p: DragPosition) => events.push(['move', p]), onEnd: (p: DragPosition) => events.push(['end', p]) }))
    const el = w.element as HTMLElement
    press(el, 0, 0)
    move(el, 3, 0) // inside the 4 px mouse slop
    expect(el.style.translate).toBe('')
    move(el, 20, 0)
    expect(at(el)).toEqual([16, 0])
    expect(el.hasAttribute('data-wk-dragging')).toBe(true)
    release(el, 20, 0)
    expect(el.hasAttribute('data-wk-dragging')).toBe(false)
    expect(events.map(([k]) => k)).toEqual(['start', 'move', 'end'])
    expect(events[2]![1]).toMatchObject({ x: 16, y: 0, dx: 16, source: 'pointer' })
    // the next drag continues from there
    press(el, 100, 100)
    move(el, 100, 150)
    expect(at(el)).toEqual([16, 46])
    release(el, 100, 150)
    w.unmount()
  })

  it('the click after a drag is swallowed; a plain click is not', () => {
    const click = vi.fn()
    const w = host(vDrag, () => true)
    const el = w.element
    el.addEventListener('click', click)
    press(el, 0, 0)
    release(el, 0, 0)
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(click).toHaveBeenCalledTimes(1)
    press(el, 0, 0)
    move(el, 30, 0)
    release(el, 30, 0)
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(click).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('`.x` locks the axis (and on touch, vertical movement is left to page scrolling); touch-action keeps pinch-zoom', () => {
    const w = host(vDrag, () => true, { x: true })
    const el = w.element as HTMLElement
    expect(el.style.touchAction).toBe('pan-y pinch-zoom')
    press(el, 0, 0)
    move(el, 10, 30) // a mouse never scrolls: a diagonal mouse drag still drags, horizontally only
    move(el, 60, 40)
    expect(at(el)[1]).toBe(0)
    expect(at(el)[0]).toBeGreaterThan(55)
    release(el, 60, 40)
    const before = at(el)
    press(el, 0, 0, { pointerType: 'touch' })
    move(el, 2, 30, { pointerType: 'touch' }) // mostly vertical on touch: the page scrolls, no drag
    move(el, 60, 30, { pointerType: 'touch' })
    expect(at(el)).toEqual(before)
    w.unmount()
  })

  it('`grid` snaps; `bounds: parent` keeps it inside', () => {
    const w = mount(defineComponent({ setup: () => () => h('section', { class: 'parent' }, [withDirectives(h('div', { class: 'el' }), [[vDrag, { grid: 10, bounds: 'parent' }]])]) }), { attachTo: document.body })
    const parent = w.find('.parent').element as HTMLElement
    const el = w.find('.el').element as HTMLElement
    const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) })
    vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 200, 100))
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 50, 50))
    press(el, 0, 0)
    move(el, 27, 0)
    expect(at(el)).toEqual([20, 0]) // 27 - 4 slop = 23 → 20
    move(el, 500, 500)
    expect(at(el)).toEqual([150, 50]) // clamped to the parent (200-50, 100-50)
    move(el, -100, -100)
    expect(el.style.translate).toBe('') // back at 0,0
    release(el, -100, -100)
    w.unmount()
  })

  it('handle, and presses on form controls never start a drag', () => {
    const w = host(vDrag, () => true, { handle: true }, () => [h('header', { 'data-drag-handle': '' }, [h('button', { class: 'btn' })]), h('p', { class: 'body' })])
    const el = w.element as HTMLElement
    const body = w.find('.body').element
    press(body, 0, 0)
    move(el, 50, 0)
    expect(el.style.translate).toBe('')
    release(el, 50, 0)
    press(w.find('.btn').element, 0, 0)
    move(el, 50, 0)
    expect(el.style.translate).toBe('')
    release(el, 50, 0)
    press(w.find('header').element, 0, 0)
    move(el, 50, 0)
    expect(at(el)).toEqual([46, 0])
    expect((w.find('header').element as HTMLElement).style.touchAction).toBe('pinch-zoom')
    release(el, 50, 0)
    w.unmount()
  })

  it('Escape and pointercancel snap back to where the drag started', () => {
    const onEnd = vi.fn()
    const w = host(vDrag, () => ({ onEnd }))
    const el = w.element as HTMLElement
    press(el, 0, 0)
    move(el, 50, 0)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(el.style.translate).toBe('')
    expect(onEnd).toHaveBeenLastCalledWith(expect.objectContaining({ cancelled: true, x: 0 }))
    press(el, 0, 0)
    move(el, 50, 0)
    el.dispatchEvent(pointer('pointercancel'))
    expect(el.style.translate).toBe('')
    w.unmount()
  })

  it('keyboard: arrows move 8 px (×4 with Shift, the grid step with `grid`), respecting the axis', () => {
    const onEnd = vi.fn()
    const w = host(vDrag, () => ({ onEnd }), { y: true })
    const el = w.element as HTMLElement
    const key = (key: string, shiftKey = false) => el.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
    key('ArrowDown')
    expect(at(el)).toEqual([0, 8])
    key('ArrowDown', true)
    expect(at(el)).toEqual([0, 40])
    key('ArrowRight') // other axis: ignored
    expect(at(el)).toEqual([0, 40])
    expect(onEnd).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'keyboard', y: 40, dy: 32 }))
    w.unmount()
  })

  it('controlled `position`, and `disabled`', async () => {
    const pos = ref({ x: 10, y: 20 })
    const disabled = ref(false)
    const w = host(vDrag, () => ({ position: pos.value, disabled: disabled.value }))
    const el = w.element as HTMLElement
    expect(at(el)).toEqual([10, 20])
    pos.value = { x: 0, y: 0 }
    await nextTick()
    expect(el.style.translate).toBe('')
    disabled.value = true
    await nextTick()
    press(el, 0, 0)
    move(el, 50, 0)
    expect(el.style.translate).toBe('')
    w.unmount()
  })
})
