import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useInView } from '../../src/composables/useInView.ts'
import { FakeIO } from '../motion/fake-waapi.ts'

afterEach(() => {
  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
  FakeIO.all.length = 0
})

describe('useInView', () => {
  it('honours `amount` (a partly visible element at amount 0.5 was reported as visible)', () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    let visible!: ReturnType<typeof useInView>
    mount(defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null)
        visible = useInView(el, { amount: 0.5 })
        return () => h('div', { ref: el })
      },
    }))
    FakeIO.all[0]!.trigger(true, 0.1)
    expect(visible.value).toBe(false)
    FakeIO.all[0]!.trigger(true, 0.6)
    expect(visible.value).toBe(true)
  })

  it('re-observes when the target element changes (e.g. behind a v-if)', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const show = ref(false)
    mount(defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null)
        useInView(el)
        return () => (show.value ? h('section', { ref: el }) : h('p'))
      },
    }))
    expect(FakeIO.all).toHaveLength(0)
    show.value = true
    await nextTick()
    await nextTick()
    expect(FakeIO.all).toHaveLength(1)
    expect(FakeIO.all[0]!.els[0]!.tagName).toBe('SECTION')
  })
})
