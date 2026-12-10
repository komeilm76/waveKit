import axe from 'axe-core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WSearch from '../../src/components/WSearch/WSearch.vue'
import type { SelectValue } from '../../src/components/WSelect/types.ts'
import { setViewport } from '../helpers.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
beforeEach(() => setViewport(1280))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
})
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const cities = ['Berlin', 'Bern', 'Dresden', 'Falkenstein', 'Genève', 'Plauen', { value: 'zz', label: 'Zürich', disabled: true }]

function setup(props: Record<string, unknown> = {}, slots: Record<string, () => unknown> = {}) {
  const q = ref('')
  const open = ref(false)
  const events: { submit: string[]; select: Array<[SelectValue, unknown]>; search: string[] } = { submit: [], select: [], search: [] }
  const w = mount(
    defineComponent({
      setup: () => () => [
        h(
          WSearch,
          {
            suggestions: cities,
            placeholder: 'Search cities',
            searchDebounce: 0,
            modelValue: q.value,
            'onUpdate:modelValue': (v: string) => (q.value = v),
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            onSubmit: (v: string) => events.submit.push(v),
            onSelect: (v: SelectValue, o: unknown) => events.select.push([v, o]),
            onSearch: (v: string) => events.search.push(v),
            ...props,
          },
          slots,
        ),
        h('button', { id: 'after', type: 'button' }, 'after'),
      ],
    }),
    { attachTo: document.body, global: { stubs: { transition: false, 'transition-group': false } } },
  )
  mounted.push(w)
  return { w, q, open, events }
}
const field = () => document.querySelector<HTMLInputElement>('input.wk-search__input')!
const type = async (text: string) => {
  const el = field()
  el.focus()
  el.value = text
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await flush()
}
async function axeViolations(): Promise<string[]> {
  const off = ['color-contrast', 'target-size', 'scrollable-region-focusable', 'region', 'landmark-one-main', 'page-has-heading-one', 'bypass', 'document-title', 'html-has-lang']
  const res = await axe.run(document.body, { resultTypes: ['violations'], rules: Object.fromEntries(off.map((r) => [r, { enabled: false }])) })
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
}
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]

describe('WSearch — docked view', () => {
  it('is a search landmark with a labelled combobox, collapsed until typing', async () => {
    setup()
    await flush()
    const landmark = document.querySelector('[role="search"]')!
    expect(landmark.getAttribute('aria-label')).toBe('Search cities')
    const input = field()
    expect(input.getAttribute('role')).toBe('combobox')
    expect(input.getAttribute('aria-label')).toBe('Search cities')
    expect(input.getAttribute('aria-expanded')).toBe('false')
    expect(input.hasAttribute('aria-controls')).toBe(false) // never point at a list that isn't rendered
    expect(input.getAttribute('type')).toBe('search')
    expect(input.getAttribute('enterkeyhint')).toBe('search')
  })

  it('filters accent-insensitively with the match highlighted', async () => {
    setup()
    await type('gene')
    expect(options().map((o) => o.textContent?.trim())).toEqual(['Genève'])
    expect(document.querySelector('.wk-combobox__mark')?.textContent).toBe('Genè')
    expect(field().getAttribute('aria-expanded')).toBe('true')
    expect(field().getAttribute('aria-controls')).toBe(document.querySelector('[role="listbox"]')!.id)
  })

  it('arrows move the highlight (skipping disabled) while focus stays in the field; Enter picks it', async () => {
    const { q, events, open } = setup()
    await type('r')
    const input = field()
    key(input, 'ArrowDown')
    await flush()
    expect(document.activeElement).toBe(input)
    const first = options()[0]!
    expect(input.getAttribute('aria-activedescendant')).toBe(first.id)
    expect(first.getAttribute('aria-selected')).toBe('true')
    key(input, 'ArrowUp') // wraps to the last enabled option, never the disabled Zürich
    await flush()
    const active = document.getElementById(input.getAttribute('aria-activedescendant')!)!
    expect(active.getAttribute('aria-disabled')).toBeNull()
    key(input, 'Enter')
    await flush()
    expect(events.select).toHaveLength(1)
    expect(q.value).toBe(active.textContent?.trim())
    expect(events.submit).toEqual([])
    expect(open.value).toBe(false)
  })

  it('Enter without a highlight submits the trimmed text', async () => {
    const { events, open } = setup()
    await type('  plauen ')
    key(field(), 'Enter')
    await flush()
    expect(events.submit).toEqual(['plauen'])
    expect(open.value).toBe(false)
  })

  it('Enter that confirms an input-method composition does not submit half a query', async () => {
    const { events } = setup()
    await type('ber')
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true }))
    await flush()
    expect(events.submit).toEqual([])
    expect(events.select).toEqual([])
  })

  it('close-on-submit=false keeps the suggestions open', async () => {
    const { events, open } = setup({ closeOnSubmit: false })
    await type('ber')
    key(field(), 'Enter')
    await flush()
    expect(events.submit).toEqual(['ber'])
    expect(open.value).toBe(true)
  })

  it('clicking a suggestion selects it; disabled ones do nothing', async () => {
    const { q, events } = setup()
    await type('z')
    options()[0]!.click()
    await flush()
    expect(events.select).toEqual([])
    await type('dres')
    options()[0]!.click()
    await flush()
    expect(q.value).toBe('Dresden')
    expect(events.select[0]![0]).toBe('Dresden')
  })

  it('Esc closes the suggestions first, then clears the text', async () => {
    const { q, open } = setup()
    await type('ber')
    key(field(), 'Escape')
    await flush()
    expect(open.value).toBe(false)
    expect(q.value).toBe('ber')
    key(field(), 'Escape')
    await flush()
    expect(q.value).toBe('')
  })

  it('the clear button empties the field, emits search("") and keeps focus', async () => {
    const { q, events } = setup()
    await type('ber')
    const clear = document.querySelector<HTMLButtonElement>('button[aria-label="Clear search"]')!
    clear.click()
    await flush()
    expect(q.value).toBe('')
    expect(events.search.at(-1)).toBe('')
    expect(document.activeElement).toBe(field())
    expect(document.querySelector('button[aria-label="Clear search"]')).toBeNull()
  })

  it('emits a debounced search event', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { events } = setup({ searchDebounce: 200 })
    const el = field()
    for (const t of ['p', 'pl', 'pla']) {
      el.value = t
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await nextTick()
    expect(events.search).toEqual([])
    vi.advanceTimersByTime(250)
    expect(events.search).toEqual(['pla'])
  })

  it('blur closes the suggestions', async () => {
    const { open } = setup()
    await type('ber')
    document.getElementById('after')!.focus()
    await flush()
    expect(open.value).toBe(false)
  })

  it('shows loading / no-results status rows', async () => {
    setup({ filter: false, suggestions: [], loading: true, noResultsText: 'Nothing found' })
    await type('xyz')
    expect(document.querySelector('.wk-combobox__status')?.textContent).toBe('Loading…')
    mounted.splice(0).forEach((m) => m.unmount())
    document.body.innerHTML = ''
    setup({ filter: false, suggestions: [], loading: false, noResultsText: 'Nothing found' })
    await type('xyz')
    expect(document.querySelector('.wk-combobox__status')?.textContent).toBe('Nothing found')
  })

  it('the suggestion slot replaces the row content', async () => {
    setup({}, { suggestion: (({ option }: { option: { label: string } }) => h('b', { class: 'custom' }, option.label.toUpperCase())) as () => unknown })
    await type('pla')
    expect(document.querySelector('.custom')?.textContent).toBe('PLAUEN')
  })

  it('routes attributes: class to the root, the rest to the field', async () => {
    setup({ class: 'mine', 'data-x': '1', autocapitalize: 'off' })
    await flush()
    expect(document.querySelector('.wk-search')!.classList.contains('mine')).toBe(true)
    expect(field().classList.contains('mine')).toBe(false)
    expect(field().dataset.x).toBe('1')
    expect(field().getAttribute('autocapitalize')).toBe('off')
  })

  it('a disabled search does not open', async () => {
    const { open } = setup({ disabled: true })
    await flush()
    expect(field().disabled).toBe(true)
    key(field(), 'ArrowDown')
    await flush()
    expect(open.value).toBe(false)
  })
})

describe('WSearch — full-screen view', () => {
  it('auto switches to a trigger button on compact windows, which opens a modal search view', async () => {
    setViewport(400)
    const { open } = setup()
    await flush()
    expect(document.querySelector('input.wk-search__input')).toBeNull()
    const trigger = document.querySelector<HTMLButtonElement>('.wk-search__trigger')!
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    trigger.focus()
    trigger.click()
    await flush()
    await flush()
    expect(open.value).toBe(true)
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-label')).toBe('Search cities')
    expect(dialog.classList.contains('wk-search__view')).toBe(true)
    // focus lands in the field (autofocus), not on the back button
    expect(document.activeElement).toBe(field())
    expect(dialog.contains(field())).toBe(true)
  })

  it('typing shows suggestions inside the view; picking one closes it and returns focus', async () => {
    const { q, events, open } = setup({ view: 'fullscreen' })
    await flush()
    const trigger = document.querySelector<HTMLButtonElement>('.wk-search__trigger')!
    trigger.focus()
    trigger.click()
    await flush()
    await flush()
    await type('fal')
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.querySelector('[role="listbox"]')).not.toBeNull()
    key(field(), 'ArrowDown')
    key(field(), 'Enter')
    await flush()
    await flush()
    expect(q.value).toBe('Falkenstein')
    expect(events.select[0]![0]).toBe('Falkenstein')
    expect(open.value).toBe(false)
    await flush()
    expect(document.activeElement).toBe(trigger)
    expect(trigger.textContent).toContain('Falkenstein')
  })

  it('the back button and Esc close the view', async () => {
    const { open } = setup({ view: 'fullscreen' })
    await flush()
    document.querySelector<HTMLButtonElement>('.wk-search__trigger')!.click()
    await flush()
    await flush()
    document.querySelector<HTMLButtonElement>('button[aria-label="Back"]')!.click()
    await flush()
    expect(open.value).toBe(false)
    document.querySelector<HTMLButtonElement>('.wk-search__trigger')!.click()
    await flush()
    await flush()
    await type('ber')
    key(field(), 'Escape')
    await flush()
    expect(open.value).toBe(false)
  })

  it('a named search still submits with the surrounding form (hidden input)', async () => {
    setViewport(400)
    const q = ref('Plauen')
    const w = mount(
      defineComponent({
        setup: () => () => h('form', { id: 'f' }, [h(WSearch, { name: 'q', modelValue: q.value, 'onUpdate:modelValue': (v: string) => (q.value = v) })]),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    await flush()
    expect(new FormData(document.getElementById('f') as HTMLFormElement).get('q')).toBe('Plauen')
  })

  it('the default slot renders in the view with a close function', async () => {
    const { open } = setup({ view: 'fullscreen' }, {
      default: (({ close }: { close: () => void }) => h('button', { id: 'recent', onClick: close }, 'Recent')) as () => unknown,
    })
    open.value = true
    await flush()
    await flush()
    document.getElementById('recent')!.click()
    await flush()
    expect(open.value).toBe(false)
  })

  it('has no axe violations while open with a highlighted suggestion', async () => {
    setup({ view: 'fullscreen' })
    await flush()
    document.querySelector<HTMLButtonElement>('.wk-search__trigger')!.click()
    await flush()
    await flush()
    await type('ber')
    key(field(), 'ArrowDown')
    await flush()
    expect(await axeViolations()).toEqual([])
  })
})

describe('WSearch — a11y', () => {
  it('has no axe violations in the open docked view with a highlighted suggestion', async () => {
    setup()
    await type('ber')
    key(field(), 'ArrowDown')
    await flush()
    expect(field().getAttribute('aria-activedescendant')).toBeTruthy()
    expect(await axeViolations()).toEqual([])
  })
})
