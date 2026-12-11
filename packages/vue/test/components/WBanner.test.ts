import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createSSRApp } from 'vue'
import { WBanner } from '../../src/index.ts'

const css = readFileSync(join(__dirname, '../../../core/src/styles/components/banner.css'), 'utf8')

describe('WBanner', () => {
  it('renders the text in a polite live region; the actions are outside it', () => {
    const w = mount(WBanner, { props: { text: 'You are offline.' }, slots: { actions: '<button class="act">Dismiss</button>' } })
    const text = w.find('.wk-banner__text')
    expect(text.text()).toBe('You are offline.')
    expect(text.attributes('role')).toBe('status')
    expect(w.find('[role="status"] .act').exists()).toBe(false)
    expect(w.find('.wk-banner__actions .act').exists()).toBe(true)
    expect(w.find('.wk-banner').attributes('role')).toBeUndefined() // never the "banner" landmark
  })

  it('role="alert" for urgent problems; role="none" adds no live region', () => {
    expect(mount(WBanner, { props: { text: 'x', role: 'alert' } }).find('.wk-banner__text').attributes('role')).toBe('alert')
    expect(mount(WBanner, { props: { text: 'x', role: 'none' } }).find('.wk-banner__text').attributes('role')).toBeUndefined()
  })

  it('the default slot replaces the text prop', () => {
    const w = mount(WBanner, { props: { text: 'prop' }, slots: { default: '<b>slot</b>' } })
    expect(w.find('.wk-banner__text').html()).toContain('<b>slot</b>')
    expect(w.find('.wk-banner__text').text()).toBe('slot')
  })

  it('icon slot: a decorative 40 px circle; media slot: content that keeps its own semantics', () => {
    const a = mount(WBanner, { props: { text: 'x' }, slots: { icon: '<svg />' } })
    expect(a.find('.wk-banner__icon').attributes('aria-hidden')).toBe('true')
    const b = mount(WBanner, { props: { text: 'x' }, slots: { media: '<img alt="Ada" class="m" />' } })
    expect(b.find('.wk-banner__media .m').exists()).toBe(true)
    expect(b.find('.wk-banner__media').attributes('aria-hidden')).toBeUndefined()
    const both = mount(WBanner, { props: { text: 'x' }, slots: { icon: '<svg />', media: '<i class="m" />' } })
    expect(both.find('.wk-banner__media').exists()).toBe(false) // the icon wins
  })

  it('the actions slot receives close: it closes, emits and updates v-model', async () => {
    const w = mount(WBanner, {
      props: { text: 'x', 'onUpdate:open': (v: boolean) => w.setProps({ open: v }) },
      slots: { actions: `<template #actions="{ close }"><button class="dismiss" @click="close">Dismiss</button></template>` },
    })
    await w.find('.dismiss').trigger('click')
    expect(w.emitted('update:open')).toEqual([[false]])
    expect(w.emitted('close')).toHaveLength(1)
    await nextTick()
    expect(w.find('.wk-banner').exists()).toBe(false)
  })

  it('close() twice emits once; the exposed close works', async () => {
    const w = mount(WBanner, { props: { text: 'x' } })
    const vm = w.vm as unknown as { close: () => void }
    vm.close()
    vm.close()
    await nextTick()
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('open=false renders nothing; reopening renders it again', async () => {
    const w = mount(WBanner, { props: { text: 'x', open: false } })
    expect(w.find('.wk-banner').exists()).toBe(false)
    await w.setProps({ open: true })
    expect(w.find('.wk-banner').exists()).toBe(true)
  })

  it('closing while the focus is inside moves the focus on, not to <body>', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    const w = mount(
      { components: { WBanner }, data: () => ({ open: true }), template: `<div><WBanner v-model:open="open" text="x"><template #actions="{ close }"><button class="dismiss" @click="close">Dismiss</button></template></WBanner><button class="next">Next</button></div>` },
      { attachTo: host },
    )
    const btn = w.find('.dismiss').element as HTMLButtonElement
    btn.focus()
    await w.find('.dismiss').trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(w.find('.next').element)
    w.unmount()
    host.remove()
  })

  it('focus is rescued after the update when the next control only appears once the banner closes', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    // No other tabbable at close time: the "Show" button renders in the same update.
    // The real <Transition>: the banner is still leaving (connected) when the retry runs.
    const w = mount(
      { components: { WBanner }, data: () => ({ open: true }), template: `<div><WBanner v-model:open="open" text="x"><template #actions="{ close }"><button class="dismiss" @click="close">Dismiss</button></template></WBanner><button v-if="!open" class="show">Show</button></div>` },
      { attachTo: host, global: { stubs: { transition: false } } },
    )
    ;(w.find('.dismiss').element as HTMLButtonElement).focus()
    await w.find('.dismiss').trigger('click')
    await nextTick()
    await nextTick()
    expect(w.find('.wk-banner').exists()).toBe(true) // still leaving
    expect(document.activeElement).toBe(w.find('.show').element)
    w.unmount()
    host.remove()
  })

  it('…also when the banner is removed at once (no leave transition): the first tabbable at its old place', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    const w = mount(
      {
        components: { WBanner },
        data: () => ({ open: true }),
        template: `<div><button class="before">Before</button><section><button class="lead">Lead</button><WBanner v-model:open="open" text="x"><template #actions="{ close }"><button class="dismiss" @click="close">Dismiss</button></template></WBanner><button v-if="!open" class="show">Show</button></section></div>`,
      },
      { attachTo: host }, // test-utils' stubbed <Transition> removes the banner at once
    )
    ;(w.find('.dismiss').element as HTMLButtonElement).focus()
    await w.find('.dismiss').trigger('click')
    await nextTick()
    await nextTick()
    expect(w.find('.wk-banner').exists()).toBe(false)
    // Not "Lead" or "Before" (ahead of it): the control that took its place. (Sibling anchors are
    // covered in test/utils/focus.test.ts; here the stubbed transition is the banner's parent.)
    expect(document.activeElement).toBe(w.find('.show').element)
    w.unmount()
    host.remove()
  })

  describe('announcing: the live region exists before its text arrives', () => {
    afterEach(() => vi.useRealTimers())
    const quiet = (w: ReturnType<typeof mount>) => w.find('.wk-banner__text > [aria-hidden="true"]')

    it('mounted on the client: an aria-hidden copy first, the live copy after the delay', async () => {
      vi.useFakeTimers()
      const w = mount(WBanner, { props: { text: 'Offline' } })
      await nextTick() // swapped in right after mounting, before the first paint
      expect(quiet(w).exists()).toBe(true)
      expect(quiet(w).text()).toBe('Offline') // visible all along: same text, same place
      await vi.advanceTimersByTimeAsync(150)
      expect(quiet(w).exists()).toBe(false)
      expect(w.find('[role="status"]').text()).toBe('Offline')
    })

    it('reopening announces again; closing in between cancels the pending swap', async () => {
      vi.useFakeTimers()
      const w = mount(WBanner, { props: { text: 'x' } })
      await vi.advanceTimersByTimeAsync(150)
      await w.setProps({ open: false })
      await w.setProps({ open: true })
      expect(quiet(w).exists()).toBe(true)
      await vi.advanceTimersByTimeAsync(149)
      expect(quiet(w).exists()).toBe(true)
      await vi.advanceTimersByTimeAsync(1)
      expect(quiet(w).exists()).toBe(false)
    })

    it('role="none": no live region, nothing to swap', async () => {
      const w = mount(WBanner, { props: { text: 'x', role: 'none' } })
      expect(quiet(w).exists()).toBe(false)
      await w.setProps({ open: false })
      await w.setProps({ open: true })
      expect(quiet(w).exists()).toBe(false)
    })

    it('server HTML and hydration keep the text live as rendered (present at page load)', async () => {
      const App = { render: () => h(WBanner, { text: 'Offline' }) }
      const html = await renderToString(createSSRApp(App))
      expect(html).not.toContain('aria-hidden')
      const el = document.body.appendChild(document.createElement('div'))
      el.innerHTML = html
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      createSSRApp(App).mount(el)
      await nextTick()
      expect(warn.mock.calls.flat().join(' ')).not.toMatch(/mismatch/i)
      warn.mockRestore()
      expect(el.querySelector('.wk-banner__text [aria-hidden]')).toBeNull()
      expect(el.querySelector('[role="status"]')!.textContent).toBe('Offline')
      el.remove()
    })
  })

  it('modifier classes: color, stacked, sticky', () => {
    const w = mount(WBanner, { props: { text: 'x', color: 'error', stacked: true, sticky: true } })
    expect(w.find('.wk-banner').classes()).toEqual(expect.arrayContaining(['wk-banner--error', 'wk-banner--stacked', 'wk-banner--sticky']))
    expect(mount(WBanner, { props: { text: 'x' } }).find('.wk-banner').classes()).toContain('wk-banner--surface')
  })

  it('server-renders without the transition wrapper getting in the way', async () => {
    const html = await renderToString(createSSRApp({ render: () => h(WBanner, { text: 'Offline' }) }))
    expect(html).toContain('wk-banner__text')
    expect(html).toContain('role="status"')
  })

  describe('CSS layout contract', () => {
    const rule = (sel: string) => {
      const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const m = new RegExp(`^\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(css)
      if (!m) throw new Error(`no rule ${sel}`)
      return m[1]!
    }
    it('one wrapping row: the body grows from its single-line width, the actions sit at the end', () => {
      expect(rule('.wk-banner__inner')).toMatch(/flex-wrap:\s*wrap/)
      expect(rule('.wk-banner__body')).toMatch(/flex:\s*1 1 auto/)
      expect(rule('.wk-banner__actions')).toMatch(/margin-inline-start:\s*auto/)
      expect(rule('.wk-banner__actions')).toMatch(/flex:\s*none/)
      expect(rule('.wk-banner--stacked .wk-banner__body')).toMatch(/flex-basis:\s*100%/)
    })
    it('height reveal by 0fr → 1fr rows, which reduced motion turns into a fade only', () => {
      expect(rule('.wk-banner')).toMatch(/grid-template-rows:\s*1fr/)
      expect(css).toMatch(/\.wk-banner-enter-from,\s*\.wk-banner-leave-to\s*\{\s*grid-template-rows:\s*0fr;\s*opacity:\s*0;/)
      expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.wk-banner-enter-from, \.wk-banner-leave-to \{ grid-template-rows: 1fr; \}/)
      expect(css).toMatch(/\[data-wk-reduced-motion='true'\] :is\(\.wk-banner-enter-from, \.wk-banner-leave-to\) \{ grid-template-rows: 1fr; \}/)
    })
  })
})
