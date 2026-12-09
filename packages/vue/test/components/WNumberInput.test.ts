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
})
