import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createToastQueue, type ToastOptions } from '@wavekit/core'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WSnackbar from '../../src/components/WSnackbar/WSnackbar.vue'
import WSnackbarHost from '../../src/components/WSnackbar/WSnackbarHost.vue'
import WSnackbarQueue from '../../src/components/WSnackbar/WSnackbarQueue.vue'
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

  it('hovering the spot keeps pausing the next message (the removed element fired no pointerleave)', async () => {
    const { queue } = setup()
    queue.show('one')
    queue.show('two')
    await nextTick()
    document.querySelector('.wk-snackbar')!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    queue.dismiss() // e.g. its close button: "one" leaves while the mouse is still there
    await nextTick()
    expect(queue.paused).toBe(false) // the old element's hover hold was released
    document.querySelector('.wk-snackbar')!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    vi.advanceTimersByTime(10_000)
    expect(queue.current?.message).toBe('two') // and the new element's hover pauses it
  })

  it('using the action (focus inside, then removed) does not leave the next message unpausable', async () => {
    const { queue } = setup()
    queue.show({ message: 'Deleted', action: 'Undo' })
    queue.show('Restored')
    await nextTick()
    const action = document.querySelector<HTMLElement>('.wk-snackbar__action')!
    action.focus()
    expect(queue.paused).toBe(true)
    action.click() // removes the focused button — no focusout
    await nextTick()
    expect(queue.current?.message).toBe('Restored')
    expect(queue.paused).toBe(false)
    vi.advanceTimersByTime(4000)
    expect(queue.current).toBeNull() // times out normally
  })

  it('moving focus between buttons inside the message keeps it paused', async () => {
    const { queue } = setup()
    queue.show({ message: 'Offline', action: 'Retry', closable: true, duration: 1000 })
    await nextTick()
    const [action, close] = [...document.querySelectorAll<HTMLElement>('.wk-snackbar button')]
    action!.focus()
    close!.focus()
    expect(queue.paused).toBe(true)
  })

  it('a message promoted while the tab is hidden waits for the tab to come back', async () => {
    const { queue } = setup()
    queue.show('one')
    queue.show('two')
    await nextTick()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    queue.dismiss()
    vi.advanceTimersByTime(60_000)
    expect(queue.current?.message).toBe('two')
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(4000)
    expect(queue.current).toBeNull()
    hidden.mockRestore()
  })

  it('unmounting while hovered releases its holds (a shared queue keeps running)', async () => {
    const { w, queue } = setup()
    queue.show('Hi')
    await nextTick()
    document.querySelector('.wk-snackbar')!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    expect(queue.paused).toBe(true)
    w.unmount()
    expect(queue.paused).toBe(false)
  })
})

describe('WSnackbarHost — shared queue', () => {
  it("two hosts on one queue don't release each other's holds", async () => {
    const queue = createToastQueue()
    const w = mount(() => h('div', [h(WSnackbarHost, { queue }), h(WSnackbarHost, { queue })]), { attachTo: document.body, global: { stubs: { transition: false } } })
    queue.show('Hi')
    await nextTick()
    const [a, b] = [...document.querySelectorAll('.wk-snackbar')]
    a!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    b!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    b!.dispatchEvent(pointer('pointerleave', { bubbles: false }))
    expect(queue.paused).toBe(true) // still hovered in the first host
    a!.dispatchEvent(pointer('pointerleave', { bubbles: false }))
    expect(queue.paused).toBe(false)
    w.unmount()
  })
})

describe('WSnackbarQueue', () => {
  // Transition is real in this file: a leaving message stays in the DOM during its exit, so
  // queries skip `.wk-snackbar-leave-active`.
  function mountQueue(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
    const messages = ref<Array<string | ToastOptions>>([])
    const events: unknown[][] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(
            WSnackbarQueue,
            {
              modelValue: messages.value,
              'onUpdate:modelValue': (v: unknown) => (messages.value = v as Array<string | ToastOptions>),
              onDismiss: (t: { message: string }, r: string) => events.push(['dismiss', t.message, r]),
              onAction: (t: { message: string }) => events.push(['action', t.message]),
              ...props,
            },
            slots,
          ),
      }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    return { w, messages, events, text: () => document.querySelector('.wk-snackbar:not(.wk-snackbar-leave-active) .wk-snackbar__message')?.textContent ?? null }
  }

  it('the v-model array is an inbox: items are taken out and shown one at a time, in order', async () => {
    const { messages, text, events } = mountQueue({ totalVisible: 1 })
    messages.value.push('Saved', { message: 'Deleted', action: 'Undo' })
    await nextTick()
    await nextTick()
    expect(messages.value).toEqual([]) // emptied
    expect(text()).toBe('Saved')
    vi.advanceTimersByTime(4000)
    await nextTick()
    expect(text()).toBe('Deleted')
    ;(document.querySelector('.wk-snackbar:not(.wk-snackbar-leave-active) .wk-snackbar__action') as HTMLElement).click()
    await nextTick()
    expect(text()).toBeNull()
    expect(events).toEqual([
      ['dismiss', 'Saved', 'timeout'],
      ['action', 'Deleted'],
      ['dismiss', 'Deleted', 'action'],
    ])
    // the same text can be pushed again once it has gone
    messages.value.push('Saved')
    await nextTick()
    await nextTick()
    expect(text()).toBe('Saved')
  })

  it('reads items passed initially; caller callbacks still run; `closable` default; options', async () => {
    const onAction = vi.fn()
    const messages = ref<Array<string | ToastOptions>>(['Hello', { message: 'Retry?', action: 'Retry', onAction }])
    mount(
      defineComponent({
        setup: () => () => h(WSnackbarQueue, { modelValue: messages.value, 'onUpdate:modelValue': (v: unknown) => (messages.value = v as Array<string | ToastOptions>), closable: true, duration: 1000, totalVisible: 1 }),
      }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    await nextTick()
    expect(messages.value).toEqual([])
    expect(document.querySelector('.wk-snackbar__close')).not.toBeNull() // closable default applied
    vi.advanceTimersByTime(1000) // custom duration
    await nextTick()
    expect(document.querySelector('.wk-snackbar:not(.wk-snackbar-leave-active) .wk-snackbar__message')?.textContent).toBe('Retry?')
    ;(document.querySelector('.wk-snackbar:not(.wk-snackbar-leave-active) .wk-snackbar__action') as HTMLElement).click()
    expect(onAction).toHaveBeenCalledOnce()
  })

  it('scoped to itself (not the global useSnackbar queue); slot; expose; unmount drops the rest silently', async () => {
    getGlobalSnackbarQueue().clear()
    const { w, messages, events } = mountQueue({ totalVisible: 1 }, { default: ({ toast }: { toast: { message: string } }) => h('b', { class: 'mine' }, toast.message.toUpperCase()) })
    messages.value.push('a', 'b')
    await nextTick()
    await nextTick()
    expect(getGlobalSnackbarQueue().current).toBeNull()
    expect(document.querySelector('.wk-snackbar:not(.wk-snackbar-leave-active) .mine')?.textContent).toBe('A')
    const api = w.findComponent(WSnackbarQueue).vm as unknown as { dismiss: () => void; queue: { pending: readonly unknown[] } }
    expect(api.queue.pending).toHaveLength(1)
    api.dismiss()
    await nextTick()
    expect(document.querySelector('.wk-snackbar:not(.wk-snackbar-leave-active) .mine')?.textContent).toBe('B')
    const before = events.length
    w.unmount()
    expect(events.length).toBe(before) // no emits from an unmounted component
  })
})

describe('WSnackbarQueue: the multi-instance stack (always queued)', () => {
  function mountStack(props: Record<string, unknown> = {}) {
    const messages = ref<Array<string | ToastOptions>>([])
    const events: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WSnackbarQueue, {
            modelValue: messages.value,
            'onUpdate:modelValue': (v: unknown) => (messages.value = v as Array<string | ToastOptions>),
            onDismiss: (t: { message: string }, r: string) => events.push(`${t.message}:${r}`),
            ...props,
          }),
      }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    const shown = () => [...document.querySelectorAll<HTMLElement>('.wk-snackbar:not(.wk-snackbar-leave-active)')].sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((e) => e.querySelector('.wk-snackbar__message')!.textContent)
    return { w, messages, events, shown }
  }

  it('shows up to totalVisible (3) at once, oldest first; the rest wait — nothing is replaced', async () => {
    const { messages, shown, events } = mountStack()
    messages.value.push('a', 'b', 'c', 'd')
    await nextTick()
    await nextTick()
    expect(shown()).toEqual(['a', 'b', 'c'])
    vi.advanceTimersByTime(4000) // a, b, c were shown together: their clocks end together
    await nextTick()
    expect(shown()).toEqual(['d'])
    expect(events).toEqual(['a:timeout', 'b:timeout', 'c:timeout'])
  })

  it('closing one lets the next in; each keeps its own clock', async () => {
    const { messages, shown } = mountStack({ totalVisible: 2, duration: 1000 })
    messages.value.push('a')
    await nextTick()
    vi.advanceTimersByTime(600)
    messages.value.push('b', 'c')
    await nextTick()
    await nextTick()
    expect(shown()).toEqual(['a', 'b'])
    vi.advanceTimersByTime(400) // a's time is up, b has 600 ms left
    await nextTick()
    expect(shown()).toEqual(['b', 'c'])
  })

  it('a hover on any message holds every clock (the stack does not shift under the pointer)', async () => {
    const { messages, shown } = mountStack({ duration: 1000 })
    messages.value.push('a', 'b')
    await nextTick()
    await nextTick()
    const second = document.querySelectorAll<HTMLElement>('.wk-snackbar')[1]!
    second.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(shown()).toEqual(['a', 'b'])
    second.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(shown()).toEqual([])
  })

  it('a hovered message that goes away releases its hold; the regions announce each new one alone', async () => {
    const { w, messages, shown } = mountStack({ duration: 1000 })
    messages.value.push('a', 'b')
    await nextTick()
    await nextTick()
    expect(document.querySelector('[role="status"]')!.getAttribute('aria-atomic')).toBe('false')
    const first = document.querySelector<HTMLElement>('.wk-snackbar')!
    first.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    const api = w.findComponent(WSnackbarQueue).vm as unknown as { dismiss: () => void; queue: { paused: boolean } }
    expect(api.queue.paused).toBe(true)
    api.dismiss() // the hovered one goes (no pointerleave will ever come)
    await nextTick()
    expect(api.queue.paused).toBe(false)
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(shown()).toEqual([])
  })

  it('newest nearest the edge: a flex column (reversed at the top), `gap` between', async () => {
    const { messages } = mountStack({ gap: 12, position: 'top' })
    messages.value.push('a', 'b')
    await nextTick()
    await nextTick()
    const host = document.querySelector<HTMLElement>('.wk-snackbar-host')!
    expect(host.classList).toContain('wk-snackbar-host--top')
    expect(host.style.getPropertyValue('--_gap')).toBe('12px')
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/snackbar-host.css'), 'utf8')
    expect(css).toMatch(/\.wk-snackbar-host \{[^}]*display: flex;[^}]*flex-direction: column;[^}]*gap: var\(--_gap, 8px\);/)
    expect(css).toMatch(/\.wk-snackbar-host--top \{[^}]*flex-direction: column-reverse;/)
  })
})

describe('WSnackbar: the simple snackbar (instant or queued)', () => {
  function mountBars(bars: Array<Record<string, unknown>>) {
    getGlobalSnackbarQueue().clear()
    const open = bars.map(() => ref(false))
    const events: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(
            'div',
            bars.map((p, i) =>
              h(WSnackbar, {
                ...p,
                modelValue: open[i]!.value,
                'onUpdate:modelValue': (v: boolean) => (open[i]!.value = v),
                onDismiss: (r: string) => events.push(`${p.text}:${r}`),
                onAction: () => events.push(`${p.text}:clicked`),
              }),
            ),
          ),
      }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    const shown = () => [...document.querySelectorAll('.wk-snackbar:not(.wk-snackbar-leave-active) .wk-snackbar__message')].map((e) => e.textContent)
    return { w, open, events, shown }
  }

  it('v-model opens it; it closes itself on timeout (v-model back to false) and says why', async () => {
    const { open, events, shown } = mountBars([{ text: 'Saved' }])
    open[0]!.value = true
    await nextTick()
    await nextTick()
    expect(shown()).toEqual(['Saved'])
    vi.advanceTimersByTime(4000)
    await nextTick()
    expect(shown()).toEqual([])
    expect(open[0]!.value).toBe(false)
    expect(events).toEqual(['Saved:timeout'])
  })

  it("instant (default): opening one replaces the one on screen ('replaced')", async () => {
    const { open, events, shown } = mountBars([{ text: 'One' }, { text: 'Two' }])
    open[0]!.value = true
    await nextTick()
    open[1]!.value = true
    await nextTick()
    await nextTick()
    expect(shown()).toEqual(['Two'])
    expect(open[0]!.value).toBe(false)
    expect(events).toEqual(['One:replaced'])
  })

  it('queue: waits for the one on screen to go, then shows (both stay open meanwhile)', async () => {
    const { open, shown } = mountBars([{ text: 'One', mode: 'queue' }, { text: 'Two', mode: 'queue' }])
    open[0]!.value = true
    await nextTick()
    open[1]!.value = true
    await nextTick()
    await nextTick()
    expect(shown()).toEqual(['One'])
    expect(open[1]!.value).toBe(true) // waiting its turn
    vi.advanceTimersByTime(4000)
    await nextTick()
    expect(shown()).toEqual(['Two'])
  })

  it('setting v-model to false closes it, or takes it out of the line, without a dismiss event', async () => {
    const { open, events, shown } = mountBars([{ text: 'One', mode: 'queue' }, { text: 'Two', mode: 'queue' }])
    open[0]!.value = true
    open[1]!.value = true
    await nextTick()
    open[1]!.value = false // still waiting: leaves the line
    await nextTick()
    open[0]!.value = false
    await nextTick()
    await nextTick()
    expect(shown()).toEqual([])
    expect(getGlobalSnackbarQueue().pending).toHaveLength(0)
    expect(events).toEqual([])
  })

  it('shares the slot with useSnackbar messages: a host never renders it, and it waits / replaces like one', async () => {
    const { open, shown } = mountBars([{ text: 'Mine', mode: 'queue' }])
    mount(WSnackbarHost, { attachTo: document.body, global: { stubs: { transition: false } } })
    getGlobalSnackbarQueue().show('From the app')
    open[0]!.value = true
    await nextTick()
    await nextTick()
    expect(shown()).toEqual(['From the app'])
    vi.advanceTimersByTime(4000)
    await nextTick()
    expect(shown()).toEqual(['Mine']) // once — the host skipped it
  })

  it('action, live text, two identical snackbars are never merged, unmount lets go silently', async () => {
    const { w, open, events, shown } = mountBars([{ text: 'Same', action: 'Undo', mode: 'queue' }, { text: 'Same', mode: 'queue' }])
    open[0]!.value = true
    open[1]!.value = true
    await nextTick()
    await nextTick()
    ;(document.querySelector('.wk-snackbar__action') as HTMLElement).click()
    await nextTick()
    await nextTick()
    expect(events).toEqual(['Same:clicked', 'Same:action'])
    expect(open[0]!.value).toBe(false)
    expect(shown()).toEqual(['Same']) // the second one, not merged into the first
    w.unmount()
    expect(getGlobalSnackbarQueue().current).toBeNull()
    expect(events).toHaveLength(2)
  })
})


describe('WSnackbarHost: writing direction', () => {
  it('teleported to <body>, it keeps the direction of where it is declared', async () => {
    const queue = createToastQueue()
    const w = mount(
      defineComponent({ setup: () => () => h('div', { dir: 'rtl' }, [h(WSnackbarHost, { queue })]) }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    await nextTick()
    queue.show('سلام')
    await nextTick()
    const host = document.querySelector<HTMLElement>('.wk-snackbar-host')!
    expect(host.parentElement).toBe(document.body)
    expect(host.getAttribute('dir')).toBe('rtl')
    w.unmount()
  })
})
