import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import WCheckbox from '../../src/components/WCheckbox/WCheckbox.vue'

describe('WCheckbox', () => {
  it('uses a real native checkbox (forms, a11y and autofill work)', () => {
    const w = mount(WCheckbox, { props: { label: 'Accept' } })
    const input = w.get('input[type="checkbox"]')
    expect(w.text()).toContain('Accept')
    expect(input.element.closest('label') ?? w.find(`label[for="${input.attributes('id')}"]`).element).toBeTruthy()
  })

  it('boolean v-model', async () => {
    const w = mount(WCheckbox, { props: { modelValue: false } })
    await w.get('input').setValue(true)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([true])
  })

  it('array v-model adds and removes its value', async () => {
    const w = mount(WCheckbox, { props: { modelValue: ['a'], value: 'b' } })
    await w.get('input').setValue(true)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([['a', 'b']])
    const w2 = mount(WCheckbox, { props: { modelValue: ['a', 'b'], value: 'b' } })
    expect((w2.get('input').element as HTMLInputElement).checked).toBe(true)
    await w2.get('input').setValue(false)
    expect(w2.emitted('update:modelValue')?.[0]).toEqual([['a']])
  })

  it('sets the indeterminate DOM property', () => {
    const w = mount(WCheckbox, { props: { indeterminate: true } })
    expect((w.get('input').element as HTMLInputElement).indeterminate).toBe(true)
  })

  it('marks error state as aria-invalid', () => {
    const w = mount(WCheckbox, { props: { error: true } })
    expect(w.get('input').attributes('aria-invalid')).toBe('true')
  })
})
