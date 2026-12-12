import { describe, expect, it } from 'vitest'
import { MASK_PRESETS, isMaskComplete, isNumericMask, maskHint, maskRemove, maskText, unmaskText, type MaskOptions } from '../src/forms/mask.ts'

const phone: MaskOptions = { mask: '(###) ###-####' }
/** Type `keys` one by one at the end, as a user would. */
function type(keys: string, o: MaskOptions) {
  let text = ''
  for (const k of keys) text = maskText(text + k, text.length + 1, o).text
  return text
}

describe('maskText', () => {
  it('formats as you type, writing literals only once a character follows them', () => {
    expect(type('1', phone)).toBe('(1')
    expect(type('123', phone)).toBe('(123')
    expect(type('1234', phone)).toBe('(123) 4')
    expect(type('1234567890', phone)).toBe('(123) 456-7890')
    expect(type('12345678901', phone)).toBe('(123) 456-7890')
  })
  it('drops characters that fit no slot', () => {
    expect(type('12a3', phone)).toBe('(123')
    expect(maskText('abc', 3, phone).text).toBe('')
  })
  it('takes pasted text in either shape', () => {
    expect(maskText('(123) 456-7890', 14, phone).text).toBe('(123) 456-7890')
    expect(maskText('123-456-7890', 12, phone).text).toBe('(123) 456-7890')
    expect(maskText('1234567890', 10, phone).raw).toBe('1234567890')
  })
  it('keeps the caret after the same typed character', () => {
    // typed 9 between 4 and 5 of "(123) 45"
    const r = maskText('(123) 495', 8, phone)
    expect(r.text).toBe('(123) 495')
    expect(r.caret).toBe(8)
    // inserting in the middle pushes the rest across a literal
    const s = maskText('(123) 4956-789', 8, phone)
    expect(s.text).toBe('(123) 495-6789')
    expect(s.caret).toBe(8)
    // the caret after the leading literal when nothing typed precedes it
    expect(maskText('1', 0, phone).caret).toBe(1)
    expect(maskText('', 0, phone).caret).toBe(0)
  })
  it('reads Persian and Arabic-Indic digits', () => {
    expect(maskText('۱۲۳٤', 4, phone).text).toBe('(123) 4')
  })
  it('transforms letters and accepts any script', () => {
    expect(type('ab12', { mask: 'AA-##' })).toBe('AB-12')
    expect(type('k1a2b3', { mask: 'A#A #A#' })).toBe('K1A 2B3')
    expect(type('Xy', { mask: 'aa' })).toBe('xy')
    expect(type('دی', { mask: 'AA' })).toBe('دی')
  })
  it('escapes a token character with a backslash', () => {
    expect(type('12', { mask: '\\###' })).toBe('#12')
  })
  it('takes custom tokens', () => {
    const hex: MaskOptions = { mask: '#HHHHHH', tokens: { H: { pattern: /[0-9a-f]/i, transform: (c) => c.toUpperCase() } } }
    // '#' is still a token here: the literal hash has to be escaped
    expect(type('0ff', { ...hex, mask: '\\#HHHHHH' })).toBe('#0FF')
    expect(type('zz0f', { ...hex, mask: '\\#HHHHHH' })).toBe('#0F')
  })
  it('expands presets', () => {
    expect(type('4242424242424242', { mask: 'credit-card' })).toBe('4242 4242 4242 4242')
    expect(Object.keys(MASK_PRESETS)).toContain('iso-date')
  })
  it('grows into the next mask when the first is full', () => {
    const zip: MaskOptions = { mask: ['#####-####', '#####'] }
    expect(type('12345', zip)).toBe('12345')
    expect(isMaskComplete('12345', zip)).toBe(true)
    expect(type('123456', zip)).toBe('12345-6')
    expect(maskText('123456', 6, zip).mask).toBe('#####-####')
  })
  it('reports completeness and the raw value', () => {
    expect(maskText('(123) 456-7890', 0, phone).complete).toBe(true)
    expect(maskText('(123) 456', 0, phone).complete).toBe(false)
    expect(unmaskText('(123) 456-7890', phone)).toBe('1234567890')
  })
})

describe('maskHint', () => {
  it('is the rest of the shape', () => {
    expect(maskHint('', phone)).toBe('(___) ___-____')
    expect(maskHint('(12', phone)).toBe('_) ___-____')
    expect(maskHint('(123) 456-7890', phone)).toBe('')
    expect(maskHint('(1', phone, '#')).toBe('##) ###-####')
  })
})

describe('maskRemove', () => {
  it('removes the nearest typed character across a literal, moving the rest up', () => {
    const r = maskRemove('(123) 456', 6, 'backward', phone)!
    expect(r.text).toBe('(124) 56')
    expect(r.caret).toBe(3)
    const f = maskRemove('(123) 456', 4, 'forward', phone)!
    expect(f.text).toBe('(123) 56')
    expect(f.caret).toBe(4) // Delete keeps the caret where it was
  })
  it('leaves a typed neighbour to the input', () => {
    expect(maskRemove('(123) 456', 3, 'backward', phone)).toBeNull()
    expect(maskRemove('(123', 1, 'forward', phone)).toBeNull()
  })
  it('empties the field from a lone leading literal', () => {
    const r = maskRemove('(1', 1, 'backward', phone)
    // caret after "(": nothing typed before it, so nothing to remove
    expect(r).toBeNull()
  })
})

describe('isNumericMask', () => {
  it('is true only for digit-only masks', () => {
    expect(isNumericMask(phone)).toBe(true)
    expect(isNumericMask({ mask: 'A#A #A#' })).toBe(false)
    expect(isNumericMask({ mask: ['#####', '#####-####'] })).toBe(true)
  })
})
