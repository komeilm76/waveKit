/**
 * The iOS 26 glass menu morph: the menu does not fly in beside its button, the button's glass
 * *becomes* the menu. The panel starts as the button (its rect, its corner radius), grows over the
 * button's position into the full menu, and folds back into the button on dismissal; the button
 * itself is hidden while the menu is up and reappears as the glass collapses into it.
 *
 * - The glass panel is never resized (its refraction map stays valid): the visible shape is a
 *   rounded `clip-path` on the glass (on adhering glass, its lens takes the shape and its content is
 *   clipped instead: a clip on the glass itself would make it the refraction layer's backdrop root,
 *   so the layer would refract nothing until the clip came off), and the rim and drop shadow are drawn by a separate
 *   `.wk-menu__rim` element given the same geometry, so they follow the shape (a clip would cut a
 *   box-shadow off).
 * - Width and height ride two springs, width slightly ahead of height, so the glass flows open
 *   like a liquid blob rather than scaling; an overshoot past full size becomes a small stretch of
 *   the whole panel about the button's centre, never a gap in the glass.
 * - The rows fade in once the glass is mostly open, and out before it folds away.
 * - Reduced motion: nothing grows or stretches; the panel and the button cross-fade in place.
 */
import { layoutRect, SpringSimulation, type SpringConfig } from '@wavekit/core'
import type { PopoverMotion } from '../WPopover/WPopover.vue'

/** UIKit-style spring: `response` (s) and damping fraction. */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}
export const MORPH_OPEN_X = uikit(0.36, 0.72)
export const MORPH_OPEN_Y = uikit(0.44, 0.76)
export const MORPH_CLOSE = uikit(0.3, 1)
/** Reduced-motion cross-fade (ms). */
const FADE_MS = 150
/** How much of an overshoot past full size shows as a stretch of the panel. */
const STRETCH = 0.5

export interface GlassMorphOptions {
  /** The element the menu opens from. */
  anchor: () => HTMLElement | null | undefined
  /** Hide the anchor while the menu is up (its glass became the menu). */
  hideSource: () => boolean
  reduced: () => boolean
  /** The open panel's corner radius (px). */
  radius: number
}

interface Run {
  x: SpringSimulation
  y: SpringSimulation
  /** Reduced-motion fade progress, 0 … 1. */
  fade: number
  phase: 'enter' | 'leave'
  done: (() => void) | null
  raf: number
  last: number
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The anchor's top-start corner radius in px (`999px` and percentages included), capped to a capsule. */
export function cornerRadius(el: Element, w: number, h: number): number {
  const raw = getComputedStyle(el).borderStartStartRadius || getComputedStyle(el).borderTopLeftRadius || '0'
  const first = raw.split(' ')[0] ?? '0'
  const v = parseFloat(first) || 0
  const px = first.endsWith('%') ? (v / 100) * Math.min(w, h) : v
  return Math.min(px, w / 2, h / 2)
}

export function createGlassMorph(o: GlassMorphOptions): PopoverMotion & { dispose: () => void } {
  const runs = new Map<HTMLElement, Run>()
  let hidden: { el: HTMLElement; opacity: string; transition: string } | null = null

  function hideAnchor() {
    const a = o.anchor()
    if (!a || !o.hideSource()) return
    if (hidden && hidden.el !== a) showAnchor()
    if (!hidden) hidden = { el: a, opacity: a.style.opacity, transition: a.style.transition }
    a.style.transition = 'opacity 90ms linear'
    a.style.opacity = '0'
    // Hidden under the glass, the button keeps its resting shape: its press feedback (WButton's
    // smaller, squarer pressed state) would otherwise leak into the morph's start and jump on release.
    a.setAttribute('data-wk-morph-source', '')
  }
  function showAnchor() {
    if (!hidden) return
    const { el, opacity, transition } = hidden
    hidden = null
    el.removeAttribute('data-wk-morph-source')
    el.style.transition = 'opacity 120ms linear'
    el.style.opacity = opacity
    setTimeout(() => {
      if (hidden?.el !== el) el.style.transition = transition
    }, 140)
  }

  function parts(el: HTMLElement) {
    return {
      glass: el.querySelector<HTMLElement>('.wk-menu__glass'),
      rim: el.querySelector<HTMLElement>('.wk-menu__rim'),
      content: el.querySelector<HTMLElement>('.wk-menu__list'),
    }
  }

  /** Clip the glass to `sides` (px in from the top, right, bottom and left) with corner `rad`, or unclip. */
  function clipGlass(glass: HTMLElement, sides: [number, number, number, number] | null, rad = 0) {
    const lens = glass.querySelector<HTMLElement>(':scope > .wk-glass__lens')
    const backdrop = lens?.querySelector<HTMLElement>(':scope > .wk-glass__backdrop')
    const inner = glass.querySelector<HTMLElement>(':scope > .wk-glass__content')
    const round = `${Math.max(0, rad)}px`
    if (lens && backdrop) {
      // Adhering glass: the lens takes the shape (its rounded overflow clip), and the refraction layer
      // is shifted back by as much, so it stays where it was and its filter keeps its geometry. A
      // clip-path on the layer would not do: Chromium clips a backdrop filter's output to the clip's
      // bounding box only, which shows the full panel's lit rim in the square corners.
      const pad = Number(backdrop.dataset.pad) || 0
      glass.style.clipPath = ''
      if (sides) {
        lens.style.inset = sides.map((v) => `${v}px`).join(' ')
        lens.style.borderRadius = round
        backdrop.style.inset = sides.map((v) => `${-pad - v}px`).join(' ')
      } else {
        lens.style.inset = ''
        lens.style.borderRadius = ''
        backdrop.style.inset = `${-pad}px`
      }
      if (inner) inner.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
    } else {
      glass.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
      if (inner) inner.style.clipPath = ''
    }
  }

  function clear(el: HTMLElement) {
    const { glass, rim, content } = parts(el)
    el.style.opacity = ''
    el.style.scale = ''
    if (glass) clipGlass(glass, null)
    if (rim) {
      rim.style.inset = ''
      rim.style.borderRadius = ''
    }
    if (content) content.style.opacity = ''
  }

  function paint(el: HTMLElement, run: Run) {
    const { glass, rim, content } = parts(el)
    if (o.reduced()) {
      el.style.opacity = String(run.fade)
      return
    }
    const px = run.x.position
    const py = run.y.position
    const W = el.offsetWidth
    const H = el.offsetHeight
    // The surface's own box, without the stretch applied below (left/top come from positioning).
    const r = el.getBoundingClientRect()
    const sx = parseFloat(el.style.left)
    const sy = parseFloat(el.style.top)
    const left = Number.isFinite(sx) ? sx : r.left
    const top = Number.isFinite(sy) ? sy : r.top
    // Where the button is, in surface coordinates (the part the panel covers): its layout box around
    // its centre, so a transform on it (a press scale) never changes the morph's start.
    const anchor = o.anchor()
    const box = anchor ? layoutRect(anchor) : null
    const a = box ? { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height } : null
    let fx0 = W / 2
    let fx1 = W / 2
    let fy0 = 0
    let fy1 = 0
    if (a) {
      fx0 = clamp(a.left - left, 0, W)
      fx1 = clamp(a.right - left, 0, W)
      fy0 = clamp(a.top - top, 0, H)
      fy1 = clamp(a.bottom - top, 0, H)
    }
    const ar = anchor ? cornerRadius(anchor, fx1 - fx0, fy1 - fy0) : 0
    const qx = clamp01(px)
    const qy = clamp01(py)
    const x0 = fx0 * (1 - qx)
    const x1 = fx1 + (W - fx1) * qx
    const y0 = fy0 * (1 - qy)
    const y1 = fy1 + (H - fy1) * qy
    const q = Math.min(qx, qy)
    const rad = Math.min(ar + (o.radius - ar) * q, (x1 - x0) / 2, (y1 - y0) / 2)
    const inset = `${y0}px ${W - x1}px ${H - y1}px ${x0}px`
    if (glass) clipGlass(glass, [y0, W - x1, H - y1, x0], rad)
    if (rim) {
      rim.style.inset = inset
      rim.style.borderRadius = `${Math.max(0, rad)}px`
    }
    el.style.scale = `${1 + Math.max(0, px - 1) * STRETCH} ${1 + Math.max(0, py - 1) * STRETCH}`
    // Glass materialises over the first stretch of the morph (no pop at the button's rect)…
    el.style.opacity = String(clamp01(Math.min(px, py) / 0.15))
    // …and the rows arrive once it is mostly open (and leave before it folds away).
    if (content) content.style.opacity = String(clamp01((Math.min(px, py) - 0.4) / 0.45))
  }

  function frame(el: HTMLElement, run: Run) {
    if (!el.isConnected) return stop(el)
    const now = performance.now()
    const dt = Math.min(0.064, Math.max(0, (now - run.last) / 1000))
    run.last = now
    let moving: boolean
    if (o.reduced()) {
      run.fade = clamp01(run.fade + ((run.phase === 'enter' ? 1 : -1) * dt * 1000) / FADE_MS)
      moving = run.phase === 'enter' ? run.fade < 1 : run.fade > 0
    } else {
      const mx = run.x.step(dt)
      const my = run.y.step(dt)
      // Folded away: the glass is invisible long before the springs fully rest.
      moving = (mx || my) && !(run.phase === 'leave' && Math.max(run.x.position, run.y.position) < 0.01)
    }
    // The button comes back as the glass collapses into it.
    if (run.phase === 'leave' && (o.reduced() ? run.fade < 0.5 : Math.min(run.x.position, run.y.position) < 0.3)) showAnchor()
    paint(el, run)
    if (moving) {
      run.raf = requestAnimationFrame(() => frame(el, run))
      return
    }
    run.raf = 0
    const done = run.done
    run.done = null
    runs.delete(el)
    if (run.phase === 'enter') clear(el)
    else showAnchor()
    done?.()
  }

  function start(el: HTMLElement, phase: 'enter' | 'leave', done: () => void) {
    for (const old of runs.keys()) if (!old.isConnected && old !== el) runs.delete(old)
    let run = runs.get(el)
    if (!run) {
      const from = phase === 'enter' ? 0 : 1
      run = {
        x: new SpringSimulation(MORPH_OPEN_X, from, { restDelta: 0.002, restSpeed: 0.02 }),
        y: new SpringSimulation(MORPH_OPEN_Y, from, { restDelta: 0.002, restSpeed: 0.02 }),
        fade: from,
        phase,
        done: null,
        raf: 0,
        last: 0,
      }
      runs.set(el, run)
    }
    if (run.raf) cancelAnimationFrame(run.raf)
    run.phase = phase
    run.done = done
    const target = phase === 'enter' ? 1 : 0
    run.x.config = phase === 'enter' ? MORPH_OPEN_X : MORPH_CLOSE
    run.y.config = phase === 'enter' ? MORPH_OPEN_Y : MORPH_CLOSE
    run.x.setTarget(target)
    run.y.setTarget(target)
    run.last = performance.now()
    paint(el, run) // the first frame already shows the morph's start, never the full panel
    if (typeof requestAnimationFrame === 'undefined') return frame(el, run)
    const r = run
    run.raf = requestAnimationFrame(() => frame(el, r))
  }

  function stop(el: HTMLElement) {
    const run = runs.get(el)
    if (!run) return
    if (run.raf) cancelAnimationFrame(run.raf)
    run.raf = 0
    run.done = null
  }

  return {
    enter(el, done) {
      el.style.pointerEvents = '' // a surface re-entering (v-show, a reused element) takes input again
      hideAnchor()
      start(el, 'enter', done)
    },
    leave(el, done) {
      // A closing menu takes no input: the button underneath must be reachable as soon as it shows.
      el.style.pointerEvents = 'none'
      start(el, 'leave', done)
    },
    // Interrupted (closed while opening): keep the springs, so the leave continues from here.
    cancel: stop,
    dispose() {
      for (const el of runs.keys()) stop(el)
      runs.clear()
      showAnchor()
    },
  }
}
