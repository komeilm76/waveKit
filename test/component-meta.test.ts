/**
 * component-meta.json (props/events/slots of every component, extracted by vue-component-meta)
 * feeds the MCP server, llms.txt and the Nuxt module. It is generated — this guard fails when a
 * component's API changed without `npm run meta -w @wavekit/vue`.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { collectMeta, exportedComponents, leadingDoc } from '../packages/vue/scripts/component-meta.ts'

const file = fileURLToPath(new URL('../packages/vue/component-meta.json', import.meta.url))

describe('component-meta.json', () => {
  it('is in sync with the component sources', { timeout: 120_000 }, () => {
    const committed = JSON.parse(readFileSync(file, 'utf8'))
    const fresh = JSON.parse(JSON.stringify(collectMeta()))
    expect(fresh, 'stale: run `npm run meta -w @wavekit/vue`').toEqual(committed)
  })
  it('covers every exported component with a description', () => {
    const meta = JSON.parse(readFileSync(file, 'utf8')) as { components: Array<{ name: string; description: string; props: Array<{ type: string }> }> }
    const index = readFileSync(fileURLToPath(new URL('../packages/vue/src/index.ts', import.meta.url)), 'utf8')
    // independent of the generator's parser: every `default as W…` export in the index
    const exported = [...index.matchAll(/default as (W\w+)/g)].map((m) => m[1])
    expect(meta.components.map((c) => c.name)).toEqual(exported)
    expect(exportedComponents(index).map(([n]) => n)).toEqual(exported)
    for (const c of meta.components) expect(c.description, c.name).toMatch(new RegExp(`^${c.name}\\b|\\w`))
    // aliases are expanded and booleans normalized
    const types = meta.components.flatMap((c) => c.props.map((p) => p.type))
    expect(types.some((t) => t.includes('false | true'))).toBe(false)
  })
  it('leadingDoc finds the component block even after imports or in a plain <script>', () => {
    expect(leadingDoc(`<script setup lang="ts">\nimport x from 'y'\n/**\n * WFoo — does foo.\n */\n</script>`, 'WFoo')).toBe('WFoo — does foo.')
    expect(leadingDoc(`<script lang="ts">\n/** First. */\n</script><script setup>/** WBar — bar. */</script>`, 'WBar')).toBe('WBar — bar.')
    expect(leadingDoc('<template><div /></template>')).toBe('')
  })
})
