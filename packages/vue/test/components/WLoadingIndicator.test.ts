import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import WLoadingIndicator from '../../src/components/WLoadingIndicator/WLoadingIndicator.vue'

afterEach(() => vi.restoreAllMocks())

describe('WLoadingIndicator', () => {
  it('is a labelled progressbar (indeterminate: no value)', () => {
    const w = mount(WLoadingIndicator)
    expect(w.attributes('role')).toBe('progressbar')
    expect(w.attributes('aria-label')).toBe('Loading')
    expect(w.attributes('aria-valuenow')).toBeUndefined()
    expect(w.find('path').attributes('d')).toMatch(/^M.*Z$/)
  })

  it('label="" makes it decorative', () => {
    const w = mount(WLoadingIndicator, { props: { label: '' } })
    expect(w.attributes('role')).toBeUndefined()
    expect(w.attributes('aria-hidden')).toBe('true')
  })

  it('determinate: exposes the value and morphs circle → soft burst with it', async () => {
    const w = mount(WLoadingIndicator, { props: { value: 0 } })
    expect(w.attributes('aria-valuenow')).toBe('0')
    expect(w.attributes('aria-valuemax')).toBe('100')
    const circle = w.find('path').attributes('d')
    await w.setProps({ value: 100 })
    expect(w.attributes('aria-valuenow')).toBe('100')
    expect(w.find('path').attributes('d')).not.toBe(circle)
  })

  it('indeterminate: animates with requestAnimationFrame after mount and stops on unmount', async () => {
    const callbacks: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => (callbacks.push(cb), callbacks.length))
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    const w = mount(WLoadingIndicator, { attachTo: document.body })
    await nextTick()
    expect(callbacks.length).toBeGreaterThan(0)
    const before = w.find('path').attributes('d')
    callbacks.shift()!(0)
    callbacks.shift()!(300)
    expect(w.find('path').attributes('d')).not.toBe(before)
    w.unmount()
    expect(cancel).toHaveBeenCalled()
  })

  it('determinate never runs the animation loop', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    mount(WLoadingIndicator, { props: { value: 40 }, attachTo: document.body }).unmount()
    expect(raf).not.toHaveBeenCalled()
  })

  it('variants: contained and colour classes, size variable', () => {
    const w = mount(WLoadingIndicator, { props: { contained: true, color: 'tertiary', size: 64 } })
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-loading-indicator--contained', 'wk-loading-indicator--tertiary']))
    expect(w.attributes('style')).toContain('--_size: 64px')
  })
})
