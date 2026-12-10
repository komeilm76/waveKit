import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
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

  it('v-model:indeterminate: using the checkbox ends the mixed state', async () => {
    const w: ReturnType<typeof mount> = mount(WCheckbox, {
      props: { modelValue: false, indeterminate: true, 'onUpdate:indeterminate': (v: unknown) => w.setProps({ indeterminate: v }) },
      attachTo: document.body,
    })
    const input = w.get('input').element as HTMLInputElement
    input.click()
    await nextTick()
    expect(w.emitted('update:indeterminate')![0]).toEqual([false])
    expect(w.emitted('update:modelValue')![0]).toEqual([true])
    expect(input.indeterminate).toBe(false)
    expect(w.find('.wk-checkbox__mark[d="M6 12h12"]').exists()).toBe(false)
    w.unmount()
  })

  it('a parent that listens but keeps it mixed: the native flag and the dash stay in step', async () => {
    const w = mount(WCheckbox, { props: { modelValue: false, indeterminate: true, 'onUpdate:indeterminate': () => {} }, attachTo: document.body })
    const input = w.get('input').element as HTMLInputElement
    input.click() // the browser clears input.indeterminate on click
    await nextTick()
    await nextTick()
    expect(input.indeterminate).toBe(true) // put back: the dash is still drawn
    expect(w.find('.wk-checkbox__mark[d="M6 12h12"]').exists()).toBe(true)
    w.unmount()
  })

  it('stylesheet: the mark covers the whole 18 px box (border included), so it is centred', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/checkbox.css'), 'utf8')
    expect(css).toMatch(/\.wk-checkbox__box svg \{ position: absolute; inset: -2px; inline-size: 18px; block-size: 18px;/)
    expect(css).toMatch(/\.wk-checkbox__box \{[^}]*inline-size: 18px;[^}]*border: 2px solid/)
  })
})

