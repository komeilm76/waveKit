import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WDivider from '../../src/components/WDivider/WDivider.vue'
import WList from '../../src/components/WList/WList.vue'
import WListItem from '../../src/components/WListItem/WListItem.vue'
import type { SwipeAction } from '../../src/components/WListItem/types.ts'
import { pointer } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
})
const archive: SwipeAction = { value: 'archive', label: 'Archive', color: 'primary' }
const del: SwipeAction = { value: 'delete', label: 'Delete', color: 'error' }
const markRead: SwipeAction = { value: 'read', label: 'Mark read', dismiss: false }

function mountList(itemProps: Record<string, unknown> = {}, attrs: Record<string, unknown> = {}) {
  const rows = ref(['a', 'b', 'c'])
  const events: string[] = []
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(WList, { dividers: true, animated: false, ...attrs }, () =>
          rows.value.map((r) =>
            h(WListItem, {
              key: r,
              headline: `Row ${r}`,
              ...itemProps,
              onAction: (a: SwipeAction, via: string) => {
                events.push(`${r}:${a.value}:${via}`)
                if (a.dismiss !== false) rows.value = rows.value.filter((x) => x !== r)
              },
            }),
          ),
        ),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, rows, events }
}
const items = () => [...document.querySelectorAll<HTMLElement>('.wk-list-item')]
const content = (i = 0) => items()[i]!.querySelector<HTMLElement>('.wk-list-item__content')!

function swipe(el: HTMLElement, path: number[], dy = 0, type = 'touch') {
  el.dispatchEvent(pointer('pointerdown', { clientX: 100, clientY: 50, pointerType: type }))
  for (const x of path) el.dispatchEvent(pointer('pointermove', { clientX: 100 + x, clientY: 50 + dy, pointerType: type }))
  const last = path[path.length - 1] ?? 0
  el.dispatchEvent(pointer('pointerup', { clientX: 100 + last, clientY: 50 + dy, pointerType: type }))
}

describe('WList / WListItem', () => {
  it('renders a ul of li; line count drives the height class', () => {
    const w = mount(WList, {
      props: { animated: false },
      slots: {
        default: () => [
          h(WListItem, { key: 1, headline: 'One' }),
          h(WListItem, { key: 2, headline: 'Two', supporting: 'detail' }),
          h(WListItem, { key: 3, headline: 'Three', overline: 'OVER', supporting: 'detail' }),
          h(WDivider, { key: 'd' }),
        ],
      },
      attachTo: document.body,
    })
    mounted.push(w)
    expect(w.element.tagName).toBe('UL')
    expect(w.findAll('li.wk-list-item').map((li) => li.classes().find((c) => c.endsWith('-line')))).toEqual([
      'wk-list-item--1-line',
      'wk-list-item--2-line',
      'wk-list-item--3-line',
    ])
    expect(w.find('li[role="separator"]').exists()).toBe(true)
  })

  it('becomes a button with @click, a link with href, a div otherwise', async () => {
    const onClick = vi.fn()
    const w = mount(WList, {
      props: { animated: false },
      slots: {
        default: () => [
          h(WListItem, { key: 1, headline: 'btn', onClick }),
          h(WListItem, { key: 2, headline: 'link', href: '/x', active: true }),
          h(WListItem, { key: 3, headline: 'static' }),
          h(WListItem, { key: 4, headline: 'off', onClick, disabled: true }),
        ],
      },
      attachTo: document.body,
    })
    mounted.push(w)
    const tags = w.findAll('.wk-list-item__content').map((c) => c.element.tagName)
    expect(tags).toEqual(['BUTTON', 'A', 'DIV', 'BUTTON'])
    expect(w.findAll('.wk-list-item__content')[1]!.attributes('aria-current')).toBe('page')
    await w.findAll('.wk-list-item__content')[0]!.trigger('click')
    await w.findAll('.wk-list-item__content')[3]!.trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(w.findAll('.wk-list-item__content')[3]!.attributes('disabled')).toBeDefined()
  })

  it('swipe toward the end past the threshold commits startAction and the parent removes the row', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { events, rows } = mountList({ startAction: archive, endAction: del })
    swipe(content(0), [20, 80, 200])
    await nextTick()
    expect(items()[0]!.classList.contains('wk-list-item--leaving')).toBe(true)
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(events).toEqual(['a:archive:swipe'])
    expect(rows.value).toEqual(['b', 'c'])
  })

  it('swipe toward the start reveals endAction; a cancelled drag snaps back without emitting', async () => {
    const { events } = mountList({ startAction: archive, endAction: del })
    // drag left 100, pause, then back to 60 — below 40 % and moving backwards at release
    const el = content(1)
    el.dispatchEvent(pointer('pointerdown', { clientX: 200, clientY: 50, pointerType: 'touch' }))
    el.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 50, pointerType: 'touch' }))
    await new Promise((r) => setTimeout(r, 120))
    el.dispatchEvent(pointer('pointermove', { clientX: 140, clientY: 50, pointerType: 'touch' }))
    el.dispatchEvent(pointer('pointerup', { clientX: 140, clientY: 50, pointerType: 'touch' }))
    await nextTick()
    expect(events).toEqual([])
    expect(content(1).style.transform).toBe('')
    swipe(content(1), [-30, -120, -250])
    await new Promise((r) => setTimeout(r, 220))
    expect(events).toEqual(['b:delete:swipe'])
  })

  it('armed state + haptic tick when crossing the threshold', async () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    mountList({ startAction: archive })
    const el = content(0)
    el.dispatchEvent(pointer('pointerdown', { clientX: 0, clientY: 0, pointerType: 'touch' }))
    el.dispatchEvent(pointer('pointermove', { clientX: 50, clientY: 0, pointerType: 'touch' }))
    await nextTick()
    expect(items()[0]!.classList.contains('wk-list-item--armed')).toBe(false)
    expect(items()[0]!.querySelector('.wk-list-item__swipe-label')?.textContent).toBe('Archive')
    el.dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 0, pointerType: 'touch' }))
    await nextTick()
    expect(items()[0]!.classList.contains('wk-list-item--armed')).toBe(true)
    expect(vibrate).toHaveBeenCalledWith(10)
    el.dispatchEvent(pointer('pointercancel', { pointerType: 'touch' }))
  })

  it('sides without an action rubber-band; vertical drags and opted-out mouse drags do nothing', async () => {
    const { events } = mountList({ startAction: archive, swipeWithMouse: false })
    const el = content(0)
    el.dispatchEvent(pointer('pointerdown', { clientX: 200, clientY: 0, pointerType: 'touch' }))
    el.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 0, pointerType: 'touch' }))
    await nextTick()
    const tx = Number(/translate3d\((-?[\d.]+)px/.exec(el.style.transform)?.[1])
    expect(tx).toBeLessThan(0)
    expect(tx).toBeGreaterThan(-25) // √100·2 = 20
    el.dispatchEvent(pointer('pointerup', { clientX: 100, clientY: 0, pointerType: 'touch' }))
    swipe(content(0), [5, 10, 20], 200)
    swipe(content(0), [50, 150, 300], 0, 'mouse')
    await new Promise((r) => setTimeout(r, 220))
    expect(events).toEqual([])
  })

  it('RTL: swiping left reveals startAction', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      const { events } = mountList({ startAction: archive, endAction: del })
      swipe(content(0), [-30, -120, -250])
      await new Promise((r) => setTimeout(r, 220))
      expect(events).toEqual(['a:archive:swipe'])
    } finally {
      document.documentElement.removeAttribute('dir')
    }
  })

  it('mouse drags swipe by default (desktop) and do not leave a text selection behind', async () => {
    const { events } = mountList({ startAction: archive })
    const sel = getSelection()!
    sel.selectAllChildren(content(0))
    swipe(content(0), [30, 120, 250], 0, 'mouse')
    expect(sel.toString()).toBe('')
    await new Promise((r) => setTimeout(r, 220))
    expect(events).toEqual(['a:archive:swipe'])
  })

  it('native link/image drag is blocked on swipeable rows only', () => {
    mountList({ startAction: archive, href: '/m/1' })
    const ev = new Event('dragstart', { bubbles: true, cancelable: true })
    content(0).dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    mounted.splice(0).forEach((w) => w.unmount())
    mountList({ href: '/m/1' })
    const ev2 = new Event('dragstart', { bubbles: true, cancelable: true })
    content(0).dispatchEvent(ev2)
    expect(ev2.defaultPrevented).toBe(false)
  })

  it('the background icon sits on the uncovered edge — in LTR and in RTL', async () => {
    const bg = () => items()[0]!.querySelector<HTMLElement>('.wk-list-item__swipe-bg')!
    const drag = async (x: number) => {
      const el = content(0)
      el.dispatchEvent(pointer('pointerdown', { clientX: 200, clientY: 50, pointerType: 'touch' }))
      el.dispatchEvent(pointer('pointermove', { clientX: 200 + x, clientY: 50, pointerType: 'touch' }))
      await nextTick()
      const out = { label: bg().textContent?.trim(), end: bg().classList.contains('wk-list-item__swipe-bg--end') }
      el.dispatchEvent(pointer('pointercancel', { clientX: 200 + x, clientY: 50, pointerType: 'touch' }))
      await nextTick()
      return out
    }
    mountList({ startAction: archive, endAction: del })
    // LTR: moving right uncovers the left (= start) edge; moving left uncovers the right (= end) edge
    expect(await drag(60)).toEqual({ label: 'Archive', end: false })
    expect(await drag(-60)).toEqual({ label: 'Delete', end: true })
    mounted.splice(0).forEach((w) => w.unmount())
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      mountList({ startAction: archive, endAction: del })
      await nextTick()
      // RTL: moving left uncovers the right edge, which is the inline START — not the end
      expect(await drag(-60)).toEqual({ label: 'Archive', end: false })
      expect(await drag(60)).toEqual({ label: 'Delete', end: true })
    } finally {
      document.documentElement.removeAttribute('dir')
    }
  })

  it('a dismissing action the parent declines (item kept) slides the row back and re-enables swiping', async () => {
    const events: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WList, { animated: false }, () => [
            h(WListItem, { key: 'k', headline: 'Kept', startAction: archive, onAction: (a: SwipeAction) => events.push(a.value) }),
          ]),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    swipe(content(0), [30, 120, 250])
    await nextTick()
    expect(items()[0]!.classList).toContain('wk-list-item--leaving')
    await new Promise((r) => setTimeout(r, 220))
    await nextTick()
    expect(events).toEqual(['archive'])
    expect(items()[0]!.classList).not.toContain('wk-list-item--leaving')
    expect(content(0).style.transform).toBe('')
    swipe(content(0), [30, 120, 250])
    await new Promise((r) => setTimeout(r, 220))
    expect(events).toEqual(['archive', 'archive'])
  })

  it('dismiss:false snaps back and emits immediately', async () => {
    const { events, rows } = mountList({ startAction: markRead })
    swipe(content(0), [30, 120, 250])
    await nextTick()
    expect(events).toEqual(['a:read:swipe'])
    expect(rows.value).toHaveLength(3)
    expect(content(0).style.transform).toBe('')
  })

  it('swipe actions are also real buttons (keyboard / mouse / screen readers)', async () => {
    const { events } = mountList({ startAction: archive, endAction: del })
    const btns = items()[2]!.querySelectorAll<HTMLButtonElement>('.wk-list-item__quick-btn')
    expect([...btns].map((b) => b.getAttribute('aria-label'))).toEqual(['Archive', 'Delete'])
    btns[1]!.click()
    await nextTick()
    expect(events).toEqual(['c:delete:button'])
  })

  it('a swipe does not also fire click', async () => {
    const onClick = vi.fn()
    mountList({ endAction: markRead, onClick })
    swipe(content(0), [-30, -120, -250])
    content(0).click()
    expect(onClick).not.toHaveBeenCalled()
    await new Promise((r) => setTimeout(r, 5))
    content(0).click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('WDivider', () => {
  it('hr by default; separator with orientation when vertical; labelled', () => {
    const a = mount(WDivider)
    expect(a.element.tagName).toBe('HR')
    const b = mount(WDivider, { props: { vertical: true } })
    expect(b.attributes('role')).toBe('separator')
    expect(b.attributes('aria-orientation')).toBe('vertical')
    const c = mount(WDivider, { props: { label: 'or' } })
    expect(c.text()).toBe('or')
    expect(c.attributes('role')).toBe('separator')
    const d = mount(WDivider, { props: { decorative: true, vertical: true } })
    expect(d.attributes('role')).toBe('presentation')
    expect(d.attributes('aria-orientation')).toBeUndefined()
  })

  it('a slot label also switches to a div separator (<hr> cannot hold children)', () => {
    const w = mount(WDivider, { slots: { default: 'or' } })
    expect(w.element.tagName).toBe('DIV')
    expect(w.attributes('role')).toBe('separator')
    expect(w.classes()).toContain('wk-divider--labelled')
  })

  it('server-renders an unlabelled <hr> with no children, so hydration matches', async () => {
    const { renderToString } = await import('@vue/server-renderer')
    const { createSSRApp } = await import('vue')
    const html = await renderToString(createSSRApp({ render: () => h(WDivider, { inset: 'start' }) }))
    expect(html).toBe('<hr class="wk-divider wk-divider--inset-start">')
  })
})

describe('WList — segmented variant', () => {
  it('adds the variant class (standard by default) in both animated and static modes', () => {
    expect(mount(WList).classes()).toContain('wk-list--standard')
    expect(mount(WList, { props: { variant: 'segmented' } }).classes()).toContain('wk-list--segmented')
    expect(mount(WList, { props: { variant: 'segmented', animated: false } }).classes()).toContain('wk-list--segmented')
  })
})
