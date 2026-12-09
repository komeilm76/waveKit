import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, type VNode } from 'vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import type { SelectValue } from '../../src/components/WSelect/types.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
const hh = h as unknown as (c: unknown, props?: Record<string, unknown>) => VNode

const fruits = ['Apple', 'Apricot', 'Banana', 'Cherry', { value: 'durian', label: 'Durian', disabled: true }]

function setup(props: Record<string, unknown> = {}, initial: SelectValue[] = []) {
  const value = ref<SelectValue[]>(initial)
  const changes: SelectValue[][] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h('form', { id: 'f' }, [
          hh(WCombobox, {
            options: fruits,
            label: 'Fruit',
            multiple: true,
            name: 'fruit',
            modelValue: value.value,
            'onUpdate:modelValue': (v: SelectValue[]) => (value.value = v),
            onChange: (v: SelectValue[]) => changes.push(v),
            ...props,
          }),
          h('button', { id: 'after', type: 'button' }, 'after'),
        ]),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  const input = () => document.querySelector<HTMLInputElement>('input[role="combobox"]')!
  const type = async (text: string) => {
    input().focus()
    input().value = text
    input().dispatchEvent(new Event('input', { bubbles: true }))
    await flush()
  }
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  const chips = () => [...document.querySelectorAll<HTMLElement>('.wk-combobox__chips .wk-chip__action')]
  const status = () => document.querySelector('[role="status"]')!.textContent
  return { w, value, changes, input, type, options, chips, status }
}

describe('WCombobox multiple', () => {
  it('is a multi-select listbox; choosing toggles, clears the text and keeps the list open', async () => {
    const t = setup()
    await t.type('ap')
    expect(document.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable')).toBe('true')
    expect(t.options().map((o) => o.textContent?.trim())).toEqual(['Apple', 'Apricot'])
    key(t.input(), 'Enter')
    await flush()
    expect(t.value.value).toEqual(['Apple'])
    expect(t.input().value).toBe('')
    expect(t.input().getAttribute('aria-expanded')).toBe('true') // still open, now unfiltered
    expect(t.options()).toHaveLength(5)
    expect(t.options()[0]!.getAttribute('aria-selected')).toBe('true')
    // The highlight stays on the option just chosen.
    expect(t.input().getAttribute('aria-activedescendant')).toBe(t.options()[0]!.id)
    t.options()[2]!.click() // Banana
    await flush()
    expect(t.value.value).toEqual(['Apple', 'Banana'])
    t.options()[0]!.click() // Apple again → removed
    await flush()
    expect(t.value.value).toEqual(['Banana'])
    expect(t.changes).toEqual([['Apple'], ['Apple', 'Banana'], ['Banana']])
    expect(t.status()).toBe('Apple removed')
  })

  it('renders chips, describes the selection on the input, and submits one hidden input per value', async () => {
    const t = setup({}, ['Banana', 'Cherry'])
    await flush()
    expect(t.chips().map((c) => c.textContent?.trim())).toEqual(['Banana', 'Cherry'])
    expect(t.chips().every((c) => c.getAttribute('tabindex') === '-1')).toBe(true) // one tab stop: the input
    const describedBy = t.input().getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)!.textContent).toBe('Selected: Banana, Cherry')
    const data = new FormData(document.querySelector('form')!)
    expect(data.getAll('fruit')).toEqual(['Banana', 'Cherry'])
    expect(document.querySelector('.wk-combobox')!.classList.contains('wk-field--floated')).toBe(true)
    const remove = document.querySelectorAll<HTMLButtonElement>('.wk-chip__remove')[0]!
    expect(remove.getAttribute('aria-label')).toBe('Remove Banana')
    remove.click()
    await flush()
    expect(t.value.value).toEqual(['Cherry'])
  })

  it('Backspace in an empty field and ← at the start move to the chips; ←/→ walk them; Backspace removes and keeps focus inside', async () => {
    const t = setup({}, ['Apple', 'Banana', 'Cherry'])
    await flush()
    t.input().focus()
    key(t.input(), 'Backspace')
    await flush()
    expect(document.activeElement).toBe(t.chips()[2])
    key(document.activeElement!, 'ArrowLeft')
    expect(document.activeElement).toBe(t.chips()[1])
    key(document.activeElement!, 'ArrowRight')
    key(document.activeElement!, 'ArrowRight') // past the last chip → back to the text field
    expect(document.activeElement).toBe(t.input())
    key(t.input(), 'ArrowLeft') // caret at 0
    expect(document.activeElement).toBe(t.chips()[2])
    key(document.activeElement!, 'ArrowLeft')
    key(document.activeElement!, 'Backspace') // removes Banana, focus → previous chip (Apple)
    await flush()
    expect(t.value.value).toEqual(['Apple', 'Cherry'])
    expect(document.activeElement?.textContent?.trim()).toBe('Apple')
    expect(t.status()).toBe('Banana removed')
    key(document.activeElement!, 'Delete') // first chip removed → focus the next one (Cherry)
    await flush()
    expect(document.activeElement?.textContent?.trim()).toBe('Cherry')
    key(document.activeElement!, 'Backspace') // last chip removed → focus the text field
    await flush()
    expect(t.value.value).toEqual([])
    expect(document.activeElement).toBe(t.input())
  })

  it('Esc on a chip returns to the text field; typing text is not swallowed by the chips', async () => {
    const t = setup({}, ['Apple'])
    await flush()
    t.input().focus()
    key(t.input(), 'Backspace')
    expect(document.activeElement).toBe(t.chips()[0])
    key(document.activeElement!, 'Escape')
    expect(document.activeElement).toBe(t.input())
    await t.type('ch')
    t.input().selectionStart = t.input().selectionEnd = 2
    key(t.input(), 'ArrowLeft') // caret not at 0 → stays in the text
    key(t.input(), 'Backspace') // text not empty → normal editing
    expect(document.activeElement).toBe(t.input())
  })

  it('allowCustom turns free text into a chip on Enter and on blur; duplicates are ignored', async () => {
    const t = setup({ allowCustom: true })
    await t.type('Mango')
    key(t.input(), 'Enter')
    await flush()
    expect(t.value.value).toEqual(['Mango'])
    expect(t.chips().map((c) => c.textContent?.trim())).toEqual(['Mango'])
    await t.type('Mango') // already a chip → not added twice
    key(t.input(), 'Enter')
    await flush()
    expect(t.value.value).toEqual(['Mango'])
    await t.type('Kiwi')
    document.getElementById('after')!.focus()
    t.input().closest('.wk-combobox')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('after') }))
    await flush()
    expect(t.value.value).toEqual(['Mango', 'Kiwi'])
  })

  it('without allowCustom, unmatched text stays on Enter (to fix a typo) and is dropped on blur', async () => {
    const t = setup()
    await t.type('Banan')
    // Enter picks the highlighted best match.
    key(t.input(), 'Enter')
    await flush()
    expect(t.value.value).toEqual(['Banana'])
    await t.type('zzz')
    key(t.input(), 'Enter')
    await flush()
    expect(t.input().value).toBe('zzz')
    t.input().closest('.wk-combobox')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('after') }))
    await flush()
    expect(t.input().value).toBe('')
    expect(t.value.value).toEqual(['Banana'])
  })

  it('the clear button empties the selection; disabled options and a disabled field cannot change it', async () => {
    const t = setup({}, ['Apple'])
    await t.type('dur')
    expect(t.options()[0]!.getAttribute('aria-disabled')).toBe('true')
    t.options()[0]!.click()
    await flush()
    expect(t.value.value).toEqual(['Apple'])
    document.querySelector<HTMLButtonElement>('.wk-field__action')!.click()
    await flush()
    expect(t.value.value).toEqual([])
    expect(t.changes.at(-1)).toEqual([])
    const d = setup({ disabled: true }, ['Cherry'])
    await flush()
    expect([...document.querySelectorAll<HTMLButtonElement>('.wk-chip__remove')].at(-1)!.disabled).toBe(true)
    expect(d.value.value).toEqual(['Cherry'])
  })

  it('programmatic changes update the chips without echoing events or touching the text', async () => {
    const t = setup({}, ['Apple'])
    await t.type('ch')
    t.value.value = ['Apple', 'Cherry']
    await flush()
    expect(t.chips().map((c) => c.textContent?.trim())).toEqual(['Apple', 'Cherry'])
    expect(t.input().value).toBe('ch')
    expect(t.changes).toEqual([])
  })
})

describe('WCombobox single: no change event for a no-op commit', () => {
  it('retyping the current label and leaving does not emit change', async () => {
    const value = ref<SelectValue | null>('Banana')
    const changes: unknown[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h('div', [
            hh(WCombobox, { options: fruits, label: 'Fruit', modelValue: value.value, 'onUpdate:modelValue': (v: SelectValue | null) => (value.value = v), onChange: (v: unknown) => changes.push(v) }),
            h('button', { id: 'after' }, 'after'),
          ]),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    const input = document.querySelector<HTMLInputElement>('input[role="combobox"]')!
    input.focus()
    input.value = 'banana'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await flush()
    input.closest('.wk-combobox')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('after') }))
    await flush()
    expect(input.value).toBe('Banana')
    expect(changes).toEqual([])
  })
})
