import { createToastQueue } from '@wavekit/core'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import WSnackbarHost from '../../src/components/WSnackbar/WSnackbarHost.vue'
import { getGlobalSnackbarQueue, useSnackbar } from '../../src/composables/useSnackbar.ts'
import { pointer } from '../helpers.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

function setup(useGlobal = false) {
  const queue = useGlobal ? getGlobalSnackbarQueue() : createToastQueue()
  queue.clear()
  let api!: ReturnType<typeof useSnackbar>
  const Child = defineComponent({
    setup() {
      api = useSnackbar()
      return () => null
    },
  })
  const w = mount(() => h('div', [h(WSnackbarHost, useGlobal ? {} : { queue }), h(Child)]), {
    attachTo: document.body,
    global: { stubs: { transition: false } },
  })
  return { w, queue, api: () => api }
}

describe('WSnackbarHost', () => {
  it('keeps both live regions in the DOM before any message', () => {
    setup()
    expect(document.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull()
    expect(document.querySelector('[role="alert"][aria-live="assertive"]')).not.toBeNull()
  })

  it('useSnackbar anywhere in the app (global queue) shows messages in the polite region and auto-dismisses', async () => {
    const { api } = setup(true)
    api().show('Message archived')
    await nextTick()
    expect(document.querySelector('[role="status"] .wk-snackbar')?.textContent).toContain('Message archived')
    expect(api().currentRef.value?.message).toBe('Message archived')
    vi.advanceTimersByTime(4000)
    await nextTick()
    expect(api().currentRef.value).toBeNull() // (the element itself leaves via its exit transition)
  })

  it('assertive messages go to the alert region', async () => {
    const { queue } = setup()
    queue.show({ message: 'Upload failed', politeness: 'assertive' })
    await nextTick()
    expect(document.querySelector('[role="alert"] .wk-snackbar--error')?.textContent).toContain('Upload failed')
  })

  it('action button runs the callback', async () => {
    const { queue } = setup()
    const onAction = vi.fn()
    queue.show({ message: 'Deleted', action: 'Undo', onAction })
    await nextTick()
    ;(document.querySelector('.wk-snackbar__action') as HTMLElement).click()
    expect(onAction).toHaveBeenCalled()
  })

  it('hover and focus pause the timer', async () => {
    const { queue } = setup()
    queue.show('Hi')
    await nextTick()
    const el = document.querySelector('.wk-snackbar')!
    el.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    vi.advanceTimersByTime(10_000)
    expect(queue.current).not.toBeNull()
    el.dispatchEvent(pointer('pointerleave', { bubbles: false }))
    vi.advanceTimersByTime(4000)
    expect(queue.current).toBeNull()
  })

  it('swipe beyond the threshold dismisses; a short drag springs back', async () => {
    const { queue } = setup()
    const onDismiss = vi.fn()
    queue.show({ message: 'Swipe me', onDismiss })
    await nextTick()
    const el = document.querySelector<HTMLElement>('.wk-snackbar')!
    el.dispatchEvent(pointer('pointerdown', { clientX: 100, clientY: 10 }))
    el.dispatchEvent(pointer('pointermove', { clientX: 120, clientY: 10 }))
    el.dispatchEvent(pointer('pointerup', { clientX: 120, clientY: 10 }))
    await nextTick()
    expect(queue.current).not.toBeNull()
    el.dispatchEvent(pointer('pointerdown', { clientX: 100, clientY: 10 }))
    el.dispatchEvent(pointer('pointermove', { clientX: 150, clientY: 10 }))
    el.dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 10 }))
    el.dispatchEvent(pointer('pointerup', { clientX: 300, clientY: 10 }))
    expect(onDismiss).toHaveBeenCalledWith('swipe')
  })

  it('persistent messages get a close button', async () => {
    const { queue } = setup()
    queue.show({ message: 'Offline', duration: 0 })
    await nextTick()
    const close = document.querySelector<HTMLElement>('.wk-snackbar__close')!
    expect(close.getAttribute('aria-label')).toBe('Dismiss')
    close.click()
    expect(queue.current).toBeNull()
  })
})
