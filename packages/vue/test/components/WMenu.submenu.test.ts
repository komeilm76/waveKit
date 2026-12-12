import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import type { MenuItem } from '../../src/components/WMenu/types.ts'
import { pointer } from '../helpers.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const mounted: VueWrapper[] = []

const items: MenuItem[] = [
  { value: 'new', label: 'New file' },
  {
    value: 'share',
    label: 'Share',
    children: [
      { value: 'email', label: 'Email' },
      { value: 'link', label: 'Copy link' },
      { value: 'more', label: 'More', children: [{ value: 'qr', label: 'QR code' }] },
    ],
  },
  { value: 'delete', label: 'Delete' },
]

function setup(dir?: 'rtl') {
  const selected: unknown[] = []
  const open = ref(false)
  const Host = defineComponent({
    setup: () => () =>
      h('div', { dir }, [
        h(
          WMenu,
          { items, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), onSelect: (v: unknown) => selected.push(v) },
          { activator: ({ props: p }: { props: Record<string, unknown> }) => h('button', { ...p, id: 'trigger' }, 'File') },
        ),
      ]),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  return { selected, open, trigger: () => document.getElementById('trigger')! }
}
const menus = () => [...document.querySelectorAll<HTMLElement>('[role="menu"]')]
const item = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes(label))!

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('WMenu submenus', () => {
  it('parent item advertises its submenu', async () => {
    const { trigger } = setup()
    trigger().click()
    await flush()
    expect(item('Share').getAttribute('aria-haspopup')).toBe('menu')
    expect(item('Share').getAttribute('aria-expanded')).toBe('false')
  })

  it('→ opens and focuses the first child, ← closes back to the parent item', async () => {
    const { trigger } = setup()
    key(trigger(), 'ArrowDown')
    await flush()
    key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement).toBe(item('Share'))
    key(document.activeElement!, 'ArrowRight')
    await flush()
    expect(menus()).toHaveLength(2)
    expect(menus()[1]!.getAttribute('aria-label')).toBe('Share')
    expect(document.activeElement).toBe(item('Email'))
    expect(item('Share').getAttribute('aria-expanded')).toBe('true')
    key(document.activeElement!, 'ArrowLeft')
    await flush()
    expect(menus()).toHaveLength(1)
    expect(document.activeElement).toBe(item('Share'))
  })

  it('Escape closes one level at a time', async () => {
    const { trigger, open } = setup()
    key(trigger(), 'ArrowDown')
    await flush()
    key(document.activeElement!, 'ArrowDown')
    key(document.activeElement!, 'Enter')
    await flush()
    expect(menus()).toHaveLength(2)
    key(document.activeElement!, 'Escape')
    await flush()
    expect(menus()).toHaveLength(1)
    expect(document.activeElement).toBe(item('Share'))
    key(document.activeElement!, 'Escape')
    await flush()
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('selecting in a nested submenu emits once, closes the whole chain and refocuses the trigger', async () => {
    const { trigger, selected, open } = setup()
    key(trigger(), 'ArrowDown')
    await flush()
    key(document.activeElement!, 'ArrowDown') // Share
    key(document.activeElement!, 'ArrowRight')
    await flush()
    key(document.activeElement!, 'End') // More
    key(document.activeElement!, 'ArrowRight')
    await flush()
    expect(menus()).toHaveLength(3)
    expect(document.activeElement).toBe(item('QR code'))
    key(document.activeElement!, 'Enter')
    await flush()
    expect(selected).toEqual(['qr'])
    expect(open.value).toBe(false)
    expect(menus()).toHaveLength(0)
    expect(document.activeElement).toBe(trigger())
  })

  it('RTL swaps the arrow keys', async () => {
    const { trigger } = setup('rtl')
    key(trigger(), 'ArrowDown')
    await flush()
    key(document.activeElement!, 'ArrowDown')
    key(document.activeElement!, 'ArrowRight') // backwards in RTL: nothing opens
    await flush()
    expect(menus()).toHaveLength(1)
    key(document.activeElement!, 'ArrowLeft')
    await flush()
    expect(menus()).toHaveLength(2)
  })

  it('hover opens after an intent delay without stealing focus; a sibling closes it after a grace period', async () => {
    const { trigger } = setup()
    trigger().click()
    await flush()
    vi.useFakeTimers()
    item('Share').dispatchEvent(pointer('pointermove'))
    expect(document.activeElement).toBe(item('Share'))
    vi.advanceTimersByTime(100)
    await nextTick()
    expect(menus()).toHaveLength(1)
    vi.advanceTimersByTime(30)
    await nextTick()
    await nextTick()
    expect(menus()).toHaveLength(2)
    expect(document.activeElement).toBe(item('Share')) // focus stays on the parent
    item('Delete').dispatchEvent(pointer('pointermove'))
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(menus()).toHaveLength(2) // grace period
    menus()[1]!.querySelector('.wk-menu__list')!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(menus()).toHaveLength(2) // entering the submenu cancelled the close
    item('Delete').dispatchEvent(pointer('pointermove'))
    vi.advanceTimersByTime(300)
    await nextTick()
    await nextTick()
    expect(menus()).toHaveLength(1)
  })

  it('tap toggles a submenu; tapping inside it does not dismiss the parent; outside closes all', async () => {
    const { trigger, open } = setup()
    trigger().click()
    await flush()
    item('Share').click()
    await flush()
    expect(menus()).toHaveLength(2)
    item('Email').dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    await flush()
    expect(menus()).toHaveLength(2)
    item('Share').click()
    await flush()
    expect(menus()).toHaveLength(1)
    item('Share').click()
    await flush()
    document.body.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    await flush()
    expect(menus()).toHaveLength(0)
    expect(open.value).toBe(false)
  })

  it('Tab inside a submenu closes the entire chain', async () => {
    const { trigger, open } = setup()
    key(trigger(), 'ArrowDown')
    await flush()
    key(document.activeElement!, 'ArrowDown')
    key(document.activeElement!, 'ArrowRight')
    await flush()
    key(document.activeElement!, 'Tab')
    await flush()
    expect(open.value).toBe(false)
  })

  it('Tab hands focus back to the trigger first, so the browser carries on from there (not from the end of the page)', async () => {
    const { trigger } = setup()
    key(trigger(), 'ArrowDown')
    await flush()
    key(document.activeElement!, 'ArrowDown')
    key(document.activeElement!, 'ArrowRight')
    await flush()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    document.activeElement!.dispatchEvent(tab)
    // Synchronously, within the keydown: the default action (moving on) is left to the browser.
    expect(document.activeElement).toBe(trigger())
    expect(tab.defaultPrevented).toBe(false)
  })
})
