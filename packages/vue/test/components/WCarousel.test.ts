import { carouselArrangement } from '@wavekit/core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import WCarousel, { type CarouselItem } from '../../src/components/WCarousel/WCarousel.vue'
import { pointer } from '../helpers.ts'

const W = 600
const items: CarouselItem[] = Array.from({ length: 8 }, (_, i) => ({ key: i, label: `Place ${i + 1}`, src: `/img/${i}.png`, alt: '' }))

// jsdom has no layout: give the track a viewport and a scroll range.
const proto = HTMLElement.prototype
const saved = {
  clientWidth: Object.getOwnPropertyDescriptor(proto, 'clientWidth'),
  scrollWidth: Object.getOwnPropertyDescriptor(proto, 'scrollWidth'),
}
beforeEach(() => {
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('wk-carousel__track') ? W : 0 } })
  Object.defineProperty(proto, 'scrollWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('wk-carousel__track') ? 2000 : 0 } })
})
const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  if (saved.clientWidth) Object.defineProperty(proto, 'clientWidth', saved.clientWidth)
  if (saved.scrollWidth) Object.defineProperty(proto, 'scrollWidth', saved.scrollWidth)
})

async function mountCarousel(props: Record<string, unknown> = {}, opts: { slots?: Record<string, unknown>; dir?: 'rtl' } = {}) {
  const host = document.createElement('div')
  if (opts.dir) host.setAttribute('dir', opts.dir)
  document.body.appendChild(host)
  const w = mount(WCarousel, { attachTo: host, props: { items, label: 'Places', ...props }, slots: opts.slots as never })
  mounted.push(w)
  await nextTick()
  await nextTick()
  const track = w.find('.wk-carousel__track').element as HTMLElement
  const scrollTo = vi.fn()
  track.scrollTo = scrollTo as never
  return { w, track, scrollTo }
}
const setScroll = (track: HTMLElement, v: number) => Object.defineProperty(track, 'scrollLeft', { configurable: true, value: v, writable: true })
const slotsOf = (w: VueWrapper) => w.findAll('.wk-carousel__item').map((s) => s.element as HTMLElement)

describe('WCarousel', () => {
  it('is a labelled carousel region with a focusable scroller and labelled slides', async () => {
    const { w, track } = await mountCarousel()
    const root = w.find('section')
    expect(root.attributes('role')).toBe('region')
    expect(root.attributes('aria-roledescription')).toBe('carousel')
    expect(root.attributes('aria-label')).toBe('Places')
    expect(track.tabIndex).toBe(0)
    const slides = w.findAll('[aria-roledescription="slide"]')
    expect(slides).toHaveLength(8)
    expect(slides[0]!.attributes('role')).toBe('group')
    expect(slides[2]!.attributes('aria-label')).toBe('Place 3')
    // Decorative images, and the overlay text is not read twice.
    expect(w.find('img').attributes('alt')).toBe('')
    expect(w.find('.wk-carousel__text').attributes('aria-hidden')).toBe('true')
  })

  it('slides without a label are named "n of total"', async () => {
    const { w } = await mountCarousel({ items: [{ src: '/a.png' }, { src: '/b.png' }] })
    expect(w.findAll('.wk-carousel__item').map((s) => s.attributes('aria-label'))).toEqual(['1 of 2', '2 of 2'])
  })

  it('multi-browse masks: large first, small at the end, uniform slot size from the arrangement', async () => {
    const { w } = await mountCarousel()
    const a = carouselArrangement('multi-browse', { size: W, itemSize: 240 })
    expect(w.find('section').attributes('style')).toContain(`--_L: ${Math.round(a.large * 100) / 100}px`)
    const sizes = slotsOf(w).map((s) => parseFloat(s.style.getPropertyValue('--_s')))
    expect(sizes[0]).toBeCloseTo(a.large, 1)
    expect(sizes).toContain(a.small)
    expect(slotsOf(w)[0]!.style.getPropertyValue('--_p')).toBe('1')
  })

  it('scrolling updates the masks and emits change with the focal index', async () => {
    const { w, track } = await mountCarousel({ layout: 'hero' })
    const a = carouselArrangement('hero', { size: W })
    setScroll(track, a.step * 2)
    track.dispatchEvent(new Event('scroll'))
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    expect(w.emitted('change')?.at(-1)).toEqual([2])
    expect(parseFloat(slotsOf(w)[2]!.style.getPropertyValue('--_s'))).toBeCloseTo(a.large, 1)
    expect(parseFloat(slotsOf(w)[1]!.style.getPropertyValue('--_s'))).toBeCloseTo(a.small, 1)
  })

  it('arrow keys step one item, Home/End jump to the ends; RTL mirrors keys and scroll sign', async () => {
    const { track, scrollTo } = await mountCarousel({ layout: 'hero' })
    const a = carouselArrangement('hero', { size: W })
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: a.step }))
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }))
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 2000 - W }))
    setScroll(track, 2000 - W)
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    const back = scrollTo.mock.calls.at(-1)![0].left as number
    expect(back).toBeLessThan(2000 - W)
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }))
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 0 }))

    const r = await mountCarousel({ layout: 'hero' }, { dir: 'rtl' })
    expect(r.w.find('section').classes()).toContain('wk-carousel--rtl')
    r.track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    expect(r.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: -a.step }))
  })

  it('keys inside custom item content (e.g. a text field) are left alone', async () => {
    const { w, scrollTo } = await mountCarousel({}, { slots: { item: () => h('input', { class: 'field', 'aria-label': 'Note' }) } })
    const field = w.find('.field').element
    const e = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    field.dispatchEvent(e)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(e.defaultPrevented).toBe(false)
  })

  it('reduced motion scrolls instantly', async () => {
    const mq = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never
    try {
      const { track, scrollTo } = await mountCarousel({ layout: 'hero' })
      track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }))
    } finally {
      window.matchMedia = mq
    }
  })

  it('clickable items get a labelled stretched button that emits select; disabled items do not', async () => {
    const { w } = await mountCarousel({ clickable: true, items: [...items.slice(0, 2), { label: 'Closed', disabled: true }] })
    const actions = w.findAll('button.wk-carousel__action')
    expect(actions).toHaveLength(3)
    expect(actions[1]!.attributes('aria-label')).toBe('Place 2')
    await actions[0]!.trigger('click')
    expect(w.emitted('select')?.[0]).toEqual([items[0], 0])
    expect(actions[2]!.attributes('disabled')).toBeDefined()
  })

  it('items with href render a link; clicking a small item first brings it forward', async () => {
    const { w, scrollTo } = await mountCarousel({ items: items.map((it, i) => ({ ...it, href: `#p${i}` })) })
    const links = w.findAll('a.wk-carousel__action')
    expect(links).toHaveLength(8)
    expect(links[3]!.attributes('href')).toBe('#p3')
    const small = slotsOf(w).findIndex((s) => parseFloat(s.style.getPropertyValue('--_s')) < 100)
    expect(small).toBeGreaterThan(0)
    await links[small]!.trigger('click')
    expect(scrollTo).toHaveBeenCalled()
    expect(w.emitted('select')?.[0]?.[1]).toBe(small)
  })

  it('focusing a masked item scrolls it to the focal position', async () => {
    const { w, scrollTo } = await mountCarousel({ clickable: true })
    const small = slotsOf(w).findIndex((s) => parseFloat(s.style.getPropertyValue('--_s')) < 100)
    ;(w.findAll('button.wk-carousel__action')[small]!.element as HTMLElement).focus()
    expect(scrollTo).toHaveBeenCalled()
    scrollTo.mockClear()
    ;(w.findAll('button.wk-carousel__action')[0]!.element as HTMLElement).focus()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('controls: labelled previous/next buttons, previous disabled at the start', async () => {
    const { w, scrollTo } = await mountCarousel({ controls: true, prevLabel: 'Back', nextLabel: 'Forward' })
    const [prev, next] = w.findAll('.wk-carousel__controls button')
    expect(prev!.attributes('aria-label')).toBe('Back')
    // WButton keeps disabled controls focusable (aria-disabled).
    expect(prev!.attributes('aria-disabled')).toBe('true')
    expect(next!.attributes('aria-disabled')).toBeUndefined()
    await next!.trigger('click')
    expect(scrollTo).toHaveBeenCalled()
  })

  it('a mouse drag scrolls the track and swallows the click that follows', async () => {
    const onSelect = vi.fn()
    const { w, track } = await mountCarousel({ clickable: true, layout: 'hero', onSelect })
    setScroll(track, 0)
    const btn = w.findAll('button.wk-carousel__action')[0]!.element
    btn.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 50 }))
    btn.dispatchEvent(pointer('pointermove', { clientX: 250, clientY: 50 }))
    btn.dispatchEvent(pointer('pointermove', { clientX: 150, clientY: 50 }))
    // Follows the pointer 1:1 from the moment the drag is claimed (after the 4 px mouse slop).
    expect(track.scrollLeft).toBeGreaterThanOrEqual(140)
    expect(track.scrollLeft).toBeLessThanOrEqual(150)
    await nextTick()
    expect(w.find('section').classes()).toContain('wk-carousel--dragging')
    btn.dispatchEvent(pointer('pointerup', { clientX: 150, clientY: 50 }))
    ;(btn as HTMLElement).click()
    expect(onSelect).not.toHaveBeenCalled()
    await nextTick()
    expect(w.find('section').classes()).not.toContain('wk-carousel--dragging')
  })

  it('touch does not use the mouse drag path (native scrolling handles it)', async () => {
    const { w, track } = await mountCarousel({ layout: 'hero' })
    setScroll(track, 0)
    track.dispatchEvent(pointer('pointerdown', { clientX: 300, clientY: 50, pointerType: 'touch' }))
    track.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 50, pointerType: 'touch' }))
    expect(track.scrollLeft).toBe(0)
    expect(w.find('section').classes()).not.toContain('wk-carousel--dragging')
  })

  it('full-screen is a vertical pager without masking; ArrowDown pages', async () => {
    const { w, track, scrollTo } = await mountCarousel({ layout: 'full-screen' })
    expect(w.find('section').classes()).toContain('wk-carousel--full-screen')
    expect(slotsOf(w)[0]!.style.getPropertyValue('--_s')).toBe('')
    Object.defineProperty(track, 'clientHeight', { configurable: true, value: 400 })
    Object.defineProperty(track, 'scrollHeight', { configurable: true, value: 3200 })
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 400 }))
  })
})
