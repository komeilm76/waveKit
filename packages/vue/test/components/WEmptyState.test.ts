import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { WEmptyState } from '../../src/index.ts'

describe('WEmptyState', () => {
  it('headline, title as a heading of the chosen level, text and actions', () => {
    const w = mount(WEmptyState, { props: { headline: '404', title: 'Page not found', text: 'Check the address.', titleTag: 'h1' }, slots: { actions: '<button>Home</button>' } })
    expect(w.find('.wk-empty-state__headline').text()).toBe('404')
    expect(w.find('h1.wk-empty-state__title').text()).toBe('Page not found')
    expect(w.find('.wk-empty-state__text').text()).toBe('Check the address.')
    expect(w.find('.wk-empty-state__actions button').exists()).toBe(true)
    expect(mount(WEmptyState, { props: { title: 'x' } }).find('h2').exists()).toBe(true)
  })

  it('media wins over icon; the icon is decorative', () => {
    expect(mount(WEmptyState, { slots: { media: '<img alt="" src="a.svg">', icon: '<svg />' } }).find('.wk-empty-state__icon').exists()).toBe(false)
    expect(mount(WEmptyState, { slots: { icon: '<svg />' } }).find('.wk-empty-state__icon').attributes('aria-hidden')).toBe('true')
  })
})
