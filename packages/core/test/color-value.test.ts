import { describe, expect, it } from 'vitest'
import { formatColor, hslToRgb, hsvFromColor, hsvToRgb, parseColor, rgbToHsl, rgbToHsv, sameColor } from '../src/forms/color.ts'

const close = (a: object, b: Record<string, number>, digits = 3) => {
  for (const k of Object.keys(b)) expect((a as Record<string, number>)[k], k).toBeCloseTo(b[k]!, digits)
}

describe('parseColor', () => {
  it('reads hex in every length, with or without #', () => {
    close(parseColor('#f00')!, { r: 1, g: 0, b: 0, a: 1 })
    close(parseColor('f008')!, { r: 1, g: 0, b: 0, a: 0x88 / 255 })
    close(parseColor('#6750A4')!, { r: 0x67 / 255, g: 0x50 / 255, b: 0xa4 / 255, a: 1 })
    close(parseColor('#6750a480')!, { a: 0x80 / 255 })
  })
  it('reads rgb() and hsl() in comma and space syntax, with alpha and units', () => {
    close(parseColor('rgb(255, 0, 0)')!, { r: 1, g: 0, b: 0, a: 1 })
    close(parseColor('rgba(255,0,0,0.5)')!, { a: 0.5 })
    close(parseColor('rgb(100% 0% 0% / 50%)')!, { r: 1, a: 0.5 })
    close(parseColor('hsl(120 100% 50%)')!, { r: 0, g: 1, b: 0 })
    close(parseColor('hsla(240, 100%, 50%, .25)')!, { b: 1, a: 0.25 })
    close(parseColor('hsl(0.5turn 100% 50%)')!, { r: 0, g: 1, b: 1 })
    close(parseColor('HSL(-120deg 100% 50%)')!, { b: 1 })
    close(parseColor('transparent')!, { a: 0 })
  })
  it('rejects anything else', () => {
    for (const s of ['', 'red', '#12', '#12345', 'rgb(1,2)', 'rgb(a,b,c)', 'hsl(1 2% 3% / 4 / 5)', 'oklch(0.5 0.1 200)', null, undefined]) expect(parseColor(s as string)).toBeNull()
  })
})

describe('conversions', () => {
  it('round-trips through HSV and HSL', () => {
    for (const hex of ['#6750a4', '#000000', '#ffffff', '#808080', '#ff8800', '#00ffcc']) {
      const c = parseColor(hex)!
      expect(formatColor(hsvToRgb(rgbToHsv(c)))).toBe(hex)
      expect(formatColor(hslToRgb(rgbToHsl(c)))).toBe(hex)
    }
  })
  it('gives the expected HSV', () => {
    close(rgbToHsv(parseColor('#ff0000')!), { h: 0, s: 1, v: 1 })
    close(rgbToHsv(parseColor('#00ff00')!), { h: 120, s: 1, v: 1 })
    close(rgbToHsv(parseColor('#808080')!), { h: 0, s: 0, v: 128 / 255 })
  })
})

describe('formatColor', () => {
  const c = { r: 1, g: 0.5, b: 0, a: 0.5 }
  it('formats hex, rgb and hsl, with alpha only when translucent', () => {
    expect(formatColor(c, 'hex')).toBe('#ff800080')
    expect(formatColor({ ...c, a: 1 }, 'hex')).toBe('#ff8000')
    expect(formatColor(c, 'rgb')).toBe('rgb(255 128 0 / 0.5)')
    expect(formatColor({ ...c, a: 1 }, 'rgb')).toBe('rgb(255 128 0)')
    expect(formatColor(c, 'hsl')).toBe('hsl(30 100% 50% / 0.5)')
    expect(formatColor(c, 'hex', false)).toBe('#ff8000')
  })
})

describe('sameColor', () => {
  it('compares at 8-bit precision', () => {
    expect(sameColor(parseColor('#6750a4'), parseColor('rgb(103 80 164)'))).toBe(true)
    expect(sameColor(parseColor('#6750a4'), parseColor('#6750a5'))).toBe(false)
    expect(sameColor(null, null)).toBe(true)
    expect(sameColor(null, parseColor('#000'))).toBe(false)
  })
})

describe('hsvFromColor', () => {
  it('keeps the hue for greys and hue + saturation for black', () => {
    const prev = { h: 200, s: 0.6, v: 0.8, a: 1 }
    expect(hsvFromColor(parseColor('#808080')!, prev)).toMatchObject({ h: 200, s: 0 })
    expect(hsvFromColor(parseColor('#000')!, prev)).toMatchObject({ h: 200, s: 0.6, v: 0 })
    expect(hsvFromColor(parseColor('#f00')!, prev)).toMatchObject({ h: 0, s: 1, v: 1 })
    expect(hsvFromColor(parseColor('#808080')!)).toMatchObject({ h: 0 })
  })
})
