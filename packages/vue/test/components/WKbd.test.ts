import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import { createSSRApp, h } from 'vue'
import { WKbd } from '../../src/index.ts'

describe('WKbd', () => {
  it('nested kbd per key; symbols are hidden and named for screen readers (Apple)', () => {
    const w = mount(WKbd, { props: { keys: 'mod+shift+k', platform: 'apple' } })
    expect(w.element.tagName).toBe('KBD')
    const keys = w.findAll('.wk-kbd__key')
    expect(keys).toHaveLength(3)
    expect(keys[0]!.find('[aria-hidden="true"]').text()).toBe('⌘')
    expect(keys[0]!.find('.wk-visually-hidden').text()).toBe('Command')
    expect(keys[2]!.text()).toBe('K')
    expect(w.findAll('.wk-kbd__plus')).toHaveLength(2)
  })

  it('other platforms: Ctrl; sequences read "then"', () => {
    const w = mount(WKbd, { props: { keys: 'mod+k g i', platform: 'other' } })
    expect(w.findAll('.wk-kbd__key')[0]!.find('.wk-visually-hidden').text()).toBe('Control')
    expect(w.findAll('.wk-kbd__key')[0]!.find('[aria-hidden]').text()).toBe('Ctrl')
    expect(w.findAll('.wk-kbd__then')).toHaveLength(2)
  })

  it('thenLabel localises the sequence word', () => {
    const w = mount(WKbd, { props: { keys: 'g i', platform: 'other', thenLabel: 'dann' } })
    expect(w.findAll('.wk-kbd__then').map((t) => t.text())).toEqual(['dann'])
  })

  it('auto platform: server HTML uses the non-Apple names (hydration-safe); slot form', async () => {
    const html = await renderToString(createSSRApp({ render: () => h(WKbd, { keys: 'mod+k' }) }))
    expect(html).toContain('Ctrl')
    expect(mount(WKbd, { slots: { default: 'Esc' } }).html()).toBe('<kbd class="wk-kbd wk-kbd--key">Esc</kbd>')
  })
})
