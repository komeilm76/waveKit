/**
 * Escaped backticks (a backslash before a backtick) crept into doc comments and markdown more than
 * once, from text written through shell heredocs. Storybook shows story JSDoc as the description
 * and GitHub renders the markdown, so they appear with a literal backslash. Inside a template literal
 * the escape is legitimate, so only comment lines (starting with a slash-star-star or a star) and
 * markdown files are checked.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const skip = new Set(['node_modules', 'dist', '.git', '.arena', '_shots', 'storybook-static', 'coverage'])
const ESC = '\\`'

function walk(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((f) => {
    if (skip.has(f)) return []
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p, ext) : ext.test(f) ? [p] : []
  })
}

describe('no escaped backticks in docs', () => {
  it('doc comments in package sources', () => {
    const srcs = readdirSync(join(root, 'packages')).map((d) => join(root, 'packages', d, 'src'))
    const hits = srcs.filter((d) => statSync(d, { throwIfNoEntry: false })?.isDirectory()).flatMap((d) => walk(d, /\.(ts|tsx|vue)$/)).flatMap((p) =>
      readFileSync(p, 'utf8')
        .split('\n')
        .flatMap((l, i) => (/^\s*(\/\*\*|\*)/.test(l) && l.includes(ESC) ? [`${relative(root, p)}:${i + 1}`] : [])),
    )
    expect(hits).toEqual([])
  })

  // Storybook renders story JSDoc and `docs.description` strings as markdown, where a bare `<main>`
  // becomes a real element in the docs page (a <main> inside a <p>: a hydration error and broken text).
  it('no raw HTML tags in story descriptions (tags go in code spans)', () => {
    const stories = walk(join(root, 'packages'), /\.stories\.ts$/)
    const tag = /<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^>]*)?\/?>/
    const hits = stories.flatMap((p) => {
      const src = readFileSync(p, 'utf8')
      const blocks = [...src.matchAll(/\/\*\*([\s\S]*?)\*\//g)].map((m) => m[1]!)
      const descriptions = [...src.matchAll(/(?:component|story):\s*\n?\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!)
      return [...blocks, ...descriptions].filter((b) => tag.test(b.replace(/`[^`]*`/g, ''))).map((b) => `${relative(root, p)}: ${b.trim().slice(0, 80)}`)
    })
    expect(hits).toEqual([])
  })

  it('markdown files', () => {
    const files = [...walk(join(root, 'docs'), /\.md$/), join(root, 'README.md')]
    const hits = files.filter((p) => readFileSync(p, 'utf8').includes(ESC)).map((p) => relative(root, p))
    expect(hits).toEqual([])
  })
})
