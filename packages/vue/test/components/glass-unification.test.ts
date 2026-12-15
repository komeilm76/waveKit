/**
 * Liquid Glass as a material of the standard components (docs/Knowledge/liquid-glass-unification.md):
 * the `glass` prop, the site-wide setting (`createWaveKit({ glass })`, `<WThemeProvider glass>`), the
 * surface rule (content of a glass surface does not follow the site-wide setting; floating layers
 * do), the glass layer of every glass-capable component, and the deprecated twins.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, type Component } from 'vue'
import WButton from '../../src/components/WButton/WButton.vue'
import WCard from '../../src/components/WCard/WCard.vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import { clearGlassMapCache } from '../../src/components/WGlass/cache.ts'
import WGlassAlert from '../../src/components/WGlassAlert/WGlassAlert.vue'
import WGlassField from '../../src/components/WGlassField/WGlassField.vue'
import WGlassSlider from '../../src/components/WGlassSlider/WGlassSlider.vue'
import WGlassSwitch from '../../src/components/WGlassSwitch/WGlassSwitch.vue'
import WGlassToolbar from '../../src/components/WGlassToolbar/WGlassToolbar.vue'
import WNumberInput from '../../src/components/WNumberInput/WNumberInput.vue'
import WSearch from '../../src/components/WSearch/WSearch.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WSlider from '../../src/components/WSlider/WSlider.vue'
import WSwitch from '../../src/components/WSwitch/WSwitch.vue'
import WTabs from '../../src/components/WTabs/WTabs.vue'
import WTextField from '../../src/components/WTextField/WTextField.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WToolbar from '../../src/components/WToolbar/WToolbar.vue'
import WDatePicker from '../../src/components/WDatePicker/WDatePicker.vue'
import WButtonGroup from '../../src/components/WButtonGroup/WButtonGroup.vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import WGlassTabs from '../../src/components/WGlassTabs/WGlassTabs.vue'
import WSplitButton from '../../src/components/WSplitButton/WSplitButton.vue'
import WDateRangePicker from '../../src/components/WDateRangePicker/WDateRangePicker.vue'
import WTimePicker from '../../src/components/WTimePicker/WTimePicker.vue'
import WTimeInput from '../../src/components/WTimeInput/WTimeInput.vue'
import * as lib from '../../src/index.ts'
import { useGlass } from '../../src/composables/useGlass.ts'
import { createWaveKit } from '../../src/plugin.ts'

const styles = join(__dirname, '../../../core/src/styles')
const css = (name: string) => readFileSync(join(styles, name), 'utf8')

const mounted: VueWrapper[] = []
function track<T extends VueWrapper>(w: T): T {
  mounted.push(w)
  return w
}
beforeEach(() => clearGlassMapCache())
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  document.body.innerHTML = ''
})

/** Mounts `render()` inside `<WThemeProvider :glass>`. */
function inProvider(glass: boolean | 'light' | 'dark', render: () => ReturnType<typeof h>) {
  return track(mount(defineComponent({ setup: () => () => h(WThemeProvider, { glass }, () => render()) }), { attachTo: document.body }))
}
const layer = (el: Element | null | undefined) => el?.querySelector(':scope > .wk-glass-layer') ?? null
const tabs = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
]

describe('useGlass — resolution', () => {
  function probe(local: () => boolean | 'light' | 'dark' | undefined, opts = {}) {
    let tint: unknown
    const Probe = defineComponent({
      setup() {
        const t = useGlass(local, opts)
        return () => {
          tint = t.value
          return h('i')
        }
      },
    })
    return { Probe, tint: () => tint }
  }

  it('no provider, no prop: not glass', () => {
    const p = probe(() => undefined)
    track(mount(p.Probe))
    expect(p.tint()).toBeNull()
  })
  it('the provider sets it; `dark` keeps its tint, `true` is the adaptive light', () => {
    const a = probe(() => undefined)
    inProvider(true, () => h(a.Probe))
    expect(a.tint()).toBe('light')
    const b = probe(() => undefined)
    inProvider('dark', () => h(b.Probe))
    expect(b.tint()).toBe('dark')
  })
  it('the prop wins over the provider, both ways', () => {
    const off = probe(() => false)
    inProvider('dark', () => h(off.Probe))
    expect(off.tint()).toBeNull()
    const on = probe(() => 'dark')
    track(mount(on.Probe))
    expect(on.tint()).toBe('dark')
  })
  it('createWaveKit({ glass }) is the app-wide default, and reacts to runtime changes', async () => {
    const plugin = createWaveKit({ glass: true, directives: false })
    const p = probe(() => undefined)
    track(mount(p.Probe, { global: { plugins: [plugin] } }))
    expect(p.tint()).toBe('light')
    plugin.config.glass = false
    await nextTick()
    expect(p.tint()).toBeNull()
  })
  it('a nested provider overrides its parent (a dense region turns glass off)', () => {
    const p = probe(() => undefined)
    inProvider(true, () => h(WThemeProvider, { glass: false }, () => h(p.Probe)))
    expect(p.tint()).toBeNull()
  })
})

describe('the surface rule', () => {
  it('a button inside a glass card does not become glass; with its own prop it does', () => {
    const w = inProvider(true, () =>
      h(WCard, null, () => [h(WButton, { variant: 'tonal', class: 'inherit' }, () => 'A'), h(WButton, { variant: 'tonal', glass: true, class: 'own' }, () => 'B')]),
    )
    expect(w.find('.wk-card').classes()).toContain('wk-card--glass')
    expect(w.find('.inherit').classes()).not.toContain('wk-button--glass')
    expect(w.find('.own').classes()).toContain('wk-button--glass')
  })
  it('a card that opts out is not a surface: its content follows the site again', () => {
    const w = inProvider(true, () => h(WCard, { glass: false }, () => h(WButton, { variant: 'tonal' }, () => 'A')))
    expect(w.find('.wk-card').classes()).not.toContain('wk-card--glass')
    expect(w.find('.wk-button').classes()).toContain('wk-button--glass')
  })
  it('a dialog declared inside a glass card is a layer: it still follows the site', async () => {
    inProvider(true, () => h(WCard, null, () => h(WDialog, { open: true, title: 'T' }, () => 'Body')))
    await nextTick()
    const panel = document.body.querySelector('.wk-dialog__panel')
    expect(panel?.classList.contains('wk-dialog__panel--glass')).toBe(true)
    // …and its own content (the close button) sits on it, so it is not glass itself.
    expect(panel?.querySelector('.wk-dialog__close')?.classList.contains('wk-button--glass')).toBe(false)
  })
  it('fields on a glass toolbar stay plain', () => {
    const w = inProvider(true, () => h(WToolbar, { label: 'Edit' }, () => h(WTextField, { label: 'Find' })))
    expect(w.find('.wk-toolbar').classes()).toContain('wk-toolbar--glass')
    expect(w.find('.wk-field').classes()).not.toContain('wk-field--glass')
  })
})

describe('fields', () => {
  it('WTextField glass: filled layout, glass classes, a thin layer in the container, no outline', () => {
    const w = track(mount(WTextField, { props: { label: 'Name', variant: 'outlined', glass: true } }))
    const root = w.find('.wk-field')
    expect(root.classes()).toEqual(expect.arrayContaining(['wk-field--filled', 'wk-field--glass']))
    expect(root.classes()).not.toContain('wk-field--outlined')
    expect(root.classes()).not.toContain('wk-field--glass-dark')
    expect(w.find('.wk-field__outline').exists()).toBe(false)
    const l = layer(w.find('.wk-field__container').element)
    expect(l?.classList.contains('wk-glass-layer--thin')).toBe(true)
    expect(l?.classList.contains('wk-glass--light')).toBe(true)
    // Decorative: it holds no text, so it adds nothing to the accessibility tree.
    expect(l?.textContent).toBe('')
  })
  it('dark glass adds --glass-dark; glass off restores the variant and its outline', async () => {
    const w = track(mount(WTextField, { props: { label: 'Name', variant: 'outlined', glass: 'dark' } }))
    expect(w.find('.wk-field').classes()).toContain('wk-field--glass-dark')
    await w.setProps({ glass: false })
    expect(w.find('.wk-field').classes()).toContain('wk-field--outlined')
    expect(w.find('.wk-field__outline').exists()).toBe(true)
    expect(w.find('.wk-glass-layer').exists()).toBe(false)
  })
  it('the layer size follows the field size (bezel kept in the rim)', () => {
    const w = track(mount(WTextField, { props: { label: 'Name', glass: true, size: 'xs' } }))
    expect(w.findComponent({ name: 'WGlass' }).props('bezel')).toBe(10)
    expect(w.findComponent({ name: 'WGlass' }).props('thickness')).toBe(15)
  })
  it.each([
    ['WSelect', WSelect, { label: 'Fruit', options: ['A', 'B'] }],
    ['WCombobox', WCombobox, { label: 'Fruit', options: ['A', 'B'] }],
    ['WNumberInput', WNumberInput, { label: 'Qty' }],
  ] as [string, Component, Record<string, unknown>][])('%s follows the site-wide setting', (_n, C, props) => {
    const w = inProvider(true, () => h(C, props))
    expect(w.find('.wk-field').classes()).toContain('wk-field--glass')
    expect(layer(w.find('.wk-field__container').element)).not.toBeNull()
  })
  it('inside a WGlassAlert a field is not glass: it draws flat (in-alert), whatever its variant', async () => {
    track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WThemeProvider, { glass: true }, () =>
              h(WGlassAlert, { open: true, title: 'Rename', actions: [{ label: 'OK', preferred: true }] }, () => h(WTextField, { label: 'Name', variant: 'outlined' })),
            ),
        }),
        { attachTo: document.body },
      ),
    )
    await nextTick()
    const field = document.body.querySelector('.wk-glass-alert .wk-field')!
    expect([...field.classList]).toEqual(expect.arrayContaining(['wk-field--filled', 'wk-field--in-alert']))
    expect(field.classList.contains('wk-field--glass')).toBe(false)
    expect(field.querySelector('.wk-field__outline')).toBeNull()
  })
  it('a disabled glass field dims its content and its glass, never the field (no refraction loss)', () => {
    const f = css('components/field.css')
    expect(f).toMatch(/\.wk-field--glass\.wk-field--disabled \{ opacity: 1; \}/)
    // The glass thins and lies flat (no drop shadow): it no longer reads as something to press.
    expect(f).toMatch(/\.wk-field--glass\.wk-field--disabled \.wk-field__container > \.wk-glass-layer \{ --_drop: 0 0 0 0 transparent; opacity: 0\.6; \}/)
  })
})

describe('bars', () => {
  it('WToolbar glass: a regular layer in the bar, the bar paints nothing, vibrant tints the layer', () => {
    const w = track(mount(WToolbar, { props: { label: 'Edit', glass: true, color: 'vibrant' } }))
    expect(w.classes()).toContain('wk-toolbar--glass')
    const l = layer(w.find('.wk-toolbar__bar').element)
    expect(l?.classList.contains('wk-glass-layer--regular')).toBe(true)
    const t = css('components/toolbar.css')
    expect(t).toMatch(/\.wk-toolbar--glass \.wk-toolbar__bar \{[^}]*background-color: transparent/)
    expect(t).toMatch(/\.wk-toolbar--glass\.wk-toolbar--vibrant \.wk-toolbar__bar > \.wk-glass-layer/)
  })
  it('WSearch glass: the bar is a capsule of glass, suggestions float 8 px under it, full screen stays opaque', () => {
    const w = track(mount(WSearch, { props: { label: 'Search', glass: 'dark', view: 'docked' } }))
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-search--glass', 'wk-search--glass-dark']))
    expect(layer(w.find('.wk-search__bar').element)?.classList.contains('wk-glass--dark')).toBe(true)
    expect(w.findComponent({ name: 'WPopover' }).props('offset')).toBe(8)
    expect(w.findComponent({ name: 'WPopover' }).props('surfaceClass')).toEqual(['wk-search__popover', { 'wk-search__popover--glass': 'dark', 'wk-search__popover--glass-dark': true }])
    // The focus rim reads as the fields': an inset ring + glow on the bar, never an outline outside it.
    const s = css('components/search.css')
    expect(s).toMatch(/\.wk-search--glass \.wk-search__bar \{[^}]*outline: none/)
    expect(s).toMatch(/\.wk-search--glass\.wk-search--focused \.wk-search__bar::after \{\s*box-shadow: inset 0 0 0 2px var\(--wk-color-primary\), inset 0 0 14px -3px color-mix\(in srgb, var\(--wk-color-primary\) 45%, transparent\);/)
    expect(s).toContain('.wk-search--glass-dark.wk-search--focused .wk-search__bar::after')
    expect(s).not.toMatch(/\.wk-search--glass\.wk-search--focused \.wk-search__bar \{[^}]*outline-color/)
  })
  it('WSelect and WCombobox glass: the option list opens on a frosted panel (light or dark), plain fields keep the opaque one', () => {
    for (const C of [WSelect, WCombobox] as Component[]) {
      const sc = (glass: unknown) => track(mount(C, { props: { label: 'Fruit', options: ['A', 'B'], glass } })).findComponent({ name: 'WPopover' }).props('surfaceClass')
      expect(sc('dark')).toEqual(['wk-select__popover', { 'wk-select__popover--glass': 'dark', 'wk-select__popover--glass-dark': true }])
      expect(sc(true)).toEqual(['wk-select__popover', { 'wk-select__popover--glass': 'light', 'wk-select__popover--glass-dark': false }])
      expect(sc(false)).toEqual(['wk-select__popover', { 'wk-select__popover--glass': null, 'wk-select__popover--glass-dark': false }])
    }
    const l = css('components/listbox.css')
    expect(l).toMatch(/\.wk-select__popover--glass \{[^}]*backdrop-filter: blur\(24px\) saturate\(1\.6\)/)
    expect(l).toMatch(/\.wk-select__popover--glass-dark \.wk-select__option \{ color: #fff; \}/)
  })
  it('WTabs glass renders WGlassTabs for horizontal tabs, with the model and events carried over', async () => {
    const onChange = vi.fn()
    const w = track(mount(WTabs, { props: { items: tabs, label: 'Sections', glass: true, modelValue: 'a', onChange } }))
    const glass = w.findComponent({ name: 'WGlassTabs' })
    expect(glass.exists()).toBe(true)
    expect(glass.props()).toMatchObject({ items: tabs, label: 'Sections', tint: 'light' })
    glass.vm.$emit('update:modelValue', 'b')
    glass.vm.$emit('change', 'b')
    await nextTick()
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['b'])
    expect(onChange).toHaveBeenCalledWith('b')
  })
  it('vertical tabs take glass too (site-wide or their own prop): a vertical WGlassTabs, opt-out still opaque', () => {
    const w = inProvider(true, () => h(WTabs, { items: tabs, orientation: 'vertical', label: 'Sections' }))
    expect(w.find('.wk-glass-tabs--vertical').exists()).toBe(true)
    expect(w.find('[role="tablist"]').attributes('aria-orientation')).toBe('vertical')
    expect(w.find('.wk-tabs').exists()).toBe(false)
    const own = track(mount(WTabs, { props: { items: tabs, orientation: 'vertical', glass: 'dark' } }))
    expect(own.find('.wk-glass-tabs--vertical .wk-glass--dark').exists()).toBe(true)
    const off = inProvider(true, () => h(WTabs, { items: tabs, orientation: 'vertical', glass: false }))
    expect(off.find('.wk-tabs--vertical').exists()).toBe(true)
    expect(off.find('.wk-glass-tabs').exists()).toBe(false)
  })

  it('WTabs slots reach WGlassTabs', () => {
    const w = track(mount(WTabs, { props: { items: tabs, glass: true }, slots: { 'panel-a': '<p class="pa">Alpha panel</p>' } }))
    expect(w.find('.pa').exists()).toBe(true)
  })
})

describe('dark glass content', () => {
  it('a dark glass card and dialog flip the content tokens to white (the primary lightened), never the glass layer', () => {
    for (const [file, host] of [['components/card.css', '.wk-card--glass-dark'], ['components/dialog.css', '.wk-dialog__panel--glass-dark']] as const) {
      const c = css(file)
      const esc = host.replace(/[.-]/g, (m) => '\\' + m)
      expect(c).toMatch(new RegExp(esc + ' \\{ --_primary-lit: color-mix\\(in oklab, var\\(--wk-color-primary\\) 32%, #fff\\); color: #fff; \\}'))
      const body = c.match(new RegExp(esc + ' > :not\\(\\.wk-glass-layer\\) \\{([^}]*)\\}'))?.[1] ?? ''
      expect(body).toContain('--wk-color-on-surface: #fff;')
      expect(body).toContain('--wk-color-on-surface-variant: rgb(255 255 255 / 0.78);')
      expect(body).toContain('--wk-color-primary: var(--_primary-lit);')
      expect(body).toContain('--wk-color-outline: rgb(255 255 255 / 0.6);')
    }
  })
  it('WCard keeps its glass layer a direct child, which the token rule skips', () => {
    const card = track(mount(WCard, { props: { glass: 'dark', title: 'T' }, slots: { default: 'Body' } }))
    expect(card.classes()).toContain('wk-card--glass-dark')
    expect(card.element.querySelector(':scope > .wk-glass-layer')).not.toBeNull()
  })
})

describe('tabs: convex and concave glass', () => {
  it('WTabs passes glassCurvature to the glass bar; convex (default) keeps the ray-traced dome', async () => {
    const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
    const w = track(mount(WTabs, { props: { items, glass: true } }))
    const bar = () => w.findComponent(WGlassTabs)
    expect(bar().props('curvature')).toBe('convex')
    expect(bar().classes()).not.toContain('wk-glass-tabs--concave')
    const lens = () => w.findAllComponents({ name: 'WGlass' }).find((g) => g.classes().includes('wk-glass-tabs__lens'))!
    expect(lens().props()).toMatchObject({ edge: 'magnify', surface: 'convex-circle', bezel: 24, feather: 0.6 })
    expect(lens().props('material')).toBeUndefined()
    await w.setProps({ glassCurvature: 'concave' })
    expect(bar().props('curvature')).toBe('concave')
    expect(bar().classes()).toContain('wk-glass-tabs--concave')
    // a concave material on a padded layer; the regular thickness and a wide band (16) so the dish bends as much as the saddles (§25)
    expect(lens().props()).toMatchObject({ edge: 'bevel', radius: 999, bezel: 16, feather: 0.6, tint: 'none', material: { preset: 'clear', curvature: 'concave', thickness: 'regular', frost: 'none' } })
    expect(lens().attributes('aria-hidden')).toBe('true')
  })
  it('WTabs glassCurvature "lip": a convex material with a minifying centre — the rim refracts inward, the centre zooms out', async () => {
    const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
    const w = track(mount(WTabs, { props: { items, glass: true, glassCurvature: 'lip' } }))
    const bar = w.findComponent(WGlassTabs)
    expect(bar.props('curvature')).toBe('lip')
    expect(bar.classes()).not.toContain('wk-glass-tabs--concave') // the lip keeps the dome's resting look (no sunk pill)
    const lens = w.findAllComponents({ name: 'WGlass' }).find((g) => g.classes().includes('wk-glass-tabs__lens'))!
    // composed fold-safely (as WSwitch's lip): a convex material, the whole-surface lens overridden to minify
    expect(lens.props()).toMatchObject({ edge: 'bevel', radius: 999, bezel: 16, feather: 0.6, tint: 'none', material: { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' }, zoom: 0.95 })
  })
  it('WTabs passes glassBubble to the glass bar; unset, every curvature picks outset (§25)', async () => {
    const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
    const w = track(mount(WTabs, { props: { items, glass: true } }))
    const bar = () => w.findComponent(WGlassTabs)
    expect(bar().props('bubble')).toBeUndefined()
    expect(bar().classes()).toContain('wk-glass-tabs--bubble-outset')
    await w.setProps({ glassCurvature: 'concave' })
    expect(bar().classes()).toContain('wk-glass-tabs--bubble-outset')
    for (const glassBubble of ['inset', 'onset', 'outset'] as const) {
      for (const glassCurvature of ['convex', 'concave'] as const) {
        await w.setProps({ glassBubble, glassCurvature })
        expect(bar().props('bubble')).toBe(glassBubble)
        expect(bar().classes().filter((c) => c.startsWith('wk-glass-tabs--bubble-'))).toEqual([`wk-glass-tabs--bubble-${glassBubble}`])
      }
    }
  })
  it('the resting pill is the same for every curvature; only the lifted concave dish is sunk (no drop shadow), light and dark', () => {
    const s = css('components/glass-tabs.css')
    // At rest a concave pill's sunk shading left a light lip, a stray line under the selection.
    expect(s).not.toMatch(/--(concave|saddle)[^{,]*__pill[^{]*\{[^}]*box-shadow/)
    // the dish's shading, faded in with the lift
    expect(s).toContain('.wk-glass-tabs--concave .wk-glass-tabs__shadow {\n    box-shadow: inset 0 2px 4px rgb(0 0 0 / calc(var(--_lift) * 0.2)), inset 0 -1px 0 rgb(255 255 255 / calc(var(--_lift) * 0.7));')
    expect(s).toContain('.wk-glass-tabs--concave .wk-glass--dark ~ .wk-glass-tabs__shadow {\n    box-shadow: inset 0 2px 4px rgb(0 0 0 / calc(var(--_lift) * 0.4)), inset 0 -1px 0 rgb(255 255 255 / calc(var(--_lift) * 0.22));')
  })
  it('a press swells a convex bar and sinks a concave one; reduced motion stops both', () => {
    const s = css('components/glass-tabs.css')
    expect(s).toContain('.wk-glass-tabs--pressed .wk-glass-tabs__frame { transform: scale(1.04);')
    expect(s).toContain('.wk-glass-tabs--concave.wk-glass-tabs--pressed .wk-glass-tabs__frame { transform: scale(0.98); }')
    // the reduced-motion resets must outrank the concave rule (0,3,0) and come after it
    const concaveAt = s.indexOf('.wk-glass-tabs--concave.wk-glass-tabs--pressed .wk-glass-tabs__frame')
    for (const reset of ['.wk-glass-tabs.wk-glass-tabs--pressed .wk-glass-tabs__frame { transform: none; }', "[data-wk-reduced-motion='true'] .wk-glass-tabs--pressed .wk-glass-tabs__frame { transform: none; }"]) {
      expect(s.indexOf(reset)).toBeGreaterThan(concaveAt)
    }
    expect(s).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.wk-glass-tabs\.wk-glass-tabs--pressed \.wk-glass-tabs__frame \{ transform: none; \}/)
  })
})

describe('layered glass fades by its parts, never as a whole', () => {
  // An opacity below 1 on a layered glass (a material) makes it a backdrop root: its refraction layer
  // then refracts nothing. The concave dish showed the content unbent until a fade had ended, then
  // snapped into glass; a disabled glass card went flat.
  const bare = (name: string) => css(name).replace(/\/\*[\s\S]*?\*\//g, '')
  const fallback = '@media (prefers-reduced-transparency: reduce), (forced-colors: active) {'
  it('tabs: the concave lens (a material) stays opaque and its parts follow the lift', () => {
    const w = track(mount(WTabs, { props: { items: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], glass: true, glassCurvature: 'concave' } }))
    // a material: wherever it refracts, WGlass layers it (`.wk-glass--layered`), which the rules target
    expect(w.findAllComponents({ name: 'WGlass' }).find((g) => g.classes().includes('wk-glass-tabs__lens'))!.props('material')).toBeDefined()
    const s = bare('components/glass-tabs.css')
    const lens = s.indexOf('.wk-glass-tabs__lens.wk-glass { z-index: 3; display: block; opacity: var(--_lift); box-shadow: none; }')
    const opaque = s.indexOf('.wk-glass-tabs__lens.wk-glass.wk-glass--layered { opacity: 1; }')
    expect(lens).toBeGreaterThan(-1) // the convex lens (glass of its own) still fades as a whole
    expect(opaque).toBeGreaterThan(lens) // same weight plus one class, and later
    expect(s).toContain('.wk-glass-tabs__lens.wk-glass--layered > .wk-glass__lens > .wk-glass__backdrop,\n  .wk-glass-tabs__lens.wk-glass--layered::after { opacity: var(--_lift); }')
    expect(s).toContain('.wk-glass-tabs__lens.wk-glass--layered > :is(.wk-glass__rim, .wk-glass__sheen, .wk-glass__grain) { filter: opacity(var(--_lift)); }')
    // opaque glass and forced colours draw no refraction layer and paint on the lens: it fades whole again
    const fb = s.indexOf(fallback)
    expect(fb).toBeGreaterThan(opaque)
    expect(s.slice(fb)).toMatch(/^[^}]*\{\s*\.wk-glass-tabs__lens\.wk-glass\.wk-glass--layered \{ opacity: var\(--_lift\); \}\s*\.wk-glass-tabs__lens\.wk-glass--layered::after \{ opacity: 1; \}\s*\.wk-glass-tabs__lens\.wk-glass--layered > :is\(\.wk-glass__rim, \.wk-glass__sheen, \.wk-glass__grain\) \{ filter: none; \}/)
  })
  it('switch: the concave bubble (a material) stays opaque, its parts show on press, and cross-fade in 150 ms under reduced motion', () => {
    const w = track(mount(WSwitch, { props: { label: 'A', glass: true, glassCurvature: 'concave' } }))
    expect(w.findComponent({ name: 'WGlass' }).props('material')).toBeDefined()
    const s = bare('components/switch.css')
    const base = s.indexOf('.wk-switch__bubble.wk-glass {')
    const opaque = s.indexOf('.wk-switch__bubble.wk-glass.wk-glass--layered { opacity: 1; background-color: transparent; box-shadow: none; }')
    expect(opaque).toBeGreaterThan(base)
    expect(s).toMatch(/\.wk-switch__bubble\.wk-glass--layered > \.wk-glass__lens > \.wk-glass__backdrop,\s*\.wk-switch__bubble\.wk-glass--layered::after \{\s*opacity: 0;\s*transition: opacity var\(--wk-spring-fast-effects-duration\) var\(--wk-spring-fast-effects\);/)
    expect(s).toMatch(/\.wk-switch__bubble\.wk-glass--layered > :is\(\.wk-glass__rim, \.wk-glass__sheen, \.wk-glass__grain\) \{\s*filter: opacity\(0\);\s*transition: filter /)
    const pressed = '.wk-switch--glass .wk-switch__track:is([data-pressed], [data-dragging]) .wk-switch__bubble.wk-glass--layered'
    expect(s).toContain(`${pressed} > .wk-glass__lens > .wk-glass__backdrop,\n  ${pressed}::after { opacity: 1; }`)
    expect(s).toContain(`${pressed} > :is(.wk-glass__rim, .wk-glass__sheen, .wk-glass__grain) { filter: opacity(1); }`)
    const fb = s.indexOf(fallback)
    expect(fb).toBeGreaterThan(opaque)
    expect(s.slice(fb)).toMatch(/^[^}]*\{\s*\.wk-switch__bubble\.wk-glass\.wk-glass--layered \{ opacity: 0; \}/)
    // reduced motion: the parts fade with the bubble (150 ms), in the media query and under the provider flag
    const parts = '.wk-switch__bubble.wk-glass--layered :is(.wk-glass__lens > .wk-glass__backdrop, .wk-glass__rim, .wk-glass__sheen, .wk-glass__grain)'
    expect(s).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*\.wk-switch__bubble\.wk-glass--layered :is\(\.wk-glass__lens > \.wk-glass__backdrop, [^{]*\.wk-switch__bubble\.wk-glass--layered::after \{ transition-duration: 150ms; \}/)
    expect(s).toContain(`[data-wk-reduced-motion='true'] ${parts},\n  [data-wk-reduced-motion='true'] .wk-switch__bubble.wk-glass--layered::after { transition-duration: 150ms; }`)
  })
  it('card: a disabled glass card dims its glass by its parts, so it keeps refracting', () => {
    const w = track(mount(WCard, { props: { glass: true, disabled: true } }))
    expect(w.classes()).toContain('wk-card--disabled')
    expect(w.findComponent({ name: 'WGlass' }).props('material')).toBe('clear') // a material by default
    const s = bare('components/card.css')
    const whole = s.indexOf('.wk-card--glass.wk-card--disabled > .wk-glass-layer { opacity: 0.7; }')
    const opaque = s.indexOf('.wk-card--glass.wk-card--disabled > .wk-glass-layer.wk-glass--layered { opacity: 1; }')
    expect(opaque).toBeGreaterThan(whole)
    expect(s).toContain('.wk-card--glass.wk-card--disabled > .wk-glass--layered > .wk-glass__lens > .wk-glass__backdrop,\n  .wk-card--glass.wk-card--disabled > .wk-glass--layered::after { opacity: 0.7; }')
    expect(s).toContain('.wk-card--glass.wk-card--disabled > .wk-glass--layered > :is(.wk-glass__rim, .wk-glass__sheen, .wk-glass__grain) { filter: opacity(0.7); }')
    const fb = s.indexOf(fallback)
    expect(fb).toBeGreaterThan(opaque)
    expect(s.slice(fb)).toMatch(/^[^}]*\{\s*\.wk-card--glass\.wk-card--disabled > \.wk-glass-layer\.wk-glass--layered \{ opacity: 0\.7; \}\s*\.wk-card--glass\.wk-card--disabled > \.wk-glass--layered::after \{ opacity: 1; \}/)
  })
})

describe('switch and slider', () => {
  it('WSwitch glass: a convex bubble in the thumb, sized from the knob, clear (no wash)', () => {
    const w = track(mount(WSwitch, { props: { label: 'Wi-Fi', glass: true } }))
    expect(w.classes()).toContain('wk-switch--glass')
    const bubble = w.findComponent({ name: 'WGlass' })
    expect(bubble.classes()).toContain('wk-switch__bubble')
    expect(bubble.props()).toMatchObject({ surface: 'convex-circle', tint: 'none', bezel: 14, thickness: 12 })
    expect(bubble.element.parentElement?.classList.contains('wk-switch__thumb')).toBe(true)
  })
  it('WSwitch glassCurvature: convex (default) is the ray-traced dome; concave a thin concave material (it refracts on a padded layer)', async () => {
    const w = track(mount(WSwitch, { props: { label: 'Wi-Fi', glass: true } }))
    expect(w.classes()).not.toContain('wk-switch--glass-concave')
    expect(w.findComponent({ name: 'WGlass' }).props('material')).toBeUndefined()
    await w.setProps({ glassCurvature: 'concave' })
    expect(w.classes()).toContain('wk-switch--glass-concave')
    const bubble = w.findComponent({ name: 'WGlass' })
    expect(w.findAllComponents({ name: 'WGlass' })).toHaveLength(1)
    expect(bubble.classes()).toContain('wk-switch__bubble')
    // A concave rim samples outward: on the magnify path (filtered on the element) it would read nothing there.
    expect(bubble.props()).toMatchObject({ edge: 'bevel', radius: 'auto', bezel: 14, tint: 'none', material: { preset: 'clear', curvature: 'concave', thickness: 'thin', frost: 'none' } })
    expect(bubble.element.parentElement?.classList.contains('wk-switch__thumb')).toBe(true)
    await w.setProps({ glass: false })
    expect(w.classes()).not.toContain('wk-switch--glass-concave') // no glass, no variant
    expect(w.find('.wk-switch__bubble').exists()).toBe(false)
  })
  it('WSwitch glassCurvature "lip": a convex bevel with a minifying lens — its own variation, distinct from the concave dish', async () => {
    const w = track(mount(WSwitch, { props: { label: 'Wi-Fi', glass: true, glassCurvature: 'lip' } }))
    expect(w.classes()).not.toContain('wk-switch--glass-concave') // the lip keeps the convex resting look (no dimple)
    const bubble = w.findComponent({ name: 'WGlass' })
    expect(bubble.classes()).toContain('wk-switch__bubble')
    // The lip is a convex (magnifying rim) material with the whole-surface lens overridden to minify:
    // kube.io's switch profile — convex on the outside, concave in the middle. Not a concave material.
    expect(bubble.props()).toMatchObject({ radius: 'auto', tint: 'none', material: { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' }, zoom: 0.95 })
    await w.setProps({ glassCurvature: 'concave' })
    expect(w.findComponent({ name: 'WGlass' }).props('material')).toMatchObject({ curvature: 'concave' })
    expect(w.findComponent({ name: 'WGlass' }).props('zoom')).toBeUndefined()
  })
  it('WSwitch glassCurvature "saddle" / "saddle-inverse": a convex material bent per axis — convex along the travel, or across it', async () => {
    const w = track(mount(WSwitch, { props: { label: 'Wi-Fi', glass: true, glassCurvature: 'saddle' } }))
    expect(w.classes()).not.toContain('wk-switch--glass-concave') // the saddles keep the convex resting look
    const bubble = () => w.findComponent({ name: 'WGlass' })
    expect(bubble().props()).toMatchObject({ radius: 'auto', tint: 'none', material: { preset: 'clear', curvature: 'convex', thickness: 'thin', frost: 'none' }, saddle: 'x', saddleCorner: 'outward' })
    await w.setProps({ glassCurvature: 'saddle-inverse' })
    expect(bubble().props()).toMatchObject({ saddle: 'y', saddleCorner: 'direct' }) // convex across the travel
    // a vertical switch turns both saddles with its travel (the convex axis follows it)
    await w.setProps({ orientation: 'vertical' })
    expect(bubble().props('saddle')).toBe('x')
    await w.setProps({ glassCurvature: 'saddle' })
    expect(bubble().props('saddle')).toBe('y')
    await w.setProps({ orientation: 'horizontal', glassCurvature: 'convex' })
    expect(bubble().props('saddle')).toBeUndefined()
  })
  it('a concave glass switch: the bubble is lit from below, the resting knob dimpled (not when disabled or mixed)', () => {
    const s = css('components/switch.css')
    // its shading is the material's own shadow (--_drop, drawn by ::after): a layered glass paints no box-shadow
    expect(s).toMatch(/\.wk-switch--glass-concave \.wk-switch__bubble\.wk-glass \{\s*--_drop:[^}]*inset 0 2px 3px rgb\(0 0 0 \/ 0\.16\)[^}]*inset 0 -1px 2px rgb\(255 255 255 \/ 0\.7\)/)
    expect(s).toMatch(/\.wk-switch--glass-concave:not\(\.wk-switch--disabled, \.wk-switch--indeterminate\) \.wk-switch__handle \{[^}]*inset 0 2px 4px rgb\(0 0 0 \/ 0\.2\)/)
    // after the plain glass knob, which it overrides at the same specificity
    expect(s.indexOf('.wk-switch--glass-concave:not(')).toBeGreaterThan(s.indexOf('.wk-switch--glass:not(.wk-switch--disabled, .wk-switch--indeterminate) .wk-switch__handle {'))
  })
  it('WSwitch glassBubble: outset (default), onset or inset, with either curvature; its bezel and depth scale with its thickness', async () => {
    // [variant, bubble, bezel, depth]: md knob 32 on a 32px track (inset variant), 20 on 14 (outset).
    // Thickness: outset 1.125 × knob; onset the track; inset the track less a 2px gap each side.
    const cases = [
      ['inset', 'outset', 14, 12], // 36px thick: the tuned values (knob × 0.44, × 0.375)
      ['inset', 'onset', 13, 11], // 32px
      ['inset', 'inset', 11, 9], // 28px
      ['outset', 'outset', 9, 8], // 22.5px
      ['outset', 'onset', 5, 5], // 14px
      ['outset', 'inset', 4, 3], // 10px
    ] as const
    for (const curvature of ['convex', 'concave'] as const) {
      for (const [variant, glassBubble, bezel, thickness] of cases) {
        const at = `${curvature} ${variant} ${glassBubble}`
        const w = track(mount(WSwitch, { props: { label: 'Wi-Fi', glass: true, glassCurvature: curvature, variant, glassBubble } }))
        expect(w.classes(), at).toContain(`wk-switch--bubble-${glassBubble}`)
        expect(w.classes().filter((c) => c.startsWith('wk-switch--bubble-')), at).toHaveLength(1)
        const bubble = w.findComponent({ name: 'WGlass' })
        expect(bubble.props('bezel'), at).toBe(bezel)
        // the concave dish is a material (its depth is the material's); the convex dome takes one
        if (curvature === 'convex') expect(bubble.props('thickness'), at).toBe(thickness)
      }
    }
    const w = track(mount(WSwitch, { props: { label: 'Wi-Fi', glass: true } }))
    expect(w.classes()).toContain('wk-switch--bubble-outset') // the default: the bubble it always had
    await w.setProps({ glass: false })
    expect(w.classes().some((c) => c.startsWith('wk-switch--bubble-'))).toBe(false) // no glass, no bubble
  })
  it('a glass switch lays its bubble out per glassBubble: onset as thick as the track, inset a gap inside it, both within its ends', () => {
    const s = css('components/switch.css')
    // outset (the default, on .wk-switch--glass itself): 1.125 × the knob thick, 1.44 × long
    expect(s).toMatch(/\.wk-switch--glass \{[^}]*--_bubble-t: calc\(var\(--_knob\) \* 1\.125\);\s*--_bubble-l: calc\(var\(--_knob\) \* 1\.44\);/)
    expect(s).toMatch(/\.wk-switch--glass\.wk-switch--bubble-onset \{\s*--_bubble-t: var\(--_h\);\s*--_bubble-l: min\(calc\(var\(--_h\) \* 1\.28\), var\(--_knob\)\);\s*\}/)
    expect(s).toMatch(/\.wk-switch--glass\.wk-switch--bubble-inset \{\s*--_bubble-gap: max\(2px, calc\(var\(--_h\) \* 0\.0625\)\);\s*--_bubble-t: calc\(var\(--_h\) - 2 \* var\(--_bubble-gap\)\);\s*--_bubble-l: min\(calc\(var\(--_bubble-t\) \* 1\.28\), calc\(var\(--_knob\) - 2 \* var\(--_bubble-gap\)\)\);\s*\}/)
    // the box follows thickness and length in either orientation
    expect(s).toMatch(/\.wk-switch--glass\.wk-switch--vertical \{ --_bubble-w: var\(--_bubble-t\); --_bubble-h: var\(--_bubble-l\); \}/)
  })
  it('WSwitch: the outset knob gets a smaller bubble; glass off removes it', async () => {
    const w = track(mount(WSwitch, { props: { label: 'A', glass: true, variant: 'outset' } }))
    expect(w.findComponent({ name: 'WGlass' }).props('bezel')).toBe(9)
    await w.setProps({ glass: false })
    expect(w.find('.wk-switch__bubble').exists()).toBe(false)
  })
  it('WSwitch glass keeps every standard behaviour (toggle, read-only, mixed)', async () => {
    const w = track(mount(WSwitch, { props: { label: 'A', glass: 'dark', modelValue: false } }))
    await w.find('[role="switch"]').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual([true])
    await w.setProps({ readonly: true })
    await w.find('[role="switch"]').trigger('click')
    expect(w.emitted('update:modelValue')).toHaveLength(1)
  })
  it('the swollen bubble shows on press only and cross-fades under reduced motion', () => {
    const s = css('components/switch.css')
    expect(s).toMatch(/\.wk-switch--glass \.wk-switch__track:is\(\[data-pressed\], \[data-dragging\]\) \.wk-switch__bubble\.wk-glass \{ opacity: 1; scale: 1; \}/)
    expect(s).toMatch(/\[data-wk-reduced-motion='true'\] \.wk-switch__bubble\.wk-glass/)
  })
  it('WSlider glass: a lens in the thumb (before the value bubble), scaled with the size', () => {
    const w = track(mount(WSlider, { props: { label: 'Volume', glass: true, size: 'md' } }))
    expect(w.classes()).toContain('wk-slider--glass')
    const lens = w.findComponent({ name: 'WGlass' })
    expect(lens.classes()).toContain('wk-slider__lens')
    expect(lens.props()).toMatchObject({ bezel: 32, thickness: 28, tint: 'none' })
    const thumb = w.find('[role="slider"]').element
    expect(thumb.firstElementChild?.classList.contains('wk-slider__lens')).toBe(true)
  })
  it('WSlider glass on thick tracks: the knob is an upright handle (at most 48 px along), its lens bezel fits it', () => {
    const w = track(mount(WSlider, { props: { label: 'Volume', glass: true, size: 'xl' } }))
    expect(w.findComponent({ name: 'WGlass' }).props()).toMatchObject({ bezel: 32, thickness: 28 })
    const s = css('components/slider.css').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(s).toMatch(/--_knob-a:\s*min\(calc\(var\(--_track\) \* 1\.5 \+ 12px\), 48px\)/)
    expect(s).toMatch(/\.wk-slider--glass \{[^}]*--_knob-l:\s*var\(--_knob-a\)[^}]*--_knob-t:\s*calc\(var\(--_track\) \+ 8px\)/)
    expect(s).toMatch(/\.wk-slider--glass\.wk-slider--vertical \{ --_knob-l: calc\(var\(--_track\) \+ 8px\); --_knob-t: var\(--_knob-a\); \}/)
  })
  it('WSlider glass keeps the keyboard', async () => {
    const w = track(mount(WSlider, { props: { label: 'V', glass: true, modelValue: 10 } }))
    await w.find('[role="slider"]').trigger('keydown', { key: 'End' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual([100])
  })
  it('a dense slider region can opt out', () => {
    const w = inProvider(true, () => h(WSlider, { label: 'V', glass: false }))
    expect(w.find('.wk-slider').classes()).not.toContain('wk-slider--glass')
  })
})

describe('deprecated twins', () => {
  it.each([
    ['WGlassToolbar', WGlassToolbar, {}, '<WToolbar glass>'],
    ['WGlassSwitch', WGlassSwitch, { label: 'A' }, '<WSwitch glass>'],
    ['WGlassSlider', WGlassSlider, { label: 'A' }, '<WSlider glass>'],
    ['WGlassField', WGlassField, { label: 'A' }, '<WTextField glass>'],
  ] as [string, Component, Record<string, unknown>, string][])('%s still works and warns once, naming its replacement', async (name, C, props, replacement) => {
    vi.resetModules()
    const { warnDeprecated } = await import('../../src/utils/deprecate.ts')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    // The module-level set may already hold the name from an earlier mount: the fresh module must warn.
    warnDeprecated(name, replacement)
    warnDeprecated(name, replacement)
    expect(warn.mock.calls.filter((c) => String(c[0]).includes(`<${name}>`))).toHaveLength(1)
    expect(String(warn.mock.calls[0]![0])).toContain(replacement)
    const w = track(mount(C, { props }))
    expect(w.html()).not.toBe('')
    warn.mockRestore()
  })
  it('the components themselves call the warning (docblocks carry @deprecated)', () => {
    for (const name of ['WGlassToolbar', 'WGlassSwitch', 'WGlassSlider', 'WGlassField']) {
      const src = readFileSync(join(__dirname, `../../src/components/${name}/${name}.vue`), 'utf8')
      expect(src).toContain(`warnDeprecated('${name}'`)
      expect(src).toContain('@deprecated')
    }
  })
  it('WGlassSlider clamps its ratio: a model outside min…max keeps the thumb on the track (#4)', () => {
    const w = track(mount(WGlassSlider, { props: { label: 'A', modelValue: 140, min: 0, max: 100 } }))
    expect((w.element as HTMLElement).style.getPropertyValue('--_ratio')).toBe('1')
    const low = track(mount(WGlassSlider, { props: { label: 'A', modelValue: -5 } }))
    expect((low.element as HTMLElement).style.getPropertyValue('--_ratio')).toBe('0')
  })
  it("WGlassSlider's native thumb is as wide as the drawn one (#4)", () => {
    const s = css('components/glass-slider.css')
    expect(s).toMatch(/\.wk-glass-slider__input::-webkit-slider-thumb \{[^}]*inline-size: var\(--_thumb-w\)/)
    expect(s).toMatch(/\.wk-glass-slider__input::-moz-range-thumb \{[^}]*inline-size: var\(--_thumb-w\)/)
    expect(s).toMatch(/--_thumb-w: 36px/)
  })
})

describe('preferences (#3)', () => {
  const p = css('preferences.css')
  const block = (q: string) => {
    const i = p.indexOf(q)
    let depth = 0
    for (let j = p.indexOf('{', i); j < p.length; j++) {
      if (p[j] === '{') depth++
      if (p[j] === '}' && --depth === 0) return p.slice(i, j)
    }
    return ''
  }
  it('more contrast overrides every glass wash, whatever its specificity (!important), and dark glass goes near-opaque dark', () => {
    const more = block('@media (prefers-contrast: more)')
    // Glass (WGlassToolbar included: its root is a .wk-glass) overrides its wash, which both the
    // refracting layer and the fallback paint; the search popover is not a WGlass and sets its background.
    expect(more).toMatch(/\.wk-glass \{\s*--_wash: color-mix\(in oklab, var\(--wk-color-surface\) 88%, transparent\) !important;/)
    expect(more).toMatch(/:is\(\.wk-search__popover--glass, \.wk-select__popover--glass\) \{\s*background-color: color-mix\(in oklab, var\(--wk-color-surface\) 88%, transparent\) !important;/)
    expect(more).toMatch(/\.wk-glass\.wk-glass--dark \{\s*--_wash: rgb\(28 28 30 \/ 0\.92\) !important;/)
    expect(more).toMatch(/:is\(\.wk-search__popover--glass-dark, \.wk-select__popover--glass-dark\) \{\s*background-color: rgb\(28 28 30 \/ 0\.92\) !important;/)
    // No glass sets its wash as a background any more (a layer under !important would win nothing).
    expect(more).not.toMatch(/wk-glass-layer \{\s*background-color/)
  })
  it('forced colours flatten the concave switch knob (its dimple is shading on a part that opts out of forcing)', () => {
    const fc = block('@media (forced-colors: active)')
    expect(fc).toMatch(/\.wk-switch--glass-concave \.wk-switch__handle \{\s*background-image: none;\s*box-shadow: none;/)
  })
  it('forced colours draw one edge round glass surfaces that have a forced border of their own (no second line inside)', () => {
    const fc = block('@media (forced-colors: active)')
    for (const host of ['.wk-card', '.wk-popover', '.wk-tooltip', '.wk-dialog__panel']) expect(fc).toContain(host)
    expect(fc).toMatch(/:is\(\.wk-card, \.wk-dialog__panel, \.wk-tooltip, \.wk-toolbar--floating > \.wk-toolbar__bar\) > \.wk-glass-layer,\s*\.wk-popover > :is\(\.wk-popover__glass, \.wk-menu__glass\) \{\s*border: 0;/)
  })
  it('reduced transparency makes the new glass surfaces opaque too', () => {
    const rt = block('@media (prefers-reduced-transparency: reduce)')
    for (const sel of ['.wk-field--glass :is(', ':is(.wk-search__popover--glass, .wk-select__popover--glass) {', '.wk-toolbar--glass.wk-toolbar--vibrant']) expect(rt).toContain(sel)
  })
})

describe('reactivity of the site-wide switch', () => {
  it('flipping the provider turns every glass-capable component on and off', async () => {
    const state = reactive({ glass: true as boolean })
    const w = track(
      mount(
        defineComponent({
          setup: () => () =>
            h(WThemeProvider, { glass: state.glass }, () => [
              h(WButton, { variant: 'tonal' }, () => 'B'),
              h(WTextField, { label: 'T' }),
              h(WSwitch, { label: 'S' }),
              h(WSlider, { label: 'L' }),
              h(WToolbar, { label: 'Bar' }),
            ]),
        }),
      ),
    )
    expect(w.findAll('.wk-glass-layer, .wk-switch__bubble, .wk-slider__lens')).toHaveLength(5)
    state.glass = false
    await nextTick()
    expect(w.findAll('.wk-glass')).toHaveLength(0)
  })
})

describe('glass states (core CSS)', () => {
  it('a disabled glass button drops the tint and uses an on-surface label (white on dark glass); loading keeps the tint', () => {
    const s = css('components/button.css')
    expect(s).toContain(".wk-button--glass.wk-button--filled:not(.wk-button--toggle):is(:not([aria-disabled='true']), .wk-button--loading) > .wk-glass-layer")
    expect(s).toContain(".wk-button--toggle.wk-button--glass.wk-button--selected:is(:not([aria-disabled='true']), .wk-button--loading) > .wk-glass-layer")
    expect(s).toContain(".wk-button--glass[aria-disabled='true']:not(.wk-button--loading) { --_fg: var(--wk-color-on-surface); }")
    expect(s).toContain(".wk-button--glass-dark[aria-disabled='true']:not(.wk-button--loading) { --_fg: #fff; }")
  })

  it('a pressed glass button keeps its resting corners (its maps are built for them); others morph', () => {
    const button = css('components/button.css')
    expect(button).toContain('.wk-button[data-pressed] {\n    transform: scale(0.96);\n    border-radius: var(--_radius-pressed);')
    expect(button).toContain('.wk-button--glass[data-pressed] { border-radius: var(--_radius); }')
    // later than the morph: the same specificity as `.wk-button[data-pressed]`, so order decides
    expect(button.indexOf('.wk-button--glass[data-pressed]')).toBeGreaterThan(button.indexOf('.wk-button[data-pressed] {'))
    const group = css('components/button-group.css')
    expect(group).toContain('.wk-button-group--connected > .wk-button[data-pressed] { transform: scale(0.97); }')
    expect(group).toContain('.wk-button-group--connected > .wk-button[data-pressed]:not(.wk-button--glass) { border-radius: var(--_inner); }')
  })

  it('an outset glass switch that is on has the white glass knob over the see-through primary track (iOS 26)', () => {
    const s = css('components/switch.css')
    const on = ".wk-switch--glass.wk-switch--outset.wk-switch--on:not(.wk-switch--disabled, .wk-switch--indeterminate)"
    expect(s).toContain(`${on} .wk-switch__track { background-color: color-mix(in oklab, var(--wk-color-primary) 72%, transparent); }`)
    expect(s).toContain(`${on} .wk-switch__handle { background-color: #fff; color: var(--wk-color-primary); }`)
  })

  it('iOS 26 toggle life: the knob is a bright dome, the tracks are glass channels, the knob stretches', () => {
    const s = css('components/switch.css')
    // the resting dome: contact shadow, soft cast, top specular, underside shading
    expect(s).toContain('0 3px 7px rgb(0 0 0 / 0.16)')
    expect(s).toContain('inset 0 1px 1.5px rgb(255 255 255 / 0.9)')
    // the glass channel on the OFF track, dark variant, and the glow on the ON track
    expect(s).toContain('box-shadow: inset 0 1px 1.5px rgb(0 0 0 / 0.18), inset 0 -1px 1px rgb(255 255 255 / 0.3);')
    expect(s).toContain('box-shadow: inset 0 1px 1.5px rgb(0 0 0 / 0.35), inset 0 -1px 1px rgb(255 255 255 / 0.2);')
    expect(s).toContain('inset 0 0 6px rgb(255 255 255 / 0.12)')
    // the squash-and-stretch through the travel (glass only; reduced motion clears it)
    expect(s).toContain('@keyframes wk-switch-stretch {')
    expect(s).toContain('.wk-switch--glass.wk-switch--moving:not(.wk-switch--disabled, .wk-switch--indeterminate) .wk-switch__handle {')
    expect(s).toContain('.wk-switch--glass.wk-switch--vertical.wk-switch--moving')
    expect(s).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n    \.wk-switch--glass\.wk-switch--moving \.wk-switch__handle \{ animation: none; \}/)
    // the drag pulls the bubble along the travel
    expect(s).toContain('.wk-switch--glass .wk-switch__track[data-dragging] .wk-switch__bubble.wk-glass { scale: 1.1 0.94; }')
  })

  it('the slider track is a recessed glass channel and the value bubble a glass capsule (iOS 26)', () => {
    const s = css('components/slider.css')
    expect(s).toMatch(/\.wk-slider--glass \.wk-slider__track \{[^}]*backdrop-filter: blur\(2px\) saturate\(1\.15\);[^}]*box-shadow: inset 0 1px 1\.5px rgb\(0 0 0 \/ 0\.18\), inset 0 -1px 1px rgb\(255 255 255 \/ 0\.3\);/)
    expect(s).toMatch(/\.wk-slider--glass-dark \.wk-slider__track \{[^}]*rgb\(255 255 255 \/ 0\.28\);[^}]*inset 0 1px 1\.5px rgb\(0 0 0 \/ 0\.35\)/)
    expect(s).toMatch(/\.wk-slider--glass \.wk-slider__bubble \{[^}]*backdrop-filter: blur\(14px\) saturate\(1\.25\);[^}]*inset 0 0 0 1px rgb\(255 255 255 \/ 0\.55\)/)
    expect(s).toContain('.wk-slider--glass-dark .wk-slider__bubble {')
  })

  it('an interactive tilted card settles on press through the tilt spring (pressScale)', () => {
    const tilt = readFileSync(join(__dirname, '../../../core/src/dom/tilt.ts'), 'utf8')
    expect(tilt).toContain('pressScale?: number')
    expect(tilt).toContain(`closest('button, a, input, select, textarea, label, [role="button"], [aria-disabled="true"]')`)
    const card = readFileSync(join(__dirname, '../../src/components/WCard/WCard.vue'), 'utf8')
    expect(card).toContain('pressScale: props.interactive ? 0.96 : 0')
    const reactCard = readFileSync(join(__dirname, '../../../react/src/components/WCard/WCard.tsx'), 'utf8')
    expect(reactCard).toContain('pressScale: interactive ? 0.96 : 0')
  })

  it('a slider thumb driven by keys shows the ring and the bubble like :focus-visible', () => {
    const s = css('components/slider.css')
    expect(s).not.toMatch(/__thumb:focus-visible/)
    expect(s.match(/\.wk-slider__thumb:is\(:focus-visible, \.wk-slider__thumb--keyboard\)/g)).toHaveLength(6)
  })

  it('sliding through a glass menu hides the pressed layer of the row the press began on', () => {
    expect(css('components/menu.css')).toContain(".wk-menu--glass.wk-menu--sliding .wk-menu__item:not([aria-disabled='true']):active::before { opacity: 0; }")
  })
})

describe('scenario coverage', () => {
  const pickers = { WDatePicker, WDateRangePicker, WTimePicker, WTimeInput } as const
  it.each(Object.entries(pickers))('%s declares glass and hands it to every field it wraps (local, site-wide, opt-out)', (_n, C) => {
    const own = track(mount(C as never, { props: { label: 'When', glass: 'dark' } } as never))
    const fields = own.findAllComponents(WTextField)
    expect(fields.length).toBeGreaterThan(0)
    for (const f of fields) expect(f.find('.wk-field').classes()).toContain('wk-field--glass')
    expect(own.find('.wk-glass--dark').exists()).toBe(true)
    // declared, so it is not a stray attribute on the root
    expect(own.attributes('glass')).toBeUndefined()
    const site = inProvider(true, () => h(C as never, { label: 'When' }))
    expect(site.findAll('.wk-field--glass').length).toBe(fields.length)
    const off = inProvider(true, () => h(C as never, { label: 'When', glass: false }))
    expect(off.find('.wk-field--glass').exists()).toBe(false)
  })
  it('WDialog: basic and size="full" panels are glass; the full-screen layout is opaque and its controls follow the site', async () => {
    for (const props of [{}, { size: 'full' as const }]) {
      const w = track(mount(WDialog, { props: { open: true, title: 'T', glass: true, ...props }, attachTo: document.body }))
      await nextTick()
      expect(document.body.querySelector('.wk-dialog__panel')?.classList.contains('wk-dialog__panel--glass')).toBe(true)
      w.unmount()
    }
    inProvider(true, () => h(WDialog, { open: true, title: 'T', fullscreen: true }, { default: () => 'Body', actions: () => h(WButton, { variant: 'tonal' }, () => 'Later') }))
    await nextTick()
    const panel = document.body.querySelector('.wk-dialog__panel--fullscreen')!
    expect(panel.classList.contains('wk-dialog__panel--glass')).toBe(false)
    expect(panel.querySelector(':scope > .wk-glass-layer')).toBeNull()
    expect(panel.querySelector('.wk-button--tonal')?.classList.contains('wk-button--glass')).toBe(true)
  })
  it('WButtonGroup glass is a scope for its buttons: from items and from the slot; a button\'s own prop wins; false opts out', () => {
    const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
    const g = track(mount(WButtonGroup, { props: { items, glass: 'dark', variant: 'connected' } }))
    const bs = g.findAll('.wk-button')
    expect(bs.length).toBe(2)
    for (const b of bs) expect(b.classes()).toContain('wk-button--glass')
    expect(g.find('.wk-glass--dark').exists()).toBe(true)
    const slotted = track(mount(WButtonGroup, { props: { glass: true }, slots: { default: () => [h(WButton, null, () => 'One'), h(WButton, { glass: false }, () => 'Two')] } }))
    const [one, two] = slotted.findAll('.wk-button')
    expect(one!.classes()).toContain('wk-button--glass')
    expect(two!.classes()).not.toContain('wk-button--glass')
    const off = inProvider(true, () => h(WButtonGroup, { items, glass: false }))
    expect(off.find('.wk-button--glass').exists()).toBe(false)
    // unset: the site-wide setting, as before
    const site = inProvider(true, () => h(WButtonGroup, { items }))
    expect(site.findAll('.wk-button--glass').length).toBe(2)
  })
  it('WSplitButton glass: both halves and its menu; inside a glass toolbar the halves stay plain (no glass in glass)', async () => {
    const w = track(mount(WSplitButton, { props: { items: [{ value: 'a', label: 'Save as' }], glass: true }, attachTo: document.body, global: { stubs: { transition: false } } }))
    const halves = w.findAll('.wk-button')
    expect(halves.length).toBe(2)
    for (const b of halves) expect(b.classes()).toContain('wk-button--glass')
    await halves[1]!.trigger('click')
    await nextTick()
    await nextTick()
    expect(document.body.querySelector('.wk-menu')?.classList.contains('wk-menu--glass')).toBe(true)
    const inBar = track(mount(WToolbar, { props: { glass: true, label: 't' }, slots: { default: () => h(WSplitButton, { items: [{ value: 'a', label: 'x' }], glass: true }) } }))
    expect(inBar.findAll('.wk-split-button .wk-button--glass').length).toBe(0)
  })
  it('a layer\'s surface reaches its panel, not its activator: a glass button opening a glass menu / dialog stays glass', async () => {
    const menu = inProvider(true, () => h(WMenu, { items: [{ value: 'a', label: 'A' }] }, { activator: ({ props }: { props: Record<string, unknown> }) => h(WButton, props, () => 'Open') }))
    expect(menu.find('.wk-button').classes()).toContain('wk-button--glass')
    const dialog = inProvider(true, () => h(WDialog, { open: false, title: 'T' }, { activator: ({ props }: { props: Record<string, unknown> }) => h(WButton, props, () => 'Open') }))
    expect(dialog.find('.wk-button').classes()).toContain('wk-button--glass')
    // …and an opaque menu opened from a glass toolbar does not lift its trigger out of the bar's surface
    const bar = inProvider(true, () => h(WToolbar, { label: 't' }, () => h(WMenu, { items: [{ value: 'a', label: 'A' }], glass: false }, { activator: ({ props }: { props: Record<string, unknown> }) => h(WButton, props, () => 'Open') })))
    expect(bar.find('.wk-toolbar').classes()).toContain('wk-toolbar--glass')
    expect(bar.find('.wk-button').classes()).not.toContain('wk-button--glass')
  })
  it('WTabs glass keeps the opaque bar\'s behaviour: swipeable panels (touch only), align, secondary inline icons', async () => {
    const swipe = (el: Element, from: number, to: number, pointerType = 'touch') => {
      el.dispatchEvent(new PointerEvent('pointerdown', { clientX: from, clientY: 10, pointerType, bubbles: true }))
      el.dispatchEvent(new PointerEvent('pointerup', { clientX: to, clientY: 14, pointerType, bubbles: true }))
    }
    const w = track(mount(WTabs, { props: { items: tabs, glass: true, modelValue: 'a', 'onUpdate:modelValue': (v: string | number) => w.setProps({ modelValue: v }) }, slots: { default: '<p>panel</p>' } }))
    const panel = w.find('.wk-glass-tabs__panel')
    expect(panel.classes()).toContain('wk-glass-tabs__panel--swipeable')
    swipe(panel.element, 200, 80)
    await nextTick()
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['b'])
    // a mouse drag never swipes (text selection stays possible)
    swipe(w.find('.wk-glass-tabs__panel').element, 200, 20, 'mouse')
    await nextTick()
    expect(w.emitted('update:modelValue')).toHaveLength(1)
    // off: no swipe class, no switching
    const still = track(mount(WTabs, { props: { items: tabs, glass: true, swipeable: false }, slots: { default: '<p>panel</p>' } }))
    expect(still.find('.wk-glass-tabs__panel').classes()).not.toContain('wk-glass-tabs__panel--swipeable')
    // align carries over (WTabs' default is start; a standalone WGlassTabs stays centred)
    expect(w.find('.wk-glass-tabs').classes()).toContain('wk-glass-tabs--align-start')
    const stretch = track(mount(WTabs, { props: { items: tabs, glass: true, align: 'stretch' } }))
    expect(stretch.find('.wk-glass-tabs').classes()).toContain('wk-glass-tabs--align-stretch')
    const lone = track(mount(WGlassTabs, { props: { items: tabs } }))
    expect(lone.classes().some((c) => c.startsWith('wk-glass-tabs--align'))).toBe(false)
    // secondary tabs keep their inline icons on glass
    const svg = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0Z"/></svg>'
    const iconTabs = tabs.map((t) => ({ ...t, icon: svg }))
    expect(track(mount(WTabs, { props: { items: iconTabs, glass: true } })).find('.wk-glass-tabs').classes()).toContain('wk-glass-tabs--stacked')
    expect(track(mount(WTabs, { props: { items: iconTabs, glass: true, variant: 'secondary' } })).find('.wk-glass-tabs').classes()).toContain('wk-glass-tabs--inline')
    const g = css('components/glass-tabs.css')
    expect(g).toContain('.wk-glass-tabs__panel--swipeable { touch-action: pan-y pinch-zoom; }')
    expect(g).toContain('.wk-glass-tabs--align-stretch .wk-glass-tabs__bar { inline-size: 100%; }')
  })
  it('every glass prop takes the bare attribute: its runtime type puts Boolean first (<X glass> is on, not "")', () => {
    const missing: string[] = []
    for (const [name, c] of Object.entries(lib)) {
      const def = (c as { props?: Record<string, { type?: unknown }> })?.props?.glass
      if (!def) continue
      const t = def.type
      const types = (Array.isArray(t) ? t : [t]) as Array<{ name?: string } | null>
      if (types[0]?.name !== 'Boolean') missing.push(`${name}: ${types.map((x) => x?.name ?? 'null').join('|')}`)
    }
    expect(missing).toEqual([])
    const w = track(mount(defineComponent({ components: { WToolbar }, template: '<WToolbar glass label="t" />' })))
    expect(w.find('.wk-toolbar').classes()).toContain('wk-toolbar--glass')
  })
  it('a multiline label floats from the first line to clear of the text (filled / underlined) or onto the outline', () => {
    const f = css('components/field.css').replace(/\/\*[\s\S]*?\*\//g, '')
    // the body (position: relative) is the label's containing block: the offset is from the text, not the container
    expect(f).toMatch(/\.wk-field__body \{ position: relative;/)
    expect(f).toMatch(/\.wk-field--multiline \.wk-field__label \{ inset-block-start: 4px; transform: none; \}/)
    expect(f).toMatch(/\(\.wk-field--filled, \.wk-field--underlined\)\.wk-field--multiline:is\(\.wk-field--floated[^{]*\.wk-field__label \{ transform: translateY\(-19px\) scale\(0\.75\); \}/)
    expect(f).toMatch(/\.wk-field--outlined\.wk-field--multiline:is\(\.wk-field--floated[^{]*\.wk-field__label \{ transform: translateX\(var\(--_label-x, 0px\)\) translateY\(calc\(var\(--_h-final\) \/ -2\)\) scale\(0\.75\); \}/)
    expect(f).not.toMatch(/multiline \.wk-field__label \{ inset-block-start: calc\(var\(--_row-pt\)/)
  })
})
