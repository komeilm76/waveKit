/**
 * WGlass — a "Liquid Glass" surface with real refraction.
 *
 * Chromium: a physically-based displacement map (Snell's law, see @wavekit/core/glass) is rendered
 * into an SVG filter and applied with `backdrop-filter: url(#…)`, plus a rim light: a backdrop-tinted
 * glow and a Fresnel hairline, brighter toward the key light (top-left) with a dimmer fill on the far
 * side. Other engines get a high-quality frosted fallback (blur + saturation + a lit rim).
 * Maps rebuild only when the size changes (debounced ResizeObserver).
 *
 * Edge adhesion (`edge="adhere"`, the default, as in Vue): the rim gathers the backdrop just outside
 * the glass and squeezes it in. A backdrop filter only sees its own box, so the filter runs on an inner
 * layer larger than the glass (`.wk-glass__backdrop`), clipped back to the shape by `.wk-glass__lens`.
 * `edge="magnify"` samples inward on the element itself (lifted drops, lenses).
 *
 * Edge controls (as in Vue): `minScale` (how hard the rim may squeeze the backdrop), `dispersion`
 * (red/blue split in the outer band of the rim) and `feather` (a soft outline instead of a one-pixel
 * cut, with the highlight peaking just inside it).
 */
import { createDispersionMaps, createDisplacementMap, createEdgeMask, createRimLightMap, refractionProfile, supportsSvgBackdropFilter, type GlassSurface } from '@wavekit/core'
import { Fragment, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type HTMLAttributes } from 'react'
import { GlassSurface as GlassSurfaceProvider } from '../../hooks/useGlass.tsx'
import { cx } from '../../internal/cx.ts'
import { cachedMap } from './cache.ts'

export interface WGlassProps extends Omit<HTMLAttributes<HTMLElement>, 'as' | 'bezel' | 'blur' | 'children' | 'className' | 'dispersion' | 'fallback' | 'feather' | 'minScale' | 'radius' | 'refraction' | 'specular' | 'style' | 'surface' | 'thickness' | 'tint'> {
  as?: ElementType
  /** Corner radius in px (a large value for capsules), or `auto`: the element's own computed radius. */
  radius?: number | 'auto'
  /** Width of the curved bezel in px. */
  bezel?: number
  /** Glass thickness in px (strength of the bend). */
  thickness?: number
  /** 0 … 1.5 multiplier on the physical refraction. */
  refraction?: number
  /** Backdrop blur in px, applied before refraction. */
  blur?: number
  /** Specular highlight opacity 0 … 1. */
  specular?: number
  surface?: GlassSurface
  tint?: 'light' | 'dark' | 'none'
  /** Force the fallback (useful for comparisons). */
  fallback?: boolean
  /** The most the rim may squeeze the backdrop (local scale, 0 … 1): lower = a harder, more compressed edge. */
  minScale?: number
  /** Chromatic dispersion 0 … 1: red refracts more and blue less in the outer third of the bezel. */
  dispersion?: number
  /** A soft outline, in px (0 = the plain border-radius cut). The highlight then peaks just inside it. */
  feather?: number
  /** `adhere`: the rim gathers and squeezes in the backdrop just outside the edge (bars, buttons, panels). `magnify`: the rim magnifies what is under the glass (lifted drops, lenses). */
  edge?: 'adhere' | 'magnify'
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

function toDataUrl(data: Uint8ClampedArray, w: number, h: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  // A CPU-backed canvas: a GPU one makes toDataURL wait for the compositor (hundreds of ms with glass on screen).
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const image = ctx.createImageData(w, h)
  image.data.set(data)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

interface Maps {
  /** The plain map, or green's when dispersing. */
  displacement: string
  /** Red's and blue's maps (dispersion only). */
  r?: string
  b?: string
  /** The rim light: R = backdrop-tinted glow, G = white hairline (see createRimLightMap). */
  light: string
  scale: number
}

/* Dispersion: one displacement per channel, each kept to its own channel, then added back up. */
const CHANNELS = [
  { key: 'r', matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { key: 'g', matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
  { key: 'b', matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
] as const

/** Phrasing elements (e.g. a glass layer inside a `<button>`) cannot hold a `<div>`. */
const PHRASING = new Set(['span', 'a', 'button', 'label', 'em', 'strong', 'small', 'b', 'i', 'q', 'abbr', 'cite', 'code', 'mark', 's', 'u', 'sub', 'sup', 'time', 'output'])

/** An outline image as mask declarations, `size` px (or the whole box) at `at` px from the box's corner. */
function maskStyle(url: string, at: number, size?: { w: number; h: number }): CSSProperties {
  const position = `${at}px ${at}px`
  const extent = size ? `${size.w}px ${size.h}px` : '100% 100%'
  return {
    maskImage: `url(${url})`,
    WebkitMaskImage: `url(${url})`,
    maskPosition: position,
    WebkitMaskPosition: position,
    maskSize: extent,
    WebkitMaskSize: extent,
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
  }
}

/** The corner radius in px: the prop, or (`auto`) the element's computed top-start corner. */
function radiusPx(radius: number | 'auto', node: HTMLElement | null, w: number, h: number): number {
  if (radius !== 'auto') return radius
  const cs = node ? getComputedStyle(node) : null
  const first = ((cs?.borderStartStartRadius || cs?.borderTopLeftRadius) ?? '').split(' ')[0] ?? ''
  const n = parseFloat(first)
  if (!Number.isFinite(n)) return 0
  return first.endsWith('%') ? (n / 100) * Math.min(w, h) : n
}

export function WGlass({
  as: Tag = 'div',
  radius = 24,
  bezel = 18,
  thickness = 28,
  refraction = 1,
  blur = 2,
  specular = 0.5,
  surface = 'convex-squircle',
  tint = 'light',
  fallback = false,
  minScale = 0.25,
  dispersion = 0,
  feather = 0,
  edge = 'adhere',
  className,
  style,
  children,
  ...rest
}: WGlassProps) {
  const filterId = `wk-glass-${useId()}`
  const el = useRef<HTMLElement | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [maps, setMaps] = useState<Maps | null>(null)
  /** The feathered outline (a mask image), independent of the refraction path. */
  const [mask, setMask] = useState<string | null>(null)
  /** The plain outline as a mask image for the oversized layer (a rounded overflow clip fails inside 3-D transforms). */
  const [shape, setShape] = useState<string | null>(null)
  const [supported, setSupported] = useState(false)
  const useRefraction = supported && !fallback && maps !== null
  /** Refraction on an oversized inner layer, so the rim can reach the backdrop outside the glass. */
  const adhering = useRefraction && edge === 'adhere'
  /** The layer's reach past the glass: the refraction at its strongest (`refraction` ≤ 1.5) plus 3 σ of blur. */
  const pad = adhering && maps ? Math.ceil(maps.scale * 0.75 + 3 * Math.max(0, blur)) + 1 : 0

  const build = useCallback(
    (w: number, h: number) => {
      const r = Math.min(radiusPx(radius, el.current, w, h), w / 2, h / 2)
      setMask(feather > 0 && w >= 4 && h >= 4 ? cachedMap(`mask|${w}x${h}|${r}|${feather}`, () => toDataUrl(createEdgeMask({ width: w, height: h, radius: r, feather }), Math.round(w), Math.round(h))) : null)
      const rr = Math.max(0, r)
      setShape(
        w >= 1 && h >= 1
          ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" rx="${rr}" ry="${rr}"/></svg>`)}`
          : null,
      )
      if (!supportsSvgBackdropFilter() || fallback || w < 4 || h < 4) return setMaps(null)
      const b = Math.min(bezel, w / 2, h / 2)
      // A feathered outline fades its outer ~1.5 feather px in: the hairline peaks there, not on the edge pixel.
      const hairlineAt = feather > 0 ? Math.max(1, feather * 2) : 0.75
      const direction = edge === 'adhere' ? 'outward' : 'inward'
      // The rim light at the screen's density (up to 2×): a 1× map smears the hairline on dense screens.
      const res = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)))
      // Shared by every WGlass of the same geometry (identical buttons or fields build theirs once).
      const built = cachedMap(`maps|${w}x${h}|${r}|${b}|${thickness}|${surface}|${minScale}|${dispersion}|${hairlineAt}|${direction}|${res}`, (): Maps | null => {
        const profile = refractionProfile({ surface, bezel: b, thickness, minScale })
        const opts = { width: w, height: h, radius: r, bezel: b, profile, direction } as const
        const light = toDataUrl(createRimLightMap({ width: w, height: h, radius: r, bezel: b, hairlineAt, resolution: res }), Math.round(w * res), Math.round(h * res))
        if (dispersion > 0) {
          const d = createDispersionMaps({ ...opts, amount: dispersion })
          const red = toDataUrl(d.r, d.width, d.height)
          const green = toDataUrl(d.g, d.width, d.height)
          const blue = toDataUrl(d.b, d.width, d.height)
          return red && green && blue && light ? { displacement: green, r: red, b: blue, light, scale: d.scale } : null
        }
        const map = createDisplacementMap(opts)
        const displacement = toDataUrl(map.data, map.width, map.height)
        return displacement && light ? { displacement, light, scale: map.scale } : null
      })
      setMaps(built)
    },
    [radius, bezel, thickness, surface, fallback, minScale, dispersion, feather, edge],
  )

  useEffect(() => {
    setSupported(supportsSvgBackdropFilter())
    const node = el.current
    if (!node) return
    // Layout size, not getBoundingClientRect(): glass often mounts mid-transform (a scaling popover).
    setSize({ w: node.offsetWidth, h: node.offsetHeight })
    if (typeof ResizeObserver === 'undefined') return // very old engines: keep the first-measured size
    let timer: ReturnType<typeof setTimeout> | undefined
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return
      const box = entry.borderBoxSize?.[0]
      const w = Math.round(box ? box.inlineSize : entry.contentRect.width)
      const h = Math.round(box ? box.blockSize : entry.contentRect.height)
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }))
    })
    ro.observe(node)
    return () => {
      ro.disconnect()
      clearTimeout(timer)
    }
  }, [])

  // Rebuild (debounced) when the size or the geometry props change.
  useEffect(() => {
    const t = setTimeout(() => build(size.w, size.h), 60)
    return () => clearTimeout(t)
  }, [size.w, size.h, build])

  const glowAlpha = Math.max(0, specular) * 2
  const lineAlpha = Math.max(0, specular) * 1.7
  const at = pad
  const outline = mask ?? shape

  return (
    <Tag
      {...rest}
      ref={el}
      className={cx('wk-glass', `wk-glass--${tint}`, { 'wk-glass--refraction': useRefraction, 'wk-glass--adhere': adhering }, className)}
      style={
        {
          '--wk-glass-radius': radius === 'auto' ? undefined : `${radius}px`,
          '--wk-glass-blur': `${blur}px`,
          '--wk-glass-specular': String(specular),
          // Adhering, the element itself must not filter: it would be the inner layer's backdrop root.
          backdropFilter: adhering ? 'none' : useRefraction ? `url(#${filterId})` : undefined,
          ...(mask && !adhering ? maskStyle(mask, 0) : {}),
          ...style,
        } as CSSProperties
      }
    >
      {adhering && (
        <span className="wk-glass__lens" aria-hidden="true">
          <span className="wk-glass__backdrop" data-pad={pad} style={{ inset: `${-pad}px`, backdropFilter: `url(#${filterId})`, ...(outline ? maskStyle(outline, pad, size) : {}) } as CSSProperties} />
        </span>
      )}
      {useRefraction && maps && (
        <svg className="wk-glass__defs" aria-hidden="true" focusable="false" colorInterpolationFilters="sRGB">
          <filter id={filterId} x="0" y="0" width={size.w + 2 * at} height={size.h + 2 * at} filterUnits="userSpaceOnUse">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blurred" />
            {maps.r && maps.b ? (
              <>
                {CHANNELS.map((c) => (
                  <Fragment key={c.key}>
                    <feImage href={c.key === 'r' ? maps.r : c.key === 'b' ? maps.b : maps.displacement} x={at} y={at} width={size.w} height={size.h} result={`map-${c.key}`} preserveAspectRatio="none" />
                    <feDisplacementMap in="blurred" in2={`map-${c.key}`} scale={maps.scale * refraction} xChannelSelector="R" yChannelSelector="G" result={`shift-${c.key}`} />
                    <feColorMatrix in={`shift-${c.key}`} type="matrix" values={c.matrix} result={`only-${c.key}`} />
                  </Fragment>
                ))}
                <feComposite in="only-r" in2="only-g" operator="arithmetic" k2="1" k3="1" result="rg" />
                <feComposite in="rg" in2="only-b" operator="arithmetic" k2="1" k3="1" result="refracted" />
              </>
            ) : (
              <>
                <feImage href={maps.displacement} x={at} y={at} width={size.w} height={size.h} result="map" preserveAspectRatio="none" />
                <feDisplacementMap in="blurred" in2="map" scale={maps.scale * refraction} xChannelSelector="R" yChannelSelector="G" result="refracted" />
              </>
            )}
            <feColorMatrix in="refracted" type="saturate" values="1.6" result="vivid" />
            {/* Rim light: the glow lifts the backdrop's own colour toward white; the hairline is white. */}
            <feImage href={maps.light} x={at} y={at} width={size.w} height={size.h} result="light" preserveAspectRatio="none" />
            <feComponentTransfer in="vivid" result="lifted">
              <feFuncR type="linear" slope="0.5" intercept="0.58" />
              <feFuncG type="linear" slope="0.5" intercept="0.58" />
              <feFuncB type="linear" slope="0.5" intercept="0.58" />
            </feComponentTransfer>
            <feColorMatrix in="light" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${glowAlpha} 0 0 0 0`} result="glowMask" />
            <feComposite in="lifted" in2="glowMask" operator="in" result="glow" />
            <feComposite in="glow" in2="vivid" operator="over" result="lit" />
            <feColorMatrix in="light" type="matrix" values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 ${lineAlpha} 0 0 0`} result="line" />
            <feComposite in="line" in2="lit" operator="over" />
          </filter>
        </svg>
      )}
      {/* Content on glass does not follow the site-wide glass switch (see GlassSurfaceContext). */}
      <GlassSurfaceProvider on>
        {typeof Tag === 'string' && PHRASING.has(Tag) ? <span className="wk-glass__content">{children}</span> : <div className="wk-glass__content">{children}</div>}
      </GlassSurfaceProvider>
    </Tag>
  )
}
