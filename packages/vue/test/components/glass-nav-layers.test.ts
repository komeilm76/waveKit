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

describe('the liquid-glass navigation trio (the glass tabs\u2019 system, \u00a737)', () => {
  const navItems = [
    { value: 'home', label: 'Home', icon: '<svg viewBox="0 0 24 24"><path d="M1"/></svg>' },
    { value: 'inbox', label: 'Inbox', badge: 3, badgeLabel: '3 unread' },
    { value: 'profile', label: 'Profile' },
  ]

  it('two liquid glasses, exactly as the glass tabs: the fixed panel holds the destinations and the floating lens is its SIBLING in the frame', async () => {
    const w = track(mount(WNavigationBar, { props: { items: navItems, modelValue: 'home', glass: true }, attachTo: document.body }))
    await nextTick(); await nextTick()
    const frame = w.get('.wk-glass-nav__frame').element
    const bar = frame.querySelector(':scope > .wk-glass-nav__bar')
    const lens = frame.querySelector(':scope > .wk-glass-nav__lens')
    // the panel is real WGlass (clear), decorative, first in the frame
    expect(bar).not.toBeNull()
    expect([...bar!.classList]).toEqual(expect.arrayContaining(['wk-glass-nav__bar', 'wk-glass', 'wk-glass--light']))
    expect(bar!.querySelector('.wk-glass-nav__list')).not.toBeNull()
    // the lens is a WGlass element OUTSIDE the panel (a lens inside would be a backdrop root and
    // could not see past the panel's edges when it lifts over them)
    expect(lens).not.toBeNull()
    expect(lens!.classList).toContain('wk-glass')
    expect(bar!.contains(lens!)).toBe(false)
    expect(lens!.classList).not.toContain('wk-glass--layered')
    // the destinations live in the list inside the panel; the active one is aria-current, never a Material pill
    expect(w.findAll('.wk-glass-nav__item')).toHaveLength(6) // three real + three in the tinted copy
    expect(w.get('[aria-current="page"]').text()).toContain('Home')
    // the tinted copy is inside the list (clip coordinates are list coordinates)
    expect(bar!.querySelector('.wk-glass-nav__copy .wk-glass-nav__item')).not.toBeNull()
    // dark tint: the panel carries wk-glass--dark (the copy's faces flip to white-primed)
    const d = track(mount(WNavigationBar, { props: { items: navItems, tint: 'dark', glass: true }, attachTo: document.body }))
    await nextTick()
    expect(d.get('.wk-glass-nav__bar').classes()).toContain('wk-glass--dark')
  })

  it('the lens materials are the glass tabs\u2019 curvature configs, verbatim', () => {
    const coreSrc = readFileSync(join(src, 'WNavigation/WNavCore.vue'), 'utf8')
    // convex: the magnifying dome (edge magnify, convex-circle surface, dispersion)
    expect(coreSrc).toContain('edge="magnify"')
    expect(coreSrc).toContain('surface="convex-circle"')
    expect(coreSrc).toContain(':dispersion="0.3"')
    // concave: the layered dish; lip: the switch profile with the zoom-out centre; the saddles
    expect(coreSrc).toContain("const CONCAVE = { preset: 'clear', curvature: 'concave', thickness: 'regular', frost: 'none' }")
    expect(coreSrc).toContain('const LIP_ZOOM = 0.95')
    expect(coreSrc).toContain(':saddle-corner="curvature === \'saddle\' ? \'outward\' : \'direct\'"')
    // bubble defaults to outset; inset lays the lens out at rest size
    expect(coreSrc).toContain("props.bubble ?? 'outset'")
    expect(coreSrc).toContain("size === 'inset' ? INSET_GROW : size === 'onset' ? crossStart : crossStart + OUTSET_OVERHANG")
  })

  it('the engine re-measures while the rows animate: the destinations are observed, not just the list', () => {
    const coreSrc = readFileSync(join(src, 'WNavigation/WNavCore.vue'), 'utf8')
    // The fold eases the row heights and a width morph changes the boxes — the list's own box
    // never changes then, so without item observation the pill, the bubble and the face holes ran
    // on stale geometry (the bubble settled below the selected row; holes cut the wrong faces).
    expect(coreSrc).toContain('const observed = new Set<HTMLElement>()')
    expect(coreSrc).toContain('function observeItems() {')
    expect(coreSrc).toContain('resizeObserver = new ResizeObserver(() => remeasure(false))')
    expect(coreSrc).toMatch(/if \(isGlass\.value\) \{\n      remeasure\(true\)\n      observeItems\(\)/)
    // the pill shares the lens's scale: identical drawn size at every lift (no separate pill vars)
    const navCss = css('components/glass-nav.css')
    expect(navCss).not.toContain('--_px')
    expect(navCss).toMatch(/\.wk-glass-nav__pill \{[^}]*scale\(var\(--_sx\), var\(--_sy\)\);/)
  })

  it('the bubble’s shadow is drawn in FRAME coordinates, where the lens is drawn', () => {
    const n = css('components/glass-nav.css')
    // It is the panel's sibling: list coordinates (`--_lx/--_lt`) displaced it by everything the
    // panel renders above the list (the rail's header, the drawer's title) — the "shadow in the
    // completely wrong place".
    expect(n).toMatch(/\.wk-glass-nav__shadow \{\s*z-index: 3;\s*transform: translate\(var\(--_fx\), var\(--_fy\)\) scale\(var\(--_sx\), var\(--_sy\)\);/)
    // the pill and the copy re-align to the scrolled content (they live outside the scroll box)
    expect(n).toMatch(/\.wk-glass-nav__pill \{[^}]*translate\(calc\(var\(--_lx\) - var\(--_ox, 0px\)\)/)
    expect(n).toMatch(/\.wk-glass-nav__copy \{[^}]*translate: calc\(-1 \* var\(--_ox, 0px\)\) calc\(-1 \* var\(--_oy, 0px\)\);/)
  })

  it('the decorations live outside the destinations’ scroll box; the box holds only real content', async () => {
    const w = track(mount(WNavigationDrawer, { props: { modal: false, items: navItems, modelValue: 'home', glass: true } }))
    await nextTick()
    const listEl = w.get('.wk-glass-nav__list').element
    const scrollEl = w.get('.wk-glass-nav__scroll').element
    // pill + copy are the list's own children; the destinations are the scroller's
    expect(listEl.querySelector(':scope > .wk-glass-nav__pill')).not.toBeNull()
    expect(listEl.querySelector(':scope > .wk-glass-nav__copy')).not.toBeNull()
    expect(scrollEl.querySelectorAll(':scope > .wk-glass-nav__item').length).toBeGreaterThan(0)
    expect(scrollEl.querySelector('.wk-glass-nav__pill')).toBeNull()
  })

  it('the modal drawer floats inside the viewport (14 px breath, safe-area aware) and the wrapper clips the drag', () => {
    const n = css('components/navigation.css')
    // the modal machinery is the shared base (the Material drawer's sheet): fixed overlay, z-modal
    expect(n).toMatch(/\.wk-nav-drawer--modal \{ position: fixed; inset: 0; z-index: var\(--wk-z-modal\); \}/)
    const g = css('components/glass-nav.css')
    expect(g).toMatch(/\.wk-nav-drawer--glass\.wk-nav-drawer--modal \{ display: flex; overflow: clip; \}/)
    expect(g).toMatch(/\.wk-nav-drawer--glass \.wk-nav-drawer__panel \{[^}]*margin-block: calc\(14px \+ env\(safe-area-inset-top, 0px\)\) calc\(14px \+ env\(safe-area-inset-bottom, 0px\)\);/)
    expect(g).toMatch(/\.wk-nav-drawer--glass\.wk-nav-drawer--standard \{ inline-size: auto; background-color: transparent; overflow: clip; padding: 8px; \}/)
  })

  it('the panel glass\u2019s maps agree with the DOM clip: the rail and the drawer read their CSS corners, the bar keeps its capsule', () => {
    const coreSrc = readFileSync(join(src, 'WNavigation/WNavCore.vue'), 'utf8')
    // The rail/drawer clip at --wk-radius-xl in CSS; maps built at another radius paint a second
    // shape inside the panel (a capsule dome under a rounded-rect edge — the "sharp corners").
    expect(coreSrc).toContain("const panelMapRadius = computed(() => (props.variant === 'bar' ? panelRadius.value : 'auto' as const))")
    expect(coreSrc).toContain(':radius="panelMapRadius"')
    const navCss = css('components/glass-nav.css')
    expect(navCss).toMatch(/\.wk-nav-rail--glass \.wk-glass-nav__bar \{[^}]*border-radius: var\(--wk-radius-xl\)/)
    expect(navCss).toMatch(/\.wk-nav-drawer--glass \.wk-glass-nav__bar \{[^}]*border-radius: var\(--wk-radius-xl\)/)
  })

  it('the motions are the glass tabs\u2019, in the same places: the same springs, lift-on-travel, drag, press flex', () => {
    const coreSrc = readFileSync(join(src, 'WNavigation/WNavCore.vue'), 'utf8')
    expect(coreSrc).toContain('const MOVE = uikit(0.4, 0.85)')
    expect(coreSrc).toContain('const CHASE = uikit(0.15, 1)')
    expect(coreSrc).toContain('const SETTLE = uikit(0.5, 1)')
    expect(coreSrc).toContain('const LIFT = uikit(0.25, 1)')
    expect(coreSrc).toContain('const DROP = uikit(0.36, 0.6)')
    // the lift: glass is invisible at rest (--_lift 0), lifts on a keyboard/click travel and drops 200 ms later
    expect(coreSrc).toContain('function liftForTravel()')
    expect(coreSrc).toContain('!press && !dragging.value && setLift(false), 200')
    // the drag: the tabs' session, rubber-banded, nearest destination wins, the click suppressed
    expect(coreSrc).toContain('createDragSession')
    expect(coreSrc).toContain('suppressNextClick(list.value)')
    expect(coreSrc).toContain('lo + rubberBand(raw - lo)')
    // the press flex (the tabs' frame swell, a touch press; a mouse press stays a plain click)
    expect(coreSrc).toContain("if (e.pointerType !== 'mouse') {")
    expect(coreSrc).toContain("'wk-glass-nav--pressed': pressed")
  })

  it('hover, press, focus and disabled are the glass tabs\u2019 treatments — there is no Material state layer anywhere', () => {
    const n = css('components/glass-nav.css')
    // the content dims (the tabs' face, 0.72 hover / 0.56 press, the selected destination excluded)
    expect(n).toContain('.wk-glass-nav__item:not([aria-disabled=\'true\'], .wk-glass-nav__item--active):hover .wk-glass-nav__face { opacity: 0.72; }')
    expect(n).toMatch(/@media \(hover: hover\) \{\s*\.wk-glass-nav__item:not\(\[aria-disabled='true'\], \.wk-glass-nav__item--active\):hover \./)
    expect(n).toContain('.wk-glass-nav:not(.wk-glass-nav--dragging) .wk-glass-nav__item:not([aria-disabled=\'true\'], .wk-glass-nav__item--active):active .wk-glass-nav__face { opacity: 0.56; }')
    // focus hugs the destination's own capsule, inset by a ring width (the tabs' ring)
    expect(n).toContain('.wk-glass-nav__item:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: calc(var(--wk-focus-ring-width) * -1); }')
    // disabled reads as the tabs' (dimmed, not forbidden)
    expect(n).toContain(".wk-glass-nav__item[aria-disabled='true'] { cursor: default; opacity: 0.38; }")
    // and there is no white state layer, no indicator pill, no ripple anywhere in the nav styles
    expect(n).not.toContain('__indicator')
    expect(n).not.toContain('background-color: #fff')
    expect(n).not.toContain('state layer')
    const core = readFileSync(join(src, 'WNavigation/WNavCore.vue'), 'utf8')
    expect(core).not.toContain('useRipple')
    expect(core).not.toContain(':aria-selected') // navigation marks with aria-current, never tabs semantics
  })

  it('CSS: the resting pill is the selection and the glass is invisible at rest; the copy is tinted and clipped; the lens fades with the lift', () => {
    const n = css('components/glass-nav.css')
    expect(n).toMatch(/\.wk-glass-nav__pill \{[^}]*opacity: calc\(1 - var\(--_lift\)\);/s)
    expect(n).toMatch(/\.wk-glass-nav__lens\.wk-glass \{ z-index: 3; display: block; opacity: var\(--_lift\); box-shadow: none; \}/)
    // the tinted copy: primary on the faces (the copied headlines keep their colour), clipped to the lens
    expect(n).toContain('.wk-glass-nav__copy {')
    expect(n).toContain('clip-path: var(--_clip);')
    expect(n).toContain('.wk-glass-nav__copy .wk-glass-nav__face { color: var(--wk-color-primary); }')
    expect(n).toContain('.wk-glass--dark .wk-glass-nav__copy .wk-glass-nav__face { color: color-mix(in srgb, var(--wk-color-primary) 45%, #fff); }')
    // the floating lens and its shadow paint in FRAME coordinates (the list is offset by the rail's header)
    expect(n).toMatch(/\.wk-glass-nav__lens \{\s*width: calc\(var\(--_lw\) \+ 2 \* var\(--_grow\)\);/)
    expect(n).toContain('transform: translate(calc(var(--_fx) - var(--_grow)), calc(var(--_fy) - var(--_grow))) scale(var(--_gx), var(--_gy));')
    // opaque glass: the pill stands in for the lens at its lifted size (the tabs' fallback)
    expect(n).toMatch(/@media \(prefers-reduced-transparency: reduce\) \{\s*\.wk-glass-nav \.wk-glass-nav__lens\.wk-glass \{ display: none; \}/)
    // until mounted (SSR) the selected destination is simply tinted and the painted parts are hidden
    expect(n).toContain('.wk-glass-nav:not([data-ready]) .wk-glass-nav__item--active { color: var(--wk-color-primary); }')
    expect(n).toContain('.wk-glass-nav:not([data-ready]) .wk-glass-nav__lens { display: none; }')
    // reduced motion: no swell, and the frames do not scale
    expect(n).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.wk-glass-nav\.wk-glass-nav--pressed \.wk-glass-nav__frame \{ transform: none; \}/)
    expect(n).toContain("[data-wk-reduced-motion='true'] .wk-glass-nav--pressed .wk-glass-nav__frame { transform: none; }")
  })

  it('CSS: the bar is a floating capsule above the safe area; the rail widens on --wide; the drawer is a sheet over a scrim', () => {
    const n = css('components/glass-nav.css')
    // the wrapper chrome is glass-scoped (`--glass`): a glass:false bar/rail/drawer renders none of it
    expect(n).toContain('.wk-nav-bar--glass.wk-nav-bar--fixed { position: fixed; inset-inline: 12px; inset-block-end: calc(12px + env(safe-area-inset-bottom, 0px)); }')
    expect(n).toContain('.wk-nav-bar--glass .wk-glass-nav { max-inline-size: 560px; margin-inline: auto; }')
    expect(n).toContain('.wk-nav-bar--glass.wk-nav-bar--hidden { transform: translate3d(0, calc(100% + 12px + env(safe-area-inset-bottom, 0px)), 0); }')
    // the rail: the panel widens with the two-phase morph; the destinations scroll inside
    expect(n).toContain('.wk-nav-rail--glass .wk-glass-nav__frame { inline-size: 88px;')
    expect(n).toContain('.wk-nav-rail--glass.wk-nav-rail--wide .wk-glass-nav__frame { inline-size: 224px; }')
    // the destinations scroll in their own box; the decorations stay outside it (clipped)
    expect(n).toMatch(/\.wk-nav-rail--glass \.wk-glass-nav__list \{ flex: 1 1 auto; min-block-size: 0; overflow: clip; \}/)
    expect(n).toMatch(/\.wk-nav-rail--glass \.wk-glass-nav__scroll \{ overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; align-content: start; block-size: 100%; \}/)
    // the header glides its children (from centre at the collapsed width to the expanded inset) instead of swapping alignment
    expect(n).toMatch(/\.wk-nav-rail--glass \.wk-nav-rail__header \{[^}]*padding-inline-start: calc\(\(100% - 48px\) \/ 2\);[^}]*transition: padding-inline-start var\(--wk-spring-default-spatial-duration\)/)
    expect(n).toContain('.wk-nav-rail--glass.wk-nav-rail--expanded .wk-nav-rail__header { padding-inline-start: 8px; }')
    // the fold eases: row height transition + a face fade per layout (two names so each flip restarts)
    expect(n).toMatch(/\.wk-nav-rail--glass \.wk-glass-nav__item \{ transition: block-size var\(--wk-spring-default-spatial-duration\)/)
    expect(n).toContain('.wk-nav-rail--glass .wk-glass-nav--stacked .wk-glass-nav__face { animation: wk-nav-fold-a 240ms var(--wk-ease-standard); }')
    expect(n).toContain('.wk-nav-rail--glass .wk-glass-nav--inline .wk-glass-nav__face { animation: wk-nav-fold-b 240ms var(--wk-ease-standard); }')
    expect(n).toMatch(/\[data-wk-reduced-motion='true'\] \.wk-nav-rail--glass \.wk-glass-nav__face \{ animation: none; \}/)
    // the drawer: a wide panel, in flow or a modal sheet with a scrim and a swipe-to-close translate
    expect(n).toContain('.wk-nav-drawer--glass .wk-glass-nav__frame { inline-size: 336px; max-inline-size: 100%; }')
    // the wash is dimmer at FULL opacity (the Material base's 0.32 opacity is not the glass wash's)
    expect(n).toContain('.wk-nav-drawer--glass .wk-nav-drawer__scrim { background-color: rgb(0 0 0 / 0.22); opacity: 1; }')
    expect(n).toContain('translate: var(--_drag, 0px) 0px;')
    expect(n).toContain('.wk-nav-drawer-enter-from .wk-nav-drawer__panel,')
    // sections: a headline and a hairline between groups
    expect(n).toContain('.wk-glass-nav__divider { inline-size: 100%; border: 0; border-block-start: 1px solid color-mix(in srgb, currentColor 12%, transparent); margin: 8px 0; }')
  })

  it('the rail morphs in two phases — the panel widens first and the content follows; collapsing reverses; reduced motion applies both at once', async () => {
    vi.useFakeTimers()
    try {
      const w = track(mount(WNavigationRail, { props: { items: navItems, modelValue: 'home', expanded: true, glass: true } }))
      expect(w.get('nav').classes()).toEqual(expect.arrayContaining(['wk-nav-rail', 'wk-nav-rail--wide', 'wk-nav-rail--expanded']))
      await w.setProps({ expanded: false })
      // the content narrows first; the panel closes after the delay
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--expanded')
      expect(w.get('nav').classes()).toContain('wk-nav-rail--wide')
      vi.advanceTimersByTime(260)
      await nextTick()
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--wide')
      // expanding: the panel widens first, the rows follow
      await w.setProps({ expanded: true })
      expect(w.get('nav').classes()).toContain('wk-nav-rail--wide')
      expect(w.get('nav').classes()).not.toContain('wk-nav-rail--expanded')
      vi.advanceTimersByTime(300)
      await nextTick()
      expect(w.get('nav').classes()).toContain('wk-nav-rail--expanded')
    } finally {
      vi.useRealTimers()
    }
  })

  it('the lens is dragged — release over another destination selects it and the click is suppressed; the drag is refused when draggable is false', async () => {
    const rect = (x: number, y: number, width: number, height: number) => ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => null })
    const pe = (type: string, y: number) => {
      const e = new Event(type, { bubbles: true }) as PointerEvent
      Object.defineProperty(e, 'pointerId', { value: 1 })
      Object.defineProperty(e, 'pointerType', { value: 'touch' })
      Object.defineProperty(e, 'button', { value: 0 })
      Object.defineProperty(e, 'clientY', { value: y })
      Object.defineProperty(e, 'clientX', { value: 50 })
      return e
    }
    const gesture = async (draggable: boolean) => {
      const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.classList.contains('wk-glass-nav__item') && !this.hasAttribute('aria-hidden')) {
          const i = [...(this.parentElement?.querySelectorAll(':scope > .wk-glass-nav__item') ?? [])].indexOf(this)
          return rect(0, i * 64, 96, 54) as DOMRect
        }
        if (this.classList.contains('wk-glass-nav__list')) return rect(0, 0, 96, 200) as DOMRect
        if (this.classList.contains('wk-glass-nav__lens')) {
          // the lens paints through the root's custom properties (frame coordinates)
          const root = this.closest('.wk-glass-nav') as HTMLElement | null
          const t = Number.parseFloat(root?.style.getPropertyValue('--_fy') ?? '0')
          return rect(0, t, 96, 54) as DOMRect
        }
        return rect(0, 0, 0, 0) as DOMRect
      })
      // the core's localX corrects for a scaled list through offsetHeight/offsetWidth: stub them too
      const oh = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('wk-glass-nav__list') ? 200 : this.classList.contains('wk-glass-nav__item') && !this.hasAttribute('aria-hidden') ? 54 : 0
      })
      const ow = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('wk-glass-nav__item') && !this.hasAttribute('aria-hidden') ? 96 : 96
      })
      const ot = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
        if (!this.classList.contains('wk-glass-nav__item') || this.hasAttribute('aria-hidden')) return 0
        const i = [...(this.parentElement?.querySelectorAll(':scope > .wk-glass-nav__item') ?? [])].indexOf(this)
        return i * 64
      })
      const w = track(mount(WNavigationRail, { props: { items: navItems, modelValue: 'home', draggable, glass: true }, attachTo: document.body }))
      await nextTick(); await nextTick()
      const active = w.get('[aria-current="page"]').element as HTMLElement
      const list = w.get('.wk-glass-nav__list').element as HTMLElement
      active.dispatchEvent(pe('pointerdown', 20))
      list.dispatchEvent(pe('pointermove', 100))
      list.dispatchEvent(pe('pointermove', 190))
      list.dispatchEvent(pe('pointerup', 190))
      await nextTick()
      spy.mockRestore()
      oh.mockRestore()
      ow.mockRestore()
      ot.mockRestore()
      const emitted = w.emitted('update:modelValue')?.at(-1)
      w.unmount()
      return emitted
    }
    expect(await gesture(true)).toEqual(['profile'])
    expect(await gesture(false)).toBeUndefined()
  })

  it('the bar\u2019s fixed position keeps the safe-area inset; the bar never scrolls its list', () => {
    const w = track(mount(WNavigationBar, { props: { items: navItems, modelValue: 'home' } }))
    expect(w.get('nav').classes()).toContain('wk-nav-bar--fixed')
    const s = track(mount(WNavigationBar, { props: { items: navItems, modelValue: 'home', position: 'static' } }))
    expect(s.get('nav').classes()).toContain('wk-nav-bar--static')
    const n = css('components/glass-nav.css')
    // the horizontal list keeps the page's vertical scroll (the tabs' touch-action)
    expect(n).toMatch(/\.wk-glass-nav__list \{[^}]*touch-action: pan-y pinch-zoom;/s)
    expect(n).toContain('.wk-glass-nav--vertical .wk-glass-nav__list,\n  .wk-glass-nav--vertical .wk-glass-nav__scroll { touch-action: pan-x pinch-zoom; }')
  })

  it('the drawer\u2019s sections render headlines and dividers; one selection across all groups; a disabled destination is skipped by the keyboard', async () => {
    const w = track(mount(WNavigationDrawer, {
      props: {
        modal: false,
        glass: true,
        items: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', disabled: true }],
        sections: [{ label: 'More', items: [{ value: 'c', label: 'C' }] }],
        modelValue: 'a',
      },
    }))
    await nextTick()
    expect(w.find('.wk-glass-nav__section-label').text()).toBe('More')
    expect(w.find('.wk-glass-nav__divider').exists()).toBe(true)
    const items = w.findAll('.wk-glass-nav__item').filter((x) => x.attributes('aria-hidden') === undefined)
    expect(items).toHaveLength(3)
    // ArrowDown skips the disabled B and lands on C
    items[0]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await nextTick()
    expect(w.get('[aria-current="page"]').text()).toBe('C')
  })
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
  it('the tooltip lightens the ring (the nav trio and the popover are inside .wk-glass--dark already)', () => {
    const g = css('components/glass.css')
    const list = g.match(/:is\(([^)]*)\) \{\s*--wk-focus-ring-color/)![1]!
    for (const c of ['.wk-tooltip--glass-dark', '.wk-glass--dark']) expect(list).toContain(c)
  })
})
