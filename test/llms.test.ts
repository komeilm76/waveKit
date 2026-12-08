/** llms.txt follows llmstxt.org v2.1: H1, blockquote, then H2 sections of `- [name](url): notes`. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { renderLlmsFiles, renderLlmsTxt } from '../packages/vue/scripts/llms.ts'

const meta = JSON.parse(readFileSync(fileURLToPath(new URL('../packages/vue/component-meta.json', import.meta.url)), 'utf8'))

describe('llms.txt', () => {
  const txt = renderLlmsTxt(meta)
  const lines = txt.split('\n')
  it('has exactly one H1 first, then a blockquote summary', () => {
    expect(lines[0]).toBe('# WaveKit')
    expect(lines.filter((l) => /^# /.test(l))).toHaveLength(1)
    expect(lines.find((l) => l.startsWith('>'))).toMatch(/^> WaveKit is/)
  })
  it('uses only H2 section headings and well-formed link lists', () => {
    expect(lines.filter((l) => /^#{2,} /.test(l)).every((l) => l.startsWith('## '))).toBe(true)
    const sections = lines.filter((l) => l.startsWith('## ')).map((l) => l.slice(3))
    expect(sections).toEqual(['Docs', 'Components', 'Optional'])
    const afterFirstH2 = lines.slice(lines.findIndex((l) => l.startsWith('## ')))
    for (const l of afterFirstH2.filter((x) => x.startsWith('- '))) expect(l).toMatch(/^- \[[^\]]+\]\([^)\s]+\): \S/)
  })
  it('links every component to an existing generated page, with one-line notes', () => {
    const files = renderLlmsFiles(meta)
    for (const c of meta.components as Array<{ name: string }>) {
      expect(txt).toContain(`- [${c.name}](components/${c.name}.md): `)
      expect(files[`components/${c.name}.md`]).toMatch(new RegExp(`^# ${c.name}\\n`))
    }
    expect(lines.filter((l) => l.startsWith('- [W')).every((l) => !l.includes('\n') && l.length < 400)).toBe(true)
    expect(files['llms-full.txt']).toContain('### WThemeEditor')
    expect(files['llms-full.txt']).toContain('### useForm')
  })
})
