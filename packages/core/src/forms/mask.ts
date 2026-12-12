/**
 * Pattern masks for typed text (phone numbers, card numbers, codes): `(###) ###-####`.
 *
 *  - **Tokens** stand for one typed character each; anything else in the mask is a literal that the
 *    mask writes itself. A backslash makes the next mask character a literal (`\#` is a `#`).
 *  - **Lazy literals:** a literal is written only once a character after it is typed (`(12`, not
 *    `(12) `), so Backspace at the end always removes a typed character and the field empties
 *    cleanly. The rest of the shape is shown by {@link maskHint} instead.
 *  - **Pasting** formatted or plain text both work: a typed character equal to the literal the mask
 *    expects is taken as that literal, and characters that fit no slot are dropped.
 *  - **Persian and Arabic-Indic digits** are read as ASCII digits.
 *  - **Several masks** (`['#####', '#####-####']`): the first one, by capacity, that holds the
 *    typed characters is used, so the shape grows as you type.
 */
import { toAsciiDigits } from '../utils/text.ts'

export interface MaskToken {
  /** Which single character the slot accepts. */
  pattern: RegExp
  /** Applied to an accepted character (e.g. upper-casing). */
  transform?: (ch: string) => string
}
export type MaskTokens = Record<string, MaskToken>

const upper = (c: string) => c.toLocaleUpperCase()
const lower = (c: string) => c.toLocaleLowerCase()

/** The built-in tokens. Letters are any script's (`\p{L}`), so the masks work beyond Latin. */
export const MASK_TOKENS: Readonly<MaskTokens> = Object.freeze({
  '#': { pattern: /\d/ },
  A: { pattern: /\p{L}/u, transform: upper },
  a: { pattern: /\p{L}/u, transform: lower },
  N: { pattern: /[\p{L}\d]/u, transform: upper },
  n: { pattern: /[\p{L}\d]/u, transform: lower },
  X: { pattern: /[\p{L}\d]/u },
  '*': { pattern: /\S/u },
})

/** Common shapes, usable by name (`mask="credit-card"`). */
export const MASK_PRESETS: Readonly<Record<string, string | readonly string[]>> = Object.freeze({
  'credit-card': '#### #### #### ####',
  phone: '(###) ###-####',
  date: '##/##/####',
  'iso-date': '####-##-##',
  time: '##:##',
  'time-seconds': '##:##:##',
  'postal-code-ca': 'A#A #A#',
})

export type MaskSpec = string | readonly string[]
export interface MaskOptions {
  /** A mask, a preset name, or several masks for values of different lengths. */
  mask: MaskSpec
  /** Extra or replacement tokens, merged over {@link MASK_TOKENS}. */
  tokens?: MaskTokens
}

type Slot = { token: MaskToken; char?: undefined } | { token?: undefined; char: string }
interface CompiledMask {
  source: string
  slots: Slot[]
  capacity: number
}

const cache = new Map<string, CompiledMask>()
function compile(source: string, tokens: MaskTokens, key: string): CompiledMask {
  const hit = cache.get(key)
  if (hit) return hit
  const slots: Slot[] = []
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!
    if (c === '\\' && i + 1 < source.length) slots.push({ char: source[++i]! })
    else if (Object.prototype.hasOwnProperty.call(tokens, c)) slots.push({ token: tokens[c]! })
    else slots.push({ char: c })
  }
  const compiled = { source, slots, capacity: slots.filter((s) => s.token).length }
  if (cache.size > 200) cache.clear()
  cache.set(key, compiled)
  return compiled
}

/** The masks of a spec, smallest capacity first (a preset name expands). */
function masksOf(options: MaskOptions): CompiledMask[] {
  const tokens = options.tokens ? { ...MASK_TOKENS, ...options.tokens } : MASK_TOKENS
  const tokenKey = options.tokens ? Object.keys(options.tokens).join('') : ''
  const list = (typeof options.mask === 'string' ? [options.mask] : [...options.mask]).flatMap((m) => MASK_PRESETS[m] ?? m)
  return list
    .filter((m) => m.length > 0)
    .map((m) => compile(m, tokens, `${tokenKey}\u0000${m}`))
    .sort((a, b) => a.capacity - b.capacity)
}

interface Applied {
  text: string
  raw: string
  /** Output index just after each accepted character. */
  ends: number[]
  /** Accepted characters that came from before the caret. */
  before: number
  /** Index of the first token character in `text` (after leading literals). */
  firstToken: number
  overflow: boolean
}

function apply(input: string, caret: number, mask: CompiledMask): Applied {
  const { slots } = mask
  let text = ''
  let raw = ''
  let pending = ''
  let before = 0
  let firstToken = -1
  const ends: number[] = []
  let i = 0
  let m = 0
  while (m < slots.length && i < input.length) {
    const slot = slots[m]!
    if (slot.char !== undefined) {
      if (input[i] === slot.char) i++
      pending += slot.char
      m++
      continue
    }
    const ch = input[i]!
    if (slot.token.pattern.test(ch)) {
      const out = slot.token.transform ? slot.token.transform(ch) : ch
      text += pending
      if (firstToken < 0) firstToken = text.length
      text += out
      pending = ''
      raw += out
      ends.push(text.length)
      if (i < caret) before++
      m++
    }
    i++
  }
  // Characters left over that some slot of this mask would have taken: the mask is too small.
  let overflow = false
  if (m >= slots.length) {
    for (; i < input.length && !overflow; i++) overflow = slots.some((s) => s.token?.pattern.test(input[i]!))
  }
  return { text, raw, ends, before, firstToken: Math.max(0, firstToken), overflow }
}

function resolve(input: string, caret: number, options: MaskOptions): { mask: CompiledMask; applied: Applied } | null {
  const masks = masksOf(options)
  if (!masks.length) return null
  let last: { mask: CompiledMask; applied: Applied } | null = null
  for (const mask of masks) {
    last = { mask, applied: apply(input, caret, mask) }
    if (!last.applied.overflow) return last
  }
  return last
}

export interface MaskResult {
  /** The formatted text to show. */
  text: string
  /** Where the caret goes in `text`. */
  caret: number
  /** The typed characters alone (transformed), without literals. */
  raw: string
  /** Every slot of the chosen mask is filled. */
  complete: boolean
  /** The mask that was used (after preset expansion and length resolution). */
  mask: string
}

/**
 * Format typed or pasted `input` with the mask, keeping the caret after the same typed character
 * it followed in `input` (`caret` is an index into `input`).
 */
export function maskText(input: string, caret: number, options: MaskOptions): MaskResult {
  const value = toAsciiDigits(input ?? '')
  const r = resolve(value, caret, options)
  if (!r) return { text: value, caret: Math.min(caret, value.length), raw: value, complete: true, mask: '' }
  const { applied, mask } = r
  const at = applied.before > 0 ? applied.ends[applied.before - 1]! : applied.text ? applied.firstToken : 0
  return { text: applied.text, caret: at, raw: applied.raw, complete: applied.raw.length === mask.capacity, mask: mask.source }
}

/** The typed characters of a masked (or plain) text, without the literals. */
export function unmaskText(text: string, options: MaskOptions): string {
  return maskText(text, 0, options).raw
}

/** Whether a text fills its mask completely. */
export function isMaskComplete(text: string, options: MaskOptions): boolean {
  return maskText(text, 0, options).complete
}

/**
 * The rest of the shape after `text` (already masked): token slots as `placeholder`, literals as
 * they are. `maskHint('(12', { mask: '(###) ###-####' })` → `_) ___-____`. With an empty text it is
 * the whole shape, a good placeholder.
 */
export function maskHint(text: string, options: MaskOptions, placeholder = '_'): string {
  const r = resolve(toAsciiDigits(text ?? ''), 0, options)
  if (!r) return ''
  return r.mask.slots
    .slice(r.applied.text.length)
    .map((s) => (s.char !== undefined ? s.char : placeholder))
    .join('')
}

/**
 * Backspace / Delete with the caret next to a literal: the literal itself can't be removed (the mask
 * would write it straight back, and nothing would seem to happen), so the nearest typed character
 * in that direction goes instead, and the characters after it move up (`(123) |456` → `(12|4) 56`).
 * Returns `null` when the character next to the caret is a typed one: let the input remove it.
 */
export function maskRemove(text: string, caret: number, direction: 'backward' | 'forward', options: MaskOptions): MaskResult | null {
  const r = resolve(toAsciiDigits(text ?? ''), 0, options)
  if (!r || r.applied.text !== text) return null
  const { slots } = r.mask
  const back = direction === 'backward'
  let at = back ? caret - 1 : caret
  if (at < 0 || at >= text.length || slots[at]?.token) return null
  while (at >= 0 && at < text.length && !slots[at]?.token) at += back ? -1 : 1
  if (at < 0 || at >= text.length) return null
  return maskText(text.slice(0, at) + text.slice(at + 1), at, options)
}

/** Whether every slot of the mask(s) takes digits only: a numeric keyboard fits. */
export function isNumericMask(options: MaskOptions): boolean {
  return masksOf(options).every((m) => m.slots.every((s) => !s.token || (s.token.pattern.test('5') && !s.token.pattern.test('a'))))
}
