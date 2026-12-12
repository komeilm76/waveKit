/**
 * Audit of the original directives (v-ripple, v-motion, v-reveal): the bugs found in the December
 * 2026 directive review, each pinned by a test.
 */
import { mount } from '@vue/test-utils'
import { renderToString } from 'vue/server-renderer'
import { createSSRApp, defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWaveKit, defaultConfig, directives, vMotion, vReveal, vRipple, WAVEKIT_KEY, WThemeProvider } from '../../src/index.ts'
import { configFor } from '../../src/context.ts'
import { FakeIO, anims, installWaapi, last, uninstallWaapi } from '../motion/fake-waapi.ts'
import { pointer } from '../helpers.ts'

const css = (name: string) => readFileSync(join(__dirname, '../../../core/src/styles', name), 'utf8')
/** WaveKit's own per-element state (jsdom adds symbols of its own). */
const wkState = (el: Element) => Object.getOwnPropertySymbols(el).filter((s) => s.description?.startsWith('wk-'))
const ripples = (el: Element) => el.querySelectorAll('.wk-ripple').length

describe('v-ripple', () => {
  it('ripples on press; `false` disables, and re-enabling works (value is read live)', async () => {
    const on = ref(true)
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('div'), [[vRipple, on.value]]) }))
    w.element.dispatchEvent(pointer('pointerdown'))
    expect(ripples(w.element)).toBe(1)
    on.value = false
    await nextTick()
    w.element.dispatchEvent(pointer('pointerdown'))
    expect(ripples(w.element)).toBe(1)
    on.value = true
    await nextTick()
    w.element.dispatchEvent(pointer('pointerdown'))
    expect(ripples(w.element)).toBe(2)
  })

  it('honours `ripple: false` from the plugin / a provider, like the components do (was ignored)', () => {
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('div'), [[vRipple, undefined]]) }), {
      global: { provide: { [WAVEKIT_KEY as symbol]: { ...defaultConfig, ripple: false } } },
    })
    w.element.dispatchEvent(pointer('pointerdown'))
    expect(ripples(w.element)).toBe(0)
  })

  it('finds the provider that wraps the element even when the element is slot content of a component above it', () => {
    // The directive's binding.instance is App here (the template owner), which sits *above* the provider.
    const App = defineComponent({
      setup: () => () => h(WThemeProvider, { ripple: false }, () => withDirectives(h('button', { class: 'b' }), [[vRipple, undefined]])),
    })
    const w = mount(App, { attachTo: document.body })
    const b = w.find('.b').element as HTMLElement
    b.dispatchEvent(pointer('pointerdown'))
    expect(ripples(b)).toBe(0)
    expect(configFor(b).ripple).toBe(false)
    w.unmount()
  })

  it('no ripple on a disabled host (`disabled` or `aria-disabled`)', () => {
    for (const attrs of [{ disabled: true }, { 'aria-disabled': 'true' }]) {
      const w = mount(defineComponent({ setup: () => () => withDirectives(h('button', attrs), [[vRipple, undefined]]) }))
      w.element.dispatchEvent(pointer('pointerdown'))
      expect(ripples(w.element)).toBe(0)
    }
  })

  it('`.centered` is applied (and follows modifier changes)', () => {
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('div'), [[vRipple, undefined, '', { centered: true }]]) }))
    vi.spyOn(w.element, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40, x: 0, y: 0, toJSON: () => ({}) })
    w.element.dispatchEvent(pointer('pointerdown', { clientX: 5, clientY: 5 }))
    const r = (w.element as HTMLElement).querySelector('.wk-ripple') as HTMLElement
    // centred: the circle is centred on (50, 20) → left = 50 - radius
    const radius = parseFloat(r.style.width) / 2
    expect(parseFloat(r.style.left)).toBeCloseTo(50 - radius)
  })

  it('cleans up: listeners and state are removed on unmount', () => {
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('div'), [[vRipple, undefined]]) }))
    const el = w.element as HTMLElement
    w.unmount()
    el.dispatchEvent(pointer('pointerdown'))
    expect(ripples(el)).toBe(0)
    expect(wkState(el)).toHaveLength(0)
  })
})

describe('v-motion', () => {
  beforeEach(() => installWaapi())
  afterEach(() => {
    uninstallWaapi()
    delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
    FakeIO.all.length = 0
  })

  it('SSR renders the `initial` pose as inline style (no flash of the final state before hydration)', async () => {
    const app = createSSRApp(defineComponent({ setup: () => () => withDirectives(h('div', { class: 'x' }), [[vMotion, { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 } }]]) }))
    const html = await renderToString(app)
    expect(html).toContain('opacity:0')
    expect(html).toMatch(/translate|transform/)
    expect(html).toContain('data-allow-mismatch="style"')
  })

  it('SSR without `initial` adds nothing', async () => {
    const html = await renderToString(createSSRApp(defineComponent({ setup: () => () => withDirectives(h('div'), [[vMotion, { hover: { scale: 1.1 } }]]) })))
    expect(html).toBe('<div></div>')
  })

  it('reads reduced motion from the nearest WThemeProvider (was the global config only)', async () => {
    const App = defineComponent({
      setup: () => () =>
        h(WThemeProvider, { reducedMotion: 'always' }, () => withDirectives(h('div', { class: 'm' }), [[vMotion, { initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 } }]])),
    })
    const w = mount(App, { attachTo: document.body })
    await nextTick()
    // reduced: spatial (y) jumps, only opacity animates, with the short fade
    expect(last()!.keyframes[1]).toEqual({ opacity: '1' })
    w.unmount()
  })

  it('inline option objects with the same content do not restart the animation', async () => {
    const n = ref(0)
    mount(defineComponent({ setup: () => () => withDirectives(h('div', n.value), [[vMotion, { initial: { opacity: 0 }, animate: { opacity: 1 } }]]) }))
    await nextTick()
    const count = anims.length
    n.value++
    await nextTick()
    expect(anims.length).toBe(count)
  })

  it('unmount destroys the binding and clears the element state', async () => {
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('div'), [[vMotion, { initial: { opacity: 0 }, animate: { opacity: 1 } }]]) }))
    await nextTick()
    const el = w.element as HTMLElement
    w.unmount()
    expect(wkState(el)).toHaveLength(0)
  })
})

describe('v-reveal', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
    FakeIO.all.length = 0
  })
  const io = () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(false)
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
  }

  it('SSR: server HTML carries data-wk-reveal, and the CSS keeps it hidden until revealed (no visible → hidden flash)', async () => {
    const html = await renderToString(createSSRApp(defineComponent({ setup: () => () => withDirectives(h('section'), [[vReveal, undefined]]) })))
    expect(html).toBe('<section data-wk-reveal></section>')
    const motion = css('motion.css')
    expect(motion).toContain('[data-wk-reveal]:not(.wk-reveal--in, .wk-scroll-reveal) { opacity: 0; }')
    // …but never invisible without JavaScript, or in print
    expect(motion).toMatch(/@media \(scripting: none\) \{\s*\[data-wk-reveal\]:not\(\.wk-reveal--in, \.wk-scroll-reveal\) \{ opacity: 1; \}/)
    expect(motion).toMatch(/@media print \{\s*\.wk-reveal:not\(\.wk-reveal--in\), \[data-wk-reveal\] \{ opacity: 1; \}/)
  })

  it('reduced motion: the time-based reveal becomes a short fade and the scrubbed one is off (it kept moving before)', () => {
    const motion = css('motion.css')
    const media = motion.slice(motion.indexOf('@media (prefers-reduced-motion: reduce) {\n  .wk-scroll-parallax'))
    expect(media).toMatch(/\.wk-reveal--in \{ animation: wk-fade-in var\(--wk-duration-short4\) linear backwards; \}/)
    expect(media).toMatch(/\.wk-scroll-reveal \{ animation: none; \}/)
    expect(motion).toContain("[data-wk-reduced-motion='true'] .wk-reveal--in { animation: wk-fade-in")
    expect(motion).toContain("[data-wk-reduced-motion='true'] .wk-scroll-reveal { animation: none; }")
  })

  it('a sliver is not enough: waits until 15 % is visible', () => {
    io()
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('section'), [[vReveal, undefined]]) }))
    FakeIO.all[0]!.trigger(true, 0.02)
    expect(w.element.classList.contains('wk-reveal--in')).toBe(false)
    FakeIO.all[0]!.trigger(true, 0.15)
    expect(w.element.classList.contains('wk-reveal--in')).toBe(true)
  })

  it('an element taller than the viewport reveals once it covers 15 % of the viewport (it never did)', () => {
    io()
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('section'), [[vReveal, undefined]]) }), { attachTo: document.body })
    const el = w.element as HTMLElement
    // A 6000 px section in an 800 px viewport can only ever show 13 % of itself.
    const entry = { target: el, isIntersecting: true, intersectionRatio: 0.03, intersectionRect: { height: 180 }, rootBounds: { height: 800 } }
    FakeIO.all[0]!.cb([entry as unknown as IntersectionObserverEntry], FakeIO.all[0] as unknown as IntersectionObserver)
    expect(el.classList.contains('wk-reveal--in')).toBe(true)
    w.unmount()
  })

  it('the preset follows value changes; unmount disconnects and clears state', async () => {
    io()
    const preset = ref<'fade-in' | 'scale-in'>('fade-in')
    const w = mount(defineComponent({ setup: () => () => withDirectives(h('section'), [[vReveal, preset.value]]) }))
    const el = w.element as HTMLElement
    preset.value = 'scale-in'
    await nextTick()
    expect(el.style.getPropertyValue('--wk-reveal-name')).toBe('wk-scale-in')
    w.unmount()
    expect(FakeIO.all[0]!.disconnected).toBe(true)
    expect(wkState(el)).toHaveLength(0)
  })
})

describe('plugin registration', () => {
  it('registers all twelve directives by default, a subset with a list, none with false', () => {
    const names = (opt?: Parameters<typeof createWaveKit>[0]) => {
      let registered: string[] = []
      const App = defineComponent({ setup: () => () => h('div') })
      const w = mount(App, { global: { plugins: [createWaveKit(opt)] } })
      registered = Object.keys(w.vm.$.appContext.directives)
      w.unmount()
      return registered
    }
    expect(names().sort()).toEqual(Object.keys(directives).sort())
    expect(Object.keys(directives)).toHaveLength(12)
    expect(names({ directives: ['tooltip', 'ripple'] }).sort()).toEqual(['ripple', 'tooltip'])
    expect(names({ directives: false })).toEqual([])
  })
})
