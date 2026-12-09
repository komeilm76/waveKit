// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createDragSession, createVelocityTracker, dragSlop, rubberBand, shouldDismiss, suppressNextClick, swipeIntent, type DragPoint } from '../src/dom/gesture.ts'
import { grabOffset } from '../src/forms/slider.ts'

const pt = (clientX: number, clientY: number, timeStamp: number, pointerType = 'touch', pointerId = 1): DragPoint => ({ clientX, clientY, timeStamp, pointerType, pointerId })

describe('gesture helpers', () => {
  it('velocity uses only the recent window', () => {
    const v = createVelocityTracker(100)
    v.add(0, 0)
    v.add(10, 500) // slow drag…
    v.add(20, 550)
    v.add(80, 600) // …ending in a flick
    expect(v.velocity()).toBeCloseTo(70 / 100, 5)
    v.reset()
    expect(v.velocity()).toBe(0)
  })
  it('dismisses by distance or by flick, never by a flick back', () => {
    expect(shouldDismiss(130, 400, 0)).toBe(true)
    expect(shouldDismiss(50, 400, 1)).toBe(true)
    expect(shouldDismiss(50, 400, 0.2)).toBe(false)
    expect(shouldDismiss(150, 400, -1)).toBe(false)
    expect(shouldDismiss(-150, 400, -0.1)).toBe(true)
    expect(shouldDismiss(0, 400, 5)).toBe(false)
    expect(shouldDismiss(3, 400, 5)).toBe(false)
  })
  it('rubber band grows sub-linearly', () => {
    expect(rubberBand(100)).toBe(20)
    expect(rubberBand(-25)).toBe(-10)
  })

  it('velocity at release ignores a flick that was followed by a pause (no pointermove while resting)', () => {
    const v = createVelocityTracker(100)
    v.add(0, 0)
    v.add(40, 16)
    v.add(80, 32) // fast flick…
    expect(v.velocity(40)).toBeCloseTo(2.5, 5)
    v.add(80, 532) // …then the finger rests for 500 ms and lifts (release sample)
    expect(v.velocity(532)).toBe(0)
    // without the release sample, the release time alone still discards the stale flick
    const w = createVelocityTracker(100)
    w.add(0, 0)
    w.add(80, 32)
    expect(w.velocity(600)).toBe(0)
  })
  it('a little reverse motion as the finger lifts does not cancel a far drag; a real flick back does', () => {
    expect(shouldDismiss(150, 400, -0.05)).toBe(true)
    expect(shouldDismiss(150, 400, -0.29)).toBe(true)
    expect(shouldDismiss(150, 400, -0.4)).toBe(false)
    expect(shouldDismiss(150, 400, -0.05, { cancelVelocity: 0 })).toBe(false)
  })
  it('slop depends on the pointer type', () => {
    expect(dragSlop('mouse')).toBe(4)
    expect(dragSlop('pen')).toBe(6)
    expect(dragSlop('touch')).toBe(8)
    expect(dragSlop('')).toBe(8)
  })
})

describe('createDragSession', () => {
  it('a touch tap that wobbles within 8 px is not a drag', () => {
    const s = createDragSession({ axis: 'x' })
    s.start(pt(100, 100, 0))
    expect(s.move(pt(106, 103, 16))).toEqual({ phase: 'pending' })
    expect(s.end(pt(106, 103, 40))).toBeNull()
    expect(s.active).toBe(false)
  })
  it('mouse uses the tighter 4 px slop', () => {
    const s = createDragSession({ axis: 'x' })
    s.start(pt(100, 100, 0, 'mouse'))
    expect(s.move(pt(105, 100, 16, 'mouse'))?.phase).toBe('dragging')
  })
  it('starts at 0 where the slop ended (no jump), then tracks 1:1', () => {
    const s = createDragSession({ axis: 'x' })
    s.start(pt(100, 100, 0))
    expect(s.move(pt(110, 100, 16))).toEqual({ phase: 'dragging', delta: 2, started: true })
    expect(s.move(pt(160, 101, 32))).toEqual({ phase: 'dragging', delta: 52, started: false })
    expect(s.move(pt(60, 101, 48))).toEqual({ phase: 'dragging', delta: -48, started: false })
    const left = createDragSession({ axis: 'x' })
    left.start(pt(100, 100, 0))
    expect(left.move(pt(91, 100, 16))).toEqual({ phase: 'dragging', delta: -1, started: true })
  })
  it('vertical intent is rejected (the page scrolls) and stays rejected', () => {
    const s = createDragSession({ axis: 'x', bias: 1.2 })
    s.start(pt(100, 100, 0))
    expect(s.move(pt(107, 108, 16))).toEqual({ phase: 'rejected' }) // 7 across vs 8 down × 1.2
    expect(s.move(pt(200, 108, 32))).toEqual({ phase: 'rejected' })
    expect(s.end(pt(200, 108, 48))).toBeNull()
  })
  it('crossAxis free: only the main axis counts (a grab handle)', () => {
    const s = createDragSession({ axis: 'y', crossAxis: 'free' })
    s.start(pt(100, 100, 0))
    expect(s.move(pt(130, 105, 16))).toEqual({ phase: 'pending' })
    expect(s.move(pt(130, 112, 32))?.phase).toBe('dragging')
  })
  it('a second finger cannot hijack the drag; its events are ignored', () => {
    const s = createDragSession({ axis: 'x' })
    expect(s.start(pt(100, 100, 0, 'touch', 1))).toBe(true)
    s.move(pt(130, 100, 16, 'touch', 1))
    expect(s.start(pt(300, 300, 20, 'touch', 2))).toBe(false)
    expect(s.move(pt(0, 300, 24, 'touch', 2))).toBeNull()
    expect(s.end(pt(0, 300, 30, 'touch', 2))).toBeNull()
    expect(s.cancel({ pointerId: 2 })).toBe(false)
    expect(s.dragging).toBe(true)
    expect(s.end(pt(150, 100, 40, 'touch', 1))?.delta).toBe(42)
  })
  it('release velocity is measured at release time', () => {
    const s = createDragSession({ axis: 'x' })
    s.start(pt(0, 0, 0))
    s.move(pt(40, 0, 16))
    s.move(pt(120, 0, 32))
    const flick = s.end(pt(130, 0, 36))!
    expect(flick.velocity).toBeGreaterThan(3)
    s.start(pt(0, 0, 100))
    s.move(pt(40, 0, 116))
    s.move(pt(120, 0, 132))
    const paused = s.end(pt(120, 0, 700))!
    expect(paused.velocity).toBe(0)
    expect(paused.delta).toBe(112)
  })
  it('cancel reports whether a drag was in progress and frees the session', () => {
    const s = createDragSession({ axis: 'x' })
    s.start(pt(0, 0, 0))
    expect(s.cancel()).toBe(false)
    s.start(pt(0, 0, 0))
    s.move(pt(30, 0, 16))
    expect(s.cancel({ pointerId: 1 })).toBe(true)
    expect(s.start(pt(0, 0, 50))).toBe(true)
  })
})

describe('swipeIntent (flick between pages)', () => {
  it('long horizontal swipes and quick short flicks count; slow or vertical ones do not', () => {
    expect(swipeIntent(-60, 5, 300)).toBe(-1)
    expect(swipeIntent(60, 5, 300)).toBe(1)
    expect(swipeIntent(-30, 2, 50)).toBe(-1) // quick flick: 0.6 px/ms
    expect(swipeIntent(-30, 2, 200)).toBe(0) // short and slow
    expect(swipeIntent(-60, 5, 900)).toBe(0) // too slow (a drag, not a swipe)
    expect(swipeIntent(-60, 50, 200)).toBe(0) // mostly vertical
    expect(swipeIntent(0, 0, 0)).toBe(0)
  })
})

describe('slider grab offset', () => {
  it('keeps the offset when the press lands on the thumb, 0 on the bare track', () => {
    expect(grabOffset(110, 100)).toBe(10)
    expect(grabOffset(76, 100)).toBe(-24)
    expect(grabOffset(150, 100)).toBe(0)
    expect(grabOffset(110, 100, 8)).toBe(0)
  })
})

describe('suppressNextClick (the click a drag release produces)', () => {
  function setup() {
    document.body.innerHTML = '<div id="s"><a id="in" href="#x">in</a></div><button id="out">out</button>'
    const clicks: string[] = []
    for (const id of ['in', 'out']) document.getElementById(id)!.addEventListener('click', () => clicks.push(id))
    return { surface: document.getElementById('s')!, inside: document.getElementById('in')!, outside: document.getElementById('out')!, clicks }
  }

  it('swallows the next click on the surface (and its default action), once', () => {
    const { surface, inside, clicks } = setup()
    suppressNextClick(surface)
    const e = new MouseEvent('click', { bubbles: true, cancelable: true })
    inside.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
    inside.click()
    expect(clicks).toEqual(['in'])
  })

  it('never touches clicks elsewhere on the page', () => {
    const { surface, outside, clicks } = setup()
    suppressNextClick(surface)
    outside.click()
    expect(clicks).toEqual(['out'])
  })

  it('is released by the next press on the surface (no click came) and by the next task', async () => {
    const a = setup()
    suppressNextClick(a.surface)
    a.surface.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    a.inside.click()
    expect(a.clicks).toEqual(['in'])
    const b = setup()
    suppressNextClick(b.surface)
    await new Promise((r) => setTimeout(r, 0))
    b.inside.click()
    expect(b.clicks).toEqual(['in'])
  })

  it('a missing surface is a no-op', () => {
    expect(() => suppressNextClick(null)).not.toThrow()
  })
})

describe('grabOffset for a thumb hit test', () => {
  it('radius Infinity keeps any offset (callers pass it only when the press is inside the thumb)', () => {
    expect(grabOffset(160, 100, Infinity)).toBe(60)
    expect(grabOffset(40, 100, Infinity)).toBe(-60)
  })
})
