/**
 * Share a theme as a compact, URL-safe string (`?theme=…`), e.g. from the theme editor.
 * Decoding treats the input as untrusted: only known keys with validated values survive,
 * and anything malformed yields `null` (never throws).
 */
import type { MotionScheme } from '../motion/tokens.ts'
import type { ThemeOptions, ThemeSeeds } from '../tokens/theme.ts'

const HEX = /^#[0-9a-f]{6}$/i
const SEED_KEYS = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] as const
const FONT_KEYS = ['sans', 'display', 'mono'] as const
const MAX_LENGTH = 4096

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

/** Compact key names keep share URLs short. */
export function encodeTheme(options: ThemeOptions): string {
  const compact: Record<string, unknown> = { v: 1 }
  if (options.seeds && Object.keys(options.seeds).length) compact.s = options.seeds
  if (options.roundness !== undefined && options.roundness !== 1) compact.r = Math.round(options.roundness * 100) / 100
  if (options.motion && options.motion !== 'expressive') compact.m = options.motion
  if (options.fonts && Object.keys(options.fonts).length) compact.f = options.fonts
  return toBase64Url(JSON.stringify(compact))
}

export function decodeTheme(input: string): ThemeOptions | null {
  if (typeof input !== 'string' || !input || input.length > MAX_LENGTH || !/^[\w-]+$/.test(input)) return null
  let data: unknown
  try {
    data = JSON.parse(fromBase64Url(input))
  } catch {
    return null
  }
  if (!data || typeof data !== 'object' || (data as { v?: unknown }).v !== 1) return null
  const d = data as Record<string, unknown>
  const out: ThemeOptions = {}
  if (d.s && typeof d.s === 'object') {
    const seeds: Partial<ThemeSeeds> = {}
    for (const k of SEED_KEYS) {
      const v = (d.s as Record<string, unknown>)[k]
      if (typeof v === 'string' && HEX.test(v)) seeds[k] = v.toLowerCase()
    }
    if (Object.keys(seeds).length) out.seeds = seeds
  }
  if (typeof d.r === 'number' && Number.isFinite(d.r)) out.roundness = Math.min(2, Math.max(0, d.r))
  if (d.m === 'standard' || d.m === 'expressive') out.motion = d.m as MotionScheme
  if (d.f && typeof d.f === 'object') {
    const fonts: NonNullable<ThemeOptions['fonts']> = {}
    for (const k of FONT_KEYS) {
      const v = (d.f as Record<string, unknown>)[k]
      // a font stack: letters, digits, spaces, quotes, commas, hyphens only (no `;`, `{`, `}`, `<`)
      if (typeof v === 'string' && v.length <= 300 && /^[\w\s'",.-]+$/.test(v)) fonts[k] = v
    }
    if (Object.keys(fonts).length) out.fonts = fonts
  }
  return out
}
