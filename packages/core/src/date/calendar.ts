/**
 * Locale-aware calendar maths: first day of the week, month grids, weekday/month names,
 * typed-date parsing in the user's field order, and WAI-ARIA date-grid keyboard navigation.
 */
import { addDays, addMonths, addYears, clampDate, dayOfWeek, formatDate, isValidDate, type PlainDate } from './plain-date.ts'

/** 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

// CLDR "firstDay" exceptions (everything else starts on Monday).
const SUNDAY = new Set('AG AS BD BR BS BT BW BZ CA CN CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'.split(' '))
const SATURDAY = new Set('AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' '))
const LIKELY_REGION: Record<string, string> = { en: 'US', fa: 'IR', ar: 'EG', he: 'IL', ja: 'JP', ko: 'KR', zh: 'CN', hi: 'IN', pt: 'BR', th: 'TH' }

/**
 * First day of the week for a locale. Uses `Intl.Locale#getWeekInfo()` (or the older
 * `weekInfo` getter) where available, otherwise a CLDR-derived table keyed by region.
 */
export function firstDayOfWeek(locale?: string): Weekday {
  try {
    const loc = new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const info = loc.getWeekInfo?.() ?? loc.weekInfo
    if (info?.firstDay) return (info.firstDay % 7) as Weekday
    const region = loc.region ?? LIKELY_REGION[loc.language] ?? ''
    if (SUNDAY.has(region)) return 0
    if (SATURDAY.has(region)) return 6
  } catch {
    /* invalid locale → Monday */
  }
  return 1
}

export interface CalendarDay extends PlainDate {
  /** Belongs to the previous/next month (rendered dimmed, still navigable). */
  outside: boolean
}

/**
 * Always 6 weeks × 7 days: a fixed-height grid means the picker never jumps in size while
 * the user pages through months (a common, jarring flaw of 4/5/6-row grids).
 */
export function monthGrid(year: number, month: number, firstDay: Weekday = 1): CalendarDay[][] {
  const first = { year, month, day: 1 }
  const lead = (dayOfWeek(first) - firstDay + 7) % 7
  let cursor = addDays(first, -lead)
  const weeks: CalendarDay[][] = []
  for (let w = 0; w < 6; w++) {
    const week: CalendarDay[] = []
    for (let i = 0; i < 7; i++) {
      week.push({ ...cursor, outside: cursor.month !== month })
      cursor = addDays(cursor, 1)
    }
    weeks.push(week)
  }
  return weeks
}

/** Weekday names starting at `firstDay`. */
export function weekdayNames(locale?: string, firstDay: Weekday = 1, width: 'narrow' | 'short' | 'long' = 'short'): string[] {
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => formatDate({ year: 2023, month: 1, day: 1 + ((firstDay + i) % 7) }, locale, { weekday: width }))
}

export function monthNames(locale?: string, width: 'narrow' | 'short' | 'long' = 'long'): string[] {
  return Array.from({ length: 12 }, (_, i) => formatDate({ year: 2023, month: i + 1, day: 1 }, locale, { month: width }))
}

/** Order of the numeric date fields in the locale's short date format, e.g. `['month','day','year']` for en-US. */
export function dateFieldOrder(locale?: string): Array<'year' | 'month' | 'day'> {
  const parts = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(2023, 10, 22)))
  const order = parts.filter((p) => p.type === 'year' || p.type === 'month' || p.type === 'day').map((p) => p.type as 'year' | 'month' | 'day')
  return order.length === 3 ? order : ['year', 'month', 'day']
}

/** A typing hint such as `MM/DD/YYYY`, `TT.MM.JJJJ`-style localisation is left to the app. */
export function datePlaceholder(locale?: string): string {
  const parts = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(2023, 10, 22)))
  return parts.map((p) => (p.type === 'year' ? 'YYYY' : p.type === 'month' ? 'MM' : p.type === 'day' ? 'DD' : p.type === 'literal' ? p.value.replace(/[\u200e\u200f]/g, '') : '')).join('')
}

const DIGITS = /[\u0660-\u0669\u06f0-\u06f9]/g
const toLatin = (s: string) => s.replace(DIGITS, (c) => String((c.charCodeAt(0) & 0xf) % 10))

/**
 * Parses what a person types, in their locale's field order: `3/14/2026` (en-US),
 * `14.3.2026` (de), `2026-03-14` (ISO, always accepted), Arabic-Indic/Persian digits,
 * two-digit years (→ 2000–2049 / 1950–1999). Returns null when it is not a real date.
 */
export function parseDate(input: string, locale?: string): PlainDate | null {
  const text = toLatin(input.trim())
  if (!text) return null
  const nums = text.split(/\D+/).filter(Boolean).map(Number)
  if (nums.length !== 3) return null
  let order = dateFieldOrder(locale)
  if (/^\d{4}\D/.test(text)) order = ['year', 'month', 'day']
  const d: Record<string, number> = {}
  order.forEach((k, i) => (d[k] = nums[i]!))
  let year = d.year!
  const yearText = text.split(/\D+/).filter(Boolean)[order.indexOf('year')]!
  if (yearText.length <= 2) year += year < 50 ? 2000 : 1900
  const date = { year, month: d.month!, day: d.day! }
  return isValidDate(date) ? date : null
}

export interface CalendarKeyOptions {
  firstDay?: Weekday
  rtl?: boolean
  min?: PlainDate | null
  max?: PlainDate | null
}

/**
 * WAI-ARIA APG date-grid keys: ←/→ day (mirrored in RTL), ↑/↓ week, Home/End week start/end,
 * PageUp/PageDown month, Shift+PageUp/PageDown year. Returns null for other keys.
 */
export function calendarKeyTarget(key: string, focus: PlainDate, shift: boolean, options: CalendarKeyOptions = {}): PlainDate | null {
  const { firstDay = 1, rtl = false } = options
  const dir = rtl ? -1 : 1
  let next: PlainDate | null = null
  switch (key) {
    case 'ArrowRight': next = addDays(focus, dir); break
    case 'ArrowLeft': next = addDays(focus, -dir); break
    case 'ArrowDown': next = addDays(focus, 7); break
    case 'ArrowUp': next = addDays(focus, -7); break
    case 'Home': next = addDays(focus, -((dayOfWeek(focus) - firstDay + 7) % 7)); break
    case 'End': next = addDays(focus, 6 - ((dayOfWeek(focus) - firstDay + 7) % 7)); break
    case 'PageUp': next = shift ? addYears(focus, -1) : addMonths(focus, -1); break
    case 'PageDown': next = shift ? addYears(focus, 1) : addMonths(focus, 1); break
  }
  return next && clampDate(next, options.min, options.max)
}

