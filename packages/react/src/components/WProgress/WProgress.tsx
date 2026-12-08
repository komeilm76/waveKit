/**
 * WProgress — linear or circular, determinate or indeterminate, flat or M3 Expressive "wavy".
 *
 *  - Determinate value changes animate with the default spatial spring.
 *  - Wavy linear: the indicator is masked by a tiled sine wave (core `wavyLineTile`) that travels
 *    by animating `mask-position` (compositor-only).
 *  - Wavy circular: a ring whose radius oscillates (core `wavyCirclePath`).
 *  - A gap separates indicator and track, and a stop dot marks the end of a determinate track.
 *  - Reduced motion: the wave stops travelling and indeterminate becomes a slow pulse.
 */
import type { HTMLAttributes } from 'react'
import { svgToDataUrl, wavyCirclePath, wavyLineTile } from '@wavekit/core'
import type { CSSProperties } from 'react'
import { cx } from '../../internal/cx.ts'

export interface WProgressProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className' | 'hideStop' | 'indeterminate' | 'label' | 'max' | 'size' | 'thickness' | 'type' | 'value' | 'wavy'> {
  /** 0…max. Omit (or `indeterminate`) for indeterminate. */
  value?: number
  max?: number
  indeterminate?: boolean
  type?: 'linear' | 'circular'
  wavy?: boolean
  /** Circular diameter in px. */
  size?: number
  /** Stroke thickness in px. */
  thickness?: number
  label?: string
  /** Hide the end-of-track stop dot. */
  hideStop?: boolean
  className?: string
}

export function WProgress({ value, max = 100, indeterminate = false, type = 'linear', wavy = false, size = 48, thickness = 4, label, hideStop = false, className, ...rest }: WProgressProps) {
  const isIndeterminate = indeterminate || value === undefined
  const ratio = isIndeterminate ? 0 : Math.min(1, Math.max(0, (value ?? 0) / max))
  const amp = Math.max(1.5, thickness * 0.75)
  const aria = {
    role: 'progressbar',
    'aria-label': label,
    'aria-valuemin': isIndeterminate ? undefined : 0,
    'aria-valuemax': isIndeterminate ? undefined : max,
    'aria-valuenow': isIndeterminate ? undefined : value,
    'aria-busy': isIndeterminate ? ('true' as const) : undefined,
  }
  const mods = { 'wk-progress--indeterminate': isIndeterminate, 'wk-progress--wavy': wavy }

  if (type === 'linear') {
    const wl = Math.max(24, thickness * 10)
    const tile = wavyLineTile(wl, amp, thickness)
    const style = {
      '--_t': `${thickness}px`,
      '--_h': `${wavy ? tile.height : thickness}px`,
      '--_v': String(ratio),
      '--_wave': wavy ? svgToDataUrl(tile.svg) : undefined,
      '--_wl': `${wl}px`,
      ...rest.style,
    } as CSSProperties
    return (
      <div {...rest} {...aria} className={cx('wk-progress', 'wk-progress--linear', mods, className)} style={style}>
        {!isIndeterminate ? (
          <>
            <span className="wk-progress__indicator" />
            <span className="wk-progress__track" />
            {!hideStop && <span className="wk-progress__stop" />}
          </>
        ) : (
          <>
            <span className="wk-progress__track wk-progress__track--full" />
            <span className="wk-progress__bar wk-progress__bar--1" />
            <span className="wk-progress__bar wk-progress__bar--2" />
          </>
        )}
      </div>
    )
  }

  const c = size / 2
  const r = c - thickness / 2 - (wavy ? amp * 0.6 : 0)
  const circle = `M${c} ${c - r}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0 ${-2 * r}`
  const ringPath = wavy ? wavyCirclePath(c, c, r, amp * 0.6, Math.max(6, Math.round((2 * Math.PI * r) / 14))) : circle
  const gap = (thickness * 1.5) / (2 * Math.PI * r)
  return (
    <div
      {...rest}
      {...aria}
      className={cx('wk-progress', 'wk-progress--circular', mods, className)}
      style={{ '--_size': `${size}px`, '--_v': String(ratio), '--_gap': String(gap), ...rest.style } as CSSProperties}
    >
      <svg viewBox={`0 0 ${size} ${size}`} focusable="false" aria-hidden="true">
        {!isIndeterminate && <path className="wk-progress__ring-track" d={circle} pathLength={1} fill="none" strokeWidth={thickness} />}
        <path className="wk-progress__ring" d={ringPath} pathLength={1} fill="none" strokeWidth={thickness} />
      </svg>
    </div>
  )
}
