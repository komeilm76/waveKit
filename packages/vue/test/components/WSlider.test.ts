import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { pointer } from '../helpers.ts'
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

describe('WSlider — M3 Expressive variants', () => {
  const rect = (r: Partial<DOMRect>) => () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {}, ...r }) as DOMRect

  it('size adds the size class (default xs)', () => {
    expect(mount(WSlider, { props: { label: 'S' } }).classes().some((c) => /^wk-slider--(xs|sm|md|lg|xl)$/.test(c))).toBe(false) // xs is the base style
    expect(mount(WSlider, { props: { label: 'S', size: 'xl' } }).classes()).toContain('wk-slider--xl')
  })

  it('centered: the fill spans from the middle to the value on either side', async () => {
    const w = mount(WSlider, { props: { label: 'S', min: -10, max: 10, modelValue: 5, centered: true } })
    const hit = w.find('.wk-slider__hit').element as HTMLElement
    expect(w.classes()).toContain('wk-slider--centered')
    expect(hit.style.getPropertyValue('--_f0')).toBe('50%')
    expect(hit.style.getPropertyValue('--_fs')).toBe('25%')
    await w.setProps({ modelValue: -10 })
    expect(hit.style.getPropertyValue('--_f0')).toBe('0%')
    expect(hit.style.getPropertyValue('--_fs')).toBe('50%')
  })

  it('vertical: aria-orientation, value grows upward, and ticks run along the block axis', async () => {
    const w = mount(WSlider, { attachTo: document.body, props: { label: 'S', orientation: 'vertical', modelValue: 0, min: 0, max: 10, step: 1, ticks: true } })
    const thumb = w.find('[role="slider"]')
    expect(thumb.attributes('aria-orientation')).toBe('vertical')
    expect((w.find('.wk-slider__tick').element as HTMLElement).style.insetBlockEnd).not.toBe('')
    const hit = w.find('.wk-slider__hit').element as HTMLElement
    hit.getBoundingClientRect = rect({ top: 0, height: 200, bottom: 200, left: 0, width: 48, right: 48 })
    hit.dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 50 }))
    hit.dispatchEvent(pointer('pointerup', { clientX: 24, clientY: 50 }))
    await nextTick()
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([8]) // 150 of 200 px from the bottom
    w.unmount()
  })

  it('vertical touch: a vertical move drags, a horizontal move is left to the page', async () => {
    const w = mount(WSlider, { attachTo: document.body, props: { label: 'S', orientation: 'vertical', modelValue: 0 } })
    const hit = w.find('.wk-slider__hit').element as HTMLElement
    hit.getBoundingClientRect = rect({ top: 0, height: 200, bottom: 200, left: 0, width: 48, right: 48 })
    hit.dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 190, pointerType: 'touch' }))
    hit.dispatchEvent(pointer('pointermove', { clientX: 80, clientY: 188, pointerType: 'touch' }))
    hit.dispatchEvent(pointer('pointerup', { clientX: 80, clientY: 188, pointerType: 'touch' }))
    await nextTick()
    expect(w.emitted('update:modelValue')).toBeUndefined()
    hit.dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 190, pointerType: 'touch', pointerId: 2 }))
    hit.dispatchEvent(pointer('pointermove', { clientX: 25, clientY: 100, pointerType: 'touch', pointerId: 2 }))
    await nextTick()
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([50])
    w.unmount()
  })

  it('vertical in RTL: Left/Right are not mirrored', async () => {
    const host = document.createElement('div')
    host.setAttribute('dir', 'rtl')
    document.body.appendChild(host)
    const w = mount(WSlider, { attachTo: host, props: { label: 'S', orientation: 'vertical', modelValue: 5 } })
    await w.find('[role="slider"]').trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([6])
    w.unmount()
    host.remove()
  })
})
