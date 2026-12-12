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
    expect(f).toMatch(/\.wk-field--glass\.wk-field--disabled \.wk-field__container > \.wk-glass-layer \{ opacity: 0\.7; \}/)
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
  it('vertical tabs stay opaque under the site-wide setting', () => {
    const w = inProvider(true, () => h(WTabs, { items: tabs, orientation: 'vertical' }))
    expect(w.findComponent({ name: 'WGlassTabs' }).exists()).toBe(false)
    expect(w.find('.wk-tabs--vertical').exists()).toBe(true)
  })
  it('WTabs slots reach WGlassTabs', () => {
    const w = track(mount(WTabs, { props: { items: tabs, glass: true }, slots: { 'panel-a': '<p class="pa">Alpha panel</p>' } }))
    expect(w.find('.pa').exists()).toBe(true)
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
    expect(more).toMatch(/:is\(\.wk-glass, \.wk-glass-toolbar, \.wk-search__popover--glass\) \{\s*background-color: color-mix\(in oklab, var\(--wk-color-surface\) 88%, transparent\) !important;/)
    expect(more).toMatch(/:is\(\.wk-glass\.wk-glass--dark, \.wk-search__popover--glass-dark\) \{\s*background-color: rgb\(28 28 30 \/ 0\.92\) !important;/)
  })
  it('reduced transparency makes the new glass surfaces opaque too', () => {
    const rt = block('@media (prefers-reduced-transparency: reduce)')
    for (const sel of ['.wk-field--glass :is(', '.wk-search__popover--glass {', '.wk-toolbar--glass.wk-toolbar--vibrant']) expect(rt).toContain(sel)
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

  it('an outset glass switch that is on has the white glass knob over a primary track', () => {
    const s = css('components/switch.css')
    const on = ".wk-switch--glass.wk-switch--outset.wk-switch--on:not(.wk-switch--disabled, .wk-switch--indeterminate)"
    expect(s).toContain(`${on} .wk-switch__track { background-color: var(--wk-color-primary); }`)
    expect(s).toContain(`${on} .wk-switch__handle { background-color: #fff; color: var(--wk-color-primary); }`)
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
