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

/**
 * The top-level blocks of a stylesheet (comments and strings skipped), or the reason it does not
 * parse: a stray `}` closes the layer early, and every rule after it then leaves the layer (it
 * would beat utilities and the user's own unlayered CSS), or stops the whole file loading in Vite.
 */
function topLevel(css: string): string[] | string {
  const blocks: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < css.length; i++) {
    const c = css[i]
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2)
      if (end < 0) return 'unclosed comment'
      i = end + 1
      if (depth === 0) start = i + 1
    } else if (c === '"' || c === "'") {
      const end = css.indexOf(c, i + 1)
      if (end < 0) return 'unclosed string'
      i = end
    } else if (c === '{') {
      if (depth === 0) blocks.push(css.slice(start, i).trim())
      depth++
    } else if (c === '}') {
      depth--
      if (depth < 0) return `unexpected } at line ${css.slice(0, i).split('\n').length}`
      if (depth === 0) start = i + 1
    } else if (c === ';' && depth === 0) start = i + 1
  }
  return depth === 0 ? blocks : `${depth} unclosed {`
}

describe('stylesheet structure', () => {
  const files = [
    ...readdirSync(stylesDir)
      .filter((f) => f.endsWith('.css') && f !== 'index.css')
      .map((f) => join(stylesDir, f)),
    join(root, 'packages/core/src/styles/preferences.css'),
  ]

  it('every component stylesheet (and preferences.css) is balanced, its rules all inside a layer', () => {
    const bad = files.flatMap((f) => {
      const blocks = topLevel(readFileSync(f, 'utf8'))
      if (typeof blocks === 'string') return [`${f}: ${blocks}`]
      // At the top: the layer, and the registrations and keyframes that layers do not scope.
      return blocks.filter((b) => !/^@(layer|property|keyframes)\b/.test(b)).map((b) => `${f}: unlayered ${b.slice(0, 60)}`)
    })
    expect(bad).toEqual([])
  })

  it('the checker catches a stray brace', () => {
    expect(topLevel('@layer a { .x { color: red; } } }')).toMatch(/unexpected \}/)
    expect(topLevel('@layer a { .x { color: red; }\n}\n.y { color: blue; }')).toEqual(['@layer a', '.y'])
    expect(topLevel("@layer a { .x::after { content: '}'; } /* } */ }")).toEqual(['@layer a'])
  })
})
