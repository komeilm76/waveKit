/**
 * Loads @wavekit/vue/component-meta.json (generated from the SFCs by vue-component-meta).
 * Resolved from the user's project first (their installed version is the truth), then from
 * the CLI's own dependency tree.
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import type { Io } from './io.ts'

export interface PropMeta { name: string; type: string; required: boolean; default?: string; description: string }
export interface ComponentMeta {
  name: string
  file: string
  description: string
  props: PropMeta[]
  events: Array<{ name: string; type: string; description: string }>
  slots: Array<{ name: string; type: string; description: string }>
  exposed: string[]
}
export interface WaveKitMeta {
  package: string
  version: string
  components: ComponentMeta[]
  composables: Array<{ name: string; description: string }>
  directives: Array<{ name: string; description: string }>
}

export async function loadMeta(io: Io): Promise<WaveKitMeta | null> {
  const bases = [path.join(io.cwd, 'package.json'), import.meta.url]
  for (const base of bases) {
    try {
      const file = createRequire(base).resolve('@wavekit/vue/component-meta.json')
      return JSON.parse(await io.readFile(file)) as WaveKitMeta
    } catch {
      /* try next */
    }
  }
  return null
}

/** `button`, `w-button`, `WButton` → the component (case-insensitive). */
export function findComponent(meta: WaveKitMeta, name: string): ComponentMeta | undefined {
  const key = name.trim().replace(/^<|\/?>$/g, '').replace(/-/g, '').toLowerCase()
  return meta.components.find((c) => c.name.toLowerCase() === key || c.name.toLowerCase() === `w${key}`)
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ')

/** Markdown API reference for one component (shared by the MCP server and llms-full.txt). */
export function componentMarkdown(c: ComponentMeta, headingLevel = 1): string {
  const h = '#'.repeat(headingLevel)
  const out = [`${h} ${c.name}`, '', c.description, '']
  if (c.props.length) {
    out.push(`${h}# Props`, '', '| Prop | Type | Default | Description |', '| --- | --- | --- | --- |')
    for (const p of c.props) out.push(`| \`${p.name}\`${p.required ? ' (required)' : ''} | \`${cell(p.type)}\` | ${p.default ? `\`${cell(p.default)}\`` : ''} | ${cell(p.description)} |`)
    out.push('')
  }
  if (c.events.length) {
    out.push(`${h}# Events`, '', '| Event | Payload | Description |', '| --- | --- | --- |')
    for (const e of c.events) out.push(`| \`${e.name}\` | \`${cell(e.type)}\` | ${cell(e.description)} |`)
    out.push('')
  }
  if (c.slots.length) {
    out.push(`${h}# Slots`, '', '| Slot | Props | Description |', '| --- | --- | --- |')
    for (const s of c.slots) out.push(`| \`${s.name}\` | \`${cell(s.type)}\` | ${cell(s.description)} |`)
    out.push('')
  }
  if (c.exposed.length) out.push(`${h}# Exposed`, '', c.exposed.map((e) => `\`${e}\``).join(', '), '')
  const model = c.props.some((p) => p.name === 'modelValue')
  out.push(`${h}# Usage`, '', '```vue', '<script setup lang="ts">', `import { ${c.name} } from '@wavekit/vue'`, '</script>', '', `<template>`, `  <${c.name}${model ? ' v-model="value"' : ''} />`, '</template>', '```', '')
  return out.join('\n')
}

/** One-line summary: the first sentence of the first paragraph (wrapped lines joined). */
export function summary(description: string): string {
  const paragraph = description.split(/\n\s*\n|\n\s*[-*] /)[0] ?? ''
  const text = paragraph.replace(/\s+/g, ' ').replace(/^W\w+\s+—\s+/, '').trim()
  const sentence = /^(.+?[.!?])(\s|$)/.exec(text)?.[1] ?? text
  return sentence.length > 180 ? `${sentence.slice(0, 177).trimEnd()}…` : sentence
}
