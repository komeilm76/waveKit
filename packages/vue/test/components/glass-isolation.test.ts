/**
 * The MODE-ISOLATION MATRIX — the mechanical guarantee that no glass code leaks into the plain
 * mode of ANY glass-capable component (the user's "the glass code leaks into the default modes"
 * flaw class, made impossible to reintroduce unnoticed): every component with a `glass` prop is
 * mounted twice — bare (the default resolution) and with `glass: false` UNDER a `glass: 'light'`
 * provider (the worst case: the site says glass, the component opts out) — and must render ZERO
 * glass DOM (`.wk-glass`, the root WGlass always mounts with; `.wk-glass-nav`, the nav engine).
 * The glass side of every component is covered by the glass-* suites; this file owns the PLAIN side.
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, type Component } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import * as W from '../../src/index.ts'

const nav = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
]
const opts = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
const activator = (p?: { props: Record<string, unknown> }) => h('button', p?.props ?? {}, 'Open')
const svg = '<svg viewBox="0 0 24 24"><path d="M1"/></svg>'

/** [component, minimal viable props (proven mounts from the model-echo / api-review fixtures)] */
const table: Array<[string, Component, Record<string, unknown>]> = [
  ['WAlert', W.WAlert, { text: 'A' }],
  ['WButton', W.WButton, { ariaLabel: 'B' }],
  ['WButtonGroup', W.WButtonGroup, { items: nav, select: 'single' }],
  ['WCard', W.WCard, { title: 'C' }],
  ['WCheckbox', W.WCheckbox, { label: 'X' }],
  ['WChip', W.WChip, { label: 'X', variant: 'filter' }],
  ['WChipGroup', W.WChipGroup, { label: 'G' }],
  ['WCombobox', W.WCombobox, { label: 'C', options: opts }],
  ['WConfirmEdit', W.WConfirmEdit as unknown as Component, { modelValue: 'a' }],
  ['WDatePicker', W.WDatePicker, { label: 'D' }],
  ['WDateRangePicker', W.WDateRangePicker, { label: 'R' }],
  ['WDialog', W.WDialog, { title: 'T' }],
  ['WFab', W.WFab, { icon: svg, label: 'F' }],
  ['WFabMenu', W.WFabMenu, { items: nav }],
  ['WFileUpload', W.WFileUpload, {}],
  ['WMenu', W.WMenu, { items: nav }],
  ['WNavigationBar', W.WNavigationBar, { items: nav }],
  ['WNavigationDrawer', W.WNavigationDrawer, { items: nav, modal: false }],
  ['WNavigationRail', W.WNavigationRail, { items: nav }],
  ['WOtpInput', W.WOtpInput, {}],
  ['WNumberInput', W.WNumberInput, { label: 'N' }],
  ['WPopover', W.WPopover, { label: 'P' }],
  ['WRadio', W.WRadio, { value: 'a', label: 'A' }],
  ['WRadioGroup', W.WRadioGroup, { label: 'R' }],
  ['WRating', W.WRating, {}],
  ['WRangeSlider', W.WRangeSlider, { label: 'R' }],
  ['WScrollField', W.WScrollField, { label: 'S' }],
  ['WSearch', W.WSearch, { suggestions: ['a', 'b'] }],
  ['WSelect', W.WSelect, { label: 'S', options: opts }],
  ['WSlider', W.WSlider, { label: 'S' }],
  ['WSnackbar', W.WSnackbar, { text: 'saved' }],
  ['WSnackbarHost', W.WSnackbarHost, {}],
  ['WSnackbarQueue', W.WSnackbarQueue, { modelValue: [] }],
  ['WSplitButton', W.WSplitButton, { label: 'Save', items: [{ value: 'a', label: 'Save as' }] }],
  ['WSwitch', W.WSwitch, { label: 'S' }],
  ['WTabs', W.WTabs, { items: nav }],
  ['WTextField', W.WTextField, { label: 'T' }],
  ['WThemeProvider', W.WThemeProvider, {}],
  ['WTimePicker', W.WTimePicker, { label: 'T' }],
  ['WTimeInput', W.WTimeInput, { label: 'T' }],
  ['WMaskInput', W.WMaskInput, { mask: '###' }],
  ['WToolbar', W.WToolbar, { label: 'Edit' }],
]

const slotsFor = (name: string): Record<string, () => unknown> => {
  if (name === 'WButton') return { default: () => 'B' }
  if (name === 'WDialog') return { default: () => 'body' }
  if (name === 'WPopover' || name === 'WMenu') return { activator, default: () => 'x' }
  if (name === 'WConfirmEdit') return { default: () => 'x' }
  if (name === 'WThemeProvider') return { default: () => 'x' }
  if (name === 'WSnackbar') return { default: () => 'saved' }
  return {}
}

afterEach(() => (document.body.innerHTML = ''))

const glassInDom = () => ({
  glass: document.querySelectorAll('.wk-glass').length,
  nav: document.querySelectorAll('.wk-glass-nav').length,
  layer: document.querySelectorAll('.wk-glass-layer').length,
})

describe.each(table)('%s plain mode', (name, comp, props) => {
  it('bare mount: no glass DOM (the default resolution is the Material mode)', async () => {
    const w = mount(comp, { attachTo: document.body, props: props as never, slots: slotsFor(name) as never })
    await new Promise((r) => setTimeout(r, 0))
    expect(glassInDom(), `${name} rendered glass DOM without any glass decision`).toEqual({ glass: 0, nav: 0, layer: 0 })
    w.unmount()
  })

  it('glass:false under a glass provider: the prop wins, no glass DOM', async () => {
    const host = defineComponent({
      setup: () => () => h(WThemeProvider, { glass: 'light' }, () => h(comp as Component, { ...props, glass: false } as never, slotsFor(name))),
    })
    const w = mount(host, { attachTo: document.body })
    await new Promise((r) => setTimeout(r, 0))
    expect(glassInDom(), `${name} rendered glass DOM with glass:false under a glass provider`).toEqual({ glass: 0, nav: 0, layer: 0 })
    w.unmount()
  })
})
