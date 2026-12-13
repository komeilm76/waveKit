/**
 * Path generators for M3 Expressive "wavy" progress indicators.
 *
 * Kept framework-free and pure so the same geometry renders in Vue, React and Angular and
 * can be unit-tested without a DOM.
 */

const round = (n: number) => Math.round(n * 100) / 100

/**
 * Closed wavy ring: radius oscillates `r + amplitude·sin(waves·θ)`. The path starts at
 * 12 o'clock and runs clockwise, so `stroke-dashoffset` fills it like a normal ring.
 * `steps` line segments (24 per wave by default): with 12 the corners showed on a thick stroke.
 */
export function wavyCirclePath(cx: number, cy: number, r: number, amplitude: number, waves: number, steps = Math.max(96, Math.round(waves) * 24)): string {
  const n = Math.round(waves)
  let d = ''
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const rr = r + amplitude * Math.sin(n * t)
    const x = cx + rr * Math.sin(t)
    const y = cy - rr * Math.cos(t)
    d += `${i === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`
  }
  return `${d}Z`
}

/**
 * How many waves a wavy ring of radius `r` carries: one per 14 px of circumference at the default
 * 4 px stroke, and longer waves as the stroke thickens (3.5 × thickness), as the linear wave does.
 * With a fixed 14 px a thick stroke folded over itself into a jagged band.
 */
export function wavyRingWaves(r: number, thickness: number): number {
  return Math.max(6, Math.round((2 * Math.PI * r) / Math.max(14, thickness * 3.5)))
}

/**
 * One wavelength of a horizontal sine as quadratic Béziers, `wavelength` wide, centred on
 * `height / 2`. Tiled with `mask-repeat: repeat-x` it gives an endless wave whose phase is
 * animated by moving `mask-position-x` — pure compositor work, no per-frame JS.
 */
export function wavyLineTile(wavelength: number, amplitude: number, thickness: number): { svg: string; height: number } {
  const h = Math.ceil(amplitude * 2 + thickness)
  const mid = h / 2
  const q = wavelength / 4
  const d = `M${-q} ${mid} Q0 ${round(mid - amplitude * 2)} ${q} ${mid} T${3 * q} ${mid} T${5 * q} ${mid}`
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wavelength}" height="${h}" viewBox="0 0 ${wavelength} ${h}">` +
    `<path d="${d}" fill="none" stroke="#000" stroke-width="${thickness}" stroke-linecap="round"/></svg>`
  return { svg, height: h }
}

/** `url("data:…")` for CSS masks/backgrounds. */
export function svgToDataUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
