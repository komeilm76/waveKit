import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WMenu from '../../src/components/WMenu/WMenu.vue'
import { pointer as basePointer, setViewport } from '../helpers.ts'

/** Like a browser's: the first pointer is the primary one. */
const pointer = (type: string, init: PointerEventInit = {}) => basePointer(type, { isPrimary: true, ...init })

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
const items = [
  { value: 'copy', label: 'Copy' },
  { value: 'share', label: 'Share' },
  { value: 'gone', label: 'Gone', disabled: true },
  { value: 'delete', label: 'Delete', danger: true, divider: true },
]
type ActivatorProps = { props: Record<string, unknown> }

function mountMenu(props: Record<string, unknown> = {}) {
  const selected: unknown[] = []
  const open = ref(false)
  const Host = defineComponent({
    setup: () => () =>
      h(
        WMenu,
        { items, label: 'Actions', glass: true, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), onSelect: (v: unknown) => selected.push(v), ...props },
        { activator: ({ props: p }: ActivatorProps) => h('button', { ...p, id: 'trigger' }, 'Actions') },
      ),
  })
  const w = mount(Host, { attachTo: document.body })
  mounted.push(w)
  return { w, open, selected, trigger: () => document.getElementById('trigger')! }
}
const menuItems = () => [...document.querySelectorAll<HTMLElement>('.wk-menu__item')]
/** jsdom has no hit testing: route elementFromPoint to an element chosen by the test. */
function hitTest(target: () => Element | null) {
  const orig = document.elementFromPoint
  document.elementFromPoint = (() => target()) as typeof document.elementFromPoint
  return () => (document.elementFromPoint = orig)
}

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('WMenu glass', () => {
  it('renders the rows inside a thick WGlass panel and marks the surface', async () => {
    const { trigger } = mountMenu()
    trigger().click()
    await flush()
    const surface = document.querySelector('.wk-menu')!
    expect(surface.classList.contains('wk-menu--glass')).toBe(true)
    const glass = surface.querySelector('.wk-menu__glass')!
    expect(glass.classList.contains('wk-glass')).toBe(true)
    expect(glass.classList.contains('wk-glass--light')).toBe(true)
    expect(glass.querySelector('.wk-menu__list [role="menuitem"]')).toBeTruthy()
    // ARIA is unchanged: the surface is still the menu
    expect(surface.getAttribute('role')).toBe('menu')
  })

  it("glass='dark' uses dark glass", async () => {
    const { trigger } = mountMenu({ glass: 'dark' })
    trigger().click()
    await flush()
    expect(document.querySelector('.wk-menu__glass.wk-glass--dark')).toBeTruthy()
  })

  it('a plain menu keeps its DOM: the list is the surface child, no glass, no highlight', async () => {
    const { trigger } = mountMenu({ glass: false })
    trigger().click()
    await flush()
    const surface = document.querySelector('.wk-menu')!
    expect(surface.firstElementChild!.classList.contains('wk-menu__list')).toBe(true)
    expect(surface.classList.contains('wk-menu--glass')).toBe(false)
    expect(document.querySelector('.wk-glass, .wk-menu__highlight')).toBeNull()
    expect(trigger().style.touchAction).toBe('')
  })

  it('the highlight follows the focused row', async () => {
    const { trigger } = mountMenu()
    trigger().click()
    await flush()
    const rows = menuItems()
    Object.defineProperty(rows[1]!, 'offsetTop', { value: 56 })
    Object.defineProperty(rows[1]!, 'offsetHeight', { value: 48 })
    rows[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await flush()
    const hl = document.querySelector<HTMLElement>('.wk-menu__highlight')!
    expect(hl.getAttribute('aria-hidden')).toBe('true')
    expect(hl.style.transform).toBe('translateY(56px)')
    expect(hl.style.blockSize).toBe('48px')
  })

  it('the activator does not let a touch scroll the page (a press may become a slide)', () => {
    const { trigger } = mountMenu()
    expect(trigger().style.touchAction).toBe('pinch-zoom')
  })

  describe('press and slide', () => {
    it('press opens at once; slide onto an item and release to choose it', async () => {
      const { trigger, open, selected } = mountMenu()
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, pointerType: 'touch' }))
      await flush()
      expect(open.value).toBe(true)
      let over: Element | null = null
      const restore = hitTest(() => over)
      over = menuItems()[1]!.querySelector('.wk-menu__label')
      window.dispatchEvent(pointer('pointermove', { clientX: 12, clientY: 60, pointerType: 'touch' }))
      await flush()
      expect(document.activeElement).toBe(menuItems()[1])
      expect(document.querySelector('.wk-menu--sliding')).toBeTruthy()
      window.dispatchEvent(pointer('pointerup', { clientX: 12, clientY: 60, pointerType: 'touch' }))
      // the touch's click lands on the button (it holds the pointer) and must not reopen the menu
      trigger().click()
      await flush()
      restore()
      expect(selected).toEqual(['share'])
      expect(open.value).toBe(false)
    })

    it('a still press or a tap opens the menu without choosing anything', async () => {
      const { trigger, open, selected } = mountMenu()
      const restore = hitTest(() => menuItems()[0] ?? null)
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, pointerType: 'touch' }))
      await flush()
      window.dispatchEvent(pointer('pointermove', { clientX: 12, clientY: 12, pointerType: 'touch' })) // under the slop
      window.dispatchEvent(pointer('pointerup', { clientX: 12, clientY: 12, pointerType: 'touch' }))
      trigger().click()
      await flush()
      restore()
      expect(selected).toEqual([])
      expect(open.value).toBe(true)
      // focus is in the menu, as after a click (keyboard users can carry on)
      expect(document.activeElement?.closest('.wk-menu')).not.toBeNull()
    })

    it("a tap's compatibility click lands on the item now over the button: it chooses nothing", async () => {
      // The glass menu opens over its button, so the click that follows a touch is hit-tested onto
      // the first row. A real tap on a row afterwards (its own pointerdown) still chooses it.
      const { trigger, open, selected } = mountMenu()
      const restore = hitTest(() => null)
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, pointerType: 'touch' }))
      await flush()
      window.dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 10, pointerType: 'touch' }))
      menuItems()[0]!.click()
      await flush()
      expect(selected).toEqual([])
      expect(open.value).toBe(true)
      menuItems()[1]!.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
      menuItems()[1]!.click()
      await flush()
      restore()
      expect(selected).toEqual(['share'])
    })

    it('releasing on a disabled item, a divider or outside the menu chooses nothing', async () => {
      const { trigger, selected, open } = mountMenu()
      let over: Element | null = null
      const restore = hitTest(() => over)
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }))
      await flush()
      over = menuItems()[2]! // disabled
      window.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 120 }))
      window.dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 120 }))
      await flush()
      expect(selected).toEqual([])
      expect(open.value).toBe(true)
      restore()
    })

    it('a press on a row slides too: the highlight follows, and the row under the release is chosen', async () => {
      const { trigger, open, selected } = mountMenu()
      trigger().click()
      await flush()
      let over: Element | null = menuItems()[0]!
      const restore = hitTest(() => over)
      menuItems()[0]!.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 20 }))
      over = menuItems()[1]!.querySelector('.wk-menu__label')
      window.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 60 }))
      await flush()
      // the row the press began on keeps :active in a browser; sliding hides that layer
      expect(document.querySelector('.wk-menu--sliding')).toBeTruthy()
      expect(document.activeElement).toBe(menuItems()[1])
      window.dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 60 }))
      await flush()
      restore()
      expect(selected).toEqual(['share'])
      expect(open.value).toBe(false)
      expect(document.querySelector('.wk-menu--sliding')).toBeNull()
    })

    it('a still press on a row is left to its click (no double choice)', async () => {
      const { trigger, selected } = mountMenu()
      trigger().click()
      await flush()
      const restore = hitTest(() => menuItems()[1] ?? null)
      menuItems()[1]!.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 60 }))
      window.dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 60 }))
      await flush()
      expect(selected).toEqual([])
      menuItems()[1]!.click()
      await flush()
      restore()
      expect(selected).toEqual(['share'])
    })

    it('releasing on a submenu row opens the submenu and keeps it open; a submenu row is then chosen', async () => {
      const nested = [
        { value: 'more', label: 'More', children: [{ value: 'mail', label: 'Mail a copy' }] },
        { value: 'copy', label: 'Copy' },
      ]
      const { trigger, open, selected } = mountMenu({ items: nested })
      let over: Element | null = null
      const restore = hitTest(() => over)
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }))
      await flush()
      over = menuItems()[0]!
      window.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 60 }))
      window.dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 60 }))
      await flush()
      const sub = () => document.querySelector('.wk-menu--submenu')
      expect(sub()).not.toBeNull()
      expect(menuItems()[0]!.getAttribute('aria-expanded')).toBe('true')
      // a second slide from the parent row into the submenu, released on its row
      over = menuItems()[0]!
      menuItems()[0]!.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 60 }))
      over = sub()!.querySelector('.wk-menu__item')
      window.dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 60 }))
      window.dispatchEvent(pointer('pointerup', { clientX: 200, clientY: 60 }))
      await flush()
      restore()
      expect(selected).toEqual(['mail'])
      expect(open.value).toBe(false)
    })

    it('pointercancel ends the slide without choosing', async () => {
      const { trigger, selected, open } = mountMenu()
      const restore = hitTest(() => menuItems()[1] ?? null)
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, pointerType: 'touch' }))
      await flush()
      window.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 80, pointerType: 'touch' }))
      window.dispatchEvent(pointer('pointercancel', { clientX: 10, clientY: 80, pointerType: 'touch' }))
      await flush()
      restore()
      expect(selected).toEqual([])
      expect(open.value).toBe(true)
      expect(document.querySelector('.wk-menu--sliding')).toBeNull()
    })

    it('when open, pressing the button closes it (a normal toggle)', async () => {
      const { trigger, open } = mountMenu()
      trigger().click()
      await flush()
      expect(open.value).toBe(true)
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }))
      trigger().dispatchEvent(pointer('pointerup', { clientX: 10, clientY: 10 }))
      trigger().click()
      await flush()
      expect(open.value).toBe(false)
    })

    it('a click long after an unfinished press is not swallowed (keyboard / AT clicks)', async () => {
      const { trigger, open } = mountMenu()
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }))
      await flush()
      window.dispatchEvent(pointer('pointerup', { clientX: 300, clientY: 300 })) // released elsewhere: no click on the button
      await flush()
      const now = performance.now()
      const spy = vi.spyOn(performance, 'now').mockReturnValue(now + 5000)
      trigger().click()
      await flush()
      spy.mockRestore()
      expect(open.value).toBe(false)
    })

    it('a secondary mouse button does not open it', async () => {
      const { trigger, open } = mountMenu()
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10, button: 2 }))
      await flush()
      expect(open.value).toBe(false)
    })

    it('a disabled menu does not open on press', async () => {
      const { trigger, open } = mountMenu({ disabled: true })
      trigger().dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }))
      await flush()
      expect(open.value).toBe(false)
    })
  })
})

describe('menus inside modal dialogs (regression: the focus trap pulled focus out of teleported menus)', () => {
  it('ArrowDown on the activator moves focus into the menu and it stays there', async () => {
    setViewport(1280)
    const w = mount(
      {
        setup: () => () =>
          h(WDialog, { open: true, title: 'T' }, {
            default: () =>
              h(WMenu, { items, label: 'M' }, {
                activator: ({ props }: ActivatorProps) => h('button', { ...props, class: 'act' }, 'Open'),
              }),
          }),
      },
      { attachTo: document.body },
    )
    mounted.push(w)
    await flush()
    const act = document.querySelector<HTMLButtonElement>('.act')!
    act.focus()
    act.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await flush()
    await new Promise((r) => setTimeout(r, 20))
    expect(document.activeElement?.closest('.wk-menu')).not.toBeNull()
    expect(document.activeElement?.textContent).toContain('Copy')
    // arrows keep working inside the menu
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await flush()
    expect(document.activeElement?.textContent).toContain('Share')
    // Esc closes the menu first (focus back on its button), the dialog stays
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(document.querySelector('.wk-menu')).toBeNull()
    expect(document.querySelector('.wk-dialog__panel')).toBeTruthy()
    expect(document.activeElement).toBe(act)
  })
})
