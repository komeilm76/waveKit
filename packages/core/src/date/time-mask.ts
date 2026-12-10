/**
 * Segmented time entry (`hh:mm[:ss] [AM|PM]`) for a plain text input, like `<input type="time">`
 * but typed: digits fill the hour, minute and second segments in turn and the separators appear
 * on their own.
 *
 *  - A first digit that cannot start a two-digit value is padded and closes the segment (`9` →
 *    `09:`, `7` in the minutes → `07`). A second digit that would make the segment invalid
 *    starts it over (`1` then `5` in a 12-hour field → `05:`).
 *  - A typed separator (`:`, `.`, space…) closes a one-digit segment (`9:` → `09:`).
 *  - `a` / `p` (or the first letter of the locale's labels) anywhere set the period; the label
 *    joins the text once every digit is there.
 *  - Persian / Arabic-Indic digits are read as ASCII digits.
 *  - The caret follows the digit it was after, through padding and inserted separators.
 */
import { toAsciiDigits } from '../utils/text.ts'

export type DayPeriod = 'am' | 'pm'

export interface TimeMaskOptions {
  hour12: boolean
  /** A seconds segment too. */
  seconds?: boolean
  /** Localised `[am, pm]` labels (see `dayPeriodNames`). */
  periods?: [string, string]
}

export interface TimeMaskResult {
  text: string
  caret: number
  /** Every segment holds two digits. */
  complete: boolean
  /** The period typed so far (12-hour), or the one passed in. */
  period: DayPeriod | null
}

export interface WallTime {
  hour: number
  minute: number
  second: number
}


const SEPARATOR = /[:.\s,،h-]/
const pad = (n: number) => String(n).padStart(2, '0')

function periodKeys(periods: [string, string]): Record<string, DayPeriod> {
  const [am, pm] = periods.map((l) => [...l.toLowerCase()][0] ?? '')
  return { a: 'am', p: 'pm', ...(am && pm && am !== pm ? { [am]: 'am', [pm]: 'pm' } : {}) }
}

/** The period a text names: a typed key wins over a label already in it. */
export function readPeriod(text: string, periods: [string, string] = ['AM', 'PM']): DayPeriod | null {
  const lower = text.toLowerCase()
  const [am, pm] = periods.map((p) => p.toLowerCase()) as [string, string]
  const rest = lower.replaceAll(am, '').replaceAll(pm, '')
  const keys = periodKeys(periods)
  const chars = [...rest]
  for (let i = chars.length - 1; i >= 0; i--) if (keys[chars[i]!]) return keys[chars[i]!]!
  if (pm && lower.includes(pm)) return 'pm'
  if (am && lower.includes(am)) return 'am'
  return null
}

/**
 * Re-shape what is in the input after an edit. `caret` is where the input's caret is now;
 * `period` the period known so far (kept unless the text names another).
 */
export function maskTime(input: string, caret: number, options: TimeMaskOptions, period: DayPeriod | null = null): TimeMaskResult {
  const periods = options.periods ?? ['AM', 'PM']
  const count = options.seconds ? 3 : 2
  const max = [options.hour12 ? 12 : 23, 59, 59]
  const raw = toAsciiDigits(input)
  const p = options.hour12 ? (readPeriod(raw, periods) ?? period) : null
  // labels out (their letters are not separators to close a segment with), keys out
  const [am, pm] = periods.map((l) => l.toLowerCase()) as [string, string]
  const keys = periodKeys(periods)

  const segs = ['', '', '']
  let cur = 0
  /** Where each input digit before the caret ended up: [segment, index] (null = dropped). */
  const placed: Array<[number, number] | null> = []
  let digitsBeforeCaret = 0
  const valid = (seg: number, v: string) => Number(v) <= max[seg]! && !(seg === 0 && options.hour12 && v === '00')
  const close = (seg: number) => {
    if (segs[seg]!.length === 1) {
      segs[seg] = `0${segs[seg]}`
      for (const ref of placed) if (ref && ref[0] === seg) ref[1]++
    }
  }

  let i = 0
  const lower = raw.toLowerCase()
  while (i < raw.length) {
    // skip a whole label at once
    const label = [am, pm].find((l) => l && lower.startsWith(l, i))
    if (label) {
      i += label.length
      continue
    }
    const ch = raw[i]!
    const before = i < caret
    if (/\d/.test(ch)) {
      if (before) digitsBeforeCaret++
      if (cur >= count) {
        if (before) placed.push(null) // no room: dropped
      } else {
        const next = segs[cur] + ch
        let ref: [number, number]
        if (next.length === 1) {
          if (Number(ch) * 10 > max[cur]!) {
            segs[cur] = `0${ch}`
            ref = [cur, 1]
            cur++
          } else {
            segs[cur] = ch
            ref = [cur, 0]
          }
        } else if (valid(cur, next)) {
          segs[cur] = next
          ref = [cur, 1]
          cur++
        } else {
          // the segment can't hold it: start the segment over with this digit
          for (let k = 0; k < placed.length; k++) if (placed[k]?.[0] === cur) placed[k] = null
          if (Number(ch) * 10 > max[cur]!) {
            segs[cur] = `0${ch}`
            ref = [cur, 1]
            cur++
          } else {
            segs[cur] = ch
            ref = [cur, 0]
          }
        }
        if (before) placed.push(ref)
      }
    } else if (SEPARATOR.test(ch) && !keys[ch.toLowerCase()]) {
      if (cur < count && segs[cur]!.length === 1) {
        close(cur)
        cur++
      }
    }
    i++
  }

  const complete = cur >= count
  const parts: string[] = []
  for (let s = 0; s < count; s++) {
    if (s < cur) parts.push(segs[s]!)
    else {
      parts.push(segs[s]!)
      break
    }
  }
  const digits = parts.join(':')
  let text = digits

  // caret: after the digit it followed (or at the start of its segment if that digit was dropped)
  let at = 0
  for (let k = digitsBeforeCaret - 1; k >= 0; k--) {
    const ref = placed[k]
    if (ref) {
      at = ref[0] * 3 + ref[1] + 1
      break
    }
  }
  if (digitsBeforeCaret > 0 && at === 0) at = Math.min(digits.length, 3 * Math.min(cur, count - 1))
  // a segment just closed: step over the separator after it, unless digits follow (editing inside)
  if (digits[at] === ':' && digits.slice(at + 1).replace(/\D/g, '') === '' && at === digits.length - 1) at++
  at = Math.min(at, digits.length)

  if (options.hour12 && complete && p) text = `${digits} ${p === 'am' ? periods[0] : periods[1]}`
  return { text, caret: at, complete, period: p }
}

/**
 * The rest of the field's shape after what has been typed, for a grey format hint behind the text:
 * `09:3` → `-`, `9` is never left (the mask pads it), `09:` → `--`; 12-hour fields add the period —
 * its label once known (`a` typed → ` AM`), `--` until then. Empty when nothing is typed (the
 * placeholder shows the whole shape) or the text is complete.
 */
export function timeMaskHint(text: string, options: TimeMaskOptions, period: DayPeriod | null = null): string {
  const periods = options.periods ?? ['AM', 'PM']
  const shape = (options.seconds ? ['--', '--', '--'] : ['--', '--']).join(':')
  const ascii = toAsciiDigits(text)
  const digits = /^[\d:]*/.exec(ascii)![0]
  if (!digits) return ''
  const rest = ascii.slice(digits.length).trim() // the period label, once the digits are complete
  const hint = shape.slice(Math.min(digits.length, shape.length))
  if (!options.hour12 || rest) return hint
  return `${hint} ${period ? periods[period === 'am' ? 0 : 1] : '--'}`
}

/** The segment the caret is in: 0 hour, 1 minute, 2 second, 3 period. */
export function segmentAt(caret: number, options: TimeMaskOptions): number {
  const count = options.seconds ? 3 : 2
  const seg = Math.floor(Math.max(0, caret) / 3)
  if (seg < count) return seg
  return options.hour12 ? 3 : count - 1
}

/** The [start, end) range of a segment in a formatted (complete) text. */
export function segmentRange(seg: number, text: string, options: TimeMaskOptions): [number, number] {
  const count = options.seconds ? 3 : 2
  if (seg < count) return [seg * 3, seg * 3 + 2]
  const start = count * 3
  return [Math.min(start, text.length), text.length]
}

/**
 * The time a masked text means: hour (in the 12-hour clock when `hour12`), then optional minute
 * and second (`09` alone is 09:00). Null while it is not a real time — a half-typed segment, or
 * no period in a 12-hour field and no `fallback`.
 */
export function readMaskedTime(text: string, options: TimeMaskOptions, period: DayPeriod | null, fallback: DayPeriod | null = null): WallTime | null {
  const m = /^(\d{2})(?::(\d{2})?)?(?::(\d{2})?)?/.exec(toAsciiDigits(text).trim())
  if (!m) return null
  const rest = toAsciiDigits(text).trim().slice(m[0].length).replace(/[^\d]/g, '')
  if (rest) return null // a half-typed segment
  let hour = Number(m[1])
  const minute = m[2] ? Number(m[2]) : 0
  const second = m[3] ? Number(m[3]) : 0
  if (minute > 59 || second > 59) return null
  if (options.hour12) {
    const p = period ?? fallback
    if (!p || hour < 1 || hour > 12) return null
    hour = (hour % 12) + (p === 'pm' ? 12 : 0)
  } else if (hour > 23) return null
  return { hour, minute, second: options.seconds ? second : 0 }
}

/** `hh:mm[:ss] [AM|PM]` for the input. */
export function formatMaskedTime(t: WallTime, options: TimeMaskOptions): string {
  const periods = options.periods ?? ['AM', 'PM']
  const h = options.hour12 ? t.hour % 12 || 12 : t.hour
  const digits = [pad(h), pad(t.minute), ...(options.seconds ? [pad(t.second)] : [])].join(':')
  return options.hour12 ? `${digits} ${t.hour < 12 ? periods[0] : periods[1]}` : digits
}

/** `HH:mm` / `HH:mm:ss` (the model format of `<input type="time">`). */
export function toWallTimeString(t: WallTime, seconds = false): string {
  return [pad(t.hour), pad(t.minute), ...(seconds ? [pad(t.second)] : [])].join(':')
}

export function fromWallTimeString(s: string | null | undefined): WallTime | null {
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(s?.trim() ?? '')
  if (!m) return null
  const t = { hour: Number(m[1]), minute: Number(m[2]), second: m[3] ? Number(m[3]) : 0 }
  return t.hour < 24 && t.minute < 60 && t.second < 60 ? t : null
}

export const wallSeconds = (t: WallTime) => t.hour * 3600 + t.minute * 60 + t.second
export const fromWallSeconds = (n: number): WallTime => {
  const s = ((Math.round(n) % 86400) + 86400) % 86400
  return { hour: Math.floor(s / 3600), minute: Math.floor(s / 60) % 60, second: s % 60 }
}

/**
 * ↑ / ↓ on one segment, like a native time input: the hour wraps through the day, minutes move by
 * `step` and seconds by 1 within their own range (no carry), the period flips the half of the day.
 */
export function stepWallTime(t: WallTime, seg: number, dir: 1 | -1, step = 1): WallTime {
  if (seg === 0) return { ...t, hour: (t.hour + dir + 24) % 24 }
  if (seg === 1) {
    const s = Math.max(1, step)
    // off-grid values snap to the grid first (09:07 ↑ by 15 → 09:15, ↓ → 09:00)
    const base = dir > 0 ? Math.floor(t.minute / s) * s + s : Math.ceil(t.minute / s) * s - s
    return { ...t, minute: ((base % 60) + 60) % 60 }
  }
  if (seg === 2) return { ...t, second: (t.second + dir + 60) % 60 }
  return { ...t, hour: (t.hour + 12) % 24 }
}
