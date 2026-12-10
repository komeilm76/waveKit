// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { dismissLayerCount, onDismiss } from '../src/dom/dismiss.ts'

describe('onDismiss', () => {
  it('dismisses on outside pointerdown, not inside', () => {
    const inside = document.createElement('div')
    const outside = document.createElement('div')
    document.body.append(inside, outside)
    const spy = vi.fn()
    const stop = onDismiss({ inside: () => [inside], onDismiss: spy })
    inside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(spy).not.toHaveBeenCalled()
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(spy).toHaveBeenCalledWith('outside')
    stop()
    inside.remove()
    outside.remove()
  })

  it('Escape only dismisses the top-most layer', () => {
    const a = vi.fn()
    const b = vi.fn()
    const stopA = onDismiss({ inside: () => [], onDismiss: a })
    const stopB = onDismiss({ inside: () => [], onDismiss: b })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(b).toHaveBeenCalledWith('escape')
    expect(a).not.toHaveBeenCalled()
    stopB()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(a).toHaveBeenCalledWith('escape')
    stopA()
  })

  it('Escape that cancels an input-method composition dismisses nothing', () => {
    const spy = vi.fn()
    const stop = onDismiss({ inside: () => [], onDismiss: spy })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true }))
    expect(spy).not.toHaveBeenCalled()
    stop()
  })

  it('optional focus-out dismissal', () => {
    const inside = document.createElement('button')
    const outside = document.createElement('button')
    document.body.append(inside, outside)
    const spy = vi.fn()
    const stop = onDismiss({ inside: () => [inside], onDismiss: spy, closeOnFocusOut: true })
    outside.focus()
    expect(spy).toHaveBeenCalledWith('focus-out')
    stop()
  })

  it('pointer-down walks the layer stack: closes layers it is outside of, stops at the first that contains it', () => {
    const menu = document.createElement('div')
    const sub = document.createElement('div')
    const page = document.createElement('div')
    document.body.append(menu, sub, page)
    const closeMenu = vi.fn()
    const closeSub = vi.fn()
    const stopMenu = onDismiss({ inside: () => [menu], onDismiss: closeMenu })
    let stopSub = onDismiss({ inside: () => [sub], onDismiss: closeSub })
    sub.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(closeSub).not.toHaveBeenCalled()
    expect(closeMenu).not.toHaveBeenCalled()
    menu.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(closeSub).toHaveBeenCalledTimes(1)
    expect(closeMenu).not.toHaveBeenCalled()
    stopSub()
    stopSub = onDismiss({ inside: () => [sub], onDismiss: closeSub })
    page.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(closeSub).toHaveBeenCalledTimes(2)
    expect(closeMenu).toHaveBeenCalledTimes(1)
    stopSub()
    stopMenu()
    expect(dismissLayerCount()).toBe(0)
  })

  it('a dismiss callback that removes its layer during the walk is safe', () => {
    const page = document.createElement('div')
    document.body.append(page)
    const order: string[] = []
    const stopA: () => void = onDismiss({ inside: () => [], onDismiss: () => (order.push('a'), stopA()) })
    const stopB: () => void = onDismiss({ inside: () => [], onDismiss: () => (order.push('b'), stopB()) })
    page.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(order).toEqual(['b', 'a'])
    expect(dismissLayerCount()).toBe(0)
  })
})


describe('getDirection', () => {
  it('uses the nearest dir attribute', async () => {
    const { getDirection } = await import('../src/utils/env.ts')
    const outer = document.createElement('div')
    outer.setAttribute('dir', 'rtl')
    const inner = document.createElement('span')
    outer.append(inner)
    document.body.append(outer)
    expect(getDirection(inner)).toBe('rtl')
    inner.setAttribute('dir', 'ltr')
    expect(getDirection(inner)).toBe('ltr')
    expect(getDirection(null)).toBe('ltr')
    outer.remove()
  })
})
