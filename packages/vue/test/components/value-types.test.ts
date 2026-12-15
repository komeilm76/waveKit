/**
 * Output values must have the same type as the input values: with numeric option values the
 * component must emit the number `2`, never the string `"2"` (native <input> values are always strings,
 * which makes this easy to get wrong). Checked through real user interaction for every value-based component.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, type VNode } from 'vue'
import * as W from '../../src/index.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

/** Mounts `render(model)` with a v-model bound to a ref and returns the ref. */
function host<T>(initial: T, render: (model: { value: T }, set: (v: T) => void) => ReturnType<typeof h>) {
  const model = ref(initial) as { value: T }
  const w = mount(defineComponent({ setup: () => () => render(model, (v) => (model.value = v)) }), { attachTo: document.body })
  mounted.push(w)
  return model
}
/** `h` without overload resolution: these components are generic / have typed slots, and the
 * tests deliberately pass plain objects. */
const hh = h as unknown as (c: unknown, props?: Record<string, unknown>, children?: unknown) => VNode

const numItems = [
  { value: 1, label: 'One' },
  { value: 2, label: 'Two' },
]

describe('numeric values round-trip as numbers', () => {
  it('WRadioGroup + WRadio', async () => {
    const m = host<number | null>(1, (m, set) =>
      hh(W.WRadioGroup, { label: 'N', modelValue: m.value, 'onUpdate:modelValue': set }, () => numItems.map((i) => hh(W.WRadio, { value: i.value, label: i.label }))),
    )
    document.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!.click()
    await flush()
    expect(m.value).toBe(2)
  })

  it('WCheckbox (group/array mode)', async () => {
    const m = host<number[]>([], (m, set) => h('div', numItems.map((i) => hh(W.WCheckbox, { value: i.value, label: i.label, modelValue: m.value, 'onUpdate:modelValue': set }))))
    document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1]!.click()
    await flush()
    expect(m.value).toEqual([2])
  })

  it('WSelect', async () => {
    const m = host<number | null>(null, (m, set) => hh(W.WSelect, { label: 'N', options: numItems, modelValue: m.value, 'onUpdate:modelValue': set }))
    key(document.querySelector('[role="combobox"]')!, 'ArrowDown')
    await flush()
    document.querySelectorAll<HTMLElement>('[role="option"]')[1]!.click()
    await flush()
    expect(m.value).toBe(2)
  })

  it('WSelect (multiple)', async () => {
    const m = host<number[]>([], (m, set) => hh(W.WSelect, { label: 'N', options: numItems, multiple: true, modelValue: m.value, 'onUpdate:modelValue': set }))
    key(document.querySelector('[role="combobox"]')!, 'ArrowDown')
    await flush()
    document.querySelectorAll<HTMLElement>('[role="option"]')[1]!.click()
    await flush()
    expect(m.value).toEqual([2])
  })

  it('WCombobox', async () => {
    const m = host<number | null>(null, (m, set) => hh(W.WCombobox, { label: 'N', options: numItems, modelValue: m.value, 'onUpdate:modelValue': set }))
    key(document.querySelector('[role="combobox"]')!, 'ArrowDown')
    await flush()
    document.querySelectorAll<HTMLElement>('[role="option"]')[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flush()
    expect(m.value).toBe(2)
  })

  it('WChipGroup + WChip (filter)', async () => {
    const m = host<number | null>(null, (m, set) =>
      hh(W.WChipGroup, { label: 'N', modelValue: m.value, 'onUpdate:modelValue': set }, () => numItems.map((i) => hh(W.WChip, { value: i.value, label: i.label, variant: 'filter' }))),
    )
    document.querySelectorAll<HTMLElement>('.wk-chip__action')[1]!.click()
    await flush()
    expect(m.value).toBe(2)
  })

  it('WButtonGroup', async () => {
    const m = host<number | null>(1, (m, set) => hh(W.WButtonGroup, { items: numItems, select: 'single', modelValue: m.value, 'onUpdate:modelValue': set }))
    document.querySelectorAll<HTMLElement>('button')[1]!.click()
    await flush()
    expect(m.value).toBe(2)
  })

  it('WTabs', async () => {
    const m = host<number | string | undefined>(1, (m, set) => hh(W.WTabs, { items: numItems, modelValue: m.value, 'onUpdate:modelValue': set }))
    document.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.click()
    await flush()
    expect(m.value).toBe(2)
  })

  it.each(['WNavigationBar', 'WNavigationRail'] as const)('%s', async (name) => {
    const m = host<number | string | null>(1, (m, set) => hh(W[name], { items: numItems, modelValue: m.value, 'onUpdate:modelValue': set }))
    document.querySelectorAll<HTMLElement>('.wk-glass-nav__item:not([aria-hidden])')[1]!.click()
    await flush()
    expect(m.value).toBe(2)
  })
})
