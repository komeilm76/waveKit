import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { nextTick } from 'vue'
import WRangeSlider from '../../src/components/WRangeSlider/WRangeSlider.vue'
import WSlider from '../../src/components/WSlider/WSlider.vue'
import { normalizeMarks } from '../../src/components/WSlider/marks.ts'
import { pointer } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.restoreAllMocks()
})
const track = (w: VueWrapper) => w.get('.wk-slider__hit').element
/** A vertical 200 px track from y = 0 (top, max) to y = 200 (bottom, min). */
const verticalRect = (el: Element) =>
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 48, top: 0, height: 200, right: 48, bottom: 200, x: 0, y: 0, toJSON() {} } as DOMRect)

describe('slider marks', () => {
  it('normalizeMarks: in range, sorted, de-duplicated, positioned; empty labels dropped', () => {
    expect(normalizeMarks([100, { value: 0, label: 'Off' }, 50, 50, -5, 120, Number.NaN, { value: 25, label: '' }], 0, 100)).toEqual([
      { value: 0, label: 'Off', percent: 0 },
      { value: 25, label: undefined, percent: 25 },
      { value: 50, label: undefined, percent: 50 },
      { value: 100, label: undefined, percent: 100 },
    ])
    expect(normalizeMarks(undefined, 0, 1)).toEqual([])
    expect(normalizeMarks([16, 22], 16, 28).map((m) => m.percent)).toEqual([0, 50])
  })

  it('WSlider: stop dots (active up to the value), labels only when some mark has one, mark label as aria-valuetext', async () => {
    const w = mount(WSlider, { props: { modelValue: 50, step: 25, marks: [{ value: 0, label: 'Off' }, 25, { value: 50, label: 'Medium' }, 100] } })
    mounted.push(w)
    const stops = w.findAll('.wk-slider__stop')
    expect(stops.map((s) => s.classes().includes('wk-slider__stop--active'))).toEqual([true, true, true, false])
    expect((stops[1]!.element as HTMLElement).style.getPropertyValue('--_m')).toBe('25%')
    expect(w.findAll('.wk-slider__mark').map((m) => m.text())).toEqual(['Off', 'Medium'])
    expect(w.get('.wk-slider__marks').attributes('aria-hidden')).toBe('true')
    expect(w.classes()).toContain('wk-slider--marks')
    expect(w.get('[role="slider"]').attributes('aria-valuetext')).toBe('Medium')
    await w.setProps({ modelValue: 25 }) // a mark without a label → plain number
    expect(w.get('[role="slider"]').attributes('aria-valuetext')).toBeUndefined()
    await w.setProps({ modelValue: 50, format: (v: number) => `${v} %` }) // format wins
    expect(w.get('[role="slider"]').attributes('aria-valuetext')).toBe('50 %')
    const plain = mount(WSlider, { props: { modelValue: 10, marks: [0, 50] } })
    mounted.push(plain)
    expect(plain.find('.wk-slider__marks').exists()).toBe(false)
    expect(plain.classes()).not.toContain('wk-slider--marks')
  })

  it('WSlider centred: stops are active between the middle and the value', () => {
    const w = mount(WSlider, { props: { modelValue: -50, min: -100, max: 100, centered: true, marks: [-100, -50, 0, 50, 100] } })
    mounted.push(w)
    expect(w.findAll('.wk-slider__stop').map((s) => s.classes().includes('wk-slider__stop--active'))).toEqual([false, true, true, false, false])
  })

  it('WRangeSlider: stops active between the thumbs; a labelled mark is the thumb value text', () => {
    const w = mount(WRangeSlider, { props: { modelValue: [9, 17], min: 0, max: 24, marks: [0, { value: 9, label: '09:00' }, 12, { value: 17, label: '17:00' }, 24] } })
    mounted.push(w)
    expect(w.findAll('.wk-slider__stop').map((s) => s.classes().includes('wk-slider__stop--active'))).toEqual([false, true, true, true, false])
    expect(w.findAll('[role="slider"]').map((t) => t.attributes('aria-valuetext'))).toEqual(['09:00', '17:00'])
    expect(w.findAll('.wk-slider__mark').map((m) => m.text())).toEqual(['09:00', '17:00'])
  })
})

describe('pressing a mark label', () => {
  const marks = [{ value: 0, label: 'Off' }, { value: 30, label: 'Low' }, { value: 70, label: 'High' }, { value: 100, label: 'Max' }]
  const press = (el: Element) => el.dispatchEvent(pointer('pointerdown', { clientX: 999, clientY: 999 }))

  it('WSlider jumps to exactly that mark, focuses the thumb, emits change once (the track press is not run)', async () => {
    const w = mount(WSlider, { attachTo: document.body, props: { modelValue: 50, marks, 'onUpdate:modelValue': (v: number) => w.setProps({ modelValue: v }) } })
    mounted.push(w)
    const label = w.findAll('.wk-slider__mark').find((m) => m.text() === 'Low')!
    press(label.element)
    await nextTick()
    expect(w.props('modelValue')).toBe(30)
    expect(w.emitted('change')).toEqual([[30]])
    expect(document.activeElement).toBe(w.get('[role="slider"]').element)
    expect(w.classes()).not.toContain('wk-slider--dragging')
    // CSS: the labels take presses even though the label strip does not
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/slider.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/\.wk-slider:not\(\.wk-slider--disabled\) \.wk-slider__mark\s*\{[^}]*pointer-events:\s*auto/)
  })

  it('WSlider disabled: a label press does nothing', async () => {
    const w = mount(WSlider, { props: { modelValue: 50, marks, disabled: true } })
    mounted.push(w)
    press(w.findAll('.wk-slider__mark')[0]!.element)
    await nextTick()
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })

  it('WRangeSlider moves the closer thumb (outside the range: the near end) to the mark', async () => {
    const w = mount(WRangeSlider, { attachTo: document.body, props: { modelValue: [40, 60] as [number, number], marks, 'onUpdate:modelValue': (v: [number, number]) => w.setProps({ modelValue: v }) } })
    mounted.push(w)
    const label = (t: string) => w.findAll('.wk-slider__mark').find((m) => m.text() === t)!.element
    press(label('High'))
    await nextTick()
    expect(w.props('modelValue')).toEqual([40, 70])
    expect(document.activeElement).toBe(w.findAll('[role="slider"]')[1]!.element)
    press(label('Off'))
    await nextTick()
    expect(w.props('modelValue')).toEqual([0, 70])
    press(label('Low')) // inside the range, closer to the lower thumb (30 vs 40)
    await nextTick()
    expect(w.props('modelValue')).toEqual([30, 70])
    expect(w.emitted('change')).toEqual([[[40, 70]], [[0, 70]], [[30, 70]]])
  })
})

describe('WSlider inset icon', () => {
  const icon = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'
  it('only on md / lg / xl and not when centred; moves outside once the active part is too short', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(400)
    const w = mount(WSlider, { props: { modelValue: 50, size: 'md', icon } })
    mounted.push(w)
    await nextTick()
    const el = () => w.find('.wk-slider__icon')
    expect(el().exists()).toBe(true)
    expect(el().html()).toContain('<svg')
    expect(el().classes()).not.toContain('wk-slider__icon--outside') // 200 px of fill
    await w.setProps({ modelValue: 10 }) // 40 px < 24 + 10 + 12
    expect(el().classes()).toContain('wk-slider__icon--outside')
    await w.setProps({ modelValue: 12 }) // 48 px ≥ 46
    expect(el().classes()).not.toContain('wk-slider__icon--outside')
    await w.setProps({ size: 'xl', modelValue: 12 }) // the xl icon is 32 px → needs 54
    await nextTick()
    expect(el().classes()).toContain('wk-slider__icon--outside')
    await w.setProps({ size: 'sm' })
    expect(el().exists()).toBe(false)
    await w.setProps({ size: 'lg', centered: true })
    expect(el().exists()).toBe(false)
  })
})

describe('WRangeSlider vertical', () => {
  function mountVertical(props: Record<string, unknown> = {}) {
    const w = mount(WRangeSlider, {
      attachTo: document.body,
      props: { modelValue: [20, 80] as [number, number], orientation: 'vertical' as const, ...props, 'onUpdate:modelValue': (v: [number, number]) => w.setProps({ modelValue: v }) },
    })
    mounted.push(w)
    verticalRect(track(w))
    return w
  }

  it('vertical class and aria-orientation on both thumbs', () => {
    const w = mountVertical()
    expect(w.classes()).toContain('wk-slider--vertical')
    expect(w.findAll('[role="slider"]').map((t) => t.attributes('aria-orientation'))).toEqual(['vertical', 'vertical'])
    const h = mount(WRangeSlider, { props: { modelValue: [1, 2] } })
    mounted.push(h)
    expect(h.findAll('[role="slider"]').map((t) => t.attributes('aria-orientation'))).toEqual(['horizontal', 'horizontal'])
  })

  it('a press measures from the bottom (min) up and moves the closer thumb', async () => {
    const w = mountVertical()
    const onChange = vi.fn()
    await w.setProps({ onChange })
    // y = 20 → 90 % up → value 90: the upper thumb is closer
    track(w).dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 20 }))
    track(w).dispatchEvent(pointer('pointerup', { clientX: 24, clientY: 20 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([20, 90])
    // y = 180 → value 10: the lower thumb
    track(w).dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 180, pointerId: 2 }))
    track(w).dispatchEvent(pointer('pointermove', { clientX: 24, clientY: 170, pointerId: 2 }))
    track(w).dispatchEvent(pointer('pointerup', { clientX: 24, clientY: 170, pointerId: 2 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([15, 90])
    expect(onChange).toHaveBeenLastCalledWith([15, 90])
  })

  it('touch: a vertical move drags, a horizontal one is a page scroll', async () => {
    const w = mountVertical()
    const t = { pointerType: 'touch' }
    track(w).dispatchEvent(pointer('pointerdown', { ...t, clientX: 24, clientY: 40 }))
    track(w).dispatchEvent(pointer('pointermove', { ...t, clientX: 60, clientY: 44 })) // sideways
    track(w).dispatchEvent(pointer('pointerup', { ...t, clientX: 60, clientY: 44 }))
    await nextTick()
    expect(w.props('modelValue')).toEqual([20, 80])
    track(w).dispatchEvent(pointer('pointerdown', { ...t, clientX: 24, clientY: 40, pointerId: 3 }))
    track(w).dispatchEvent(pointer('pointermove', { ...t, clientX: 26, clientY: 10, pointerId: 3 })) // up
    track(w).dispatchEvent(pointer('pointerup', { ...t, clientX: 26, clientY: 10, pointerId: 3 }))
    await nextTick()
    expect(w.props('modelValue')![1]).toBe(95)
  })

  it('collapsed thumbs: dragging down picks the lower thumb, up the upper one', async () => {
    const w = mountVertical({ modelValue: [50, 50] })
    const [lo, hi] = w.findAll('[role="slider"]')
    for (const t of [lo!, hi!]) verticalRect(t.element)
    hi!.element.dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 100 }))
    track(w).dispatchEvent(pointer('pointermove', { clientX: 24, clientY: 140 }))
    track(w).dispatchEvent(pointer('pointerup', { clientX: 24, clientY: 140 }))
    await nextTick()
    expect(w.props('modelValue')![0]).toBeLessThan(50)
    expect(w.props('modelValue')![1]).toBe(50)
    await w.setProps({ modelValue: [50, 50] })
    lo!.element.dispatchEvent(pointer('pointerdown', { clientX: 24, clientY: 100, pointerId: 4 }))
    track(w).dispatchEvent(pointer('pointermove', { clientX: 24, clientY: 60, pointerId: 4 }))
    track(w).dispatchEvent(pointer('pointerup', { clientX: 24, clientY: 60, pointerId: 4 }))
    await nextTick()
    expect(w.props('modelValue')![0]).toBe(50)
    expect(w.props('modelValue')![1]).toBeGreaterThan(50)
  })

  it('arrows never mirror on the vertical axis (RTL)', async () => {
    const w = mountVertical()
    ;(track(w) as HTMLElement).style.direction = 'rtl'
    await w.findAll('[role="slider"]')[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toEqual([21, 80])
    await w.findAll('[role="slider"]')[0]!.trigger('keydown', { key: 'ArrowUp' })
    expect(w.props('modelValue')).toEqual([22, 80])
  })
})
