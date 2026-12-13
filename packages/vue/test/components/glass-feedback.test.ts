/**
 * Liquid Glass on WRangeSlider, WChip (and WChipGroup), WAlert and the snackbars (WSnackbar,
 * WSnackbarHost, WSnackbarQueue): docs/Knowledge/liquid-glass.md §18. The DOM each one renders,
 * the site-wide setting and its exceptions (surfaces, layers, scopes), and the CSS contracts that a
 * DOM test cannot see: fades that never put an opacity on an ancestor of the refraction layer, tints,
 * and the preference adaptations.
 */
import { createToastQueue, type ToastOptions } from '@wavekit/core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WAlert from '../../src/components/WAlert/WAlert.vue'
import WButton from '../../src/components/WButton/WButton.vue'
import WCard from '../../src/components/WCard/WCard.vue'
import WChip from '../../src/components/WChip/WChip.vue'
import WChipGroup from '../../src/components/WChipGroup/WChipGroup.vue'
import WGlass from '../../src/components/WGlass/WGlass.vue'
import { clearGlassMapCache } from '../../src/components/WGlass/cache.ts'
import WRangeSlider from '../../src/components/WRangeSlider/WRangeSlider.vue'
import WSlider from '../../src/components/WSlider/WSlider.vue'
import { SLIDER_KNOB, sliderLens } from '../../src/components/WSlider/glass.ts'
import WSnackbar from '../../src/components/WSnackbar/WSnackbar.vue'
import WSnackbarHost from '../../src/components/WSnackbar/WSnackbarHost.vue'
import WSnackbarQueue from '../../src/components/WSnackbar/WSnackbarQueue.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import { pointer } from '../helpers.ts'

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
  vi.restoreAllMocks()
})

/** Mounts `render()` inside `<WThemeProvider :glass>`. */
function inProvider(glass: boolean | 'light' | 'dark', render: () => ReturnType<typeof h>) {
  return track(mount(defineComponent({ setup: () => () => h(WThemeProvider, { glass }, () => render()) }), { attachTo: document.body }))
}
const layer = (el: Element | null | undefined) => el?.querySelector(':scope > .wk-glass-layer') ?? null

/** The painted parts of a glass layer that fade in place of the host (see the CSS contract tests). */
function fadesParts(sheet: string, host: string) {
  for (const part of [
    `${host} > :not(.wk-glass)`,
    `${host} > .wk-glass > .wk-glass__lens > .wk-glass__backdrop`,
    `${host} > .wk-glass:not(.wk-glass--layered)`,
    `${host} > .wk-glass.wk-glass--layered::after`,
    `${host} > .wk-glass > .wk-glass__rim`,
  ])
    expect(sheet, part).toContain(part)
}

describe('WRangeSlider glass', () => {
  function mountRange(props: Record<string, unknown> = {}) {
    const w = track(
      mount(WRangeSlider, {
        attachTo: document.body,
        props: { modelValue: [20, 80] as [number, number], label: 'Price', ...props, 'onUpdate:modelValue': (v: [number, number]) => w.setProps({ modelValue: v }) },
      }),
    )
    vi.spyOn(w.get('.wk-slider__hit').element, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 200, top: 0, height: 48, right: 200, bottom: 48, x: 0, y: 0, toJSON() {} } as DOMRect)
    return w
  }

  it('a lens in each knob (before its value bubble), the same glass as WSlider at every size', async () => {
    const w = mountRange({ glass: true })
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-slider', 'wk-slider--range', 'wk-slider--glass']))
    expect(w.classes()).not.toContain('wk-slider--glass-dark')
    const thumbs = w.findAll('[role="slider"]')
    expect(thumbs).toHaveLength(2)
    for (const t of thumbs) {
      expect(t.element.firstElementChild?.matches('.wk-slider__lens.wk-glass')).toBe(true)
      expect(t.element.lastElementChild?.matches('.wk-slider__bubble')).toBe(true)
    }
    for (const size of Object.keys(SLIDER_KNOB) as Array<keyof typeof SLIDER_KNOB>) {
      await w.setProps({ size })
      const range = w.findAllComponents(WGlass).map((g) => [g.props('bezel'), g.props('thickness')])
      const single = track(mount(WSlider, { props: { label: 'S', glass: true, size } })).getComponent(WGlass)
      expect(range).toEqual([
        [single.props('bezel'), single.props('thickness')],
        [single.props('bezel'), single.props('thickness')],
      ])
      expect(range[0]).toEqual([sliderLens(size).bezel, sliderLens(size).thickness])
    }
    const g = w.getComponent(WGlass).props()
    expect(g).toMatchObject({ as: 'span', edge: 'magnify', surface: 'convex-circle', radius: 'auto', tint: 'none', blur: 0, minScale: 0.5 })
  })

  it('dark glass adds --glass-dark; no prop follows the provider; `false` opts out', () => {
    expect(mountRange({ glass: 'dark' }).classes()).toContain('wk-slider--glass-dark')
    expect(mountRange().find('.wk-slider__lens').exists()).toBe(false)
    const on = inProvider(true, () => h(WRangeSlider, { label: 'R' }))
    expect(on.findAll('.wk-slider__lens')).toHaveLength(2)
    const off = inProvider(true, () => h(WRangeSlider, { label: 'R', glass: false }))
    expect(off.find('.wk-slider__lens').exists()).toBe(false)
  })

  it('only the knob being dragged is active (its lens swells); the root never takes --active', async () => {
    const w = mountRange({ glass: true })
    w.get('.wk-slider__hit').element.dispatchEvent(pointer('pointerdown', { clientX: 150 })) // value 75 → upper knob
    await nextTick()
    const [lo, hi] = w.findAll('[role="slider"]')
    expect(hi!.classes()).toContain('wk-slider__thumb--active')
    expect(lo!.classes()).not.toContain('wk-slider__thumb--active')
    expect(w.classes()).not.toContain('wk-slider--active')
    w.get('.wk-slider__hit').element.dispatchEvent(pointer('pointerup', { clientX: 150 }))
    await nextTick()
    expect(hi!.classes()).not.toContain('wk-slider__thumb--active')
  })

  it('keeps the keyboard and the form values', async () => {
    const w = mountRange({ glass: true, name: 'price' })
    await w.findAll('[role="slider"]')[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.props('modelValue')).toEqual([21, 80])
    expect(w.findAll('input[type="hidden"]').map((i) => (i.element as HTMLInputElement).value)).toEqual(['21', '80'])
  })

  it('CSS: the swell, its vertical form and its reduced-motion form also key off the active thumb', () => {
    const s = css('components/slider.css')
    expect(s).toContain('.wk-slider--glass .wk-slider__thumb--active .wk-slider__lens.wk-glass {\n    scale: 1;')
    expect(s).toContain('.wk-slider--glass.wk-slider--vertical .wk-slider__thumb--active .wk-slider__lens.wk-glass { scale: 1; }')
    expect(s).toContain(":is(.wk-slider--glass.wk-slider--active, .wk-slider--glass .wk-slider__thumb--active) .wk-slider__lens.wk-glass { scale: calc(1 / 1.5) calc(1 / 1.58); }")
    expect(s).toContain("[data-wk-reduced-motion='true'] :is(.wk-slider--glass.wk-slider--vertical.wk-slider--active, .wk-slider--glass.wk-slider--vertical .wk-slider__thumb--active)")
  })
})

describe('WChip glass', () => {
  it('a thin layer first in the chip, sized from the chip (bezel kept in the rim); classes and tint', async () => {
    const w = track(mount(WChip, { props: { label: 'Wi-Fi', glass: true } }))
    expect(w.classes()).toContain('wk-chip--glass')
    const l = layer(w.element)!
    expect(l).toBe(w.element.firstElementChild)
    expect(l.classList).toContain('wk-glass-layer--thin')
    const bezels: Record<string, number> = {}
    for (const size of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
      await w.setProps({ size })
      const g = w.getComponent(WGlass)
      bezels[size] = g.props('bezel') as number
      expect(g.props('thickness')).toBe(bezels[size]! * 1.5)
    }
    expect(bezels).toEqual({ xs: 7, sm: 8, md: 10, lg: 12, xl: 14 })
    await w.setProps({ glass: 'dark' })
    expect(w.classes()).toContain('wk-chip--glass-dark')
    expect(w.getComponent(WGlass).props('tint')).toBe('dark')
    await w.setProps({ glass: false })
    expect(w.find('.wk-glass').exists()).toBe(false)
    expect(w.classes()).not.toContain('wk-chip--glass')
  })

  it('every variant keeps its behaviour: filter toggles, input removes (its button above the glass)', async () => {
    const f = track(mount(WChip, { props: { variant: 'filter', label: 'F', glass: true } }))
    await f.get('.wk-chip__action').trigger('click')
    expect(f.emitted('update:selected')).toEqual([[true]])
    const i = track(mount(WChip, { props: { variant: 'input', label: 'ada', glass: true } }))
    await i.get('.wk-chip__remove').trigger('click')
    expect(i.emitted('remove')).toHaveLength(1)
    expect(i.element.firstElementChild?.matches('.wk-glass-layer')).toBe(true)
  })

  it("WChipGroup glass is a scope for its chips; a chip's own prop wins; false opts the group out", () => {
    const chips = () => [h(WChip, { variant: 'filter', value: 'a', label: 'A' }), h(WChip, { variant: 'filter', value: 'b', label: 'B', glass: false })]
    const w = track(mount(WChipGroup, { props: { glass: 'dark', label: 'G' }, slots: { default: chips } }))
    const [a, b] = w.findAll('.wk-chip')
    expect(a!.classes()).toEqual(expect.arrayContaining(['wk-chip--glass', 'wk-chip--glass-dark']))
    expect(b!.classes()).not.toContain('wk-chip--glass')
    const off = inProvider(true, () => h(WChipGroup, { glass: false, label: 'G' }, () => [h(WChip, { label: 'A' })]))
    expect(off.find('.wk-chip--glass').exists()).toBe(false)
    const site = inProvider(true, () => h(WChipGroup, { label: 'G' }, () => [h(WChip, { label: 'A' })]))
    expect(site.find('.wk-chip--glass').exists()).toBe(true)
  })

  it('on a glass card a chip follows the surface rule: plain, unless it has its own prop', () => {
    const w = inProvider(true, () => h(WCard, null, () => [h(WChip, { label: 'Plain' }), h(WChip, { label: 'Own', glass: true })]))
    const [plain, own] = w.findAll('.wk-chip')
    expect(plain!.classes()).not.toContain('wk-chip--glass')
    expect(own!.classes()).toContain('wk-chip--glass')
  })

  it('CSS: no background, shadow or opacity on the chip; tints for selected and coloured chips; outline over the glass', () => {
    const s = css('components/chip.css')
    expect(s).toMatch(/\.wk-chip--glass \{\s*--_border: transparent;\s*isolation: isolate;\s*background-color: transparent;\s*box-shadow: none;\s*outline: 1px solid var\(--_border\);\s*outline-offset: -1px;/)
    expect(s).toContain('.wk-chip--glass.wk-chip--selected:not(.wk-chip--disabled) > .wk-glass-layer { --_wash: color-mix(in oklab, var(--_bg) 78%, transparent); }')
    // Coloured text beats the coloured filter chip's own (4 classes deep): same weight, later.
    expect(s).toContain('.wk-chip.wk-chip--glass.wk-chip--colored:not(.wk-chip--selected) { --_fg: var(--_on-container); }')
    expect(s.indexOf('.wk-chip.wk-chip--glass.wk-chip--colored:not(.wk-chip--selected)')).toBeGreaterThan(s.indexOf('.wk-chip--colored.wk-chip--filter:not(.wk-chip--selected)'))
    // Disabled glass is never an opacity on the chip (the refraction would stop).
    expect(s).toMatch(/\.wk-chip\.wk-chip--glass\.wk-chip--disabled \{\s*opacity: 1;/)
    expect(s).toContain('.wk-chip--glass.wk-chip--disabled > .wk-glass-layer { opacity: 0.7; }')
  })

  it('CSS: a scrolling row of glass chips drops its mask (a mask is a backdrop root)', () => {
    expect(css('components/chip-group.css')).toContain('.wk-chip-group--scroll:has(> .wk-chip--glass) { -webkit-mask: none; mask: none; }')
  })
})

describe('WAlert glass', () => {
  it('a regular layer first in the alert, sized for dense; classes; dark tint', async () => {
    const w = track(mount(WAlert, { props: { text: 'Saved', glass: true } }))
    const alert = () => w.get('.wk-alert')
    expect(alert().classes()).toContain('wk-alert--glass')
    const l = layer(alert().element)!
    expect(l).toBe(alert().element.firstElementChild)
    expect(l.classList).toContain('wk-glass-layer--regular')
    expect(w.getComponent(WGlass).props()).toMatchObject({ bezel: 14, thickness: 22, radius: 'auto', tint: 'light' })
    await w.setProps({ dense: true, glass: 'dark' })
    expect(w.getComponent(WGlass).props()).toMatchObject({ bezel: 12, thickness: 18, tint: 'dark' })
    expect(alert().classes()).toContain('wk-alert--glass-dark')
    // Still the live region it was (the layer adds no text to announce).
    expect(alert().attributes('role')).toBe('status')
    expect(alert().text()).toBe('Saved')
  })

  it('follows the provider, opts out with false; its action buttons stay plain (no glass on glass)', () => {
    const w = inProvider(true, () =>
      h(WAlert, { text: 'Update' }, { actions: () => [h(WButton, { variant: 'text' }, () => 'Later'), h(WButton, { glass: true }, () => 'Own')] }),
    )
    expect(w.find('.wk-alert').classes()).toContain('wk-alert--glass')
    const [later, own] = w.findAll('.wk-button')
    expect(later!.classes()).not.toContain('wk-button--glass')
    expect(own!.classes()).toContain('wk-button--glass')
    const off = inProvider(true, () => h(WAlert, { text: 'x', glass: false }))
    expect(off.find('.wk-glass').exists()).toBe(false)
  })

  it('CSS: tints per variant, the layer over the border box, an outline for outlined', () => {
    const s = css('components/alert.css')
    expect(s).toContain('.wk-alert--glass > .wk-glass-layer.wk-glass { inset: -1px; }')
    expect(s).toContain('.wk-alert--glass.wk-alert--tonal > .wk-glass-layer { --_wash: color-mix(in oklab, var(--_container) 72%, transparent); }')
    expect(s).toContain('.wk-alert--glass.wk-alert--filled > .wk-glass-layer { --_wash: color-mix(in oklab, var(--_c) 80%, transparent); }')
    expect(s).toContain('.wk-alert--glass.wk-alert--outlined { outline: 1px solid var(--_c); outline-offset: -1px; }')
    // Dark glass: plain text / outlined action buttons take its white (the theme colour is lost on it).
    expect(s).toContain('.wk-alert--glass-dark:is(.wk-alert--tonal, .wk-alert--outlined) .wk-alert__actions :is(.wk-button--text, .wk-button--outlined) { --_fg: #fff; }')
  })

  it('CSS: it opens and closes through its painted parts, never as a whole (no refraction lost)', () => {
    const s = css('components/alert.css')
    expect(s).toContain('.wk-alert--glass:is(.wk-alert-enter-from, .wk-alert-leave-to) { opacity: 1; }')
    fadesParts(s, '.wk-alert--glass:is(.wk-alert-enter-from, .wk-alert-leave-to)')
    fadesParts(s, '.wk-alert--glass.wk-alert-enter-active')
    fadesParts(s, '.wk-alert--glass.wk-alert-leave-active')
    expect(s).toContain('.wk-alert--glass:is(.wk-alert-enter-from, .wk-alert-leave-to) > .wk-glass > .wk-glass__rim { filter: opacity(0); }')
    // Never the glass layer as a whole: an opacity on it would be one on an ancestor of its refraction layer.
    expect(s).not.toMatch(/wk-alert--glass[^{]*> \.wk-glass-layer[^{]*\{[^}]*opacity/)
  })
})

describe('snackbar glass', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('WSnackbarHost: a regular layer first in each message, and the glass classes', async () => {
    const queue = createToastQueue({ maxVisible: 2 })
    track(mount(WSnackbarHost, { props: { queue, glass: true }, attachTo: document.body }))
    queue.show({ message: 'Saved' })
    queue.show({ message: 'Failed', politeness: 'assertive' })
    await nextTick()
    const items = [...document.querySelectorAll<HTMLElement>('.wk-snackbar')]
    expect(items).toHaveLength(2)
    for (const el of items) {
      expect(el.classList).toContain('wk-snackbar--glass')
      expect(el.firstElementChild?.matches('.wk-glass-layer.wk-glass-layer--regular')).toBe(true)
    }
    expect(document.querySelector('[role="alert"] .wk-snackbar')!.classList).toContain('wk-snackbar--error')
    // The live regions announce the message, not the glass.
    expect(document.querySelector('[role="status"]')!.textContent!.trim()).toBe('Saved')
  })

  it('a floating layer: inside a glass card it still follows the site-wide setting; false opts out', async () => {
    const queue = createToastQueue()
    inProvider(true, () => h(WCard, null, () => [h(WSnackbarHost, { queue })]))
    queue.show({ message: 'Hello' })
    await nextTick()
    expect(document.querySelector('.wk-snackbar')!.classList).toContain('wk-snackbar--glass')
    document.body.innerHTML = ''
    const q2 = createToastQueue()
    inProvider(true, () => h(WSnackbarHost, { queue: q2, glass: false }))
    q2.show({ message: 'Plain' })
    await nextTick()
    expect(document.querySelector('.wk-snackbar')!.classList).not.toContain('wk-snackbar--glass')
  })

  it('WSnackbar and WSnackbarQueue hand `glass` to their host (dark too)', async () => {
    const open = ref(true)
    track(mount(() => h(WSnackbar, { modelValue: open.value, text: 'Draft saved', glass: 'dark', queue: createToastQueue() }), { attachTo: document.body }))
    await nextTick()
    await nextTick()
    expect(document.querySelector('.wk-snackbar')!.classList).toContain('wk-snackbar--glass-dark')
    document.body.innerHTML = ''
    const messages = ref<Array<string | ToastOptions>>(['One'])
    track(mount(() => h(WSnackbarQueue, { modelValue: messages.value, 'onUpdate:modelValue': (v: Array<string | ToastOptions>) => (messages.value = v), glass: true }), { attachTo: document.body }))
    await nextTick()
    await nextTick()
    expect(document.querySelector('.wk-snackbar')!.classList).toContain('wk-snackbar--glass')
  })

  it('CSS: a capsule whose buttons are concentric with it; no background, shadow or accent bar', () => {
    const s = css('components/snackbar-host.css')
    expect(s).toMatch(/\.wk-snackbar--glass \{\s*position: relative;\s*isolation: isolate;\s*padding-inline: 20px 4px;\s*border-radius: 24px;\s*background-color: transparent;\s*box-shadow: none;/)
    expect(s).toContain('.wk-snackbar--glass:not(:has(> button)) { padding-inline-end: 12px; }')
    expect(s).toContain('.wk-snackbar--glass.wk-snackbar--error { border-inline-start: 0;')
  })

  it('CSS: enter, leave and the swipe fade go to the painted parts; the message itself stays opaque', () => {
    const s = css('components/snackbar-host.css')
    expect(s).toContain('.wk-snackbar.wk-snackbar--glass { opacity: 1; }')
    fadesParts(s, '.wk-snackbar--glass')
    fadesParts(s, '.wk-snackbar--glass:is(.wk-snackbar-enter-from, .wk-snackbar-leave-to)')
    fadesParts(s, '.wk-snackbar--glass.wk-snackbar-enter-active')
    fadesParts(s, '.wk-snackbar--glass.wk-snackbar-leave-active')
    fadesParts(s, '.wk-snackbar--glass.wk-snackbar--dragging')
    expect(s).toContain('.wk-snackbar--glass > .wk-glass > .wk-glass__rim {\n    filter: opacity(var(--_o, 1));')
  })

  it('CSS: a message closed without a swipe leaves downward (the exit offset has a fallback)', () => {
    // `var(--_exit-x)` unset made the whole transform invalid at computed-value time: no movement.
    expect(css('components/snackbar-host.css')).toContain('.wk-snackbar-leave-to { opacity: 0; transform: translate3d(var(--_exit-x, 0), 8px, 0); }')
  })
})

describe('preferences', () => {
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
  const tinted = [
    '.wk-chip--glass.wk-chip--selected:not(.wk-chip--disabled) > .wk-glass-layer',
    '.wk-alert--glass.wk-alert--tonal:not(.wk-alert--glass-dark) > .wk-glass-layer',
    '.wk-alert--glass.wk-alert--filled > .wk-glass-layer',
    '.wk-snackbar--glass.wk-snackbar--error:not(.wk-snackbar--glass-dark) > .wk-glass-layer',
  ]
  it('reduced transparency: tinted glass becomes the solid colour its text was chosen for', () => {
    const rt = block('@media (prefers-reduced-transparency: reduce)')
    for (const sel of tinted) expect(rt).toMatch(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{\\s*background-color: [^;]+ !important;`))
  })
  it('more contrast: tinted glass keeps its tint, opaque', () => {
    const more = block('@media (prefers-contrast: more)')
    for (const sel of tinted) expect(more).toMatch(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{\\s*--_wash: [^;]+ !important;`))
  })
  it('forced colours: one edge, not a second one 1 px inside it', () => {
    const fc = block('@media (forced-colors: active)')
    expect(fc).toMatch(/:is\(\.wk-chip--glass, \.wk-alert--glass, \.wk-snackbar--glass\) > \.wk-glass-layer \{\s*border: 0;/)
  })
  it('forced colours: glass text is named in system colours (white / on-colour text was chosen for a tint that is gone)', () => {
    const fc = block('@media (forced-colors: active)')
    // As heavy as the glass colour rules they replace (preferences.css comes later in the same layer).
    expect(fc).toMatch(/\.wk-alert\.wk-alert--glass,\s*\.wk-alert\.wk-alert--glass \.wk-alert__icon,\s*\.wk-snackbar\.wk-snackbar--glass \{\s*color: CanvasText;/)
    expect(fc).toMatch(/\.wk-snackbar\.wk-snackbar--glass :is\(\.wk-snackbar__action, \.wk-snackbar__close\),\s*\.wk-chip\.wk-chip--glass:not\(\.wk-chip--disabled\) \{\s*color: ButtonText;/)
    expect(fc).toMatch(/\.wk-chip\.wk-chip--glass\.wk-chip--disabled \{\s*color: GrayText;/)
    expect(fc).toMatch(/\.wk-alert\.wk-alert--glass-dark \.wk-alert__actions :is\(\.wk-button--text, \.wk-button--outlined\) \{\s*--_fg: ButtonText;/)
  })
})
