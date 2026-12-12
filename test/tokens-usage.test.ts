/**
 * Guards against token drift: every `var(--wk-*)` used by a component or stylesheet must be
 * defined somewhere (generated tokens.css, base/motion css, or set at runtime by code).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../packages/', import.meta.url))
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(vue|css|ts)$/.test(f) && !/\.(test|stories)\.ts$/.test(f)) out.push(p)
  }
  return out
}

describe('design token usage', () => {
  it('every referenced --wk-* custom property is defined', () => {
    const files = [...walk(join(root, 'core/src')), ...walk(join(root, 'vue/src'))]
    const used = new Map<string, string>()
    const defined = new Set<string>()
    for (const f of files) {
      const s = readFileSync(f, 'utf8')
      for (const m of s.matchAll(/var\((--wk-[a-z0-9-]+)/g)) if (!used.has(m[1]!)) used.set(m[1]!, relative(root, f))
      for (const m of s.matchAll(/(--wk-[a-z0-9-]+)\s*:/g)) defined.add(m[1]!)
      for (const m of s.matchAll(/['"`](--wk-[a-z0-9-]+)['"`]/g)) defined.add(m[1]!)
    }
    // `var(--wk-color-${role})` → prefix "--wk-color-": a dynamic family, valid if any member exists
    // Opt-in component hooks: set by the author, read with a fallback (`var(--wk-card-radius, …)`), so
    // never defined by waveKit itself. Each must be documented with its component.
    const hooks = new Set(['--wk-card-radius'])
    for (const h of hooks) defined.add(h)
    const ok = (v: string) => (v.endsWith('-') ? [...defined].some((d) => d.startsWith(v)) : defined.has(v))
    const missing = [...used].filter(([v]) => !ok(v)).map(([v, f]) => `${v} (${f})`)
    expect(missing).toEqual([])
    expect(used.size).toBeGreaterThan(50)
  })
})
