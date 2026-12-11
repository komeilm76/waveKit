import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { WFooter, WFooterLinks, WNavigationScaffold } from '../../src/index.ts'

const coreCss = (f: string) => readFileSync(join(__dirname, `../../../core/src/styles/components/${f}.css`), 'utf8')

describe('WFooter', () => {
  it('is a <footer> with only the areas that have content', () => {
    const w = mount(WFooter, { slots: { legal: '© 2026' } })
    expect(w.element.tagName).toBe('FOOTER')
    expect(w.find('.wk-footer__main').exists()).toBe(false)
    expect(w.find('.wk-footer__legal').text()).toBe('© 2026')
    expect(w.find('.wk-footer__end').exists()).toBe(false)
    expect(w.classes()).toEqual(['wk-footer', 'wk-footer--surface'])
  })

  it('places start, columns, legal and end', () => {
    const w = mount(WFooter, { slots: { start: '<b class="brand" />', default: '<i class="col" /><i class="col" />', legal: '<span class="c" />', end: '<span class="e" />' } })
    expect(w.find('.wk-footer__main .wk-footer__start .brand').exists()).toBe(true)
    expect(w.findAll('.wk-footer__main .wk-footer__columns .col')).toHaveLength(2)
    expect(w.find('.wk-footer__bottom .wk-footer__legal .c').exists()).toBe(true)
    expect(w.find('.wk-footer__bottom .wk-footer__end .e').exists()).toBe(true)
  })

  it('as="div", color, dense and maxWidth', () => {
    const w = mount(WFooter, { props: { as: 'div', color: 'inverse', dense: true, maxWidth: 960 }, slots: { legal: 'x' } })
    expect(w.element.tagName).toBe('DIV')
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-footer--inverse', 'wk-footer--dense']))
    expect((w.element as HTMLElement).style.getPropertyValue('--_max')).toBe('960px')
    expect((mount(WFooter, { props: { maxWidth: '70rem' } }).element as HTMLElement).style.getPropertyValue('--_max')).toBe('70rem')
  })

  it('CSS: balanced link columns — four go 4 → 2 → 1 (never 3 + 1), counts never exceed the links', () => {
    const css = coreCss('footer')
    const block = (w: number) => [...css.matchAll(new RegExp(`@container wk-footer-columns \\(min-width: ${w}px\\) \\{([\\s\\S]*?)\\n  \\}`, 'g'))].map((m) => m[1]).join('\n')
    expect(css).toMatch(/\.wk-footer__columns \{[^}]*container: wk-footer-columns \/ inline-size/)
    expect(css).toMatch(/\.wk-footer__columns > \* \{[^}]*--_c: 1;[^}]*flex: 0 0 calc\(\(100% - \(var\(--_c\) - 1\) \* var\(--_cg\)\) \/ var\(--_c\)\)/)
    // 528 px fits three, but four links there would leave one alone: two per row instead.
    expect(block(528)).toMatch(/:has\(> :nth-child\(4\):last-child\)[^{]*\{ --_c: 2; \}/)
    expect(block(712)).toMatch(/:has\(> :nth-child\(4\):last-child\)[^{]*\{ --_c: 4; \}/)
    // five links: 3 + 2 between 712 and 896 (not 4 + 1), all five from 896
    expect(block(712)).toMatch(/:has\(> :nth-child\(5\):last-child\)[^{]*\{ --_c: 3; \}/)
    expect(block(896)).toMatch(/:has\(> :nth-child\(5\):last-child\) > \* \{ --_c: 5; \}/)
    // two and three links are capped at their own count
    expect(block(344)).toMatch(/:has\(> :nth-child\(2\):last-child\) > \* \{ --_c: 2; \}/)
    expect(block(528)).toMatch(/:has\(> :nth-child\(3\):last-child\) > \* \{ --_c: 3; \}/)
  })

  it('CSS: the divider above the bottom bar exists only when there is content above it; inverse adapts the focus ring', () => {
    const css = coreCss('footer')
    expect(css).toMatch(/\.wk-footer__main \+ \.wk-footer__bottom \{[^}]*border-block-start: 1px solid/)
    expect(css).toMatch(/\.wk-footer--inverse \{[^}]*--wk-focus-ring-color: var\(--wk-color-inverse-primary\)/)
    // Nested controls read the flipped content tokens; no token refers back to a token it overrides.
    expect(css).toMatch(/\.wk-footer--inverse \{[^}]*--wk-color-on-surface-variant: var\(--wk-color-inverse-on-surface\)/)
    expect(css).toMatch(/\.wk-footer--inverse \{[^}]*--wk-color-primary: var\(--wk-color-inverse-primary\);[^}]*--wk-color-on-primary: var\(--wk-color-inverse-surface\)/)
    expect(css).not.toMatch(/\.wk-footer--inverse \{[^}]*--wk-color-inverse-[a-z-]+:/)
    expect(css).toMatch(/\.wk-footer :is\(\.wk-footer__legal, \.wk-footer__end\) > a:not\(\[class\]\) \{[^}]*min-block-size: 24px/)

  })
})

describe('WFooterLinks', () => {
  it('a heading and a list (no nav landmark per column)', () => {
    const w = mount(WFooterLinks, { props: { title: 'Product', items: [{ label: 'Pricing', href: '/pricing' }, { label: 'Docs', href: '/docs' }] } })
    expect(w.find('h2.wk-footer-links__title').text()).toBe('Product')
    expect(w.find('nav').exists()).toBe(false)
    const links = w.findAll('ul.wk-footer-links__list > li > a.wk-footer-links__link')
    expect(links.map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['Pricing', '/pricing'],
      ['Docs', '/docs'],
    ])
  })

  it('titleTag sets the heading level', () => {
    expect(mount(WFooterLinks, { props: { title: 'x', titleTag: 'h3' } }).find('h3').exists()).toBe(true)
  })

  it('current page: aria-current; external: new tab, safe rel, announced', () => {
    const w = mount(WFooterLinks, { props: { items: [{ label: 'Pricing', href: '/p', current: true }, { label: 'GitHub', href: 'https://github.com', external: true }], externalLabel: '(neuer Tab)' } })
    const [cur, ext] = w.findAll('a')
    expect(cur!.attributes('aria-current')).toBe('page')
    expect(cur!.attributes('target')).toBeUndefined()
    expect(ext!.attributes()).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' })
    expect(ext!.find('.wk-visually-hidden').text()).toBe('(neuer Tab)')
    expect(ext!.find('.wk-footer-links__external').attributes('aria-hidden')).toBe('true')
  })

  it('to: a router link when the app has one, else a plain href (string locations only)', () => {
    const RouterLink = defineComponent({ name: 'RouterLink', props: { to: { type: [String, Object], required: true } }, setup: (p, { slots }) => () => h('a', { href: `#router:${JSON.stringify(p.to)}`, class: 'rl' }, slots.default?.()) })
    const routed = mount(WFooterLinks, { props: { items: [{ label: 'Inbox', to: { name: 'inbox' } }, { label: 'Out', to: '/x', external: true }] }, global: { components: { RouterLink } } })
    const [a, b] = routed.findAll('a')
    expect(a!.classes()).toContain('rl')
    expect(a!.attributes('href')).toBe('#router:{"name":"inbox"}')
    expect(b!.classes()).not.toContain('rl') // external links never go through the router
    expect(b!.attributes('href')).toBe('/x')
    const plain = mount(WFooterLinks, { props: { items: [{ label: 'A', to: '/a' }, { label: 'B', to: { name: 'b' } }] } })
    expect(plain.findAll('a').map((x) => x.attributes('href'))).toEqual(['/a', undefined])
  })

  it('the default slot follows the list; no list without items', () => {
    const w = mount(WFooterLinks, { props: { title: 'Follow' }, slots: { default: '<p class="extra">x</p>' } })
    expect(w.find('ul').exists()).toBe(false)
    expect(w.find('.extra').exists()).toBe(true)
  })

  it('CSS: links are 32 px targets, underlined on hover/focus/active and when current (not colour alone)', () => {
    const css = coreCss('footer')
    expect(css).toMatch(/\.wk-footer-links__link \{[^}]*min-block-size: 32px/)
    expect(css).toMatch(/\.wk-footer-links__link\[aria-current='page'\] \{[^}]*text-decoration-color: currentColor/)
    expect(css).toMatch(/\.wk-footer-links__link:focus-visible \{[^}]*outline:/)
  })
})

describe('WNavigationScaffold footer slot', () => {
  it('renders the footer after <main>, outside it (so it is the contentinfo landmark)', () => {
    const w = mount(WNavigationScaffold, { props: { items: [{ value: 'a', label: 'A' }], layout: 'bar' }, slots: { default: '<p>c</p>', footer: () => h(WFooter, null, { legal: () => 'x' }) } })
    const main = w.find('main')
    const footer = w.find('footer.wk-footer')
    expect(footer.exists()).toBe(true)
    expect(main.element.contains(footer.element)).toBe(false)
    expect(main.element.nextElementSibling).toBe(footer.element)
  })
  it('CSS: the bottom-bar clearance is on the body, so the footer clears the bar too', () => {
    const css = coreCss('navigation-scaffold')
    expect(css).toMatch(/\.wk-scaffold--bar \.wk-scaffold__body \{ padding-block-end: calc\(80px/)
    expect(css).not.toMatch(/\.wk-scaffold--bar \.wk-scaffold__main \{ padding-block-end/)
  })
  it('CSS: nav items use the 16 px label line height, so the bar is 80 px and the clearance matches', () => {
    // `font: inherit` would bring the body's 24 px line height: 12 + 32 + 4 + 24 + 16 = 88 px > 80.
    expect(coreCss('nav-item')).toMatch(/\.wk-nav-item \{[^}]*font: inherit;[^}]*line-height: var\(--wk-type-label-md-line-height\)/)
    expect(coreCss('nav-item')).toMatch(/\.wk-nav-item--bar \{[^}]*padding-block: 12px 16px/)
  })
})
