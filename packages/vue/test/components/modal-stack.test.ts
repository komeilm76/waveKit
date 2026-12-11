import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WGlassAlert from '../../src/components/WGlassAlert/WGlassAlert.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WSideSheet from '../../src/components/WSideSheet/WSideSheet.vue'
import { isTopModal, pushModal, removeModal } from '../../src/utils/modal-stack.ts'

/*
 * Stacked modal surfaces: one Esc closes the top-most one only, whichever way each listens
 * (dialogs and alerts on `document`, sheets and drawers on their panel).
 */

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const esc = (from: Element | null) => from!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))

/** An outer modal surface holding an inner one; both open, each with its own v-model. */
function nest(outer: Component, outerProps: Record<string, unknown>, inner: Component, innerProps: Record<string, unknown>) {
  const outerOpen = ref(true)
  const innerOpen = ref(false)
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(
          outer,
          { open: outerOpen.value, 'onUpdate:open': (v: boolean) => (outerOpen.value = v), ...outerProps },
          {
            default: () => [
              h('button', { class: 'outer-btn' }, 'Outer'),
              h(inner, { open: innerOpen.value, 'onUpdate:open': (v: boolean) => (innerOpen.value = v), ...innerProps }, { default: () => h('button', { class: 'inner-btn' }, 'Inner') }),
            ],
          },
        ),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, outerOpen, innerOpen }
}

describe('modal stack', () => {
  it('only the last pushed token is on top; removing it uncovers the one below', () => {
    const a = Symbol('a')
    const b = Symbol('b')
    expect(isTopModal(a)).toBe(false)
    pushModal(a)
    pushModal(b)
    pushModal(b) // idempotent
    expect([isTopModal(a), isTopModal(b)]).toEqual([false, true])
    removeModal(b)
    expect(isTopModal(a)).toBe(true)
    removeModal(a)
    removeModal(a) // idempotent
    expect(isTopModal(a)).toBe(false)
  })

  it('a dialog declared inside a side sheet (teleport off): Esc closes the dialog, not the sheet', async () => {
    const { outerOpen, innerOpen } = nest(WSideSheet, { title: 'Filters' }, WDialog, { title: 'Reset filters?', teleport: false })
    await flush()
    innerOpen.value = true
    await flush()
    esc(document.querySelector('.inner-btn'))
    await flush()
    expect([outerOpen.value, innerOpen.value]).toEqual([true, false])
    // With the dialog gone the sheet is on top again.
    esc(document.querySelector('.outer-btn'))
    await flush()
    expect(outerOpen.value).toBe(false)
  })

  it('a glass alert declared inside a side sheet (teleport off): Esc cancels the alert only', async () => {
    const { outerOpen, innerOpen } = nest(WSideSheet, { title: 'Filters' }, WGlassAlert, {
      title: 'Discard?',
      teleport: false,
      actions: [{ label: 'Keep', role: 'cancel' }, { label: 'Discard', role: 'destructive' }],
    })
    await flush()
    innerOpen.value = true
    await flush()
    esc(document.querySelector('.wk-glass-alert__action'))
    await flush()
    expect([outerOpen.value, innerOpen.value]).toEqual([true, false])
  })

  it('a dialog declared inside a modal drawer (teleport off): Esc closes the dialog, not the drawer', async () => {
    const { outerOpen, innerOpen } = nest(WNavigationDrawer, { items: [{ value: 'a', label: 'A' }] }, WDialog, { title: 'Sign out?', teleport: false })
    await flush()
    innerOpen.value = true
    await flush()
    esc(document.querySelector('.inner-btn'))
    await flush()
    expect([outerOpen.value, innerOpen.value]).toEqual([true, false])
  })

  it('a drawer opened from a dialog: Esc closes the drawer, not the dialog too', async () => {
    const { outerOpen, innerOpen } = nest(WDialog, { title: 'Settings' }, WNavigationDrawer, { items: [{ value: 'a', label: 'A' }] })
    await flush()
    innerOpen.value = true
    await flush()
    esc(document.querySelector('.wk-nav-drawer__panel'))
    await flush()
    expect([outerOpen.value, innerOpen.value]).toEqual([true, false])
    esc(document.querySelector('.outer-btn'))
    await flush()
    expect(outerOpen.value).toBe(false)
  })

  it("a modal drawer or sheet keeps its Esc from the app's own document listeners", async () => {
    const seen: string[] = []
    const spy = (e: KeyboardEvent) => seen.push(e.key)
    document.addEventListener('keydown', spy)
    try {
      for (const [outer, props, panel] of [
        [WNavigationDrawer, { items: [{ value: 'a', label: 'A' }] }, '.wk-nav-drawer__panel'],
        [WSideSheet, { title: 'Filters' }, '.wk-side-sheet__panel'],
      ] as const) {
        const { outerOpen } = nest(outer, props, WDialog, { title: 'x' })
        await flush()
        esc(document.querySelector(panel))
        await flush()
        expect(outerOpen.value).toBe(false)
        mounted.splice(0).forEach((m) => m.unmount())
      }
      expect(seen).toEqual([])
    } finally {
      document.removeEventListener('keydown', spy)
    }
  })

  it('a side sheet opened from a dialog: Esc closes the sheet, not the dialog too', async () => {
    const { outerOpen, innerOpen } = nest(WDialog, { title: 'Settings' }, WSideSheet, { title: 'Filters' })
    await flush()
    innerOpen.value = true
    await flush()
    esc(document.querySelector('.inner-btn'))
    await flush()
    expect([outerOpen.value, innerOpen.value]).toEqual([true, false])
  })

  it('a standard (non-modal) sheet never joins the stack: a dialog over it still takes Esc', async () => {
    const { outerOpen, innerOpen } = nest(WSideSheet, { title: 'Filters', modal: false }, WDialog, { title: 'Reset?' })
    await flush()
    innerOpen.value = true
    await flush()
    esc(document.querySelector('.inner-btn'))
    await flush()
    expect([outerOpen.value, innerOpen.value]).toEqual([true, false])
  })
})
