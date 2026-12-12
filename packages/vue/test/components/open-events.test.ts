/**
 * `opened` / `closed` (after the motion) and `teleport` on the overlays that were missing them:
 * WFabMenu and WSearch, plus the `motionSettled` helper behind WFabMenu.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WFabMenu from '../../src/components/WFabMenu/WFabMenu.vue'
import WSearch from '../../src/components/WSearch/WSearch.vue'
import { motionSettled } from '../../src/utils/motion.ts'
import { setViewport } from '../helpers.ts'

const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

/** A fake running animation whose end the test controls. */
function fakeAnimation(endTime = 300) {
  let finish!: () => void
  const finished = new Promise<void>((r) => (finish = r))
  return { anim: { finished, effect: { getComputedTiming: () => ({ endTime }) } } as unknown as Animation, finish }
}

describe('motionSettled', () => {
  it('resolves at once without the Web Animations API or without an element', async () => {
    await expect(motionSettled(null)).resolves.toBeUndefined()
    const el = document.createElement('div')
    await expect(motionSettled(el)).resolves.toBeUndefined() // jsdom: no getAnimations
  })

  it('waits for finite animations, ignores endless ones, and treats a cancel as an end', async () => {
    const el = document.createElement('div')
    const a = fakeAnimation()
    const endless = fakeAnimation(Infinity)
    let reject!: (e: unknown) => void
    const cancelled = { finished: new Promise((_, r) => (reject = r)), effect: { getComputedTiming: () => ({ endTime: 200 }) } } as unknown as Animation
    ;(el as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [a.anim, endless.anim, cancelled]
    let done = false
    const p = motionSettled(el).then(() => (done = true))
    await flush()
    expect(done).toBe(false)
    reject(new DOMException('cancelled', 'AbortError'))
    await flush()
    expect(done).toBe(false)
    a.finish()
    await p
    expect(done).toBe(true) // the endless one never finished, and was not waited for
  })
})

describe('WFabMenu opened / closed', () => {
  function setup() {
    const open = ref(false)
    const events: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WFabMenu, {
            items: [{ value: 'a', label: 'A' }],
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            onOpened: () => events.push('opened'),
            onClosed: () => events.push('closed'),
          }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    return { w, open, events, list: () => document.querySelector('.wk-fab-menu__list')! }
  }

  it('fires once per change (at once when nothing moves)', async () => {
    const { w, events } = setup()
    await w.find('.wk-fab').trigger('click')
    await flush()
    expect(events).toEqual(['opened'])
    await w.find('.wk-fab').trigger('click')
    await flush()
    expect(events).toEqual(['opened', 'closed'])
  })

  it('waits for the stagger, and a change during the motion supersedes the pending event', async () => {
    const { open, events, list } = setup()
    const first = fakeAnimation()
    const second = fakeAnimation()
    const anims = [first, second]
    ;(list() as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [anims.shift()!.anim]
    open.value = true
    await flush()
    expect(events).toEqual([]) // still springing out
    open.value = false // closed mid-motion
    await flush()
    first.finish()
    await flush()
    expect(events).toEqual([]) // the stale `opened` is dropped
    second.finish()
    await flush()
    expect(events).toEqual(['closed'])
  })
})

describe('WSearch opened / closed / teleport', () => {
  beforeEach(() => setViewport(1280))
  /** Real (unstubbed) transitions end on a frame timer in jsdom. */
  const settle = async () => {
    await flush()
    await new Promise((r) => setTimeout(r, 60))
  }

  function setup(props: Record<string, unknown> = {}) {
    const open = ref(false)
    const events: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h('div', { id: 'host' }, [
            h(WSearch, {
              suggestions: ['Berlin', 'Bern'],
              open: open.value,
              'onUpdate:open': (v: boolean) => (open.value = v),
              onOpened: () => events.push('opened'),
              onClosed: () => events.push('closed'),
              ...props,
            }),
          ]),
      }),
      { attachTo: document.body, global: { stubs: { transition: false } } },
    )
    mounted.push(w)
    return { w, open, events }
  }

  it('docked: the suggestions panel reports opened and closed', async () => {
    const { open, events } = setup()
    open.value = true
    await settle()
    expect(document.querySelector('[role="listbox"]')).not.toBeNull()
    expect(events).toEqual(['opened'])
    open.value = false
    await settle()
    expect(events).toEqual(['opened', 'closed'])
  })

  it('full screen: the view reports opened and closed (after its spring duration)', async () => {
    const { open, events } = setup({ view: 'fullscreen' })
    open.value = true
    await flush()
    expect(document.querySelector('.wk-search__view')).not.toBeNull()
    expect(events).toEqual([]) // still opening
    await new Promise((r) => setTimeout(r, 1000)) // the full-screen spring settles in under a second
    expect(events).toEqual(['opened'])
    open.value = false
    await flush()
    await new Promise((r) => setTimeout(r, 300))
    expect(events).toEqual(['opened', 'closed'])
  })

  it('teleports to body by default; `teleport: false` renders the panel in place', async () => {
    const a = setup()
    a.open.value = true
    await flush()
    expect(document.querySelector('#host [role="listbox"]')).toBeNull()
    expect(document.querySelector('body > * [role="listbox"]')).not.toBeNull()
    mounted.splice(0).forEach((w) => w.unmount())
    document.body.innerHTML = ''

    const b = setup({ teleport: false })
    b.open.value = true
    await flush()
    expect(document.querySelector('#host [role="listbox"]')).not.toBeNull()
  })

  it('full screen with `teleport: false` keeps the view in place', async () => {
    const { open } = setup({ view: 'fullscreen', teleport: false })
    open.value = true
    await flush()
    expect(document.querySelector('#host .wk-search__view')).not.toBeNull()
  })
})
