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
  it('the dial restates the clarity washes for ambient glass, with the explicit-choice guard', () => {
    const glass = css('components/glass.css')
    const guard = ':not(.wk-glass--clarity-clear, .wk-glass--clarity-regular, .wk-glass--clarity-dense, .wk-glass-layer--thin, .wk-glass-layer--regular, .wk-glass-layer--thick, .wk-glass-layer--clear)'
    for (const [level, wash] of [
      ['clear', 'var(--wk-glass-wash-clear)'],
      ['regular', 'rgb(255 255 255 / 0.08)'],
      ['dense', 'var(--wk-glass-wash-dense)'],
    ] as const) {
      expect(glass).toContain(`[data-glass-clarity='${level}'] .wk-glass--light${guard} { --_wash: color-mix(in srgb, var(--wk-color-surface-container) ${wash}, transparent); }`.replace('color-mix(in srgb, var(--wk-color-surface-container) rgb(255 255 255 / 0.08), transparent)', 'rgb(255 255 255 / 0.08)'))
    }
    expect(glass).toContain(`[data-glass-clarity='clear'] .wk-glass--dark${guard} { --_wash: var(--wk-glass-dark-clear); }`)
    expect(glass).toContain(`[data-glass-clarity='dense'] .wk-glass--dark${guard} { --_wash: var(--wk-glass-dark-dense); }`)
    expect(glass).toContain(`[data-glass-clarity='regular'] .wk-glass--dark${guard} { --_wash: rgb(0 0 0 / 0.18); }`)
    // All six dial rules carry the same guard.
    expect(glass.match(/data-glass-clarity=/g)).toHaveLength(6)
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
