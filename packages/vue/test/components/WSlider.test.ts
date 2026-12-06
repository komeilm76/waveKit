import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import WSlider from '../../src/components/WSlider/WSlider.vue'

const mountSlider = (props: Record<string, unknown> = {}) => {
  const w = mount(WSlider, {
    props: { modelValue: 50, ...props, 'onUpdate:modelValue': (v: number) => w.setProps({ modelValue: v }) },
  })
  return w
}

describe('WSlider', () => {
  it('exposes slider semantics', () => {
    const w = mountSlider({ label: 'Volume' })
    const s = w.get('[role="slider"]')
    expect(s.attributes()).toMatchObject({ 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '50', tabindex: '0' })
    expect(w.get(`#${CSS.escape(s.attributes('aria-labelledby')!)}`).text()).toBe('Volume')
  })

  it.each([
    ['ArrowRight', 51],
    ['ArrowUp', 51],
    ['ArrowLeft', 49],
    ['PageUp', 60],
    ['PageDown', 40],
    ['Home', 0],
    ['End', 100],
  ])('%s → %d', async (key, expected) => {
    const w = mountSlider()
    await w.get('[role="slider"]').trigger('keydown', { key })
    expect(w.props('modelValue')).toBe(expected)
  })

  it('snaps to step and clamps to range', async () => {
    const w = mountSlider({ step: 5, modelValue: 98 })
    await w.get('[role="slider"]').trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toBe(100)
  })

  it('handles decimal steps without float noise', async () => {
    const w = mountSlider({ min: 0, max: 1, step: 0.1, modelValue: 0.2 })
    await w.get('[role="slider"]').trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toBe(0.3)
  })

  it('uses format() for aria-valuetext', () => {
    const w = mountSlider({ format: (v: number) => `${v} %` })
    expect(w.get('[role="slider"]').attributes('aria-valuetext')).toBe('50 %')
  })

  it('pointer press on the track jumps to that position', async () => {
    const w = mountSlider()
    const hit = w.get('.wk-slider__hit').element as HTMLElement
    hit.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 44, right: 200, bottom: 44, x: 0, y: 0, toJSON() {} })
    hit.dispatchEvent(new PointerEvent('pointerdown', { clientX: 50, button: 0, bubbles: true }))
    await w.vm.$nextTick()
    expect(w.props('modelValue')).toBe(25)
  })

  it('ignores keyboard when disabled', async () => {
    const w = mountSlider({ disabled: true })
    await w.get('[role="slider"]').trigger('keydown', { key: 'End' })
    expect(w.props('modelValue')).toBe(50)
  })
})
