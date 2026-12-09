import { sharedLayoutCount } from '@wavekit/core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import WMotion from '../../src/components/WMotion/WMotion.vue'
import WPresence from '../../src/components/WPresence/WPresence.vue'
import { vMotion } from '../../src/directives/motion.ts'
import { vReveal } from '../../src/directives/reveal.ts'
import { WAVEKIT_KEY, defaultConfig } from '../../src/context.ts'
import { pointer } from '../helpers.ts'
import { FakeIO, anims, finishAll, installWaapi, last, uninstallWaapi } from './fake-waapi.ts'

const mounted: VueWrapper[] = []
const tick = async () => {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}
beforeEach(installWaapi)
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
  uninstallWaapi()
  vi.restoreAllMocks()
  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
  FakeIO.all = []
})
const m = ((c: Parameters<typeof mount>[0], o: Parameters<typeof mount>[1] = {}) => {
  const w = mount(c, { attachTo: document.body, ...o })
  mounted.push(w)
  return w
}) as typeof mount
const tx = (a: { keyframes: Keyframe[] } | undefined, i: number) => String(a?.keyframes[i]?.transform ?? '')

describe('WMotion', () => {
  it('sets the initial pose then springs to animate', async () => {
    const w = m(WMotion, { props: { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 } } })
    await tick()
    const el = w.element as HTMLElement
    expect(anims.map((a) => a.keyframes)).toEqual([
      [{ transform: 'translate3d(0px, 24px, 0px)' }, { transform: 'none' }],
      [{ opacity: '0' }, { opacity: '1' }],
    ])
    expect(String(anims[0]!.options.easing)).toMatch(/^linear\(/)
    finishAll()
    expect(el.style.opacity).toBe('1')
    expect(el.style.transform).toBe('none')
  })

  it('initial=false starts at the target with no animation', async () => {
    m(WMotion, { props: { initial: false, animate: { x: 10 } } })
    await tick()
    expect(anims).toHaveLength(0)
  })

  it('reacts to animate changes', async () => {
    const w = m(WMotion, { props: { initial: false, animate: { x: 0 } } })
    await w.setProps({ animate: { x: 100 } })
    await tick()
    expect(tx(last(), 1)).toBe('translate3d(100px, 0px, 0px)')
  })

  it('hover ignores touch; press works with pointer and keyboard; release returns to neutral', async () => {
    const w = m(WMotion, { props: { as: 'button', hover: { scale: 1.1 }, press: { scale: 0.9 } } })
    const el = w.element as HTMLElement
    await tick()
    anims.length = 0
    el.dispatchEvent(pointer('pointerenter', { pointerType: 'touch' }))
    expect(anims).toHaveLength(0)
    el.dispatchEvent(pointer('pointerenter', { pointerType: 'mouse' }))
    expect(tx(last(), 1)).toBe('scale(1.1)')
    el.dispatchEvent(pointer('pointerdown'))
    expect(tx(last(), 1)).toBe('scale(0.9)') // press beats hover
    window.dispatchEvent(pointer('pointerup'))
    expect(tx(last(), 1)).toBe('scale(1.1)')
    el.dispatchEvent(pointer('pointerleave', { pointerType: 'mouse' }))
    expect(tx(last(), 1)).toBe('none')
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(tx(last(), 1)).toBe('scale(0.9)')
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
    expect(tx(last(), 1)).toBe('none')
    // gestures use the fast spring
    expect(Number(last()!.options.duration)).toBeLessThan(600)
  })

  it('inView animates when observed, once', async () => {
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    m(WMotion, { props: { initial: { opacity: 0 }, inView: { opacity: 1 }, inViewOptions: { amount: 0.5 } } })
    await tick()
    expect(anims).toHaveLength(0)
    expect(FakeIO.all[0]!.options?.threshold).toEqual([0, 0.5])
    // a sliver is not "in view" at amount 0.5 (the observer also reports partial overlaps)
    FakeIO.all[0]!.trigger(true, 0.1)
    expect(anims).toHaveLength(0)
    FakeIO.all[0]!.trigger(true, 0.5)
    expect(last()!.keyframes[1]).toEqual({ opacity: '1' })
    expect(FakeIO.all[0]!.disconnected).toBe(true)
  })

  it('reduced motion: spatial applies instantly, opacity still fades', async () => {
    m(WMotion, {
      props: { initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 } },
      global: { provide: { [WAVEKIT_KEY as symbol]: { ...defaultConfig, reducedMotion: 'always' } } },
    })
    await tick()
    expect(anims).toHaveLength(1)
    expect(anims[0]!.keyframes[1]).toEqual({ opacity: '1' })
    expect(anims[0]!.options.duration).toBe(150)
  })
})

describe('WPresence', () => {
  function list(initial: number[], props: Record<string, unknown> = {}) {
    const items = ref(initial)
    const w = mount(
      defineComponent({
        setup: () => () =>
          h(WPresence, { group: true, tag: 'ul', ...props }, () =>
            items.value.map((i) =>
              h(WMotion, { key: i, as: 'li', initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, x: -20 } }, () => `item ${i}`),
            ),
          ),
      }),
      // real (un-stubbed) transitions so leave hooks run
      { attachTo: document.body, global: { stubs: { transition: false, 'transition-group': false } } },
    )
    mounted.push(w)
    return { w, items }
  }

  it('staggers children that enter together', async () => {
    list([1, 2, 3, 4], { stagger: 50 })
    await tick()
    expect(anims.map((a) => a.options.delay ?? 0)).toEqual([0, 50, 100, 150])
  })

  it('grid stagger ripples from the centre', async () => {
    list([1, 2, 3, 4, 5, 6, 7, 8, 9], { stagger: { each: 100, grid: [3, 3], from: 'center' } })
    await tick()
    expect(anims[4]!.options.delay ?? 0).toBe(0)
    expect(anims[0]!.options.delay).toBe(141)
  })

  it('appear=false skips the first enter but animates later additions', async () => {
    const { items } = list([1, 2], { appear: false })
    await tick()
    expect(anims).toHaveLength(0)
    items.value = [1, 2, 3]
    await tick()
    expect(anims).toHaveLength(1)
  })

  it('plays the exit before removing the element', async () => {
    const { items, w } = list([1, 2])
    await tick()
    finishAll()
    anims.length = 0
    items.value = [1]
    await tick()
    expect(w.findAll('li')).toHaveLength(2) // still there, leaving
    const exit = anims.find((a) => tx(a, 1).includes('-20px'))!
    expect(exit.options.duration).toBe(200) // exits are quick tweens
    finishAll()
    await tick()
    await new Promise((r) => setTimeout(r, 0))
    await tick()
    expect(w.findAll('li')).toHaveLength(1)
  })
})

describe('WPresence moves (layout)', () => {
  it('FLIPs reordered children and lets siblings close the gap after an exit', async () => {
    const orig = HTMLElement.prototype.getBoundingClientRect
    // each <li> sits at 50 px × its index among its siblings
    HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.tagName !== 'LI') return orig.call(this)
      const i = [...(this.parentElement?.children ?? [])].indexOf(this)
      return { left: 0, top: i * 50, width: 100, height: 40 } as DOMRect
    }
    try {
      const items = ref([1, 2, 3])
      const w = mount(
        defineComponent({
          setup: () => () =>
            h(WPresence, { group: true, tag: 'ul' }, () =>
              items.value.map((i) => h(WMotion, { key: i, as: 'li', layout: true, initial: false, exit: { opacity: 0 } }, () => String(i))),
            ),
        }),
        { attachTo: document.body, global: { stubs: { transition: false, 'transition-group': false } } },
      )
      mounted.push(w)
      await tick()
      expect(w.find('li').attributes()).toHaveProperty('data-wk-layout')
      anims.length = 0
      items.value = [3, 1, 2]
      await tick()
      const moved = anims.filter((a) => a.options.easing === 'linear')
      const li = (t: string) => w.findAll('li').find((x) => x.text() === t)!.element
      // "3" moved up from 100 → 0: starts 100 px lower; "1" and "2" start 50 px higher
      expect(moved.find((a) => a.el === li('3'))!.keyframes[0]!.transform).toBe('translate(0px, 100px) scale(1, 1)')
      expect(moved.find((a) => a.el === li('1'))!.keyframes[0]!.transform).toBe('translate(0px, -50px) scale(1, 1)')
      anims.length = 0
      items.value = [3, 2] // "1" leaves; "2" closes the gap once the exit finishes
      await tick()
      finishAll()
      await tick()
      await new Promise((r) => setTimeout(r, 0))
      expect(w.findAll('li')).toHaveLength(2)
      expect(anims.find((a) => a.el === li('2') && a.options.easing === 'linear')!.keyframes[0]!.transform).toBe('translate(0px, 50px) scale(1, 1)')
    } finally {
      HTMLElement.prototype.getBoundingClientRect = orig
    }
  })
})

describe('shared layout (layoutId)', () => {
  it('a new element with the same id FLIPs from the old one, which hides and comes back', async () => {
    const open = ref(false)
    const rects: Record<string, DOMRect> = {
      card: { left: 10, top: 20, width: 100, height: 100 } as DOMRect,
      dialog: { left: 200, top: 100, width: 400, height: 300 } as DOMRect,
    }
    const w = m(
      defineComponent({
        setup: () => () => [
          h(WMotion, { layoutId: 'hero', class: 'card', key: 'c' }),
          open.value ? h(WMotion, { layoutId: 'hero', class: 'dialog', key: 'd' }) : null,
        ],
      }),
    )
    const card = w.find('.card').element as HTMLElement
    card.getBoundingClientRect = () => rects.card!
    const orig = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      return this.classList.contains('dialog') ? rects.dialog! : orig.call(this)
    }
    try {
      open.value = true
      await tick()
      expect(sharedLayoutCount('hero')).toBe(2)
      expect(card.style.visibility).toBe('hidden')
      const a = last(w.find('.dialog').element)!
      expect(a.keyframes[0]!.transform).toBe('translate(-190px, -80px) scale(0.25, 0.3333)')
      expect(a.options.easing).toBe('linear')
      open.value = false
      await tick()
      expect(card.style.visibility).toBe('')
      expect(last(card)!.keyframes[0]!.transform).toBe('translate(190px, 80px) scale(4, 3)')
    } finally {
      HTMLElement.prototype.getBoundingClientRect = orig
    }
  })
})

describe('v-motion / v-reveal', () => {
  it('v-motion binds gestures on a plain element and updates on change', async () => {
    const scale = ref(1.05)
    const w = m(
      defineComponent({
        setup: () => () => withDirectives(h('button', 'buy'), [[vMotion, { hover: { scale: scale.value } }]]),
      }),
    )
    const el = w.element as HTMLElement
    el.dispatchEvent(pointer('pointerenter'))
    expect(tx(last(), 1)).toBe('scale(1.05)')
    scale.value = 1.2
    await tick()
    expect(tx(last(), 1)).toBe('scale(1.2)')
  })

  it('v-reveal falls back to IntersectionObserver and plays the keyframe once', async () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(false) // jsdom answers true to everything
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeIO
    const w = m(defineComponent({ setup: () => () => withDirectives(h('section'), [[vReveal, 'scale-in']]) }))
    const el = w.element as HTMLElement
    expect(el.classList.contains('wk-reveal')).toBe(true)
    expect(el.classList.contains('wk-reveal--in')).toBe(false)
    expect(el.style.getPropertyValue('--wk-reveal-name')).toBe('wk-scale-in')
    FakeIO.all[0]!.trigger(true)
    expect(el.classList.contains('wk-reveal--in')).toBe(true)
    expect(FakeIO.all[0]!.disconnected).toBe(true)
  })

  it('v-reveal uses the scroll timeline when supported', () => {
    vi.spyOn(CSS, 'supports').mockReturnValue(true)
    const w = m(defineComponent({ setup: () => () => withDirectives(h('section'), [[vReveal, undefined]]) }))
    expect(w.element.classList.contains('wk-scroll-reveal')).toBe(true)
    expect(w.element.classList.contains('wk-reveal')).toBe(false)
  })
})
