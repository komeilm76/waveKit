/**
 * v-model hygiene: a component must never *echo* a programmatic model change back to the parent
 * (`update:*` / `change` emitted although the user did nothing). Echoes cause feedback loops, dirty
 * form state and "user changed it" analytics events. Every v-model in the kit is checked here.
 */
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick, type Component } from 'vue'
import * as W from '../../src/index.ts'

const nav = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
]
const opts = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' },
]
const file = (n: string) => new File(['x'], n, { type: 'text/plain' })

// [component, base props, model prop, first value, second value]
const cases: Array<[string, Component, Record<string, unknown>, string, unknown, unknown]> = [
  ['WButtonGroup', W.WButtonGroup, { items: nav, select: 'single' }, 'modelValue', 'a', 'b'],
  ['WCalendar', W.WCalendar, {}, 'modelValue', '2026-03-10', '2026-04-12'],
  ['WCheckbox', W.WCheckbox, { label: 'X' }, 'modelValue', false, true],
  ['WChip', W.WChip, { label: 'X', variant: 'filter' }, 'selected', false, true],
  ['WChipGroup', W.WChipGroup, { label: 'G' }, 'modelValue', 'a', 'b'],
  ['WCombobox', W.WCombobox, { label: 'C', options: opts }, 'modelValue', 'a', 'b'],
  ['WDataTable (page)', W.WDataTable as unknown as Component, { rows: Array.from({ length: 30 }, (_, i) => ({ id: i, n: `r${i}` })), columns: [{ key: 'n', label: 'N' }], rowKey: 'id', pageSize: 10, caption: 'T' }, 'page', 1, 2],
  ['WDataTable (sort)', W.WDataTable as unknown as Component, { rows: [{ id: 1, n: 'a' }], columns: [{ key: 'n', label: 'N', sortable: true }], rowKey: 'id', caption: 'T' }, 'sort', [], [{ key: 'n', dir: 'asc' }]],
  ['WDatePicker', W.WDatePicker, { label: 'D' }, 'modelValue', '2026-03-10', '2026-04-12'],
  ['WFileUpload', W.WFileUpload, {}, 'modelValue', [file('a.txt')], [file('b.txt')]],
  ['WExpansionPanels', W.WExpansionPanels, {}, 'modelValue', 'a', 'b'],
  ['WExpansionPanels (multiple)', W.WExpansionPanels, { multiple: true }, 'modelValue', ['a'], ['a', 'b']],
  ['WExpansionPanel', W.WExpansionPanel, { title: 'T' }, 'open', false, true],
  ['WGlassMagnifier', W.WGlassMagnifier, {}, 'position', { x: 10, y: 10 }, { x: 40, y: 20 }],
  ['WGlassSlider', W.WGlassSlider, { label: 'S' }, 'modelValue', 10, 40],
  ['WGlassSwitch', W.WGlassSwitch, { label: 'S' }, 'modelValue', false, true],
  ['WNavigationBar', W.WNavigationBar, { items: nav }, 'modelValue', 'a', 'b'],
  ['WNavigationRail', W.WNavigationRail, { items: nav }, 'modelValue', 'a', 'b'],
  ['WNavigationDrawer', W.WNavigationDrawer, { items: nav }, 'modelValue', 'a', 'b'],
  ['WNavigationScaffold', W.WNavigationScaffold, { items: nav }, 'modelValue', 'a', 'b'],
  ['WPagination', W.WPagination, { total: 100, pageSize: 10 }, 'page', 1, 3],
  ['WRadioGroup', W.WRadioGroup, { label: 'R' }, 'modelValue', 'a', 'b'],
  ['WSearch', W.WSearch, { suggestions: ['a', 'b'] }, 'modelValue', 'a', 'b'],
  ['WSearch (open)', W.WSearch, { suggestions: ['a', 'b'], view: 'docked' }, 'open', false, true],
  ['WSelect', W.WSelect, { label: 'S', options: opts }, 'modelValue', 'a', 'b'],
  ['WSelect (multiple)', W.WSelect, { label: 'S', options: opts, multiple: true }, 'modelValue', ['a'], ['a', 'b']],
  ['WSlider', W.WSlider, { label: 'S' }, 'modelValue', 10, 40],
  ['WRangeSlider', W.WRangeSlider, { label: 'R' }, 'modelValue', [10, 40], [20, 60]],
  ['WSlider (stepped)', W.WSlider, { label: 'S', step: 10 }, 'modelValue', 10, 40],
  ['WStepper', W.WStepper, { steps: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] }, 'modelValue', 0, 2],
  ['WSwitch', W.WSwitch, { label: 'S' }, 'modelValue', false, true],
  ['WTabs', W.WTabs, { items: nav }, 'modelValue', 'a', 'b'],
  ['WTextField', W.WTextField, { label: 'T' }, 'modelValue', 'one', 'two'],
  ['WTimePicker', W.WTimePicker, { label: 'T' }, 'modelValue', '09:30', '17:45'],
  ['WDialog', W.WDialog, { title: 'T' }, 'open', false, true],
  ['WPopover', W.WPopover, { label: 'P' }, 'open', false, true],
  ['WNavigationDrawer (open)', W.WNavigationDrawer, { items: nav, modal: true }, 'open', false, true],
  ['WFabMenu', W.WFabMenu, { items: nav }, 'open', false, true],
  ['WButton (toggle)', W.WButton, { icon: true, 'aria-label': 'Fav' }, 'selected', false, true],
  ['WSideSheet', W.WSideSheet, { title: 'S' }, 'open', false, true],
  ['WSideSheet (standard)', W.WSideSheet, { title: 'S', modal: false }, 'open', false, true],
  ['WScrollField', W.WScrollField, { label: 'S' }, 'modelValue', 3, 8],
  ['WScrollField (loop)', W.WScrollField, { label: 'S', loop: true, max: 59 }, 'modelValue', 58, 2],
  ['WAlert', W.WAlert, { text: 'A', closable: true }, 'open', true, false],
  ['WRating', W.WRating, {}, 'modelValue', 2, 4],
  ['WRating (half)', W.WRating, { half: true }, 'modelValue', 1.5, 3],
  ['WOtpInput', W.WOtpInput, {}, 'modelValue', '12', '123456'],
  ['WNumberInput', W.WNumberInput, { label: 'N', min: 0, max: 10 }, 'modelValue', 3, 7],
  ['WNumberInput (decimal)', W.WNumberInput, { label: 'N', step: 0.5 }, 'modelValue', 1.5, null],
  ['WTreeView (opened)', W.WTreeView as unknown as Component, { items: [{ id: 'a', title: 'A', children: [{ id: 'b', title: 'B', children: [] }] }] }, 'opened', [], ['a']],
  ['WTreeView (selected)', W.WTreeView as unknown as Component, { items: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], selectable: 'multiple' }, 'selected', ['a'], ['a', 'b']],
  ['WDateRangePicker', W.WDateRangePicker, { label: 'R' }, 'modelValue', ['2026-03-10', '2026-03-12'], ['2026-04-01', '2026-04-05']],
]

/**
 * Justified exceptions. WCombobox: `query` *is* the input text, which mirrors the selected option's
 * label, so a parent using `v-model:query` sees it update with the value. User-initiated searching
 * is the separate, debounced `search` event, which never fires programmatically (asserted below).
 */
const allowed: Record<string, string[]> = { WCombobox: ['update:query'] }

afterEach(() => (document.body.innerHTML = ''))

describe.each(cases)('%s', (name, comp, base, model, first, second) => {
  const relevant = (e: string) => (e.startsWith('update:') || e === 'change' || e === 'search') && !(allowed[name] ?? []).includes(e)
  it(`does not echo programmatic "${model}" changes`, async () => {
    const w = mount(comp, { attachTo: document.body, props: { ...base, [model]: first } as never })
    await nextTick()
    await new Promise((r) => setTimeout(r, 0))
    const initial = Object.keys(w.emitted()).filter(relevant)
    expect(initial, 'emitted on mount').toEqual([])
    await w.setProps({ [model]: second } as never)
    await nextTick()
    await new Promise((r) => setTimeout(r, 20))
    const echoed = Object.entries(w.emitted())
      .filter(([e]) => relevant(e))
      .map(([e, calls]) => `${e} ${JSON.stringify(calls)}`)
    expect(echoed, 'emitted after a programmatic change').toEqual([])
    w.unmount()
  })
})
