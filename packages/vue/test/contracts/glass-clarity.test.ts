/**
 * The site-wide transparency dial (iOS 27's system slider) and the darkened edge of the rim pair.
 *
 * iOS 27 replaced the binary Reduce-Transparency gap with a graduated slider (ultra-clear →
 * fully tinted, sources/11). The kit's spectrum already existed per material (`clarity`:
 * clear/regular/dense in the material system); the dial connects it site-wide: a provider with
 * `glassClarity` writes `[data-glass-clarity]` on its root — the `[data-density]` pattern — and
 * every ambient glass surface (a `WGlass` without its own material or layer level) takes that
 * clarity's wash as its default. Explicit choices always win, `regular` restates the base washes
 * so a nested provider can block an inherited dial, and `prefers-reduced-transparency`
 * (preferences.css) still forces every glass opaque.
 *
 * The rim model is the iOS 27 pair: the bright specular highlight (the rim map / fallback
 * hairlines, existing) and the darkened edge — a 1 px dark band just inside the rim, token-driven
 * (`--wk-glass-edge-shade`), painting above the wash and the refracted backdrop, under the
 * decorative spans and the content.
 */
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { resolveProviderConfig, defaultConfig } from '@wavekit/core'
import WGlass from '../../src/components/WGlass/WGlass.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'

const styles = join(__dirname, '../../../core/src/styles')
const css = (name: string) => readFileSync(join(styles, name), 'utf8')

describe('provider wiring', () => {
  it('glassClarity cascades through resolveProviderConfig and can be blocked by a nested provider', () => {
    const inherited = resolveProviderConfig({ ...defaultConfig, glassClarity: 'clear' }, {})
    expect(inherited.config.glassClarity).toBe('clear')
    const overridden = resolveProviderConfig({ ...defaultConfig, glassClarity: 'clear' }, { glassClarity: 'regular' })
    expect(overridden.config.glassClarity).toBe('regular')
    const unset = resolveProviderConfig({ ...defaultConfig }, {})
    expect(unset.config.glassClarity).toBeUndefined()
  })

  it('WThemeProvider writes [data-glass-clarity] on its root; unset inherits, explicit regular blocks', () => {
    expect(mount(WThemeProvider, { props: { glassClarity: 'clear' } }).attributes('data-glass-clarity')).toBe('clear')
    expect(mount(WThemeProvider, { props: { glassClarity: 'dense' } }).attributes('data-glass-clarity')).toBe('dense')
    expect(mount(WThemeProvider, { props: { glassClarity: 'regular' } }).attributes('data-glass-clarity')).toBe('regular')
    expect(mount(WThemeProvider).attributes('data-glass-clarity')).toBeUndefined()
    // A nested provider with an explicit level emits the attribute on its own root only.
    const Host = defineComponent({
      setup: () => () =>
        h(WThemeProvider, { glassClarity: 'clear' }, { default: () => [h(WThemeProvider, { glassClarity: 'dense' })] }),
    })
    const w = mount(Host)
    const outer = w.findComponent(WThemeProvider)
    const inner = w.findAllComponents(WThemeProvider)[1]
    expect(outer.attributes('data-glass-clarity')).toBe('clear')
    expect(inner?.attributes('data-glass-clarity')).toBe('dense')
    expect(inner?.element.parentElement?.closest('[data-glass-clarity="clear"]')).toBeTruthy()
  })
})

describe('CSS contract', () => {
  it('the dial defines the ambient wash as a custom property; the base washes read it with their defaults', () => {
    const glass = css('components/glass.css')
    // The three attribute rules define the ambient vars (both tints per level).
    expect(glass).toContain("[data-glass-clarity='clear'] {\n    --wk-glass-ambient-wash-light: color-mix(in srgb, var(--wk-color-surface-container) var(--wk-glass-wash-clear), transparent);\n    --wk-glass-ambient-wash-dark: var(--wk-glass-dark-clear);\n  }")
    expect(glass).toContain("[data-glass-clarity='regular'] {\n    --wk-glass-ambient-wash-light: rgb(255 255 255 / 0.08);\n    --wk-glass-ambient-wash-dark: rgb(0 0 0 / 0.18);\n  }")
    expect(glass).toContain("[data-glass-clarity='dense'] {\n    --wk-glass-ambient-wash-light: color-mix(in srgb, var(--wk-color-surface-container) var(--wk-glass-wash-dense), transparent);\n    --wk-glass-ambient-wash-dark: var(--wk-glass-dark-dense);\n  }")
    // The base washes consume the inherited var; the fallback IS the base wash.
    expect(glass).toContain('.wk-glass--light { --_wash: var(--wk-glass-ambient-wash-light, rgb(255 255 255 / 0.08)); }')
    expect(glass).toContain('.wk-glass--dark { --_wash: var(--wk-glass-ambient-wash-dark, rgb(0 0 0 / 0.18)); color: #fff; }')
    // No guard lists, no --_wash overrides from the dial: explicit washes win by construction.
    expect(glass.match(/data-glass-clarity=/g)).toHaveLength(3)
  })

  it('explicit washes are direct --_wash declarations the dial cannot reach (menu, filled button, search)', () => {
    // jsdom does not resolve custom-property cascades, so the behavioural end-state is verified
    // in the live-browser probe; here the mechanism is pinned textually: the dial's ONLY output
    // is the ambient vars (asserted above), and the explicit washes set --_wash directly at a
    // specificity above the base rule — the invariant that makes them dial-proof by construction.
    const menu = css('components/menu.css')
    expect(menu).toContain('.wk-menu__glass.wk-glass--light { --_wash: ')
    const button = css('components/button.css')
    expect(button).toContain('.wk-button--glass.wk-button--filled')
    expect(button).toMatch(/wk-button--glass[^{]*> \.wk-glass-layer { --_wash: /)
    const search = css('components/search.css')
    expect(search).toMatch(/wk-glass-layer\.wk-glass--light { --_wash: /)
  })

  it('the darkened edge is a token-driven 1 px band inside the rim, on every glass surface', () => {
    const tokens = css('tokens.css')
    expect(tokens).toContain('--wk-glass-edge-shade: 0.14')
    const glass = css('components/glass.css')
    expect(glass).toContain('box-shadow: inset 0 0 1px rgb(0 0 0 / var(--wk-glass-edge-shade, 0.14));')
    // It paints on the glass itself (::before), not on a decorative child that some engines omit.
    expect(glass).toMatch(/\.wk-glass::before \{[^}]*box-shadow: inset 0 0 1px rgb\(0 0 0 \/ var\(--wk-glass-edge-shade, 0\.14\)\);/)
    expect(glass).toMatch(/\.wk-glass::before \{[^}]*pointer-events: none;/)
  })

  it('reduced transparency still forces the glass opaque (the dial cannot fight the user)', () => {
    const preferences = css('preferences.css')
    expect(preferences).toMatch(/@media \(prefers-reduced-transparency: reduce\) \{[^{]*\{[^}]*backdrop-filter: none !important/)
    expect(preferences).toContain('background-color: var(--wk-color-surface-container-high) !important;')
  })
})
