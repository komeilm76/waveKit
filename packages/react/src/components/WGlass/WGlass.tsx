/**
 * WGlass — a "Liquid Glass" surface with real refraction.
 *
 * Chromium: a physically-based displacement map (Snell's law, see @wavekit/core/glass) is rendered
 * into an SVG filter and applied with `backdrop-filter: url(#…)`, plus a rim-light specular
 * highlight. Other engines get a high-quality frosted fallback (blur + saturation + specular rim).
 * Maps rebuild only when the size changes (debounced ResizeObserver).
 *
 * Edge controls (as in Vue): `minScale` (how hard the rim may squeeze the backdrop), `dispersion`
 * (red/blue split in the outer band of the rim) and `feather` (a soft outline instead of a one-pixel
 * cut, with the highlight peaking just inside it).
 */
import { createDispersionMaps, createDisplacementMap, createEdgeMask, createSpecularMap, refractionProfile, supportsSvgBackdropFilter, type GlassSurface } from '@wavekit/core'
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
  specular: string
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
  const [supported, setSupported] = useState(false)
  const useRefraction = supported && !fallback && maps !== null

  const build = useCallback(
    (w: number, h: number) => {
      const r = Math.min(radiusPx(radius, el.current, w, h), w / 2, h / 2)
      setMask(feather > 0 && w >= 4 && h >= 4 ? cachedMap(`mask|${w}x${h}|${r}|${feather}`, () => toDataUrl(createEdgeMask({ width: w, height: h, radius: r, feather }), Math.round(w), Math.round(h))) : null)
      if (!supportsSvgBackdropFilter() || fallback || w < 4 || h < 4) return setMaps(null)
      const b = Math.min(bezel, w / 2, h / 2)
      // A feathered outline fades its outer ~1.5 feather px in: the highlight peaks there, not on the edge pixel.
      const soften = feather > 0 ? Math.max(1, feather * 2) : 0
      // Shared by every WGlass of the same geometry (identical buttons or fields build theirs once).
      const built = cachedMap(`maps|${w}x${h}|${r}|${b}|${thickness}|${surface}|${minScale}|${dispersion}|${soften}`, (): Maps | null => {
        const profile = refractionProfile({ surface, bezel: b, thickness, minScale })
        const opts = { width: w, height: h, radius: r, bezel: b, profile }
        const spec = toDataUrl(createSpecularMap({ width: w, height: h, radius: r, bezel: b, intensity: 1, soften }), Math.round(w), Math.round(h))
        if (dispersion > 0) {
          const d = createDispersionMaps({ ...opts, amount: dispersion })
          const red = toDataUrl(d.r, d.width, d.height)
          const green = toDataUrl(d.g, d.width, d.height)
          const blue = toDataUrl(d.b, d.width, d.height)
          return red && green && blue && spec ? { displacement: green, r: red, b: blue, specular: spec, scale: d.scale } : null
        }
        const map = createDisplacementMap(opts)
        const displacement = toDataUrl(map.data, map.width, map.height)
        return displacement && spec ? { displacement, specular: spec, scale: map.scale } : null
      })
      setMaps(built)
    },
    [radius, bezel, thickness, surface, fallback, minScale, dispersion, feather],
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

  return (
    <Tag
      {...rest}
      ref={el}
      className={cx('wk-glass', `wk-glass--${tint}`, { 'wk-glass--refraction': useRefraction }, className)}
      style={
        {
          '--wk-glass-radius': radius === 'auto' ? undefined : `${radius}px`,
          '--wk-glass-blur': `${blur}px`,
          '--wk-glass-specular': String(specular),
          backdropFilter: useRefraction ? `url(#${filterId})` : undefined,
          ...(mask
            ? { maskImage: `url(${mask})`, WebkitMaskImage: `url(${mask})`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }
            : {}),
          ...style,
        } as CSSProperties
      }
    >
      {useRefraction && maps && (
        <svg className="wk-glass__defs" aria-hidden="true" focusable="false" colorInterpolationFilters="sRGB">
          <filter id={filterId} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blurred" />
            {maps.r && maps.b ? (
              <>
                {CHANNELS.map((c) => (
                  <Fragment key={c.key}>
                    <feImage href={c.key === 'r' ? maps.r : c.key === 'b' ? maps.b : maps.displacement} x="0" y="0" width={size.w} height={size.h} result={`map-${c.key}`} preserveAspectRatio="none" />
                    <feDisplacementMap in="blurred" in2={`map-${c.key}`} scale={maps.scale * refraction} xChannelSelector="R" yChannelSelector="G" result={`shift-${c.key}`} />
                    <feColorMatrix in={`shift-${c.key}`} type="matrix" values={c.matrix} result={`only-${c.key}`} />
                  </Fragment>
                ))}
                <feComposite in="only-r" in2="only-g" operator="arithmetic" k2="1" k3="1" result="rg" />
                <feComposite in="rg" in2="only-b" operator="arithmetic" k2="1" k3="1" result="refracted" />
              </>
            ) : (
              <>
                <feImage href={maps.displacement} x="0" y="0" width={size.w} height={size.h} result="map" preserveAspectRatio="none" />
                <feDisplacementMap in="blurred" in2="map" scale={maps.scale * refraction} xChannelSelector="R" yChannelSelector="G" result="refracted" />
              </>
            )}
            <feColorMatrix in="refracted" type="saturate" values="1.6" result="vivid" />
            <feImage href={maps.specular} x="0" y="0" width={size.w} height={size.h} result="spec" preserveAspectRatio="none" />
            <feComponentTransfer in="spec" result="specFaded">
              <feFuncA type="linear" slope={specular} />
            </feComponentTransfer>
            <feBlend in="specFaded" in2="vivid" mode="screen" />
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
