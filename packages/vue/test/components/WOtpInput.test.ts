import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { WOtpInput } from '../../src/index.ts'

describe('WOtpInput', () => {
  it('one real, labelled input with OTP autofill hints; the boxes are decoration', () => {
    const w = mount(WOtpInput, { props: { length: 6 } })
    const input = w.find('input')
    expect(w.findAll('input')).toHaveLength(1)
    expect(input.attributes('autocomplete')).toBe('one-time-code')
    expect(input.attributes('inputmode')).toBe('numeric')
    // no maxlength: the browser would cut a paste like "123 456" to 6 characters before cleaning
    expect(input.attributes('maxlength')).toBeUndefined()
    expect(w.find('label').attributes('for')).toBe(input.attributes('id'))
    expect(w.find('.wk-otp__slots').attributes('aria-hidden')).toBe('true')
    expect(w.findAll('.wk-otp__slot')).toHaveLength(6)
  })

  it('drops invalid characters (also from paste), fills the boxes and emits complete once', async () => {
    const w = mount(WOtpInput, { props: { length: 6, modelValue: '' } })
    const input = w.find('input')
    await input.setValue('12a-34 56789')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['123456'])
    await w.setProps({ modelValue: '123456' })
    expect(w.findAll('.wk-otp__slot').map((s) => s.text())).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(w.emitted('complete')).toEqual([['123456']])
  })

  it('text type with uppercase; mask hides characters; split adds a gap', async () => {
    const w = mount(WOtpInput, { props: { length: 4, type: 'text', uppercase: true, modelValue: '' } })
    await w.find('input').setValue('ab-c1')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['ABC1'])
    const m = mount(WOtpInput, { props: { length: 4, mask: true, modelValue: '12', split: 2 } })
    expect(m.find('input').attributes('type')).toBe('password')
    expect(m.findAll('.wk-otp__slot').map((s) => s.text())).toEqual(['•', '•', '', ''])
    expect(m.findAll('.wk-otp__split')).toHaveLength(1)
  })

  it('error and helper are linked with aria-describedby (merged with the user’s)', () => {
    const w = mount(WOtpInput, { props: { error: 'Wrong code' }, attrs: { 'aria-describedby': 'extra' } })
    const input = w.find('input')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe(`extra ${w.find('.wk-otp__support').attributes('id')}`)
    expect(w.find('.wk-otp__support').text()).toBe('Wrong code')
  })

  it('the active box follows the value while focused', async () => {
    const w = mount(WOtpInput, { props: { modelValue: '12' }, attachTo: document.body })
    await w.find('input').trigger('focus')
    expect(w.findAll('.wk-otp__slot')[2]!.classes()).toContain('wk-otp__slot--active')
    w.unmount()
  })

  it('Persian / Arabic-Indic digits typed on a phone keyboard become the ASCII code', async () => {
    const w = mount(WOtpInput, { props: { length: 6, modelValue: '' } })
    await w.find('input').setValue('۱۲۳-٤٥٦')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['123456'])
    expect(w.emitted('complete')).toEqual([['123456']])
  })

  it('full-width digits from an input method count, read once the composition ends', async () => {
    const w = mount(WOtpInput, { props: { length: 4, modelValue: '' } })
    const el = w.find('input').element as HTMLInputElement
    el.value = '１２'
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    expect(w.emitted('update:modelValue')).toBeUndefined()
    el.value = '１２３４'
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['1234'])
  })

  it('an Android keyboard composing letters fills the boxes as it types (not only after a space)', async () => {
    const w = mount(WOtpInput, { props: { length: 4, type: 'text', modelValue: '' } })
    const el = w.find('input').element as HTMLInputElement
    el.value = 'ab'
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'ab', inputType: 'insertCompositionText', isComposing: true }))
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['ab'])
    expect(el.value).toBe('ab')
  })
})
