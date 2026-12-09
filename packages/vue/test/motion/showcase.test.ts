import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WNumberFlow from '../../src/components/WNumberFlow/WNumberFlow.vue'
import WScrollProgress from '../../src/components/WScrollProgress/WScrollProgress.vue'
import WStackCards from '../../src/components/WStackCards/WStackCards.vue'
import WTextReveal from '../../src/components/WTextReveal/WTextReveal.vue'
import { useScrollProgress } from '../../src/composables/useScrollProgress.ts'
import { FakeIO } from './fake-waapi.ts'

const mounted: VueWrapper[] = []
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
  FakeIO.all = []
})
const m = ((c: Parameters<typeof mount>[0], o: Parameters<typeof mount>[1] = {}) => {
  const w = mount(c, { attachTo: document.body, ...o })
  mounted.push(w)
  return w
}) as typeof mount

describe('WNumberFlow', () => {
  const strips = (w: VueWrapper) => w.findAll('.wk-number-flow__strip').map((s) => s.attributes('style'))

  it('reads the formatted value once; visual digits are hidden and positioned by digit', () => {
    const w = m(WNumberFlow, { props: { value: 1234.5, locales: 'en-US', format: { style: 'currency', currency: 'USD' } } })
    expect(w.find('.wk-visually-hidden').text()).toBe('$1,234.50')
    expect(w.find('.wk-number-flow__parts').attributes('aria-hidden')).toBe('true')
    expect(w.findAll('.wk-number-flow__digit')).toHaveLength(6)
    expect(strips(w)[0]).toContain('translateY(-5%)') // "1"
    expect(w.findAll('.wk-number-flow__symbol').map((s) => s.text())).toEqual(['$', ',', '.'])
  })

  it('counting up 19 → 20: the units digit rolls forward through the second copy', async () => {
    const w = m(WNumberFlow, { props: { value: 19, locales: 'en-US' } })
    await w.setProps({ value: 20 })
    await nextTick()
    await nextTick()
    expect(strips(w)[1]).toContain('translateY(-50%)') // position 10 = "0" in the second copy
    expect(strips(w)[0]).toContain('translateY(-10%)') // "2"
    expect(w.classes()).toContain('wk-number-flow--up')
  })

  it('counting down 20 → 19 rolls backward from the second copy', async () => {
    const w = m(WNumberFlow, { props: { value: 20, locales: 'en-US' } })
    await w.setProps({ value: 19 })
    await nextTick()
    await nextTick()
    expect(strips(w)[1]).toContain('translateY(-45%)') // 9
    expect(w.classes()).toContain('wk-number-flow--down')
  })

  it('adds digits by place value (999 → 1,000 keeps the units digit element)', async () => {
    const w = m(WNumberFlow, { props: { value: 999, locales: 'en-US' } })
    const unitsBefore = w.findAll('.wk-number-flow__digit').at(-1)!.element
    await w.setProps({ value: 1000 })
    await nextTick()
    expect(w.findAll('.wk-number-flow__digit')).toHaveLength(4)
    expect(w.findAll('.wk-number-flow__digit').at(-1)!.element).toBe(unitsBefore)
  })

  it('uses the locale numbering system', () => {
    const w = m(WNumberFlow, { props: { value: 7, locales: 'fa-IR' } })
    expect(w.find('.wk-number-flow__cell').text()).toBe('۰')
    expect(w.find('.wk-visually-hidden').text()).toBe('۷')
  })
})

describe('WTextReveal', () => {
  it('keeps one readable copy for assistive tech and splits the visual text', () => {
    const w = m(WTextReveal, { props: { text: 'Motion with meaning', trigger: 'mount' } })
    expect(w.element.tagName).toBe('P')
    expect(w.find('.wk-visually-hidden').text()).toBe('Motion with meaning')
    expect(w.find('.wk-text-reveal__visual').attributes('aria-hidden')).toBe('true')
    expect(w.findAll('.wk-text-reveal__unit').map((u) => u.attributes('style'))).toEqual(['--i: 0;', '--i: 1;', '--i: 2;'])
  })

  it('char mode indexes graphemes across words and caps the total stagger', () => {
    const text = 'ab cd'
    const w = m(WTextReveal, { props: { text, by: 'char', trigger: 'mount' } })
    expect(w.findAll('.wk-text-reveal__unit').map((u) => u.text())).toEqual(['a', 'b', 'c', 'd'])
    expect(w.findAll('.wk-text-reveal__unit')[2]!.attributes('style')).toBe('--i: 2;')
    const long = m(WTextReveal, { props: { text: 'x '.repeat(200).trim(), stagger: 60, trigger: 'mount' } })
    expect(long.attributes('style')).toContain('--_each: 6ms') // 1200 / 200
  })

  it('in-view trigger waits for the observer', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = m(WTextReveal, { props: { text: 'Hello there', effect: 'mask' } })
    await nextTick()
    expect(w.classes()).not.toContain('wk-text-reveal--in')
    FakeIO.all[0]!.trigger(true)
    await nextTick()
    expect(w.classes()).toEqual(expect.arrayContaining(['wk-text-reveal--in', 'wk-text-reveal--mask']))
  })
})

describe('WStackCards', () => {
  it('wraps each card and writes depth from how far later cards have stuck', async () => {
    const w = m(
      defineComponent({
        setup: () => () =>
          h(WStackCards, { top: 0, offset: 10 }, () => [1, 2, 3].map((i) => h('article', { key: i, class: 'card' }, `Card ${i}`))),
      }),
    )
    const items = w.findAll('.wk-stack-cards__item')
    expect(items).toHaveLength(3)
    expect(items[1]!.attributes('style')).toContain('--i: 1')
    // card 2 stuck (at its sticky top 10); card 3 half-way (150 px above its sticky top 20, range 300)
    const tops = [0, 10, 170]
    items.forEach((it, i) => {
      ;(it.element as HTMLElement).getBoundingClientRect = () => ({ top: tops[i]!, height: 300 }) as DOMRect
    })
    window.dispatchEvent(new Event('scroll'))
    await frame()
    const depth = (i: number) => (items[i]!.element as HTMLElement).style.getPropertyValue('--_depth')
    expect([depth(0), depth(1), depth(2)]).toEqual(['1.500', '0.500', '0.000'])
  })
})

describe('scroll progress', () => {
  it('useScrollProgress tracks a container', async () => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    Object.defineProperties(box, { scrollHeight: { value: 2000 }, clientHeight: { value: 500 } })
    let p!: { value: number }
    m(defineComponent({ setup: () => ((p = useScrollProgress({ container: box })), () => h('div')) }))
    box.scrollTop = 750
    box.dispatchEvent(new Event('scroll'))
    await frame()
    expect(p.value).toBe(0.5)
  })

  it('WScrollProgress uses the JS fallback for containers and is hidden from AT', async () => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    Object.defineProperties(box, { scrollHeight: { value: 1000 }, clientHeight: { value: 500 } })
    const w = m(WScrollProgress, { props: { container: box } })
    expect(w.attributes('aria-hidden')).toBe('true')
    box.scrollTop = 125
    box.dispatchEvent(new Event('scroll'))
    await frame()
    await nextTick()
    expect(w.find('.wk-scroll-progress__bar').attributes('style')).toContain('scaleX(0.25)')
  })

  it('WScrollProgress follows a container that arrives after setup (template ref: null first)', async () => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    Object.defineProperties(box, { scrollHeight: { value: 1000 }, clientHeight: { value: 500 } })
    const container = ref<HTMLElement | null>(null)
    const w = m(defineComponent({ setup: () => () => h(WScrollProgress, { container: container.value }) }))
    container.value = box
    await nextTick()
    // Not the page timeline: the native class must be gone once a container is known.
    expect(w.find('.wk-scroll-progress').classes()).not.toContain('wk-scroll-progress--native')
    box.scrollTop = 250
    box.dispatchEvent(new Event('scroll'))
    await frame()
    await nextTick()
    expect(w.find('.wk-scroll-progress__bar').attributes('style')).toContain('scaleX(0.5)')
  })

  it('WScrollProgress server-renders the JS fallback (browser support is decided after mount)', async () => {
    const { renderToString } = await import('@vue/server-renderer')
    const { createSSRApp } = await import('vue')
    const html = await renderToString(createSSRApp({ render: () => h(WScrollProgress) }))
    expect(html).not.toContain('wk-scroll-progress--native')
  })
})
