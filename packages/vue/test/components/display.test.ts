import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WAvatar from '../../src/components/WAvatar/WAvatar.vue'
import WBadge from '../../src/components/WBadge/WBadge.vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WProgress from '../../src/components/WProgress/WProgress.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'

describe('WBadge', () => {
  it('caps counts, hides zero, and exposes a label', () => {
    const w = mount(WBadge, { props: { content: 120, label: '120 unread' }, slots: { default: () => 'Inbox' } })
    expect(w.get('.wk-badge__text').text()).toBe('99+')
    expect(w.get('.wk-badge__badge').attributes('aria-hidden')).toBe('true')
    expect(w.get('.wk-visually-hidden').text()).toBe('120 unread')
    expect(mount(WBadge, { props: { content: 0 } }).find('.wk-badge__badge').exists()).toBe(false)
    expect(mount(WBadge, { props: { content: 0, showZero: true } }).find('.wk-badge__badge').exists()).toBe(true)
  })
  it('dot and hidden', () => {
    expect(mount(WBadge, { props: { dot: true } }).find('.wk-badge__badge--dot').exists()).toBe(true)
    expect(mount(WBadge, { props: { content: 3, hidden: true } }).find('.wk-badge__badge').exists()).toBe(false)
    // no label → the number itself stays readable
    expect(mount(WBadge, { props: { content: 3 } }).get('.wk-badge__badge').attributes('aria-hidden')).toBeUndefined()
  })
})

describe('WAvatar', () => {
  it('falls back to initials with a stable hue, then to an icon', () => {
    const w = mount(WAvatar, { props: { name: 'Ada Lovelace', size: 'lg' } })
    expect(w.text()).toBe('AL')
    expect(w.attributes('role')).toBe('img')
    expect(w.attributes('aria-label')).toBe('Ada Lovelace')
    expect(w.attributes('style')).toContain('--_size: 56px')
    const hue = w.attributes('style')!.match(/--_hue: (\d+)/)![1]
    expect(mount(WAvatar, { props: { name: 'Ada Lovelace' } }).attributes('style')).toContain(`--_hue: ${hue}`)
    const anon = mount(WAvatar)
    expect(anon.find('svg').exists()).toBe(true)
    expect(anon.attributes('aria-hidden')).toBe('true')
  })
  it('shows the image only after load and falls back on error', async () => {
    const w = mount(WAvatar, { props: { name: 'Grace Hopper', src: '/g.jpg', status: 'online' } })
    expect(w.find('.wk-avatar__fallback').exists()).toBe(true)
    await w.get('img').trigger('load')
    expect(w.classes()).toContain('wk-avatar--loaded')
    expect(w.find('.wk-avatar__fallback').exists()).toBe(false)
    expect(w.attributes('aria-label')).toBe('Grace Hopper, online')
    await w.setProps({ src: '/broken.jpg' })
    await w.get('img').trigger('error')
    expect(w.find('img').exists()).toBe(false)
    expect(w.text()).toContain('GH')
  })
})

describe('WProgress', () => {
  it('determinate linear exposes value and draws track + stop', () => {
    const w = mount(WProgress, { props: { value: 30, label: 'Uploading' } })
    expect(w.attributes()).toMatchObject({ role: 'progressbar', 'aria-valuenow': '30', 'aria-valuemax': '100', 'aria-label': 'Uploading' })
    expect(w.attributes('style')).toContain('--_v: 0.3')
    expect(w.find('.wk-progress__stop').exists()).toBe(true)
  })
  it('indeterminate omits aria-valuenow', () => {
    const w = mount(WProgress, { props: { label: 'Loading' } })
    expect(w.attributes('aria-valuenow')).toBeUndefined()
    expect(w.attributes('aria-busy')).toBe('true')
    expect(w.findAll('.wk-progress__bar')).toHaveLength(2)
  })
  it('wavy linear uses a mask tile; values clamp', () => {
    const w = mount(WProgress, { props: { value: 150, wavy: true, thickness: 4 } })
    expect(w.attributes('style')).toContain('--_v: 1')
    expect(w.attributes('style')).toContain('data:image/svg+xml')
  })
  it('circular wavy draws a wavy ring and a track', () => {
    const w = mount(WProgress, { props: { type: 'circular', value: 50, wavy: true, size: 48 } })
    const paths = w.findAll('path')
    expect(paths).toHaveLength(2)
    expect(paths[1]!.attributes('d')!.split('L').length).toBeGreaterThan(40)
    expect(w.attributes('style')).toContain('--_v: 0.5')
  })
})

describe('theme scope on teleported surfaces', () => {
  it('a dialog opened inside a dark, branded provider keeps that theme', async () => {
    const open = ref(true)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WThemeProvider, { theme: 'dark', seeds: { primary: '#e11d48' } }, () =>
            h(WDialog, { open: open.value, title: 'Hi', teleport: 'body' }),
          ),
      }),
      { attachTo: document.body },
    )
    await nextTick()
    const panel = document.querySelector<HTMLElement>('[data-wk-theme="dark"].wk-dialog')!
    expect(panel).not.toBeNull()
    expect(panel.style.getPropertyValue('--wk-color-primary')).not.toBe('')
    w.unmount()
  })
})
