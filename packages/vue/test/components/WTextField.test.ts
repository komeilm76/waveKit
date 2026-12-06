import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import WTextField from '../../src/components/WTextField/WTextField.vue'

describe('WTextField', () => {
  it('associates label with input', () => {
    const w = mount(WTextField, { props: { label: 'Email' } })
    const input = w.get('input')
    expect(w.get(`label[for="${input.attributes('id')}"]`).text()).toContain('Email')
  })

  it('v-model', async () => {
    const w = mount(WTextField, { props: { modelValue: '' } })
    await w.get('input').setValue('hello')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['hello'])
  })

  it('error message: aria-invalid, described-by and live region', () => {
    const w = mount(WTextField, { props: { label: 'Email', error: 'Invalid email', helper: 'We never share it' } })
    const input = w.get('input')
    expect(input.attributes('aria-invalid')).toBe('true')
    const ids = input.attributes('aria-describedby')!.split(' ')
    const described = ids.map((id) => w.find(`#${CSS.escape(id)}`)).filter((n) => n.exists())
    expect(described.map((n) => n.text()).join(' ')).toContain('Invalid email')
    expect(w.find('[aria-live]').exists()).toBe(true)
  })

  it('clearable button clears and emits clear', async () => {
    const w = mount(WTextField, { props: { modelValue: 'abc', clearable: true, label: 'Search' } })
    const btn = w.find('button[aria-label]')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([''])
    expect(w.emitted('clear')).toHaveLength(1)
  })

  it('password reveal toggles the input type', async () => {
    const w = mount(WTextField, { props: { type: 'password', label: 'Password' } })
    expect(w.get('input').attributes('type')).toBe('password')
    const toggle = w.findAll('button').find((b) => b.attributes('aria-pressed') !== undefined)!
    await toggle.trigger('click')
    expect(w.get('input').attributes('type')).toBe('text')
  })

  it('counter shows length / maxlength', () => {
    const w = mount(WTextField, { props: { modelValue: 'abcd', counter: true, maxlength: 10 } })
    expect(w.text()).toContain('4 / 10')
  })

  it('multiline renders a textarea', () => {
    const w = mount(WTextField, { props: { multiline: true, label: 'Bio' } })
    expect(w.find('textarea').exists()).toBe(true)
  })

  it('forwards attributes to the input, not the wrapper', () => {
    const w = mount(WTextField, { attrs: { inputmode: 'numeric', 'data-test': 'x' } })
    expect(w.get('input').attributes('inputmode')).toBe('numeric')
  })
})
