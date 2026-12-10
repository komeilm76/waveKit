import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { WTimeline } from '../../src/index.ts'

const items = [
  { title: 'Ordered', time: '09:12', state: 'done' as const },
  { title: 'Shipped', time: '14:30', state: 'active' as const, text: 'Left the warehouse' },
  { title: 'Delivered', state: 'pending' as const },
]

describe('WTimeline', () => {
  it('an ordered list; states on items, aria-current on the active one, a dashed connector into pending', () => {
    const w = mount(WTimeline, { props: { items } })
    expect(w.find('ol').exists()).toBe(true)
    const lis = w.findAll('li')
    expect(lis[0]!.classes()).toContain('wk-timeline__item--done')
    expect(lis[1]!.attributes('aria-current')).toBe('step')
    expect(lis[1]!.find('.wk-timeline__connector').classes()).toContain('wk-timeline__connector--pending')
    expect(lis[2]!.find('.wk-timeline__connector').exists()).toBe(false)
    expect(lis[0]!.find('.wk-timeline__axis').attributes('aria-hidden')).toBe('true')
    expect(lis[1]!.text()).toContain('Left the warehouse')
  })

  it('alternate puts the time in the opposite column; horizontal and slots', () => {
    const w = mount(WTimeline, { props: { items, align: 'alternate' } })
    expect(w.find('.wk-timeline__opposite').text()).toBe('09:12')
    // The content keeps an --inline copy for the stacked (narrow) layout, where the opposite column is hidden.
    expect(w.find('.wk-timeline__content .wk-timeline__time').classes()).toContain('wk-timeline__time--inline')
    expect(w.find('.wk-timeline-host').classes()).toContain('wk-timeline-host--alternate')
    const s = mount(WTimeline, { props: { items } })
    expect(s.find('.wk-timeline__content .wk-timeline__time').classes()).not.toContain('wk-timeline__time--inline')
    const h = mount(WTimeline, { props: { items, horizontal: true }, slots: { item: '<template #item="{ item, index }"><b>{{ index }}:{{ item.title }}</b></template>' } })
    expect(h.find('.wk-timeline').classes()).toContain('wk-timeline--horizontal')
    expect(h.find('b').text()).toBe('0:Ordered')
  })

  it('horizontal scrolls only the row to bring the active step into view (not the page)', async () => {
    const proto = HTMLElement.prototype
    const sw = vi.spyOn(proto, 'scrollWidth', 'get').mockReturnValue(800)
    const cw = vi.spyOn(proto, 'clientWidth', 'get').mockReturnValue(280)
    const rect = vi.spyOn(proto, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('wk-timeline-host')) return DOMRect.fromRect({ x: 40, y: 0, width: 280, height: 100 })
      const i = [...(this.parentElement?.children ?? [])].indexOf(this)
      return DOMRect.fromRect({ x: 40 + i * 160, y: 0, width: 160, height: 100 })
    })
    const scrollBy = vi.fn()
    ;(proto as unknown as { scrollBy: unknown }).scrollBy = scrollBy
    const w = mount(WTimeline, { props: { items, horizontal: true }, attachTo: document.body })
    // active = item 1 (centre 40 + 160 + 80 = 280) → host centre 180 → +100
    expect(scrollBy).toHaveBeenCalledWith({ left: 100, behavior: 'auto' })
    scrollBy.mockClear()
    await w.setProps({ items: items.map((it, i) => ({ ...it, state: i === 2 ? 'active' : 'done' })) })
    await nextTick()
    expect(scrollBy).toHaveBeenCalledWith({ left: 260, behavior: 'smooth' })
    // Vertical timelines never scroll anything.
    scrollBy.mockClear()
    mount(WTimeline, { props: { items }, attachTo: document.body })
    expect(scrollBy).not.toHaveBeenCalled()
    w.unmount()
    sw.mockRestore(); cw.mockRestore(); rect.mockRestore()
    delete (proto as unknown as { scrollBy?: unknown }).scrollBy
  })

  it('an overflowing horizontal row is a tab stop (nothing inside is focusable); otherwise it is not', async () => {
    const proto = HTMLElement.prototype
    let sw = 800
    const swSpy = vi.spyOn(proto, 'scrollWidth', 'get').mockImplementation(() => sw)
    const cwSpy = vi.spyOn(proto, 'clientWidth', 'get').mockReturnValue(280)
    const w = mount(WTimeline, { props: { items, horizontal: true }, attachTo: document.body })
    const host = () => w.find('.wk-timeline-host').element as HTMLElement
    await nextTick()
    expect(host().getAttribute('tabindex')).toBe('0')
    sw = 280 // it fits now
    await w.setProps({ items: items.slice(0, 2) })
    await nextTick()
    await nextTick()
    expect(host().hasAttribute('tabindex')).toBe(false)
    sw = 800
    await w.setProps({ horizontal: false })
    await nextTick()
    await nextTick()
    expect(host().hasAttribute('tabindex')).toBe(false) // vertical never scrolls sideways
    w.unmount()
    swSpy.mockRestore()
    cwSpy.mockRestore()
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/timeline.css'), 'utf8')
    expect(css).toMatch(/\.wk-timeline-host--horizontal:focus-visible\s*\{[^}]*outline:/)
  })

  it('CSS: the host is never size-contained (it would collapse to 0 px in shrink-to-fit parents)', () => {
    const css = readFileSync(join(__dirname, '../../../core/src/styles/components/timeline.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel, body]) => /container-type/.test(body!) && sel!.trim() && !sel!.includes('@'))
    for (const [, sel] of rules) expect(sel!.trim()).not.toMatch(/wk-timeline-host/)
    expect(rules.map(([, sel]) => sel!.trim())).toEqual(['.wk-timeline--alternate:not(.wk-timeline--horizontal)'])
    // Horizontal uses subgrid rows so every dot shares one line.
    expect(css).toMatch(/grid-template-rows:\s*subgrid/)
  })
})
