import { describe, expect, it } from 'vitest'
import { type TimeMaskOptions, formatMaskedTime, fromWallTimeString, maskTime, readMaskedTime, readPeriod, segmentAt, stepWallTime, timeMaskHint, toWallTimeString } from '../src/date/time-mask.ts'

const h24 = { hour12: false }
const h12 = { hour12: true, periods: ['AM', 'PM'] as [string, string] }
/** Type `keys` one by one at the end, as a user would. */
function type(keys: string, o: TimeMaskOptions = h24) {
  let text = ''
  let period: 'am' | 'pm' | null = null
  for (const k of keys) {
    const r = maskTime(text + k, text.length + 1, o, period)
    text = r.text
    period = r.period
  }
  return text
}

describe('maskTime', () => {
  it('fills segments and inserts the separator as each one completes', () => {
    expect(type('1')).toBe('1')
    expect(type('13')).toBe('13:')
    expect(type('133')).toBe('13:3')
    expect(type('1330')).toBe('13:30')
    expect(type('13305')).toBe('13:30') // no room: dropped
    expect(type('133059', { ...h24, seconds: true })).toBe('13:30:59')
  })

  it('pads a first digit that cannot start two digits, and closes one-digit segments on a separator', () => {
    expect(type('9')).toBe('09:')
    expect(type('97')).toBe('09:07')
    expect(type('3', h24)).toBe('03:')
    expect(type('2', h24)).toBe('2')
    expect(type('2', h12)).toBe('02:')
    expect(type('1:5')).toBe('01:5')
    expect(type('1.5')).toBe('01:5')
    expect(type('1 5')).toBe('01:5')
  })

  it('a digit the segment cannot hold starts it over', () => {
    expect(type('15', h12)).toBe('05:')
    expect(type('00', h12)).toBe('0') // 00 is no 12-hour hour
    expect(type('24', h24)).toBe('04:') // 24 is not an hour; 4 starts over (and closes)
  })

  it('12-hour: a / p set the period; the label joins once the digits are complete', () => {
    expect(type('9p', h12)).toBe('09:')
    expect(type('9p30', h12)).toBe('09:30 PM')
    expect(type('0930a', h12)).toBe('09:30 AM')
    // a typed key wins over the label already in the text
    expect(maskTime('09:30 AMp', 9, h12).text).toBe('09:30 PM')
    expect(readPeriod('09:30 PM')).toBe('pm')
    expect(readPeriod('9 ب.ظ', ['ق.ظ', 'ب.ظ'])).toBe('pm')
  })

  it('reads Persian and Arabic-Indic digits', () => {
    expect(type('۱۳۳۰')).toBe('13:30')
    expect(type('١٣٣٠')).toBe('13:30')
  })

  it('keeps the caret after the digit it followed, and steps over a fresh separator', () => {
    expect(maskTime('13', 2, h24)).toMatchObject({ text: '13:', caret: 3 })
    expect(maskTime('9', 1, h24)).toMatchObject({ text: '09:', caret: 3 })
    // editing inside: 13:30 → replace the hour's 3 with 4 (caret after it), the minutes stay
    expect(maskTime('14:30', 2, h24)).toMatchObject({ text: '14:30', caret: 2 })
    // a separator typed mid-hour pads it; the caret follows the digit to its padded place
    expect(maskTime('1:30', 1, h24)).toMatchObject({ text: '01:30', caret: 2 })
  })
})

describe('reading and formatting', () => {
  it('readMaskedTime: hour-only is :00; half-typed segments and missing periods are not times', () => {
    expect(readMaskedTime('09:', h24, null)).toEqual({ hour: 9, minute: 0, second: 0 })
    expect(readMaskedTime('13:30', h24, null)).toEqual({ hour: 13, minute: 30, second: 0 })
    expect(readMaskedTime('13:3', h24, null)).toBeNull()
    expect(readMaskedTime('09:30', h12, null)).toBeNull()
    expect(readMaskedTime('09:30', h12, null, 'am')).toEqual({ hour: 9, minute: 30, second: 0 })
    expect(readMaskedTime('12:05 AM', h12, 'am')).toEqual({ hour: 0, minute: 5, second: 0 })
    expect(readMaskedTime('12:05 PM', h12, 'pm')).toEqual({ hour: 12, minute: 5, second: 0 })
    expect(readMaskedTime('13:30:15', { ...h24, seconds: true }, null)).toEqual({ hour: 13, minute: 30, second: 15 })
  })

  it('formats for the input and the model', () => {
    const t = { hour: 0, minute: 5, second: 9 }
    expect(formatMaskedTime(t, h12)).toBe('12:05 AM')
    expect(formatMaskedTime(t, { ...h24, seconds: true })).toBe('00:05:09')
    expect(toWallTimeString(t)).toBe('00:05')
    expect(toWallTimeString(t, true)).toBe('00:05:09')
    expect(fromWallTimeString('23:59:59')).toEqual({ hour: 23, minute: 59, second: 59 })
    expect(fromWallTimeString('24:00')).toBeNull()
  })

  it('stepWallTime: hour wraps the day, minutes snap to the step without carrying, period flips', () => {
    const t = { hour: 23, minute: 7, second: 59 }
    expect(stepWallTime(t, 0, 1)).toMatchObject({ hour: 0 })
    expect(stepWallTime(t, 1, 1, 15)).toMatchObject({ hour: 23, minute: 15 })
    expect(stepWallTime(t, 1, -1, 15)).toMatchObject({ minute: 0 })
    expect(stepWallTime({ ...t, minute: 0 }, 1, -1, 15)).toMatchObject({ hour: 23, minute: 45 })
    expect(stepWallTime(t, 2, 1)).toMatchObject({ second: 0, minute: 7 })
    expect(stepWallTime(t, 3, 1)).toMatchObject({ hour: 11 })
    expect(segmentAt(0, h12)).toBe(0)
    expect(segmentAt(4, h12)).toBe(1)
    expect(segmentAt(7, h12)).toBe(3)
    expect(segmentAt(7, h24)).toBe(1)
  })
})

describe('timeMaskHint', () => {
  const h24 = { hour12: false }
  const h12 = { hour12: true, periods: ['AM', 'PM'] as [string, string] }
  it('the rest of the hh:mm[:ss] shape after the typed digits', () => {
    expect(timeMaskHint('', h24)).toBe('')
    expect(timeMaskHint('0', h24)).toBe('-:--')
    expect(timeMaskHint('09', h24)).toBe(':--')
    expect(timeMaskHint('09:', h24)).toBe('--')
    expect(timeMaskHint('09:3', h24)).toBe('-')
    expect(timeMaskHint('09:30', h24)).toBe('')
    expect(timeMaskHint('09:30', { hour12: false, seconds: true })).toBe(':--')
    expect(timeMaskHint('۰۹:', h24)).toBe('--') // Persian digits count as digits
  })
  it('12-hour: the period follows — its label once known, -- until then; nothing once it is in the text', () => {
    expect(timeMaskHint('09:3', h12)).toBe('- --')
    expect(timeMaskHint('09:3', h12, 'pm')).toBe('- PM')
    expect(timeMaskHint('09:30', h12)).toBe(' --')
    expect(timeMaskHint('09:30 PM', h12, 'pm')).toBe('')
    expect(timeMaskHint('09:30 ق.ظ', { hour12: true, periods: ['ق.ظ', 'ب.ظ'] }, 'am')).toBe('')
  })
})
