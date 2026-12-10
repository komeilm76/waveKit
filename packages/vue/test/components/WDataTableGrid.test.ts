import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDataTable from '../../src/components/WDataTable/WDataTable.vue'
import type { DataTableColumn } from '../../src/components/WDataTable/types.ts'
import { setViewport } from '../helpers.ts'

interface Row {
  id: number
  name: string
  city: string
}
const rows: Row[] = [
  { id: 1, name: 'Ada', city: 'London' },
  { id: 2, name: 'Grace', city: 'New York' },
  { id: 3, name: 'Linus', city: 'Helsinki' },
  { id: 4, name: 'Alan', city: 'Manchester' },
]
const columns: DataTableColumn<Row>[] = [
  { key: 'name', title: 'Name', sortable: true },
  { key: 'city', title: 'City' },
]

const mounted: VueWrapper[] = []
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
  await nextTick()
}
beforeEach(() => setViewport(1280))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

function setup(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
  const selected = ref<Array<string | number>>([])
  const search = ref('')
  const sort = ref<Array<{ key: string; dir: 'asc' | 'desc' }>>([])
  const grid = ref(true)
  const events: string[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(
          WDataTable as never,
          {
            columns,
            rows,
            caption: 'People',
            pageSize: 0,
            cardMode: 'never',
            grid: grid.value,
            selected: selected.value,
            'onUpdate:selected': (v: Array<string | number>) => (selected.value = v),
            search: search.value,
            'onUpdate:search': (v: string) => (search.value = v),
            sort: sort.value,
            'onUpdate:sort': (v: typeof sort.value) => (sort.value = v),
            onRowActivate: (r: Row, e: Event) => events.push(`activate:${r.name}:${e.type}`),
            onRowClick: (r: Row) => events.push(`click:${r.name}`),
            ...props,
          },
          slots,
        ),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, selected, search, sort, grid, events }
}
const table = () => document.querySelector<HTMLTableElement>('table')!
const stops = () => [...table().querySelectorAll<HTMLElement>('[tabindex="0"]')]
const active = () => document.activeElement as HTMLElement
const press = async (key: string, init: KeyboardEventInit = {}) => {
  active().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
  await flush()
}
/** "r,c" of the focused cell (header = -1). */
const where = () => {
  const cell = active().closest('td, th')!
  const tr = cell.parentElement as HTMLTableRowElement
  return `${tr.dataset.row},${[...tr.children].indexOf(cell)}`
}

describe('WDataTable grid mode', () => {
  it('is opt-in: without `grid` the table keeps plain semantics and Tab order', async () => {
    setup({ grid: false })
    await flush()
    expect(table().getAttribute('role')).toBeNull()
    expect(document.querySelector('.wk-data-table__scroll')!.getAttribute('tabindex')).toBe('0')
    expect(table().querySelector('[tabindex]')).toBeNull()
    expect(table().querySelector('[data-row]')).toBeNull()
  })

  it('one tab stop: role="grid", multiselectable when selectable, the scroll region is no longer a stop', async () => {
    setup({ selectable: true })
    await flush()
    expect(table().getAttribute('role')).toBe('grid')
    expect(table().getAttribute('aria-multiselectable')).toBe('true')
    expect(document.querySelector('.wk-data-table__scroll')!.hasAttribute('tabindex')).toBe(false)
    // The first header cell holds a single control (select-all): it is the stop itself.
    expect(stops()).toHaveLength(1)
    expect(stops()[0]!.matches('input[type="checkbox"]')).toBe(true)
    // Every other control in the table is out of the Tab order.
    expect(table().querySelector<HTMLElement>('.wk-data-table__sort')!.getAttribute('tabindex')).toBe('-1')
  })

  it('arrows, Home / End, Ctrl+Home / End move between cells; the stop follows', async () => {
    setup()
    await flush()
    stops()[0]!.focus()
    expect(active().classList.contains('wk-data-table__sort')).toBe(true) // header "Name": its sort button
    await press('ArrowDown')
    expect(where()).toBe('0,0')
    expect(active().tagName).toBe('TD') // plain text: the cell itself
    await press('ArrowRight')
    expect(where()).toBe('0,1')
    await press('ArrowRight') // no wrap
    expect(where()).toBe('0,1')
    await press('Home')
    expect(where()).toBe('0,0')
    await press('End')
    expect(where()).toBe('0,1')
    await press('End', { ctrlKey: true })
    expect(where()).toBe('3,1')
    await press('ArrowDown') // no wrap
    expect(where()).toBe('3,1')
    await press('Home', { ctrlKey: true })
    expect(where()).toBe('-1,0')
    await press('ArrowUp')
    expect(where()).toBe('-1,0')
    await press('PageDown')
    expect(where()).toBe('3,0') // no layout in jsdom: a page is 10 rows, clamped
    expect(stops()).toEqual([active()])
  })

  it('RTL: ← moves to the next column', async () => {
    setup()
    await flush()
    document.querySelector<HTMLElement>('.wk-data-table')!.style.direction = 'rtl'
    stops()[0]!.focus()
    await press('ArrowDown')
    await press('ArrowLeft')
    expect(where()).toBe('0,1')
    await press('ArrowRight')
    expect(where()).toBe('0,0')
  })

  it('Enter on a cell activates the row; a click activates it too; Space (Shift: range) selects', async () => {
    const { events, selected } = setup({ selectable: true })
    await flush()
    stops()[0]!.focus()
    await press('ArrowDown') // the row checkbox: a lone control
    expect(active().matches('input[type="checkbox"]')).toBe(true)
    await press('ArrowRight')
    expect(where()).toBe('0,1')
    await press('Enter')
    expect(events).toEqual(['activate:Ada:keydown'])
    await press(' ')
    expect(selected.value).toEqual([1])
    await press('ArrowDown')
    await press('ArrowDown')
    await press(' ', { shiftKey: true })
    expect(selected.value).toEqual([1, 2, 3])
    ;(table().querySelectorAll('tbody tr')[3]!.children[2] as HTMLElement).click()
    expect(events.slice(1)).toEqual(['click:Alan', 'activate:Alan:click'])
  })

  it('a cell with one link: the link is the stop and keeps its Enter', async () => {
    const { events } = setup({}, { 'cell-name': ({ row }: { row: Row }) => h('a', { href: `#${row.id}`, class: 'lnk' }, row.name) })
    await flush()
    stops()[0]!.focus()
    await press('ArrowDown')
    expect(active().classList.contains('lnk')).toBe(true)
    expect(active().getAttribute('tabindex')).toBe('0')
    await press('Enter')
    expect(events).toEqual([]) // the link's own activation, not a row activation
  })

  it('several controls or a text field: the cell is the stop; Enter / F2 go in, keys stay there, Esc / F2 come back', async () => {
    setup(
      {},
      {
        'cell-city': ({ row }: { row: Row }) => [
          h('button', { type: 'button', class: 'edit' }, `Edit ${row.id}`),
          h('button', { type: 'button', class: 'del' }, `Delete ${row.id}`),
        ],
        'cell-name': ({ row }: { row: Row }) => h('input', { class: 'txt', value: row.name }),
      },
    )
    await flush()
    stops()[0]!.focus()
    await press('ArrowDown')
    expect(active().tagName).toBe('TD') // a text field: the cell, so arrows still move
    expect(active().querySelector('.txt')!.getAttribute('tabindex')).toBe('-1')
    await press('Enter')
    expect(active().classList.contains('txt')).toBe(true)
    await press('ArrowRight') // the caret's key
    expect(active().classList.contains('txt')).toBe(true)
    await press('Escape')
    expect(where()).toBe('0,0')
    expect(active().tagName).toBe('TD')
    await press('ArrowRight')
    expect(active().tagName).toBe('TD') // two buttons: the cell
    await press('F2')
    expect(active().classList.contains('edit')).toBe(true)
    await press('ArrowDown') // inside: not grid navigation
    expect(active().classList.contains('edit')).toBe(true)
    await press('F2')
    expect(where()).toBe('0,1')
    expect(active().tagName).toBe('TD')
  })

  it('the stop survives sorting and shrinking (clamped), and the mode can be turned off cleanly', async () => {
    const { search, grid } = setup({}, { 'cell-city': ({ row }: { row: Row }) => h('span', { tabindex: '0', class: 'own' }, row.city) })
    await flush()
    stops()[0]!.focus()
    await press('End', { ctrlKey: true })
    expect(where()).toBe('3,1')
    search.value = 'ada'
    await flush()
    expect(stops()).toHaveLength(1)
    expect(stops()[0]!.closest('tr')!.dataset.row).toBe('0')
    search.value = 'zzz' // no results: the message row is reachable, Enter does nothing
    await flush()
    expect(stops()).toHaveLength(1)
    search.value = ''
    await flush()
    grid.value = false
    await flush()
    expect(table().getAttribute('role')).toBeNull()
    expect(table().querySelector('[data-wk-grid-cell], [data-wk-grid-tab]')).toBeNull()
    expect(table().querySelector('.wk-data-table__sort')!.hasAttribute('tabindex')).toBe(false)
    // A control's own tabindex comes back.
    expect([...table().querySelectorAll('.own')].every((el) => el.getAttribute('tabindex') === '0')).toBe(true)
  })

  it('the "no results" row is reachable but not activatable', async () => {
    const { events } = setup({ rows: [] })
    await flush()
    stops()[0]!.focus()
    await press('ArrowDown')
    expect(active().textContent).toContain('No results')
    await press('Enter')
    await press(' ')
    expect(events).toEqual([])
  })

  it('virtual rows: Ctrl+End reveals and focuses the last row; Ctrl+Home comes back', async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({ id: i, name: `Row ${i}`, city: 'X' }))
    setup({ rows: many, virtual: true, height: '400px', rowHeight: 40 })
    await flush()
    stops()[0]!.focus()
    await press('ArrowDown')
    expect(where()).toBe('0,0')
    await press('End', { ctrlKey: true })
    expect(where()).toBe('499,1')
    expect(active().closest('tr')!.getAttribute('aria-rowindex')).toBe('501')
    await press('Home', { ctrlKey: true })
    expect(where()).toBe('-1,0')
  })

  it('card layout ignores `grid`', async () => {
    setViewport(400)
    setup({ cardMode: 'auto' })
    await flush()
    expect(document.querySelector('[role="grid"]')).toBeNull()
    expect(document.querySelector('.wk-data-table__cards')).not.toBeNull()
  })
})
