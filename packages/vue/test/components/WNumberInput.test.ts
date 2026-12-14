import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { WNumberInput } from '../../src/index.ts'
import { pointer } from '../helpers.ts'

describe('WNumberInput', () => {
  it('a spinbutton text input (no type=number quirks) with value attributes', () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: 3, min: 0, max: 10 } })
    const input = w.find('input')
    expect(input.attributes('type')).toBe('text')
    expect(input.attributes('role')).toBe('spinbutton')
    expect(input.attributes('aria-valuenow')).toBe('3')
    expect(input.attributes('aria-valuemin')).toBe('0')
    expect(input.attributes('aria-valuemax')).toBe('10')
    expect(input.attributes('inputmode')).toBe('numeric')
    expect((input.element as HTMLInputElement).value).toBe('3')
  })
  it('tolerates a string modelValue (attribute / SSR-serialised props) instead of crashing', () => {
    // The type warning is expected (the prop is number | null); the runtime must not crash on it.
    ;(globalThis as { __wkAllowedVueWarnings?: RegExp[] }).__wkAllowedVueWarnings = [/Invalid prop: type check failed for prop "modelValue"/]
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: '15' as unknown as number, min: 1, max: 12 } })
    expect((w.find('input').element as HTMLInputElement).value).toBe('15')
    expect(w.find('input').attributes('aria-valuenow')).toBe('15')
  })

  it('keys: arrows step, PageUp/Down ×10, Home/End jump to the limits, all clamped', async () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: 5, min: 0, max: 20 } })
    const input = w.find('input')
    const last = () => w.emitted('update:modelValue')!.at(-1)![0]
    await input.trigger('keydown', { key: 'ArrowUp' })
    expect(last()).toBe(6)
    await w.setProps({ modelValue: 6 })
    await input.trigger('keydown', { key: 'PageUp' })
    expect(last()).toBe(16)
    await w.setProps({ modelValue: 16 })
    await input.trigger('keydown', { key: 'PageUp' })
    expect(last()).toBe(20)
    await input.trigger('keydown', { key: 'Home' })
    expect(last()).toBe(0)
  })

  it('typing: decimal comma accepted; out-of-range text is clamped and rounded on blur', async () => {
    const w = mount(WNumberInput, { props: { label: 'P', modelValue: null, step: 0.5, max: 10 } })
    const input = w.find('input')
    await input.setValue('2,5')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([2.5])
    await input.setValue('12.345')
    await input.trigger('blur')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([10])
    expect((input.element as HTMLInputElement).value).toBe('10.0')
    await input.setValue('abc')
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([null])
  })

  it('buttons: labelled, out of the Tab order, disabled at the limits, repeat while held', async () => {
    vi.useFakeTimers()
    const w = mount(WNumberInput, { props: { label: 'Q', modelValue: 0, min: 0, max: 100 } })
    const [dec, inc] = w.findAll('button')
    expect(dec!.attributes('aria-label')).toBe('Decrease')
    expect(inc!.attributes('tabindex')).toBe('-1')
    expect(dec!.attributes('disabled')).toBeDefined()
    inc!.element.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(400 + 60 * 3)
    inc!.element.dispatchEvent(pointer('pointerup'))
    expect(w.emitted('update:modelValue')!.length).toBe(4)
    vi.useRealTimers()
  })

  it('keyboard/AT activation of a button (click with detail 0) steps once', async () => {
    const w = mount(WNumberInput, { props: { label: 'Q', modelValue: 1 } })
    w.findAll('button')[1]!.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
    expect(w.emitted('update:modelValue')).toEqual([[2]])
  })

  it('controls="none" | "end"; readonly blocks changes', async () => {
    expect(mount(WNumberInput, { props: { controls: 'none' } }).findAll('button')).toHaveLength(0)
    const end = mount(WNumberInput, { props: { controls: 'end' } })
    expect(end.find('.wk-field__body').element.nextElementSibling?.tagName).toBe('BUTTON')
    const ro = mount(WNumberInput, { props: { readonly: true, modelValue: 1 } })
    await ro.find('input').trigger('keydown', { key: 'ArrowUp' })
    expect(ro.emitted('update:modelValue')).toBeUndefined()
  })

  it('reads Persian / Arabic digits and grouping marks; whole-number fields read 1,000 as a thousand', async () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: null } })
    const input = w.find('input')
    await input.setValue('۱۲۳')
    expect((input.element as HTMLInputElement).value).toBe('۱۲۳') // not stripped while typing
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([123])
    await input.setValue('1,000')
    await input.trigger('blur')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([1000])
    expect((input.element as HTMLInputElement).value).toBe('1000')
    const dec = mount(WNumberInput, { props: { label: 'P', modelValue: null, step: 0.1 } })
    await dec.find('input').setValue('۱۲٫۵')
    expect(dec.emitted('update:modelValue')!.at(-1)).toEqual([12.5])
  })

  it('text that is not a number puts the value back instead of clearing it; an empty field clears', async () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: 7 } })
    const input = w.find('input')
    await input.setValue('1-2')
    await input.trigger('blur')
    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect((input.element as HTMLInputElement).value).toBe('7')
    await input.setValue('')
    await input.trigger('blur')
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([null])
  })

  it('Home / End without a bound leave the caret keys alone', async () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: 5, max: 9 } })
    const input = w.find('input')
    const home = new KeyboardEvent('keydown', { key: 'Home', cancelable: true })
    input.element.dispatchEvent(home)
    expect(home.defaultPrevented).toBe(false)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    const end = new KeyboardEvent('keydown', { key: 'End', cancelable: true })
    input.element.dispatchEvent(end)
    expect(end.defaultPrevented).toBe(true)
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([9])
  })

  it('held button: the repeat stops at the limit, and on a release anywhere (the button is disabled by then)', async () => {
    vi.useFakeTimers()
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: 7, max: 9, 'onUpdate:modelValue': (v: number | null) => w.setProps({ modelValue: v }) } })
    const plus = w.findAll('button').at(-1)!
    plus.element.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, cancelable: true }))
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.props('modelValue')).toBe(9)
    expect(plus.attributes('disabled')).toBeDefined()
    // typed lower while still "holding": no stray interval pushes it back up
    await w.setProps({ modelValue: 3 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.props('modelValue')).toBe(3)
    window.dispatchEvent(new PointerEvent('pointerup'))
    vi.useRealTimers()
  })

  it('a prefix / suffix is part of the spoken value (aria-valuetext)', () => {
    const w = mount(WNumberInput, { props: { label: 'Weight', modelValue: 72.5, step: 0.5, suffix: 'kg' } })
    expect(w.find('input').attributes('aria-valuetext')).toBe('72.5 kg')
    const p = mount(WNumberInput, { props: { label: 'Price', modelValue: 12, prefix: '€' } })
    expect(p.find('input').attributes('aria-valuetext')).toBe('€12')
    expect(mount(WNumberInput, { props: { label: 'Qty', modelValue: 1 } }).find('input').attributes('aria-valuetext')).toBeUndefined()
  })

  it('a keyboard press on − / + that reaches the limit hands focus to the input (the button turns disabled)', async () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: 1, min: 0, 'onUpdate:modelValue': (v: number | null) => w.setProps({ modelValue: v }) }, attachTo: document.body })
    const minus = w.findAll('button')[0]!
    ;(minus.element as HTMLButtonElement).focus()
    minus.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    expect(w.props('modelValue')).toBe(0)
    expect(minus.attributes('disabled')).toBeDefined()
    expect(document.activeElement).toBe(w.find('input').element)
    w.unmount()
  })

  it('an input method composing (full-width digits) is left alone until compositionend, then read', async () => {
    const w = mount(WNumberInput, { props: { label: 'Qty', modelValue: null } })
    const el = w.find('input').element as HTMLInputElement
    el.value = 'いち' // mid-composition: kana that will become a digit
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    expect(el.value).toBe('いち') // not stripped (that would break the composition)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true })
    el.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(false)
    el.value = '１２３'
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '１２３' }))
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([123])
  })
})
