import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { WInfiniteScroll } from '../../src/index.ts'
import { FakeIO } from '../motion/fake-waapi.ts'

type Done = (s: 'ok' | 'empty' | 'error') => void
const frame = () => new Promise((r) => setTimeout(r, 32))
afterEach(() => {
  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
  FakeIO.all.length = 0
})

describe('WInfiniteScroll', () => {
  it('a page arriving after unmount does not start another load', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = mount(WInfiniteScroll)
    FakeIO.all[0]!.trigger(true)
    const { done } = (w.emitted('load') as Array<[{ done: Done }]>)[0]![0]
    const emitted = w.emitted('load')!
    w.unmount()
    done('ok') // the fetch resolves late
    await frame()
    expect(emitted).toHaveLength(1)
  })

  it('loads when the end sentinel comes into view; aria-busy and a status while loading', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = mount(WInfiniteScroll, { slots: { default: '<p>items</p>' } })
    expect(FakeIO.all[0]!.options?.rootMargin).toBe('200px')
    FakeIO.all[0]!.trigger(true)
    const { side, done } = (w.emitted('load') as Array<[{ side: string; done: Done }]>)[0]![0]
    expect(side).toBe('end')
    await nextTick()
    expect(w.attributes('aria-busy')).toBe('true')
    expect(w.find('[role="status"]').text()).toBe('Loading…')
    FakeIO.all[0]!.trigger(true) // no double load while busy
    expect(w.emitted('load')).toHaveLength(1)
    done('ok')
    await frame()
    expect(w.emitted('load')).toHaveLength(2) // still in view → loads the next page
  })

  it('empty stops loading and says so; error offers Retry', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = mount(WInfiniteScroll)
    FakeIO.all[0]!.trigger(true)
    ;(w.emitted('load')![0]![0] as { done: Done }).done('error')
    await nextTick()
    expect(w.find('[role="status"]').text()).toBe('Couldn’t load more items.')
    await w.find('.wk-infinite-scroll__button').trigger('click')
    ;(w.emitted('load')![1]![0] as { done: Done }).done('empty')
    await nextTick()
    expect(w.find('.wk-infinite-scroll__message').text()).toBe('No more items')
    FakeIO.all[0]!.trigger(true)
    expect(w.emitted('load')).toHaveLength(2)
    ;(w.vm as unknown as { reset: () => void }).reset()
    await nextTick()
    expect(w.find('.wk-infinite-scroll__message').exists()).toBe(false)
  })

  it('manual mode: a Load more button, no observer', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = mount(WInfiniteScroll, { props: { mode: 'manual', side: 'both' } })
    expect(FakeIO.all).toHaveLength(0)
    const buttons = w.findAll('.wk-infinite-scroll__button')
    expect(buttons.map((b) => b.text())).toEqual(['Load more', 'Load more'])
    await buttons[0]!.trigger('click')
    expect((w.emitted('load')![0]![0] as { side: string }).side).toBe('start')
  })

  it('`height` makes it the scroll container (and the observer root)', () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = mount(WInfiniteScroll, { props: { height: 300 } })
    expect((w.element as HTMLElement).style.blockSize).toBe('300px')
    expect(w.classes()).toContain('wk-infinite-scroll--scroller')
    expect(FakeIO.all[0]!.options?.root).toBe(w.element)
  })
})
