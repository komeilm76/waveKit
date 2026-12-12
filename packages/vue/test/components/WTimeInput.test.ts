import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WTimeInput from '../../src/components/WTimeInput/WTimeInput.vue'
import { setViewport } from '../helpers.ts'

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

  for (const cancelable of [true, false]) {
    it(`the same on Android keyboards (beforeinput ${cancelable ? '' : 'not '}cancelable, no usable keydown)`, async () => {
      const { input, type } = setup()
      const androidDelete = async (inputType: 'deleteContentBackward' | 'deleteContentForward') => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true, cancelable: true }))
        if (input.dispatchEvent(new InputEvent('beforeinput', { inputType, bubbles: true, cancelable }))) {
          const at = input.selectionStart ?? 0
          const back = inputType === 'deleteContentBackward'
          input.value = back ? input.value.slice(0, at - 1) + input.value.slice(at) : input.value.slice(0, at) + input.value.slice(at + 1)
          input.setSelectionRange(back ? at - 1 : at, back ? at - 1 : at)
          input.dispatchEvent(new InputEvent('input', { inputType, bubbles: true }))
        }
        await nextTick()
      }
      await type('0930')
      input.setSelectionRange(3, 3) // 09:|30
      await androidDelete('deleteContentBackward')
      expect(input.value).toBe('00:30')
      input.setSelectionRange(2, 2) // 00|:30
      await androidDelete('deleteContentForward')
      expect(input.value).toBe('00:0')
    })
  }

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

describe('WTimeInput format hint', () => {
  const hint = () => document.querySelector<HTMLElement>('.wk-time-input__hint')
  const rest = () => hint()?.lastElementChild?.textContent

  it('shows the rest of the shape after the typed text while focused (aria-hidden overlay)', async () => {
    const { input, type, blur } = setup()
    input.focus()
    await nextTick()
    expect(hint()).toBeNull() // nothing typed yet: the placeholder shows the shape
    await type('9')
    expect(hint()!.getAttribute('aria-hidden')).toBe('true')
    // The typed text is repeated (invisible) so the hint starts where the text ends.
    expect(hint()!.firstElementChild!.textContent).toBe('09:')
    expect(hint()!.firstElementChild!.classList).toContain('wk-time-input__typed')
    expect(rest()).toBe('--')
    await type('3')
    expect(rest()).toBe('-')
    await type('0')
    expect(hint()).toBeNull() // complete
    await blur()
    await type('') // focus again, text unchanged
    expect(hint()).toBeNull()
  })

  it('hides on blur; 12-hour adds the period; seconds add their segment', async () => {
    const a = setup({ hour12: true, locale: 'en-US' })
    await a.type('093')
    expect(rest()).toMatch(/^- (AM|--)$/)
    await a.blur()
    expect(hint()).toBeNull()
    a.w.unmount()
    mounted.splice(0)
    const b = setup({ seconds: true })
    await b.type('0930')
    expect(b.input.value).toBe('09:30:') // the separator fills in
    expect(rest()).toBe('--')
  })

  it('formatHint=false and readonly show no hint', async () => {
    const a = setup({ formatHint: false })
    await a.type('9')
    expect(a.input.value).toBe('09:')
    expect(hint()).toBeNull()
    a.w.unmount()
    mounted.splice(0)
    const b = setup({ readonly: true }, '09:30')
    b.input.focus()
    b.input.value = '09:3'
    b.input.dispatchEvent(new InputEvent('input', { bubbles: true }))
    await nextTick()
    expect(hint()).toBeNull()
  })

  it('disabling the field while typing removes the hint', async () => {
    const disabled = ref(false)
    const w = mount(defineComponent({ setup: () => () => h(WTimeInput, { label: 'Start', hour12: false, modelValue: null, disabled: disabled.value }) }), { attachTo: document.body })
    mounted.push(w)
    const input = w.get('input').element as HTMLInputElement
    input.focus()
    input.value = '9'
    input.setSelectionRange(1, 1)
    input.dispatchEvent(new InputEvent('input', { bubbles: true, data: '9', inputType: 'insertText' }))
    await nextTick()
    expect(hint()).not.toBeNull()
    disabled.value = true
    await nextTick()
    expect(hint()).toBeNull()
  })

  it('in an end-aligned (RTL) field it reserves its width after the text without resizing the input', async () => {
    const { input, type, blur } = setup()
    input.style.textAlign = 'end'
    const spy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.parentElement?.classList.contains('wk-time-input__hint') ? 36 : 0
    })
    try {
      await type('9')
      await nextTick()
      await nextTick()
      expect(hint()!.style.justifyContent).toBe('flex-end')
      // Padding on the right, the same amount taken back on the left: the outer size is unchanged.
      expect(input.style.paddingRight).toMatch(/^calc\((0px \+ )?36px\)$/)
      expect(input.style.marginLeft).toBe('-36px')
      await blur()
      await nextTick()
      await nextTick()
      expect(input.style.paddingRight).toBe('')
      expect(input.style.marginLeft).toBe('')
    } finally {
      spy.mockRestore()
    }
  })
})

describe('WTimeInput format hint (resize)', () => {
  it('is placed again when the field resizes while it shows, and stops observing when hidden', async () => {
    const observed: Element[] = []
    let fire: (() => void) | null = null
    let disconnects = 0
    class FakeRO {
      constructor(cb: () => void) { fire = cb }
      observe(el: Element) { observed.push(el) }
      disconnect() { disconnects++ }
    }
    vi.stubGlobal('ResizeObserver', FakeRO)
    try {
      const { input, type, blur } = setup()
      await type('9')
      await nextTick()
      await nextTick()
      expect(observed).toHaveLength(1)
      expect(observed[0]!.classList.contains('wk-time-input')).toBe(true)
      const hintEl = () => document.querySelector<HTMLElement>('.wk-time-input__hint')!
      expect(hintEl().style.width).toBe('0px')
      // The field grows (jsdom has no layout: fake the input's box).
      const spy = vi.spyOn(input, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 180, height: 24, right: 180, bottom: 24, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
      fire!()
      await nextTick()
      expect(hintEl().style.width).toBe('180px')
      spy.mockRestore()
      await blur()
      await nextTick()
      expect(disconnects).toBeGreaterThan(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('WTimeInput picker', () => {
  const flush = async () => {
    await nextTick()
    await nextTick()
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
  }
  afterEach(() => {
    document.body.innerHTML = ''
    setViewport(1280)
  })
  const toggle = () => document.querySelector<HTMLButtonElement>('.wk-time-input .wk-date-picker__toggle')
  const panel = () => document.querySelector<HTMLElement>('.wk-time-panel')
  const segments = () => [...document.querySelectorAll<HTMLInputElement>('.wk-time-panel__segment')]
  const action = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.wk-time-panel .wk-date-picker__action')].find((b) => b.textContent === label)!
  const keyOn = (el: Element, k: string, init: KeyboardEventInit = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

  it('is opt-in: no clock button and Alt+↓ does nothing without `picker`', async () => {
    setViewport(1280)
    const { value, input } = setup({}, '09:30')
    expect(toggle()).toBeNull()
    input.focus()
    keyOn(input, 'ArrowDown', { altKey: true })
    await flush()
    expect(panel()).toBeNull()
    expect(value.value).toBe('09:30')
  })

  it('the clock button opens the panel in a popover at the value; OK applies HH:mm and focus returns to the field', async () => {
    setViewport(1280)
    const { value, changes, input } = setup({ picker: true, step: 5 }, '09:30')
    expect(toggle()!.getAttribute('aria-haspopup')).toBe('dialog')
    expect(toggle()!.getAttribute('aria-expanded')).toBe('false')
    toggle()!.click()
    await flush()
    expect(document.querySelector('.wk-popover .wk-time-panel')).not.toBeNull()
    expect(toggle()!.getAttribute('aria-expanded')).toBe('true')
    const [hour, minute] = segments()
    expect([hour!.value, minute!.value]).toEqual(['09', '30'])
    keyOn(hour!, 'ArrowUp')
    await nextTick()
    keyOn(segments()[1]!, 'ArrowUp')
    await nextTick()
    expect(value.value).toBe('09:30') // staged until OK
    action('OK').click()
    await flush()
    expect(value.value).toBe('10:35')
    expect(changes).toEqual(['10:35'])
    expect(input.value).toBe('10:35')
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(input)
  })

  it('Alt+↓ opens it from the field; Cancel and Escape change nothing', async () => {
    setViewport(1280)
    const { value, changes, input } = setup({ picker: true }, '09:30')
    input.focus()
    keyOn(input, 'ArrowDown', { altKey: true })
    await flush()
    expect(panel()).not.toBeNull()
    keyOn(segments()[0]!, 'ArrowUp')
    await nextTick()
    action('Cancel').click()
    await flush()
    expect(panel()).toBeNull()
    expect(value.value).toBe('09:30')
    expect(document.activeElement).toBe(input)
    keyOn(input, 'ArrowDown', { altKey: true })
    await flush()
    keyOn(segments()[0]!, 'ArrowUp')
    await nextTick()
    keyOn(document.activeElement!, 'Escape')
    await flush()
    expect(panel()).toBeNull()
    expect(value.value).toBe('09:30')
    expect(changes).toEqual([])
  })

  it('keeps the seconds of the value (the panel has none)', async () => {
    setViewport(1280)
    const { value } = setup({ picker: true, seconds: true }, '09:30:45')
    toggle()!.click()
    await flush()
    keyOn(segments()[0]!, 'ArrowUp')
    await nextTick()
    action('OK').click()
    await flush()
    expect(value.value).toBe('10:30:45')
  })

  it('min / max: starts inside the range, and OK is disabled with a message outside it', async () => {
    setViewport(1280)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 6, 6, 10))
    try {
      const { value } = setup({ picker: true, min: '08:00', max: '18:00' })
      toggle()!.click()
      await flush()
      expect(segments().map((s) => s.value)).toEqual(['08', '00']) // 06:10 now, clamped to min
      keyOn(segments()[0]!, 'ArrowDown')
      await nextTick()
      expect(segments().map((s) => s.value)).toEqual(['08', '00']) // ↓ stops at min
      segments()[0]!.value = '07' // typing is not clamped: the message explains instead
      segments()[0]!.dispatchEvent(new InputEvent('input', { bubbles: true, data: '07' }))
      await nextTick()
      expect(action('OK').disabled).toBe(true)
      expect(document.querySelector('.wk-time-panel__range')!.textContent).toBeTruthy()
      keyOn(segments()[0]!, 'ArrowUp')
      await nextTick()
      expect(action('OK').disabled).toBe(false)
      action('OK').click()
      await flush()
      expect(value.value).toBe('08:00')
    } finally {
      vi.useRealTimers()
    }
  })

  it('min / max with seconds: ↑ stops at the last minute whose time, with the kept second, is in range', async () => {
    setViewport(1280)
    const { value } = setup({ picker: true, seconds: true, max: '17:00:30' }, '16:20:45')
    toggle()!.click()
    await flush()
    keyOn(segments()[0]!, 'ArrowUp')
    await nextTick()
    expect(segments().map((s) => s.value)).toEqual(['16', '59']) // 16:59:45 (17:00:45 is past max)
    action('OK').click()
    await flush()
    expect(value.value).toBe('16:59:45')
  })

  it('a typed off-grid minute snaps to `step` on OK', async () => {
    setViewport(1280)
    const { value } = setup({ picker: true, step: 15 }, '09:00')
    toggle()!.click()
    await flush()
    const minute = segments()[1]!
    minute.focus()
    minute.value = '20'
    minute.dispatchEvent(new InputEvent('input', { bubbles: true, data: '20' }))
    await nextTick()
    action('OK').click()
    await flush()
    expect(value.value).toBe('09:15')
  })

  it('a bottom sheet on compact windows (sheet="auto"); sheet="never" keeps the popover', async () => {
    setViewport(400)
    const a = setup({ picker: true }, '09:30')
    toggle()!.click()
    await flush()
    expect(document.querySelector('.wk-dialog .wk-time-panel')).not.toBeNull()
    action('Cancel').click()
    await flush()
    a.w.unmount()
    mounted.splice(0)
    document.body.innerHTML = ''
    setup({ picker: true, sheet: 'never' }, '09:30')
    toggle()!.click()
    await flush()
    expect(document.querySelector('.wk-popover .wk-time-panel')).not.toBeNull()
  })

  it('readonly and disabled: the button is disabled and Alt+↓ does not open', async () => {
    setViewport(1280)
    for (const p of [{ readonly: true }, { disabled: true }]) {
      const { w, input } = setup({ picker: true, ...p }, '09:30')
      expect(toggle()!.disabled).toBe(true)
      keyOn(input, 'ArrowDown', { altKey: true })
      await flush()
      expect(panel()).toBeNull()
      w.unmount()
      mounted.splice(0)
      document.body.innerHTML = ''
    }
  })
})
