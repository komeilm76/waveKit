import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { h, nextTick, type Component } from 'vue'
import * as W from '../../src/index.ts'

/*
 * One matrix over every form field: the conventions of docs/Knowledge/vue-api-review.md, checked the
 * same way for all of them, so a field that drifts is caught even if its own tests never asked.
 */

type Entry = { name: string; c: Component; props?: Record<string, unknown>; slots?: Record<string, () => unknown> }
const opts = ['Apple', 'Banana', 'Cherry']
const FIELDS: Entry[] = [
  { name: 'WTextField', c: W.WTextField, props: { label: 'Name' } },
  { name: 'WGlassField', c: W.WGlassField, props: { label: 'Name' } },
  { name: 'WNumberInput', c: W.WNumberInput, props: { label: 'Qty' } },
  { name: 'WOtpInput', c: W.WOtpInput, props: { label: 'Code' } },
  { name: 'WSelect', c: W.WSelect, props: { label: 'Fruit', options: opts } },
  { name: 'WCombobox', c: W.WCombobox, props: { label: 'Fruit', options: opts } },
  { name: 'WSearch', c: W.WSearch, props: { label: 'Search' } },
  { name: 'WDatePicker', c: W.WDatePicker, props: { label: 'Date' } },
  { name: 'WDateRangePicker', c: W.WDateRangePicker, props: { label: 'Dates' } },
  { name: 'WTimePicker', c: W.WTimePicker, props: { label: 'Time' } },
  { name: 'WTimeInput', c: W.WTimeInput, props: { label: 'Time' } },
  { name: 'WScrollField', c: W.WScrollField, props: { label: 'Hours' } },
  { name: 'WCheckbox', c: W.WCheckbox, props: { label: 'Agree' } },
  { name: 'WSwitch', c: W.WSwitch, props: { label: 'Wi-Fi' } },
  { name: 'WGlassSwitch', c: W.WGlassSwitch, props: { label: 'Wi-Fi' } },
  { name: 'WSlider', c: W.WSlider, props: { label: 'Volume' } },
  { name: 'WGlassSlider', c: W.WGlassSlider, props: { label: 'Volume' } },
  { name: 'WRangeSlider', c: W.WRangeSlider, props: { label: 'Price' } },
  { name: 'WRating', c: W.WRating, props: { label: 'Rating' } },
  {
    name: 'WRadioGroup',
    c: W.WRadioGroup,
    props: { label: 'Size', modelValue: 'm' },
    slots: { default: () => [h(W.WRadio, { value: 's', label: 'S' }), h(W.WRadio, { value: 'm', label: 'M' })] },
  },
  {
    name: 'WChipGroup',
    c: W.WChipGroup,
    props: { label: 'Tags' },
    slots: { default: () => [h(W.WChip, { value: 'a', label: 'A' }), h(W.WChip, { value: 'b', label: 'B' })] },
  },
  { name: 'WButtonGroup', c: W.WButtonGroup, props: { label: 'Align', items: [{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }] } },
  { name: 'WFileUpload', c: W.WFileUpload, props: {} },
]

/** Documented exceptions (see each component's docblock). */
const EXEMPT_PROPS: Record<string, string[]> = {
  WFileUpload: ['label'], // its drop zone is the label
  WSearch: ['error'], // a search bar, not a validated field
  WDateRangePicker: ['name'], // `startName` / `endName`
  WGlassSlider: ['name'], // `name` goes to its native range input as an attribute
}
/** M3 chip / button groups and the rating have no supporting text: the message is shown by the app; the state is still set. */
const SILENT_ERROR = ['WChipGroup', 'WButtonGroup', 'WRating']

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
function make(e: Entry, extra: Record<string, unknown> = {}) {
  const w = mount(e.c as never, { props: { ...e.props, ...extra } as never, slots: e.slots as never, attachTo: document.body })
  mounted.push(w)
  return w
}
const TABBABLE = 'input:not([type=hidden]), button, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable=true]'
/** Elements a user can Tab to inside the field (ignores hidden form inputs and visually hidden file inputs with tabindex -1). */
const tabbables = (root: Element) =>
  Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter((el) => !(el as HTMLInputElement).disabled && el.getAttribute('tabindex') !== '-1' && !el.closest('[inert]'))
const propNames = (c: Component) => Object.keys(((c as { props?: Record<string, unknown> }).props ?? {}) as Record<string, unknown>)

describe('field matrix', () => {
  describe.each(FIELDS)('$name', (e) => {
    const props = propNames(e.c)

    it('has the shared field props (disabled, error, label, name)', () => {
      const missing = ['disabled', 'error', 'label', 'name'].filter((p) => !props.includes(p) && !EXEMPT_PROPS[e.name]?.includes(p))
      expect(missing).toEqual([])
    })

    it('disabled: nothing inside can be operated from the keyboard (aria-disabled buttons stay discoverable)', async () => {
      const w = make(e, { disabled: true })
      await nextTick()
      const live = tabbables(w.element as Element).filter((el) => el.getAttribute('aria-disabled') !== 'true')
      expect(live.map((el) => el.outerHTML.slice(0, 80))).toEqual([])
    })

    it('class and style land on the root', () => {
      const w = make(e, { class: 'probe', style: 'margin-top: 3px' } as never)
      expect((w.element as HTMLElement).classList.contains('probe')).toBe(true)
      expect((w.element as HTMLElement).style.marginTop).toBe('3px')
    })

    it('a string error is shown and marks the field invalid', async () => {
      if (!props.includes('error')) return
      const w = make(e, { error: 'Something is wrong' })
      await nextTick()
      const root = w.element as HTMLElement
      if (!SILENT_ERROR.includes(e.name)) expect(root.textContent).toContain('Something is wrong')
      const invalid = root.matches('[aria-invalid=true], [data-wk-invalid]') || root.querySelector('[aria-invalid=true], [data-wk-invalid]')
      expect(invalid).toBeTruthy()
    })

    it('emits one blur when focus leaves the field, and none while it stays inside', async () => {
      if (e.name === 'WSearch') return // a search bar, not a validated field: native blur reaches its input
      const blurs: unknown[] = []
      const w = make(e, { onBlur: (ev: unknown) => blurs.push(ev) })
      const outside = document.createElement('button')
      document.body.append(outside)
      await nextTick()
      const inner = tabbables(w.element as Element)
      expect(inner.length).toBeGreaterThan(0)
      inner[0]!.focus()
      if (inner[1]) inner[1].focus()
      await nextTick()
      expect(blurs.length).toBe(0)
      outside.focus()
      await nextTick()
      await new Promise((r) => setTimeout(r, 0))
      expect(blurs.length).toBe(1)
    })

    it('readonly (when supported) keeps it focusable and marks it read-only', async () => {
      if (!props.includes('readonly') || e.name === 'WRating') return // a read-only rating is an image (role=img) with a text alternative
      const w = make(e, { readonly: true })
      await nextTick()
      const root = w.element as HTMLElement
      expect(tabbables(root).length).toBeGreaterThan(0)
      expect(root.querySelector('[readonly], [aria-readonly=true]') ?? (root.matches('[aria-readonly=true]') ? root : null)).toBeTruthy()
    })
  })

  const exposing = FIELDS.filter((e) => !['WFileUpload'].includes(e.name))
  it.each(exposing)('$name exposes focus(), which moves focus into the field', async (e) => {
    const w = make(e)
    await nextTick()
    const vm = w.vm as unknown as { focus?: () => void }
    expect(typeof vm.focus).toBe('function')
    vm.focus!()
    await nextTick()
    expect((w.element as HTMLElement).contains(document.activeElement)).toBe(true)
  })
})
