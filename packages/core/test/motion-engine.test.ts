// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MotionController,
  cubicBezier,
  digitGlyphs,
  flipKeyframes,
  getSpring,
  mergePoses,
  mixPose,
  numberParts,
  parseEasing,
  poseToStyle,
  scrollProgressOf,
  splitText,
  springProgress,
  staggerDelays,
  transformString,
  viewProgress,
  visualNumberParts,
  withViewTransition,
} from '../src/index.ts'

describe('easing', () => {
  it('cubic-bezier matches known values and endpoints', () => {
    const ease = cubicBezier(0.42, 0, 0.58, 1)
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(0.5)).toBeCloseTo(0.5, 3)
    const out = cubicBezier(0, 0, 0.58, 1)
    expect(out(0.25)).toBeGreaterThan(0.25)
  })
  it('parses names, keywords and functions', () => {
    expect(parseEasing('linear')(0.3)).toBeCloseTo(0.3)
    expect(parseEasing('emphasizedDecelerate')(0.2)).toBeGreaterThan(0.5)
    expect(parseEasing('ease-in')(0.5)).toBeLessThan(0.5)
    expect(parseEasing('steps(4)')(0.4)).toBeCloseTo(0.4) // unknown → linear
  })
})

describe('pose', () => {
  it('composes transforms in a fixed order regardless of key order', () => {
    expect(transformString({ scale: 2, x: 10, rotate: 45 })).toBe('translate3d(10px, 0px, 0px) rotate(45deg) scale(2)')
    expect(transformString({ rotate: 45, x: 10, scale: 2 })).toBe(transformString({ scale: 2, x: 10, rotate: 45 }))
    expect(transformString({ perspective: 800, rotateY: 30 })).toBe('perspective(800px) rotateY(30deg)')
    expect(transformString({ scaleX: 2 })).toBe('scale(2, 1)')
    expect(transformString({})).toBe('none')
  })
  it('only emits the channels present', () => {
    expect(poseToStyle({ opacity: 0.5 })).toEqual({ opacity: '0.5' })
    expect(poseToStyle({ blur: 4, borderRadius: 12 })).toEqual({ filter: 'blur(4px)', borderRadius: '12px' })
  })
  it('mix and merge', () => {
    expect(mixPose({ x: 0 }, { x: 100, opacity: 0 }, 0.25)).toEqual({ x: 25, opacity: 0.75 })
    expect(mergePoses({ x: 1, y: 2 }, false, { y: 3, scale: undefined })).toEqual({ x: 1, y: 3 })
  })
})

describe('stagger', () => {
  it('linear from first / last / center', () => {
    expect(staggerDelays(4, { each: 50 })).toEqual([0, 50, 100, 150])
    expect(staggerDelays(4, { each: 50, from: 'last' })).toEqual([150, 100, 50, 0])
    expect(staggerDelays(5, { each: 10, from: 'center' })).toEqual([20, 10, 0, 10, 20])
  })
  it('grid ripple from a cell uses euclidean distance', () => {
    const d = staggerDelays(9, { each: 100, grid: [3, 3], from: 4 })
    expect(d[4]).toBe(0)
    expect(d[1]).toBe(100)
    expect(d[0]).toBe(141)
    expect(staggerDelays(9, { each: 100, grid: [3, 3], from: 0, axis: 'y' })).toEqual([0, 0, 0, 100, 100, 100, 200, 200, 200])
  })
  it('caps the total spread for long lists', () => {
    const d = staggerDelays(200, { each: 40, maxTotal: 600 })
    expect(d[199]).toBe(600)
  })
})

describe('flip', () => {
  it('starts at the old box, ends at identity, corrects the radius', () => {
    const plan = flipKeyframes({ x: 0, y: 0, width: 100, height: 50 }, { x: 100, y: 200, width: 200, height: 200 }, {
      spring: getSpring('default-spatial', 'standard'),
      fromRadius: 12,
      toRadius: 28,
    })
    const first = plan.keyframes[0]!
    const last = plan.keyframes[plan.keyframes.length - 1]!
    expect(first.transform).toBe('translate(-100px, -200px) scale(0.5, 0.25)')
    expect(first.borderRadius).toBe('24px / 48px') // 12 / 0.5, 12 / 0.25
    expect(last.transform).toBe('translate(0px, 0px) scale(1, 1)')
    expect(last.borderRadius).toBe('28px / 28px')
    expect(plan.duration).toBeGreaterThan(200)
    expect(plan.keyframes.length).toBeGreaterThan(10)
  })
})

describe('scroll maths', () => {
  it('view ranges', () => {
    expect(viewProgress({ top: 1000, height: 200 }, 1000)).toBe(0)
    expect(viewProgress({ top: -200, height: 200 }, 1000)).toBe(1)
    expect(viewProgress({ top: 400, height: 200 }, 1000)).toBeCloseTo(0.5)
    expect(viewProgress({ top: 900, height: 200 }, 1000, 'entry')).toBeCloseTo(0.5)
    expect(viewProgress({ top: -100, height: 200 }, 1000, 'exit')).toBeCloseTo(0.5)
    expect(viewProgress({ top: 800, height: 200 }, 1000, 'contain')).toBe(0)
    expect(viewProgress({ top: 0, height: 200 }, 1000, 'contain')).toBe(1)
  })
  it('container progress', () => {
    expect(scrollProgressOf(500, 2000, 1000)).toBe(0.5)
    expect(scrollProgressOf(0, 500, 1000)).toBe(0)
  })
  it('view transitions fall back to a plain update', async () => {
    const update = vi.fn()
    await withViewTransition(update)
    expect(update).toHaveBeenCalledTimes(1)
    const vt = vi.fn((cb: () => unknown) => {
      cb()
      return { updateCallbackDone: Promise.resolve(), finished: Promise.resolve() }
    })
    ;(document as unknown as { startViewTransition: unknown }).startViewTransition = vt
    await withViewTransition(update)
    expect(vt).toHaveBeenCalledTimes(1)
    await withViewTransition(update, { reducedMotion: true })
    expect(vt).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledTimes(3)
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition
  })
})

describe('text and numbers', () => {
  it('splits words and grapheme clusters', () => {
    const t = splitText('Hi 👩‍👩‍👧 there')
    expect(t.map((x) => x.type)).toEqual(['word', 'space', 'word', 'space', 'word'])
    expect(t[2]!.chars).toEqual(['👩‍👩‍👧'])
    expect(t[4]!.charOffset).toBe(3)
    expect(t[4]!.index).toBe(2)
  })
  it('keys digits by place value so 999 → 1,000 keeps identities', () => {
    const a = numberParts(999, 'en-US').map((p) => p.key)
    const b = numberParts(1000, 'en-US').map((p) => p.key)
    expect(a).toEqual(['i2', 'i1', 'i0'])
    expect(b).toEqual(['i3', 'g3', 'i2', 'i1', 'i0'])
    const c = numberParts(-12.5, 'en-US', { style: 'currency', currency: 'EUR' })
    expect(c.map((p) => p.text).join('')).toBe('-€12.50')
    expect(c.filter((p) => p.type === 'digit').map((p) => p.key)).toEqual(['i1', 'i0', 'f0', 'f1'])
  })
  it('maps non-latin numbering systems to digit values', () => {
    expect(digitGlyphs('ar-EG')[3]).toBe('٣')
    const p = numberParts(42, 'fa-IR')
    expect(p.map((x) => x.digit)).toEqual([4, 2])
    expect(p[0]!.text).toBe('۴')
  })

  it('visualNumberParts keeps LTR formats as-is and reorders RTL-marked formats like bidi (digit runs intact)', () => {
    const txt = (ps: { text: string }[]) => ps.map((p) => p.text).join('')
    // plain / Latin formats: unchanged order — the row is laid out LTR in every direction
    const en = numberParts(1280, 'en-US', { style: 'currency', currency: 'EUR' })
    expect(visualNumberParts(en)).toBe(en)
    // ALM-marked Arabic minus (arab digits) renders on the right of the digits, as bidi does: "١٢٣-"
    const minus = visualNumberParts(numberParts(-123, 'ar-u-nu-arab'))
    expect(txt(minus).replace(/[\u061c\u200e\u200f]/g, '')).toBe('١٢٣-')
    // LRM-marked minus (Persian) stays LTR: "−۱۲۳"
    const fa = numberParts(-123, 'fa-IR')
    expect(visualNumberParts(fa)).toBe(fa)
    // RLM-marked Hebrew currency: "<RLM>1,280.00 <RLM>₪" → visually "₪ 1,280.00" (shekel on the left)
    const he = visualNumberParts(numberParts(1280, 'he-IL', { style: 'currency', currency: 'ILS' }))
    const vis = txt(he).replace(/[\u200e\u200f]/g, '')
    expect(vis.trim().startsWith('₪')).toBe(true)
    expect(vis).toContain('1,280.00')
    // Arabic unit: number run first in logical order → rightmost visually, unit on the left
    const unit = visualNumberParts(numberParts(1280, 'ar-u-nu-arab', { style: 'unit', unit: 'kilometer-per-hour' }))
    const digits = unit.filter((p) => p.type === 'digit').map((p) => p.key)
    expect(digits).toEqual(['i3', 'i2', 'i1', 'i0']) // place-value order preserved inside the run
    const firstDigit = unit.findIndex((p) => p.type === 'digit')
    expect(unit.slice(0, firstDigit).some((p) => /[\u0600-\u06ff]/.test(p.text) && p.type === 'symbol')).toBe(true)
  })
})

describe('MotionController', () => {
  type FakeAnim = { keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: () => void; onfinish: null | (() => void); cancelled: boolean }
  let anims: FakeAnim[] = []
  const install = () => {
    anims = []
    HTMLElement.prototype.animate = function (keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      // Like Chrome: only CSS easing strings are valid (a WaveKit token name throws a TypeError).
      if (options.easing && !/^(linear|ease(-in|-out|-in-out)?|step-start|step-end|cubic-bezier\(|steps\(|linear\()/.test(options.easing))
        throw new TypeError(`'${options.easing}' is not a valid value for easing`)
      const a: FakeAnim = { keyframes, options, onfinish: null, cancelled: false, cancel: () => (a.cancelled = true) }
      anims.push(a)
      return a as unknown as Animation
    } as unknown as typeof HTMLElement.prototype.animate
  }
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate
    vi.useRealTimers()
  })

  it('without WAAPI applies the target immediately', async () => {
    const el = document.createElement('div')
    const c = new MotionController(el)
    expect(await c.animate({ x: 10, opacity: 0.5 })).toBe(true)
    expect(el.style.transform).toBe('translate3d(10px, 0px, 0px)')
    expect(el.style.opacity).toBe('0.5')
  })

  it('runs spatial and effects as separate spring animations with linear() easing', async () => {
    install()
    const el = document.createElement('div')
    const c = new MotionController(el, { scheme: () => 'standard' })
    c.set({ y: 20, opacity: 0 })
    expect(await c.animate({ y: 20 })).toBe(true) // already there → no animation
    expect(anims).toHaveLength(0)
    const done = c.animate({ y: 0, opacity: 1 }, { spring: 'fast-spatial' })
    expect(anims).toHaveLength(2)
    expect(anims[0]!.keyframes[1]).toEqual({ transform: 'none' })
    expect(String(anims[0]!.options.easing)).toMatch(/^linear\(/)
    expect(anims[1]!.keyframes[1]).toEqual({ opacity: '1' })
    anims.forEach((a) => a.onfinish?.())
    expect(await done).toBe(true)
    expect(anims.every((a) => a.cancelled)).toBe(true) // committed to inline style, fill released
    expect(el.style.opacity).toBe('1')
  })

  it('interrupting continues from the sampled pose and carries velocity', async () => {
    install()
    vi.useFakeTimers({ now: 0 })
    const el = document.createElement('div')
    const c = new MotionController(el, { scheme: () => 'standard' })
    c.set({ x: 0 })
    const first = c.animate({ x: 100 })
    vi.advanceTimersByTime(80)
    vi.setSystemTime(80)
    const mid = c.pose.x!
    expect(mid).toBeGreaterThan(5)
    expect(mid).toBeLessThan(100)
    const second = c.animate({ x: 200 })
    expect(await first).toBe(false)
    expect(anims[0]!.cancelled).toBe(true)
    const from = anims[1]!.keyframes[0]!.transform as string
    expect(Number(/translate3d\(([\d.]+)px/.exec(from)![1])).toBeCloseTo(mid, 0)
    // Carried velocity: the new curve starts steeper than a spring from rest.
    const easing = String(anims[1]!.options.easing)
    const firstStop = Number(/linear\(0, ([\d.]+) /.exec(easing)?.[1] ?? 0)
    const rest = getSpring('default-spatial', 'standard')
    expect(firstStop).toBeGreaterThan(0)
    expect(springProgress({ ...rest, velocity: 5 }, 0.02)).toBeGreaterThan(springProgress(rest, 0.02))
    anims[1]!.onfinish?.()
    expect(await second).toBe(true)
  })

  it('reduced motion: spatial jumps, effects fade briefly', async () => {
    install()
    const el = document.createElement('div')
    const c = new MotionController(el, { reducedMotion: () => true })
    void c.animate({ y: 40, opacity: 0 })
    expect(el.style.transform).toBe('translate3d(0px, 40px, 0px)')
    expect(anims).toHaveLength(1)
    expect(anims[0]!.options.duration).toBe(150)
    expect(anims[0]!.keyframes[1]).toEqual({ opacity: '0' })
  })

  it('tween transitions (exits) use duration + easing', () => {
    install()
    const el = document.createElement('div')
    const c = new MotionController(el)
    void c.animate({ opacity: 0, scale: 0.9 }, { duration: 200, easing: 'emphasizedAccelerate', delay: 30 })
    expect(anims.map((a) => a.options.duration)).toEqual([200, 200])
    expect(anims[0]!.options.delay).toBe(30)
    expect(anims[0]!.options.easing).toBe('cubic-bezier(0.3, 0, 0.8, 0.15)') // token resolved for WAAPI
  })
})
