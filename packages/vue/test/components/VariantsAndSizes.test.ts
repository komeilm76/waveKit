/**
 * Variants and sizes added in the December 2026 completeness pass: full-width buttons, router
 * links, chip sizes and colours, field sizes and variants, card structure.
 */
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import WButton from '../../src/components/WButton/WButton.vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import WCard from '../../src/components/WCard/WCard.vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import WDatePicker from '../../src/components/WDatePicker/WDatePicker.vue'
import WDateRangePicker from '../../src/components/WDateRangePicker/WDateRangePicker.vue'
import WNumberInput from '../../src/components/WNumberInput/WNumberInput.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'
import WTimeInput from '../../src/components/WTimeInput/WTimeInput.vue'
import WTimePicker from '../../src/components/WTimePicker/WTimePicker.vue'
import WSplitButton from '../../src/components/WSplitButton/WSplitButton.vue'

const css = (name: string) => readFileSync(join(__dirname, `../../../core/src/styles/components/${name}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** A minimal RouterLink stand-in: renders `<a>` and records the `to` it got. */
const RouterLink = defineComponent({
  name: 'RouterLink',
  props: { to: { type: [String, Object], required: true } },
  setup: (p, { slots, attrs }) => () => h('a', { ...attrs, href: `#router:${JSON.stringify(p.to)}`, 'data-router': '' }, slots.default?.()),
})

describe('full width (block)', () => {
  it('WButton: true fills always, "compact" only below 600 px; the default adds neither class', () => {
    expect(mount(WButton).classes().some((c) => c.startsWith('wk-button--block'))).toBe(false)
    expect(mount(WButton, { props: { block: true } }).classes()).toContain('wk-button--block')
    const compact = mount(WButton, { props: { block: 'compact' } }).classes()
    expect(compact).toContain('wk-button--block-compact')
    expect(compact).not.toContain('wk-button--block')
    // The bare attribute (`<WButton block>`) is boolean true, not the string ''.
    const bare = mount({ components: { WButton }, template: '<WButton block>Go</WButton>' })
    expect(bare.find('.wk-button').classes()).toContain('wk-button--block')
  })

  it('the compact rules live in a compact-window media query', () => {
    for (const [file, cls] of [['button', 'wk-button--block-compact'], ['button-group', 'wk-button-group--block-compact'], ['split-button', 'wk-split-button--block-compact']] as const) {
      const src = css(file)
      const at = src.indexOf('@media (max-width: 599.98px)')
      expect(at, file).toBeGreaterThan(-1)
      expect(src.indexOf(`.${cls}`), file).toBeGreaterThan(at)
      expect(src.slice(0, at).includes(`.${cls}`), file).toBe(false)
    }
  })

  it('WButtonGroup and WSplitButton take the same values', () => {
    const items = [{ value: 'a', label: 'A' }]
    expect(mount(WButtonGroup, { props: { items, block: true } }).classes()).toContain('wk-button-group--block')
    expect(mount(WButtonGroup, { props: { items, block: 'compact' } }).classes()).toContain('wk-button-group--block-compact')
    const split = mount(WSplitButton, { props: { label: 'Save', items: [{ value: 'x', label: 'X' }], block: true } })
    expect(split.classes()).toContain('wk-split-button--block')
    expect(mount(WSplitButton, { props: { label: 'Save', items: [], block: 'compact' } }).classes()).toContain('wk-split-button--block-compact')
    // The main action grows; the menu toggle keeps its size.
    expect(css('split-button')).toMatch(/\.wk-split-button--block > \.wk-split-button__main \{[^}]*flex: 1/)
  })
})

describe('WButton `to`', () => {
  it('without a router a string `to` is a plain link; an object `to` stays a button', () => {
    const w = mount(WButton, { props: { to: '/docs' }, slots: { default: 'Docs' } })
    expect(w.element.tagName).toBe('A')
    expect(w.attributes('href')).toBe('/docs')
    expect(mount(WButton, { props: { to: { name: 'docs' } } }).element.tagName).toBe('BUTTON')
  })

  it('renders the registered RouterLink with the route, and a target-less link while disabled', async () => {
    const w = mount(WButton, { props: { to: { name: 'docs' } }, slots: { default: 'Docs' }, global: { components: { RouterLink } } })
    expect(w.find('a[data-router]').exists()).toBe(true)
    expect(w.attributes('href')).toBe('#router:{"name":"docs"}')
    expect(w.classes()).toContain('wk-button')
    await w.setProps({ disabled: true })
    expect(w.find('[data-router]').exists()).toBe(false)
    expect(w.element.tagName).toBe('BUTTON') // object route, no URL to show
    const str = mount(WButton, { props: { to: '/docs', disabled: true }, global: { components: { RouterLink } } })
    expect(str.element.tagName).toBe('A')
    expect(str.attributes('href')).toBeUndefined()
    expect(str.attributes('role')).toBe('link')
    expect(str.attributes('aria-disabled')).toBe('true')
  })

  it('Space activates a router-link button like a button', async () => {
    let clicks = 0
    const w = mount(WButton, { props: { to: '/x', onClick: () => clicks++ }, global: { components: { RouterLink } }, attachTo: document.body })
    await w.trigger('keydown', { key: ' ' })
    await w.trigger('keyup', { key: ' ' })
    expect(clicks).toBe(1)
    w.unmount()
  })
})

describe('WChip sizes, colours and links', () => {
  it('md adds no class (default markup unchanged); other sizes add theirs; a group sets the size of chips without one', () => {
    expect(mount(WChip, { props: { label: 'A' } }).find('.wk-chip').classes()).toEqual(['wk-chip', 'wk-chip--assist'])
    for (const size of ['xs', 'sm', 'lg', 'xl'] as const) expect(mount(WChip, { props: { label: 'A', size } }).find('.wk-chip').classes()).toContain(`wk-chip--${size}`)
    const g = mount({
      components: { WChip, WChipGroup },
      template: '<WChipGroup size="sm" label="G"><WChip label="a" /><WChip label="b" size="xl" /><WChip label="c" size="md" /></WChipGroup>',
    })
    const chips = g.findAll('.wk-chip')
    expect(chips[0]!.classes()).toContain('wk-chip--sm')
    expect(chips[1]!.classes()).toContain('wk-chip--xl')
    expect(chips[2]!.classes().some((c) => /^wk-chip--(xs|sm|lg|xl)$/.test(c))).toBe(false)
  })

  it('every size defines its height, and the touch target never drops below 48 px', () => {
    const src = css('chip')
    for (const [size, h] of [['xs', 24], ['sm', 28], ['lg', 40], ['xl', 48]] as const) expect(src).toMatch(new RegExp(`\\.wk-chip--${size} \\{[^}]*--_h: ${h}px`))
    expect(src).toMatch(/\.wk-chip::after \{[^}]*inset: min\(0px, calc\(\(var\(--_h-final\) - var\(--wk-target-min\)\) \/ 2\)\) 0/)
    expect(src).not.toMatch(/block-size: 32px/) // the height comes from --_h only
  })

  it('color: the colour class plus the shared tint class; none by default', () => {
    const c = mount(WChip, { props: { label: 'Paid', color: 'success' } }).find('.wk-chip').classes()
    expect(c).toEqual(expect.arrayContaining(['wk-chip--success', 'wk-chip--colored']))
    expect(mount(WChip, { props: { label: 'A' } }).find('.wk-chip--colored').exists()).toBe(false)
    // An unselected coloured filter chip is outlined, so it never looks selected.
    expect(css('chip')).toMatch(/\.wk-chip--colored\.wk-chip--filter:not\(\.wk-chip--selected\) \{[^}]*--_bg: transparent/)
  })

  it('a filter chip with its own icon keeps the leading box open; without one it collapses until selected', async () => {
    const src = css('chip')
    expect(src).toMatch(/\.wk-chip--filter:not\(\.wk-chip--has-leading\) \.wk-chip__leading \{[^}]*inline-size: 0/)
    const withIcon = mount(WChip, { props: { variant: 'filter', label: 'Mail' }, slots: { leading: '<svg class="mine"></svg>' } })
    expect(withIcon.find('.wk-chip').classes()).toContain('wk-chip--has-leading')
    expect(withIcon.find('svg.mine').exists()).toBe(true)
    await withIcon.find('.wk-chip__action').trigger('click')
    expect(withIcon.find('.wk-chip__check').exists()).toBe(true)
    expect(withIcon.find('svg.mine').exists()).toBe(false)
    const plain = mount(WChip, { props: { variant: 'filter', label: 'A' } })
    expect(plain.find('.wk-chip').classes()).not.toContain('wk-chip--has-leading')
  })

  it('to: a plain link without a router, the RouterLink with one, and no target while disabled', async () => {
    const plain = mount(WChip, { props: { label: 'Docs', to: '/docs' } })
    expect(plain.find('a.wk-chip__action').attributes('href')).toBe('/docs')
    const routed = mount(WChip, { props: { label: 'Docs', to: { name: 'docs' } }, global: { components: { RouterLink } } })
    expect(routed.find('a.wk-chip__action[data-router]').exists()).toBe(true)
    await routed.find('.wk-chip__action').trigger('click')
    expect(routed.emitted('click')).toHaveLength(1)
    await routed.setProps({ disabled: true })
    expect(routed.find('[data-router]').exists()).toBe(false)
    expect(routed.find('button.wk-chip__action').attributes('disabled')).toBeDefined()
    const off = mount(WChip, { props: { label: 'Docs', to: '/docs', disabled: true } })
    expect(off.find('a.wk-chip__action').attributes('href')).toBeUndefined()
    expect(off.find('a.wk-chip__action').attributes('aria-disabled')).toBe('true')
  })
})

describe('field sizes and variants', () => {
  const fields = [
    ['WTextField', WTextField, { label: 'Name' }],
    ['WSelect', WSelect, { label: 'Fruit', options: [{ value: 'a', label: 'Apple' }] }],
    ['WCombobox', WCombobox, { label: 'Fruit', options: [{ value: 'a', label: 'Apple' }] }],
    ['WNumberInput', WNumberInput, { label: 'Qty' }],
    ['WDatePicker', WDatePicker, { label: 'Date' }],
    ['WTimeInput', WTimeInput, { label: 'Time' }],
    ['WTimePicker', WTimePicker, { label: 'Time' }],
  ] as const

  it.each(fields)('%s: md adds no size class; xs–xl and the underlined variant reach the .wk-field', (_n, C, props) => {
    const field = (extra: object) => mount(C as never, { props: { ...props, ...extra } as never }).find('.wk-field')
    expect(field({}).classes().some((c) => /^wk-field--(xs|sm|md|lg|xl)$/.test(c))).toBe(false)
    for (const size of ['xs', 'sm', 'lg', 'xl']) expect(field({ size }).classes(), size).toContain(`wk-field--${size}`)
    const u = field({ variant: 'underlined', size: 'lg' })
    expect(u.classes()).toEqual(expect.arrayContaining(['wk-field--underlined', 'wk-field--lg']))
    expect(u.find('.wk-field__outline').exists()).toBe(false) // the notched outline is outlined-only
  })

  it('WDateRangePicker sizes both of its fields', () => {
    const w = mount(WDateRangePicker, { props: { label: 'Stay', size: 'sm', variant: 'underlined' } })
    const both = w.findAll('.wk-field')
    expect(both).toHaveLength(2)
    for (const f of both) expect(f.classes()).toEqual(expect.arrayContaining(['wk-field--sm', 'wk-field--underlined']))
  })

  it('WCombobox chips follow the field size', () => {
    const w = mount(WCombobox, { props: { label: 'Tags', multiple: true, size: 'xs', options: [{ value: 'a', label: 'Apple' }], modelValue: ['a'] } as never })
    expect(w.find('.wk-chip').classes()).toContain('wk-chip--xs')
  })

  it('WTextField loading: spinner at the end and aria-busy on the input, off by default', async () => {
    const w = mount(WTextField, { props: { label: 'User', loading: true } })
    expect(w.find('.wk-field__spinner').exists()).toBe(true)
    expect(w.find('input').attributes('aria-busy')).toBe('true')
    await w.setProps({ loading: false })
    expect(w.find('.wk-field__spinner').exists()).toBe(false)
    expect(w.find('input').attributes('aria-busy')).toBeUndefined()
    const area = mount(WTextField, { props: { label: 'Bio', multiline: true, loading: true } })
    expect(area.find('textarea').attributes('aria-busy')).toBe('true')
  })

  it('CSS: every size sets its height; geometry reads the size variables, not 56 px constants', () => {
    const src = css('field')
    for (const [size, h] of [['xs', 40], ['sm', 48], ['lg', 64], ['xl', 72]] as const) expect(src).toMatch(new RegExp(`\\.wk-field--${size} \\{[^}]*--_h: ${h}px`))
    expect(src).toMatch(/\.wk-field__container \{[^}]*padding-inline: var\(--_px-final\)/)
    expect(src).toMatch(/--_label-x: calc\(var\(--_px-final\) - var\(--_px-icon-final\) - var\(--_icon\) - 16px\)/)
    // The value never drops below 16 px (iOS zooms into smaller inputs on focus).
    expect(src).not.toMatch(/\.wk-field--(xs|sm)[^{]*\{[^}]*font-size/)
    // Underlined shares the filled line and label float, and keeps its text at the edge in every size.
    expect(src).toMatch(/:is\(\.wk-field--filled, \.wk-field--underlined\) \.wk-field__container::after/)
    expect(src).toMatch(/\.wk-field--underlined:is\(\.wk-field--xs, \.wk-field--sm, \.wk-field--xl\) \{ --_px: 0px/)
    expect(css('combobox')).toMatch(/inset-block-start: calc\(var\(--_h-final\) \/ 2\)/)
    expect(css('number-input')).toMatch(/min\(var\(--wk-target-min\), var\(--_h-final\)\)/)
  })
})

describe('WCard header, orientation, loading and links', () => {
  it('title / subtitle render the M3 header: a real heading (level configurable) and a supporting line', () => {
    const w = mount(WCard, { props: { title: 'Trail', subtitle: '12 km', headingLevel: 2 }, slots: { leading: '<img alt="" src="a.png">', default: 'Body' } })
    const header = w.find('.wk-card__header')
    expect(header.classes()).toContain('wk-card__header--row')
    expect(header.find('h2.wk-card__title').text()).toBe('Trail')
    expect(header.find('.wk-card__subtitle').text()).toBe('12 km')
    expect(header.find('.wk-card__leading img').exists()).toBe(true)
    expect(mount(WCard, { props: { title: 'T' } }).find('h3.wk-card__title').exists()).toBe(true)
  })

  it('the header slot replaces the built-in header; with neither, there is no header', () => {
    const w = mount(WCard, { props: { title: 'Ignored' }, slots: { header: '<b>Custom</b>' } })
    expect(w.findAll('.wk-card__header')).toHaveLength(1)
    expect(w.find('.wk-card__header').classes()).not.toContain('wk-card__header--row')
    expect(w.find('.wk-card__title').exists()).toBe(false)
    expect(mount(WCard, { slots: { default: 'x' } }).find('.wk-card__header').exists()).toBe(false)
  })

  it('a trailing control on a clickable card makes the primary action an overlay named by the title', async () => {
    const w = mount(WCard, {
      props: { interactive: true, title: 'Trail', subtitle: 'Sub' },
      slots: { trailing: '<button type="button" class="more" aria-label="More">⋮</button>', default: 'Body' },
    })
    expect(w.attributes('role')).toBeUndefined() // the root is no longer the button
    const overlay = w.find('button.wk-card__overlay')
    expect(overlay.exists()).toBe(true)
    const title = w.find('.wk-card__title')
    expect(overlay.attributes('aria-labelledby')).toBe(title.attributes('id'))
    await w.find('.more').trigger('click')
    expect(w.emitted('click')).toBeUndefined() // the menu button is not the card
    await overlay.trigger('click')
    expect(w.emitted('click')).toHaveLength(1)
  })

  it('orientation="horizontal" adds its class only when used', () => {
    expect(mount(WCard).classes()).not.toContain('wk-card--horizontal')
    expect(mount(WCard, { props: { orientation: 'horizontal' } }).classes()).toContain('wk-card--horizontal')
    expect(css('card')).toMatch(/\.wk-card--horizontal \{[^}]*grid-template-columns: var\(--wk-card-media-size, 40%\) minmax\(0, 1fr\)/)
  })

  it('loading: a labelled indeterminate bar and aria-busy; nothing when idle', async () => {
    const w = mount(WCard, { props: { loading: true, loadingLabel: 'Refreshing' }, slots: { default: 'x' } })
    expect(w.attributes('aria-busy')).toBe('true')
    const bar = w.find('.wk-card__loader [role="progressbar"]')
    expect(bar.exists()).toBe(true)
    expect(bar.attributes('aria-label')).toBe('Refreshing')
    await w.setProps({ loading: false })
    expect(w.find('.wk-card__loader').exists()).toBe(false)
    expect(w.attributes('aria-busy')).toBeUndefined()
  })

  it('to: a plain link without a router, the RouterLink (root or overlay) with one', () => {
    const plain = mount(WCard, { props: { to: '/trail' }, slots: { default: 'x' } })
    expect(plain.element.tagName).toBe('A')
    expect(plain.attributes('href')).toBe('/trail')
    const routed = mount(WCard, { props: { to: { name: 'trail' } }, slots: { default: 'x' }, global: { components: { RouterLink } } })
    expect(routed.element.tagName).toBe('A')
    expect(routed.attributes('data-router')).toBeDefined()
    expect(routed.classes()).toContain('wk-card--interactive')
    const withActions = mount(WCard, { props: { to: { name: 'trail' }, title: 'Trail' }, slots: { actions: '<button>Act</button>' }, global: { components: { RouterLink } } })
    expect(withActions.element.tagName).toBe('DIV')
    expect(withActions.find('a.wk-card__overlay[data-router]').exists()).toBe(true)
    // Disabled: no router link and no target.
    const off = mount(WCard, { props: { to: '/trail', disabled: true }, global: { components: { RouterLink } } })
    expect(off.find('[data-router]').exists()).toBe(false)
    expect(off.attributes('href')).toBeUndefined()
    expect(off.attributes('aria-disabled')).toBe('true')
  })

  it('CSS: actions under media or a header get room; a header alone keeps its bottom padding', () => {
    const src = css('card')
    expect(src).toMatch(/\.wk-card__media \+ \.wk-card__actions \{ padding-block-start: var\(--_pad\)/)
    expect(src).toMatch(/\.wk-card__header:not\(:has\(~ :is\(\.wk-card__body, \.wk-card__actions\)\)\) \{ padding-block-end: var\(--_pad\)/)
  })
})
