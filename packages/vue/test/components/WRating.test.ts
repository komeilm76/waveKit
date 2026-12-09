import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { WRating } from '../../src/index.ts'
import { pointer } from '../helpers.ts'

describe('WRating', () => {
  it('a labelled radiogroup of native radios with accessible names; selecting updates v-model', async () => {
    const w = mount(WRating, { props: { modelValue: 2, label: 'Your rating' } })
    expect(w.attributes('role')).toBe('radiogroup')
    expect(w.attributes('aria-label')).toBe('Your rating')
    const radios = w.findAll('input[type="radio"]')
    expect(radios).toHaveLength(5)
    expect(radios.map((r) => r.attributes('aria-label'))).toEqual(['1 star', '2 stars', '3 stars', '4 stars', '5 stars'])
    expect((radios[1]!.element as HTMLInputElement).checked).toBe(true)
    expect(new Set(radios.map((r) => r.attributes('name'))).size).toBe(1)
    await radios[3]!.setValue(true)
    expect(w.emitted('update:modelValue')).toEqual([[4]])
  })

  it('half steps: two radios per star; fill shows the value', () => {
    const w = mount(WRating, { props: { modelValue: 2.5, half: true } })
    expect(w.findAll('input')).toHaveLength(10)
    const fills = w.findAll('.wk-rating__fill').map((f) => (f.element as HTMLElement).style.inlineSize)
    expect(fills).toEqual(['100%', '100%', '50%', '0%', '0%'])
  })

  it('clearable: clicking the current value or Backspace clears to 0', async () => {
    const w = mount(WRating, { props: { modelValue: 3, clearable: true } })
    await w.findAll('input')[2]!.trigger('click')
    expect(w.emitted('update:modelValue')).toEqual([[0]])
    const k = mount(WRating, { props: { modelValue: 3, clearable: true } })
    await k.trigger('keydown', { key: 'Backspace' })
    expect(k.emitted('update:modelValue')).toEqual([[0]])
    const n = mount(WRating, { props: { modelValue: 3 } })
    await n.findAll('input')[2]!.trigger('click')
    expect(n.emitted('update:modelValue')).toBeUndefined()
  })

  it('hover previews with a mouse, never with touch', async () => {
    const w = mount(WRating, { props: { modelValue: 1 } })
    const fill = (i: number) => (w.findAll('.wk-rating__fill')[i]!.element as HTMLElement).style.inlineSize
    w.findAll('.wk-rating__hit')[3]!.element.dispatchEvent(pointer('pointerenter', { pointerType: 'touch' }))
    await w.vm.$nextTick()
    expect(fill(3)).toBe('0%')
    w.findAll('.wk-rating__hit')[3]!.element.dispatchEvent(pointer('pointerenter'))
    await w.vm.$nextTick()
    expect(fill(3)).toBe('100%')
    w.element.dispatchEvent(pointer('pointerleave'))
    await w.vm.$nextTick()
    expect(fill(3)).toBe('0%')
  })

  it('readonly shows any value as an image with a text alternative, and still submits with name', () => {
    const w = mount(WRating, { props: { modelValue: 4.3, readonly: true, name: 'score' } })
    expect(w.attributes('role')).toBe('img')
    expect(w.attributes('aria-label')).toBe('Rating: 4.3 out of 5')
    expect(w.find('input[type="radio"]').exists()).toBe(false)
    expect(w.find('input[type="hidden"]').attributes('value')).toBe('4.3')
    expect((w.findAll('.wk-rating__fill')[4]!.element as HTMLElement).style.inlineSize).toBe('30%')
  })

  it('disabled: radios disabled, no changes', async () => {
    const w = mount(WRating, { props: { modelValue: 1, disabled: true } })
    expect(w.findAll('input').every((i) => (i.element as HTMLInputElement).disabled)).toBe(true)
    expect(w.attributes('aria-disabled')).toBe('true')
  })

  it('color sets the role through the --wk-rating-color hook (none by default)', () => {
    expect((mount(WRating, { props: { color: 'warning' } }).element as HTMLElement).style.getPropertyValue('--wk-rating-color')).toBe('var(--wk-color-warning)')
    expect(mount(WRating).attributes('style')).toBeUndefined()
  })
})
