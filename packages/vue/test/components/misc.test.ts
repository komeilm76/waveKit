import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import WAspectRatio from '../../src/components/WAspectRatio/WAspectRatio.vue'
import WCard from '../../src/components/WCard/WCard.vue'
import WGlass from '../../src/components/WGlass/WGlass.vue'
import WSpinner from '../../src/components/WSpinner/WSpinner.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WTransition from '../../src/components/WTransition/WTransition.vue'
import { useWaveKit } from '../../src/context.ts'
import { setMedia } from '../helpers.ts'

describe('WAspectRatio', () => {
  it.each([
    ['16:9', '16 / 9'],
    ['4/3', '4 / 3'],
    [1.5, '1.5 / 1'],
    ['nonsense', '16 / 9'],
  ])('ratio %s → %s', (ratio, css) => {
    const w = mount(WAspectRatio, { props: { ratio } })
    expect((w.element as HTMLElement).style.aspectRatio).toBe(css)
  })
})

describe('WCard', () => {
  it('static card has no button semantics', () => {
    const w = mount(WCard, { slots: { default: 'Body' } })
    expect(w.attributes('role')).toBeUndefined()
    expect(w.attributes('tabindex')).toBeUndefined()
  })

  it('interactive card is a keyboard-operable button', async () => {
    const w = mount(WCard, { props: { interactive: true }, slots: { default: 'Body' } })
    expect(w.attributes('role')).toBe('button')
    expect(w.attributes('tabindex')).toBe('0')
    await w.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('click')).toHaveLength(1)
  })

  it('href renders a link', () => {
    const w = mount(WCard, { props: { href: '/post/1' } })
    expect(w.element.tagName).toBe('A')
    expect(w.attributes('role')).toBeUndefined()
  })

  it('media slot reserves aspect ratio; clicks in actions do not trigger the card', async () => {
    const w = mount(WCard, {
      props: { interactive: true, mediaRatio: '1:1' },
      slots: { media: () => h('img', { alt: '' }), actions: () => h('button', { id: 'act' }, 'Share') },
    })
    expect((w.get('.wk-aspect').element as HTMLElement).style.aspectRatio).toBe('1 / 1')
    await w.get('#act').trigger('click')
    expect(w.emitted('click')).toBeUndefined()
  })

  it('tilt adds the glare layer', () => {
    expect(mount(WCard, { props: { tilt: true } }).find('.wk-card__glare').exists()).toBe(true)
    expect(mount(WCard, { props: { tilt: true, glare: false } }).find('.wk-card__glare').exists()).toBe(false)
  })

  it('disabled interactive card: announced, not focusable, no click, no press, no tilt', async () => {
    const w = mount(WCard, { props: { interactive: true, disabled: true, tilt: true }, slots: { default: 'Body' } })
    expect(w.attributes('role')).toBe('button')
    expect(w.attributes('aria-disabled')).toBe('true')
    expect(w.attributes('tabindex')).toBeUndefined()
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-card--disabled']))
    expect(w.classes()).not.toContain('wk-card--interactive')
    expect(w.find('.wk-card__glare').exists()).toBe(false)
    await w.trigger('click')
    await w.trigger('keydown', { key: 'Enter' })
    await w.trigger('pointerdown')
    expect(w.emitted('click')).toBeUndefined()
    expect(w.attributes('data-pressed')).toBeUndefined()
    await w.setProps({ disabled: false })
    expect(w.attributes('tabindex')).toBe('0')
    expect(w.attributes('aria-disabled')).toBeUndefined()
  })

  it('disabled link drops its href but keeps link semantics', () => {
    const w = mount(WCard, { props: { href: '/post/1', disabled: true } })
    expect(w.element.tagName).toBe('A')
    expect(w.attributes('href')).toBeUndefined()
    expect(w.attributes('role')).toBe('link')
    expect(w.attributes('aria-disabled')).toBe('true')
  })

  it('disabled overlay: the button is natively disabled, the actions stay usable', async () => {
    const w = mount(WCard, {
      props: { interactive: true, disabled: true },
      slots: { header: 'Title', actions: () => h('button', { id: 'act' }, 'Share') },
    })
    expect(w.get('.wk-card__overlay').attributes('disabled')).toBeDefined()
    await w.get('.wk-card__overlay').trigger('click')
    expect(w.emitted('click')).toBeUndefined()
    expect(w.get('#act').attributes('disabled')).toBeUndefined()
  })
})

describe('WGlass', () => {
  it('falls back to frosted glass when SVG backdrop filters are unsupported (jsdom, Safari, Firefox)', () => {
    const w = mount(WGlass, { slots: { default: 'Hello' } })
    expect(w.classes()).toContain('wk-glass')
    expect(w.classes()).not.toContain('wk-glass--refraction')
    expect(w.find('filter').exists()).toBe(false)
    expect(w.text()).toBe('Hello')
    expect((w.element as HTMLElement).style.getPropertyValue('--wk-glass-radius')).toBe('24px')
  })
})

describe('WSpinner', () => {
  it('is decorative without a label, a progressbar with one', () => {
    expect(mount(WSpinner).attributes('aria-hidden')).toBe('true')
    const w = mount(WSpinner, { props: { label: 'Loading results' } })
    expect(w.attributes('role')).toBe('progressbar')
    expect(w.attributes('aria-label')).toBe('Loading results')
  })
})

describe('WThemeProvider', () => {
  it('sets theme / motion data attributes and resolves auto from the OS', async () => {
    setMedia('(prefers-color-scheme: dark)', true)
    const w = mount(WThemeProvider, { props: { theme: 'auto', motion: 'standard' } })
    await w.vm.$nextTick()
    expect(w.attributes('data-wk-theme')).toBe('dark')
    expect(w.attributes('data-wk-motion')).toBe('standard')
    setMedia('(prefers-color-scheme: dark)', false)
    await w.vm.$nextTick()
    expect(w.attributes('data-wk-theme')).toBe('light')
  })

  it('SSR: auto mode renders no data-wk-theme (the CSS media query decides); explicit modes do', async () => {
    const { createSSRApp, h } = await import('vue')
    const { renderToString } = await import('@vue/server-renderer')
    setMedia('(prefers-color-scheme: dark)', true)
    const auto = await renderToString(createSSRApp({ render: () => h(WThemeProvider, { theme: 'auto' }) }))
    expect(auto).not.toContain('data-wk-theme')
    const dark = await renderToString(createSSRApp({ render: () => h(WThemeProvider, { theme: 'dark' }) }))
    expect(dark).toContain('data-wk-theme="dark"')
    // seeds need a concrete mode for their inline variables
    const seeded = await renderToString(createSSRApp({ render: () => h(WThemeProvider, { theme: 'auto', seeds: { primary: '#e11d48' } }) }))
    expect(seeded).toContain('data-wk-theme="dark"')
    setMedia('(prefers-color-scheme: dark)', false)
  })

  it('reduced motion policy', async () => {
    setMedia('(prefers-reduced-motion: reduce)', true)
    const w = mount(WThemeProvider)
    expect(w.attributes('data-wk-reduced-motion')).toBe('true')
    await w.setProps({ reducedMotion: 'never' })
    expect(w.attributes('data-wk-reduced-motion')).toBeUndefined()
    setMedia('(prefers-reduced-motion: reduce)', false)
  })

  it('nested providers inherit and override config', () => {
    let seen: ReturnType<typeof useWaveKit> | undefined
    const Probe = { setup: () => ((seen = useWaveKit()), () => null) }
    mount(WThemeProvider, {
      props: { motion: 'standard', theme: 'dark' },
      slots: { default: () => h(WThemeProvider, { theme: 'light' }, { default: () => h(Probe) }) },
    })
    expect(seen?.theme).toBe('light')
    expect(seen?.motion).toBe('standard')
  })

  it('custom seeds emit generated colour variables', () => {
    const w = mount(WThemeProvider, { props: { theme: 'light', seeds: { primary: '#ff5500' } } })
    expect((w.element as HTMLElement).getAttribute('style')).toContain('--wk-color-primary')
  })
})

describe('WTransition', () => {
  it('renders a Transition / TransitionGroup with prefixed names', () => {
    const single = mount(WTransition, { props: { name: 'scale' }, slots: { default: () => h('div', { key: 1 }, 'x') } })
    expect(single.html()).toContain('x')
    const group = mount(WTransition, {
      global: { stubs: { 'transition-group': false, transition: false } },
      props: { name: 'fade-up', group: true, tag: 'ul', stagger: 40 },
      slots: { default: () => [h('li', { key: 1 }, 'a'), h('li', { key: 2 }, 'b')] },
    })
    expect(group.element.tagName).toBe('UL')
    expect(group.findAll('li')).toHaveLength(2)
  })
})
