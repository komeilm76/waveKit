import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import WTooltip from '../../src/components/WTooltip/WTooltip.vue'

const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]')!
const visible = () => tip().style.display !== 'none'

describe('WTooltip', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  const mountTip = (props = {}) =>
    mount(WTooltip, { attachTo: document.body, props: { text: 'Copy link', delay: 300, ...props }, slots: { default: () => h('button', 'Copy') } })

  it('links trigger and tooltip via aria-describedby', () => {
    const w = mountTip()
    expect(w.get('button').attributes('aria-describedby')).toBe(tip().id)
    expect(tip().textContent).toContain('Copy link')
  })

  it('mouse: shows after the delay, hides on leave', async () => {
    const w = mountTip()
    await w.get('.wk-tooltip-trigger').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(299)
    await nextTick()
    expect(visible()).toBe(false)
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(visible()).toBe(true)
    await w.get('.wk-tooltip-trigger').trigger('pointerleave', { pointerType: 'mouse' })
    vi.advanceTimersByTime(150)
    await nextTick()
    expect(visible()).toBe(false)
  })

  it('touch: long-press shows, then auto-hides after release', async () => {
    const w = mountTip()
    const t = w.get('.wk-tooltip-trigger')
    await t.trigger('pointerenter', { pointerType: 'touch' })
    await t.trigger('pointerdown', { pointerType: 'touch' })
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(visible()).toBe(true)
    await t.trigger('pointerup', { pointerType: 'touch' })
    vi.advanceTimersByTime(1500)
    await nextTick()
    expect(visible()).toBe(false)
  })

  it('Escape dismisses (WCAG 1.4.13)', async () => {
    const w = mountTip({ delay: 0 })
    await w.get('.wk-tooltip-trigger').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(0)
    await nextTick()
    expect(visible()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    vi.advanceTimersByTime(0)
    await nextTick()
    expect(visible()).toBe(false)
  })

  it('disabled never shows', async () => {
    const w = mountTip({ disabled: true, delay: 0 })
    await w.get('.wk-tooltip-trigger').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(10)
    await nextTick()
    expect(visible()).toBe(false)
  })
})
