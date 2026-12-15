/**
 * Liquid Glass on WNavigationBar, WNavigationRail, WPopover and WTooltip: the DOM each renders, the
 * site-wide setting and its exceptions (surfaces, floating layers, opt-outs), the components built on
 * WPopover keeping their own surface (no glass panel inside another), and the CSS contracts a DOM
 * test cannot see: fades that never put an opacity on an ancestor of the refraction layer, hosts that
 * neither scroll nor clip their glass, dark glass colours.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import WButton from '../../src/components/WButton/WButton.vue'
import WCard from '../../src/components/WCard/WCard.vue'
import { clearGlassMapCache } from '../../src/components/WGlass/cache.ts'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WNavigationBar from '../../src/components/WNavigationBar/WNavigationBar.vue'
import WNavigationRail from '../../src/components/WNavigationRail/WNavigationRail.vue'
import WPopover from '../../src/components/WPopover/WPopover.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WTooltip from '../../src/components/WTooltip/WTooltip.vue'

const styles = join(__dirname, '../../../core/src/styles')
const css = (name: string) => readFileSync(join(styles, name), 'utf8')
const src = join(__dirname, '../../src/components')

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
const items = [
  { value: 'home', label: 'Home' },
  { value: 'inbox', label: 'Inbox' },
  { value: 'profile', label: 'Profile' },
]

describe('WNavigationBar and WNavigationRail glass', () => {
  it.each([
    ['WNavigationBar', WNavigationBar, 'wk-nav-bar'],
    ['WNavigationRail', WNavigationRail, 'wk-nav-rail'],
  ] as const)('%s: a clear layer first in the nav (iOS 26: the content glows through), decorative; classes; dark tint; off by default', (_n, C, block) => {
    const w = track(mount(C, { props: { items, modelValue: 'home', glass: true } }))
    const nav = w.get('nav').element
    expect(nav.classList).toContain(`${block}--glass`)
    expect(nav.classList).not.toContain(`${block}--glass-dark`)
    const l = layer(nav)
    expect(nav.firstElementChild).toBe(l)
    expect([...l!.classList]).toEqual(expect.arrayContaining(['wk-glass-layer', 'wk-glass-layer--clear', 'wk-glass--light']))
    expect(l!.textContent).toBe('')
    // the destinations are untouched: still the nav's buttons, the active one current
    expect(w.findAll('.wk-nav-item')).toHaveLength(3)
    expect(w.get('[aria-current="page"]').text()).toContain('Home')

    const d = track(mount(C, { props: { items, glass: 'dark' } }))
    expect(d.get('nav').classes()).toEqual(expect.arrayContaining([`${block}--glass`, `${block}--glass-dark`]))
    expect(layer(d.get('nav').element)!.classList).toContain('wk-glass--dark')

    const plain = track(mount(C, { props: { items } }))
    expect(plain.get('nav').classes()).not.toContain(`${block}--glass`)
    expect(plain.find('.wk-glass-layer').exists()).toBe(false)
  })

  it.each([
    ['WNavigationBar', WNavigationBar, 'wk-nav-bar'],
    ['WNavigationRail', WNavigationRail, 'wk-nav-rail'],
  ] as const)('%s follows the site-wide setting; false opts out; inside a glass card it is content (plain)', (_n, C, block) => {
    expect(inProvider(true, () => h(C, { items })).get('nav').classes()).toContain(`${block}--glass`)
    expect(inProvider('dark', () => h(C, { items })).get('nav').classes()).toContain(`${block}--glass-dark`)
    expect(inProvider(true, () => h(C, { items, glass: false })).get('nav').classes()).not.toContain(`${block}--glass`)
    expect(inProvider(true, () => h(WCard, null, () => h(C, { items }))).get('nav').classes()).not.toContain(`${block}--glass`)
  })

  it('a surface: header controls take the glass prop (their own iOS 26 glass over the panel); plain without it', () => {
    // The no-glass-on-glass rule is for *panels* (popover, menu, alert, field). Controls mounted on
    // a glass nav surface are their own glass, as the system's sidebar carries its own glass bar
    // buttons and FAB — the user's direction; the panel's layer does not flatten them.
    const w = inProvider(true, () => h(WNavigationRail, { items }, { header: () => h(WButton, { icon: true, 'aria-label': 'Menu' }, () => 'M') }))
    expect(w.get('.wk-nav-rail').classes()).toContain('wk-nav-rail--glass')
    expect(w.get('.wk-nav-rail__header .wk-button').classes()).not.toContain('wk-button--glass') // default stays plain
    const g = inProvider(true, () => h(WNavigationRail, { items }, { header: () => h(WButton, { icon: true, glass: true, 'aria-label': 'Menu' }, () => 'M') }))
    expect(g.get('.wk-nav-rail__header .wk-button').classes()).toContain('wk-button--glass') // explicit glass wins
  })

  it('CSS: the bar is a floating capsule; the hidden bar clears the gap; idle items take the content colour', () => {
    const s = css('components/navigation-bar.css')
    expect(s).toMatch(/\.wk-nav-bar--glass \{[^}]*border-radius: var\(--wk-radius-full\);[^}]*background-color: transparent;/)
    expect(s).toContain('inset-block-end: calc(12px + env(safe-area-inset-bottom, 0px));')
    expect(s).toContain('.wk-nav-bar--glass.wk-nav-bar--hidden { transform: translate3d(0, calc(100% + 36px + env(safe-area-inset-bottom, 0px)), 0); }')
    const n = css('components/nav-item.css')
    expect(n).toContain(':is(.wk-nav-bar--glass, .wk-nav-rail--glass, .wk-nav-drawer--glass) .wk-nav-item:not(.wk-nav-item--active) { color: var(--wk-color-on-surface); }')
    expect(n).toContain(':is(.wk-nav-bar--glass-dark, .wk-nav-rail--glass-dark, .wk-nav-drawer--glass-dark) .wk-nav-lens { background-color: rgb(255 255 255 / 0.22); }')
  })

  it('CSS: the glass rail neither scrolls nor clips (it would carry the layer away); its destinations scroll', () => {
    const s = css('components/navigation-rail.css')
    expect(s).toMatch(/\.wk-nav-rail--glass \{[^}]*background-color: transparent;[^}]*overflow: visible;/)
    expect(s).toMatch(/\.wk-nav-rail--glass \.wk-nav-rail__items \{[^}]*min-block-size: 0;[^}]*overflow: hidden auto;/)
    // centring still applies (the negative margin that makes room for focus rings must not undo it)
    expect(s).toContain('.wk-nav-rail--glass.wk-nav-rail--center .wk-nav-rail__items { margin-block: auto; }')
  })

  it('§35: the glass choreography is isolated — the default Material rail is untouched by it', () => {
    const s = css('components/navigation-rail.css')
    const n = css('components/nav-item.css')
    // the default rail: the original width-only transition, the original expanded rules, the
    // original centred header/footer and the 80 px destinations — no glass motion, no insets
    expect(s).toContain('transition: inline-size var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial);')
    expect(s).toContain('.wk-nav-rail--expanded { inline-size: 240px; align-items: stretch; padding-inline: 12px; }')
    expect(s).toContain('.wk-nav-rail--expanded .wk-nav-rail__header { align-items: flex-start; padding-inline-start: 8px; }')
    expect(s).toContain('.wk-nav-rail__footer { margin-block-start: auto; display: flex; flex-direction: column; align-items: center; }')
    expect(n).toContain('.wk-nav-item--rail { padding-block: 4px 8px; inline-size: 80px; }')
    // the default indicator has no glass transition, and the base pill sits by the parent's alignment
    const indBlock = n.match(/\.wk-nav-item__indicator \{[^}]*\}/)![0]
    expect(indBlock).not.toContain('transition')
    // no base (non-glass) pill-placement rule: a base line starting with `.wk-nav-item--rail .wk-nav-item__indicator`
    expect(n).not.toMatch(/^  \.wk-nav-item--rail \.wk-nav-item__indicator \{/m)
    // every glass-only behaviour is scoped to a glass class
    expect(s).toMatch(/\.wk-nav-rail--glass \{[^}]*transition:\s*inline-size var\(--wk-spring-default-spatial-duration\) var\(--wk-spring-default-spatial\),\s*padding-inline var\(--wk-spring-default-spatial-duration\) var\(--wk-spring-default-spatial\);/s)
    // the header glides 28 → 8 px on its own transition (the approved req-47 mechanism); the FAB's
    // exactness is a container-driven margin (rides the header's content box, no stolen transition)
    expect(s).toMatch(/\.wk-nav-rail--glass :is\(\.wk-nav-rail__header, \.wk-nav-rail__footer\) \{\s*align-self: stretch;\s*align-items: flex-start;\s*padding-inline-start: 28px;/)
    expect(s).toContain('.wk-nav-rail--glass.wk-nav-rail--wide :is(.wk-nav-rail__header, .wk-nav-rail__footer) { padding-inline-start: 8px; }')
    expect(s).toContain('.wk-nav-rail--glass :is(.wk-nav-rail__header, .wk-nav-rail__footer) .wk-fab { margin-inline-start: calc((100% - 208px) / 17.5); }')
    expect(n).toMatch(/:is\(\.wk-nav-bar--glass, \.wk-nav-rail--glass, \.wk-nav-drawer--glass\) \.wk-nav-item__indicator \{[^}]*transition:/s)
    expect(n).toContain('.wk-nav-rail--glass .wk-nav-item--rail { align-self: stretch; inline-size: auto; }')
    expect(n).toContain('.wk-nav-rail--glass .wk-nav-item--rail .wk-nav-item__indicator {')
    expect(n).toMatch(/@supports \(interpolate-size: allow-keywords\) \{\s*:is\(\.wk-nav-bar--glass, \.wk-nav-rail--glass, \.wk-nav-drawer--glass\) \.wk-nav-label-enter-active,/)
    // and the component skips the two-phase delays without glass
    const rail = readFileSync(join(src, 'WNavigationRail/WNavigationRail.vue'), 'utf8')
    expect(rail).toContain('if (!glassTint.value || reduced || wide.value === v)')
    expect(rail).toMatch(/watch\(glassTint, \(g\) => \{/)
    // the inline label cross-fade runs on glass only
    const item = readFileSync(join(src, 'WNavItem/WNavItem.vue'), 'utf8')
    expect(item).toContain(`:name="glass ? 'wk-nav-label' : 'wk-nav-none'"`)
  })

  it('§36: hover, press, focus and disabled on glass are the glass tabs\u2019 treatments — never a state layer', () => {
    const n = css('components/nav-item.css')
    const G = ':is(.wk-nav-bar--glass, .wk-nav-rail--glass, .wk-nav-drawer--glass)'
    // hover and press dim the CONTENT (the tabs\u2019 face, 0.72 / 0.56) \u2014 the boxy white wash is gone
    expect(n).not.toContain(`${G} .wk-nav-item__indicator::after { background-color: #fff; }`)
    expect(n).toMatch(new RegExp(`${G.replace(/([()])/g, '\\$1')} \\.wk-nav-item__indicator \\{[\\s\\S]*?opacity var\\(--wk-duration-short2\\) var\\(--wk-ease-standard\\);`))
    expect(n).toContain(`${G} .wk-nav-item:not([aria-disabled='true'], .wk-nav-item--active):hover :is(.wk-nav-item__indicator, .wk-nav-item__label) { opacity: 0.72; }`)
    expect(n).toContain(`${G} .wk-nav-item:not([aria-disabled='true'], .wk-nav-item--active):active :is(.wk-nav-item__indicator, .wk-nav-item__label) { opacity: 0.56; }`)
    expect(n).toMatch(/@media \(hover: hover\) \{\s*[^}]*opacity: 0\.72/)
    // the dim excludes the selected destination (the tabs\u2019 selected tab is excluded too)
    expect(n).toContain(".wk-nav-item:not([aria-disabled='true'], .wk-nav-item--active):hover")
    // focus hugs the destination: inset on the item\u2019s own capsule, the indicator ring is Material-only
    expect(n).toContain(`${G} .wk-nav-item { position: relative; border-radius: var(--wk-radius-full); }`)
    expect(n).toContain(`${G} .wk-nav-item:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: calc(var(--wk-focus-ring-width) * -1); }`)
    expect(n).toContain(`${G} .wk-nav-item:focus-visible .wk-nav-item__indicator { outline: none; }`)
    // disabled reads as the tabs\u2019 (dimmed, not forbidden)
    expect(n).toContain(`${G} .wk-nav-item[aria-disabled='true'] { cursor: default; }`)
    // the bar flexes under a touch press (the tabs\u2019 frame), reduced motion keeps it still
    const bar = css('components/navigation-bar.css')
    expect(bar).toContain('.wk-nav-bar--glass.wk-nav-bar--pressed { transform: scale(1.04); transition-duration: 314ms; transition-timing-function: var(--wk-ease-standard); }')
    expect(bar).toContain('@media (prefers-reduced-motion: reduce) { .wk-nav-bar--glass.wk-nav-bar--pressed { transform: none; } }')
    expect(bar).toContain("[data-wk-reduced-motion='true'] .wk-nav-bar--glass.wk-nav-bar--pressed { transform: none; }")
    // the bar\u2019s pressed class is driven by a non-mouse pointerdown and cleared on release
    const barVue = readFileSync(join(src, 'WNavigationBar/WNavigationBar.vue'), 'utf8')
    expect(barVue).toContain("if (e.pointerType !== 'mouse' && glassTint.value) pressed.value = true")
    expect(barVue).toContain("'wk-nav-bar--pressed': pressed")
    // draggable (the tabs\u2019 prop, default on): off adds --no-drag, which also frees touch-action,
    // and useNavLens refuses the drag
    const rail = readFileSync(join(src, 'WNavigationRail/WNavigationRail.vue'), 'utf8')
    const drawer = readFileSync(join(src, 'WNavigationDrawer/WNavigationDrawer.vue'), 'utf8')
    expect(barVue).toContain('draggable?: boolean')
    expect(rail).toContain('draggable?: boolean')
    expect(drawer).toContain('draggable?: boolean')
    expect(rail).toContain("'wk-nav-rail--no-drag': glassTint && !props.draggable")
    expect(barVue).toContain("'wk-nav-bar--no-drag': glassTint && !props.draggable")
    expect(drawer).toContain("'wk-nav-drawer--no-drag': glassTint && !props.draggable")
    const lens = readFileSync(join(__dirname, '../../src/composables/useNavLens.ts'), 'utf8')
    expect(lens).toContain('if (draggable && !draggable()) return')
    expect(lens).toContain('draggable?: () => boolean')
  })

  it('§36: draggable=false keeps the taps and drops the drag — the bubble stays put under a swipe', async () => {
    const rect = (x: number, y: number, width: number, height: number) => ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => null })
    const pe = (type: string, y: number, id: number) => {
      const e = new Event(type, { bubbles: true }) as PointerEvent
      Object.defineProperty(e, 'pointerId', { value: id })
      Object.defineProperty(e, 'pointerType', { value: 'touch' })
      Object.defineProperty(e, 'button', { value: 0 })
      Object.defineProperty(e, 'clientY', { value: y })
      Object.defineProperty(e, 'clientX', { value: 50 })
      return e
    }
    const gesture = async (draggable: boolean) => {
      const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.classList.contains('wk-nav-item')) {
          const i = [...(this.parentElement?.querySelectorAll('.wk-nav-item') ?? [])].indexOf(this)
          return rect(0, i * 116, 96, 64) as DOMRect
        }
        if (this.classList.contains('wk-nav-rail__items')) return rect(0, 0, 96, 300) as DOMRect
        if (this.classList.contains('wk-nav-lens')) {
          const t = Number(this.style.transform.match(/,\s*([-\d.]+)px/)?.[1] ?? 0)
          return rect(0, t, 96, 32) as DOMRect
        }
        return rect(0, 0, 0, 0) as DOMRect
      })
      const w = track(mount(WNavigationRail, { props: { items, modelValue: 'home', glass: true, draggable }, attachTo: document.body }))
      await nextTick()
      const nav = w.get('nav').element
      const wasNoDrag = nav.classList.contains('wk-nav-rail--no-drag')
      const active = w.get('[aria-current="page"]').element as HTMLElement
      active.dispatchEvent(pe('pointerdown', 20, 1))
      window.dispatchEvent(pe('pointermove', 100, 1))
      window.dispatchEvent(pe('pointermove', 300, 1))
      window.dispatchEvent(pe('pointerup', 300, 1))
      await nextTick()
      spy.mockRestore()
      const selected = w.emitted('update:modelValue')?.at(-1)
      w.unmount()
      return { wasNoDrag, selected }
    }
    // draggable=false: the class flips, the gesture is not a drag, and the tap-select still fires
    const off = await gesture(false)
    expect(off.wasNoDrag).toBe(true)
    expect(off.selected).toBeUndefined()
    // draggable (the default): the same gesture drags and selects the destination under the bubble
    const on = await gesture(true)
    expect(on.wasNoDrag).toBe(false)
    expect(on.selected).toEqual(['profile'])
  })

  it('§35: without glass the rail expands at once — no phase delays, no glass classes pending', async () => {
    const w = track(mount(WNavigationRail, { props: { items, modelValue: 'home' } }))
    await w.setProps({ expanded: true })
    const nav = w.get('nav').element
    // the Material rail applies the expanded layout immediately (the glass choreography is skipped)
    expect(nav.classList).toContain('wk-nav-rail--expanded')
    expect(nav.classList).toContain('wk-nav-rail--wide')
    expect(nav.classList).not.toContain('wk-nav-rail--glass')
    await w.setProps({ expanded: false })
    expect(w.get('nav').element.classList).not.toContain('wk-nav-rail--expanded')
    expect(w.get('nav').element.classList).not.toContain('wk-nav-rail--wide')
  })

  it('§34: the morph is continuous — padding, header/footer glide and the pill all ride the panel spring (glass)', () => {
    const s = css('components/navigation-rail.css')
    // the width and the content are two phases: --wide (panel) and --expanded (content) are driven apart
    expect(s).toMatch(/\.wk-nav-rail--wide \{ inline-size: 240px; padding-inline: 12px; \}/)
    // the bubble is draggable: presses on the active destination are gesture, not scroll
    const n = css('components/nav-item.css')
    expect(n).toContain(':is(.wk-nav-bar--glass:not(.wk-nav-bar--no-drag), .wk-nav-rail--glass:not(.wk-nav-rail--no-drag), .wk-nav-drawer--glass:not(.wk-nav-drawer--no-drag)) .wk-nav-item--active { touch-action: pinch-zoom; }')
  })

  it('§33: the bubble drags — release over another destination selects it and the click is suppressed', async () => {
    // happy-dom has no layout: stub the geometry the drag reads (three stacked destinations)
    const rect = (x: number, y: number, width: number, height: number) => ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => null })
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('wk-nav-item')) {
        const i = [...(this.parentElement?.querySelectorAll('.wk-nav-item') ?? [])].indexOf(this)
        return rect(0, i * 116, 96, 64) as DOMRect
      }
      if (this.classList.contains('wk-nav-rail__items')) return rect(0, 0, 96, 300) as DOMRect
      if (this.classList.contains('wk-nav-lens')) {
        const t = Number(this.style.transform.match(/,\s*([-\d.]+)px/)?.[1] ?? 0)
        return rect(0, t, 96, 32) as DOMRect
      }
      return rect(0, 0, 0, 0) as DOMRect
    })
    const w = track(mount(WNavigationRail, { props: { items, modelValue: 'home', glass: true }, attachTo: document.body }))
    await nextTick()
    const active = w.get('[aria-current="page"]').element as HTMLElement
    // a press on the active destination that moves past the slop is a drag
    const pe = (type: string, y: number) => {
      const e = new Event(type, { bubbles: true }) as PointerEvent
      Object.defineProperty(e, 'pointerId', { value: 1 })
      Object.defineProperty(e, 'pointerType', { value: 'touch' })
      Object.defineProperty(e, 'button', { value: 0 })
      Object.defineProperty(e, 'clientY', { value: y })
      Object.defineProperty(e, 'clientX', { value: 50 })
      return e
    }
    active.dispatchEvent(pe('pointerdown', 20))
    window.dispatchEvent(pe('pointermove', 100))
    window.dispatchEvent(pe('pointermove', 300))
    window.dispatchEvent(pe('pointerup', 300))
    await nextTick()
    spy.mockRestore()
    // the last destination (Profile) sits nearest the release point
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['profile'])
    // and the click the release would have fired on the drag's origin is suppressed (no reselect)
    expect(w.emitted('reselect')).toBeUndefined()
  })

  it('§34: the rail morphs in two phases — the panel widens first and the content follows; collapsing reverses', async () => {
    vi.useFakeTimers()
    try {
      const w = track(mount(WNavigationRail, { props: { items, modelValue: 'home', glass: true } }))
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--wide')
      await w.setProps({ expanded: true })
      // the panel widens at once; the content (inline labels, full-width pills) follows after the delay
      expect(w.get('nav').classes()).toContain('wk-nav-rail--wide')
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--expanded')
      await vi.advanceTimersByTime(300)
      expect(w.get('nav').classes()).toContain('wk-nav-rail--expanded')
      // collapsing narrows the content first, then the panel
      await w.setProps({ expanded: false })
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--expanded')
      expect(w.get('nav').classes()).toContain('wk-nav-rail--wide')
      await vi.advanceTimersByTime(300)
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--wide')
    } finally {
      vi.useRealTimers()
    }
  })
})

  it.each([
    ['WNavigationDrawer (standard)', () => h(WNavigationDrawer, { items, modelValue: 'home', modal: false, glass: true })],
    ['WNavigationDrawer (modal)', () => h(WNavigationDrawer, { items, modelValue: 'home', modal: true, open: true, glass: true, teleport: false })],
  ])('%s: a clear layer first in the panel, decorative; the travelling lens inside the items; classes', (_n, render) => {
    const w = track(mount(defineComponent({ setup: () => () => h(WThemeProvider, { glass: true }, () => render()) }), { attachTo: document.body }))
    const drawer = w.get('.wk-nav-drawer').element
    expect(drawer.classList).toContain('wk-nav-drawer--glass')
    const panel = drawer.classList.contains('wk-nav-drawer--modal') ? w.get('.wk-nav-drawer__panel').element : drawer
    const l = layer(panel)
    expect(panel.firstElementChild).toBe(l)
    expect([...l!.classList]).toEqual(expect.arrayContaining(['wk-glass-layer', 'wk-glass-layer--clear', 'wk-glass--light']))
    expect(l!.textContent).toBe('')
    // the destinations are untouched; the lens is present and unready (no transition from 0/0)
    expect(w.findAll('.wk-nav-item')).toHaveLength(3)
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
    expect(w.get('.wk-nav-lens').classes()).not.toContain('wk-nav-lens--ready')
  })

  it('the dark glass drawer flips the content; off glass there is no layer and no lens', () => {
    const d = track(mount(WNavigationDrawer, { props: { items, modelValue: 'home', modal: false, glass: 'dark' }, attachTo: document.body }))
    expect(d.get('.wk-nav-drawer').classes()).toContain('wk-nav-drawer--glass-dark')
    expect(layer(d.get('.wk-nav-drawer').element)!.classList).toContain('wk-glass--dark')
    const plain = track(mount(WNavigationDrawer, { props: { items, modelValue: 'home', modal: false } }))
    expect(plain.get('.wk-nav-drawer').classes()).not.toContain('wk-nav-drawer--glass')
    expect(plain.find('.wk-glass-layer').exists()).toBe(false)
    expect(plain.find('.wk-nav-lens').exists()).toBe(false)
  })

  it('a glass bar and rail render the travelling lens; a plain one does not; the M3 pill pop is off on glass', () => {
    const bar = track(mount(WNavigationBar, { props: { items, modelValue: 'home', glass: true } }))
    expect(bar.find('.wk-nav-lens').exists()).toBe(true)
    const rail = track(mount(WNavigationRail, { props: { items, modelValue: 'home', glass: true } }))
    expect(rail.find('.wk-nav-lens').exists()).toBe(true)
    const plain = track(mount(WNavigationBar, { props: { items, modelValue: 'home' } }))
    expect(plain.find('.wk-nav-lens').exists()).toBe(false)
  })

  it('CSS: the lens travels on the spatial spring; the drawer glass neither scrolls nor clips; the ripple is off on glass items', () => {
    const n = css('components/nav-item.css')
    expect(n).toContain('.wk-nav-lens--ready {')
    expect(n).toMatch(/\.wk-nav-lens--ready \{[^}]*--wk-spring-default-spatial-duration[^}]*\}/)
    expect(n).toMatch(/:is\(\.wk-nav-bar--glass, \.wk-nav-rail--glass, \.wk-nav-drawer--glass\) \.wk-nav-item__indicator::before \{ display: none; \}/)
    const d = css('components/navigation-drawer.css')
    expect(d).toMatch(/\.wk-nav-drawer--glass \{[^}]*background-color: transparent;[^}]*overflow: visible;/)
    expect(d).toMatch(/\.wk-nav-drawer--modal\.wk-nav-drawer--glass \.wk-nav-drawer__panel \{[^}]*background-color: transparent;[^}]*overflow: visible;/)
    expect(d).toContain('.wk-nav-drawer--glass .wk-nav-drawer__scrim { opacity: 0.22; }')
    // the ripple: WNavItem passes glass to useRipple's disabled
    const item = readFileSync(join(src, 'WNavItem/WNavItem.vue'), 'utf8')
    expect(item).toContain('Boolean(props.item.disabled) || !!props.glass')
  })

  it('§32: the lens is a clear WGlass capsule (rim light, tint as a wash) and moves on a JS spring, not a CSS transition', () => {
    const n = css('components/nav-item.css')
    // the capsule hosts a real glass layer; the tint is the layer's wash; no drop of its own
    expect(n).toContain('.wk-nav-lens .wk-glass {')
    expect(n).toMatch(/\.wk-nav-lens \.wk-glass \{[^}]*--_wash: color-mix\(in oklab, var\(--wk-color-secondary-container\) 30%, transparent\);/)
    expect(n).toMatch(/\.wk-nav-lens \.wk-glass \{[^}]*--_drop: none;/)
    // motion: transform is painted per frame by useNavLens — never transitioned; the fluid CSS
    // (insets, size) still eases on the panel's spatial spring
    expect(n).toMatch(/\.wk-nav-lens \{[^}]*will-change: transform;/)
    expect(n).not.toMatch(/\.wk-nav-lens--ready \{[^}]*transform:/)
    // the composables drive the spring (the tabs' uikit MOVE spring) and keep the fluid axis CSS
    const composable = readFileSync(join(src, '../composables/useNavLens.ts'), 'utf8')
    expect(composable).toContain('SpringSimulation')
    expect(composable).toContain('uikit(0.4, 0.85)')
    expect(composable).toContain('axis')
    // the rail and drawer size the capsule with fluid insets riding the panel's width spring
    const rail = css('components/navigation-rail.css')
    expect(rail).toContain('.wk-nav-rail--glass .wk-nav-lens { inset-inline: calc(50% - 31px); inline-size: auto; }')
    expect(rail).toContain('.wk-nav-rail--glass.wk-nav-rail--expanded .wk-nav-lens { inset-inline: 11px; }')
    expect(css('components/navigation-drawer.css')).toContain('.wk-nav-drawer--glass .wk-nav-lens { inset-inline: 17px; inline-size: auto; }')
    // dark glass washes the layer white, as the span's paint
    expect(n).toContain(':is(.wk-nav-bar--glass-dark, .wk-nav-rail--glass-dark, .wk-nav-drawer--glass-dark) .wk-nav-lens .wk-glass { --_wash: rgb(255 255 255 / 0.22); }')
    // §34: the content sits UNDER the glass (icons and text refract at the rim, as the wallpaper does)
    expect(n).toMatch(/\.wk-nav-lens \{[^}]*z-index: 2;/s)
    expect(n).not.toMatch(/:is\(\.wk-nav-bar--glass, \.wk-nav-rail--glass, \.wk-nav-drawer--glass\) \.wk-nav-item \{ position: relative; z-index: 1; \}/)
    // the capsule encloses the icon AND the text: the measured stack height drives the fluid height
    expect(n).toMatch(/\.wk-nav-lens \{[^}]*block-size: var\(--_lens-h, 38px\);/s)
    // the rail pill is margin-centred (the alignment switch repositioned it instantly)
    expect(n).toMatch(/\.wk-nav-rail--glass \.wk-nav-item--rail \.wk-nav-item__indicator \{[^}]*margin-inline-start: calc\(\(100% - min\(var\(--_ind-w\), 100%\)\) \/ 2\);/s)
    expect(n).toContain('.wk-nav-rail--glass .wk-nav-item--rail.wk-nav-item--inline .wk-nav-item__indicator { margin-inline-start: 0; inline-size: 100%; }')
  })

describe('WTooltip glass', () => {
  const tip = () => document.querySelector<HTMLElement>('.wk-tooltip')!

  it('plain: a regular layer first in the tip and the text in a label (so it can fade); classes; dark', async () => {
    track(mount(WTooltip, { attachTo: document.body, props: { text: 'Copy link', open: true, glass: true }, slots: { default: () => h('button', 'Copy') } }))
    await nextTick()
    expect(tip().classList).toContain('wk-tooltip--glass')
    expect(tip().getAttribute('role')).toBe('tooltip')
    const l = layer(tip())
    expect(tip().firstElementChild).toBe(l)
    expect([...l!.classList]).toEqual(expect.arrayContaining(['wk-glass-layer', 'wk-glass-layer--regular', 'wk-glass--light']))
    expect(tip().querySelector(':scope > .wk-tooltip__label')!.textContent).toBe('Copy link')
    // the accessible text is the label only (the layer is empty)
    expect(tip().textContent!.trim()).toBe('Copy link')
    document.body.innerHTML = ''
    track(mount(WTooltip, { attachTo: document.body, props: { text: 'Copy link', open: true, glass: 'dark' }, slots: { default: () => h('button', 'Copy') } }))
    await nextTick()
    expect(tip().classList).toContain('wk-tooltip--glass-dark')
  })

  it('off glass the DOM is as before (text straight in the tip, no layer)', async () => {
    track(mount(WTooltip, { attachTo: document.body, props: { text: 'Copy link', open: true }, slots: { default: () => h('button', 'Copy') } }))
    await nextTick()
    expect(tip().classList).not.toContain('wk-tooltip--glass')
    expect(tip().querySelector('.wk-glass-layer, .wk-tooltip__label')).toBeNull()
    expect(tip().textContent).toBe('Copy link')
  })

  it('a floating layer: inside a glass card it still follows the site-wide setting; false opts out', async () => {
    inProvider(true, () => h(WCard, null, () => h(WTooltip, { text: 'Hi', open: true }, () => h('button', 'B'))))
    await nextTick()
    expect(tip().classList).toContain('wk-tooltip--glass')
    document.body.innerHTML = ''
    inProvider(true, () => h(WTooltip, { text: 'Hi', open: true, glass: false }, () => h('button', 'B')))
    await nextTick()
    expect(tip().classList).not.toContain('wk-tooltip--glass')
  })

  it("rich: the layer behind title, text and actions; the actions stay plain (content of the tip's glass)", async () => {
    inProvider(true, () =>
      h(WTooltip, { variant: 'rich', title: 'Backup', text: 'Off', open: true }, { default: () => h('button', 'B'), actions: () => h(WButton, { variant: 'text' }, () => 'Turn on') }),
    )
    await nextTick()
    expect([...tip().classList]).toEqual(expect.arrayContaining(['wk-tooltip--rich', 'wk-tooltip--glass']))
    expect(layer(tip())).not.toBeNull()
    expect(tip().querySelector('.wk-tooltip__title')!.textContent).toBe('Backup')
    expect(tip().querySelector('.wk-tooltip__actions .wk-button')!.classList).not.toContain('wk-button--glass')
  })

  it('CSS: no background or shadow of its own; enter and leave fade the painted parts, the tip stays opaque', () => {
    const s = css('components/tooltip.css')
    expect(s).toMatch(/\.wk-tooltip--glass \{[^}]*background-color: transparent;[^}]*box-shadow: none;/)
    expect(s).toContain('.wk-tooltip.wk-tooltip--glass { opacity: 1; }')
    for (const host of [
      '.wk-tooltip--glass:is(.wk-tooltip-enter-from, .wk-tooltip-leave-to)',
      '.wk-tooltip--glass.wk-tooltip-enter-active',
      '.wk-tooltip--glass.wk-tooltip-leave-active',
    ])
      for (const part of [
        `${host} > :not(.wk-glass)`,
        `${host} > .wk-glass > .wk-glass__lens > .wk-glass__backdrop`,
        `${host} > .wk-glass:not(.wk-glass--layered)`,
        `${host} > .wk-glass.wk-glass--layered::after`,
        `${host} > .wk-glass > .wk-glass__rim`,
      ])
        expect(s, part).toContain(part)
  })
})

describe('WPopover glass', () => {
  const surface = () => document.querySelector<HTMLElement>('.wk-popover')!
  const pop = (props: Record<string, unknown> = {}) => h(WPopover, { open: true, label: 'Filters', ...props }, { default: () => h('p', { class: 'body' }, 'Content') })

  it('the content sits in a WGlass panel inside the surface (which only positions it); classes; dark', async () => {
    track(mount(defineComponent({ setup: () => () => pop({ glass: true }) }), { attachTo: document.body }))
    await nextTick()
    expect(surface().classList).toContain('wk-popover--glass')
    expect(surface().getAttribute('role')).toBe('dialog')
    const g = surface().querySelector(':scope > .wk-popover__glass')!
    expect([...g.classList]).toEqual(expect.arrayContaining(['wk-glass', 'wk-glass--light']))
    expect(g.querySelector(':scope > .wk-glass__content > .body')!.textContent).toBe('Content')
    document.body.innerHTML = ''
    track(mount(defineComponent({ setup: () => () => pop({ glass: 'dark' }) }), { attachTo: document.body }))
    await nextTick()
    expect(surface().classList).toContain('wk-popover--glass-dark')
    expect(surface().querySelector('.wk-popover__glass')!.classList).toContain('wk-glass--dark')
  })

  it('off glass the DOM is as before (the content straight in the surface)', async () => {
    track(mount(defineComponent({ setup: () => () => pop() }), { attachTo: document.body }))
    await nextTick()
    expect(surface().classList).not.toContain('wk-popover--glass')
    expect(surface().querySelector(':scope > .body')).not.toBeNull()
    expect(surface().querySelector('.wk-glass')).toBeNull()
  })

  it('a floating layer: from inside a glass card it follows the site-wide setting; false opts out', async () => {
    inProvider(true, () => h(WCard, null, () => pop()))
    await nextTick()
    expect(surface().classList).toContain('wk-popover--glass')
    document.body.innerHTML = ''
    inProvider(true, () => pop({ glass: false }))
    await nextTick()
    expect(surface().classList).not.toContain('wk-popover--glass')
  })

  it('content of the glass panel stays plain (no glass on glass)', async () => {
    inProvider(true, () => h(WPopover, { open: true, label: 'F' }, { default: () => h(WButton, null, () => 'Done') }))
    await nextTick()
    expect(surface().querySelector('.wk-button')!.classList).not.toContain('wk-button--glass')
  })

  it('every component built on WPopover keeps its own surface: it passes glass false (no panel inside a panel)', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (p.endsWith('.vue') && !p.includes('WPopover')) files.push(p)
      }
    }
    walk(src)
    const users = files.filter((f) => /\bWPopover\b/.test(readFileSync(f, 'utf8')))
    expect(users.length).toBeGreaterThanOrEqual(8)
    const missing = users.filter((f) => !/:glass="false"|glass: false/.test(readFileSync(f, 'utf8')))
    expect(missing).toEqual([])
  })

  it('a glass WMenu under the site setting is one glass panel (its own), not a glass popover too', async () => {
    inProvider(true, () => h(WMenu, { items: [{ value: 'a', label: 'A' }], label: 'Actions', open: true }, { activator: ({ props }: { props: Record<string, unknown> }) => h('button', props, 'Open') }))
    await nextTick()
    const s = document.querySelector('.wk-popover')!
    expect(s.classList).toContain('wk-menu--glass')
    expect(s.classList).not.toContain('wk-popover--glass')
    expect(s.querySelectorAll('.wk-glass:not(.wk-glass-layer)')).toHaveLength(1)
  })

  it('CSS: the surface is a frame (no clip, background or shadow, never faded); the content scrolls in the glass', () => {
    const s = css('components/popover.css')
    expect(s).toMatch(/\.wk-popover\.wk-popover--glass \{[^}]*overflow: visible;[^}]*background: none;[^}]*box-shadow: none;[^}]*opacity: 1;/)
    expect(s).toMatch(/\.wk-popover__glass > \.wk-glass__content \{[^}]*overflow: auto;/)
    for (const host of [
      '.wk-popover--glass:is(.wk-popover-enter-from, .wk-popover-leave-to)',
      '.wk-popover--glass.wk-popover-enter-active',
      '.wk-popover--glass.wk-popover-leave-active',
    ])
      for (const part of [
        `${host} > .wk-popover__glass > .wk-glass__content`,
        `${host} > .wk-popover__glass > .wk-glass__lens > .wk-glass__backdrop`,
        `${host} > .wk-popover__glass:not(.wk-glass--layered)`,
        `${host} > .wk-popover__glass.wk-glass--layered::after`,
        `${host} > .wk-popover__glass > .wk-glass__rim`,
      ])
        expect(s, part).toContain(part)
  })

  it('CSS: on dark glass the content tokens flip to white (fixed, not the inverse tokens), primary lightened without a cycle', () => {
    const s = css('components/popover.css')
    expect(s).toContain('--_primary-lit: color-mix(in oklab, var(--wk-color-primary) 32%, #fff);')
    const flip = s.match(/\.wk-popover__glass\.wk-glass--dark > \.wk-glass__content \{([^}]*)\}/)![1]!
    expect(flip).toContain('--wk-color-on-surface: #fff;')
    expect(flip).toContain('--wk-color-primary: var(--_primary-lit);')
    expect(flip).not.toMatch(/inverse/)
  })
})

describe('dark glass focus ring', () => {
  it('the bar, the rail and the tooltip lighten the ring (the popover is inside .wk-glass--dark already)', () => {
    const g = css('components/glass.css')
    const list = g.match(/:is\(([^)]*)\) \{\s*--wk-focus-ring-color/)![1]!
    for (const c of ['.wk-nav-bar--glass-dark', '.wk-nav-rail--glass-dark', '.wk-tooltip--glass-dark', '.wk-glass--dark']) expect(list).toContain(c)
  })
})
