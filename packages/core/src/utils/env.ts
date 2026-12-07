/** True when running in a browser-like environment with a DOM. */
export const isBrowser: boolean = typeof window !== 'undefined' && typeof document !== 'undefined'

/** Safe `matchMedia` that returns `false` on the server or when unsupported. */
export function matches(query: string): boolean {
  if (!isBrowser || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(query).matches
}

/** The user asked the OS to minimise non-essential motion. */
export function prefersReducedMotion(): boolean {
  return matches('(prefers-reduced-motion: reduce)')
}

/** The primary pointer can hover (mouse, trackpad). False on most phones/tablets. */
export function canHover(): boolean {
  return matches('(hover: hover) and (pointer: fine)')
}

/** The primary pointer is coarse (finger). */
export function isCoarsePointer(): boolean {
  return matches('(pointer: coarse)')
}

/**
 * Chromium is currently the only engine that accepts SVG filters inside `backdrop-filter`
 * (required by real liquid-glass refraction). Everything else gets the blur fallback.
 */
export function supportsSvgBackdropFilter(): boolean {
  if (!isBrowser) return false
  const nav = navigator as Navigator & { userAgentData?: { brands?: Array<{ brand: string }> } }
  const brands = nav.userAgentData?.brands
  if (brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/i.test(b.brand))) return true
  // Edge, Opera, Brave, Arc… all expose `Chrome/<version>` in their UA string.
  return /Chrome\/\d+/.test(navigator.userAgent)
}

let counter = 0
/** Deterministic, prefix-scoped id generator (SSR-safe when frameworks provide their own). */
export function uid(prefix = 'wk'): string {
  counter += 1
  return `${prefix}-${counter.toString(36)}`
}

/**
 * Writing direction that applies to `el`: nearest `dir` attribute, else computed `direction`.
 * Teleported surfaces (menus, tooltips, dialogs) copy this from their anchor, because moving
 * an element to `<body>` silently drops an inherited `dir="rtl"`.
 */
export function getDirection(el: Element | null | undefined): 'ltr' | 'rtl' {
  if (!el) return 'ltr'
  const attr = el.closest('[dir]')?.getAttribute('dir')?.toLowerCase()
  if (attr === 'rtl' || attr === 'ltr') return attr
  if (typeof getComputedStyle === 'function') {
    return getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr'
  }
  return 'ltr'
}
