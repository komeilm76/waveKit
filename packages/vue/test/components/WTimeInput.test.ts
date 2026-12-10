import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WTimeInput from '../../src/components/WTimeInput/WTimeInput.vue'

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => mounted.splice(0).forEach((w) => w.unmount()))

function setup(props: Record<string, unknown> = {}, initial: string | null = null) {
  const value = ref<string | null>(initial)
  const changes: Array<string | null> = []
  const w = mount(
    defineComponent({
      setup: () => () => h(WTimeInput, { label: 'Start', hour12: false, ...props, modelValue: value.value, 'onUpdate:modelValue': (v: string | null) => (value.value = v), onChange: (v: string | null) => changes.push(v) }),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  const input = w.get('input.wk-field__input').element as HTMLInputElement
  /** Type each key at the caret, as the browser would before `input` fires. */
  const type = async (keys: string) => {
    input.focus()
    for (const k of keys) {
      const at = input.selectionStart ?? input.value.length
      input.value = input.value.slice(0, at) + k + input.value.slice(input.selectionEnd ?? at)
      input.setSelectionRange(at + 1, at + 1)
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: k, inputType: 'insertText' }))
      await nextTick()
    }
  }
  const key = async (k: string) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
    input.dispatchEvent(e)
    await nextTick()
    await nextTick()
    return e.defaultPrevented
  }
  const blur = async () => {
    input.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
  }
  const error = () => w.find('.wk-field__support-text').text()
  return { w, value, changes, input, type, key, blur, error }
}

describe('WTimeInput', () => {
  it('masks as you type: separators appear, single digits that cannot start a segment are padded', async () => {
    const { input, type } = setup()
    await type('9')
    expect(input.value).toBe('09:')
    expect(input.selectionStart).toBe(3)
    await type('3')
    expect(input.value).toBe('09:3')
    await type('07') // the 7 has no room
    expect(input.value).toBe('09:30')
  })

  it('applies on blur and Enter (HH:mm); the text takes the value\'s own shape', async () => {
    const { value, changes, input, type, key, blur } = setup()
    await type('13')
    await blur() // hour only = :00
    expect(value.value).toBe('13:00')
    expect(input.value).toBe('13:00')
    input.value = ''
    await type('0745')
    await key('Enter')
    expect(value.value).toBe('07:45')
    expect(changes).toEqual(['13:00', '07:45'])
  })

  it('a half-typed time shows an error and keeps the value; clearing the text clears it', async () => {
    const { value, input, type, blur, error } = setup({}, '08:00')
    input.value = ''
    await type('08:3')
    await blur()
    expect(value.value).toBe('08:00')
    expect(error()).toMatch(/Enter a time like 21:30/)
    input.value = ''
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
    await blur()
    expect(value.value).toBeNull()
  })

  it('min / max: typed times outside them are refused with a message; ↑ / ↓ stay inside', async () => {
    const { value, input, type, blur, key, error } = setup({ min: '09:00', max: '17:30' }, '17:00')
    input.value = ''
    await type('1800')
    await blur()
    expect(value.value).toBe('17:00')
    expect(error()).toBe('Choose a time between 09:00 and 17:30')
    input.value = '17:00'
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
    input.setSelectionRange(1, 1) // in the hour
    expect(await key('ArrowUp')).toBe(true)
    expect(value.value).toBe('17:30') // 18:00 clamped
  })

  it('↑ / ↓ step the segment under the caret (minutes by `step`, snapping) and keep it selected', async () => {
    const { value, input, key } = setup({ step: 15 }, '09:07')
    input.focus()
    input.setSelectionRange(4, 4)
    await key('ArrowUp')
    expect(value.value).toBe('09:15')
    expect([input.selectionStart, input.selectionEnd]).toEqual([3, 5])
    input.setSelectionRange(0, 0)
    await key('ArrowDown')
    expect(value.value).toBe('08:15')
  })

  it('12-hour: a / p set the period, shown with the digits; ↑ on the period flips it; model stays 24-hour', async () => {
    const { value, input, type, blur, key } = setup({ hour12: true, locale: 'en-US' })
    await type('930p')
    expect(input.value).toBe('09:30 PM')
    await blur()
    expect(value.value).toBe('21:30')
    input.focus()
    input.setSelectionRange(7, 7)
    await key('ArrowUp')
    expect(value.value).toBe('09:30')
    expect(input.value).toBe('09:30 AM')
  })

  it('12-hour without a typed period keeps the half of the day the value had', async () => {
    const { value, input, type, blur } = setup({ hour12: true, locale: 'en-US' }, '14:00')
    input.value = ''
    await type('0315')
    await blur()
    expect(value.value).toBe('15:15')
  })

  it('seconds: HH:mm:ss, a third segment', async () => {
    const { value, input, type, blur } = setup({ seconds: true })
    await type('235959')
    expect(input.value).toBe('23:59:59')
    await blur()
    expect(value.value).toBe('23:59:59')
  })

  it('Backspace / Delete next to a separator remove the nearest digit; deleting backwards empties the field', async () => {
    const { input, type, key } = setup()
    await type('09')
    expect(input.value).toBe('09:')
    expect(await key('Backspace')).toBe(true) // the caret is after the separator
    expect(input.value).toBe('0')
    input.value = ''
    await type('0930')
    input.setSelectionRange(3, 3) // 09:|30 — digits follow: the minutes stay where they are
    await key('Backspace')
    expect(input.value).toBe('00:30')
    expect(input.selectionStart).toBe(2)
    input.setSelectionRange(2, 2) // 00|:30 — Delete takes the digit after the separator
    await key('Delete')
    expect(input.value).toBe('00:0')
  })

  it('updateOn [] : typing is not applied, leaving the field puts the value back', async () => {
    const { value, input, type, blur } = setup({ updateOn: [] }, '10:00')
    input.value = ''
    await type('1130')
    await blur()
    expect(value.value).toBe('10:00')
    expect(input.value).toBe('10:00')
  })

  it('digits read left to right (dir=ltr), numeric keyboard in 24-hour, hidden input for forms, read-only blocks keys', async () => {
    const { w, input, key } = setup({ name: 'start', readonly: true }, '06:30')
    expect(input.getAttribute('dir')).toBe('ltr')
    expect(input.getAttribute('inputmode')).toBe('numeric')
    expect(input.placeholder).toBe('--:--')
    expect((w.get('input[type="hidden"]').element as HTMLInputElement).value).toBe('06:30')
    expect(await key('ArrowUp')).toBe(false)
  })
})
