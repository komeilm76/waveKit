/**
 * Theme input shared by `theme`, `audit`, `share`, `figma` and `init`. Precedence (low → high):
 * wavekit.config.json  <  --preset  <  --share code  <  individual flags.
 */
import path from 'node:path'
import { decodeTheme, getPreset, resolveThemeOptions, themePresets, type ThemeOptions, type ThemeSeeds } from '@wavekit/core'
import { CliError, type Io } from './io.ts'

export const CONFIG_FILE = 'wavekit.config.json'

export interface WaveKitConfig extends ThemeOptions {
  $schema?: string
  preset?: string
  /** Where `wavekit theme` writes CSS when run without --out. */
  output?: { css?: string }
  figma?: { fileKey?: string; prefix?: string }
}

export const SEED_FLAGS = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] as const
const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

/** parseArgs option spec for the theme flags. */
export const themeFlagSpec = {
  config: { type: 'string' },
  preset: { type: 'string', short: 'p' },
  share: { type: 'string' },
  roundness: { type: 'string' },
  motion: { type: 'string' },
  'font-sans': { type: 'string' },
  'font-display': { type: 'string' },
  'font-mono': { type: 'string' },
  ...Object.fromEntries(SEED_FLAGS.map((s) => [s, { type: 'string' }])),
} as const

export function normalizeHex(value: string, flag: string): string {
  const m = HEX.exec(value.trim())
  if (!m) throw new CliError(`--${flag}: "${value}" is not a hex colour (e.g. #4f46e5)`)
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!
  return `#${h.toLowerCase()}`
}

export async function loadConfig(io: Io, file?: string): Promise<{ config: WaveKitConfig; path?: string }> {
  const p = path.resolve(io.cwd, file ?? CONFIG_FILE)
  if (!(await io.exists(p))) {
    if (file) throw new CliError(`Config file not found: ${file}`)
    return { config: {} }
  }
  try {
    return { config: JSON.parse(await io.readFile(p)) as WaveKitConfig, path: p }
  } catch (e) {
    throw new CliError(`Could not parse ${path.relative(io.cwd, p) || p}: ${(e as Error).message}`)
  }
}

export async function themeOptionsFrom(values: Record<string, unknown>, io: Io): Promise<{ options: ThemeOptions; config: WaveKitConfig }> {
  const { config } = await loadConfig(io, values.config as string | undefined)
  const presetId = (values.preset as string | undefined) ?? config.preset
  if (presetId && !getPreset(presetId)) {
    throw new CliError(`Unknown preset "${presetId}". Available: ${themePresets.map((p) => p.id).join(', ')}`)
  }
  const { preset: _p, output: _o, figma: _f, $schema: _s, ...configTheme } = config
  let options = resolveThemeOptions(presetId, configTheme)

  if (typeof values.share === 'string') {
    const shared = decodeTheme(values.share)
    if (!shared) throw new CliError('--share: not a valid WaveKit theme code')
    options = { ...options, ...shared, seeds: { ...options.seeds, ...shared.seeds }, fonts: { ...options.fonts, ...shared.fonts } }
  }

  const seeds: Partial<ThemeSeeds> = { ...options.seeds }
  for (const key of SEED_FLAGS) {
    if (typeof values[key] === 'string') seeds[key] = normalizeHex(values[key] as string, key)
  }
  for (const [k, v] of Object.entries(seeds)) seeds[k as keyof ThemeSeeds] = normalizeHex(v as string, `seeds.${k}`)
  options.seeds = seeds

  if (typeof values.roundness === 'string') {
    const r = Number(values.roundness)
    if (!Number.isFinite(r) || r < 0 || r > 2) throw new CliError('--roundness must be a number from 0 (sharp) to 2 (extra round)')
    options.roundness = r
  }
  if (typeof values.motion === 'string') {
    if (values.motion !== 'expressive' && values.motion !== 'standard') throw new CliError('--motion must be "expressive" or "standard"')
    options.motion = values.motion
  }
  const fonts = { ...options.fonts }
  for (const k of ['sans', 'display', 'mono'] as const) {
    const v = values[`font-${k}`]
    if (typeof v === 'string') fonts[k] = v
  }
  options.fonts = Object.keys(fonts).length ? fonts : undefined
  return { options, config }
}
