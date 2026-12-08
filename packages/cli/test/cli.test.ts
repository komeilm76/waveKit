import { describe, expect, it } from 'vitest'
import { createColorScheme, decodeTheme, defaultSeeds, encodeTheme, themeToCss } from '@wavekit/core'
import { main } from '../src/index.ts'
import { parseFileKey } from '../src/commands/figma.ts'
import { setupGuide } from '../src/commands/init.ts'
import { normalizeHex } from '../src/options.ts'
import { memIo } from './helpers.ts'

const out = (io: { stdout: string[] }) => io.stdout.join('\n')
const err = (io: { stderr: string[] }) => io.stderr.join('\n')

describe('wavekit (general)', () => {
  it('prints help and version', async () => {
    const io = memIo()
    expect(await main([], io)).toBe(0)
    expect(out(io)).toContain('Usage: wavekit <command>')
    const io2 = memIo()
    expect(await main(['--version'], io2)).toBe(0)
    expect(out(io2)).toMatch(/^\d+\.\d+\.\d+/)
    const io3 = memIo()
    expect(await main(['theme', '--help'], io3)).toBe(0)
    expect(out(io3)).toContain('--format')
  })
  it('rejects unknown commands and flags with usage exit code 2', async () => {
    const io = memIo()
    expect(await main(['frobnicate'], io)).toBe(2)
    expect(err(io)).toContain('Unknown command')
    const io2 = memIo()
    expect(await main(['theme', '--colour', 'red'], io2)).toBe(2)
    expect(err(io2)).toContain('wavekit theme --help')
  })
  it('normalizes hex input', () => {
    expect(normalizeHex('ABC', 'x')).toBe('#aabbcc')
    expect(normalizeHex(' #4F46E5 ', 'x')).toBe('#4f46e5')
    expect(() => normalizeHex('red', 'primary')).toThrow(/--primary/)
  })
})

describe('wavekit theme', () => {
  it('prints CSS identical to core themeToCss (plus a header with a share code)', async () => {
    const io = memIo()
    expect(await main(['theme', '--primary', '#e11d48'], io)).toBe(0)
    const css = out(io)
    expect(css).toContain(themeToCss({ seeds: { primary: '#e11d48' } }))
    const code = /--share (\S+)/.exec(css)![1]!
    expect(decodeTheme(code)).toEqual({ seeds: { primary: '#e11d48' } })
  })
  it('applies preset < share < flags precedence', async () => {
    const share = encodeTheme({ seeds: { primary: '#123456', tertiary: '#654321' }, roundness: 0.5 })
    const io = memIo()
    await main(['theme', '-p', 'sunset', '--share', share, '--tertiary', '#00ff00', '--format', 'json'], io)
    const json = JSON.parse(out(io))
    expect(json.seeds).toMatchObject({ primary: '#123456', tertiary: '#00ff00', secondary: '#78716c' })
    expect(json.roundness).toBe(0.5)
    expect(json.motion).toBe('expressive')
  })
  it('reads wavekit.config.json and writes to output.css by default', async () => {
    const io = memIo({ files: { 'wavekit.config.json': JSON.stringify({ preset: 'forest', roundness: 0, output: { css: 'src/theme.css' } }) } })
    expect(await main(['theme'], io)).toBe(0)
    const css = io.files.get('/proj/src/theme.css')!
    expect(css).toContain('--wk-radius-md: 0px')
    expect(err(io)).toContain('wrote src/theme.css')
  })
  it('writes light + dark DTCG files when --mode is omitted', async () => {
    const io = memIo()
    expect(await main(['theme', '-f', 'dtcg', '-o', 'tokens/wk.tokens.json'], io)).toBe(0)
    const light = JSON.parse(io.files.get('/proj/tokens/wk.light.tokens.json')!)
    const dark = JSON.parse(io.files.get('/proj/tokens/wk.dark.tokens.json')!)
    expect(light.color.surface.$value.hex).toBe(createColorScheme(defaultSeeds, 'light').surface)
    expect(dark.color.surface.$value.hex).toBe(createColorScheme(defaultSeeds, 'dark').surface)
  })
  it('prints a single-mode DTCG document and a Figma body to stdout', async () => {
    const io = memIo()
    await main(['theme', '-f', 'dtcg', '--mode', 'dark'], io)
    expect(JSON.parse(out(io)).$description).toContain('dark')
    const io2 = memIo()
    await main(['theme', '-f', 'figma', '--prefix', 'Acme'], io2)
    expect(JSON.parse(out(io2)).variableCollections[0].name).toBe('Acme Color')
  })
  it('validates input with clear messages', async () => {
    for (const [args, msg] of [
      [['--primary', 'blue'], 'not a hex colour'],
      [['--roundness', '3'], '--roundness'],
      [['--motion', 'bouncy'], '--motion'],
      [['--preset', 'nope'], 'Unknown preset'],
      [['--format', 'scss'], '--format'],
      [['--mode', 'dim'], '--mode'],
      [['--share', 'garbage!!'], '--share'],
      [['--config', 'missing.json'], 'not found'],
    ] as const) {
      const io = memIo()
      expect(await main(['theme', ...args], io), args.join(' ')).toBe(1)
      expect(err(io)).toContain(msg)
    }
    const io = memIo({ files: { 'wavekit.config.json': '{ nope' } })
    expect(await main(['theme'], io)).toBe(1)
    expect(err(io)).toContain('Could not parse wavekit.config.json')
  })
})

describe('wavekit audit / presets / share', () => {
  it('audit passes for the default theme and supports --json', async () => {
    const io = memIo()
    expect(await main(['audit'], io)).toBe(0)
    expect(out(io)).toContain('All pairs pass')
    expect(out(io)).toContain('light mode')
    const io2 = memIo()
    expect(await main(['audit', '--json', '-p', 'mono'], io2)).toBe(0)
    const report = JSON.parse(out(io2))
    expect(report.pass).toBe(true)
    expect(report.dark.length).toBeGreaterThan(20)
    const io3 = memIo()
    await main(['audit', '--all'], io3)
    expect(out(io3).split('\n').filter((l) => l.includes('✔')).length).toBe(report.light.length * 2)
  })
  it('presets lists every preset', async () => {
    const io = memIo()
    await main(['presets'], io)
    expect(out(io)).toMatch(/ocean[\s\S]*graphite/)
    const io2 = memIo()
    await main(['presets', '--json'], io2)
    expect(JSON.parse(out(io2)).length).toBeGreaterThanOrEqual(7)
  })
  it('share prints a decodable code', async () => {
    const io = memIo()
    await main(['share', '--primary', '#0e7490', '--roundness', '1.2'], io)
    expect(decodeTheme(out(io).trim())).toEqual({ seeds: { primary: '#0e7490' }, roundness: 1.2 })
  })
})

describe('wavekit init', () => {
  it('creates config + CSS for a Vue project and prints setup steps', async () => {
    const io = memIo({ files: { 'package.json': JSON.stringify({ dependencies: { vue: '^3.5.0' } }) } })
    expect(await main(['init', '--preset', 'ocean'], io)).toBe(0)
    const config = JSON.parse(io.files.get('/proj/wavekit.config.json')!)
    expect(config).toEqual({ preset: 'ocean', output: { css: 'src/styles/wavekit-theme.css' } })
    expect(io.files.get('/proj/src/styles/wavekit-theme.css')).toContain('--wk-color-primary')
    expect(out(io)).toContain("import './styles/wavekit-theme.css'")
    expect(out(io)).toContain('createWaveKit')
  })
  it('detects Nuxt and never overwrites without --force', async () => {
    const files = { 'package.json': JSON.stringify({ devDependencies: { nuxt: '^4.0.0' } }) }
    const io = memIo({ files })
    expect(await main(['init'], io)).toBe(0)
    expect(io.files.has('/proj/assets/css/wavekit-theme.css')).toBe(true)
    expect(out(io)).toContain("modules: ['@wavekit/nuxt']")
    expect(await main(['init'], io)).toBe(1)
    expect(err(io)).toContain('already exists')
    expect(await main(['init', '--force', '--primary', '#ff0000'], io)).toBe(0)
    expect(JSON.parse(io.files.get('/proj/wavekit.config.json')!).seeds.primary).toBe('#ff0000')
  })
  it('validates init flags', async () => {
    const io = memIo()
    expect(await main(['init', '--framework', 'svelte'], io)).toBe(1)
    expect(await main(['init', '--preset', 'x'], io)).toBe(1)
    expect(await main(['init', '--primary', 'nothex'], io)).toBe(1)
    expect(io.files.size).toBe(0)
  })
  it('setup guides reference the CSS path', () => {
    expect(setupGuide('nuxt', 'assets/css/t.css')).toContain("css: ['~/assets/css/t.css']")
    expect(setupGuide('vue', 'src/theme.css')).toContain("import './theme.css'")
  })
})

describe('wavekit figma', () => {
  const KEY = 'AbCdEf1234567890'
  it('parses keys and URLs', () => {
    expect(parseFileKey(`https://www.figma.com/design/${KEY}/My-File?node-id=1-2`)).toBe(KEY)
    expect(parseFileKey(`https://www.figma.com/file/${KEY}/x`)).toBe(KEY)
    expect(parseFileKey(KEY)).toBe(KEY)
    expect(() => parseFileKey('https://example.com/x')).toThrow()
  })
  it('export prints the POST body', async () => {
    const io = memIo()
    expect(await main(['figma', 'export', '-p', 'grape'], io)).toBe(0)
    expect(JSON.parse(out(io)).variables.length).toBeGreaterThan(100)
  })
  it('push: GET local → reconcile → POST with the token header', async () => {
    const io = memIo({
      env: { FIGMA_TOKEN: 'figd_test' },
      responses: {
        [`GET /v1/files/${KEY}/variables/local`]: {
          status: 200,
          error: false,
          meta: {
            variableCollections: { 'VariableCollectionId:1:1': { id: 'VariableCollectionId:1:1', name: 'WaveKit Color', modes: [{ modeId: '1:0', name: 'Light' }] } },
            variables: { 'VariableID:1:2': { id: 'VariableID:1:2', name: 'color/primary', variableCollectionId: 'VariableCollectionId:1:1' } },
          },
        },
        [`POST /v1/files/${KEY}/variables`]: { status: 200, error: false, meta: { tempIdToRealId: { a: '1', b: '2' } } },
      },
    })
    expect(await main(['figma', 'push', '--file', `https://www.figma.com/design/${KEY}/x`], io)).toBe(0)
    expect(io.requests.map((r) => r.method)).toEqual(['GET', 'POST'])
    expect(io.requests[0]!.headers['X-Figma-Token']).toBe('figd_test')
    const body = io.requests[1]!.body as { variables: Array<{ name: string; action: string; id: string }>; variableModes: Array<{ name: string; action: string; id: string }> }
    expect(body.variables.find((v) => v.name === 'color/primary')).toMatchObject({ action: 'UPDATE', id: 'VariableID:1:2' })
    expect(body.variableModes.find((m) => m.name === 'Light')).toMatchObject({ action: 'UPDATE', id: '1:0' })
    expect(body.variableModes.find((m) => m.name === 'Dark')).toMatchObject({ action: 'CREATE' })
    expect(err(io)).toContain('2 new object(s)')
  })
  it('push --dry-run never POSTs', async () => {
    const io = memIo({ env: { FIGMA_TOKEN: 't' }, responses: { [`GET /v1/files/${KEY}/variables/local`]: { meta: { variableCollections: {}, variables: {} } } } })
    expect(await main(['figma', 'push', '--file', KEY, '--dry-run'], io)).toBe(0)
    expect(io.requests.map((r) => r.method)).toEqual(['GET'])
    expect(JSON.parse(out(io)).variableCollections).toHaveLength(3)
  })
  it('explains missing token/file and API errors (403 → Enterprise hint)', async () => {
    const noToken = memIo()
    expect(await main(['figma', 'push', '--file', KEY], noToken)).toBe(1)
    expect(err(noToken)).toContain('FIGMA_TOKEN')
    const noFile = memIo({ env: { FIGMA_TOKEN: 't' } })
    expect(await main(['figma', 'push'], noFile)).toBe(1)
    expect(err(noFile)).toContain('--file')
    const forbidden = memIo({ env: { FIGMA_TOKEN: 't' }, responses: { [`GET /v1/files/${KEY}/variables/local`]: [403, { status: 403, error: true, message: 'Limited by Figma plan' }] } })
    expect(await main(['figma', 'push', '--file', KEY], forbidden)).toBe(1)
    expect(err(forbidden)).toMatch(/403: Limited by Figma plan.*Enterprise/)
    const bad = memIo()
    expect(await main(['figma', 'sync'], bad)).toBe(1)
    expect(err(bad)).toContain('Usage: wavekit figma')
  })
  it('uses figma.fileKey and prefix from the config', async () => {
    const io = memIo({
      env: { FIGMA_TOKEN: 't' },
      files: { 'wavekit.config.json': JSON.stringify({ figma: { fileKey: KEY, prefix: 'Brand' } }) },
      responses: { [`GET /v1/files/${KEY}/variables/local`]: { meta: { variableCollections: {}, variables: {} } } },
    })
    expect(await main(['figma', 'push', '--dry-run'], io)).toBe(0)
    expect(JSON.parse(out(io)).variableCollections[0].name).toBe('Brand Color')
  })
})
