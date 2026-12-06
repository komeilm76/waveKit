import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import WSwitch from '../../src/components/WSwitch/WSwitch.vue'

describe('WSwitch', () => {
  it('has role=switch and reflects state in aria-checked', async () => {
    const w = mount(WSwitch, { props: { modelValue: false, label: 'Wi-Fi' } })
    const sw = w.get('[role="switch"]')
    expect(sw.attributes('aria-checked')).toBe('false')
    await w.setProps({ modelValue: true })
    expect(sw.attributes('aria-checked')).toBe('true')
  })

  it('toggles on click and emits update:modelValue + change', async () => {
    const w = mount(WSwitch, { props: { modelValue: false, 'onUpdate:modelValue': (v: boolean) => w.setProps({ modelValue: v }) } })
    await w.get('[role="switch"]').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual([true])
    expect(w.emitted('change')?.[0]).toEqual([true])
  })

  it('is labelled natively by its visible label (label[for]), so tapping the text toggles too', async () => {
    const w = mount(WSwitch, { props: { label: 'Dark mode' } })
    const sw = w.get('[role="switch"]')
    const label = w.get('label')
    expect(label.attributes('for')).toBe(sw.attributes('id'))
    expect(label.text()).toContain('Dark mode')
  })

  it('does not toggle when disabled', async () => {
    const w = mount(WSwitch, { props: { disabled: true } })
    await w.get('[role="switch"]').trigger('click')
    expect(w.emitted('update:modelValue')).toBeUndefined()
  })

  it('renders a hidden input for native forms when name is set', () => {
    const w = mount(WSwitch, { props: { name: 'notify', modelValue: true } })
    const input = w.find('input[type="hidden"], input[name="notify"]')
    expect(input.exists()).toBe(true)
  })
})
