import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, type VNode } from 'vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import type { SelectValue } from '../../src/components/WSelect/types.ts'

/** `h` without overload resolution (WCombobox is generic over its model type). */
const hh = h as unknown as (c: unknown, props?: Record<string, unknown>) => VNode

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

const cities = ['Berlin', 'Bern', 'Bergen', 'Heidelberg', 'Zürich', 'São Paulo', { value: 'oslo', label: 'Oslo', disabled: true }]

function setup(props: Record<string, unknown> = {}, initial: SelectValue | null = null) {
  const value = ref<SelectValue | null>(initial)
  const searches: string[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h('form', { id: 'f' }, [
          hh(WCombobox, {
            options: cities,
            label: 'City',
            modelValue: value.value,
            'onUpdate:modelValue': (v: SelectValue | null) => (value.value = v),
            onSearch: (q: string) => searches.push(q),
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
  return { w, value, input, type, searches }
}
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('WCombobox', () => {
  it('is a labelled text combobox with list autocomplete', () => {
    const { input } = setup()
    expect(input().getAttribute('aria-autocomplete')).toBe('list')
    expect(input().getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector(`label[for="${input().id}"]`)?.textContent).toContain('City')
    expect(input().getAttribute('autocomplete')).toBe('off')
  })

  it('filters accent-insensitively, ranks, highlights, and pre-selects the best match', async () => {
    const { input, type } = setup()
    await type('ber')
    expect(input().getAttribute('aria-expanded')).toBe('true')
    expect(options().map((o) => o.textContent?.trim())).toEqual(['Berlin', 'Bern', 'Bergen', 'Heidelberg'])
    expect(options()[0]!.querySelector('mark')?.textContent).toBe('Ber')
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[0]!.id)
    await type('zur')
    expect(options().map((o) => o.textContent?.trim())).toEqual(['Zürich'])
    await type('sao')
    expect(options()[0]!.textContent).toContain('São Paulo')
  })

  it('keys that confirm an input-method composition (Enter, Esc) neither pick nor close', async () => {
    const { input, type, value } = setup()
    await type('ber')
    key(input(), 'Enter', { isComposing: true })
    key(input(), 'Escape', { isComposing: true })
    await flush()
    expect(value.value).toBeNull()
    expect(input().getAttribute('aria-expanded')).toBe('true')
  })

  it('picking the option that is already selected emits no change', async () => {
    const changes: unknown[] = []
    const { input, value } = setup({ onChange: (v: unknown) => changes.push(v) }, 'Bern')
    input().focus()
    key(input(), 'ArrowDown')
    await flush()
    key(input(), 'Enter')
    await flush()
    expect(value.value).toBe('Bern')
    expect(changes).toEqual([])
    expect(input().getAttribute('aria-expanded')).toBe('false')
  })

  it('Enter accepts the highlighted option and does not submit the form', async () => {
    const { input, type, value } = setup()
    const submit = vi.fn((e: Event) => e.preventDefault())
    document.getElementById('f')!.addEventListener('submit', submit)
    await type('ber')
    key(input(), 'ArrowDown')
    await nextTick()
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    input().dispatchEvent(ev)
    await flush()
    expect(ev.defaultPrevented).toBe(true)
    expect(value.value).toBe('Bern')
    expect(input().value).toBe('Bern')
    expect(input().getAttribute('aria-expanded')).toBe('false')
  })

  it('opening with a value shows the whole list, starting at the selection', async () => {
    const { input } = setup({}, 'Zürich')
    expect(input().value).toBe('Zürich')
    input().focus()
    key(input(), 'ArrowDown')
    await flush()
    expect(options()).toHaveLength(7)
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[4]!.id)
  })

  it('arrow keys skip disabled options; Escape closes, then cancels the edit', async () => {
    const { input, type, value } = setup({}, 'Bern')
    await type('o')
    // Oslo (disabled) and São Paulo match
    expect(options().some((o) => o.getAttribute('aria-disabled') === 'true')).toBe(true)
    key(input(), 'ArrowDown')
    await nextTick()
    const act = document.getElementById(input().getAttribute('aria-activedescendant')!)!
    expect(act.getAttribute('aria-disabled')).toBeNull()
    key(input(), 'Escape')
    await flush()
    expect(input().getAttribute('aria-expanded')).toBe('false')
    expect(input().value).toBe('o')
    key(input(), 'Escape')
    await flush()
    expect(input().value).toBe('Bern')
    expect(value.value).toBe('Bern')
  })

  it('blur reverts unknown text unless allowCustom; exact text (any case) selects', async () => {
    const a = setup({}, 'Bern')
    await a.type('Atlantis')
    document.getElementById('after')!.focus()
    a.input().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('after') }))
    await flush()
    expect(a.input().value).toBe('Bern')
    await a.type('bergen')
    a.input().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
    await flush()
    expect(a.value.value).toBe('Bergen')
    mounted.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''

    const b = setup({ allowCustom: true, name: 'city' })
    await b.type('Atlantis')
    key(b.input(), 'Enter')
    await flush()
    expect(b.value.value).toBe('Atlantis')
    expect(new FormData(document.getElementById('f') as HTMLFormElement).get('city')).toBe('Atlantis')
  })

  it('shows "No results" and announces counts politely', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { type } = setup()
    await type('xyz')
    expect(document.querySelector('.wk-combobox__status')?.textContent).toBe('No results')
    await type('ber')
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(document.querySelector('.wk-combobox [role="status"]')?.textContent).toBe('4 results available')
  })

  it('server mode: emits debounced search, does not filter, shows loading', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { type, searches, w } = setup({ filter: false, loading: true, options: [] })
    await type('b')
    await type('be')
    vi.advanceTimersByTime(250)
    expect(searches).toEqual(['be'])
    expect(document.querySelector('.wk-combobox__status')?.textContent).toBe('Loading…')
    await w.setProps({})
    expect(document.querySelector('.wk-combobox__spinner')).not.toBeNull()
  })

  it('clear button empties the value and keeps focus', async () => {
    const { input, value } = setup({}, 'Berlin')
    input().focus()
    ;(document.querySelector('.wk-field__action') as HTMLElement).click()
    await flush()
    expect(value.value).toBeNull()
    expect(input().value).toBe('')
    expect(document.activeElement).toBe(input())
  })

  it('virtualises large result sets', async () => {
    const many = Array.from({ length: 2000 }, (_, i) => `Option ${i}`)
    const { type, input } = setup({ options: many })
    await type('option')
    expect(options().length).toBeLessThan(40)
    expect(options()[0]!.getAttribute('aria-setsize')).toBe('2000')
    key(input(), 'ArrowUp')
    await nextTick()
    expect(document.getElementById(input().getAttribute('aria-activedescendant')!)?.getAttribute('aria-posinset')).toBe('2000')
  })
})
