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
 *   like a liquid blob rather than scaling. Neither overshoots: the panel arrives at its size and
 *   stays there (an overshoot shows as extra height under the menu that is taken back late, and the
 *   last of it vanished in one step when the motion's styles came off).
 * - The rows come into focus once the glass is mostly open, and fade out before it folds away.
 * - Reduced motion: nothing grows or stretches; the panel and the button cross-fade in place.
 *
 * Two motions (`WMenu glassMotion`):
 * - `grow` (default): the clip grows out of the button on two springs, as above.
 * - `drop`: the iOS opening as Glisse measured it frame by frame (see `dropFrame`): the button's
 *   glass draws in, falls away as a drop leaning back towards the button, fills out into a capsule
 *   and squares up into the card last; the button's icon goes with it and is lost in it, and the
 *   rows are laid out inside, clipped to it and coming into focus. Closing runs it back, slower.
 *
 * Either way the glass's lit rim (painted for the whole card) stays off while the shape moves (the
 * rim layer's hairlines are its edge) and comes in as it lands, so the card it settles as is the one
 * it already looks.
 */
import { layoutRect, SpringSimulation, type SpringConfig } from '@wavekit/core'
import type { PopoverMotion } from '../WPopover/WPopover.vue'
import type { GlassMenuMotion } from './types.ts'

export type { GlassMenuMotion }

/** UIKit-style spring: `response` (s) and damping fraction. */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}
/** Width, then height (critically damped: they arrive without passing it, landed by about 0.42 s and 0.5 s). */
export const MORPH_OPEN_X = uikit(0.5, 0.94)
export const MORPH_OPEN_Y = uikit(0.54, 1)
export const MORPH_CLOSE = uikit(0.3, 1)


/**
 * The drop's spring, opening: critically damped (ω = 13 /s), so it eases out of the button, never
 * passes the card and comes to rest without a last step (95 % in ≈ 360 ms, at rest by ≈ 600 ms).
 * Glisse's (600, 46) runs the fall in four frames at 60 Hz; this one gives it about twelve.
 */
export const DROP_OPEN: SpringConfig = { stiffness: 170, damping: 26, mass: 1 }
/**
 * The lean follows the measured tilt on a spring of its own (ω = 40 /s, ζ = 0.75): the liquid's
 * inertia. Read straight off the curve, the lean would snap through most of its tilt in a frame or
 * two; followed, it builds over several frames, peaks at about 6° as the drop fills out and settles
 * with a slight sway back.
 */
export const DROP_LEAN: SpringConfig = { stiffness: 1600, damping: 60, mass: 1 }
/** Closing: slower and springier (ζ ≈ 0.7), and over as it first passes its start (≈ 300 ms): gone at once. */
export const DROP_CLOSE: SpringConfig = { stiffness: 121, damping: 15.4, mass: 1 }

/*
 * Read off an iOS menu opening frame by frame against how far the spring has run, a twentieth at a
 * time (Glisse): how many degrees the glass leans. (The fall and the draw-in Glisse measured with it
 * are now smooth humps in `dropFrame`: as measured, they came back in the last fifth of the motion —
 * the slowest part of a spring — so the card's top crept up for a dozen frames after it looked open.)
 */
export const DROP_TILT = [0, 0.4, 0.8, 4.5, 9.5, 11.1, 10.1, 8.4, 6.8, 4.9, 2.9, 1.9, 1.1, 0.2, 0, 0, 0, 0, 0, 0, 0]
/**
 * How far a spring has run when the shape is all there. A critically damped spring eases into its
 * target exponentially: its last 2 % takes as long as its first half, and edges crawling over it read
 * as extra height being taken back long after the menu looked open (the end of the run then cleared
 * what was left in one step). So the shape finishes here, still moving (≈ 1 px a frame), and the run
 * ends with it: nothing changes after the menu has landed.
 */
export const LANDED_AT = 0.98
/** The measured tilt is softened to this share (≈ 7.8° at most; the menu's lean spring trims it further). */
const TILT_SCALE = 0.7
const LEAN = Math.max(...DROP_TILT) * TILT_SCALE
/** The lean (degrees) the drop has at `t`: the measured tilt, softened. */
export const dropTilt = (t: number) => sampleCurve(DROP_TILT, t) * TILT_SCALE
/** 0 → 1 with zero slope at both ends (`x` clamped to 0 … 1). */
const smooth = (x: number) => {
  const v = Math.min(1, Math.max(0, x))
  return v * v * (3 - 2 * v)
}
/** 0 → 1 → 0 over `x` = 0 … 1, flat at both ends. */
const hump = (x: number) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) ** 2)

/**
 * A sampled curve at `at` (0 … 1): through every sample, smooth between them (a monotone cubic: no
 * overshoot past its neighbours, flat where the curve turns). Linear steps would show as kinks — a
 * lean that changes speed abruptly every twentieth of the motion.
 */
export function sampleCurve(points: readonly number[], at: number): number {
  const n = points.length - 1
  const x = Math.min(1, Math.max(0, at)) * n
  const i = Math.min(n - 1, Math.floor(x))
  const u = x - i
  const p = (k: number) => points[Math.min(n, Math.max(0, k))]!
  // Fritsch–Butland tangents: the harmonic mean of the neighbouring slopes, 0 at a turn.
  const slope = (k: number) => {
    if (k <= 0) return p(1) - p(0)
    if (k >= n) return p(n) - p(n - 1)
    const d0 = p(k) - p(k - 1)
    const d1 = p(k + 1) - p(k)
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1)
  }
  const u2 = u * u
  const u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * p(i) + (u3 - 2 * u2 + u) * slope(i) + (-2 * u3 + 3 * u2) * p(i + 1) + (u3 - u2) * slope(i + 1)
}

export interface DropGeometry {
  /** The open panel's size. */
  width: number
  height: number
  /** The button's box in the panel's coordinates (the panel covers it). */
  anchor: { left: number; top: number; right: number; bottom: number }
  /** The button's corner radius and the open panel's. */
  anchorRadius: number
  radius: number
  leaving: boolean
}

export interface DropFrame {
  /** The glass's box in the panel's coordinates. */
  left: number
  top: number
  width: number
  height: number
  /** Degrees, clockwise. */
  lean: number
  /** Corner radii: horizontal for all four, vertical at the top (`head`) and the bottom (`foot`). */
  corner: number
  head: number
  foot: number
  /** 0 … 1 as the corners come to the card's: the lit rim comes in with it. */
  landed: number
  /** Held by the button's right edge (else its left), rising from its foot (else falling from its top). */
  heldRight: boolean
  up: boolean
  surfaceOpacity: number
  anchorOpacity: number
  glyph: { opacity: number; blur: number; scale: number }
  /** The rows: laid out from the glass's top (its foot, rising) about its middle at `scale`. */
  content: { opacity: number; blur: number; scale: number; left: number; top: number }
}

/**
 * One frame of the drop, at spring value `value` (0 = the button, 1 = the open panel), after Glisse's
 * menu (iOS measured): the glass draws in to about two thirds before it grows; falls away as far as
 * the curve says, leaning back towards the button; taller than it is wide while it falls (an egg,
 * narrow at its head, towards the button); a capsule whose corners tighten to the card's only as it
 * lands. Held by the button edge the panel is aligned to, so it works for either alignment, either
 * direction and a panel that rises from the button's foot. `lean` (degrees) overrides the measured
 * tilt (the menu passes its lean spring's value); the egg's shape goes with it.
 */
export function dropFrame(value: number, g: DropGeometry, lean?: number): DropFrame {
  const t = clamp01(value)
  const W = g.width
  const H = g.height
  const heldRight = Math.abs(W - g.anchor.right) < Math.abs(g.anchor.left)
  const up = Math.abs(H - g.anchor.bottom) < Math.abs(g.anchor.top)
  const side = (heldRight ? 1 : -1) * (up ? -1 : 1)
  // Worked out held by the button's top-left corner, then turned over (a panel that rises from the
  // button's foot) and mirrored (one held by the button's right edge) as the geometry asks.
  const a = {
    left: heldRight ? W - g.anchor.right : g.anchor.left,
    top: up ? H - g.anchor.bottom : g.anchor.top,
  }
  const aw = Math.max(1, g.anchor.right - g.anchor.left)
  const ah = Math.max(1, g.anchor.bottom - g.anchor.top)
  // Width runs a little ahead of height (a liquid flows out before it fills down), both from rest,
  // and both are there by 98 % of the spring: its last 2 % takes as long as the first half (it
  // eases in exponentially), and the edges crawling over it read as extra height being taken back.
  const p = clamp01(t / LANDED_AT)
  const gx = clamp01((p - 0.08) / 0.92) ** 1.2
  const gy = clamp01((p - 0.16) / 0.84) ** 1.3
  // The button's glass draws in a little as it lets go…
  const dip = t < 0.32 ? Math.sin((Math.PI * t) / 0.32) ** 2 : 0
  const width = Math.min(W, aw * (1 - 0.16 * dip) + (W - aw) * gx)
  // …falls away a little and comes back, smoothly (a hump: no edge ever snaps back at the end)…
  const fall = Math.min(0.5 * ah, 0.08 * Math.max(0, H - ah), 20) * hump(t / 0.75)
  const top0 = a.top * (1 - gy) + fall
  // …and is taller than it is wide while it does (a drop), grown into from the button's own height.
  const tall = ah + (width * 1.3 - ah) * smooth(t / 0.22)
  const height = Math.min(H, H - top0, Math.max(ah + (H - ah) * gy, tall))
  const top = clamp(top0, 0, H - height)
  // Its outer edge draws in towards the held one, then lets go.
  const pull = 0.25 * aw * hump(t / 0.6)
  const left = clamp(a.left * (1 - gx) + pull, 0, W - width)
  // The lean (degrees, towards the button): the measured curve (softened), or the run's spring following it.
  const tilt = lean ?? dropTilt(t)
  // The button's own corners, a capsule at once, and the card's gradually over the second half.
  const capsule = Math.min(width, height) / 2
  const start = Math.min(capsule, g.anchorRadius + (capsule - g.anchorRadius) * smooth(t / 0.15))
  const corner = Math.min(start + (g.radius - start) * smooth((p - 0.5) / 0.5), width / 2, height / 2)
  const egg = clamp01(tilt / LEAN)
  const head = corner + (0.62 * height - corner) * egg
  const foot = corner + (0.38 * height - corner) * egg
  // The rows are a little larger than the glass they're in until it is most of the card's width.
  const scale = W ? Math.min(1, (1.2 * width) / W) : 1
  const x = heldRight ? W - left - width : left
  const y = up ? H - top - height : top
  const fade = smooth(t / 0.15)
  return {
    left: x,
    top: y,
    width,
    height,
    lean: side * tilt || 0, // never -0
    corner,
    head: up ? foot : head,
    foot: up ? head : foot,
    landed: smooth((p - 0.82) / 0.18),
    heldRight,
    up,
    surfaceOpacity: fade,
    anchorOpacity: 1 - fade,
    glyph: { opacity: 1 - smooth((t - 0.03) / 0.2), blur: 4 * smooth(t / 0.22), scale: width / aw },
    content: {
      opacity: g.leaving ? smooth((t - 0.5) / 0.5) : smooth((t - 0.3) / 0.5),
      blur: 5 * (1 - gx),
      scale,
      left: x + (width - W * scale) / 2,
      top: up ? y + height - H * scale : y,
    },
  }
}
/** Reduced-motion cross-fade (ms). */
const FADE_MS = 150

export interface GlassMorphOptions {
  /** The element the menu opens from. */
  anchor: () => HTMLElement | null | undefined
  /** Hide the anchor while the menu is up (its glass became the menu). */
  hideSource: () => boolean
  reduced: () => boolean
  /** The open panel's corner radius (px). */
  radius: number
  /** Which motion a run starts with (default `grow`). */
  motion?: () => GlassMenuMotion
}

interface Run {
  kind: GlassMenuMotion
  x: SpringSimulation
  y: SpringSimulation
  /** The drop's spring, and its lean following the measured tilt (see DROP_LEAN). */
  t: SpringSimulation
  lean: SpringSimulation
  /** The button's icon, carried by the drop. */
  glyph: HTMLElement | null
  /** Reduced-motion fade progress, 0 … 1. */
  fade: number
  phase: 'enter' | 'leave'
  done: (() => void) | null
  raf: number
  /** The last frame's timestamp (ms); -1 before the first frame. */
  last: number
  /** The layout the frames are painted against, read once per run (see `measure`). */
  geo: Geometry | null
}

/**
 * Everything a frame needs from layout, read once as a run starts. Read per frame, it would be read
 * right after the previous frame's writes (and between this frame's), so every frame would force a
 * style and layout pass — the stalls a 60 fps morph cannot afford.
 */
interface Geometry {
  /** The surface's layout size. */
  W: number
  H: number
  /** The button's layout box in the surface's coordinates, and its corner radius. */
  box: { left: number; right: number; top: number; bottom: number }
  radius: number
  /** The surface's transform origin (px). */
  ox: number
  oy: number
  /** The rows' layout offset in the surface. */
  lx: number
  ly: number
  /** The surface's inline position when read (it changes if WPopover repositions it). */
  at: string
}

/** A frame's longest step (s): a stalled frame slows the motion for a moment rather than skipping it. */
const MAX_STEP = 0.04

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

  /** `perFrame`: the drop sets the button's opacity frame by frame (it fades as the glass leaves it). */
  function hideAnchor(perFrame = false) {
    const a = o.anchor()
    if (!a || !o.hideSource()) return
    if (hidden && hidden.el !== a) showAnchor()
    if (!hidden) hidden = { el: a, opacity: a.style.opacity, transition: a.style.transition }
    a.style.transition = perFrame ? 'none' : 'opacity 90ms linear'
    if (!perFrame) a.style.opacity = '0'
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

  /**
   * Clip the glass to `sides` (px in from the top, right, bottom and left) with corners `rad` (px, or
   * a border-radius value), or unclip. The lit rim, painted for the whole card, shows only as much
   * as `landed` (0 … 1): while the shape moves, the rim layer's hairlines are its edge.
   */
  const CLIP_VARS = ['--_clip-t', '--_clip-r', '--_clip-b', '--_clip-l'] as const

  function clipGlass(glass: HTMLElement, sides: [number, number, number, number] | null, rad: number | string = 0, landed = 1) {
    const lens = glass.querySelector<HTMLElement>(':scope > .wk-glass__lens')
    const backdrop = lens?.querySelector<HTMLElement>(':scope > .wk-glass__backdrop')
    const inner = glass.querySelector<HTMLElement>(':scope > .wk-glass__content')
    const lit = glass.querySelector<HTMLElement>(':scope > .wk-glass__rim')
    const round = typeof rad === 'string' ? rad : `${Math.max(0, rad)}px`
    if (lit) {
      // A filter, not opacity: WGlass owns the span's opacity (the rim's strength). A leaf: no backdrop root.
      lit.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
      lit.style.filter = sides && landed < 1 ? `opacity(${Math.round(landed * 1000) / 1000})` : ''
    }
    if (lens && backdrop) {
      // Adhering glass: the lens takes the shape (its rounded overflow clip), and the refraction layer
      // is shifted back by as much, so it stays where it was and its filter keeps its geometry. A
      // clip-path on the layer would not do: Chromium clips a backdrop filter's output to the clip's
      // bounding box only, which shows the full panel's lit rim in the square corners.
      // The layer is placed by its CSS from these variables (and its reach, set by WGlass): one
      // write per frame, which no re-render of WGlass can undo for a frame.
      glass.style.clipPath = ''
      CLIP_VARS.forEach((name, i) => (sides ? lens.style.setProperty(name, `${sides[i]}px`) : lens.style.removeProperty(name)))
      lens.style.inset = sides ? sides.map((v) => `${v}px`).join(' ') : ''
      lens.style.borderRadius = sides ? round : ''
      if (inner) inner.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
    } else {
      glass.style.clipPath = sides ? `inset(${sides.map((v) => `${v}px`).join(' ')} round ${round})` : ''
      if (inner) inner.style.clipPath = ''
    }
  }

  function clear(el: HTMLElement, run?: Run) {
    const { glass, rim, content } = parts(el)
    el.style.opacity = ''
    el.style.removeProperty('--_fade')
    el.style.scale = ''
    el.style.rotate = ''
    el.style.translate = ''
    if (glass) {
      clipGlass(glass, null)
      const inner = glass.querySelector<HTMLElement>(':scope > .wk-glass__content')
      if (inner) inner.style.overflow = ''
    }
    if (rim) {
      rim.style.inset = ''
      rim.style.borderRadius = ''
    }
    if (content) {
      content.style.opacity = ''
      content.style.transform = ''
      content.style.transformOrigin = ''
      content.style.filter = ''
    }
    run?.glyph?.remove()
    if (run) run.glyph = null
  }

  /**
   * Read the layout a run paints against (see `Geometry`), before its first frame writes anything.
   * The button's layout box, so a press scale never moves the start.
   */
  function measure(el: HTMLElement): Geometry {
    const W = el.offsetWidth
    const H = el.offsetHeight
    const sx = parseFloat(el.style.left)
    const sy = parseFloat(el.style.top)
    const r = Number.isFinite(sx) && Number.isFinite(sy) ? null : el.getBoundingClientRect()
    const left = r ? r.left : sx
    const top = r ? r.top : sy
    const anchor = o.anchor()
    const a = anchor ? layoutRect(anchor) : null
    const box = a
      ? { left: clamp(a.x - left, 0, W), right: clamp(a.x + a.width - left, 0, W), top: clamp(a.y - top, 0, H), bottom: clamp(a.y + a.height - top, 0, H) }
      : { left: W / 2, right: W / 2, top: 0, bottom: 0 }
    const radius = anchor ? cornerRadius(anchor, box.right - box.left, box.bottom - box.top) : 0
    const [ox = 0, oy = 0] = getComputedStyle(el).transformOrigin.split(' ').map((v) => parseFloat(v) || 0)
    let lx = 0
    let ly = 0
    for (let n: HTMLElement | null = parts(el).content; n && n !== el; n = n.offsetParent as HTMLElement | null) {
      lx += n.offsetLeft
      ly += n.offsetTop
    }
    return { W, H, box, radius, ox, oy, lx, ly, at: `${el.style.left} ${el.style.top}` }
  }

  /** The run's layout; read again only if the surface was moved (WPopover repositions on scroll). */
  function geometry(el: HTMLElement, run: Run): Geometry {
    if (!run.geo || run.geo.at !== `${el.style.left} ${el.style.top}`) run.geo = measure(el)
    return run.geo
  }

  /**
   * Fade the glass in (0 … 1). Never by the surface's (or the lens's) opacity: an ancestor's opacity
   * makes it the refraction layer's backdrop root, so the glass would refract nothing until fully
   * opaque and then snap into focus. The menu's CSS gives each painted layer this opacity instead.
   */
  function fade(el: HTMLElement, v: number) {
    if (v >= 1) el.style.removeProperty('--_fade')
    else el.style.setProperty('--_fade', String(Math.round(v * 1000) / 1000))
  }

  /** The button's icon (its first SVG, else its text), to travel with the drop. */
  function makeGlyph(el: HTMLElement): HTMLElement | null {
    const a = o.anchor()
    if (!a || !o.hideSource()) return null
    const glyph = document.createElement('span')
    glyph.className = 'wk-menu__glyph'
    glyph.setAttribute('aria-hidden', 'true')
    const cs = getComputedStyle(a)
    const svg = a.querySelector('svg')
    if (svg) {
      const copy = svg.cloneNode(true) as SVGElement
      const ss = getComputedStyle(svg)
      copy.removeAttribute('id')
      copy.style.width = ss.width
      copy.style.height = ss.height
      glyph.append(copy)
    } else {
      glyph.textContent = (a.textContent ?? '').trim()
      glyph.style.font = cs.font
      glyph.style.letterSpacing = cs.letterSpacing
      glyph.style.whiteSpace = 'nowrap'
    }
    glyph.style.color = cs.color
    // Physical: the drop is placed in the surface's own (left-to-right) coordinates.
    glyph.style.left = '0'
    glyph.style.top = '0'
    el.append(glyph)
    return glyph
  }

  function paintDrop(el: HTMLElement, run: Run) {
    const { glass, rim, content } = parts(el)
    const g = geometry(el, run)
    const { W, H, box } = g
    const f = dropFrame(run.t.position, { width: W, height: H, anchor: box, anchorRadius: g.radius, radius: o.radius, leaving: run.phase === 'leave' }, run.lean.position)
    const sides: [number, number, number, number] = [f.top, W - f.left - f.width, H - f.top - f.height, f.left]
    const radii = `${f.corner}px / ${f.head}px ${f.head}px ${f.foot}px ${f.foot}px`
    if (glass) {
      clipGlass(glass, sides, radii, f.landed)
      // The rows are laid out past the glass for a moment: clipped, never a scrollbar.
      const inner = glass.querySelector<HTMLElement>(':scope > .wk-glass__content')
      if (inner) inner.style.overflow = 'hidden'
    }
    if (rim) {
      rim.style.inset = sides.map((v) => `${v}px`).join(' ')
      rim.style.borderRadius = radii
    }
    // Lean about the drop's centre. The surface's transform-origin is WPopover's (the button's
    // centre), so the turn about it is moved back: translate = d − R·d, d = centre − origin.
    const cx = f.left + f.width / 2
    const cy = f.top + f.height / 2
    const th = (f.lean * Math.PI) / 180
    const dx = cx - g.ox
    const dy = cy - g.oy
    el.style.scale = ''
    const turned = Math.abs(f.lean) >= 0.001
    el.style.rotate = turned ? `${Math.round(f.lean * 1000) / 1000}deg` : ''
    el.style.translate = turned ? `${dx - (dx * Math.cos(th) - dy * Math.sin(th))}px ${dy - (dx * Math.sin(th) + dy * Math.cos(th))}px` : ''
    fade(el, f.surfaceOpacity)
    if (hidden) hidden.el.style.opacity = String(f.anchorOpacity)
    const glyph = run.glyph
    if (glyph) {
      const gw = box.right - box.left
      const gh = box.bottom - box.top
      glyph.style.width = `${gw}px`
      glyph.style.height = `${gh}px`
      glyph.style.opacity = String(f.glyph.opacity)
      glyph.style.filter = f.glyph.blur ? `blur(${Math.round(f.glyph.blur * 100) / 100}px)` : ''
      glyph.style.transform = `translate(${cx - gw / 2}px, ${cy - gh / 2}px) scale(${f.glyph.scale})`
      glyph.style.visibility = f.glyph.opacity > 0 ? '' : 'hidden'
    }
    if (content) {
      // From the list's own place in the surface to the drop's layout of it (origin: its top-left).
      const c = f.content
      content.style.opacity = String(c.opacity)
      content.style.transformOrigin = '0 0'
      content.style.transform = `translate(${c.left + g.lx * c.scale - g.lx}px, ${c.top + g.ly * c.scale - g.ly}px) scale(${c.scale})`
      // Invisible rows are not blurred (a blur on a large layer is the frame's costliest paint).
      content.style.filter = c.blur > 0.01 && c.opacity > 0 ? `blur(${Math.round(c.blur * 100) / 100}px)` : ''
    }
  }

  function paint(el: HTMLElement, run: Run) {
    const { glass, rim, content } = parts(el)
    if (o.reduced()) {
      fade(el, run.fade)
      // The lit rim's opacity is WGlass's (its strength): it fades by a filter, as the morphs land it.
      const lit = glass?.querySelector<HTMLElement>(':scope > .wk-glass__rim')
      if (lit) lit.style.filter = run.fade < 1 ? `opacity(${Math.round(run.fade * 1000) / 1000})` : ''
      return
    }
    if (run.kind === 'drop') return paintDrop(el, run)
    const px = run.x.position
    const py = run.y.position
    // Where the button is, in surface coordinates (the part the panel covers).
    const g = geometry(el, run)
    const { W, H } = g
    const { left: fx0, right: fx1, top: fy0, bottom: fy1 } = g.box
    const qx = clamp01(px / LANDED_AT)
    const qy = clamp01(py / LANDED_AT)
    const x0 = fx0 * (1 - qx)
    const x1 = fx1 + (W - fx1) * qx
    const y0 = fy0 * (1 - qy)
    const y1 = fy1 + (H - fy1) * qy
    const q = Math.min(qx, qy)
    // A liquid blob, not a growing box: from the button's corners to a capsule at once, and into the
    // card's corners over the second half (as the drop does).
    const capsule = Math.min(x1 - x0, y1 - y0) / 2
    const blob = Math.min(capsule, g.radius + (capsule - g.radius) * smooth(q / 0.15))
    const rad = Math.min(blob + (o.radius - blob) * smooth((q - 0.5) / 0.5), capsule)
    const inset = `${y0}px ${W - x1}px ${H - y1}px ${x0}px`
    if (glass) clipGlass(glass, [y0, W - x1, H - y1, x0], rad, clamp01((q - 0.85) / 0.15) ** 2)
    if (rim) {
      rim.style.inset = inset
      rim.style.borderRadius = `${Math.max(0, rad)}px`
    }
    el.style.scale = ''
    // Glass materialises over the first stretch of the morph (no pop at the button's rect)…
    fade(el, smooth(q / 0.15))
    // …and the rows come into focus once it is mostly open (and leave before it folds away).
    if (content) {
      const shown = smooth((q - 0.35) / 0.5)
      const blur = run.phase === 'enter' ? 4 * (1 - smooth((q - 0.35) / 0.6)) : 0
      content.style.opacity = String(Math.round(shown * 1000) / 1000)
      content.style.filter = blur > 0.01 && shown > 0 ? `blur(${Math.round(blur * 100) / 100}px)` : ''
    }
  }

  function frame(el: HTMLElement, run: Run, ts?: number) {
    if (!el.isConnected) return stop(el)
    // The frame's own timestamp (when it will show), not when this script happens to run; the first
    // frame takes one frame's step, however long the mount before it took — else a slow first frame
    // (a cold glass building its maps) would skip the start of the motion, the part that is the drop.
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : performance.now()
    const dt = run.last < 0 ? 1 / 60 : Math.min(MAX_STEP, Math.max(0, (now - run.last) / 1000))
    run.last = now
    let moving: boolean
    if (o.reduced()) {
      run.fade = clamp01(run.fade + ((run.phase === 'enter' ? 1 : -1) * dt * 1000) / FADE_MS)
      moving = run.phase === 'enter' ? run.fade < 1 : run.fade > 0
    } else if (run.kind === 'drop') {
      // Closing is over as the spring first passes its start: the glass is gone at once.
      const going = run.t.step(dt)
      run.lean.setTarget(dropTilt(run.t.position))
      const swaying = run.lean.step(dt)
      // Opening is over once the shape has landed and the lean has settled (see LANDED_AT).
      const landed = run.phase === 'enter' ? run.t.position >= LANDED_AT && !swaying : run.t.position <= 0
      moving = (going || swaying) && !landed
    } else {
      const mx = run.x.step(dt)
      const my = run.y.step(dt)
      // Folded away: the glass is invisible long before the springs fully rest.
      moving =
        (mx || my) &&
        !(run.phase === 'leave' ? Math.max(run.x.position, run.y.position) < 0.01 : Math.min(run.x.position, run.y.position) >= LANDED_AT)
    }
    // The button comes back as the glass collapses into it (the drop fades it in frame by frame).
    if (run.phase === 'leave' && (o.reduced() ? run.fade < 0.5 : run.kind === 'grow' && Math.min(run.x.position, run.y.position) < 0.3)) showAnchor()
    paint(el, run)
    if (moving) {
      run.raf = requestAnimationFrame((t) => frame(el, run, t))
      return
    }
    run.raf = 0
    const done = run.done
    run.done = null
    runs.delete(el)
    if (run.phase === 'enter') clear(el, run)
    else {
      run.glyph?.remove()
      run.glyph = null
      showAnchor()
    }
    done?.()
  }

  function start(el: HTMLElement, phase: 'enter' | 'leave', done: () => void) {
    for (const old of runs.keys()) if (!old.isConnected && old !== el) runs.delete(old)
    let run = runs.get(el)
    if (!run) {
      const from = phase === 'enter' ? 0 : 1
      run = {
        kind: o.motion?.() ?? 'grow',
        x: new SpringSimulation(MORPH_OPEN_X, from, { restDelta: 0.0005, restSpeed: 0.005 }),
        y: new SpringSimulation(MORPH_OPEN_Y, from, { restDelta: 0.0005, restSpeed: 0.005 }),
        t: new SpringSimulation(DROP_OPEN, from, { restDelta: 0.0005, restSpeed: 0.005 }),
        lean: new SpringSimulation(DROP_LEAN, 0, { restDelta: 0.01, restSpeed: 0.1 }),
        glyph: null,
        fade: from,
        phase,
        done: null,
        raf: 0,
        last: -1,
        geo: null,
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
    run.t.config = phase === 'enter' ? DROP_OPEN : DROP_CLOSE
    run.t.setTarget(target)
    if (run.kind === 'drop' && !o.reduced()) {
      hideAnchor(true)
      if (!run.glyph?.isConnected) run.glyph = makeGlyph(el)
    }
    run.last = -1
    // Read once, now: the button already in its resting shape (hideAnchor), nothing written yet.
    run.geo = measure(el)
    paint(el, run) // the first frame already shows the morph's start, never the full panel
    if (typeof requestAnimationFrame === 'undefined') return frame(el, run)
    const r = run
    run.raf = requestAnimationFrame((t) => frame(el, r, t))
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
      if ((runs.get(el)?.kind ?? o.motion?.() ?? 'grow') === 'grow' || o.reduced()) hideAnchor()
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
      for (const [el, run] of runs) {
        stop(el)
        run.glyph?.remove()
      }
      runs.clear()
      showAnchor()
    },
  }
}
