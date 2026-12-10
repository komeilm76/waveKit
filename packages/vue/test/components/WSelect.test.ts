import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import type { SelectValue } from '../../src/components/WSelect/types.ts'

type Model = SelectValue | SelectValue[] | null
import { setViewport } from '../helpers.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

const options = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana', disabled: true },
  { value: 'blueberry', label: 'Blueberry' },
  { value: 'cherry', label: 'Cherry', description: 'Sweet' },
]

function mountSelect(props: Record<string, unknown> = {}, initial: Model = null) {
  const value = ref<Model>(initial)
  const Host = defineComponent({
    setup: () => () =>
      h('form', { id: 'f' }, [
        h(WSelect, { options, label: 'Fruit', modelValue: value.value, 'onUpdate:modelValue': (v: Model) => (value.value = v), ...props }),
      ]),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  const combo = () => document.querySelector<HTMLElement>('[role="combobox"]')!
  return { w, value, combo }
}
const opts = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]

beforeEach(() => setViewport(1280))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

describe('WSelect', () => {
  it('is a labelled, focusable combobox', () => {
    const { combo } = mountSelect({ required: true, helper: 'Pick one' })
    expect(combo().tabIndex).toBe(0)
    expect(combo().getAttribute('aria-expanded')).toBe('false')
    expect(combo().getAttribute('aria-haspopup')).toBe('listbox')
    const labelId = combo().getAttribute('aria-labelledby')!.split(' ')[0]!
    expect(document.getElementById(labelId)?.textContent).toContain('Fruit')
    expect(document.getElementById(combo().getAttribute('aria-describedby')!)?.textContent).toContain('Pick one')
    expect(combo().getAttribute('aria-required')).toBe('true')
  })

  it('opens with ArrowDown, uses aria-activedescendant, keeps focus on the combobox', async () => {
    const { combo } = mountSelect()
    combo().focus()
    key(combo(), 'ArrowDown')
    await flush()
    expect(combo().getAttribute('aria-expanded')).toBe('true')
    const listbox = document.getElementById(combo().getAttribute('aria-controls')!)!
    expect(listbox.getAttribute('role')).toBe('listbox')
    expect(combo().getAttribute('aria-activedescendant')).toBe(opts()[0]!.id)
    key(combo(), 'ArrowDown')
    await nextTick()
    expect(combo().getAttribute('aria-activedescendant')).toBe(opts()[2]!.id) // skips disabled
    expect(document.activeElement).toBe(combo())
  })

  it('Enter selects and closes; the value is displayed and submitted with the form', async () => {
    const { combo, value } = mountSelect({ name: 'fruit' })
    combo().focus()
    key(combo(), 'Enter')
    await flush()
    key(combo(), 'End')
    key(combo(), 'Enter')
    await flush()
    expect(value.value).toBe('cherry')
    expect(combo().getAttribute('aria-expanded')).toBe('false')
    expect(combo().textContent).toContain('Cherry')
    const fd = new FormData(document.getElementById('f') as HTMLFormElement)
    expect(fd.get('fruit')).toBe('cherry')
  })

  it('opens at the selected option; Escape closes without changing', async () => {
    const { combo, value } = mountSelect({}, 'blueberry')
    combo().focus()
    key(combo(), ' ')
    await flush()
    expect(combo().getAttribute('aria-activedescendant')).toBe(opts()[2]!.id)
    expect(opts()[2]!.getAttribute('aria-selected')).toBe('true')
    key(combo(), 'ArrowUp')
    key(combo(), 'Escape')
    await flush()
    expect(value.value).toBe('blueberry')
    expect(combo().getAttribute('aria-expanded')).toBe('false')
  })

  it('Tab or Enter on the option that is already selected closes without a change event', async () => {
    const changes: unknown[] = []
    const { combo, value } = mountSelect({ onChange: (v: unknown) => changes.push(v) }, 'blueberry')
    combo().focus()
    key(combo(), 'ArrowDown')
    await flush()
    key(combo(), 'Tab')
    await flush()
    key(combo(), 'Enter')
    await flush()
    key(combo(), 'Enter')
    await flush()
    expect(value.value).toBe('blueberry')
    expect(changes).toEqual([])
    key(combo(), 'ArrowDown')
    await flush()
    key(combo(), 'ArrowDown')
    key(combo(), 'Enter')
    await flush()
    expect(changes).toEqual(['cherry'])
  })

  it('typing on the closed combobox selects like a native select', async () => {
    const { combo, value } = mountSelect()
    key(combo(), 'c')
    expect(value.value).toBe('cherry')
  })

  it('click opens, clicking an option selects; disabled options are inert', async () => {
    const { combo, value } = mountSelect()
    combo().click()
    await flush()
    opts()[1]!.click()
    expect(value.value).toBeNull()
    opts()[0]!.click()
    await flush()
    expect(value.value).toBe('apple')
  })

  it('multiple: toggles values, stays open, aria-multiselectable', async () => {
    const { combo, value } = mountSelect({ multiple: true }, [])
    combo().click()
    await flush()
    expect(document.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable')).toBe('true')
    opts()[0]!.click()
    await nextTick()
    opts()[3]!.click()
    await flush()
    expect(value.value).toEqual(['apple', 'cherry'])
    expect(combo().getAttribute('aria-expanded')).toBe('true')
    expect(combo().textContent).toContain('Apple, Cherry')
    opts()[0]!.click()
    expect(value.value).toEqual(['cherry'])
  })

  it('compact windows get a bottom sheet with a focusable listbox', async () => {
    setViewport(400)
    const { combo, value } = mountSelect()
    combo().click()
    await flush()
    await flush()
    const sheet = document.querySelector('.wk-dialog--sheet')
    expect(sheet).not.toBeNull()
    const lb = sheet!.querySelector<HTMLElement>('[role="listbox"]')!
    expect(document.activeElement).toBe(lb)
    key(lb, 'ArrowDown')
    key(lb, 'Enter')
    await flush()
    expect(value.value).toBe('blueberry')
  })

  it('the phone sheet renders the same custom option slot and a localisable Done', async () => {
    setViewport(400)
    const value = ref<Model>([])
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(
            WSelect,
            { options, label: 'Fruit', multiple: true, labels: { done: 'Fertig' }, modelValue: value.value, 'onUpdate:modelValue': (v: Model) => (value.value = v) },
            { option: ({ option, selected }: { option: { label: string }; selected: boolean }) => h('b', { class: 'custom' }, `${option.label}${selected ? ' ✓' : ''}`) },
          ),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    document.querySelector<HTMLElement>('[role="combobox"]')!.click()
    await flush()
    await flush()
    const sheet = document.querySelector('.wk-dialog--sheet')!
    expect(sheet.querySelectorAll('[role="option"] b.custom').length).toBe(options.length)
    expect(sheet.querySelector('.wk-select__done')!.textContent).toBe('Fertig')
  })

  it('shows an error message and aria-invalid', () => {
    const { combo } = mountSelect({ error: 'Required' })
    expect(combo().getAttribute('aria-invalid')).toBe('true')
    expect(document.querySelector('.wk-field__support-text')?.textContent).toBe('Required')
  })

  it('virtualises long lists and always renders the active option', async () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ value: i, label: `Item ${String(i).padStart(4, '0')}` }))
    const { combo, value } = mountSelect({ options: many })
    combo().focus()
    key(combo(), 'ArrowDown')
    await flush()
    const rendered = opts()
    expect(rendered.length).toBeGreaterThan(5)
    expect(rendered.length).toBeLessThan(40)
    expect(rendered[0]!.getAttribute('aria-setsize')).toBe('1000')
    expect(rendered[0]!.getAttribute('aria-posinset')).toBe('1')
    key(combo(), 'End')
    await nextTick()
    const activeId = combo().getAttribute('aria-activedescendant')!
    const activeEl = document.getElementById(activeId)!
    expect(activeEl).not.toBeNull()
    expect(activeEl.getAttribute('aria-posinset')).toBe('1000')
    expect(opts().length).toBeLessThan(40)
    const spacer = document.querySelector<HTMLElement>('.wk-select__spacer')!
    expect(parseFloat(spacer.style.blockSize)).toBeGreaterThan(1000)
    key(combo(), 'Enter')
    await flush()
    expect(value.value).toBe(999)
  })

  it('virtual=false renders everything', async () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ value: i, label: `Item ${i}` }))
    const { combo } = mountSelect({ options: many, virtual: false })
    combo().click()
    await flush()
    expect(opts()).toHaveLength(150)
  })

  it('renders a hidden, zero-height copy of the label so shrink-to-fit fields never truncate it', () => {
    mountSelect({ required: true })
    const sizer = document.querySelector('.wk-field__sizer')!
    expect(sizer.getAttribute('aria-hidden')).toBe('true')
    expect(sizer.textContent).toBe('Fruit *')
    // the accessible name still comes from the real label only
    expect(document.querySelector('[role="combobox"]')!.getAttribute('aria-labelledby')).not.toContain(sizer.id || '__none__')
  })

  it('omits the sizer without a label', () => {
    mountSelect({ label: undefined, 'aria-label': 'Fruit' })
    expect(document.querySelector('.wk-field__sizer')).toBeNull()
  })
})
