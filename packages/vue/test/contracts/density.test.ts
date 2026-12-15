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
