/**
 * Calendar dates without time zones.
 *
 * A date-only value ("my birthday", "check-in day") is *not* an instant. Storing it as a JS
 * `Date` at local midnight is the classic bug: serialise it in Berlin, read it in New York and
 * it becomes the previous day. WaveKit therefore models dates as `{ year, month, day }` and
 * exchanges them as ISO strings `YYYY-MM-DD`, exactly like `<input type="date">`.
 * All formatting goes through `Date.UTC` with `timeZone: 'UTC'`, so no offset ever applies.
 */

export interface PlainDate {
  year: number
  /** 1 … 12 */
  month: number
  /** 1 … 31 */
  day: number
}

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0')

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 30
}

export function isValidDate(d: PlainDate): boolean {
  return Number.isInteger(d.year) && d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= daysInMonth(d.year, d.month)
}

export function toISODate(d: PlainDate): string {
  return `${d.year < 0 ? '-' : ''}${pad(d.year, 4)}-${pad(d.month)}-${pad(d.day)}`
}

/** Parses `YYYY-MM-DD` (strict); returns null for anything else or impossible dates. */
export function fromISODate(iso: string | null | undefined): PlainDate | null {
  const m = /^(-?\d{4,})-(\d{2})-(\d{2})$/.exec(iso?.trim() ?? '')
  if (!m) return null
  const d = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
  return isValidDate(d) ? d : null
}

const toUTC = (d: PlainDate) => {
  const date = new Date(Date.UTC(2000, d.month - 1, d.day))
  date.setUTCFullYear(d.year) // Date.UTC maps years 0–99 to 1900+
  return date
}
const fromUTC = (t: Date): PlainDate => ({ year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() })

/** Today in the user's local calendar. */
export function today(now: Date = new Date()): PlainDate {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
}

export function addDays(d: PlainDate, n: number): PlainDate {
  const t = toUTC(d)
  t.setUTCDate(t.getUTCDate() + n)
  return fromUTC(t)
}

/** Adds months, clamping the day (Jan 31 + 1 month = Feb 28/29, never Mar 3). */
export function addMonths(d: PlainDate, n: number): PlainDate {
  const total = d.year * 12 + (d.month - 1) + n
  const year = Math.floor(total / 12)
  const month = (total - year * 12) + 1
  return { year, month, day: Math.min(d.day, daysInMonth(year, month)) }
}

export function addYears(d: PlainDate, n: number): PlainDate {
  return addMonths(d, n * 12)
}

/** Negative if a < b, 0 if equal, positive if a > b. */
export function compareDates(a: PlainDate, b: PlainDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day
}

export function isSameDate(a: PlainDate | null | undefined, b: PlainDate | null | undefined): boolean {
  return !!a && !!b && compareDates(a, b) === 0
}

export function isSameMonth(a: PlainDate, b: PlainDate): boolean {
  return a.year === b.year && a.month === b.month
}

export function clampDate(d: PlainDate, min?: PlainDate | null, max?: PlainDate | null): PlainDate {
  if (min && compareDates(d, min) < 0) return min
  if (max && compareDates(d, max) > 0) return max
  return d
}

/** Inclusive range check; the bounds may be given in either order. */
export function isInRange(d: PlainDate, a: PlainDate | null | undefined, b: PlainDate | null | undefined): boolean {
  if (!a || !b) return false
  const [lo, hi] = compareDates(a, b) <= 0 ? [a, b] : [b, a]
  return compareDates(d, lo) >= 0 && compareDates(d, hi) <= 0
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(d: PlainDate): number {
  return toUTC(d).getUTCDay()
}

/** Days between two dates (b − a). */
export function diffDays(a: PlainDate, b: PlainDate): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000)
}

/** Formats with `Intl.DateTimeFormat` in UTC, so the calendar day never shifts. */
export function formatDate(d: PlainDate, locale?: string | string[], options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(toUTC(d))
}
