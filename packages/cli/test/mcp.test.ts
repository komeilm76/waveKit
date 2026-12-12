import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createMcpServer, SUPPORTED_VERSIONS, type Response } from '../src/mcp/server.ts'
import { serveStdio } from '../src/mcp/server.ts'
import { TOOLS } from '../src/mcp/tools.ts'
import { componentMarkdown, findComponent, loadMeta, summary, type WaveKitMeta } from '../src/meta.ts'
import { memIo } from './helpers.ts'

const meta = JSON.parse(readFileSync(fileURLToPath(new URL('../../vue/component-meta.json', import.meta.url)), 'utf8')) as WaveKitMeta
const server = createMcpServer({ meta: async () => meta })
const modern = (extra: Record<string, unknown> = {}) => ({
  _meta: {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' },
    'io.modelcontextprotocol/clientCapabilities': {},
  },
  ...extra,
})
let n = 0
const call = async (method: string, params?: Record<string, unknown>) => (await server.handle({ jsonrpc: '2.0', id: ++n, method, params })) as Response
const tool = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await call('tools/call', modern({ name, arguments: args }))
  const res = r.result as { content: Array<{ text: string }>; isError: boolean }
  return { text: res.content[0]!.text, isError: res.isError }
}

describe('MCP protocol', () => {
  it('server/discover (modern) lists versions, capabilities and serverInfo', async () => {
    const r = await call('server/discover', modern())
    expect(r.result).toMatchObject({
      resultType: 'complete',
      supportedVersions: SUPPORTED_VERSIONS,
      capabilities: { tools: {} },
      _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'wavekit' } },
    })
    expect(r.result!.instructions).toContain('get_component')
  })
  it('rejects an unsupported protocol version with -32022 + supported list', async () => {
    const r = await call('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } })
    expect(r.error).toEqual({ code: -32022, message: 'Unsupported protocol version', data: { supported: SUPPORTED_VERSIONS, requested: '1900-01-01' } })
  })
  it('legacy initialize negotiates a legacy version', async () => {
    const r = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'old', version: '1' } })
    expect(r.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'wavekit' } })
    const unknown = await call('initialize', { protocolVersion: '2024-01-01' })
    expect(unknown.result!.protocolVersion).toBe('2025-11-25')
    // legacy clients send requests without _meta
    expect((await call('tools/list')).result!.tools).toHaveLength(TOOLS.length)
  })
  it('notifications get no reply; malformed messages get JSON-RPC errors', async () => {
    expect(await server.handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull()
    expect((await server.handle([1, 2]))!.error!.code).toBe(-32600)
    expect((await server.handle({ jsonrpc: '1.0', id: 1, method: 'x' }))!.error!.code).toBe(-32600)
    expect((await server.handle({ jsonrpc: '2.0', id: null, method: 'ping' }))!.error!.code).toBe(-32600)
    expect((await call('resources/list', modern())).error!.code).toBe(-32601)
    expect((await call('ping', modern())).result).toEqual({ resultType: 'complete' })
  })
  it('tools/list: deterministic, schemas are objects, all read-only', async () => {
    const a = (await call('tools/list', modern())).result!.tools as typeof TOOLS
    const b = (await call('tools/list', modern())).result!.tools as typeof TOOLS
    expect(a).toEqual(b)
    expect(a.map((t) => t.name)).toEqual(['list_components', 'get_component', 'list_composables', 'list_theme_presets', 'generate_theme', 'audit_theme_contrast', 'get_setup_guide'])
    for (const t of a) {
      expect(t.inputSchema.type).toBe('object')
      expect(t.annotations.readOnlyHint).toBe(true)
      expect(t.title && t.description).toBeTruthy()
    }
  })
  it('tools/call: unknown tool → -32602; tool failures → isError in-band', async () => {
    expect((await call('tools/call', modern({ name: 'rm_rf' }))).error!.code).toBe(-32602)
    expect((await call('tools/call', modern({ name: 'get_component', arguments: [] }))).error!.code).toBe(-32602)
    const r = await tool('get_component', { name: 'WTeleporter' })
    expect(r.isError).toBe(true)
    expect(r.text).toContain('list_components')
  })
})

describe('MCP tools', () => {
  it('list_components lists all and filters', async () => {
    const all = await tool('list_components')
    expect(all.text).toContain(`${meta.components.length} WaveKit component(s)`)
    expect(all.text).toContain('- WButton: the primary action primitive.')
    const dates = await tool('list_components', { query: 'date' })
    expect(dates.text).toContain('WDatePicker')
    expect(dates.text).not.toContain('WButton:')
    expect((await tool('list_components', { query: 'zzzz' })).text).toContain('No components match')
  })
  it('get_component returns real props/events/slots (from vue-component-meta)', async () => {
    for (const name of ['WButton', 'button', 'w-button', '<WButton>']) {
      const r = await tool('get_component', { name })
      expect(r.isError, name).toBe(false)
      expect(r.text).toContain('# WButton')
    }
    const btn = (await tool('get_component', { name: 'WButton' })).text
    expect(btn).toContain('| `variant` |')
    // The real union from the type checker. TypeScript prints a union in the order it first created
    // each literal type (a `glass` prop elsewhere creates "glass" early), so check members, not order.
    const variantRow = btn.split('\n').find((line) => line.startsWith('| `variant` |')) ?? ''
    for (const v of ['filled', 'tonal', 'outlined', 'text', 'elevated', 'glass']) expect(variantRow).toContain(`"${v}"`)
    expect(btn).toContain('## Events')
    expect(btn).toContain('`click`')
    expect(btn).toContain('## Slots')
    const slider = (await tool('get_component', { name: 'slider' })).text
    expect(slider).toContain('v-model="value"')
    expect(slider).toContain('`update:modelValue`')
  })
  it('list_composables includes useForm and directives', async () => {
    const r = await tool('list_composables')
    expect(r.text).toContain('## useForm')
    expect(r.text).toContain('## v-ripple')
  })
  it('theme tools generate CSS/DTCG/Figma and audit', async () => {
    const css = await tool('generate_theme', { preset: 'ocean', seeds: { primary: '#0E7490' } })
    expect(css.text).toContain('--wk-color-primary')
    const dtcg = JSON.parse((await tool('generate_theme', { format: 'dtcg', mode: 'dark' })).text)
    expect(dtcg.color.$type).toBe('color')
    const figma = JSON.parse((await tool('generate_theme', { format: 'figma', roundness: 0 })).text)
    expect(figma.variableCollections).toHaveLength(3)
    const json = JSON.parse((await tool('generate_theme', { format: 'json', preset: 'mono', motion: 'expressive' })).text)
    expect(json.motion).toBe('expressive')
    expect((await tool('audit_theme_contrast', { preset: 'graphite' })).text).toContain('all pairs pass')
    expect((await tool('list_theme_presets')).text).toContain('- sunset (Sunset)')
  })
  it('theme tools validate arguments', async () => {
    for (const args of [{ preset: 'nope' }, { seeds: { primary: 'red' } }, { seeds: { brand: '#ffffff' } }, { roundness: 9 }, { motion: 'wild' }, { format: 'scss' }, { seeds: 'x' }]) {
      const r = await tool('generate_theme', args)
      expect(r.isError, JSON.stringify(args)).toBe(true)
    }
  })
  it('get_setup_guide for vue and nuxt', async () => {
    expect((await tool('get_setup_guide')).text).toContain('createWaveKit')
    expect((await tool('get_setup_guide', { framework: 'nuxt' })).text).toContain('@wavekit/nuxt')
  })
  it('explains missing metadata', async () => {
    const bare = createMcpServer({ meta: async () => null })
    const r = (await bare.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_components' } }))!
    expect((r.result as { isError: boolean; content: Array<{ text: string }> }).content[0]!.text).toContain('npm i @wavekit/vue')
  })
})

describe('meta helpers & stdio', () => {
  it('findComponent / summary / componentMarkdown', () => {
    expect(findComponent(meta, 'date-picker')?.name).toBe('WDatePicker')
    expect(summary('WButton — the primary action primitive.\n\n- more')).toBe('the primary action primitive.')
    expect(summary('WCheckbox — uses a real `<input>`, so forms,\nlabels and autofill work. Second sentence.\n- list')).toBe('uses a real `<input>`, so forms, labels and autofill work.')
    expect(summary('WChip — M3 chip in four flavours:\n- assist')).toBe('M3 chip in four flavours:')
    expect(summary(`WX — ${'a'.repeat(300)}`).length).toBe(178)
    const md = componentMarkdown(meta.components.find((c) => c.name === 'WDataTable')!, 2)
    expect(md.startsWith('## WDataTable')).toBe(true)
    expect(md).toContain('### Props')
  })
  it('loadMeta resolves @wavekit/vue/component-meta.json through node resolution', async () => {
    const io = memIo()
    const real = { ...io, cwd: fileURLToPath(new URL('..', import.meta.url)), readFile: (f: string) => Promise.resolve(readFileSync(f, 'utf8')) }
    const loaded = await loadMeta(real)
    expect(loaded?.components.length).toBe(meta.components.length)
  })
  it('serveStdio answers line by line and reports parse errors', async () => {
    const io = memIo({
      stdin: [
        JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: modern() }),
        '{not json',
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
        JSON.stringify({ jsonrpc: '2.0', id: 'b', method: 'tools/call', params: modern({ name: 'list_theme_presets' }) }),
      ],
    })
    expect(await serveStdio(io, { meta: async () => meta })).toBe(0)
    const replies = io.stdout.map((l) => JSON.parse(l))
    expect(replies.map((r) => r.id)).toEqual([1, null, 'b'])
    expect(replies[1].error.code).toBe(-32700)
    expect(io.stderr.join('')).toContain('ready on stdio') // logs never go to stdout
  })
})
