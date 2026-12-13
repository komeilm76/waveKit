// @vitest-environment jsdom
/**
 * Interactive glass (createGlassTouch): the hover light, the press bloom and the swell that a glass
 * surface writes on itself under the pointer (docs/Knowledge/liquid-glass.md §19).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createGlassTouch, GLASS_SWELL_MAX, glassSwell, type GlassPointerEvent } from '../src/glass/touch.ts'

function surface(width = 300, height = 56, left = 10, top = 20): HTMLElement {
  const el = document.createElement('div')
  Object.defineProperty(el, 'offsetWidth', { value: width })
  Object.defineProperty(el, 'offsetHeight', { value: height })
  el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
  document.body.append(el)
  return el
}
const ev = (el: HTMLElement, init: Partial<GlassPointerEvent> = {}): GlassPointerEvent => ({
  currentTarget: el,
  target: el,
  clientX: 40,
  clientY: 30,
  pointerType: 'mouse',
  button: 0,
  ...init,
})
afterEach(() => document.body.replaceChildren())

describe('glassSwell', () => {
  it('grows a surface by the same few px whatever its width, capped for tiny ones', () => {
    expect(glassSwell(300, 6)).toBe(1.02)
    expect(glassSwell(600, 6)).toBe(1.01)
    expect(glassSwell(20, 6)).toBe(GLASS_SWELL_MAX)
    expect(glassSwell(0, 6)).toBe(1)
    expect(glassSwell(300, 0)).toBe(1)
  })
})

describe('createGlassTouch', () => {
  it('hover (mouse, pen) lights the surface at the pointer, in its own box; touch never hovers', () => {
    const el = surface()
    const t = createGlassTouch()
    t.pointerenter(ev(el, { pointerType: 'touch' }))
    expect(el.hasAttribute('data-glass-hover')).toBe(false)
    t.pointerenter(ev(el, { pointerType: 'pen' }))
    expect(el.hasAttribute('data-glass-hover')).toBe(true)
    t.destroy()
    t.pointermove(ev(el, { clientX: 110, clientY: 48 }))
    return new Promise<void>((done) =>
      requestAnimationFrame(() => {
        expect(el.style.getPropertyValue('--_gx')).toBe('100px')
        expect(el.style.getPropertyValue('--_gy')).toBe('28px')
        t.pointerleave(ev(el))
        expect(el.hasAttribute('data-glass-hover')).toBe(false)
        done()
      }),
    )
  })

  it('a press blooms from its point and swells the surface until released anywhere', () => {
    const el = surface()
    const t = createGlassTouch()
    t.pointerdown(ev(el, { clientX: 70, clientY: 40, pointerType: 'touch' }))
    expect(el.hasAttribute('data-glass-press')).toBe(true)
    expect(el.style.getPropertyValue('--_gx')).toBe('60px')
    expect(el.style.getPropertyValue('--_gy')).toBe('20px')
    expect(el.style.getPropertyValue('--_swell')).toBe('1.02')
    window.dispatchEvent(new Event('pointerup'))
    expect(el.hasAttribute('data-glass-press')).toBe(false)
    // The light fades where it was.
    expect(el.style.getPropertyValue('--_gx')).toBe('60px')
  })

  it('pointercancel and destroy() end a press too', () => {
    const el = surface()
    const t = createGlassTouch()
    t.pointerdown(ev(el))
    window.dispatchEvent(new Event('pointercancel'))
    expect(el.hasAttribute('data-glass-press')).toBe(false)
    t.pointerdown(ev(el))
    t.destroy()
    expect(el.hasAttribute('data-glass-press')).toBe(false)
  })

  it('a press on a skipped part lights up without swelling; secondary buttons do nothing', () => {
    const el = surface()
    const btn = document.createElement('button')
    btn.className = 'wk-field__action'
    el.append(btn)
    const t = createGlassTouch({ skip: '.wk-field__action' })
    t.pointerdown(ev(el, { target: btn }))
    expect(el.style.getPropertyValue('--_swell')).toBe('1')
    expect(el.hasAttribute('data-glass-press')).toBe(true)
    t.destroy()
    t.pointerdown(ev(el, { button: 2 }))
    expect(el.hasAttribute('data-glass-press')).toBe(false)
  })

  it('a disabled surface neither lights nor swells, and drops a hover it had', () => {
    const el = surface()
    let on = true
    const t = createGlassTouch({ enabled: () => on })
    t.pointerenter(ev(el))
    on = false
    t.pointermove(ev(el))
    expect(el.hasAttribute('data-glass-hover')).toBe(false)
    t.pointerdown(ev(el))
    expect(el.hasAttribute('data-glass-press')).toBe(false)
    t.destroy()
  })

  it('measures a scaled (pressed) surface in its own layout box', () => {
    const el = surface(300, 56, 0, 0)
    el.getBoundingClientRect = () => ({ left: -3, top: -0.56, width: 306, height: 57.12, right: 303, bottom: 56.56, x: -3, y: -0.56, toJSON: () => ({}) }) as DOMRect
    const t = createGlassTouch()
    t.pointerdown(ev(el, { clientX: 150, clientY: 28 }))
    expect(el.style.getPropertyValue('--_gx')).toBe('150px')
    expect(el.style.getPropertyValue('--_gy')).toBe('28px')
    t.destroy()
  })
})
