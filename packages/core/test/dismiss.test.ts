// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { onDismiss } from '../src/dom/dismiss.ts'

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
})
