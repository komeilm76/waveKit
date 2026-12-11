import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createSSRApp } from 'vue'
import { WSlideGroup, WSlideGroupItem } from '../../src/index.ts'

/**
 * jsdom has no layout: give the viewport a size and the items fixed boxes (100 px wide, 10 px gaps),
 * and make scrollTo move scrollLeft (RTL: negative) and fire `scroll`.
 */
function layout(w: VueWrapper, { size = 350, count = 10, rtl = false } = {}) {
  const viewport = w.find('.wk-slide-group__viewport').element as HTMLElement
  const content = w.find('.wk-slide-group__content').element as HTMLElement
  const full = count * 110 - 10
  let left = 0
  Object.defineProperty(viewport, 'clientWidth', { configurable: true, get: () => size })
  Object.defineProperty(viewport, 'scrollWidth', { configurable: true, get: () => full })
  Object.defineProperty(viewport, 'scrollLeft', { configurable: true, get: () => left, set: (v: number) => (left = v) })
  const scrollTo = vi.fn((o: ScrollToOptions) => {
    left = o.left ?? left
    viewport.dispatchEvent(new Event('scroll'))
  })
  viewport.scrollTo = scrollTo as unknown as typeof viewport.scrollTo
  const rect = (x: number, width: number) => ({ left: x, right: x + width, top: 0, bottom: 40, width, height: 40, x, y: 0, toJSON() {} }) as DOMRect
  // Content rect moves with the scroll position, as in a browser.
  // RTL: the content's right edge is at the viewport's right edge at scroll 0 and moves right as scrollLeft goes negative.
  content.getBoundingClientRect = () => (rtl ? rect(size - left - full, full) : rect(-left, full))
  ;[...content.children].forEach((el, i) => {
    ;(el as HTMLElement).getBoundingClientRect = () => {
      const c = content.getBoundingClientRect()
      return rtl ? rect(c.right - (i * 110 + 100), 100) : rect(c.left + i * 110, 100)
    }
  })
  if (rtl) viewport.style.direction = 'rtl'
  viewport.dispatchEvent(new Event('scroll'))
  return { viewport, scrollTo, get left() { return left } }
}

const items = (n = 10) => Array.from({ length: n }, (_, i) => `i${i}`)
function group(props: Record<string, unknown> = {}, n = 10) {
  return mount(
    defineComponent({
      setup: () => {
        const value = ref<unknown>(props.modelValue ?? null)
        return () =>
          h(WSlideGroup, { showArrows: 'always', ...props, modelValue: value.value as never, 'onUpdate:modelValue': (v: unknown) => (value.value = v) }, () =>
            items(n).map((v) =>
              h(WSlideGroupItem, { key: v, value: v, disabled: (props.disabledItems as string[] | undefined)?.includes(v) }, { default: ({ selected, toggle, disabled }: { selected: boolean; toggle: () => void; disabled: boolean }) => h('button', { class: ['it', v, { on: selected }], 'aria-pressed': String(selected), disabled, onClick: toggle }, v) }),
            ),
          )
      },
    }),
    { attachTo: document.body },
  )
}
const sel = (w: VueWrapper) => (w.findComponent(WSlideGroup).emitted('update:modelValue') ?? []).at(-1)?.[0]

describe('WSlideGroup: selection', () => {
  it('single: click selects, clicking again deselects; the item gets selected state', async () => {
    const w = group()
    await w.find('.i2').trigger('click')
    expect(sel(w)).toBe('i2')
    expect(w.find('.i2').attributes('aria-pressed')).toBe('true')
    expect(w.findAll('.wk-slide-group__item')[2]!.classes()).toContain('wk-slide-group__item--selected')
    await w.find('.i2').trigger('click')
    expect(sel(w)).toBeNull()
    w.unmount()
  })

  it('mandatory keeps the last selection; mandatory="force" selects the first enabled item', async () => {
    const w = group({ mandatory: true, modelValue: 'i1' })
    await w.find('.i1').trigger('click')
    expect(w.findComponent(WSlideGroup).emitted('update:modelValue')).toBeUndefined()
    w.unmount()
    const f = group({ mandatory: 'force', disabledItems: ['i0'] })
    await nextTick()
    await nextTick()
    expect(sel(f)).toBe('i1')
    f.unmount()
  })

  it('multiple: an array in document order, capped by max; mandatory keeps one', async () => {
    const w = group({ multiple: true, max: 2, mandatory: true })
    await w.find('.i5').trigger('click')
    await w.find('.i1').trigger('click')
    expect(sel(w)).toEqual(['i1', 'i5'])
    await w.find('.i7').trigger('click') // over max
    expect(sel(w)).toEqual(['i1', 'i5'])
    await w.find('.i5').trigger('click')
    expect(sel(w)).toEqual(['i1'])
    await w.find('.i1').trigger('click') // the last one stays
    expect(sel(w)).toEqual(['i1'])
    w.unmount()
  })

  it('values that no item renders are kept (after the rendered ones)', async () => {
    const w = group({ multiple: true, modelValue: ['gone'] })
    await w.find('.i3').trigger('click')
    expect(sel(w)).toEqual(['i3', 'gone'])
    w.unmount()
  })

  it('a disabled item or group does not toggle; the slot reports disabled', async () => {
    const w = group({ disabledItems: ['i2'] })
    expect(w.find('.i2').attributes('disabled')).toBeDefined()
    w.find('.i2').element.dispatchEvent(new Event('click')) // bypass the disabled attribute
    await nextTick()
    expect(w.findComponent(WSlideGroup).emitted('update:modelValue')).toBeUndefined()
    w.unmount()
    const g = group({ disabled: true })
    expect(g.find('.i0').attributes('disabled')).toBeDefined()
    expect(g.find('.wk-slide-group').classes()).toContain('wk-slide-group--disabled')
    g.unmount()
  })

  it('an item without a value, or outside a group, is not selectable (and does not throw)', async () => {
    const lone = mount(WSlideGroupItem, { props: { value: 'x' }, slots: { default: `<template #default="{ selected, toggle }"><button @click="toggle">{{ selected }}</button></template>` } })
    await lone.find('button').trigger('click')
    expect(lone.find('button').text()).toBe('false')
    const noValue = mount(WSlideGroup, { slots: { default: () => h(WSlideGroupItem, null, { default: ({ toggle }: { toggle: () => void }) => h('button', { onClick: toggle }) }) } })
    await noValue.find('button').trigger('click')
    expect(noValue.emitted('update:modelValue')).toBeUndefined()
  })
})

describe('WSlideGroup: scrolling', () => {
  it('arrows page by whole items, clear of the fade, and disable at the ends', async () => {
    const w = group()
    const l = layout(w)
    await nextTick()
    const [prev, next] = w.findAll('.wk-slide-group__arrow')
    expect(prev!.attributes('disabled')).toBeDefined()
    expect(next!.attributes('disabled')).toBeUndefined()
    expect(w.find('.wk-slide-group__viewport').classes()).toEqual(expect.arrayContaining(['wk-slide-group__viewport--fade-end']))
    expect(w.find('.wk-slide-group__viewport').classes()).not.toContain('wk-slide-group__viewport--fade-start')
    await next!.trigger('click')
    expect(l.scrollTo).toHaveBeenLastCalledWith({ left: 314, behavior: 'smooth' })
    await nextTick()
    expect(w.find('.wk-slide-group__viewport').classes()).toContain('wk-slide-group__viewport--fade-start')
    expect(prev!.attributes('disabled')).toBeUndefined()
    await next!.trigger('click')
    await next!.trigger('click')
    expect(l.left).toBe(740)
    await nextTick()
    expect(next!.attributes('disabled')).toBeDefined()
    await prev!.trigger('click')
    expect(l.left).toBeLessThan(740)
    w.unmount()
  })

  it('arrows are pointer conveniences: out of the Tab order and the accessibility tree, named by title, never take focus', () => {
    const w = group({ prevLabel: 'Zurück', nextLabel: 'Weiter' })
    const [prev, next] = w.findAll('.wk-slide-group__arrow')
    expect(prev!.attributes()).toMatchObject({ tabindex: '-1', 'aria-hidden': 'true', title: 'Zurück', type: 'button' })
    expect(next!.attributes('title')).toBe('Weiter')
    const md = new MouseEvent('mousedown', { cancelable: true })
    next!.element.dispatchEvent(md)
    expect(md.defaultPrevented).toBe(true)
    w.unmount()
  })

  it('RTL: offsets mirror (scrollLeft goes negative)', async () => {
    const w = group()
    const l = layout(w, { rtl: true })
    await nextTick()
    await w.findAll('.wk-slide-group__arrow')[1]!.trigger('click')
    expect(Math.abs(l.left)).toBe(314)
    w.unmount()
  })

  it('focus on a cut-off item brings it fully into view', async () => {
    const w = group()
    const l = layout(w)
    ;(w.find('.i3').element as HTMLElement).focus()
    await nextTick()
    expect(l.scrollTo).toHaveBeenLastCalledWith({ left: 430 + 16 - 350, behavior: 'smooth' })
    l.scrollTo.mockClear()
    ;(w.find('.i2').element as HTMLElement).focus() // at offset 96, item 2 [220, 320] is in view and clear of both fades
    expect(l.scrollTo).not.toHaveBeenCalled()
    w.unmount()
  })

  it('selecting a cut-off item reveals it; centerActive centres it', async () => {
    const w = group()
    const l = layout(w)
    await w.find('.i3').trigger('click')
    await nextTick()
    await nextTick()
    expect(l.scrollTo).toHaveBeenCalledWith({ left: 96, behavior: 'smooth' })
    w.unmount()
    const c = group({ centerActive: true })
    const lc = layout(c)
    await c.find('.i5').trigger('click')
    await nextTick()
    await nextTick()
    expect(lc.scrollTo).toHaveBeenLastCalledWith({ left: 550 + 50 - 175, behavior: 'smooth' })
    c.unmount()
  })

  it('deselecting never scrolls; adding reveals the item added, not an earlier selection', async () => {
    const w = group({ multiple: true, centerActive: true, modelValue: ['i1'] })
    const l = layout(w)
    await w.find('.i8').trigger('click') // add i8: centred
    await nextTick()
    await nextTick()
    expect(l.scrollTo).toHaveBeenLastCalledWith({ left: 740, behavior: 'smooth' }) // 880 + 50 − 175, clamped to max 1090 − 350
    l.viewport.scrollLeft = 0 // the user browses back to the start…
    l.scrollTo.mockClear()
    await w.find('.i1').trigger('click') // …and deselects i1 there: the row stays put (no jump to i8)
    await nextTick()
    await nextTick()
    expect(sel(w)).toEqual(['i8'])
    expect(l.scrollTo).not.toHaveBeenCalled()
    await w.find('.i2').trigger('click') // adding i2 centres i2 (clamped at the start), not i8
    await nextTick()
    await nextTick()
    expect(l.scrollTo).toHaveBeenLastCalledWith({ left: 220 + 50 - 175, behavior: 'smooth' })
    w.unmount()
  })

  it('a scroll in RTL is measured by |scrollLeft|, whatever direction was last read', async () => {
    const w = group()
    const l = layout(w, { rtl: true })
    l.viewport.scrollLeft = -300
    l.viewport.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(l.viewport.classList.contains('wk-slide-group__viewport--fade-start')).toBe(true)
    expect(w.find('.wk-slide-group__arrow--prev').attributes('disabled')).toBeUndefined()
    w.unmount()
  })

  it('showArrows: never renders none; auto needs overflow and a fine pointer', async () => {
    const n = group({ showArrows: 'never' })
    expect(n.find('.wk-slide-group__arrow').exists()).toBe(false)
    n.unmount()
    const a = group({ showArrows: 'auto' })
    layout(a)
    await nextTick()
    // jsdom has no matchMedia → no fine pointer → no arrows, and the native scrollbar stays
    expect(a.find('.wk-slide-group__arrow').exists()).toBe(false)
    expect(a.find('.wk-slide-group').classes()).not.toContain('wk-slide-group--arrows')
    a.unmount()
  })

  it('showArrows=auto on a fine pointer: arrows only while the content overflows; they hide the scrollbar', async () => {
    const orig = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q === '(hover: hover) and (pointer: fine)', media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    try {
      const fits = group({ showArrows: 'auto' }, 3) // 320 px of items in a 350 px viewport
      layout(fits, { count: 3 })
      await nextTick()
      expect(fits.find('.wk-slide-group__arrow').exists()).toBe(false)
      fits.unmount()
      const over = group({ showArrows: 'auto' })
      layout(over)
      await nextTick()
      expect(over.findAll('.wk-slide-group__arrow')).toHaveLength(2)
      expect(over.find('.wk-slide-group').classes()).toContain('wk-slide-group--arrows')
      over.unmount()
    } finally {
      window.matchMedia = orig
    }
  })

  it('label names the group; gap sets the spacing', () => {
    const w = mount(WSlideGroup, { props: { label: 'Filters', gap: 12 } })
    expect(w.attributes('role')).toBe('group')
    expect(w.attributes('aria-label')).toBe('Filters')
    expect((w.element as HTMLElement).style.getPropertyValue('--_gap')).toBe('12px')
    expect(mount(WSlideGroup).attributes('role')).toBeUndefined()
  })

  it('server-renders', async () => {
    const html = await renderToString(createSSRApp({ render: () => h(WSlideGroup, { label: 'x' }, () => [h(WSlideGroupItem, { value: 'a' }, () => 'A')]) }))
    expect(html).toContain('wk-slide-group__item')
  })
})
