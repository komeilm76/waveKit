/**
 * WAvatar — image → initials → icon fallback chain.
 *
 *  - The image fades in only once it has decoded, so slow networks never show a half-painted
 *    photo; a broken URL silently falls back to initials.
 *  - Initials get a stable colour derived from the name (FNV-1a hash → hue) in OKLCH at a fixed
 *    lightness/chroma, so every generated colour has the same contrast in both themes.
 *  - `status` adds a presence dot that respects the avatar shape.
 */
import { getInitials, hashString } from '@wavekit/core'
import { useState, type CSSProperties, type ReactNode, type HTMLAttributes } from 'react'
import { cx } from '../../internal/cx.ts'

export interface WAvatarProps extends Omit<HTMLAttributes<HTMLElement>, 'alt' | 'children' | 'className' | 'name' | 'neutral' | 'shape' | 'size' | 'src' | 'status'> {
  src?: string
  name?: string
  alt?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number
  shape?: 'circle' | 'rounded' | 'square'
  status?: 'online' | 'busy' | 'away' | 'offline'
  /** Use the theme's primary container instead of a name-derived colour. */
  neutral?: boolean
  className?: string
  children?: ReactNode
}

const sizes = { xs: 24, sm: 32, md: 40, lg: 56, xl: 96 } as const

export function WAvatar({ src, name, alt, size = 'md', shape = 'circle', status, neutral = false, className, children, ...rest }: WAvatarProps) {
  const [loaded, setLoaded] = useState<{ src?: string; state: 'loading' | 'loaded' | 'error' }>({ src, state: 'loading' })
  // Reset when the URL changes (derived state, no effect needed).
  const state = loaded.src === src ? loaded.state : 'loading'
  const px = typeof size === 'number' ? size : sizes[size]
  const initials = name ? getInitials(name) : ''
  const hue = name ? hashString(name) % 360 : 0
  const label = alt ?? name
  const showImage = Boolean(src) && state !== 'error'
  return (
    <span
      {...rest}
      className={cx('wk-avatar', `wk-avatar--${shape}`, { 'wk-avatar--neutral': neutral || !name, 'wk-avatar--loaded': state === 'loaded' }, className)}
      style={{ '--_size': `${px}px`, '--_hue': String(hue), ...rest.style } as CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label ? `${label}${status ? `, ${status}` : ''}` : undefined}
      aria-hidden={label ? undefined : 'true'}
    >
      {(!showImage || state !== 'loaded') && (
        <span className="wk-avatar__fallback" aria-hidden="true">
          {children ??
            (initials || (
              <svg viewBox="0 0 24 24">
                <path
                  d="M12 12q-1.65 0-2.83-1.18Q8 9.65 8 8t1.17-2.83Q10.35 4 12 4t2.83 1.17Q16 6.35 16 8t-1.17 2.82Q13.65 12 12 12Zm-8 8v-2.8q0-.85.44-1.56.44-.72 1.16-1.09 1.55-.78 3.15-1.16Q10.35 13 12 13t3.25.39q1.6.38 3.15 1.16.73.37 1.16 1.09.44.71.44 1.56V20Z"
                  fill="currentColor"
                />
              </svg>
            ))}
        </span>
      )}
      {showImage && (
        <img
          className="wk-avatar__img"
          src={src}
          alt=""
          decoding="async"
          loading="lazy"
          draggable="false"
          onLoad={() => setLoaded({ src, state: 'loaded' })}
          onError={() => setLoaded({ src, state: 'error' })}
        />
      )}
      {status && <span className={cx('wk-avatar__status', `wk-avatar__status--${status}`)} aria-hidden="true" />}
    </span>
  )
}
