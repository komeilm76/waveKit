/**
 * llms.txt (llmstxt.org v2.1) for WaveKit, rendered from component-meta.json:
 *  - /llms.txt           index: H1, blockquote summary, notes, H2 sections of `- [name](url): notes`
 *  - /llms-full.txt      every component's API in one Markdown file
 *  - /components/<W>.md  one Markdown page per component
 * Served from Storybook's static root (see .storybook/main.ts → staticDirs).
 */
import { componentMarkdown, summary, type WaveKitMeta } from '../../cli/src/meta.ts'

const SUMMARY =
  'WaveKit is a motion-first, touch-native, accessible UI kit. Vue 3 today (React and Angular adapters share the same framework-neutral core and CSS). Spring-physics motion compiled to CSS linear(), M3 Expressive shapes, liquid glass with fallbacks, OKLCH themes that pass WCAG AA by construction, 48 px touch targets and mouse/touch/keyboard parity.'

const NOTES = [
  'Components are prefixed `W` and imported from `@wavekit/vue`; styles once via `@wavekit/vue/styles.css`.',
  'Install the plugin with `app.use(createWaveKit({ theme: "auto", motion: "expressive" }))`, or use the Nuxt module `@wavekit/nuxt` (auto-imports).',
  'Two-way bindings use `v-model` (`modelValue` / `update:modelValue`). Icon-only buttons need `aria-label`.',
  'Theme with `<WThemeProvider preset="ocean">` / `:seeds` / `:roundness`, or generate CSS with `npx @wavekit/cli theme`.',
  'An MCP server with the exact component API is available: `npx @wavekit/cli mcp`.',
]

export function renderLlmsTxt(meta: WaveKitMeta): string {
  const out = [`# WaveKit`, '', `> ${SUMMARY}`, '', ...NOTES.map((n) => `- ${n}`), '']
  out.push('## Docs', '', '- [Full API reference](llms-full.txt): props, events, slots and exposed methods of every component in one file', '')
  out.push('## Components', '', ...meta.components.map((c) => `- [${c.name}](components/${c.name}.md): ${summary(c.description)}`), '')
  out.push('## Optional', '', ...meta.composables.map((c) => `- [${c.name}](llms-full.txt#${c.name.toLowerCase()}): ${summary(c.description)}`), '')
  return out.join('\n')
}

export function renderLlmsFull(meta: WaveKitMeta): string {
  const out = [`# WaveKit ${meta.version} — full API reference`, '', `> ${SUMMARY}`, '', ...NOTES.map((n) => `- ${n}`), '', '## Components', '']
  for (const c of meta.components) out.push(componentMarkdown(c, 3))
  out.push('## Composables', '')
  for (const c of meta.composables) out.push(`### ${c.name}`, '', c.description, '')
  out.push('## Directives', '')
  for (const d of meta.directives) out.push(`### ${d.name}`, '', d.description, '')
  return out.join('\n')
}

export function renderLlmsFiles(meta: WaveKitMeta): Record<string, string> {
  const files: Record<string, string> = { 'llms.txt': renderLlmsTxt(meta), 'llms-full.txt': renderLlmsFull(meta) }
  for (const c of meta.components) files[`components/${c.name}.md`] = componentMarkdown(c)
  return files
}
