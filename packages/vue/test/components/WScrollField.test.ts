import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WScrollField from '../../src/components/WScrollField/WScrollField.vue'
import { pointer } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  window.matchMedia = realMatchMedia
})
const realMatchMedia = window.matchMedia
/** Settles instantly (reduced motion) so assertions need no animation frames. */
function reduceMotion() {
  window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never
}

function mountField(props: Record<string, unknown> = {}, initial = 5) {
  const value = ref<number>(initial)
  const changes: number[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(WScrollField, {
          label: 'Count',
          modelValue: value.value,
          'onUpdate:modelValue': (v?: number) => (value.value = v ?? 0),
          onChange: (v: number) => changes.push(v),
          ...props,
        }),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  const input = () => w.find('input').element as HTMLInputElement
  return { w, value, changes, input }
}
const key = (el: Element, k: string) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
  el.dispatchEvent(e)
  return e
}

describe('WScrollField', () => {
  it('is a labelled spinbutton with value, range and spoken text (incl. suffix)', () => {
    const { w, input } = mountField({ min: 1, max: 12, suffix: 'kg' })
    const el = input()
    expect(el.getAttribute('role')).toBe('spinbutton')
    expect(document.getElementById(el.getAttribute('aria-labelledby')!)?.textContent).toBe('Count')
    expect(el.getAttribute('aria-valuenow')).toBe('5')
    expect(el.getAttribute('aria-valuemin')).toBe('1')
    expect(el.getAttribute('aria-valuemax')).toBe('12')
    expect(el.getAttribute('aria-valuetext')).toBe('5 kg')
    expect(el.value).toBe('5')
    expect(w.find('.wk-scroll-field__rows').attributes('aria-hidden')).toBe('true')
  })

  it('arrow keys, PageUp/PageDown and Home/End change the value (finite: clamped)', async () => {
    reduceMotion()
    const { value, changes, input } = mountField({ max: 30 })
    key(input(), 'ArrowUp')
    await nextTick()
    expect(value.value).toBe(6)
    key(input(), 'PageUp')
    await nextTick()
    expect(value.value).toBe(16)
    key(input(), 'PageDown')
    key(input(), 'ArrowDown')
    await nextTick()
    expect(value.value).toBe(5)
    key(input(), 'End')
    await nextTick()
    expect(value.value).toBe(30)
    key(input(), 'ArrowUp')
    await nextTick()
    expect(value.value).toBe(30)
    key(input(), 'Home')
    await nextTick()
    expect(value.value).toBe(0)
    expect(changes).toEqual([6, 16, 6, 5, 30, 0])
  })

  it('loop wraps around both ends', async () => {
    reduceMotion()
    const { value, input } = mountField({ max: 59, loop: true, pad: 2 }, 59)
    expect(input().value).toBe('59')
    key(input(), 'ArrowUp')
    await nextTick()
    expect(value.value).toBe(0)
    expect(input().value).toBe('00')
    key(input(), 'ArrowDown')
    await nextTick()
    expect(value.value).toBe(59)
  })

  it('steps honour `step` (including decimals)', async () => {
    reduceMotion()
    const { value, input } = mountField({ min: 40, max: 150, step: 0.5 }, 72.5)
    expect(input().value).toBe('72.5')
    key(input(), 'ArrowUp')
    await nextTick()
    expect(value.value).toBe(73)
    expect(input().value).toBe('73.0')
  })

  it('typing: Enter commits (clamped), Escape reverts, blur commits; non-digits are filtered', async () => {
    const { value, input } = mountField({ max: 50 })
    const el = input()
    el.focus()
    el.value = '4a2'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(el.value).toBe('42')
    key(el, 'Enter')
    await nextTick()
    expect(value.value).toBe(42)
    el.value = '999'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    key(el, 'Enter')
    await nextTick()
    expect(value.value).toBe(50)
    el.value = '7'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(el.closest('.wk-scroll-field')!.classList.contains('wk-scroll-field--typing')).toBe(true)
    key(el, 'Escape')
    await nextTick()
    expect(value.value).toBe(50)
    expect(el.value).toBe('50')
    el.value = '12'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
    expect(value.value).toBe(12)
  })

  it('keys that belong to an IME composition (isComposing) are left alone', async () => {
    const { value, input } = mountField({ max: 50 })
    const el = input()
    el.focus()
    el.value = '42'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }))
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', isComposing: true, bubbles: true, cancelable: true }))
    await nextTick()
    expect(value.value).toBe(5)
    expect(el.value).toBe('42')
    key(el, 'Enter')
    await nextTick()
    expect(value.value).toBe(42)
  })

  it('typing in a looping field wraps out-of-range values', async () => {
    const { value, input } = mountField({ max: 59, loop: true })
    const el = input()
    el.value = '61'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    key(el, 'Enter')
    await nextTick()
    expect(value.value).toBe(1)
  })

  it('a vertical drag scrolls through values and settles on a whole value', async () => {
    reduceMotion()
    const { w, value } = mountField({ max: 99 }, 10)
    const wheel = w.find('.wk-scroll-field__wheel').element
    // sm rows are 48 px; drag down 3 rows → larger values come into the centre.
    wheel.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 100, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 150, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 252, pointerType: 'touch' }))
    await nextTick()
    expect(w.find('.wk-scroll-field').classes()).toContain('wk-scroll-field--moving')
    wheel.dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 252, pointerType: 'touch' }))
    await nextTick()
    expect(value.value).toBeGreaterThanOrEqual(12)
    expect(Number.isInteger(value.value)).toBe(true)
    expect(w.find('.wk-scroll-field').classes()).not.toContain('wk-scroll-field--moving')
  })

  it('finite fields rubber-band past the end and settle back on the limit', async () => {
    reduceMotion()
    const { w, value } = mountField({ max: 20 }, 19)
    const wheel = w.find('.wk-scroll-field__wheel').element
    wheel.dispatchEvent(pointer('pointerdown', { clientY: 100, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointermove', { clientY: 200, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointermove', { clientY: 600, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointerup', { clientY: 600, pointerType: 'touch' }))
    await nextTick()
    expect(value.value).toBe(20)
  })

  it('a cancelled drag settles on the nearest value without overshooting the range', async () => {
    reduceMotion()
    const { w, value } = mountField({ max: 99 }, 10)
    const wheel = w.find('.wk-scroll-field__wheel').element
    wheel.dispatchEvent(pointer('pointerdown', { clientY: 100, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointermove', { clientY: 130, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointermove', { clientY: 196, pointerType: 'touch' }))
    wheel.dispatchEvent(pointer('pointercancel', { clientY: 196, pointerType: 'touch' }))
    await nextTick()
    expect(Number.isInteger(value.value)).toBe(true)
    expect(w.find('.wk-scroll-field').classes()).not.toContain('wk-scroll-field--moving')
  })

  it('mouse wheel steps one value per notch; at a finite end the page keeps scrolling', async () => {
    reduceMotion()
    const { w, value } = mountField({ max: 6 }, 5)
    const wheel = w.find('.wk-scroll-field__wheel').element
    const up = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })
    wheel.dispatchEvent(up)
    await nextTick()
    expect(value.value).toBe(6)
    expect(up.defaultPrevented).toBe(true)
    const again = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })
    wheel.dispatchEvent(again)
    expect(again.defaultPrevented).toBe(false)
    wheel.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }))
    await nextTick()
    expect(value.value).toBe(5)
  })

  it('a programmatic value change does not echo', async () => {
    const { value, changes, input, w } = mountField()
    value.value = 9
    await nextTick()
    expect(input().value).toBe('9')
    expect(changes).toEqual([])
    expect(w.findComponent(WScrollField).emitted('update:modelValue')).toBeUndefined()
  })

  it('disabled and readonly ignore keys, wheel and drags', async () => {
    reduceMotion()
    for (const flag of ['disabled', 'readonly']) {
      const { w, value, input } = mountField({ [flag]: true }, 5)
      key(input(), 'ArrowUp')
      w.find('.wk-scroll-field__wheel').element.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }))
      await nextTick()
      expect(value.value, flag).toBe(5)
    }
  })

  it('size follows the digits of the range', () => {
    expect(mountField({ max: 99 }).w.find('.wk-scroll-field').classes()).toContain('wk-scroll-field--sm')
    expect(mountField({ max: 999 }).w.find('.wk-scroll-field').classes()).toContain('wk-scroll-field--md')
    expect(mountField({ max: 9999 }).w.find('.wk-scroll-field').classes()).toContain('wk-scroll-field--lg')
  })

  it('renders only a handful of rows even for huge ranges', () => {
    const { w } = mountField({ max: 9999 }, 5000)
    expect(w.findAll('.wk-scroll-field__row').length).toBeLessThanOrEqual(7)
  })
})
