import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import WPopover from '../../src/components/WPopover/WPopover.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import { pointer } from '../helpers.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

const items = [
  { value: 'cut', label: 'Cut', shortcut: '⌘X' },
  { value: 'copy', label: 'Copy' },
  { value: 'paste', label: 'Paste', disabled: true },
  { value: 'delete', label: 'Delete', danger: true, divider: true },
]

function mountMenu(props: Record<string, unknown> = {}) {
  const selected: unknown[] = []
  const open = ref(false)
  const Host = defineComponent({
    setup: () => () =>
      h(
        WMenu,
        { items, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), onSelect: (v: unknown) => selected.push(v), ...props },
        { activator: ({ props: p }: { props: Record<string, unknown> }) => h('button', { ...p, id: 'trigger' }, 'Edit') },
      ),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  return { w, open, selected, trigger: () => document.getElementById('trigger')! }
}
const menuItems = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]')]

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

describe('WMenu', () => {
  it('activator gets menu-button ARIA and toggles on click', async () => {
    const { trigger, open } = mountMenu()
    expect(trigger().getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    trigger().click()
    await flush()
    expect(open.value).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    const menu = document.querySelector('[role="menu"]')!
    expect(trigger().getAttribute('aria-controls')).toBe(menu.id)
    expect(trigger().parentElement!.contains(menu)).toBe(false) // teleported out of the layout
  })

  it('ArrowDown opens and focuses the first item; ArrowUp focuses the last enabled one', async () => {
    const { trigger, w } = mountMenu()
    key(trigger(), 'ArrowDown')
    await flush()
    expect(document.activeElement).toBe(menuItems()[0])
    key(document.activeElement!, 'Escape')
    await flush()
    expect(document.activeElement).toBe(trigger())
    key(trigger(), 'ArrowUp')
    await flush()
    expect(document.activeElement?.textContent).toContain('Delete')
    w.unmount()
  })

  it('arrow keys skip disabled items and wrap; typeahead jumps', async () => {
    const { trigger } = mountMenu()
    key(trigger(), 'Enter')
    await flush()
    key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement?.textContent).toContain('Copy')
    key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement?.textContent).toContain('Delete') // skipped Paste
    key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement?.textContent).toContain('Cut') // wrapped
    key(document.activeElement!, 'End')
    expect(document.activeElement?.textContent).toContain('Delete')
    key(document.activeElement!, 'c')
    expect(document.activeElement?.textContent).toContain('Cut')
  })

  it('Enter selects, closes and returns focus; disabled items do nothing', async () => {
    const { trigger, selected, open } = mountMenu()
    key(trigger(), 'Enter')
    await flush()
    menuItems()[2]!.click()
    expect(selected).toEqual([])
    key(document.activeElement!, 'ArrowDown')
    key(document.activeElement!, 'Enter')
    await flush()
    expect(selected).toEqual(['copy'])
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('pointer-down outside closes without stealing focus back', async () => {
    const { trigger, open } = mountMenu()
    const outside = document.createElement('input')
    document.body.append(outside)
    trigger().click()
    await flush()
    outside.focus()
    outside.dispatchEvent(pointer('pointerdown'))
    await flush()
    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(outside)
  })

  it('renders separators, shortcuts, danger and checkbox items', async () => {
    const { trigger } = mountMenu({ items: [...items, { value: 'wrap', label: 'Word wrap', checked: true }], keepOpen: true })
    trigger().click()
    await flush()
    expect(document.querySelectorAll('[role="separator"]')).toHaveLength(1)
    expect(document.querySelector('.wk-menu__shortcut')?.textContent).toBe('⌘X')
    expect(document.querySelector('.wk-menu__item--danger')?.textContent).toContain('Delete')
    const check = document.querySelector('[role="menuitemcheckbox"]')!
    expect(check.getAttribute('aria-checked')).toBe('true')
    ;(check as HTMLElement).click()
    await flush()
    expect(document.querySelector('[role="menu"]')).not.toBeNull() // keepOpen
  })

  it('mouse hover moves focus so pointer and keyboard agree', async () => {
    const { trigger } = mountMenu()
    trigger().click()
    await flush()
    menuItems()[1]!.dispatchEvent(pointer('pointermove'))
    expect(document.activeElement).toBe(menuItems()[1])
  })
})

describe('WPopover', () => {
  it('moves focus inside, closes on Escape, restores focus, and carries the theme scope', async () => {
    const open = ref(false)
    const Host = defineComponent({
      setup: () => () =>
        h(WThemeProvider, { theme: 'dark', motion: 'standard' }, () =>
          h(
            WPopover,
            { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), label: 'Filters' },
            {
              activator: ({ props: p }: { props: Record<string, unknown> }) => h('button', { ...p, id: 'pop' }, 'Filters'),
              default: () => h('input', { id: 'inside' }),
            },
          ),
        ),
    })
    const w = mount(Host, { attachTo: document.body })
    mounted.push(w)
    document.getElementById('pop')!.click()
    await flush()
    const surface = document.querySelector<HTMLElement>('.wk-popover')!
    expect(surface.getAttribute('role')).toBe('dialog')
    expect(surface.getAttribute('aria-label')).toBe('Filters')
    expect(surface.dataset.wkTheme).toBe('dark')
    expect(surface.dataset.wkMotion).toBe('standard')
    expect(surface.style.position).toBe('fixed')
    expect(document.activeElement?.id).toBe('inside')
    key(document.activeElement!, 'Escape')
    await flush()
    expect(open.value).toBe(false)
    expect(document.activeElement?.id).toBe('pop')
  })

  it('restores focus after Escape while the surface is still leaving (real <Transition>)', async () => {
    // In a browser the leaving surface stays in the document — still holding focus — after the
    // `surface` ref is cleared; restoring focus must not mistake that for "focus moved on purpose".
    const open = ref(false)
    const Host = defineComponent({
      setup: () => () =>
        h(
          WPopover,
          { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), label: 'Filters' },
          {
            activator: ({ props: p }: { props: Record<string, unknown> }) => h('button', { ...p, id: 'pop' }, 'Filters'),
            default: () => h('input', { id: 'inside' }),
          },
        ),
    })
    const w = mount(Host, { attachTo: document.body, global: { stubs: { transition: false } } })
    mounted.push(w)
    document.getElementById('pop')!.click()
    await flush()
    expect(document.activeElement?.id).toBe('inside')
    key(document.activeElement!, 'Escape')
    await nextTick()
    await nextTick()
    // The leave transition is still running: the old surface (with the focused input) is attached.
    expect(document.getElementById('inside')?.isConnected).toBe(true)
    expect(document.activeElement?.id).toBe('pop')
  })
})

describe('WMenu lifecycle, teleport and Tab', () => {
  it('emits opened once focus is in the menu and closed after it left the DOM', async () => {
    const events: string[] = []
    const Host = defineComponent({
      setup: () => () =>
        h(WMenu, { items, onOpened: () => events.push('opened'), onClosed: () => events.push('closed') }, {
          activator: ({ props: p }: { props: Record<string, unknown> }) => h('button', { ...p, id: 'trigger' }, 'Edit'),
        }),
    })
    mounted.push(mount(Host, { attachTo: document.body, global: { stubs: { transition: false } } }))
    const trigger = () => document.getElementById('trigger')!
    trigger().click()
    await flush()
    expect(events).toEqual(['opened'])
    expect(document.activeElement?.closest('.wk-menu')).not.toBeNull()
    key(document.activeElement!, 'Escape')
    await flush()
    await new Promise((r) => setTimeout(r, 50)) // jsdom: no CSS durations, the leave ends on the next frame
    await flush()
    expect(events).toEqual(['opened', 'closed'])
    expect(document.querySelector('.wk-menu')).toBeNull()
  })

  it('`teleport` picks the target; false renders the menu in place', async () => {
    const target = document.createElement('div')
    target.id = 'layer'
    document.body.append(target)
    const a = mountMenu({ teleport: '#layer' })
    a.trigger().click()
    await flush()
    expect(target.querySelector('.wk-menu')).not.toBeNull()
    a.w.unmount()
    mounted.splice(mounted.indexOf(a.w), 1)
    const b = mountMenu({ teleport: false })
    b.trigger().click()
    await flush()
    expect(b.w.element.parentElement!.querySelector('.wk-menu')).not.toBeNull()
    expect(target.querySelector('.wk-menu')).toBeNull()
  })

  it('Tab from the menu hands focus to the trigger within the keydown, leaving the move to the browser', async () => {
    const { trigger, open } = mountMenu()
    trigger().click()
    await flush()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    document.activeElement!.dispatchEvent(tab)
    expect(document.activeElement).toBe(trigger())
    expect(tab.defaultPrevented).toBe(false)
    await flush()
    expect(open.value).toBe(false)
  })
})
