/** WSpinner — indeterminate circular progress. Decorative by default (inside buttons); labelled when standalone. */
import type { CSSProperties, HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'

export interface WSpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: number | string
  thickness?: number
  /** Accessible name; makes the spinner a labelled `progressbar`. */
  label?: string
}

export function WSpinner({ size = 24, thickness = 3, label, className, style, ...rest }: WSpinnerProps) {
  const px = typeof size === 'number' ? `${size}px` : size
  return (
    <span
      {...rest}
      className={cx('wk-spinner', className)}
      style={{ '--wk-spinner-size': px, '--wk-spinner-thickness': thickness, ...style } as CSSProperties}
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      <svg viewBox="0 0 48 48" focusable="false">
        <circle cx="24" cy="24" r="20" fill="none" strokeWidth={thickness * 2} />
      </svg>
    </span>
  )
}
