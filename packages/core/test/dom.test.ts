// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachRipple } from '../src/dom/ripple.ts'
import { onDismiss } from '../src/dom/dismiss.ts'
import { createFocusTrap, getTabbable } from '../src/dom/focus-trap.ts'
import { isScrollLocked, lockScroll } from '../src/dom/scroll-lock.ts'
import { attachTilt } from '../src/dom/tilt.ts'

function pointer(type: string, init: Partial<PointerEventInit> = {}) {
  // jsdom may lack PointerEvent; MouseEvent + pointerType property is enough for our handlers.
  const Ctor = (globalThis.PointerEvent ?? MouseEvent) as typeof MouseEvent
  const e = new Ctor(type, { bubbles: true, cancelable: true, clientX: 10, clientY: 10, ...init })
  Object.defineProperty(e, 'pointerType', { value: init.pointerType ?? 'mouse' })
  return e
}

describe('attachRipple', () => {
  let host: HTMLButtonElement
  beforeEach(() => {
    vi.useFakeTimers()
    host = document.createElement('button')
    document.body.appendChild(host)
  })
  afterEach(() => {
    vi.useRealTimers()
    host.remove()
  })

  it('spawns a ripple on mouse press and removes it after release', () => {
    const detach = attachRipple(host)
    host.dispatchEvent(pointer('pointerdown'))
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(1)
    expect(host.querySelector('.wk-ripple-container')?.getAttribute('aria-hidden')).toBe('true')
    window.dispatchEvent(pointer('pointerup'))
    vi.advanceTimersByTime(1000)
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(0)
    detach()
    expect(host.querySelector('.wk-ripple-container')).toBeNull()
  })

  it('delays touch ripples and aborts them when a scroll starts (pointercancel)', () => {
    attachRipple(host)
    host.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(0)
    host.dispatchEvent(pointer('pointercancel', { pointerType: 'touch' }))
    vi.advanceTimersByTime(200)
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(0)
  })

  it('shows touch ripples after the delay', () => {
    attachRipple(host)
    host.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    vi.advanceTimersByTime(80)
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(1)
  })

  it('keyboard activation produces a centred ripple', () => {
    attachRipple(host)
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(1)
  })

  it('respects disabled()', () => {
    attachRipple(host, { disabled: () => true })
    host.dispatchEvent(pointer('pointerdown'))
    host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    expect(host.querySelectorAll('.wk-ripple')).toHaveLength(0)
  })
})

describe('createFocusTrap', () => {
  let container: HTMLDivElement
  let opener: HTMLButtonElement
  beforeEach(() => {
    opener = document.createElement('button')
    opener.textContent = 'open'
    container = document.createElement('div')
    container.innerHTML = '<button id="a">a</button><input id="b" /><button id="c" disabled>c</button><a id="d" href="#">d</a>'
    document.body.append(opener, container)
    opener.focus()
  })
  afterEach(() => {
    opener.remove()
    container.remove()
  })

  it('lists only tabbable elements', () => {
    expect(getTabbable(container).map((e) => e.id)).toEqual(['a', 'b', 'd'])
  })

  it('focuses the first tabbable, cycles with Tab, and restores focus', () => {
    const trap = createFocusTrap(container)
    trap.activate()
    expect(document.activeElement?.id).toBe('a')
    ;(container.querySelector('#d') as HTMLElement).focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement?.id).toBe('a')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement?.id).toBe('d')
    trap.deactivate()
    expect(document.activeElement).toBe(opener)
  })

  it('nested traps: only the top trap holds focus; closing it resumes the one below', () => {
    const outer = createFocusTrap(container)
    outer.activate()
    const inner = document.createElement('div')
    inner.innerHTML = '<button id="x">x</button><button id="y">y</button>'
    document.body.append(inner)
    const innerTrap = createFocusTrap(inner)
    innerTrap.activate()
    expect(document.activeElement?.id).toBe('x')
    // focus escaping to the outer container is pulled back into the inner one (no ping-pong)
    ;(container.querySelector('#b') as HTMLElement).focus()
    expect(document.activeElement?.id).toBe('x')
    innerTrap.deactivate()
    expect(container.contains(document.activeElement)).toBe(true)
    outer.deactivate()
    inner.remove()
  })

  it('focus in a layer opened from inside the trap (a teleported menu) stays there', () => {
    const trap = createFocusTrap(container)
    trap.activate()
    // a menu surface teleported to <body>, anchored to a button inside the trap
    const anchor = container.querySelector<HTMLElement>('#a')!
    const menu = document.createElement('div')
    menu.innerHTML = '<div id="m1" tabindex="-1">one</div>'
    document.body.append(menu)
    const stop = onDismiss({ inside: () => [menu, anchor], onDismiss: () => {} })
    ;(menu.querySelector('#m1') as HTMLElement).focus()
    expect(document.activeElement?.id).toBe('m1')
    // a submenu anchored to an item of that menu counts too
    const sub = document.createElement('div')
    sub.innerHTML = '<div id="s1" tabindex="-1">sub</div>'
    document.body.append(sub)
    const stopSub = onDismiss({ inside: () => [sub, menu.querySelector('#m1')], onDismiss: () => {} })
    ;(sub.querySelector('#s1') as HTMLElement).focus()
    expect(document.activeElement?.id).toBe('s1')
    stopSub()
    stop()
    sub.remove()
    menu.remove()
    trap.deactivate()
  })

  it('a layer that was not opened from inside the trap does not let focus escape', () => {
    const trap = createFocusTrap(container)
    trap.activate()
    const outsideAnchor = document.createElement('button')
    const menu = document.createElement('div')
    menu.innerHTML = '<div id="m2" tabindex="-1">one</div>'
    document.body.append(outsideAnchor, menu)
    const stop = onDismiss({ inside: () => [menu, outsideAnchor], onDismiss: () => {} })
    ;(menu.querySelector('#m2') as HTMLElement).focus()
    expect(document.activeElement?.id).toBe('a')
    stop()
    menu.remove()
    outsideAnchor.remove()
    trap.deactivate()
  })

  it('honours [autofocus]', () => {
    container.querySelector('#b')!.setAttribute('autofocus', '')
    const trap = createFocusTrap(container)
    trap.activate()
    expect(document.activeElement?.id).toBe('b')
    trap.deactivate()
  })
})

describe('lockScroll', () => {
  it('is reference counted', () => {
    const a = lockScroll()
    const b = lockScroll()
    expect(document.documentElement.style.overflow).toBe('hidden')
    a()
    a() // idempotent
    expect(isScrollLocked()).toBe(true)
    b()
    expect(isScrollLocked()).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
  })
  it('keeps the scrollbar gutter (side-agnostic, so RTL left scrollbars work) and restores it', () => {
    const root = document.documentElement
    const iw = vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1015)
    Object.defineProperty(root, 'clientWidth', { configurable: true, get: () => 1000 })
    const supports = vi.spyOn(CSS, 'supports').mockReturnValue(true)
    const release = lockScroll()
    expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('stable')
    expect(root.style.paddingRight).toBe('') // no physical padding hack
    release()
    expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('')
    // fallback: adds to the author padding instead of replacing it
    supports.mockReturnValue(false)
    root.style.paddingRight = '10px'
    const r2 = lockScroll()
    expect(root.style.paddingRight).toBe('25px')
    r2()
    expect(root.style.paddingRight).toBe('10px')
    root.style.paddingRight = ''
    supports.mockRestore()
    iw.mockRestore()
    delete (root as unknown as Record<string, unknown>).clientWidth
  })
})

describe('attachTilt', () => {
  it('ignores touch and reacts to mouse', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} })
    const detach = attachTilt(el)
    el.dispatchEvent(pointer('pointermove', { pointerType: 'touch', clientX: 100, clientY: 0 }))
    expect(el.style.getPropertyValue('--wk-tilt-active')).toBe('')
    el.dispatchEvent(pointer('pointermove', { pointerType: 'mouse', clientX: 100, clientY: 0 }))
    expect(el.style.getPropertyValue('--wk-tilt-active')).toBe('1')
    expect(el.style.getPropertyValue('--wk-glare-x')).toBe('100.0%')
    detach()
    el.remove()
  })
})
