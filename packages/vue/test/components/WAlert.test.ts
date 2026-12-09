import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { WAlert } from '../../src/index.ts'

describe('WAlert', () => {
  it('renders type, variant, title and text; live-region role by type', () => {
    const w = mount(WAlert, { props: { type: 'error', variant: 'filled', title: 'Payment failed', text: 'Try another card.' } })
    const root = w.find('.wk-alert')
    expect(root.classes()).toEqual(expect.arrayContaining(['wk-alert', 'wk-alert--error', 'wk-alert--filled']))
    expect(root.attributes('role')).toBe('alert')
    expect(w.find('.wk-alert__title').text()).toBe('Payment failed')
    expect(w.find('.wk-alert__text').text()).toBe('Try another card.')
    expect(w.find('.wk-alert__icon').attributes('aria-hidden')).toBe('true')
    expect(mount(WAlert, { props: { type: 'success', text: 'Saved' } }).find('.wk-alert').attributes('role')).toBe('status')
    expect(mount(WAlert, { props: { type: 'error', text: 'x', role: 'none' } }).find('.wk-alert').attributes('role')).toBeUndefined()
  })

  it('closable: a labelled close button closes it (v-model:open) and emits close', async () => {
    const w = mount(WAlert, { props: { text: 'Hi', closable: true, closeLabel: 'Dismiss' } })
    const btn = w.find('.wk-alert__close')
    expect(btn.attributes('aria-label')).toBe('Dismiss')
    await btn.trigger('click')
    expect(w.emitted('update:open')).toEqual([[false]])
    expect(w.emitted('close')).toHaveLength(1)
    await w.setProps({ open: false })
    await nextTick()
    expect(w.find('.wk-alert').exists()).toBe(false)
  })

  it('slots: icon, title, default and actions; `icon=false` hides the icon', () => {
    const w = mount(WAlert, { slots: { title: 'T', default: 'Body', actions: '<button>Undo</button>', icon: '<i class="custom" />' } })
    expect(w.find('.custom').exists()).toBe(true)
    expect(w.find('.wk-alert__actions button').text()).toBe('Undo')
    expect(mount(WAlert, { props: { text: 'x', icon: false } }).find('.wk-alert__icon').exists()).toBe(false)
  })
})
