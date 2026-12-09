import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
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
    const w: ReturnType<typeof mount> = mount(WSwitch, { props: { modelValue: false, 'onUpdate:modelValue': (v: unknown) => w.setProps({ modelValue: v }) } })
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

  it('native forms: submits `value` only while on and enabled — like a checkbox', async () => {
    const on = ref(false)
    const disabled = ref(false)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h('form', [h(WSwitch, { name: 'notify', value: 'yes', modelValue: on.value, disabled: disabled.value, 'onUpdate:modelValue': (v: unknown) => (on.value = v as boolean) })]),
      }),
      { attachTo: document.body },
    )
    const data = () => [...new FormData(w.element as HTMLFormElement).entries()]
    expect(data()).toEqual([]) // off: nothing (was `notify=`)
    await w.get('[role="switch"]').trigger('click')
    expect(data()).toEqual([['notify', 'yes']])
    disabled.value = true
    await nextTick()
    expect(data()).toEqual([]) // disabled controls are not submitted
    w.unmount()
  })

  it('form reset returns to the initial value', async () => {
    const on = ref(true)
    const changes: unknown[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h('form', [h(WSwitch, { name: 'n', modelValue: on.value, 'onUpdate:modelValue': (v: unknown) => (on.value = v as boolean), onChange: (v: unknown) => changes.push(v) })]),
      }),
      { attachTo: document.body },
    )
    await w.get('[role="switch"]').trigger('click')
    expect(on.value).toBe(false)
    ;(w.element as HTMLFormElement).reset()
    await nextTick()
    expect(on.value).toBe(true)
    expect(changes).toEqual([false, true])
    expect(w.get('[role="switch"]').attributes('aria-checked')).toBe('true')
    w.unmount()
  })

  it('trueValue / falseValue model other values', async () => {
    const v = ref<string>('no')
    const w = mount(
      defineComponent({
        setup: () => () => h(WSwitch, { trueValue: 'yes', falseValue: 'no', modelValue: v.value, 'onUpdate:modelValue': (x: unknown) => (v.value = x as string) }),
      }),
    )
    const sw = w.get('[role="switch"]')
    expect(sw.attributes('aria-checked')).toBe('false')
    await sw.trigger('click')
    expect(v.value).toBe('yes')
    expect(sw.attributes('aria-checked')).toBe('true')
    await sw.trigger('click')
    expect(v.value).toBe('no')
    v.value = 'maybe' // neither: off
    await nextTick()
    expect(sw.attributes('aria-checked')).toBe('false')
  })

  it('readonly and loading: focusable, announced, but cannot be changed (click, drag)', async () => {
    for (const p of [{ readonly: true }, { loading: true }]) {
      const w = mount(WSwitch, { props: { modelValue: false, ...p } })
      const sw = w.get('[role="switch"]')
      expect(sw.attributes('disabled')).toBeUndefined() // stays in the tab order
      if ('readonly' in p) expect(sw.attributes('aria-readonly')).toBe('true')
      else {
        expect(sw.attributes('aria-busy')).toBe('true')
        expect(w.find('.wk-switch__spinner').exists()).toBe(true)
      }
      await sw.trigger('click')
      await sw.trigger('pointerdown', { clientX: 0, pointerId: 1, pointerType: 'mouse' })
      await sw.trigger('pointermove', { clientX: 40, pointerId: 1, pointerType: 'mouse' })
      await sw.trigger('pointerup', { clientX: 40, pointerId: 1, pointerType: 'mouse' })
      expect(w.emitted('update:modelValue')).toBeUndefined()
    }
  })

  it('hint is support text linked by aria-describedby; an error message replaces it', async () => {
    const w = mount(WSwitch, { props: { label: 'Sync', hint: 'Uses mobile data', id: 's' } })
    const sw = w.get('[role="switch"]')
    expect(sw.attributes('aria-describedby')).toBe('s-hint')
    expect(w.get('#s-hint').text()).toBe('Uses mobile data')
    expect(w.get('#s-hint').classes()).not.toContain('wk-support-text--error')
    await w.setProps({ error: 'Required' })
    expect(sw.attributes('aria-describedby')).toBe('s-error')
    expect(w.find('#s-hint').exists()).toBe(false)
    expect(w.get('#s-error').classes()).toContain('wk-support-text--error')
    // support text is not part of the label's accessible name
    expect(w.get('#s-error').attributes('aria-hidden')).toBe('true')
  })

  it('stylesheet: no hover halo while read-only / loading; the spinner keeps turning under reduced motion', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/switch.css'), 'utf8')
    expect(css).toMatch(/:not\(\.wk-switch--disabled, \.wk-switch--readonly, \.wk-switch--loading\):hover/)
    expect(css).not.toMatch(/\.wk-switch__spinner\s*\{\s*animation:\s*none/)
  })
})
