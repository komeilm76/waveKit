import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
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
    expect(w.find('.wk-timeline__content').text()).not.toContain('09:12')
    const h = mount(WTimeline, { props: { items, horizontal: true }, slots: { item: '<template #item="{ item, index }"><b>{{ index }}:{{ item.title }}</b></template>' } })
    expect(h.find('.wk-timeline').classes()).toContain('wk-timeline--horizontal')
    expect(h.find('b').text()).toBe('0:Ordered')
  })
})
