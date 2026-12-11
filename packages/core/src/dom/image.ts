/**
 * Image loading helpers shared by the image components (WImg, WAvatar).
 */

/** Where an image is in its life: no source yet, downloading/decoding, shown, or failed. */
export type ImageStatus = 'idle' | 'loading' | 'loaded' | 'error'

/**
 * `16/9`, `16:9`, `"1.5"` or `1.5` → width ÷ height. `null` when absent or not a positive finite
 * ratio, so callers can fall back to another source of truth (the image's own proportions).
 */
export function parseAspectRatio(value: number | string | null | undefined): number | null {
  if (value == null || value === '') return null
  let ratio: number
  if (typeof value === 'number') ratio = value
  else {
    const parts = value.trim().split(/\s*[/:]\s*/)
    if (parts.length > 2) return null
    const [w, h = '1'] = parts
    if (!/^\d*\.?\d+$/.test(w!) || !/^\d*\.?\d+$/.test(h)) return null
    ratio = Number(w) / Number(h)
  }
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null
}

/**
 * Settles an `<img>` whose `load`/`error` event may already have fired before anyone listened:
 * server-rendered markup hydrating after the download finished, or an image served from cache.
 *
 *  - still downloading (or lazily deferred) → nothing happens; the element's events will report;
 *  - finished with pixels → `done('loaded')` right away;
 *  - finished without pixels → either broken, or an SVG without an intrinsic size (Firefox
 *    reports 0 × 0 for those). `decode()` tells them apart: it resolves for a usable image and
 *    rejects for a broken one.
 *
 * Returns a cancel function; `done` is never called after it (nor more than once).
 */
export function settleImage(img: HTMLImageElement, done: (status: 'loaded' | 'error') => void): () => void {
  let live = true
  const cancel = () => {
    live = false
  }
  if (!img.complete) return cancel
  if (img.naturalWidth > 0) {
    done('loaded')
    return cancel
  }
  if (typeof img.decode !== 'function') return cancel
  img.decode().then(
    () => live && (cancel(), done('loaded')),
    () => live && (cancel(), done('error')),
  )
  return cancel
}
