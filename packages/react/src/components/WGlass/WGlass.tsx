/**
 * WGlass — a "Liquid Glass" surface with real refraction.
 *
 * Chromium: a physically-based displacement map (Snell's law, see @wavekit/core/glass) is rendered
 * into an SVG filter and applied with `backdrop-filter: url(#…)`, plus a rim-light specular
 * highlight. Other engines get a high-quality frosted fallback (blur + saturation + specular rim).
 * Maps rebuild only when the size changes (debounced ResizeObserver).
 */
import { createDisplacementMap, createSpecularMap, refractionProfile, supportsSvgBackdropFilter, type GlassSurface } from '@wavekit/core'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ElementType, type ReactNode, type HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'

export interface WGlassProps extends Omit<HTMLAttributes<HTMLElement>, 'as' | 'bezel' | 'blur' | 'children' | 'className' | 'fallback' | 'radius' | 'refraction' | 'specular' | 'style' | 'surface' | 'thickness' | 'tint'> {
  as?: ElementType
  /** Corner radius in px. Use a large value for capsules. */
  radius?: number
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
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

function toDataUrl(data: Uint8ClampedArray, w: number, h: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const image = ctx.createImageData(w, h)
  image.data.set(data)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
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
  className,
  style,
  children,
  ...rest
}: WGlassProps) {
  const filterId = `wk-glass-${useId()}`
  const el = useRef<HTMLElement | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [maps, setMaps] = useState<{ displacement: string; specular: string; scale: number } | null>(null)
  const [supported, setSupported] = useState(false)
  const useRefraction = supported && !fallback && maps !== null

  const build = useCallback(
    (w: number, h: number) => {
      if (!supportsSvgBackdropFilter() || fallback || w < 4 || h < 4) return setMaps(null)
      const r = Math.min(radius, w / 2, h / 2)
      const b = Math.min(bezel, w / 2, h / 2)
      const profile = refractionProfile({ surface, bezel: b, thickness })
      const map = createDisplacementMap({ width: w, height: h, radius: r, bezel: b, profile })
      const displacement = toDataUrl(map.data, map.width, map.height)
      const spec = toDataUrl(createSpecularMap({ width: w, height: h, radius: r, bezel: b, intensity: 1 }), map.width, map.height)
      setMaps(displacement && spec ? { displacement, specular: spec, scale: map.scale } : null)
    },
    [radius, bezel, thickness, surface, fallback],
  )

  useEffect(() => {
    setSupported(supportsSvgBackdropFilter())
    const node = el.current
    if (!node) return
    const r = node.getBoundingClientRect()
    setSize({ w: Math.round(r.width), h: Math.round(r.height) })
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
          '--wk-glass-radius': `${radius}px`,
          '--wk-glass-blur': `${blur}px`,
          '--wk-glass-specular': String(specular),
          backdropFilter: useRefraction ? `url(#${filterId})` : undefined,
          ...style,
        } as CSSProperties
      }
    >
      {useRefraction && maps && (
        <svg className="wk-glass__defs" aria-hidden="true" focusable="false" colorInterpolationFilters="sRGB">
          <filter id={filterId} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blurred" />
            <feImage href={maps.displacement} x="0" y="0" width={size.w} height={size.h} result="map" preserveAspectRatio="none" />
            <feDisplacementMap in="blurred" in2="map" scale={maps.scale * refraction} xChannelSelector="R" yChannelSelector="G" result="refracted" />
            <feColorMatrix in="refracted" type="saturate" values="1.6" result="vivid" />
            <feImage href={maps.specular} x="0" y="0" width={size.w} height={size.h} result="spec" preserveAspectRatio="none" />
            <feComponentTransfer in="spec" result="specFaded">
              <feFuncA type="linear" slope={specular} />
            </feComponentTransfer>
            <feBlend in="specFaded" in2="vivid" mode="screen" />
          </filter>
        </svg>
      )}
      <div className="wk-glass__content">{children}</div>
    </Tag>
  )
}
