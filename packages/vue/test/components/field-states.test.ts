/**
 * Field family: the read-only / loading states and the error live region, checked the same way on
 * every component that shares `field.css` (WTextField, WSelect, WCombobox, WNumberInput) and on
 * WOtpInput.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, type VNode } from 'vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import WNumberInput from '../../src/components/WNumberInput/WNumberInput.vue'
import WOtpInput from '../../src/components/WOtpInput/WOtpInput.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'
import type { SelectValue } from '../../src/components/WSelect/types.ts'

const hh = h as unknown as (c: unknown, props?: Record<string, unknown>) => VNode
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
function attach(component: unknown, props: Record<string, unknown>) {
  const w = mount(defineComponent({ setup: () => () => hh(component, props) }), { attachTo: document.body })
  mounted.push(w)
  return w
}

describe('error live region', () => {
  // A live region announces *changes*: one inserted together with its text is not reliably read.
  // So the region is in the DOM (empty, collapsed) before the first error arrives.
  const cases: Array<[string, unknown, Record<string, unknown>, string]> = [
    ['WTextField', WTextField, { label: 'Name' }, '.wk-field__support-text'],
    ['WSelect', WSelect, { label: 'Fruit', options: ['Apple'] }, '.wk-field__support-text'],
    ['WCombobox', WCombobox, { label: 'City', options: ['Bern'] }, '.wk-field__support-text'],
    ['WNumberInput', WNumberInput, { label: 'Qty' }, '.wk-field__support-text'],
    ['WOtpInput', WOtpInput, { label: 'Code' }, '.wk-otp__support'],
  ]
  for (const [name, component, base, selector] of cases) {
    it(`${name}: the region exists before the error and the same node receives it`, async () => {
      const error = ref<string | undefined>(undefined)
      const w = mount(defineComponent({ setup: () => () => hh(component, { ...base, error: error.value }) }), { attachTo: document.body })
      mounted.push(w)
      const region = document.querySelector(selector)!
      expect(region).not.toBeNull()
      expect(region.getAttribute('aria-live')).toBe('polite')
      expect(region.textContent!.trim()).toBe('')
      expect(region.closest('.wk-field__support, .wk-otp__support')!.className).toMatch(/__support--empty/)
      // Nothing points at an empty description.
      const described = [...document.querySelectorAll('[aria-describedby]')].map((el) => el.getAttribute('aria-describedby')).join(' ')
      expect(described).not.toContain(region.closest('[id]')!.id)

      error.value = 'Required'
      await flush()
      expect(document.querySelector(selector)).toBe(region)
      expect(region.textContent!.trim()).toBe('Required')
      expect(region.closest('.wk-field__support, .wk-otp__support')!.className).not.toMatch(/__support--empty/)
    })
  }
})

describe('read-only and loading modifiers', () => {
  it('WTextField / WNumberInput / WSelect / WCombobox mark read-only (not when disabled too)', () => {
    for (const [component, extra] of [
      [WTextField, {}],
      [WNumberInput, {}],
      [WSelect, { options: ['Apple'] }],
      [WCombobox, { options: ['Bern'] }],
    ] as const) {
      const ro = attach(component, { label: 'X', readonly: true, ...extra })
      expect(ro.find('.wk-field').classes()).toContain('wk-field--readonly')
      const both = attach(component, { label: 'X', readonly: true, disabled: true, ...extra })
      expect(both.find('.wk-field').classes()).not.toContain('wk-field--readonly')
      expect(both.find('.wk-field').classes()).toContain('wk-field--disabled')
    }
  })

  it('WTextField loading: modifier, spinner, aria-busy', () => {
    const w = attach(WTextField, { label: 'Name', loading: true })
    expect(w.find('.wk-field').classes()).toContain('wk-field--loading')
    expect(w.find('.wk-field__spinner').exists()).toBe(true)
    expect(w.find('input').attributes('aria-busy')).toBe('true')
  })

  it('WSelect loading: spinner and aria-busy on the combobox; the list still opens', async () => {
    const w = attach(WSelect, { label: 'Fruit', options: ['Apple', 'Pear'], loading: true })
    const combo = document.querySelector<HTMLElement>('[role="combobox"]')!
    expect(w.find('.wk-field').classes()).toContain('wk-field--loading')
    expect(w.find('.wk-field__spinner').exists()).toBe(true)
    expect(combo.getAttribute('aria-busy')).toBe('true')
    combo.focus()
    key(combo, 'ArrowDown')
    await flush()
    expect(combo.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('WCombobox readonly', () => {
  function setup(props: Record<string, unknown> = {}, initial: SelectValue | SelectValue[] | null = 'bern') {
    const value = ref(initial)
    const changes: unknown[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          hh(WCombobox, {
            label: 'City',
            options: [{ value: 'bern', label: 'Bern' }, { value: 'oslo', label: 'Oslo' }],
            readonly: true,
            modelValue: value.value,
            'onUpdate:modelValue': (v: SelectValue) => (value.value = v),
            onChange: (v: unknown) => changes.push(v),
            ...props,
          }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    return { w, value, changes, input: () => document.querySelector<HTMLInputElement>('input[role="combobox"]')! }
  }

  it('is focusable and read-only, shows the value, and never opens', async () => {
    const { w, input } = setup()
    expect(input().readOnly).toBe(true)
    expect(input().disabled).toBe(false)
    expect(input().value).toBe('Bern')
    input().focus()
    expect(document.activeElement).toBe(input())
    for (const k of ['ArrowDown', 'ArrowUp', 'Enter']) key(input(), k)
    input().click()
    await w.find('.wk-select__chevron').trigger('click')
    await flush()
    expect(input().getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('[role="listbox"]')).toBeNull()
  })

  it('has no clear button; Escape and Backspace change nothing', async () => {
    const { w, input, value, changes } = setup()
    expect(w.find('.wk-field__action').exists()).toBe(false)
    input().focus()
    key(input(), 'Escape')
    key(input(), 'Backspace')
    await flush()
    expect(value.value).toBe('bern')
    expect(changes).toEqual([])
  })

  it('multiple: chips are plain (no remove button) and cannot be removed from the keyboard', async () => {
    const { w, input, value } = setup({ multiple: true }, ['bern', 'oslo'])
    expect(w.findAll('.wk-chip')).toHaveLength(2)
    expect(w.find('.wk-chip__remove').exists()).toBe(false)
    input().focus()
    key(input(), 'Backspace')
    await flush()
    expect(document.activeElement).toBe(input())
    expect(value.value).toEqual(['bern', 'oslo'])
  })
})
