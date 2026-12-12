import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WMaskInput from '../../src/components/WMaskInput/WMaskInput.vue'

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => mounted.splice(0).forEach((w) => w.unmount()))

function setup(props: Record<string, unknown> = {}, initial = '') {
  const value = ref(initial)
  const events: Record<string, unknown[]> = { complete: [], change: [], clear: [] }
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(WMaskInput, {
          label: 'Phone',
          mask: '(###) ###-####',
          ...props,
          modelValue: value.value,
          'onUpdate:modelValue': (v: string) => (value.value = v),
          onComplete: (v: string) => events.complete!.push(v),
          onChange: (v: string) => events.change!.push(v),
          onClear: () => events.clear!.push(true),
        }),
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
    return e.defaultPrevented
  }
  const blur = async () => {
    input.dispatchEvent(new FocusEvent('blur'))
    await nextTick()
  }
  return { w, value, input, type, key, blur, events }
}

describe('WMaskInput', () => {
  it('formats as you type and keeps the typed characters as the value', async () => {
    const { input, type, value } = setup()
    await type('5551234')
    expect(input.value).toBe('(555) 123-4')
    expect(value.value).toBe('5551234')
    expect(input.selectionStart).toBe(11)
  })

  it('returnMasked puts the formatted text in the model', async () => {
    const { type, value } = setup({ returnMasked: true })
    await type('555')
    expect(value.value).toBe('(555')
  })

  it('shows a value set from outside in its shape, in either form', async () => {
    const { input, value } = setup({}, '5551234567')
    expect(input.value).toBe('(555) 123-4567')
    value.value = '(222) 333-4444'
    await nextTick()
    expect(input.value).toBe('(222) 333-4444')
  })

  it('drops characters that fit no slot', async () => {
    const { input, type, value } = setup()
    await type('5a5-5')
    expect(input.value).toBe('(555')
    expect(value.value).toBe('555')
  })

  it('takes pasted text and fires complete once', async () => {
    const { input, events, value, type } = setup()
    input.focus()
    input.value = '555-123-4567'
    input.setSelectionRange(12, 12)
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
    await nextTick()
    expect(input.value).toBe('(555) 123-4567')
    expect(value.value).toBe('5551234567')
    expect(events.complete).toEqual(['5551234567'])
    await type('8') // no room: nothing changes, no second complete
    expect(events.complete).toHaveLength(1)
    // a paste over the full value with another full value completes again
    input.value = '(222) 333-4444'
    input.setSelectionRange(14, 14)
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
    await nextTick()
    expect(events.complete).toEqual(['5551234567', '2223334444'])
  })

  it('Backspace next to a literal removes the nearest typed character', async () => {
    const { input, type, key, value } = setup()
    await type('555123')
    input.setSelectionRange(6, 6) // after "(555) "
    expect(await key('Backspace')).toBe(true)
    expect(input.value).toBe('(551) 23')
    expect(value.value).toBe('55123')
    expect(input.selectionStart).toBe(3)
    // next to a typed character the input does it itself
    input.setSelectionRange(2, 2)
    expect(await key('Backspace')).toBe(false)
  })

  it('does not edit a read-only or disabled field from the keyboard', async () => {
    for (const p of [{ readonly: true }, { disabled: true }]) {
      const { input, key } = setup(p, '555123')
      input.setSelectionRange(6, 6)
      expect(await key('Backspace')).toBe(false)
      expect(input.value).toBe('(555) 123')
      expect(input.readOnly || input.disabled).toBe(true)
    }
  })

  it('an incomplete value shows an error on blur, clears it when complete, and allowIncomplete opts out', async () => {
    const { w, type, blur } = setup()
    await type('555')
    await blur()
    expect(w.get('.wk-field').classes()).toContain('wk-field--error')
    expect(w.text()).toContain('Complete the format (___) ___-____')
    expect(w.get('input').attributes('aria-invalid')).toBe('true')
    await type('1234567')
    expect(w.get('.wk-field').classes()).not.toContain('wk-field--error')

    const b = setup({ allowIncomplete: true })
    await b.type('555')
    await b.blur()
    expect(b.w.get('.wk-field').classes()).not.toContain('wk-field--error')
  })

  it('a localised incomplete message and an explicit error win', async () => {
    const a = setup({ labels: { incomplete: 'Unvollständig' } })
    await a.type('5')
    await a.blur()
    expect(a.w.text()).toContain('Unvollständig')
    const b = setup({ error: 'Taken' })
    await b.type('5')
    await b.blur()
    expect(b.w.text()).toContain('Taken')
  })

  it('emits change when left with a different value', async () => {
    const { type, blur, events, input } = setup()
    input.focus()
    input.dispatchEvent(new FocusEvent('focus'))
    await blur()
    expect(events.change).toEqual([])
    input.dispatchEvent(new FocusEvent('focus'))
    await type('55')
    await blur()
    expect(events.change).toEqual(['55'])
  })

  it('the shape is the placeholder and the hint follows the text while focused', async () => {
    const { w, input, type } = setup()
    expect(input.placeholder).toBe('(___) ___-____')
    expect(w.find('.wk-mask-input__hint').exists()).toBe(false)
    input.dispatchEvent(new FocusEvent('focus'))
    await type('55')
    const hint = w.get('.wk-mask-input__hint')
    expect(hint.attributes('aria-hidden')).toBe('true')
    expect(hint.text()).toBe('(55_) ___-____')
    expect(w.get('.wk-mask-input__typed').text()).toBe('(55')
  })

  it('placeholderChar, placeholder and formatHint', async () => {
    const a = setup({ placeholderChar: '#', placeholder: 'Your number' })
    expect(a.input.placeholder).toBe('Your number')
    a.input.dispatchEvent(new FocusEvent('focus'))
    await a.type('1')
    expect(a.w.get('.wk-mask-input__hint').text()).toBe('(1##) ###-####')
    const b = setup({ formatHint: false })
    b.input.dispatchEvent(new FocusEvent('focus'))
    await b.type('1')
    expect(b.w.find('.wk-mask-input__hint').exists()).toBe(false)
  })

  it('reads left to right with a numeric keyboard for digit masks; the caller can override', () => {
    const a = setup()
    expect(a.input.getAttribute('dir')).toBe('ltr')
    expect(a.input.getAttribute('inputmode')).toBe('numeric')
    const b = setup({ mask: 'A#A #A#', dir: 'auto' })
    expect(b.input.getAttribute('dir')).toBe('auto')
    expect(b.input.getAttribute('inputmode')).toBe('text')
  })

  it('grows into a longer mask', async () => {
    const { input, type } = setup({ mask: ['#####', '#####-####'] })
    await type('123456')
    expect(input.value).toBe('12345-6')
  })

  it('custom tokens and presets', async () => {
    const a = setup({ mask: '\\#HHHHHH', tokens: { H: { pattern: /[0-9a-f]/i, transform: (c: string) => c.toUpperCase() } } })
    await a.type('0fa')
    expect(a.input.value).toBe('#0FA')
    const b = setup({ mask: 'credit-card' })
    await b.type('42424242')
    expect(b.input.value).toBe('4242 4242')
  })

  it('clear empties the value', async () => {
    const { w, type, value, events, input } = setup({ clearable: true })
    await type('55')
    await w.get('button[aria-label="Clear"]').trigger('click')
    expect(value.value).toBe('')
    expect(input.value).toBe('')
    expect(events.clear).toHaveLength(1)
  })

  it('submits the model through a hidden input', async () => {
    const { w, type } = setup({ name: 'phone' })
    await type('555')
    expect(w.get('input[type=hidden]').attributes()).toMatchObject({ name: 'phone', value: '555' })
  })

  it('passes field props through (loading, required, glass, size, variant, slots)', () => {
    const w = mount(WMaskInput, {
      props: { mask: '###', label: 'Code', loading: true, required: true, size: 'sm', variant: 'outlined', glass: true },
      slots: { leading: () => h('span', { class: 'lead' }, 'L') },
      attrs: { class: 'mine', 'aria-describedby': 'x' },
    })
    mounted.push(w)
    expect(w.classes()).toContain('mine')
    expect(w.find('.wk-field--sm').exists()).toBe(true)
    expect(w.find('.wk-field__spinner').exists()).toBe(true)
    expect(w.get('input.wk-field__input').attributes('aria-busy')).toBe('true')
    expect(w.get('input.wk-field__input').attributes('required')).toBeDefined()
    expect(w.find('.wk-field--glass').exists()).toBe(true)
    expect(w.find('.lead').exists()).toBe(true)
    expect(w.get('input.wk-field__input').attributes('aria-describedby')).toContain('x')
  })

  it('reads Persian digits', async () => {
    const { input, type, value } = setup()
    await type('۵۵۵۱')
    expect(input.value).toBe('(555) 1')
    expect(value.value).toBe('5551')
  })

  describe('Android keyboards (no usable keydown: Backspace / Delete arrive as beforeinput + input)', () => {
    /** One Android edit: an `Unidentified` keydown, `beforeinput`, then — unless cancelled — the browser's own deletion and `input`. */
    async function androidDelete(input: HTMLInputElement, inputType: 'deleteContentBackward' | 'deleteContentForward', cancelable: boolean) {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true, cancelable: true }))
      const before = new InputEvent('beforeinput', { inputType, bubbles: true, cancelable })
      if (input.dispatchEvent(before)) {
        const at = input.selectionStart ?? 0
        const back = inputType === 'deleteContentBackward'
        input.value = back ? input.value.slice(0, at - 1) + input.value.slice(at) : input.value.slice(0, at) + input.value.slice(at + 1)
        const caret = back ? at - 1 : at
        input.setSelectionRange(caret, caret)
        input.dispatchEvent(new InputEvent('input', { inputType, bubbles: true }))
      }
      await nextTick()
    }
    for (const cancelable of [true, false]) {
      it(`a delete next to a literal removes the nearest digit (beforeinput ${cancelable ? '' : 'not '}cancelable)`, async () => {
        const { input, type, value } = setup()
        await type('5551234567')
        // Backspace right after "(555) ": the browser would take the space, which re-masking restores.
        input.setSelectionRange(6, 6)
        await androidDelete(input, 'deleteContentBackward', cancelable)
        expect(input.value).toBe('(551) 234-567')
        expect(value.value).toBe('551234567')
        // Forward delete just before ")": used to be stuck for good.
        input.setSelectionRange(4, 4)
        await androidDelete(input, 'deleteContentForward', cancelable)
        expect(input.value).toBe('(551) 345-67')
        await androidDelete(input, 'deleteContentForward', cancelable)
        expect(input.value).toBe('(551) 456-7')
        expect(value.value).toBe('5514567')
      })
    }

    it('masks while the keyboard composes (letter masks): fitting text is left alone, the rest is reformatted', async () => {
      const { input, value } = setup({ mask: 'XXXX-XXXX', label: 'Code' })
      input.focus()
      const moves: number[] = []
      const setRange = input.setSelectionRange.bind(input)
      input.setSelectionRange = (a, b, d) => (moves.push(a ?? 0), setRange(a, b, d))
      /** Gboard on a text keyboard: every key rewrites the composed word, `isComposing` throughout. */
      const compose = async (word: string) => {
        input.value = word
        setRange(word.length, word.length)
        input.dispatchEvent(new InputEvent('input', { bubbles: true, data: word, inputType: 'insertCompositionText', isComposing: true }))
        await nextTick()
      }
      await compose('ab1')
      expect(value.value).toBe('ab1') // live, before any space or blur
      expect(input.value).toBe('ab1')
      expect(moves).toEqual([]) // the composition was not disturbed
      await compose('ab12c')
      expect(input.value).toBe('ab12-c')
      expect(value.value).toBe('ab12c')
      expect(input.selectionStart).toBe(6)
    })

    it('a CJK input method composing full-width digits is not rewritten mid-composition', async () => {
      const { input, value } = setup()
      input.focus()
      input.value = '５５５'
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: '５５５', inputType: 'insertCompositionText', isComposing: true }))
      await nextTick()
      expect(input.value).toBe('５５５')
      expect(value.value).toBe('')
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '５５５' }))
      await nextTick()
      expect(input.value).toBe('(555')
      expect(value.value).toBe('555')
    })
  })
})
