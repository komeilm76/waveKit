import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import WRangeSlider from '../../src/components/WRangeSlider/WRangeSlider.vue'
import WSlider from '../../src/components/WSlider/WSlider.vue'
import { pointer } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.restoreAllMocks()
})

function mountRange(props: Record<string, unknown> = {}) {
  const w = mount(WRangeSlider, {
    attachTo: document.body,
    props: { modelValue: [20, 80] as [number, number], ...props, 'onUpdate:modelValue': (v: [number, number]) => w.setProps({ modelValue: v }) },
  })
  mounted.push(w)
  // A 200 px track starting at x = 0 → 1 px = 0.5 units on a 0…100 slider.
  vi.spyOn(w.get('.wk-slider__hit').element, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 200, top: 0, height: 48, right: 200, bottom: 48, x: 0, y: 0, toJSON() {} } as DOMRect)
  return w
}
const thumbs = (w: VueWrapper) => w.findAll('[role="slider"]')
const hit = (w: VueWrapper) => w.get('.wk-slider__hit').element

describe('WRangeSlider', () => {
  it('is a labelled group of two named sliders whose limits are each other', () => {
    const w = mountRange({ label: 'Price', minDistance: 10 })
    const group = w.get('[role="group"]')
    expect(w.get(`#${CSS.escape(group.attributes('aria-labelledby')!)}`).text()).toBe('Price')
    const [lo, hi] = thumbs(w)
    expect(lo!.attributes()).toMatchObject({ 'aria-label': 'Minimum', 'aria-valuemin': '0', 'aria-valuemax': '70', 'aria-valuenow': '20', tabindex: '0' })
    expect(hi!.attributes()).toMatchObject({ 'aria-label': 'Maximum', 'aria-valuemin': '30', 'aria-valuemax': '100', 'aria-valuenow': '80' })
    expect((group.element as HTMLElement).style.getPropertyValue('--_p0')).toBe('20%')
    expect((group.element as HTMLElement).style.getPropertyValue('--_p1')).toBe('80%')
  })

  it('custom thumb names, formatted value text and attribute routing', () => {
    const w = mountRange({ labels: { start: 'From', end: 'To' }, format: (v: number) => `€${v}` }, )
    expect(thumbs(w).map((t) => t.attributes('aria-label'))).toEqual(['From', 'To'])
    expect(thumbs(w)[1]!.attributes('aria-valuetext')).toBe('€80')
    expect(thumbs(w)[1]!.text()).toBe('€80')
    const routed = mount(WRangeSlider, { props: { modelValue: [1, 2] }, attrs: { class: 'mine', 'aria-label': 'Budget', 'data-x': '1' } })
    mounted.push(routed)
    expect(routed.classes()).toContain('mine')
    expect(routed.get('[role="group"]').attributes()).toMatchObject({ 'aria-label': 'Budget', 'data-x': '1' })
  })

  it('keyboard moves only the focused thumb, stops at the other thumb, and emits change only on real changes', async () => {
    const w = mountRange({ step: 5, minDistance: 10 })
    const [lo, hi] = thumbs(w)
    await lo!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toEqual([25, 80])
    await lo!.trigger('keydown', { key: 'End' }) // End = this thumb's limit (80 − 10)
    expect(w.props('modelValue')).toEqual([70, 80])
    await lo!.trigger('keydown', { key: 'ArrowRight' }) // blocked: no change, no event
    await hi!.trigger('keydown', { key: 'Home' })
    expect(w.props('modelValue')).toEqual([70, 80])
    await hi!.trigger('keydown', { key: 'PageUp' })
    expect(w.props('modelValue')).toEqual([70, 90])
    expect(w.emitted('change')).toEqual([[[25, 80]], [[70, 80]], [[70, 90]]])
    await hi!.trigger('keydown', { key: 'a' })
    expect(w.emitted('change')).toHaveLength(3)
  })

  it('pressing the track grabs the closer thumb, drags it, and commits once on release', async () => {
    const w = mountRange()
    hit(w).dispatchEvent(pointer('pointerdown', { clientX: 20 })) // value 10 → lower thumb
    await nextTick()
    expect(w.props('modelValue')).toEqual([10, 80])
    expect(document.activeElement).toBe(thumbs(w)[0]!.element)
    expect(thumbs(w)[0]!.classes()).toContain('wk-slider__thumb--active')
    hit(w).dispatchEvent(pointer('pointermove', { clientX: 60 }))
    hit(w).dispatchEvent(pointer('pointermove', { clientX: 400 })) // past the upper thumb → stops at it
    await nextTick()
    expect(w.props('modelValue')).toEqual([80, 80])
    hit(w).dispatchEvent(pointer('pointerup', { clientX: 400 }))
    await nextTick()
    expect(w.emitted('change')).toEqual([[[80, 80]]])
    expect(thumbs(w)[0]!.classes()).toContain('wk-slider__thumb--raised')
    // Collapsed thumbs: pressing above pulls the upper thumb out.
    hit(w).dispatchEvent(pointer('pointerdown', { clientX: 190 }))
    hit(w).dispatchEvent(pointer('pointerup', { clientX: 190 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([80, 95])
  })

  it('pressing a thumb grabs that thumb; a press without movement emits no change', async () => {
    const w = mountRange({ modelValue: [40, 50] })
    // The press lands on the upper thumb even though the pointer value is nearer the lower one.
    thumbs(w)[1]!.element.dispatchEvent(pointer('pointerdown', { clientX: 88 }))
    hit(w).dispatchEvent(pointer('pointerup', { clientX: 88 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([40, 50])
    expect(w.emitted('change')).toBeUndefined()
    expect(document.activeElement).toBe(thumbs(w)[1]!.element)
  })

  it('RTL: the track runs from the right', async () => {
    const w = mountRange()
    ;(hit(w) as HTMLElement).style.direction = 'rtl'
    hit(w).dispatchEvent(pointer('pointerdown', { clientX: 180 })) // 10 % from the right edge → 10
    hit(w).dispatchEvent(pointer('pointerup', { clientX: 180 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([10, 80])
    await thumbs(w)[0]!.trigger('keydown', { key: 'ArrowLeft' }) // Left = increase in RTL
    expect(w.props('modelValue')).toEqual([11, 80])
  })

  it('normalises reversed input, ignores input when disabled, and submits both values under one name', async () => {
    const w = mountRange({ modelValue: [90, 10], name: 'price' })
    expect(thumbs(w).map((t) => t.attributes('aria-valuenow'))).toEqual(['10', '90'])
    const inputs = w.findAll('input[type="hidden"]')
    expect(inputs.map((i) => [i.attributes('name'), (i.element as HTMLInputElement).value])).toEqual([['price', '10'], ['price', '90']])
    await w.setProps({ disabled: true })
    expect(thumbs(w).map((t) => t.attributes('tabindex'))).toEqual(['-1', '-1'])
    await thumbs(w)[0]!.trigger('keydown', { key: 'End' })
    hit(w).dispatchEvent(pointer('pointerdown', { clientX: 100 }))
    await nextTick()
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })

  it('pointercancel / lost capture end the drag', async () => {
    const w = mountRange()
    hit(w).dispatchEvent(pointer('pointerdown', { clientX: 20 }))
    hit(w).dispatchEvent(pointer('lostpointercapture', { clientX: 20 }))
    await nextTick()
    expect(thumbs(w)[0]!.classes()).not.toContain('wk-slider__thumb--active')
    hit(w).dispatchEvent(pointer('pointermove', { clientX: 150 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([10, 80])
  })
})

describe('WSlider change semantics (native range parity)', () => {
  it('no change event when a key does not change the value, or a press does not move it', async () => {
    const w = mount(WSlider, { attachTo: document.body, props: { modelValue: 100, 'onUpdate:modelValue': (v: number) => w.setProps({ modelValue: v }) } })
    mounted.push(w)
    await w.get('[role="slider"]').trigger('keydown', { key: 'End' })
    await w.get('[role="slider"]').trigger('keydown', { key: 'ArrowUp' })
    expect(w.emitted('change')).toBeUndefined()
    await w.get('[role="slider"]').trigger('keydown', { key: 'Home' })
    expect(w.emitted('change')).toEqual([[0]])
    const track = w.get('.wk-slider__hit').element
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 200, top: 0, height: 48, right: 200, bottom: 48, x: 0, y: 0, toJSON() {} } as DOMRect)
    track.dispatchEvent(pointer('pointerdown', { clientX: 0 }))
    track.dispatchEvent(pointer('pointerup', { clientX: 0 }))
    await nextTick()
    expect(w.emitted('change')).toEqual([[0]])
    track.dispatchEvent(pointer('pointerdown', { clientX: 100 }))
    track.dispatchEvent(pointer('pointerup', { clientX: 100 }))
    await nextTick()
    expect(w.emitted('change')).toEqual([[0], [50]])
  })
})
