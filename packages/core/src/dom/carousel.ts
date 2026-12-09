/**
 * Material 3 carousel geometry ("keylines"), framework-neutral.
 *
 * Items sit in a plain scroll container at uniform slots (`step = large + gap`), so native scrolling,
 * snapping, trackpads and screen readers all work unchanged. Each item then draws a *mask* whose size
 * and position are interpolated from where its slot currently is relative to the viewport: large in
 * the focal range, shrinking through medium to small toward the edges and packing against its
 * neighbours. Only the mask changes — the content keeps the large size and is centred in the mask.
 *
 * Layouts:
 *  - `multi-browse`: large items, one medium, one small ([L…L M S]); at the end of the scroll the
 *    arrangement mirrors ([S M L…L]) so the last item becomes large.
 *  - `hero` (`align: 'start'`): [L S] → [S L] at the end. `align: 'center'`: [S L S] with
 *    padding on both sides so every item can be centred.
 *  - `uncontained` and `full-screen` need no masking (plain sizes; see the stylesheet).
 */

export type CarouselLayout = 'multi-browse' | 'uncontained' | 'hero' | 'full-screen'

export interface CarouselKeyline {
  /** Uniform slot offset from the viewport start (px). */
  u: number
  /** Mask start offset from the viewport start (px). */
  left: number
  /** Mask size (px). */
  size: number
}

export interface CarouselArrangement {
  layout: CarouselLayout
  /** Large item size — the slot size and the content size of every item. */
  large: number
  small: number
  gap: number
  /** Slot pitch: `large + gap`. */
  step: number
  /** Track padding at both ends (centred hero). */
  pad: number
  /** Viewport size. */
  size: number
  keylines: CarouselKeyline[]
  /** Mirror the keylines while approaching the end of the scroll (start-aligned layouts). */
  mirrorAtEnd: boolean
}

export interface CarouselArrangementOptions {
  /** Viewport (container) inline size in px. 0 = unknown (SSR / before layout): no masking. */
  size: number
  /** Preferred large item size (multi-browse, uncontained). */
  itemSize?: number
  /** Small item size, clamped to M3's 40–56 px. Default 56. */
  smallSize?: number
  gap?: number
  align?: 'start' | 'center'
}

export const CAROUSEL_SMALL_MIN = 40
export const CAROUSEL_SMALL_MAX = 56

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Builds the keyline arrangement for a layout and viewport size. */
export function carouselArrangement(layout: CarouselLayout, options: CarouselArrangementOptions): CarouselArrangement {
  const gap = options.gap ?? 8
  const small = clamp(options.smallSize ?? CAROUSEL_SMALL_MAX, CAROUSEL_SMALL_MIN, CAROUSEL_SMALL_MAX)
  const W = Math.max(0, options.size)
  const preferred = Math.max(small, options.itemSize ?? 240)
  const base = { layout, small, gap, pad: 0, size: W, keylines: [] as CarouselKeyline[], mirrorAtEnd: false }

  // Unknown size or a layout without masking: uniform items of the preferred size.
  if (W === 0 || layout === 'uncontained' || layout === 'full-screen') {
    const large = layout === 'full-screen' && W > 0 ? W : preferred
    return { ...base, large, step: large + gap }
  }

  if (layout === 'hero') {
    if (options.align === 'center') {
      const large = Math.max(small, W - 2 * small - 2 * gap)
      const step = large + gap
      const pad = small + gap
      return {
        ...base,
        large,
        step,
        pad,
        keylines: [
          { u: pad - 2 * step, left: -(small + gap), size: small },
          { u: pad - step, left: 0, size: small },
          { u: pad, left: pad, size: large },
          { u: pad + step, left: pad + large + gap, size: small },
          { u: pad + 2 * step, left: W + gap, size: small },
        ],
      }
    }
    const large = Math.max(small, W - small - gap)
    const step = large + gap
    return {
      ...base,
      large,
      step,
      mirrorAtEnd: true,
      keylines: [
        { u: -step, left: -(small + gap), size: small },
        { u: 0, left: 0, size: large },
        { u: step, left: large + gap, size: small },
        { u: 2 * step, left: W + gap, size: small },
      ],
    }
  }

  // multi-browse: n large items, then one medium and one small, filling W exactly:
  //   W = n·L + M + S + (n + 1)·gap, with S ≤ M ≤ L.
  let n = Math.max(1, Math.floor((W - 2 * small - 2 * gap) / (preferred + gap)))
  let medium = W - n * preferred - small - (n + 1) * gap
  while (medium < small && n > 1) {
    n--
    medium = W - n * preferred - small - (n + 1) * gap
  }
  // Pick M halfway between S and L, then let L flex so the arrangement fills the viewport.
  let large = preferred
  if (medium < small || medium > preferred) {
    // Solve with M = (L + S) / 2: W = n·L + (L + S)/2 + S + (n + 1)·gap
    large = Math.max(small, (W - 1.5 * small - (n + 1) * gap) / (n + 0.5))
    medium = (large + small) / 2
  }
  const step = large + gap
  const keylines: CarouselKeyline[] = [{ u: -step, left: -(small + gap), size: small }]
  for (let k = 0; k < n; k++) keylines.push({ u: k * step, left: k * step, size: large })
  const mLeft = n * step
  keylines.push({ u: n * step, left: mLeft, size: medium })
  keylines.push({ u: (n + 1) * step, left: mLeft + medium + gap, size: small })
  keylines.push({ u: (n + 2) * step, left: mLeft + medium + gap + small + gap, size: small })
  return { ...base, large, step, mirrorAtEnd: true, keylines }
}

/** Mask of a slot at uniform offset `u`, from the keylines (1:1 movement beyond the outermost ones). */
export function carouselMaskAt(keylines: readonly CarouselKeyline[], u: number, large: number): { left: number; size: number } {
  if (keylines.length === 0) return { left: u, size: large }
  const first = keylines[0]!
  const last = keylines[keylines.length - 1]!
  if (u <= first.u) return { left: first.left + (u - first.u), size: first.size }
  if (u >= last.u) return { left: last.left + (u - last.u), size: last.size }
  for (let i = 1; i < keylines.length; i++) {
    const b = keylines[i]!
    if (u <= b.u) {
      const a = keylines[i - 1]!
      const t = (u - a.u) / (b.u - a.u || 1)
      return { left: a.left + (b.left - a.left) * t, size: a.size + (b.size - a.size) * t }
    }
  }
  return { left: u, size: large }
}

export interface CarouselItemFrame {
  /** Mask start minus slot start (px, logical inline direction). */
  offset: number
  /** Mask size (px). */
  size: number
  /** 0 = small … 1 = large; drives label visibility. */
  progress: number
}

/** Total scrollable content size of `count` items (track padding included). */
export function carouselContentSize(a: CarouselArrangement, count: number): number {
  return count > 0 ? count * a.step - a.gap + 2 * a.pad : 0
}

/**
 * Mask frames for every item at a scroll offset (logical, ≥ 0 — pass `Math.abs(scrollLeft)` in RTL).
 */
export function carouselFrames(a: CarouselArrangement, count: number, scroll: number): CarouselItemFrame[] {
  const frames: CarouselItemFrame[] = []
  const maxScroll = Math.max(0, carouselContentSize(a, count) - a.size)
  const masked = a.keylines.length > 0 && maxScroll > 0
  // Approaching the end, blend toward the mirrored arrangement over the last slot of scrolling.
  const range = Math.min(a.step, maxScroll)
  const t = masked && a.mirrorAtEnd && range > 0 ? clamp((scroll - (maxScroll - range)) / range, 0, 1) : 0
  const span = a.large - a.small || 1
  for (let i = 0; i < count; i++) {
    const slot = a.pad + i * a.step
    const u = slot - scroll
    if (!masked) {
      frames.push({ offset: 0, size: a.large, progress: 1 })
      continue
    }
    let { left, size } = carouselMaskAt(a.keylines, u, a.large)
    if (t > 0) {
      // Mirrored: measure from the viewport end, then map back.
      const mirrored = carouselMaskAt(a.keylines, a.size - (u + a.large), a.large)
      const mLeft = a.size - mirrored.left - mirrored.size
      left += (mLeft - left) * t
      size += (mirrored.size - size) * t
    }
    frames.push({ offset: left - u, size, progress: clamp((size - a.small) / span, 0, 1) })
  }
  return frames
}

/**
 * Scroll offset that brings item `index` into the focal (large) position, clamped to the scroll range.
 * Multi-browse and start-aligned hero focus at the start; centred hero centres it.
 */
export function carouselScrollFor(a: CarouselArrangement, count: number, index: number): number {
  const maxScroll = Math.max(0, carouselContentSize(a, count) - a.size)
  const i = clamp(Math.round(index), 0, Math.max(0, count - 1))
  return clamp(i * a.step, 0, maxScroll)
}

/** Index of the item nearest the focal position at a scroll offset. */
export function carouselIndexAt(a: CarouselArrangement, count: number, scroll: number): number {
  if (count === 0) return 0
  const maxScroll = Math.max(0, carouselContentSize(a, count) - a.size)
  if (maxScroll > 0 && scroll >= maxScroll - 1) return count - 1
  return clamp(Math.round(scroll / a.step), 0, count - 1)
}
