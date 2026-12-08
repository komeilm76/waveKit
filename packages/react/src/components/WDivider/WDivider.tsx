/**
 * WDivider — thin rule that groups content. Horizontal or vertical; full-bleed, `start` inset
 * (aligns with list text after a leading avatar/icon) or `middle` inset; optional centred label.
 * Semantic: `<hr>` / `role="separator"` (with aria-orientation when vertical).
 */
import { createElement, type ReactNode, type HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'

export interface WDividerProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className' | 'decorative' | 'inList' | 'inset' | 'label' | 'vertical'> {
  vertical?: boolean
  inset?: 'none' | 'start' | 'middle'
  label?: string
  /** Purely visual (no separator semantics), e.g. between toolbar icons. */
  decorative?: boolean
  /** Render as `<li role="separator">` inside a list. */
  inList?: boolean
  className?: string
  children?: ReactNode
}

export function WDivider({ vertical = false, inset = 'none', label, decorative = false, inList = false, className, children, ...rest }: WDividerProps) {
  const tag = inList ? 'li' : label || vertical || children ? 'div' : 'hr'
  const role = decorative ? 'presentation' : tag === 'hr' ? undefined : 'separator'
  const labelled = Boolean(label || children)
  return createElement(
    tag,
    {
      ...rest,
      role,
      'aria-orientation': vertical && !decorative ? 'vertical' : undefined,
      className: cx('wk-divider', `wk-divider--inset-${inset}`, { 'wk-divider--vertical': vertical, 'wk-divider--labelled': labelled }, className),
    },
    labelled ? <span className="wk-divider__label">{children ?? label}</span> : undefined,
  )
}
