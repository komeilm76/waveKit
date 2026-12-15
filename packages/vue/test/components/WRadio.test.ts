import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WRadio from '../../src/components/WRadio/WRadio.vue'
import WRadioGroup from '../../src/components/WRadioGroup/WRadioGroup.vue'
import type { RadioValue } from '../../src/components/WRadioGroup/context.ts'

function mountGroup(props: Record<string, unknown> = {}) {
  const value = ref<RadioValue | null>('b')
  const w = mount(
    defineComponent({
      setup: () => () =>
        h('form', [
          h(
            WRadioGroup,
            { label: 'Size', modelValue: value.value, 'onUpdate:modelValue': (v: RadioValue | null) => (value.value = v), ...props },
            () => [
              h(WRadio, { value: 'a', label: 'Small' }),
              h(WRadio, { value: 'b', label: 'Medium', description: 'Most popular' }),
              h(WRadio, { value: 'c', label: 'Large', disabled: true }),
            ],
          ),
        ]),
    }),
    { attachTo: document.body },
  )
  return { w, value }
}

describe('WRadioGroup / WRadio', () => {
  it('is a labelled radiogroup of native radios sharing one name', () => {
    const { w } = mountGroup({ helper: 'Choose wisely' })
    const group = w.get('[role="radiogroup"]')
    expect(w.get(`#${group.attributes('aria-labelledby')}`).text()).toBe('Size')
    expect(w.get(`#${group.attributes('aria-describedby')}`).text()).toBe('Choose wisely')
    const inputs = w.findAll<HTMLInputElement>('input[type="radio"]')
    expect(inputs).toHaveLength(3)
    expect(new Set(inputs.map((i) => i.element.name)).size).toBe(1)
    expect(inputs[1]!.element.checked).toBe(true)
    expect(inputs[2]!.element.disabled).toBe(true)
    expect(w.get(`#${inputs[1]!.attributes('aria-describedby')}`).text()).toBe('Most popular')
    w.unmount()
  })

  it('selecting updates the group model and checked state', async () => {
    const { w, value } = mountGroup()
    await w.findAll('input')[0]!.setValue(true)
    expect(value.value).toBe('a')
    await nextTick()
    expect(w.findAll('.wk-radio--checked')).toHaveLength(1)
    expect(w.findAll('.wk-radio')[0]!.classes()).toContain('wk-radio--checked')
    w.unmount()
  })

  it('group disabled / error propagate', () => {
    const { w } = mountGroup({ disabled: true, error: true })
    expect(w.findAll<HTMLInputElement>('input').every((i) => i.element.disabled)).toBe(true)
    expect(w.findAll('.wk-radio--error')).toHaveLength(3)
    expect(w.get('[role="radiogroup"]').attributes('aria-invalid')).toBe('true')
    w.unmount()
  })

  it('works standalone with its own v-model', async () => {
    const v = ref<RadioValue | null>(null)
    const w = mount(() => h(WRadio, { value: 1, label: 'One', modelValue: v.value, 'onUpdate:modelValue': (x: RadioValue | null) => (v.value = x) }))
    await w.get('input').setValue(true)
    expect(v.value).toBe(1)
  })

  it('readonly: focusable and announced, shows its value, but cannot be changed', async () => {
    // Standalone.
    const v = ref<RadioValue | null>(1)
    const w = mount(() => h(WRadio, { value: 1, label: 'One', readonly: true, modelValue: v.value, 'onUpdate:modelValue': (x: RadioValue | null) => (v.value = x) }))
    expect(w.get('input').attributes('aria-readonly')).toBe('true')
    expect(w.get('input').attributes('disabled')).toBeUndefined()
    expect(w.get('label').classes()).toContain('wk-radio--readonly')
    await w.get('input').setValue(true)
    expect(v.value).toBe(1)
    w.unmount()
    // In a group: the change is swallowed, no ripple-light reaction.
    const { w: g } = mountGroup({ readonly: true, modelValue: 'b' })
    const inputs = g.findAll<HTMLInputElement>('input[type="radio"]')
    expect(inputs.every((i) => i.attributes('aria-readonly') === 'true')).toBe(true)
    await inputs[0]!.setValue(true)
    expect(g.emitted('update:modelValue')).toBeUndefined()
    g.unmount()
    // CSS: the dashed-ring idiom, hover gated off for readonly like disabled.
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/radio.css'), 'utf8')
    expect(css).toContain('.wk-radio--readonly { cursor: default; }')
    expect(css).toContain('.wk-radio--readonly .wk-radio__ring { border-style: dashed; }')
    expect(css).toContain('.wk-radio:not(.wk-radio--disabled, .wk-radio--readonly):hover')
  })
})
