/**
 * The SHIPPED CSS contract — what leaves the build must match what the sources declare.
 *
 * The flaw this pins: vite's default CSS minifier (lightningcss) treats `-webkit-backdrop-filter`
 * and `backdrop-filter` as one logical property and keeps ONLY the last declaration in source
 * order. Every frosted family that declares standard-first (`.wk-glass`, the OTP slots, the
 * field/radio/checkbox rings, the sliders, the popovers, the dialog scrim, …) shipped
 * `-webkit-`-only — correct in engines that alias the vendor property, silently blur-less in
 * engines that don't (Firefox; the headless build used for the live probes resolves computed
 * `backdrop-filter: none` for vendor-only rules). The builds now pin `cssMinify: 'esbuild'`,
 * which keeps both declarations, and the refraction reset (`glass.css`) resets both forms.
 *
 * This file reads the BUILT dist stylesheet; it skips when the packages have not been built
 * (the CI gate always builds first).
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// vitest may run with the package or the repo root as cwd — try both.
const dist = [resolve(process.cwd(), 'dist/wavekit-vue.css'), resolve(process.cwd(), 'packages/vue/dist/wavekit-vue.css')]
  .find((p) => existsSync(p))
const css = dist ? readFileSync(dist, 'utf8') : null

describe.skipIf(!css)('shipped CSS keeps both backdrop-filter forms', () => {
  // Brace-walk parsers mangle minified CSS — scan rule bodies with a flat regex instead.
  const rules: Array<[string, string]> = [...css!.matchAll(/([^{}@]+)\{([^{}]*)\}/g)]
    .map((m): [string, string] => [m[1] as string, m[2] as string])
    .map(([sel, body]) => [sel.trim(), body])

  it('no rule declares -webkit-backdrop-filter without the standard property beside it', () => {
    const vendorOnly = rules
      .filter(([, body]) => body.includes('-webkit-backdrop-filter') && !new RegExp('(^|;)\\s*backdrop-filter').test(body))
      .map(([sel]) => sel)
    expect(vendorOnly, `vendor-only frosted rules: ${vendorOnly.join(' | ')}`).toEqual([])
  })

  it('the frosted foundation carries the standard blur (the fallback frost)', () => {
    const glass = rules.find(([sel]) => sel === '.wk-glass')
    expect(glass).toBeTruthy()
    expect(glass![1]).toMatch(/backdrop-filter:\s*blur\(/)
  })

  it('the refraction reset clears both forms (no double frost under the SVG engine)', () => {
    const reset = rules.find(([sel]) => sel === '.wk-glass--refraction')
    expect(reset).toBeTruthy()
    expect(reset![1]).toMatch(/-webkit-backdrop-filter:\s*none/)
    expect(reset![1]).toMatch(/backdrop-filter:\s*none/)
  })
})
