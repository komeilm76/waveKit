/**
 * Component CSS lives in @wavekit/core (framework-neutral) so every adapter (Vue today, React and
 * Angular later) ships identical styles. Guards: no SFC carries its own <style>, every component
 * stylesheet is listed in the index, and the index lists dependencies before dependents (cascade
 * order matters inside the `wavekit.components` layer).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const componentsDir = join(root, 'packages/vue/src/components')
const stylesDir = join(root, 'packages/core/src/styles/components')
const kebab = (n: string) => n.replace(/^W/, '').replace(/(?<!^)(?=[A-Z])/g, '-').toLowerCase()

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? vueFiles(p) : f.endsWith('.vue') ? [p] : []
  })
}

describe('component styles', () => {
  const sfcs = vueFiles(componentsDir)
  const index = readFileSync(join(stylesDir, 'index.css'), 'utf8')
  const order = [...index.matchAll(/@import '\.\/([\w-]+)\.css'/g)].map((m) => m[1]!)

  it('no Vue SFC contains a <style> block', () => {
    expect(sfcs.filter((f) => /<style[\s>]/.test(readFileSync(f, 'utf8')))).toEqual([])
  })

  it('every component stylesheet is imported exactly once by the index', () => {
    const files = readdirSync(stylesDir).filter((f) => f !== 'index.css').map((f) => f.replace(/\.css$/, ''))
    expect([...order].sort()).toEqual(files.sort())
  })

  it('imports dependencies before dependents', () => {
    const problems: string[] = []
    for (const f of sfcs) {
      const name = kebab(f.split('/').pop()!.replace('.vue', ''))
      const at = order.indexOf(name)
      if (at < 0) continue
      for (const [, dep] of readFileSync(f, 'utf8').matchAll(/import (\w+) from '\.\.?\/[^']*\.vue'/g)) {
        const d = order.indexOf(kebab(dep!))
        if (d > at) problems.push(`${kebab(dep!)} must come before ${name}`)
      }
    }
    expect(problems).toEqual([])
  })
})
