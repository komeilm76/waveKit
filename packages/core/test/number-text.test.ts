import { describe, expect, it } from 'vitest'
import { parseNumberText, toAsciiDigits } from '../src/utils/text.ts'

describe('parseNumberText', () => {
  it('plain, negative, partial and empty input', () => {
    expect(parseNumberText('42')).toBe(42)
    expect(parseNumberText(' -3.5 ')).toBe(-3.5)
    expect(parseNumberText('−7')).toBe(-7) // U+2212
    expect(parseNumberText('1.')).toBe(1)
    expect(parseNumberText('.5')).toBe(0.5)
    for (const s of ['', '-', '.', ',', '-.']) expect(parseNumberText(s)).toBeNull()
  })
  it('rejects text that is not one number (instead of reading part of it)', () => {
    for (const s of ['1-2', '--1', '1e5', 'abc', '1.2.3,4,5', '٫']) expect(parseNumberText(s)).toBeNull()
  })
  it('decimal comma and grouping marks in either convention', () => {
    expect(parseNumberText('1,5')).toBe(1.5)
    expect(parseNumberText('1,234.5')).toBe(1234.5)
    expect(parseNumberText('1.234,5')).toBe(1234.5)
    expect(parseNumberText('1.000.000')).toBe(1000000)
    expect(parseNumberText('1,000,000')).toBe(1000000)
    expect(parseNumberText('1 000 000,25')).toBe(1000000.25)
    expect(parseNumberText('1\u202f000')).toBe(1000)
  })
  it('a lone mark before exactly three digits groups thousands only in whole-number fields', () => {
    expect(parseNumberText('1,000')).toBe(1)
    expect(parseNumberText('1,000', true)).toBe(1000)
    expect(parseNumberText('1.250', true)).toBe(1250)
    expect(parseNumberText('1,5', true)).toBe(1.5)
  })
  it('Persian and Arabic-Indic digits and separators', () => {
    expect(toAsciiDigits('۱۴۰۵ / ٢٠٢٦')).toBe('1405 / 2026')
    expect(parseNumberText('۱۲٫۵')).toBe(12.5)
    expect(parseNumberText('١٬٢٣٤')).toBe(1234)
    expect(parseNumberText('-۳')).toBe(-3)
  })
  it('full-width digits and marks from CJK input methods', () => {
    expect(toAsciiDigits('１２３')).toBe('123')
    expect(parseNumberText('１，２３４．５')).toBe(1234.5)
    expect(parseNumberText('－４２')).toBe(-42)
  })
})
