/**
 * WCard — a surface for related content.
 *
 * - Variants: elevated, filled, outlined, glass.
 * - `interactive`: hover lift (mouse only), press scale, ripple, keyboard focusable. Rendered as
 *   <a> with `href`, as a button-like element otherwise: the whole card is one target.
 * - `tilt`: spring-driven 3D perspective tilt with a moving glare highlight and parallax depth on
 *   the media layer. Mouse/pen only; disabled under reduced motion.
 * - `mediaRatio`: reserves the media box (no layout shift).
 */
import { useState, type ElementType, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type HTMLAttributes } from 'react'
import { useRipple } from '../../hooks/useRipple.ts'
import { useTilt } from '../../hooks/useTilt.ts'
import { cx } from '../../internal/cx.ts'
import { chain } from '../../internal/events.ts'
import { useMergedRefs } from '../../internal/refs.ts'
import { WAspectRatio } from '../WAspectRatio/WAspectRatio.tsx'

export interface WCardProps extends Omit<HTMLAttributes<HTMLElement>, 'actions' | 'as' | 'children' | 'className' | 'glare' | 'header' | 'href' | 'interactive' | 'media' | 'mediaRatio' | 'onClick' | 'padding' | 'ref' | 'tilt' | 'tiltMax' | 'variant'> {
  variant?: 'elevated' | 'filled' | 'outlined' | 'glass'
  interactive?: boolean
  tilt?: boolean
  tiltMax?: number
  glare?: boolean
  href?: string
  as?: ElementType
  padding?: 'none' | 'sm' | 'md' | 'lg'
  mediaRatio?: string | number
  media?: ReactNode
  header?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  onClick?: (e: MouseEvent<HTMLElement>) => void
  className?: string
  ref?: Ref<HTMLElement>
}

export function WCard({
  variant = 'elevated',
  interactive = false,
  tilt = false,
  tiltMax = 8,
  glare = true,
  href,
  as,
  padding = 'md',
  mediaRatio = '16 / 9',
  media,
  header,
  actions,
  children,
  onClick,
  className,
  ref,
  ...rest
}: WCardProps) {
  const [pressed, setPressed] = useState(false)
  const Tag: ElementType = as ?? (href ? 'a' : 'div')
  const clickable = interactive || Boolean(href)
  const ripple = useRipple({ disabled: !clickable })
  const tiltRef = useTilt(tilt, { max: tiltMax })
  const merged = useMergedRefs<HTMLElement>(ref, ripple, tiltRef)

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!clickable || href) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.currentTarget.click()
    }
  }
  const stop = (e: { stopPropagation(): void }) => e.stopPropagation()

  return (
    <Tag
      {...rest}
      ref={merged}
      href={href}
      role={clickable && !href ? 'button' : undefined}
      tabIndex={clickable && !href ? 0 : undefined}
      className={cx('wk-card', `wk-card--${variant}`, `wk-card--pad-${padding}`, { 'wk-card--interactive': clickable, 'wk-card--tilt': tilt }, className)}
      data-pressed={pressed ? '' : undefined}
      onClick={(e: MouseEvent<HTMLElement>) => clickable && onClick?.(e)}
      onKeyDown={chain(onKeyDown, rest.onKeyDown)}
      onPointerDown={chain(() => setPressed(clickable), rest.onPointerDown)}
      onPointerUp={chain(() => setPressed(false), rest.onPointerUp)}
      onPointerLeave={chain(() => setPressed(false), rest.onPointerLeave)}
      onPointerCancel={chain(() => setPressed(false), rest.onPointerCancel)}
    >
      {media != null && (
        <div className="wk-card__media">
          <WAspectRatio ratio={mediaRatio}>{media}</WAspectRatio>
        </div>
      )}
      {header != null && <div className="wk-card__header">{header}</div>}
      {children != null && <div className="wk-card__body">{children}</div>}
      {actions != null && (
        <div className="wk-card__actions" onClick={stop} onPointerDown={stop}>
          {actions}
        </div>
      )}
      {tilt && glare && <span className="wk-card__glare" aria-hidden="true" />}
    </Tag>
  )
}
