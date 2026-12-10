/**
 * Gesture lifecycle contract for every pointer-driven component:
 *  - `pointercancel` means the platform took the gesture away (scroll takeover, palm rejection, a
 *    system gesture). It must snap back and NEVER commit — a cancelled swipe must not dismiss a sheet,
 *    a snackbar or a drawer, or fire a list item's swipe action.
 *  - `lostpointercapture` without `pointerup` must end the gesture too; otherwise the drag stays armed
 *    and a plain mouse hover afterwards moves the surface.
 *  - Switches: dragging commits on release (RTL-aware), the click that follows a drag is swallowed,
 *    and the swallow guard is released even when no click follows.
 */
import { createToastQueue } from '@wavekit/core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WGlassMagnifier from '../../src/components/WGlassMagnifier/WGlassMagnifier.vue'
import WGlassSwitch from '../../src/components/WGlassSwitch/WGlassSwitch.vue'
import WList from '../../src/components/WList/WList.vue'
import WListItem from '../../src/components/WListItem/WListItem.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WSnackbarHost from '../../src/components/WSnackbar/WSnackbarHost.vue'
import WSwitch from '../../src/components/WSwitch/WSwitch.vue'
import { pointer, setViewport } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('dir')
  setViewport(1280)
})
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const at = (el: Element, type: string, x: number, y: number, pointerType = 'touch') =>
  el.dispatchEvent(pointer(type, { clientX: x, clientY: y, pointerType }))

describe('cancelled gestures never commit', () => {
  it('WDialog sheet: pointercancel after a long downward drag snaps back instead of dismissing', async () => {
    setViewport(390)
    const onClose = vi.fn()
    const w = mount(WDialog, { attachTo: document.body, props: { open: true, title: 'T', onClose }, slots: { default: () => 'Body' } })
    mounted.push(w)
    await flush()
    const grabber = document.querySelector<HTMLElement>('.wk-dialog__grabber')!
    at(grabber, 'pointerdown', 0, 100)
    at(grabber, 'pointermove', 0, 400)
    at(grabber, 'pointercancel', 0, 400)
    await flush()
    expect(onClose).not.toHaveBeenCalled()
    expect(document.querySelector('.wk-dialog--sheet')).toBeTruthy()
    expect(document.querySelector('.wk-dialog--dragging')).toBeNull()
  })

  it('WDialog sheet: after lostpointercapture, hovering does not drag the sheet', async () => {
    setViewport(390)
    const w = mount(WDialog, { attachTo: document.body, props: { open: true, title: 'T' }, slots: { default: () => 'Body' } })
    mounted.push(w)
    await flush()
    const grabber = document.querySelector<HTMLElement>('.wk-dialog__grabber')!
    at(grabber, 'pointerdown', 0, 100, 'mouse')
    at(grabber, 'pointermove', 0, 200, 'mouse')
    at(grabber, 'lostpointercapture', 0, 200, 'mouse')
    await flush()
    at(grabber, 'pointermove', 0, 500, 'mouse')
    await flush()
    expect(document.querySelector('.wk-dialog--dragging')).toBeNull()
    expect(document.querySelector<HTMLElement>('.wk-dialog')!.style.getPropertyValue('--_drag')).toBe('0px')
    expect(w.emitted('update:open')).toBeUndefined()
  })

  it('WSnackbarHost: a cancelled swipe keeps the message', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const queue = createToastQueue()
      const onDismiss = vi.fn()
      const w = mount(WSnackbarHost, { attachTo: document.body, props: { queue }, global: { stubs: { transition: false } } })
      mounted.push(w)
      queue.show({ message: 'Hi', onDismiss })
      await nextTick()
      const el = document.querySelector<HTMLElement>('.wk-snackbar')!
      at(el, 'pointerdown', 100, 10, 'mouse')
      at(el, 'pointermove', 150, 10, 'mouse')
      at(el, 'pointermove', 400, 10, 'mouse')
      at(el, 'pointercancel', 400, 10, 'mouse')
      await nextTick()
      expect(onDismiss).not.toHaveBeenCalled()
      expect(queue.current?.message).toBe('Hi')
      expect(el.style.getPropertyValue('--_x') || '0px').toBe('0px') // back at rest (unset = 0)
      expect(el.classList.contains('wk-snackbar--dragging')).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('WNavigationDrawer: a cancelled swipe does not close the drawer', async () => {
    const open = ref(true)
    const reasons: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WNavigationDrawer, {
            modal: true,
            open: open.value,
            items: [{ value: 'a', label: 'A' }],
            'onUpdate:open': (v: boolean) => (open.value = v),
            onClose: (r: string) => reasons.push(r),
          }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    await flush()
    const panel = document.querySelector<HTMLElement>('.wk-nav-drawer__panel')!
    at(panel, 'pointerdown', 300, 100)
    at(panel, 'pointermove', 200, 100)
    at(panel, 'pointermove', 50, 100)
    at(panel, 'pointercancel', 50, 100)
    await flush()
    expect(open.value).toBe(true)
    expect(reasons).toEqual([])
    expect(document.querySelector('.wk-nav-drawer--dragging')).toBeNull()
  })

  it('WListItem: a cancelled, armed swipe does not fire the action', async () => {
    const onAction = vi.fn()
    const w = mount(
      defineComponent({
        setup: () => () => h(WList, { animated: false }, () => [h(WListItem, { headline: 'Row', startAction: { value: 'archive', label: 'Archive' }, onAction })]),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    const content = document.querySelector<HTMLElement>('.wk-list-item__content')!
    at(content, 'pointerdown', 0, 0)
    at(content, 'pointermove', 50, 0)
    at(content, 'pointermove', 250, 0)
    await nextTick()
    expect(document.querySelector('.wk-list-item--armed')).toBeTruthy()
    at(content, 'pointercancel', 250, 0)
    await flush()
    await new Promise((r) => setTimeout(r, 200))
    expect(onAction).not.toHaveBeenCalled()
    expect(document.querySelector('.wk-list-item--armed')).toBeNull()
    expect(content.style.transform).not.toMatch(/translate3d\(250/)
  })

  it('WGlassMagnifier: lostpointercapture ends the lens drag', async () => {
    const w = mount(WGlassMagnifier, { attachTo: document.body, props: { position: { x: 0, y: 0 } }, slots: { default: () => h('div', 'content') } })
    mounted.push(w)
    await flush()
    const lens = document.querySelector<HTMLElement>('.wk-glass-magnifier__lens')!
    at(lens, 'pointerdown', 10, 10, 'mouse')
    await nextTick()
    expect(lens.classList.contains('wk-glass-magnifier__lens--dragging')).toBe(true)
    at(lens, 'lostpointercapture', 10, 10, 'mouse')
    await nextTick()
    expect(lens.classList.contains('wk-glass-magnifier__lens--dragging')).toBe(false)
  })
})

describe('switch drag gestures', () => {
  const track = () => document.querySelector<HTMLElement>('[role="switch"]')!

  it('WSwitch: dragging past half the travel turns it on, emits once, and swallows the trailing click', async () => {
    const w = mount(WSwitch, { attachTo: document.body, props: { label: 'Wi-Fi', modelValue: false } })
    mounted.push(w)
    at(track(), 'pointerdown', 100, 0, 'mouse')
    at(track(), 'pointermove', 104, 0, 'mouse')
    at(track(), 'pointermove', 116, 0, 'mouse')
    await nextTick()
    expect(track().dataset.dragging).toBe('')
    const thumb = document.querySelector<HTMLElement>('.wk-switch__thumb')!
    // The inline drag transform must honour the CSS RTL multiplier, like the resting transform does.
    expect(thumb.style.transform).toContain('var(--_dir, 1)')
    at(track(), 'pointerup', 116, 0, 'mouse')
    track().click() // the click a browser dispatches after the drag
    await nextTick()
    expect(w.emitted('update:modelValue')).toEqual([[true]])
    expect(w.emitted('change')).toEqual([[true]])
    expect(thumb.style.transform).toBe('')
  })

  it('WSwitch: a short drag (< half) leaves it off; jitter below 3 px is a tap', async () => {
    const w = mount(WSwitch, { attachTo: document.body, props: { label: 'Wi-Fi', modelValue: false } })
    mounted.push(w)
    at(track(), 'pointerdown', 100, 0, 'mouse')
    at(track(), 'pointermove', 102, 0, 'mouse')
    await nextTick()
    expect(track().dataset.dragging).toBeUndefined()
    at(track(), 'pointermove', 106, 0, 'mouse')
    at(track(), 'pointerup', 106, 0, 'mouse')
    await new Promise((r) => setTimeout(r, 0))
    expect(w.emitted('update:modelValue')).toBeUndefined()
    track().click() // guard released next tick: a later real click toggles
    expect(w.emitted('update:modelValue')).toEqual([[true]])
  })

  it('WSwitch: in RTL, dragging toward the start (left) turns it on', async () => {
    const w = mount(WSwitch, { attachTo: document.body, props: { label: 'Wi-Fi', modelValue: false }, attrs: { style: 'direction: rtl' } })
    mounted.push(w)
    track().style.direction = 'rtl'
    at(track(), 'pointerdown', 100, 0, 'mouse')
    at(track(), 'pointermove', 84, 0, 'mouse')
    at(track(), 'pointerup', 84, 0, 'mouse')
    await nextTick()
    expect(w.emitted('update:modelValue')).toEqual([[true]])
  })

  it('WSwitch: pointercancel mid-drag reverts without emitting; disabled ignores pointers', async () => {
    const w = mount(WSwitch, { attachTo: document.body, props: { label: 'Wi-Fi', modelValue: true } })
    mounted.push(w)
    at(track(), 'pointerdown', 100, 0, 'mouse')
    at(track(), 'pointermove', 80, 0, 'mouse')
    at(track(), 'pointercancel', 80, 0, 'mouse')
    await nextTick()
    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect(track().dataset.dragging).toBeUndefined()
    await w.setProps({ disabled: true })
    at(track(), 'pointerdown', 100, 0, 'mouse')
    await nextTick()
    expect(track().dataset.pressed).toBeUndefined()
  })

  it('WSwitch: haptic tick on touch toggles when `haptics` is set', async () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    const w = mount(WSwitch, { attachTo: document.body, props: { label: 'Wi-Fi', modelValue: false, haptics: true } })
    mounted.push(w)
    at(track(), 'pointerdown', 100, 0, 'touch')
    at(track(), 'pointerup', 100, 0, 'touch')
    track().click()
    expect(vibrate).toHaveBeenCalledWith(8)
  })

  it('WGlassSwitch: pointercancel mid-drag never commits; the click guard is released when no click follows', async () => {
    const w = mount(WGlassSwitch, { attachTo: document.body, props: { label: 'Glass', modelValue: false } })
    mounted.push(w)
    at(track(), 'pointerdown', 100, 0, 'mouse')
    at(track(), 'pointermove', 140, 0, 'mouse')
    at(track(), 'pointercancel', 140, 0, 'mouse')
    await nextTick()
    expect(w.emitted('update:modelValue')).toBeUndefined()
    // A real drag commits; the browser then fires no click (captured drag) …
    at(track(), 'pointerdown', 100, 0, 'mouse')
    at(track(), 'pointermove', 140, 0, 'mouse')
    at(track(), 'pointerup', 140, 0, 'mouse')
    expect(w.emitted('update:modelValue')).toEqual([[true]])
    await new Promise((r) => setTimeout(r, 0))
    // … so the user's next real click must still toggle.
    track().click()
    expect(w.emitted('update:modelValue')).toEqual([[true], [false]])
  })
})
