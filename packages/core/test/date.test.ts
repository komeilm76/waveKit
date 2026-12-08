import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, addYears, calendarKeyTarget, clampDate, compareDates, dateFieldOrder, datePlaceholder, dayOfWeek, daysInMonth,
  dayPeriodNames, dialPosition, dialValue, diffDays, firstDayOfWeek, formatDate, formatTime, fromISODate, fromISOTime, isInRange,
  isSameDate, isValidDate, monthGrid, monthNames, parseDate, parseTime, pointToAngle, snapTime, toISODate, toISOTime, today, uses12Hour,
  weekdayNames,
} from '../src/index.ts'

const d = (iso: string) => fromISODate(iso)!

describe('plain dates', () => {
  it('round-trips ISO strings and rejects impossible dates', () => {
    expect(toISODate({ year: 2026, month: 3, day: 9 })).toBe('2026-03-09')
    expect(fromISODate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 })
    expect(fromISODate('2023-02-29')).toBeNull()
    expect(fromISODate('2023-13-01')).toBeNull()
    expect(fromISODate('3/4/2023')).toBeNull()
    expect(fromISODate(null)).toBeNull()
    expect(toISODate({ year: 33, month: 1, day: 1 })).toBe('0033-01-01')
  })
  it('knows leap years and month lengths', () => {
    expect([1900, 2000, 2024, 2026].map((y) => daysInMonth(y, 2))).toEqual([28, 29, 29, 28])
    expect(isValidDate({ year: 2026, month: 4, day: 31 })).toBe(false)
  })
  it('adds days across months/years; months clamp the day instead of overflowing', () => {
    expect(toISODate(addDays(d('2026-12-31'), 1))).toBe('2027-01-01')
    expect(toISODate(addDays(d('2026-03-01'), -1))).toBe('2026-02-28')
    expect(toISODate(addMonths(d('2026-01-31'), 1))).toBe('2026-02-28')
    expect(toISODate(addMonths(d('2026-01-15'), -13))).toBe('2024-12-15')
    expect(toISODate(addYears(d('2024-02-29'), 1))).toBe('2025-02-28')
    // DST (last Sunday of March in the EU) must not shift anything
    expect(toISODate(addDays(d('2026-03-28'), 2))).toBe('2026-03-30')
    // years below 100 are not mapped to 19xx
    expect(toISODate(addDays({ year: 50, month: 1, day: 1 }, 1))).toBe('0050-01-02')
  })
  it('compares, clamps, ranges and weekday', () => {
    expect(compareDates(d('2026-01-02'), d('2026-01-10'))).toBeLessThan(0)
    expect(isSameDate(d('2026-01-02'), d('2026-01-02'))).toBe(true)
    expect(isSameDate(null, d('2026-01-02'))).toBe(false)
    expect(toISODate(clampDate(d('2026-01-01'), d('2026-02-01')))).toBe('2026-02-01')
    expect(toISODate(clampDate(d('2026-05-01'), null, d('2026-02-01')))).toBe('2026-02-01')
    expect(isInRange(d('2026-01-05'), d('2026-01-10'), d('2026-01-01'))).toBe(true)
    expect(isInRange(d('2026-01-05'), null, d('2026-01-01'))).toBe(false)
    expect(dayOfWeek(d('2026-12-06'))).toBe(0) // Sunday
    expect(diffDays(d('2026-01-01'), d('2027-01-01'))).toBe(365)
    expect(today(new Date(2026, 11, 6, 23, 59))).toEqual({ year: 2026, month: 12, day: 6 })
  })
  it('formats in UTC so the day never shifts', () => {
    expect(formatDate(d('2026-01-01'), 'en-US', { dateStyle: 'long' })).toBe('January 1, 2026')
    expect(formatDate(d('2026-01-01'), 'de-DE', { dateStyle: 'long' })).toBe('1. Januar 2026')
  })
})

describe('calendar', () => {
  it('first day of week by locale', () => {
    expect(firstDayOfWeek('en-US')).toBe(0)
    expect(firstDayOfWeek('de-DE')).toBe(1)
    expect(firstDayOfWeek('en-GB')).toBe(1)
    expect(firstDayOfWeek('fa-IR')).toBe(6)
    expect(firstDayOfWeek('not a locale!')).toBe(1)
  })
  it('month grid is always 6×7 starting on the first weekday', () => {
    const g = monthGrid(2026, 2, 1) // Feb 2026 starts on a Sunday
    expect(g).toHaveLength(6)
    expect(g.every((w) => w.length === 7)).toBe(true)
    expect(toISODate(g[0]![0]!)).toBe('2026-01-26')
    expect(g[0]![6]).toMatchObject({ day: 1, month: 2, outside: false })
    expect(g[0]![0]!.outside).toBe(true)
    const us = monthGrid(2026, 2, 0)
    expect(toISODate(us[0]![0]!)).toBe('2026-02-01')
  })
  it('weekday and month names follow locale and first day', () => {
    expect(weekdayNames('en-US', 0, 'short')).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(weekdayNames('en-US', 1, 'narrow')[0]).toBe('M')
    expect(monthNames('de-DE')[2]).toBe('März')
  })
  it('typed dates parse in the locale field order', () => {
    expect(dateFieldOrder('en-US')).toEqual(['month', 'day', 'year'])
    expect(dateFieldOrder('de-DE')).toEqual(['day', 'month', 'year'])
    expect(datePlaceholder('en-US')).toBe('MM/DD/YYYY')
    expect(datePlaceholder('de-DE')).toBe('DD.MM.YYYY')
    expect(parseDate('3/14/2026', 'en-US')).toEqual({ year: 2026, month: 3, day: 14 })
    expect(parseDate('14.3.2026', 'de-DE')).toEqual({ year: 2026, month: 3, day: 14 })
    expect(parseDate('2026-03-14', 'de-DE')).toEqual({ year: 2026, month: 3, day: 14 })
    expect(parseDate('14/3/26', 'en-GB')).toEqual({ year: 2026, month: 3, day: 14 })
    expect(parseDate('1/1/99', 'en-US')!.year).toBe(1999)
    expect(parseDate('۱۴۰۵/۰۱/۰۱', 'en-ZA')).toEqual({ year: 1405, month: 1, day: 1 }) // Persian digits (Gregorian fields)
    expect(parseDate('2/30/2026', 'en-US')).toBeNull()
    expect(parseDate('hello', 'en-US')).toBeNull()
    expect(parseDate('', 'en-US')).toBeNull()
  })
  it('APG grid keys, mirrored in RTL, clamped to min/max', () => {
    const f = d('2026-12-09') // Wednesday
    const k = (key: string, shift = false, o = {}) => toISODate(calendarKeyTarget(key, f, shift, o)!)
    expect(k('ArrowRight')).toBe('2026-12-10')
    expect(k('ArrowRight', false, { rtl: true })).toBe('2026-12-08')
    expect(k('ArrowLeft')).toBe('2026-12-08')
    expect(k('ArrowUp')).toBe('2026-12-02')
    expect(k('ArrowDown')).toBe('2026-12-16')
    expect(k('Home')).toBe('2026-12-07') // Monday
    expect(k('End')).toBe('2026-12-13')
    expect(k('Home', false, { firstDay: 0 })).toBe('2026-12-06')
    expect(k('PageUp')).toBe('2026-11-09')
    expect(k('PageDown', true)).toBe('2027-12-09')
    expect(k('PageUp', true)).toBe('2025-12-09')
    expect(k('PageDown')).toBe('2027-01-09')
    expect(k('ArrowDown', false, { max: d('2026-12-12') })).toBe('2026-12-12')
    expect(calendarKeyTarget('a', f, false)).toBeNull()
  })
})

describe('time', () => {
  it('ISO round trip', () => {
    expect(toISOTime({ hour: 9, minute: 5 })).toBe('09:05')
    expect(fromISOTime('23:59:30')).toEqual({ hour: 23, minute: 59 })
    expect(fromISOTime('24:00')).toBeNull()
    expect(fromISOTime('9:00')).toBeNull()
  })
  it('locale hour cycle, periods and formatting', () => {
    expect(uses12Hour('en-US')).toBe(true)
    expect(uses12Hour('de-DE')).toBe(false)
    expect(dayPeriodNames('en-US')).toEqual(['AM', 'PM'])
    expect(formatTime({ hour: 13, minute: 5 }, 'en-US').replace(/\s/g, ' ')).toBe('1:05 PM')
    expect(formatTime({ hour: 13, minute: 5 }, 'de-DE')).toBe('13:05')
    expect(formatTime({ hour: 13, minute: 5 }, 'en-US', false)).toBe('13:05')
  })
  it('parses what people type', () => {
    const p = (s: string) => (parseTime(s) ? toISOTime(parseTime(s)!) : null)
    expect(['13:30', '1:30 pm', '1.30p', '130pm', '0930', '9', '12am', '12 PM', '7h45', '۱۳:۳۰'].map(p)).toEqual([
      '13:30', '13:30', '13:30', '13:30', '09:30', '09:00', '00:00', '12:00', '07:45', '13:30',
    ])
    expect(['25:00', '13pm', '9:75', 'noon', ''].map(p)).toEqual([null, null, null, null, null])
  })
  it('snaps to steps with carry and wrap', () => {
    expect(snapTime({ hour: 9, minute: 58 }, 5)).toEqual({ hour: 10, minute: 0 })
    expect(snapTime({ hour: 23, minute: 53 }, 15)).toEqual({ hour: 0, minute: 0 })
  })
  it('dial geometry: angle from point, value from angle, both rings', () => {
    expect(pointToAngle(0, -10, 0, 0)).toBeCloseTo(0)
    expect(pointToAngle(10, 0, 0, 0)).toBeCloseTo(90)
    expect(pointToAngle(-10, 0, 0, 0)).toBeCloseTo(270)
    expect(dialValue(0, 'hour', { hour12: true })).toBe(12)
    expect(dialValue(92, 'hour', { hour12: true })).toBe(3)
    expect(dialValue(92, 'hour', { inner: true })).toBe(15)
    expect(dialValue(358, 'hour', { inner: true })).toBe(0)
    expect(dialValue(358, 'hour')).toBe(12)
    expect(dialValue(100, 'minute')).toBe(17)
    expect(dialValue(100, 'minute', { step: 5 })).toBe(15)
    expect(dialValue(358, 'minute', { step: 5 })).toBe(0)
    expect(dialPosition(15, 'hour', false)).toEqual({ angle: 90, inner: true })
    expect(dialPosition(0, 'hour', false)).toEqual({ angle: 0, inner: true })
    expect(dialPosition(12, 'hour', false)).toEqual({ angle: 0, inner: false })
    expect(dialPosition(3, 'hour')).toEqual({ angle: 90, inner: false })
    expect(dialPosition(45, 'minute')).toEqual({ angle: 270, inner: false })
  })
})
