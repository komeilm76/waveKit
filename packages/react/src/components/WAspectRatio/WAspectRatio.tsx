/**
 * WAspectRatio — locks content to an aspect ratio with native CSS `aspect-ratio` (no padding hacks).
 * Media children (img/video/iframe/canvas) fill the box with `object-fit`; reserving the space
 * up front prevents layout shift (CLS) while media loads.
 */
import type { CSSProperties, ElementType, HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'

export interface WAspectRatioProps extends HTMLAttributes<HTMLElement> {
  /** 1.5, "16/9", "16:9" or "4 / 3". */
  ratio?: number | string
  fit?: 'cover' | 'contain' | 'fill'
  as?: ElementType
}

/** Normalises 1.5, "16/9", "16:9" or "4 / 3" to a CSS `aspect-ratio` value. */
export function cssRatio(ratio: number | string): string {
  if (typeof ratio === 'number') return String(ratio)
  const [w, h] = ratio.split(/[/:]/).map((s) => Number(s.trim()))
  return w && h ? `${w} / ${h}` : '16 / 9'
}

export function WAspectRatio({ ratio = '16 / 9', fit = 'cover', as: Tag = 'div', className, style, ...rest }: WAspectRatioProps) {
  return (
    <Tag
      {...rest}
      className={cx('wk-aspect', className)}
      style={{ aspectRatio: cssRatio(ratio), '--wk-aspect-fit': fit, ...style } as CSSProperties}
    />
  )
}
