import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { SpringSimulation, suppressNextClick, type SpringConfig } from '@wavekit/core'
import type { GlassPreference } from '../context.ts'
import { useReducedMotion } from './useReducedMotion.ts'

/**
 * The travelling selection capsule — the glass tabs' lens, simplified for navigation (§32).
 *
 * On a glass `WNavigationBar` / `WNavigationRail` / `WNavigationDrawer` the active destination is
 * not its own pill that fades in place: one absolutely positioned capsule *springs* between the
 * destinations (as the glass tabs' lens travels between tabs), tinted see-through so the content
 * glows through. The capsule is measured against the active item's indicator box, so it follows
 * selection changes, collapse/expand, hidden labels and resizes (a ResizeObserver on the list).
 *
 * Motion (§32): the capsule moves on a JavaScript `SpringSimulation` — the glass tabs' lens, which
 * the user held up as the standard, moves the same way — never on CSS transitions retargeted mid
 * flight (a size transition restarted on every stream tick read as jumps). Only ONE axis springs:
 * `x` on a bar, `y` on a rail or drawer. The other axis and the capsule's size are fluid CSS that
 * rides the panel's own width spring (insets from the container's edges), so a rail that expands
 * or collapses carries the capsule with it, perfectly in sync, at zero JavaScript cost per frame.
 * A non-fluid capsule (the bar) gets its size measured (a bar never morphs).
 *
 * Drag (§33): the bubble is draggable, as the tabs' lens is. A press on the *active* destination
 * (and only there — the rest of the list scrolls) becomes a drag past the slop; the capsule
 * follows the pointer along the travel axis, and release selects the destination nearest the
 * capsule (the click the release would fire is suppressed). A short press is a tap and selects
 * through the normal click.
 *
 * The styles start empty and the first measurement is painted before the capsule is ready, so the
 * first paint never animates from 0/0.
 */

/** UIKit-style spring: `response` (s) and damping fraction (the tabs' helper). */
function uikit(response: number, dampingFraction: number): SpringConfig {
  const w = (2 * Math.PI) / response
  return { stiffness: w * w, damping: 2 * dampingFraction * w, mass: 1 }
}

/** A selection's travel: the glass tabs' MOVE spring — quick, gently damped, essentially no bounce. */
const TRAVEL = uikit(0.4, 0.85)
/** The panel's own morph (the expressive default spatial spring: stiffness 380, ratio 0.8): an
 * expand or collapse targets this so the capsule lands exactly with the panel. */
const MORPH = uikit(0.322, 0.8)
/** A press becomes a drag past this slop (px); a smaller press is a tap. */
const DRAG_SLOP = 8
/** A release fling is capped so the settle never launches. */
const DRAG_MAX_VELOCITY = 4000
/** The capsule's breathing room around the icon + label stack (§35): half on each side. */
const LENS_PAD = 3

export interface NavLensOptions {
  /** The axis selection travels along: `'x'` (a bar) or `'y'` (a rail, a drawer). */
  axis?: 'x' | 'y'
  /** The stylesheet owns the capsule's size and inset (fluid CSS on the panel's spring): only the
   * travel axis springs. `false` measures the size (a bar: equal flex destinations). */
  fluid?: boolean
  /** Drag the bubble: called with the index (within all `.wk-nav-item`s of the list) nearest the
   * capsule at release. */
  onSelectIndex?: (index: number) => void
  /** Whether the bubble can be dragged (the glass tabs' `draggable`, on by default). A getter so
   * a prop change applies without re-binding. Taps always select. */
  draggable?: () => boolean
}

export function useNavLens(listEl: Ref<HTMLElement | null>, glass: Ref<GlassPreference | null>, { axis = 'y', fluid = true, onSelectIndex, draggable }: NavLensOptions = {}) {
  const reduced = useReducedMotion()
  const lensEl = ref<HTMLElement | null>(null)
  const lensStyle = ref<Record<string, string>>({})
  const ready = ref(false)

  const sim = new SpringSimulation(TRAVEL, 0, { restDelta: 0.05, restSpeed: 2 })
  let raf = 0
  let last = 0
  let ro: ResizeObserver | null = null
  let target = 0
  let haveTarget = false

  /* Painted straight to the element (no re-render per frame), as the tabs' lens paints. */
  function paint(): void {
    const el = lensEl.value
    if (!el) return
    const p = sim.position.toFixed(2)
    el.style.transform = axis === 'x' ? `translate3d(${p}px, 0, 0)` : `translate3d(0, ${p}px, 0)`
  }
  function frame(now: number): boolean {
    // performance.now(), not the rAF timestamp: that is the frame's start and can precede the time
    // the loop was kicked, and a negative dt makes a spring diverge (the tabs' note).
    const dt = Math.min(0.064, Math.max(0, (performance.now() - last) / 1000))
    last = now
    const moving = sim.step(dt)
    paint()
    return moving
  }
  function kick(): void {
    paint() // jumps (reduced motion, first placement) show at once; springs continue in frames
    if (typeof requestAnimationFrame === 'undefined') return
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame((now) => {
        raf = 0
        if (frame(now)) kick()
      })
    }
  }
  function stop(): void {
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
    raf = 0
  }

  function setLensEl(el: unknown): void {
    lensEl.value = el instanceof HTMLElement ? el : null
    if (lensEl.value) paint()
  }

  /* ── drag the bubble (§33) ── */
  interface Drag {
    id: number
    start: number
    last: number
    lastT: number
    v: number
    moved: boolean
    box: DOMRect
  }
  let drag: Drag | null = null
  let boundList: HTMLElement | null = null

  function mainOf(client: number, box: DOMRect, list: HTMLElement): number {
    return client - (axis === 'x' ? box.left : box.top) + (axis === 'x' ? list.scrollLeft : list.scrollTop)
  }
  function lensMainExtent(): number {
    const el = lensEl.value
    if (!el) return 0
    const b = el.getBoundingClientRect()
    return Math.max(1, axis === 'x' ? b.width : b.height)
  }
  /* The press flex (the glass tabs' frame swell, the bar's scale 1.04): a getBoundingClientRect
     during the flex reads the scaled box, and a capsule measured then would settle stale-sized
     and off-centre once the bar returns. A uniform scale about one origin scales every size and
     every difference by the same factor, so the layout values are recovered exactly by dividing
     them out. The rail and the drawer never scale (the matrix is the identity). */
  function scaleOf(el: HTMLElement): { w: number; h: number } {
    const t = typeof getComputedStyle === 'function' ? getComputedStyle(el).transform : 'none'
    if (!t || t === 'none') return { w: 1, h: 1 }
    try {
      const m = new DOMMatrixReadOnly(t)
      return { w: Math.abs(m.a) || 1, h: Math.abs(m.d) || 1 }
    } catch {
      return { w: 1, h: 1 }
    }
  }

  function onPointerDown(e: PointerEvent): void {
    const list = listEl.value
    if (!list || !glass.value || drag || reduced.value) return
    if (draggable && !draggable()) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    /* Only the active destination (the bubble) starts a drag; everywhere else the list scrolls. */
    const active = [...list.querySelectorAll<HTMLElement>('.wk-nav-item')].find((x) => x.getAttribute('aria-current') === 'page')
    if (!active || !(e.target instanceof Node) || !active.contains(e.target)) return
    drag = { id: e.pointerId, start: axis === 'x' ? e.clientX : e.clientY, last: axis === 'x' ? e.clientX : e.clientY, lastT: performance.now(), v: 0, moved: false, box: list.getBoundingClientRect() }
    const move = (ev: PointerEvent) => {
      if (!drag || ev.pointerId !== drag.id || !listEl.value) return
      const p = axis === 'x' ? ev.clientX : ev.clientY
      if (!drag.moved) {
        if (Math.abs(p - drag.start) < DRAG_SLOP) return
        drag.moved = true
        suppressNextClick(list)
        if (typeof list.setPointerCapture === 'function') {
          try {
            list.setPointerCapture(ev.pointerId)
          } catch {
            /* a stale pointer id: the window listeners still see the moves */
          }
        }
      }
      ev.preventDefault()
      const now = performance.now()
      const dt = Math.max(1, now - drag.lastT)
      // A light exponential blend keeps the release velocity off single-frame spikes.
      drag.v = 0.6 * drag.v + 0.4 * ((p - drag.last) / dt) * 1000
      drag.last = p
      drag.lastT = now
      const extent = lensMainExtent()
      const listLen = axis === 'x' ? drag.box.width : drag.box.height
      const wanted = mainOf(p, drag.box, list) - extent / 2
      sim.jumpTo(Math.max(0, Math.min(listLen - extent, wanted)))
      paint()
    }
    const settle = () => {
      if (!drag) return
      const d = drag
      drag = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      if (!d.moved) return // a tap: the click that follows selects as usual
      suppressNextClick(list)
      /* The destination nearest the capsule wins; the capsule springs the rest of the way (the
         selection's own re-measure aims the same place when the model changes). */
      const items = [...list.querySelectorAll<HTMLElement>('.wk-nav-item')]
      const el = lensEl.value
      let best = -1
      let bestD = Infinity
      if (el) {
        const lb = el.getBoundingClientRect()
        const lensCenter = axis === 'x' ? lb.left + lb.width / 2 : lb.top + lb.height / 2
        items.forEach((it, i) => {
          const b = it.getBoundingClientRect()
          const c = axis === 'x' ? b.left + b.width / 2 : b.top + b.height / 2
          const dist = Math.abs(c - lensCenter)
          if (dist < bestD) {
            bestD = dist
            best = i
          }
        })
      }
      if (best >= 0) {
        const ind = items[best]!.querySelector<HTMLElement>('.wk-nav-item__indicator') ?? items[best]!
        const ib = ind.getBoundingClientRect()
        /* The release target is measured NOW, against the list's live box and scale — drag.box
           predates the flex, and a capsule that settles during it would land off-centre. */
        const fresh = list.getBoundingClientRect()
        const sc = scaleOf(list)
        sim.velocity = Math.max(-DRAG_MAX_VELOCITY, Math.min(DRAG_MAX_VELOCITY, d.v))
        sim.setTarget(((axis === 'x' ? ib.left - fresh.left : ib.top - fresh.top)) / (axis === 'x' ? sc.w : sc.h) + (axis === 'x' ? list.scrollLeft : list.scrollTop))
        kick()
        onSelectIndex?.(best)
      }
    }
    const up = (ev: PointerEvent) => {
      if (drag && ev.pointerId !== drag.id) return
      settle()
    }
    const cancel = (ev: PointerEvent) => {
      if (drag && ev.pointerId !== drag.id) return
      settle()
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }

  function measure(opts: { morph?: boolean; jump?: boolean } = {}): void {
    const list = listEl.value
    if (!list || !glass.value || typeof window === 'undefined') return
    const item = [...list.querySelectorAll<HTMLElement>('.wk-nav-item')].find((x) => x.getAttribute('aria-current') === 'page')
    const ind = item?.querySelector<HTMLElement>('.wk-nav-item__indicator')
    if (!item || !ind) {
      ready.value = false
      haveTarget = false
      return
    }
    /* Offsets against the list's own box — physical px, RTL-safe, corrected for the list's scroll
       (the capsule is absolutely positioned in the scrolled content, so it travels with it). */
    const listBox = list.getBoundingClientRect()
    const box = ind.getBoundingClientRect()
    const sc = scaleOf(list)
    /* The bubble encloses the icon AND the text (§34): a below-icon label (collapsed rail, bar)
       belongs inside the capsule, as iOS 26's does — the capsule spans the indicator's top to the
       label's bottom. An inline label (expanded rail, drawer) is inside the indicator already.
       Fluid capsules get the height as a variable written straight to the element (the stylesheet
       owns the rest); measured ones (the bar) get it in the reactive style. Heights divide by the
       transform's y scale, widths by its x scale (the press flex, above). */
    const below = item.querySelector<HTMLElement>(':scope > .wk-nav-item__label')
    const stackH = Math.max(box.height, (below ? below.getBoundingClientRect().bottom : box.bottom) - box.top) / sc.h
    if (!fluid) {
      const w = `${(box.width / sc.w + LENS_PAD * 2).toFixed(1)}px`
      const h = `${(stackH + LENS_PAD * 2).toFixed(1)}px`
      const y = `${((axis === 'x' ? box.top - listBox.top : 0) / sc.h - LENS_PAD + (axis === 'x' ? list.scrollTop : 0)).toFixed(1)}px`
      const st = lensStyle.value
      if (st.inlineSize !== w || st.blockSize !== h || st.insetBlockStart !== y) lensStyle.value = { inlineSize: w, blockSize: h, insetBlockStart: y }
    } else {
      lensEl.value?.style.setProperty('--_lens-h', `${(stackH + LENS_PAD * 2).toFixed(1)}px`)
    }
    /* The capsule rides the travel axis with LENS_PAD of breathing room on every side (§35). */
    const main = (axis === 'x' ? box.left - listBox.left : box.top - listBox.top) / (axis === 'x' ? sc.w : sc.h) + (axis === 'x' ? list.scrollLeft : list.scrollTop) - LENS_PAD
    // A stream of resize events (an expanding rail) re-measures constantly; the travel axis does
    // not move, so nothing retargets and the capsule rides the panel undisturbed.
    if (haveTarget && Math.abs(main - target) <= 1) return
    target = main
    if (!ready.value || opts.jump || reduced.value) {
      ready.value = true
      sim.jumpTo(main)
      paint()
    } else {
      ready.value = true
      sim.config = opts.morph ? MORPH : TRAVEL
      sim.setTarget(main)
      kick()
    }
    haveTarget = true
  }

  onMounted(() => {
    measure()
    const list = listEl.value
    if (list) {
      boundList = list
      list.addEventListener('pointerdown', onPointerDown)
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => measure())
        ro.observe(list)
      }
    }
  })
  onBeforeUnmount(() => {
    ro?.disconnect()
    boundList?.removeEventListener('pointerdown', onPointerDown)
    boundList = null
    stop()
  })
  watch([glass, () => listEl.value], () =>
    nextTick(() => {
      const list = listEl.value
      if (list !== boundList) {
        boundList?.removeEventListener('pointerdown', onPointerDown)
        boundList = list
        list?.addEventListener('pointerdown', onPointerDown)
      }
      measure({ jump: true })
    }),
  )

  return { setLensEl, lensStyle, lensReady: ready, measureLens: measure }
}
