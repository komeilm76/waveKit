/**
 * Regression tests for the v1.0 stability audit (see docs/Knowledge/stability-audit.md).
 * Each block pins down one bug found by `test/audit/stories.audit.test.ts` or by review.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { renderToString } from '@vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, createSSRApp, defineComponent, effectScope, h, nextTick, ref, type Component, type Ref } from 'vue'
import { usePointerModality } from '../../src/composables/usePointerModality.ts'
import { useScrollProgress } from '../../src/composables/useScrollProgress.ts'
import WList from '../../src/components/WList/WList.vue'
import WSwitch from '../../src/components/WSwitch/WSwitch.vue'
import WTransition from '../../src/components/WTransition/WTransition.vue'
import { pointer } from '../helpers.ts'
import WCard from '../../src/components/WCard/WCard.vue'
import WCombobox from '../../src/components/WCombobox/WCombobox.vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WFabMenu from '../../src/components/WFabMenu/WFabMenu.vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import WPopover from '../../src/components/WPopover/WPopover.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WSelect from '../../src/components/WSelect/WSelect.vue'
import WSnackbarHost from '../../src/components/WSnackbar/WSnackbarHost.vue'
import WThemeEditor from '../../src/components/WThemeEditor/WThemeEditor.vue'
import WTooltip from '../../src/components/WTooltip/WTooltip.vue'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}

describe('usePointerModality — reference-counted window listeners', () => {
  const spy = () => ({ add: vi.spyOn(window, 'addEventListener'), remove: vi.spyOn(window, 'removeEventListener') })
  const types = (s: { mock: { calls: unknown[][] } }) => s.mock.calls.map((c) => c[0]).filter((t) => t === 'pointerdown' || t === 'keydown')

  it('installs one listener pair for many consumers and removes it after the last one', () => {
    const { add, remove } = spy()
    const a = effectScope()
    const b = effectScope()
    a.run(() => usePointerModality())
    b.run(() => usePointerModality())
    expect(types(add)).toEqual(['pointerdown', 'keydown'])

    a.stop()
    expect(types(remove)).toEqual([]) // one consumer left → still listening
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    const m = b.run(() => usePointerModality())!
    expect(m.value).toBe('keyboard')

    b.stop()
    expect(types(remove)).toEqual(['pointerdown', 'keydown'])
  })

  it('re-installs after a full release', () => {
    const s = effectScope()
    s.run(() => usePointerModality())
    s.stop()
    const { add } = spy()
    const again = effectScope()
    again.run(() => usePointerModality())
    expect(types(add)).toEqual(['pointerdown', 'keydown'])
    again.stop()
  })
})

describe('aria-controls only references a rendered popup', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ]

  it('WSelect: absent while closed, points at the listbox while open', async () => {
    const w = mount(WSelect, { attachTo: document.body, props: { options, label: 'Pick', modelValue: null } })
    mounted.push(w)
    const combo = document.querySelector<HTMLElement>('[role="combobox"]')!
    expect(combo.hasAttribute('aria-controls')).toBe(false)
    key(combo, 'ArrowDown')
    await flush()
    const id = combo.getAttribute('aria-controls')
    expect(id && document.getElementById(id)?.getAttribute('role')).toBe('listbox')
  })

  it('WCombobox: absent while closed, points at the listbox while open', async () => {
    const w = mount(WCombobox, { attachTo: document.body, props: { options, label: 'Pick', modelValue: null } })
    mounted.push(w)
    const input = document.querySelector<HTMLElement>('[role="combobox"]')!
    expect(input.hasAttribute('aria-controls')).toBe(false)
    key(input, 'ArrowDown')
    await flush()
    const id = input.getAttribute('aria-controls')
    expect(id && document.getElementById(id)?.getAttribute('role')).toBe('listbox')
  })
})

describe('WCard — clickable card with nested actions uses a stretched overlay', () => {
  const mountCard = (props: Record<string, unknown> = {}) => {
    const onClick = vi.fn()
    const onShare = vi.fn()
    const w = mount(WCard, {
      attachTo: document.body,
      props: { interactive: true, onClick, ...props },
      slots: { header: () => h('h3', 'Lisbon'), default: () => 'Body', actions: () => h('button', { class: 'share', onClick: onShare }, 'Share') },
      global: { stubs: { transition: false } },
    })
    mounted.push(w)
    return { w, onClick, onShare, root: w.element as HTMLElement }
  }

  it('keeps the root non-interactive and names the overlay button by the header', () => {
    const { root } = mountCard()
    expect(root.tagName).toBe('DIV')
    expect(root.hasAttribute('role')).toBe(false)
    expect(root.hasAttribute('tabindex')).toBe(false)
    const overlay = root.querySelector<HTMLElement>('.wk-card__overlay')!
    expect(overlay.tagName).toBe('BUTTON')
    expect(overlay.getAttribute('type')).toBe('button')
    const header = document.getElementById(overlay.getAttribute('aria-labelledby')!)
    expect(header?.textContent).toBe('Lisbon')
    // No interactive element nested inside another interactive element.
    expect(root.querySelector('button button, a button, button a, [role="button"] button')).toBeNull()
  })

  it('activating the overlay clicks the card; nested actions do not', async () => {
    const { root, onClick, onShare } = mountCard()
    root.querySelector<HTMLElement>('.wk-card__overlay')!.click()
    expect(onClick).toHaveBeenCalledTimes(1)
    root.querySelector<HTMLElement>('.share')!.click()
    expect(onShare).toHaveBeenCalledTimes(1)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('with href, the overlay is the link and the root is not', () => {
    const { root } = mountCard({ href: '/lisbon', interactive: false })
    expect(root.tagName).toBe('DIV')
    expect(root.hasAttribute('href')).toBe(false)
    const overlay = root.querySelector<HTMLElement>('.wk-card__overlay')!
    expect(overlay.tagName).toBe('A')
    expect(overlay.getAttribute('href')).toBe('/lisbon')
  })

  it('without actions, the whole card stays a single button-like target', () => {
    const w = mount(WCard, { attachTo: document.body, props: { interactive: true }, slots: { default: () => 'Body' }, global: { stubs: { transition: false } } })
    mounted.push(w)
    expect(w.element.getAttribute('role')).toBe('button')
    expect(w.element.querySelector('.wk-card__overlay')).toBeNull()
  })
})

/** Server-render, inject teleports like Nuxt does, hydrate; returns the collected hydration warnings. */
async function ssrHydrate(component: Component, props: Record<string, unknown> = {}, slots: Record<string, () => unknown> = {}) {
  const make = () => createSSRApp(defineComponent({ render: () => h(component, props, slots) }))
  const ctx: { teleports?: Record<string, string> } = {}
  const html = await renderToString(make(), ctx)
  const container = document.body.appendChild(document.createElement('div'))
  container.innerHTML = html
  for (const content of Object.values(ctx.teleports ?? {})) document.body.insertAdjacentHTML('beforeend', content)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = make()
  app.mount(container)
  const messages = () => [...warn.mock.calls, ...error.mock.calls].map((c) => String(c[0])).filter((m) => /hydrat|mismatch/i.test(m))
  return { html, app, messages }
}

describe('SSR + hydration of teleported overlays', () => {
  it('WTooltip hydrates cleanly and renders its teleported tip right after mount', async () => {
    const { html, app, messages } = await ssrHydrate(WTooltip, { text: 'Copy link' }, { default: () => h('button', 'Copy') })
    expect(html).not.toContain('role="tooltip"')
    await nextTick()
    expect(messages()).toEqual([])
    const trigger = document.querySelector('button')!
    const tip = document.getElementById(trigger.getAttribute('aria-describedby')!)
    expect(tip?.getAttribute('role')).toBe('tooltip')
    app.unmount()
  })

  it('WDialog (initially open) hydrates cleanly, then shows the dialog and traps focus', async () => {
    const { app, messages } = await ssrHydrate(WDialog, { open: true, title: 'Hello' }, { default: () => 'Body' })
    await flush()
    expect(messages()).toEqual([])
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.contains(document.activeElement)).toBe(true)
    app.unmount()
  })

  it('WNavigationDrawer (modal, initially open) hydrates cleanly and focuses inside the drawer', async () => {
    const { app, messages } = await ssrHydrate(WNavigationDrawer, { open: true, modal: true, label: 'Main', items: [{ value: 'a', label: 'Inbox' }, { value: 'b', label: 'Sent' }], modelValue: 'a' })
    await flush()
    expect(messages()).toEqual([])
    const drawer = document.querySelector('.wk-nav-drawer')
    expect(drawer).not.toBeNull()
    expect(drawer!.contains(document.activeElement)).toBe(true)
    app.unmount()
  })

  it('WSnackbarHost hydrates cleanly and then provides both live regions', async () => {
    const { app, messages } = await ssrHydrate(WSnackbarHost)
    await nextTick()
    expect(messages()).toEqual([])
    expect(document.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull()
    expect(document.querySelector('[role="alert"][aria-live="assertive"]')).not.toBeNull()
    app.unmount()
  })

  it('WThemeEditor uses SSR-stable ids (no attribute mismatch)', async () => {
    const { app, messages } = await ssrHydrate(WThemeEditor)
    await nextTick()
    expect(messages()).toEqual([])
    app.unmount()
  })

  it('plain client mounts still render teleported content synchronously', () => {
    const container = document.body.appendChild(document.createElement('div'))
    const app = createApp(defineComponent({ render: () => h(WTooltip, { text: 'Now' }, { default: () => h('button', 'B') }) }))
    app.mount(container)
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull()
    app.unmount()
  })
})

describe('second review pass', () => {
  it('WSwitch: a lost pointer capture ends the drag (a later hover must not move the thumb)', async () => {
    const w = mount(WSwitch, { attachTo: document.body, props: { label: 'Wi-Fi' } })
    mounted.push(w)
    const track = w.get('[role="switch"]').element as HTMLElement
    track.dispatchEvent(pointer('pointerdown', { clientX: 0 }))
    track.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 }))
    track.dispatchEvent(pointer('pointermove', { clientX: 30 }))
    await nextTick()
    expect(track.hasAttribute('data-dragging')).toBe(false)
    expect(track.hasAttribute('data-pressed')).toBe(false)
  })

  it('WList: insert/remove animate the full block footprint (padding/margin/min-size) and always finish', async () => {
    const calls: Keyframe[][] = []
    const proto = HTMLElement.prototype as unknown as { animate?: unknown }
    const original = proto.animate
    proto.animate = function (frames: Keyframe[]) {
      calls.push(frames)
      const anim = { onfinish: null as null | (() => void), oncancel: null, cancel() {} }
      setTimeout(() => anim.onfinish?.(), 0)
      return anim
    }
    try {
      const items = ref(['a', 'b'])
      const Host = defineComponent({ setup: () => () => h(WList, null, () => items.value.map((k) => h('li', { key: k, style: 'padding:12px 0;margin:4px 0;min-height:48px' }, k))) })
      const w = mount(Host, { attachTo: document.body, global: { stubs: { 'transition-group': false } } })
      mounted.push(w)
      items.value = ['a', 'b', 'c']
      await flush()
      items.value = ['a', 'c']
      await flush()
      await flush()
      expect(calls).toHaveLength(2)
      for (const frames of calls) {
        const keys = (f: Keyframe) => Object.keys(f).sort()
        expect(keys(frames[0]!)).toEqual(keys(frames[1]!))
        expect(keys(frames[0]!)).toEqual(expect.arrayContaining(['blockSize', 'minBlockSize', 'paddingBlockStart', 'paddingBlockEnd', 'marginBlockStart', 'marginBlockEnd']))
      }
      expect(calls[0]![0]).toMatchObject({ blockSize: '0px', paddingBlockStart: '0px', marginBlockEnd: '0px', opacity: 0 }) // enter starts collapsed
      expect(calls[1]![1]).toMatchObject({ blockSize: '0px', paddingBlockStart: '0px', marginBlockEnd: '0px', opacity: 0 }) // leave ends collapsed
      expect([...document.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['a', 'c']) // `done` was called
    } finally {
      proto.animate = original
    }
  })

  it('WTransition group: a leaving item is pinned to its border box (no margin jump, no content-box growth)', async () => {
    const items = ref(['a', 'b'])
    let pinned: CSSStyleDeclaration | null = null
    const Host = defineComponent({
      setup: () => () => h(WTransition, { group: true, onBeforeLeave: (el: Element) => (pinned = (el as HTMLElement).style) }, () => items.value.map((k) => h('p', { key: k }, k))),
    })
    const w = mount(Host, { attachTo: document.body, global: { stubs: { transition: false, 'transition-group': false } } })
    mounted.push(w)
    items.value = ['a']
    await nextTick()
    expect(pinned).not.toBeNull()
    expect(pinned!.position).toBe('absolute')
    expect(pinned!.margin).toBe('0px')
    expect(pinned!.boxSizing).toBe('border-box')
  })

  it('useScrollProgress: follows a container ref that appears after mount', async () => {
    let progress!: Readonly<Ref<number>>
    const show = ref(false)
    const Host = defineComponent({
      setup() {
        const box = ref<HTMLElement | null>(null)
        progress = useScrollProgress({ container: box })
        return () => h('div', show.value ? [h('div', { ref: box, class: 'box' })] : [])
      },
    })
    const w = mount(Host, { attachTo: document.body })
    mounted.push(w)
    show.value = true
    await flush()
    const box = document.querySelector<HTMLElement>('.box')!
    Object.defineProperties(box, { scrollHeight: { value: 1000 }, clientHeight: { value: 500 }, scrollTop: { value: 250, writable: true } })
    box.dispatchEvent(new Event('scroll'))
    await new Promise((r) => setTimeout(r, 40))
    expect(progress.value).toBeCloseTo(0.5)
  })
})

describe('initially-open overlays are fully wired (dismiss handlers installed on mount)', () => {
  const activator = (p: { props: Record<string, unknown> }) => h('button', p.props, 'Open')
  const cases: Array<[string, Component, Record<string, unknown>, Record<string, unknown>]> = [
    ['WDialog', WDialog, { title: 'T' }, { default: () => h('button', 'in') }],
    ['WPopover', WPopover, { label: 'P' }, { activator, default: () => h('button', 'in') }],
    ['WMenu', WMenu, { items: [{ value: 'a', label: 'A' }] }, { activator }],
    ['WFabMenu', WFabMenu, { items: [{ value: 'a', label: 'A' }] }, {}],
    ['WNavigationDrawer', WNavigationDrawer, { modal: true, items: [{ value: 'a', label: 'A' }] }, {}],
  ]
  it.each(cases)('%s closes on Escape when mounted open', async (_name, comp, props, slots) => {
    const onUpdate = vi.fn()
    const w = mount(comp, { attachTo: document.body, props: { ...props, open: true, 'onUpdate:open': onUpdate }, slots: slots as never })
    mounted.push(w)
    await flush()
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await flush()
    expect(onUpdate).toHaveBeenCalledWith(false)
  })

  it('WPopover emits `closed` after its leave transition (parity with WDialog)', async () => {
    const w = mount(WPopover, { attachTo: document.body, props: { label: 'P', open: true }, slots: { activator, default: () => 'x' }, global: { stubs: { transition: false } } })
    mounted.push(w)
    await flush()
    await w.setProps({ open: false })
    await flush()
    await new Promise((r) => setTimeout(r, 50))
    expect(w.emitted('closed')).toBeTruthy()
  })
})
