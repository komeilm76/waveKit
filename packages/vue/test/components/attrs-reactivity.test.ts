/**
 * `useAttrs()` is not reactive outside render: a computed over it can go stale. Every component that
 * routes attributes must reflect attribute *changes*, not just the initial values.
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { WButton, WChip, WDatePicker, WFab, WGlassSwitch, WSelect, WSlider, WSwitch, WTextField, WTimePicker } from '../../src/index.ts'

const cases = [
  ['WTextField', WTextField, { label: 'Name' }, 'input'],
  ['WButton', WButton, {}, 'button'],
  ['WFab', WFab, { label: 'Add' }, 'button'],
  ['WSwitch', WSwitch, { label: 'Wi-Fi' }, '[role="switch"]'],
  ['WSlider', WSlider, {}, '[role="slider"]'],
  ['WChip', WChip, { label: 'Tag' }, '.wk-chip__action'],
  ['WGlassSwitch', WGlassSwitch, {}, '[role="switch"]'],
  ['WSelect', WSelect, { label: 'Fruit', options: [{ value: 'a', label: 'A' }] }, '[role="combobox"]'],
  ['WDatePicker', WDatePicker, { label: 'Date' }, 'input'],
  ['WTimePicker', WTimePicker, { label: 'Time' }, 'input'],
] as const

describe.each(cases)('%s attribute routing', (_n, Comp, props, controlSel) => {
  it('updates class, style and control attributes when they change', async () => {
    const cls = ref('a')
    const label = ref('First')
    const w = mount(defineComponent({ render: () => h(Comp as never, { ...props, class: cls.value, style: { marginTop: cls.value === 'a' ? '1px' : '2px' }, 'aria-label': label.value, 'data-x': cls.value }) }), { global: { stubs: { transition: false } } })
    const root = w.element as HTMLElement
    const control = () => w.get(controlSel).element as HTMLElement
    expect(root.classList.contains('a')).toBe(true)
    expect(control().getAttribute('aria-label')).toBe('First')
    cls.value = 'b'
    label.value = 'Second'
    await nextTick()
    expect(root.classList.contains('b')).toBe(true)
    expect(root.classList.contains('a')).toBe(false)
    expect(root.style.marginTop).toBe('2px')
    expect(control().getAttribute('aria-label')).toBe('Second')
    expect(control().getAttribute('data-x')).toBe('b')
    w.unmount()
  })
})

it('WSelect merges a user aria-describedby with its own support text', () => {
  const w = mount(WSelect, { props: { label: 'Fruit', helper: 'Pick one', options: [], 'aria-describedby': 'extra' } as never })
  const ids = w.get('[role="combobox"]').attributes('aria-describedby')!.split(' ')
  expect(ids).toContain('extra')
  expect(ids).toHaveLength(2)
  w.unmount()
})
