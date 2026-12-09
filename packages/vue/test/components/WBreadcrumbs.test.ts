import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { WBreadcrumbs } from '../../src/index.ts'

const items = [
  { title: 'Home', href: '/' },
  { title: 'Docs', href: '/docs' },
  { title: 'Components', href: '/docs/components' },
  { title: 'Inputs', href: '/docs/components/inputs' },
  { title: 'Rating' },
]

describe('WBreadcrumbs', () => {
  it('nav landmark + ordered list; the last item is the current page and not a link', () => {
    const w = mount(WBreadcrumbs, { props: { items } })
    expect(w.element.tagName).toBe('NAV')
    expect(w.attributes('aria-label')).toBe('Breadcrumb')
    const lis = w.findAll('li')
    expect(lis).toHaveLength(5)
    expect(lis[0]!.find('a').attributes('href')).toBe('/')
    const last = lis[4]!.find('.wk-breadcrumbs__link')
    expect(last.element.tagName).toBe('SPAN')
    expect(last.attributes('aria-current')).toBe('page')
    expect(w.text()).not.toMatch(/[/›]/) // separators are CSS, never read out
  })

  it('maxItems collapses the middle; the "…" button expands and focuses the first revealed item', async () => {
    const w = mount(WBreadcrumbs, { props: { items, maxItems: 3 }, attachTo: document.body })
    expect(w.findAll('li')).toHaveLength(3)
    const more = w.find('.wk-breadcrumbs__ellipsis')
    expect(more.attributes('aria-label')).toBe('Show path')
    await more.trigger('click')
    await nextTick()
    expect(w.findAll('li')).toHaveLength(5)
    expect(document.activeElement?.textContent).toBe('Docs')
    w.unmount()
  })

  it('custom separator text (CSS) or slot; disabled items; `item` slot for router links', () => {
    const w = mount(WBreadcrumbs, { props: { items: [{ title: 'A', href: '/a', disabled: true }, { title: 'B' }], separator: '/' } })
    expect(w.attributes('data-separator')).toBe('/')
    expect((w.find('ol').element as HTMLElement).style.getPropertyValue('--wk-breadcrumbs-separator')).toBe('"/"')
    expect(w.find('a').exists()).toBe(false)
    expect(w.find('.wk-breadcrumbs__link--disabled').attributes('aria-disabled')).toBe('true')
    const s = mount(WBreadcrumbs, { props: { items }, slots: { separator: '<b>·</b>', item: '<template #item="{ item, current }"><i :data-current="current">{{ item.title }}</i></template>' } })
    expect(s.findAll('.wk-breadcrumbs__separator')).toHaveLength(4)
    expect(s.findAll('.wk-breadcrumbs__separator')[0]!.attributes('aria-hidden')).toBe('true')
    expect(s.findAll('i').at(-1)!.attributes('data-current')).toBe('true')
  })
})
