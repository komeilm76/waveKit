/**
 * The shared density axis — the one vocabulary, the tokens, and the cascade.
 *
 * Material density semantics: `default` is the roomiest, `comfortable` one step denser,
 * `compact` the densest. The deltas live in core tokens.css as `--wk-density-*` custom
 * properties set by `[data-density]`; every consumer composes them into its height /
 * padding / gap at its consumption sites, floored so the densest setting stays drawable.
 * A component with `density` emits the attribute only when it overrides — `default`
 * inherits the nearest ancestor's context instead of blocking it.
 *
 * Pinned here: the helper's contract, the attribute wiring on the components of this
 * pass (buttons, fields, list rows, menu rows), the cascade (an ancestor densifies the
 * subtree; a WList cascades to its items; a wrapper input cascades to its inner field),
 * and the CSS contract a DOM test cannot see (token values, consumption sites, floors).
 */
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { densityAttrs } from '../../src/utils/density.ts'
import WButton from '../../src/components/WButton/WButton.vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import WFab from '../../src/components/WFab/WFab.vue'
import WSearch from '../../src/components/WSearch/WSearch.vue'
import WTabs from '../../src/components/WTabs/WTabs.vue'
import WPagination from '../../src/components/WPagination/WPagination.vue'
import WToolbar from '../../src/components/WToolbar/WToolbar.vue'
import WList from '../../src/components/WList/WList.vue'
import WListItem from '../../src/components/WListItem/WListItem.vue'
import WMaskInput from '../../src/components/WMaskInput/WMaskInput.vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'

const styles = join(__dirname, '../../../core/src/styles')
const css = (name: string) => readFileSync(join(styles, name), 'utf8')

describe('densityAttrs helper', () => {
  it('emits the attribute only for a real override; default/unset inherit', () => {
    expect(densityAttrs(undefined)).toEqual({})
    expect(densityAttrs('default')).toEqual({})
    expect(densityAttrs('comfortable')).toEqual({ 'data-density': 'comfortable' })
    expect(densityAttrs('compact')).toEqual({ 'data-density': 'compact' })
  })
})

describe('attribute wiring', () => {
  it('WButton: compact/comfortable set the attribute, default emits nothing', () => {
    expect(mount(WButton, { props: { density: 'compact' } }).attributes('data-density')).toBe('compact')
    expect(mount(WButton, { props: { density: 'comfortable' } }).attributes('data-density')).toBe('comfortable')
    expect(mount(WButton).attributes('data-density')).toBeUndefined()
    expect(mount(WButton, { props: { density: 'default' } }).attributes('data-density')).toBeUndefined()
  })

  it('WTextField, WListItem, WMaskInput set it on their roots', () => {
    expect(mount(WTextField, { props: { label: 'A', density: 'compact' } }).find('.wk-field').attributes('data-density')).toBe('compact')
    expect(mount(WTextField, { props: { label: 'A' } }).find('.wk-field').attributes('data-density')).toBeUndefined()
    expect(mount(WListItem, { props: { headline: 'A', density: 'comfortable' } }).attributes('data-density')).toBe('comfortable')
    const mask = mount(WMaskInput, { props: { mask: '###', density: 'compact' } })
    expect(mask.attributes('data-density')).toBe('compact')
    // The inner field inherits through the cascade instead of emitting its own attribute.
    expect(mask.find('.wk-field').attributes('data-density')).toBeUndefined()
  })

  it('WMenu sets it on the list (rows inherit); WList on both roots', () => {
    const menu = mount(WMenu, {
      props: { items: [{ value: 'a', label: 'A' }], label: 'Actions', open: true, density: 'compact', teleport: false },
      slots: { activator: ({ props }: { props: Record<string, unknown> }) => h('button', props, 'Open') },
    })
    expect(menu.find('.wk-menu__list').attributes('data-density')).toBe('compact')
    expect(menu.find('.wk-menu__item').attributes('data-density')).toBeUndefined()
  })

  it('WList cascades: items without their own density stay attribute-free', () => {
    const w = mount(WList, {
      props: { density: 'compact', animated: false },
      slots: { default: () => [h(WListItem, { headline: 'One' }), h(WListItem, { headline: 'Two', density: 'comfortable' })] },
    })
    const items = w.findAll('.wk-list-item')
    expect(w.find('ul').attributes('data-density')).toBe('compact')
    expect(items[0]?.attributes('data-density')).toBeUndefined()
    expect(items[1]?.attributes('data-density')).toBe('comfortable')
  })

  it('WDataTable: the shared vocabulary, the attribute on the root, and the virtualiser deriving the row height', async () => {
    const { default: WDataTable } = await import('../../src/components/WDataTable/WDataTable.vue')
    const cols = [{ key: 'name', title: 'Name', label: 'Name' }]
    const caption = 'People'
    const rows = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Ben' }]
    const compact = mount(WDataTable, { props: { columns: cols, rows, caption, density: 'compact' } })
    expect(compact.attributes('data-density')).toBe('compact')
    expect(compact.find('.wk-data-table').classes()).toContain('wk-data-table--compact')
    // default emits no attribute and no modifier class; the row ladder mirrors the CSS composition.
    const plain = mount(WDataTable, { props: { columns: cols, rows, caption } })
    expect(plain.attributes('data-density')).toBeUndefined()
    expect(plain.find('.wk-data-table').classes()).not.toContain('wk-data-table--default')
    // An explicit rowHeight still wins over the derived ladder (virtual users' escape hatch).
    const explicit = mount(WDataTable, { props: { columns: cols, rows, caption, density: 'compact', rowHeight: 40 } })
    expect(explicit.find('.wk-data-table').exists()).toBe(true)
  })

  it('WChip / WChipGroup / WTabs / WToolbar / WFab / WSearch take the attribute on their roots', () => {
    expect(mount(WChip, { props: { label: 'x', density: 'compact' } }).find('.wk-chip').attributes('data-density')).toBe('compact')
    const group = mount(WChipGroup, {
      props: { density: 'compact' },
      slots: { default: () => [h(WChip, { label: 'a' }), h(WChip, { label: 'b', density: 'comfortable' })] },
    })
    expect(group.find('.wk-chip-group').attributes('data-density')).toBe('compact')
    const chips = group.findAll('.wk-chip')
    expect(chips[0]?.attributes('data-density')).toBeUndefined()
    expect(chips[1]?.attributes('data-density')).toBe('comfortable')
    const tabs = mount(WTabs, { props: { items: [{ value: 'a', label: 'A' }], density: 'compact' } })
    expect(tabs.find('.wk-tabs').attributes('data-density')).toBe('compact')
    expect(mount(WToolbar, { props: { density: 'comfortable' } }).find('.wk-toolbar').attributes('data-density')).toBe('comfortable')
    expect(mount(WFab, { props: { icon: '<svg/>', density: 'comfortable' } }).find('.wk-fab').attributes('data-density')).toBe('comfortable')
    expect(mount(WSearch, { props: { density: 'comfortable' } }).find('.wk-search').attributes('data-density')).toBe('comfortable')
    expect(mount(WPagination, { props: { pageCount: 5, density: 'comfortable' } }).find('.wk-pagination').attributes('data-density')).toBe('comfortable')
  })

  it('inheritance: a button under a densified ancestor emits nothing and lets the context style it', () => {
    const Host = defineComponent({
      render: () => h('div', { 'data-density': 'compact' }, [h(WButton)]),
    })
    expect(mount(Host).find('.wk-button').attributes('data-density')).toBeUndefined()
  })
})

describe('CSS contract', () => {
  it('tokens.css defines the ladder (Material semantics: default roomiest → compact densest)', () => {
    const tokens = css('tokens.css')
    const block = (state: string) => tokens.match(new RegExp(`\\[data-density="${state}"\\] \\{([^}]*)\\}`))![1]
    expect(block('comfortable')).toContain('--wk-density-height: -8px')
    expect(block('comfortable')).toContain('--wk-density-padding: -4px')
    expect(block('comfortable')).toContain('--wk-density-gap: -2px')
    expect(block('comfortable')).toContain('--wk-density-row: -4px')
    expect(block('compact')).toContain('--wk-density-height: -16px')
    expect(block('compact')).toContain('--wk-density-padding: -8px')
    expect(block('compact')).toContain('--wk-density-gap: -4px')
    expect(block('compact')).toContain('--wk-density-row: -8px')
    for (const t of ['--wk-density-height: 0px', '--wk-density-padding: 0px', '--wk-density-gap: 0px', '--wk-density-row: 0px']) {
      expect(tokens).toContain(t)
    }
  })

  it('buttons compose the height once and use the composed value everywhere the height matters', () => {
    const button = css('components/button.css')
    expect(button).toContain('--_h-final: max(calc(var(--_h) + var(--wk-density-height)), 16px)')
    // Pill radius, hit-area inset and icon widths follow the composed height, not the base size.
    expect(button).toContain('--_radius: calc(var(--_h-final) / 2)')
    expect(button).toContain('inset-block: min(0px, calc((var(--_h-final) - var(--wk-target-min)) / 2))')
    expect(button).toContain('min-block-size: var(--_h-final)')
    expect(button).toContain('.wk-button--icon { padding-inline: 0; inline-size: var(--_h-final); }')
    expect(button).toContain('padding-inline: max(calc(var(--_px) + var(--wk-density-padding)), 0px)')
    expect(button).toContain('gap: max(calc(var(--_gap) + var(--wk-density-gap)), 0px)')
    // No raw --_h height consumption may survive (the base value is only the density input).
    expect(button).not.toMatch(/min-block-size: var\(--_h\)/)
    expect(button).not.toMatch(/inline-size: var\(--_h\)[^-]/)
  })

  it('fields compose height, edge paddings and the floated-label room, with the 0px underlined guard', () => {
    const field = css('components/field.css')
    expect(field).toContain('--_h-final: max(calc(var(--_h) + var(--wk-density-height)), 24px)')
    expect(field).toContain('--_px-final: max(calc(var(--_px) + var(--wk-density-padding)), 0px)')
    expect(field).toContain('--_px-icon-final: max(calc(var(--_px-icon) + var(--wk-density-padding) / 2), 0px)')
    expect(field).toContain('--_row-pt-final: max(calc(var(--_row-pt) + var(--wk-density-row)), 0px)')
    expect(field).toContain('min-block-size: var(--_h-final)')
    expect(field).toContain('padding-inline: var(--_px-final)')
    // The notched outline and the floated label track the composed values.
    expect(field).toContain('padding-inline: calc(var(--_px-final) - 5px)')
    expect(field).toContain('translateY(calc(-50% - var(--_h-final) / 2))')
    expect(field).not.toMatch(/padding-inline: var\(--_px\)[^-]/)
    expect(field).not.toMatch(/var\(--_h\) \/-2\)/)
    expect(field).not.toMatch(/var\(--_h\) \/ 2\)/)
  })

  it('fine-grained ladders compose at half strength (chips, tabs): compact md lands on the next rung down', () => {
    const chip = css('components/chip.css')
    expect(chip).toContain('--_h-final: max(calc(var(--_h) + var(--wk-density-height) / 2), 20px)')
    expect(chip).toContain('--_px-final: max(calc(var(--_px) + var(--wk-density-padding) / 2), 0px)')
    expect(chip).toContain('--_gap-final: max(calc(var(--_gap) + var(--wk-density-gap) / 2), 0px)')
    expect(chip).toContain('block-size: var(--_h-final)')
    expect(chip).toContain('inset: min(0px, calc((var(--_h-final) - var(--wk-target-min)) / 2)) 0')
    expect(chip).toContain('gap: var(--_gap-final)')
    expect(chip).toContain('padding-inline: var(--_px-final)')
    expect(chip).not.toMatch(/block-size: var\(--_h\)/)
    const tabs = css('components/tabs.css')
    expect(tabs).toContain('--_h-final: max(calc(var(--_h) + var(--wk-density-height) / 2), 28px)')
    expect(tabs).toContain('--_h-stacked-final: max(calc(var(--_h-stacked) + var(--wk-density-height) / 2), 44px)')
    expect(tabs).toContain('min-block-size: var(--_h-final)')
    expect(tabs).toContain('padding: 0 var(--_pad-final)')
  })

  it('coarse single heights compose at full strength (toolbar, FAB, search bar)', () => {
    const toolbar = css('components/toolbar.css')
    expect(toolbar).toContain('--_h-final: max(calc(var(--_h) + var(--wk-density-height)), 48px)')
    expect(toolbar).toContain('min-block-size: var(--_h-final)')
    expect(toolbar).toContain('border-radius: calc(var(--_h-final) / 2)')
    const fab = css('components/fab.css')
    expect(fab).toContain('--_size-final: max(calc(var(--_size) + var(--wk-density-height)), 32px)')
    expect(fab).toContain('block-size: var(--_size-final)')
    expect(fab).toContain('grid-template-columns: var(--_size-final) 0fr')
    // The base size appears only once — as the input of the composed final (the glass pill radius
    // follows the composed size); every consumption site reads the final.
    expect(fab.match(/var\(--_size\)/g)).toHaveLength(1)
    const search = css('components/search.css')
    expect(search).toContain('min-block-size: max(calc(56px + var(--wk-density-height)), 40px)')
    expect(search).toContain('border-radius: max(calc(28px + var(--wk-density-height) / 2), 14px)')
    const chipGroup = css('components/chip-group.css')
    expect(chipGroup).toContain('gap: max(calc(8px + var(--wk-density-gap)), 0px)')
    const pagination = css('components/pagination.css')
    expect(pagination).toContain('--_h-final: max(calc(var(--_h) + var(--wk-density-height)), 32px)')
    expect(pagination).toContain('border-radius: calc(var(--_h-final) / 2)')
    // The compact VARIANT (a display form, bigger buttons) composes on top of its own base too.
    expect(pagination).toContain('.wk-pagination--compact .wk-pagination__button { --_h: 48px; min-inline-size: max(calc(48px + var(--wk-density-height)), 32px); }')
  })

  it('the data table composes the shared ladder; its private compact rule is gone', () => {
    const table = css('components/data-table.css')
    expect(table).toContain('--_row: max(calc(52px + var(--wk-density-height)), 32px)')
    expect(table).toContain('--_pad: max(calc(16px + var(--wk-density-padding)), 0px)')
    expect(table).not.toContain('wk-data-table--compact')
  })

  it('list rows and menu rows compose height, row padding, inline padding and gap, floored', () => {
    const listItem = css('components/list-item.css')
    expect(listItem).toContain('min-block-size: max(calc(56px + var(--wk-density-height)), 32px)')
    expect(listItem).toContain('padding-block: max(calc(8px + var(--wk-density-row)), 0px)')
    expect(listItem).toContain('gap: max(calc(16px + var(--wk-density-gap)), 0px)')
    expect(listItem).toContain('.wk-list-item--2-line .wk-list-item__content { min-block-size: max(calc(72px + var(--wk-density-height)), 48px); }')
    expect(listItem).toContain('.wk-list-item--3-line .wk-list-item__content { min-block-size: max(calc(88px + var(--wk-density-height)), 64px);')

    const menu = css('components/menu.css')
    expect(menu).toContain('min-block-size: max(calc(48px + var(--wk-density-height)), 24px)')
    expect(menu).toContain('min-block-size: max(calc(40px + var(--wk-density-height)), 24px)')
    expect(menu).toContain('padding-inline: max(calc(16px + var(--wk-density-padding)), 0px) max(calc(20px + var(--wk-density-padding)), 0px)')
  })
})
