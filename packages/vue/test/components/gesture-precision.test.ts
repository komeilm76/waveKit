/**
 * Touch and pointer precision (review of every swipe/drag surface):
 *  - touch slop (8 px): a wobbly tap is a tap, not a drag;
 *  - no jump when a drag starts: the surface starts where the slop ended;
 *  - one pointer owns a gesture: a second finger neither hijacks nor ends it;
 *  - release velocity is measured at release: a flick followed by a pause is not a flick;
 *  - a few px of reverse motion as the finger lifts does not cancel an armed swipe;
 *  - sliders: grabbing the thumb off-centre does not move the value; a vertical touch scroll that
 *    starts on a slider leaves it alone; pointercancel reverts;
 *  - the bottom sheet's header buttons keep their click (no pointer capture on a plain press);
 *  - flick between tabs / months: quick short flicks count, other fingers are ignored.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'
import WList from '../../src/components/WList/WList.vue'
import WListItem from '../../src/components/WListItem/WListItem.vue'
import WNavigationDrawer from '../../src/components/WNavigationDrawer/WNavigationDrawer.vue'
import WRangeSlider from '../../src/components/WRangeSlider/WRangeSlider.vue'
import WSlider from '../../src/components/WSlider/WSlider.vue'
import WTabs from '../../src/components/WTabs/WTabs.vue'
import { pointer, setViewport } from '../helpers.ts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('dir')
  setViewport(1280)
  vi.restoreAllMocks()
})
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
/** Dispatch a pointer event with full control over position, time, finger and pointer type. */
function at(el: Element, type: string, x: number, y = 0, { t, id = 1, kind = 'touch' }: { t?: number; id?: number; kind?: string } = {}) {
  const e = pointer(type, { clientX: x, clientY: y, pointerType: kind, pointerId: id })
  if (t !== undefined) Object.defineProperty(e, 'timeStamp', { value: t })
  el.dispatchEvent(e)
  return e
}
const rect = (left: number, width: number, top = 0, height = 48) =>
  ({ left, width, top, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect

function listItem(props: Record<string, unknown> = {}) {
  const onAction = vi.fn()
  const w = mount(
    defineComponent({
      setup: () => () => h(WList, { animated: false }, () => [h(WListItem, { headline: 'Row', startAction: { value: 'archive', label: 'Archive' }, onAction, ...props })]),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  const root = document.querySelector<HTMLElement>('.wk-list-item')!
  Object.defineProperty(root, 'offsetWidth', { configurable: true, value: 400 })
  const content = document.querySelector<HTMLElement>('.wk-list-item__content')!
  const x = () => Number(/translate3d\((-?[\d.]+)px/.exec(content.getAttribute('style') ?? '')?.[1] ?? 0)
  return { onAction, content, x }
}

describe('swipeable list item precision', () => {
  it('a touch tap that wobbles 6 px stays a tap (no drag, the click goes through)', async () => {
    const onClick = vi.fn()
    const { content, x } = listItem({ onClick })
    at(content, 'pointerdown', 100, 10)
    at(content, 'pointermove', 106, 12)
    await nextTick()
    expect(x()).toBe(0)
    expect(document.querySelector('.wk-list-item--swiping')).toBeNull()
    at(content, 'pointerup', 106, 12)
    content.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('the row does not jump when the drag starts: it moves from where the slop ended', async () => {
    const { content, x } = listItem()
    at(content, 'pointerdown', 100, 10)
    at(content, 'pointermove', 110, 10)
    await nextTick()
    expect(x()).toBe(2) // 10 px moved − 8 px slop
    at(content, 'pointermove', 150, 10)
    await nextTick()
    expect(x()).toBe(42) // then 1:1
  })

  it('a second finger cannot take over or end the swipe', async () => {
    const { content, x, onAction } = listItem()
    at(content, 'pointerdown', 0, 0, { id: 1 })
    at(content, 'pointermove', 100, 0, { id: 1 })
    at(content, 'pointerdown', 300, 0, { id: 2 })
    at(content, 'pointermove', 380, 0, { id: 2 })
    at(content, 'pointerup', 380, 0, { id: 2 })
    await nextTick()
    expect(x()).toBe(92)
    expect(document.querySelector('.wk-list-item--swiping')).toBeTruthy()
    expect(onAction).not.toHaveBeenCalled()
  })

  it('a flick followed by a pause does not commit a short swipe', async () => {
    const { content, onAction } = listItem()
    at(content, 'pointerdown', 0, 0, { t: 0 })
    at(content, 'pointermove', 40, 0, { t: 16 })
    at(content, 'pointermove', 100, 0, { t: 32 }) // fast, but only 92 px of 400 (< 40 %)
    at(content, 'pointerup', 100, 0, { t: 600 }) // finger rested for ~0.5 s before lifting
    await flush()
    await new Promise((r) => setTimeout(r, 200))
    expect(onAction).not.toHaveBeenCalled()
  })

  it('an armed swipe still commits when the finger settles back a little as it lifts', async () => {
    const { content, onAction } = listItem()
    at(content, 'pointerdown', 0, 0, { t: 0 })
    at(content, 'pointermove', 100, 0, { t: 100 })
    at(content, 'pointermove', 250, 0, { t: 300 })
    at(content, 'pointermove', 250, 0, { t: 500 })
    await nextTick()
    expect(document.querySelector('.wk-list-item--armed')).toBeTruthy()
    at(content, 'pointermove', 247, 0, { t: 580 })
    at(content, 'pointerup', 247, 0, { t: 590 })
    await flush()
    await new Promise((r) => setTimeout(r, 220))
    expect(onAction).toHaveBeenCalledTimes(1)
  })
})

describe('bottom sheet', () => {
  it('a press on the header close button does not capture the pointer (its click must reach the button)', async () => {
    setViewport(390)
    const w = mount(WDialog, { attachTo: document.body, props: { open: true, title: 'T' }, slots: { default: () => 'Body' } })
    mounted.push(w)
    await flush()
    const header = document.querySelector<HTMLElement>('.wk-dialog__header')!
    const close = document.querySelector<HTMLElement>('.wk-dialog__close')!
    const capture = vi.fn()
    header.setPointerCapture = capture
    at(close, 'pointerdown', 300, 20, { kind: 'mouse' })
    at(close, 'pointermove', 300, 120, { kind: 'mouse' })
    await nextTick()
    expect(capture).not.toHaveBeenCalled()
    expect(document.querySelector('.wk-dialog--dragging')).toBeNull()
    at(close, 'pointerup', 300, 120, { kind: 'mouse' })
  })

  it('dragging the header (not a button) still moves the sheet, capturing only once it is a drag', async () => {
    setViewport(390)
    const onClose = vi.fn()
    const w = mount(WDialog, { attachTo: document.body, props: { open: true, title: 'T', onClose }, slots: { default: () => 'Body' } })
    mounted.push(w)
    await flush()
    const title = document.querySelector<HTMLElement>('.wk-dialog__title')!
    const header = document.querySelector<HTMLElement>('.wk-dialog__header')!
    const capture = vi.fn()
    header.setPointerCapture = capture
    at(title, 'pointerdown', 100, 20, { t: 0 })
    at(header, 'pointermove', 103, 24, { t: 16 })
    expect(capture).not.toHaveBeenCalled() // still within the slop
    at(header, 'pointermove', 100, 300, { t: 200 })
    expect(capture).toHaveBeenCalledTimes(1)
    at(header, 'pointerup', 100, 300, { t: 210 })
    await flush()
    expect(onClose).toHaveBeenCalled()
  })
})

describe('drawer', () => {
  it('a click right after a swipe on the drawer is swallowed (it must not follow a link); later clicks work', async () => {
    const open = ref(true)
    const clicks: string[] = []
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WNavigationDrawer, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), items: [{ value: 'a', label: 'A' }] }, { header: () => h('button', { class: 'probe', onClick: () => clicks.push('probe') }, 'probe') }),
      }),
      { attachTo: document.body },
    )
    mounted.push(w)
    await flush()
    const panel = document.querySelector<HTMLElement>('.wk-nav-drawer__panel')!
    const probe = document.querySelector<HTMLElement>('.probe')!
    expect(probe).not.toBeNull()
    at(panel, 'pointerdown', 300, 100, { kind: 'mouse' })
    at(panel, 'pointermove', 280, 100, { kind: 'mouse' })
    at(panel, 'pointerup', 280, 100, { kind: 'mouse' })
    probe.click()
    expect(clicks).toEqual([])
    await new Promise((r) => setTimeout(r, 0))
    probe.click()
    expect(clicks).toEqual(['probe'])
  })
})

function slider(props: Record<string, unknown> = {}) {
  const w = mount(WSlider, { attachTo: document.body, props: { modelValue: 50, label: 'Volume', ...props, 'onUpdate:modelValue': (v: number) => w.setProps({ modelValue: v }) } })
  mounted.push(w)
  const hit = w.get('.wk-slider__hit').element as HTMLElement
  const thumb = w.get('[role="slider"]').element as HTMLElement
  // 200 px track at x = 0 → 1 px = 0.5 units; the thumb's centre sits at the value.
  vi.spyOn(hit, 'getBoundingClientRect').mockReturnValue(rect(0, 200))
  vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(() => rect((Number(w.props('modelValue')) / 100) * 200 - 2, 4))
  return { w, hit, thumb, value: () => w.props('modelValue') as number }
}

describe('slider precision', () => {
  it('grabbing the thumb off-centre does not move the value; dragging moves it by the drag distance', async () => {
    const { w, hit, thumb, value } = slider()
    at(thumb, 'pointerdown', 116, 0, { kind: 'mouse' }) // 16 px right of the thumb centre (100)
    await nextTick()
    expect(value()).toBe(50)
    at(hit, 'pointermove', 136, 0, { kind: 'mouse' })
    await nextTick()
    expect(value()).toBe(60) // moved 20 px = 10 units, not to the pointer (68)
    at(hit, 'pointerup', 136, 0, { kind: 'mouse' })
    expect(w.emitted('change')).toEqual([[60]])
  })

  it('a press on the bare track still jumps there', async () => {
    const { hit, value } = slider()
    at(hit, 'pointerdown', 40, 0, { kind: 'mouse' })
    await nextTick()
    expect(value()).toBe(20)
  })

  it('touch: a vertical scroll that starts on the slider leaves it alone (no change event)', async () => {
    const { w, hit, value } = slider()
    at(hit, 'pointerdown', 40, 0)
    at(hit, 'pointermove', 42, 12)
    at(hit, 'pointercancel', 42, 30) // the browser scrolls the page
    await nextTick()
    expect(value()).toBe(50)
    expect(w.emitted('change')).toBeUndefined()
  })

  it('touch: a horizontal drag starts after the slop; a tap jumps on release', async () => {
    const { w, hit, value } = slider()
    at(hit, 'pointerdown', 40, 0)
    await nextTick()
    expect(value()).toBe(50) // nothing until it is clearly a slider gesture
    at(hit, 'pointermove', 60, 2)
    await nextTick()
    expect(value()).toBe(30)
    at(hit, 'pointerup', 60, 2)
    at(hit, 'pointerdown', 180, 0)
    at(hit, 'pointerup', 181, 1)
    await nextTick()
    expect(value()).toBe(91)
    expect(w.emitted('change')).toEqual([[30], [91]])
  })

  it('pointercancel mid-drag reverts the value and never fires change', async () => {
    const { w, hit, value } = slider()
    at(hit, 'pointerdown', 40, 0, { kind: 'pen' })
    at(hit, 'pointermove', 160, 0, { kind: 'pen' })
    await nextTick()
    expect(value()).toBe(80)
    at(hit, 'pointercancel', 160, 0, { kind: 'pen' })
    await nextTick()
    expect(value()).toBe(50)
    expect(w.emitted('change')).toBeUndefined()
  })

  it('a second finger does not move the slider while the first drags', async () => {
    const { hit, value } = slider()
    at(hit, 'pointerdown', 100, 0, { id: 1, kind: 'pen' })
    at(hit, 'pointermove', 120, 0, { id: 1, kind: 'pen' })
    at(hit, 'pointerdown', 10, 0, { id: 2, kind: 'pen' })
    at(hit, 'pointermove', 0, 0, { id: 2, kind: 'pen' })
    await nextTick()
    expect(value()).toBe(60)
  })
})

describe('range slider precision', () => {
  function range(modelValue: [number, number]) {
    const w = mount(WRangeSlider, { attachTo: document.body, props: { modelValue, 'onUpdate:modelValue': (v: [number, number]) => w.setProps({ modelValue: v }) } })
    mounted.push(w)
    const hit = w.get('.wk-slider__hit').element as HTMLElement
    vi.spyOn(hit, 'getBoundingClientRect').mockReturnValue(rect(0, 200))
    const thumbs = w.findAll('[role="slider"]').map((t) => t.element as HTMLElement)
    thumbs.forEach((t, i) => vi.spyOn(t, 'getBoundingClientRect').mockImplementation(() => rect(((w.props('modelValue') as number[])[i]! / 100) * 200 - 2, 4)))
    return { w, hit, thumbs, value: () => w.props('modelValue') as number[] }
  }

  it('grabbing a thumb off-centre keeps the offset through the drag', async () => {
    const { hit, thumbs, value } = range([20, 80])
    at(thumbs[1]!, 'pointerdown', 150, 0, { kind: 'mouse' }) // thumb centre is 160
    at(hit, 'pointermove', 140, 0, { kind: 'mouse' })
    await nextTick()
    expect(value()).toEqual([20, 75]) // moved −10 px = −5 units, not to the pointer (70)
  })

  it('collapsed thumbs: the drag direction picks the thumb (left → start thumb)', async () => {
    const a = range([50, 50])
    // the upper thumb is raised (on top) by default, but dragging left must move the start thumb
    at(a.thumbs[1]!, 'pointerdown', 100, 0, { kind: 'mouse' })
    at(a.hit, 'pointermove', 80, 0, { kind: 'mouse' })
    await nextTick()
    expect(a.value()).toEqual([40, 50])
    at(a.hit, 'pointerup', 80, 0, { kind: 'mouse' })
    const b = range([50, 50])
    at(b.thumbs[0]!, 'pointerdown', 100, 0, { kind: 'mouse' })
    at(b.hit, 'pointermove', 130, 0, { kind: 'mouse' })
    await nextTick()
    expect(b.value()).toEqual([50, 65])
  })

  it('touch: a vertical scroll from the track changes nothing; pointercancel mid-drag reverts', async () => {
    const { w, hit, value } = range([20, 80])
    at(hit, 'pointerdown', 20, 0)
    at(hit, 'pointermove', 22, 15)
    at(hit, 'pointercancel', 22, 30)
    await nextTick()
    expect(value()).toEqual([20, 80])
    at(hit, 'pointerdown', 20, 0, { kind: 'pen' })
    at(hit, 'pointermove', 120, 0, { kind: 'pen' })
    await nextTick()
    expect(value()).toEqual([60, 80])
    at(hit, 'pointercancel', 120, 0, { kind: 'pen' })
    await nextTick()
    expect(value()).toEqual([20, 80])
    expect(w.emitted('change')).toBeUndefined()
  })
})

describe('flick between tabs', () => {
  function tabs() {
    const w: VueWrapper<any> = mount(WTabs, {
      attachTo: document.body,
      props: { modelValue: 'a', items: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }], 'onUpdate:modelValue': (v: string | number | undefined) => void w.setProps({ modelValue: v }) },
      slots: { default: () => 'panel' },
    })
    mounted.push(w)
    return { w, panels: w.get('.wk-tabs__panels').element as HTMLElement }
  }

  it('a quick short flick switches; a slow short drag does not', async () => {
    const { w, panels } = tabs()
    at(panels, 'pointerdown', 200, 50, { t: 0 })
    at(panels, 'pointerup', 230, 52, { t: 300 }) // 30 px in 300 ms: a slow drag
    await nextTick()
    expect(w.props().modelValue).toBe('a')
    at(panels, 'pointerdown', 200, 50, { t: 1000 })
    at(panels, 'pointerup', 170, 52, { t: 1050 }) // 30 px in 50 ms: a flick to the next tab
    await nextTick()
    expect(w.props().modelValue).toBe('b')
  })

  it('another finger lifting does not end (or fake) the swipe', async () => {
    const { w, panels } = tabs()
    at(panels, 'pointerdown', 200, 50, { t: 0, id: 1 })
    at(panels, 'pointerdown', 100, 50, { t: 10, id: 2 })
    at(panels, 'pointerup', 20, 50, { t: 100, id: 2 })
    await nextTick()
    expect(w.props().modelValue).toBe('a')
    at(panels, 'pointerup', 120, 50, { t: 200, id: 1 })
    await nextTick()
    expect(w.props().modelValue).toBe('b')
  })
})

describe('implicit touch capture (found in real Chrome)', () => {
  // On touch the browser implicitly captures the pointer to the element under the finger (e.g. a
  // list item's headline). When the surface then captures it itself, that child fires a *bubbling*
  // lostpointercapture — which used to reach the surface's own handler and end the gesture after the
  // first few px. Only the surface's own capture loss may end it.
  const childLoses = (child: Element, x: number) => child.dispatchEvent(pointer('lostpointercapture', { clientX: x, pointerType: 'touch' }))

  it('list item: a child losing capture mid-swipe does not cancel it', async () => {
    const { content, x } = listItem()
    const headline = document.querySelector('.wk-list-item__headline')!
    at(headline, 'pointerdown', 0, 0)
    at(content, 'pointermove', 30, 0)
    childLoses(headline, 30)
    at(content, 'pointermove', 120, 0)
    await nextTick()
    expect(x()).toBe(112)
  })

  it('slider: a child losing capture mid-drag does not end it', async () => {
    const { hit, thumb, value } = slider()
    at(hit, 'pointerdown', 40, 0)
    at(hit, 'pointermove', 60, 0)
    childLoses(thumb, 60)
    at(hit, 'pointermove', 160, 0)
    await nextTick()
    expect(value()).toBe(80)
  })

  it('bottom sheet: a child losing capture mid-drag does not snap it back', async () => {
    setViewport(390)
    const w = mount(WDialog, { attachTo: document.body, props: { open: true, title: 'T' }, slots: { default: () => 'Body' } })
    mounted.push(w)
    await flush()
    const title = document.querySelector<HTMLElement>('.wk-dialog__title')!
    const header = document.querySelector<HTMLElement>('.wk-dialog__header')!
    at(title, 'pointerdown', 100, 20)
    at(header, 'pointermove', 100, 60)
    childLoses(title, 60)
    at(header, 'pointermove', 100, 140)
    await nextTick()
    expect(document.querySelector('.wk-dialog--dragging')).toBeTruthy()
  })
})

describe('switch drag precision', () => {
  // jsdom has no layout; the thumb's travel is 20 px (md).
  function sw(component: unknown, selector: string, on = false) {
    const w: VueWrapper<any> = mount(component as Component, { attachTo: document.body, props: { modelValue: on, label: 'Wi-Fi', 'onUpdate:modelValue': (v: boolean) => void w.setProps({ modelValue: v }) } })
    mounted.push(w)
    return { w, el: document.querySelector<HTMLElement>(selector)!, on: () => (w.props() as { modelValue: boolean }).modelValue }
  }
  const switches: [string, () => Promise<unknown>, string][] = [
    ['WSwitch', () => import('../../src/components/WSwitch/WSwitch.vue'), '[role="switch"]'],
    ['WGlassSwitch', () => import('../../src/components/WGlassSwitch/WGlassSwitch.vue'), '[role="switch"]'],
  ]
  for (const [name, load, sel] of switches) {
    it(`${name}: a touch tap that wobbles 6 px still toggles`, async () => {
      const { el, on } = sw(((await load()) as { default: unknown }).default, sel)
      at(el, 'pointerdown', 100, 10)
      at(el, 'pointermove', 106, 11)
      at(el, 'pointerup', 106, 11)
      el.click()
      await nextTick()
      expect(on()).toBe(true)
    })
    it(`${name}: a second finger cannot steer or release the drag`, async () => {
      const { el, on } = sw(((await load()) as { default: unknown }).default, sel)
      at(el, 'pointerdown', 100, 10, { id: 1 })
      at(el, 'pointermove', 125, 10, { id: 1 }) // past halfway → on, if released now
      at(el, 'pointerdown', 50, 10, { id: 2 })
      at(el, 'pointermove', 0, 10, { id: 2 })
      at(el, 'pointerup', 0, 10, { id: 2 })
      await nextTick()
      expect(on()).toBe(false) // nothing committed yet
      at(el, 'pointerup', 125, 10, { id: 1 })
      await nextTick()
      expect(on()).toBe(true)
    })
  }
})

describe('magnifier and clock dial: one pointer owns the drag', () => {
  it('a second finger does not re-grab the magnifier lens', async () => {
    const { default: WGlassMagnifier } = await import('../../src/components/WGlassMagnifier/WGlassMagnifier.vue')
    const w = mount(WGlassMagnifier, { attachTo: document.body, props: { label: 'Lens', size: 100 }, slots: { default: () => h('div', { style: 'width:600px;height:400px' }) } })
    mounted.push(w)
    const area = document.querySelector<HTMLElement>('.wk-glass-magnifier')!
    Object.defineProperty(area, 'clientWidth', { configurable: true, value: 600 })
    Object.defineProperty(area, 'clientHeight', { configurable: true, value: 400 })
    const lens = document.querySelector<HTMLElement>('.wk-glass-magnifier__lens')!
    const pos = () => lens.style.transform
    at(lens, 'pointerdown', 50, 50, { id: 1 })
    at(lens, 'pointermove', 150, 90, { id: 1 })
    await nextTick()
    const held = pos()
    at(lens, 'pointerdown', 400, 300, { id: 2 })
    at(lens, 'pointermove', 500, 380, { id: 2 })
    at(lens, 'pointerup', 500, 380, { id: 2 })
    await nextTick()
    expect(pos()).toBe(held)
    at(lens, 'pointermove', 170, 100, { id: 1 })
    await nextTick()
    expect(pos()).not.toBe(held) // finger 1 still drives it
  })
})
