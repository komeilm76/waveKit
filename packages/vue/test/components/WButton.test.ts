import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import WButton from '../../src/components/WButton/WButton.vue'

describe('WButton', () => {
  it('renders a native button with type=button by default (no accidental form submits)', () => {
    const w = mount(WButton, { slots: { default: 'Save' } })
    expect(w.element.tagName).toBe('BUTTON')
    expect(w.attributes('type')).toBe('button')
    expect(w.text()).toContain('Save')
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-button', 'wk-button--filled']))
  })

  it('applies variant, colour and size classes', () => {
    const w = mount(WButton, { props: { variant: 'tonal', color: 'error', size: 'lg' } })
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-button--tonal', 'wk-button--error', 'wk-button--lg']))
  })

  it('emits click', async () => {
    const w = mount(WButton)
    await w.trigger('click')
    expect(w.emitted('click')).toHaveLength(1)
  })

  it('stays focusable when disabled (aria-disabled) and swallows clicks', async () => {
    const w = mount(WButton, { props: { disabled: true } })
    expect(w.attributes('aria-disabled')).toBe('true')
    expect(w.attributes('disabled')).toBeUndefined()
    await w.trigger('click')
    expect(w.emitted('click')).toBeUndefined()
  })

  it('loading: busy, blocks clicks and announces the loading label', async () => {
    const w = mount(WButton, { props: { loading: true, loadingLabel: 'Saving' }, slots: { default: 'Save' } })
    expect(w.attributes('aria-busy')).toBe('true')
    expect(w.text()).toContain('Saving')
    await w.trigger('click')
    expect(w.emitted('click')).toBeUndefined()
  })

  it('renders a link with href and removes href when disabled', () => {
    const link = mount(WButton, { props: { href: '/docs' } })
    expect(link.element.tagName).toBe('A')
    expect(link.attributes('href')).toBe('/docs')
    expect(link.attributes('type')).toBeUndefined()
    const disabled = mount(WButton, { props: { href: '/docs', disabled: true } })
    expect(disabled.attributes('href')).toBeUndefined()
    expect(disabled.attributes('role')).toBe('link')
  })

  it('non-button tags get button semantics', () => {
    const w = mount(WButton, { props: { as: 'div' } })
    expect(w.attributes('role')).toBe('button')
    expect(w.attributes('tabindex')).toBe('0')
  })

  it('warns in dev when an icon button has no accessible name', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mount(WButton, { props: { icon: true } })
    expect(warn).toHaveBeenCalled()
    warn.mockClear()
    mount(WButton, { props: { icon: true }, attrs: { 'aria-label': 'Close' } })
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('shows pressed state on pointerdown and clears it on pointerup', async () => {
    const w = mount(WButton)
    await w.trigger('pointerdown', { button: 0 })
    expect(w.attributes('data-pressed')).toBeDefined()
    await w.trigger('pointerup')
    expect(w.attributes('data-pressed')).toBeUndefined()
  })

  it('renders no label element when the default slot is not provided', () => {
    const w = mount(WButton, { props: { icon: true }, attrs: { 'aria-label': 'Like' }, slots: { leading: '<svg viewBox="0 0 24 24"></svg>' } })
    expect(w.find('.wk-button__label').exists()).toBe(false)
    expect(w.find('.wk-button__icon svg').exists()).toBe(true)
  })

  describe('toggle (M3 Expressive)', () => {
    it('is a plain button (no aria-pressed) unless `selected` is bound', () => {
      expect(mount(WButton).attributes('aria-pressed')).toBeUndefined()
      expect(mount(WButton, { attrs: { 'aria-pressed': 'true' } }).attributes('aria-pressed')).toBe('true') // e.g. from WButtonGroup
    })
    it('toggles v-model:selected on click and reflects it in aria-pressed and the classes', async () => {
      const w: VueWrapper<any> = mount(WButton, { props: { selected: false, 'onUpdate:selected': (v?: boolean) => w.setProps({ selected: v }) } })
      expect(w.attributes('aria-pressed')).toBe('false')
      expect(w.classes()).toContain('wk-button--toggle')
      expect(w.classes()).not.toContain('wk-button--selected')
      await w.trigger('click')
      expect(w.attributes('aria-pressed')).toBe('true')
      expect(w.classes()).toContain('wk-button--selected')
      expect(w.emitted('click')).toHaveLength(1)
    })
    it('a disabled or loading toggle does not change', async () => {
      for (const props of [{ disabled: true }, { loading: true }]) {
        const w = mount(WButton, { props: { selected: false, ...props } })
        await w.trigger('click')
        expect(w.emitted('update:selected')).toBeUndefined()
      }
    })
  })

  it('icon widths: narrow / wide modifiers only on icon buttons', () => {
    const a = { 'aria-label': 'Edit' }
    expect(mount(WButton, { props: { icon: true, width: 'wide' }, attrs: a }).classes()).toContain('wk-button--wide')
    expect(mount(WButton, { props: { icon: true, width: 'narrow' }, attrs: a }).classes()).toContain('wk-button--narrow')
    expect(mount(WButton, { props: { icon: true }, attrs: a }).classes().some((c) => /--(narrow|wide|default)$/.test(c))).toBe(false)
    expect(mount(WButton, { props: { width: 'wide' } }).classes()).not.toContain('wk-button--wide')
  })
})
