/**
 * WCard — a surface for related content.
 *
 * - Variants: elevated, filled, outlined, glass.
 * - `interactive`: hover lift (mouse only), press scale, ripple, keyboard focusable. Rendered as
 *   <a> with `href`, as a button-like element otherwise: the whole card is one target.
 *   With `actions` the card cannot itself be a button/link (interactive controls must not nest):
 *   the root stays a container and a full-size overlay <button>/<a>, named by the header, is the
 *   primary action, with the actions stacked above it (the "stretched primary action" pattern).
 * - `tilt`: spring-driven 3D perspective tilt with a moving glare highlight and parallax depth on
 *   the media layer. Mouse/pen only; disabled under reduced motion.
 * - `mediaRatio`: reserves the media box (no layout shift).
 * - `disabled`: the primary action stops responding and is announced as disabled; the content
 *   dims. Buttons passed in `actions` are the app's to disable.
 */
import { useId, useState, type ElementType, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type HTMLAttributes } from 'react'
import { useRipple } from '../../hooks/useRipple.ts'
import { useTilt } from '../../hooks/useTilt.ts'
import { cx } from '../../internal/cx.ts'
import { chain } from '../../internal/events.ts'
import { useMergedRefs } from '../../internal/refs.ts'
import { WAspectRatio } from '../WAspectRatio/WAspectRatio.tsx'

export interface WCardProps extends Omit<HTMLAttributes<HTMLElement>, 'actions' | 'as' | 'children' | 'className' | 'disabled' | 'glare' | 'header' | 'href' | 'interactive' | 'media' | 'mediaRatio' | 'onClick' | 'padding' | 'ref' | 'tilt' | 'tiltMax' | 'variant'> {
  variant?: 'elevated' | 'filled' | 'outlined' | 'glass'
  interactive?: boolean
  tilt?: boolean
  tiltMax?: number
  glare?: boolean
  href?: string
  as?: ElementType
  padding?: 'none' | 'sm' | 'md' | 'lg'
  mediaRatio?: string | number
  disabled?: boolean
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
  disabled = false,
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
  const clickable = interactive || Boolean(href)
  const live = clickable && !disabled
  const overlay = clickable && actions != null
  const Tag: ElementType = as ?? (href && !overlay ? 'a' : 'div')
  const uid = useId()
  const headerId = `wk-card-header-${uid}`
  const bodyId = `wk-card-body-${uid}`
  const ripple = useRipple({ disabled: !live })
  const tiltRef = useTilt(tilt && !disabled, { max: tiltMax })
  const merged = useMergedRefs<HTMLElement>(ref, ripple, tiltRef)
  const labelledBy = header != null ? headerId : children != null ? bodyId : undefined
  const ariaDisabled = disabled || undefined
  // A disabled link keeps link semantics but loses its href (the standard disabled-link pattern).
  const linkAttrs = { href: disabled ? undefined : href, role: disabled ? 'link' : undefined, 'aria-disabled': ariaDisabled }
  const rootAction =
    !clickable || overlay ? {} : href ? linkAttrs : { role: 'button', tabIndex: disabled ? undefined : 0, 'aria-disabled': ariaDisabled }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    // In overlay mode the native <button>/<a> handles Enter/Space itself.
    if (!live || href || overlay) return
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
      {...rootAction}
      className={cx(
        'wk-card',
        `wk-card--${variant}`,
        `wk-card--pad-${padding}`,
        { 'wk-card--interactive': live, 'wk-card--disabled': disabled, 'wk-card--tilt': tilt && !disabled },
        className,
      )}
      data-pressed={pressed ? '' : undefined}
      onClick={(e: MouseEvent<HTMLElement>) => live && onClick?.(e)}
      onKeyDown={chain(onKeyDown, rest.onKeyDown)}
      onPointerDown={chain(() => setPressed(live), rest.onPointerDown)}
      onPointerUp={chain(() => setPressed(false), rest.onPointerUp)}
      onPointerLeave={chain(() => setPressed(false), rest.onPointerLeave)}
      onPointerCancel={chain(() => setPressed(false), rest.onPointerCancel)}
    >
      {overlay &&
        (href ? (
          <a className="wk-card__overlay" {...linkAttrs} aria-labelledby={labelledBy} />
        ) : (
          <button className="wk-card__overlay" type="button" disabled={disabled || undefined} aria-labelledby={labelledBy} />
        ))}
      {media != null && (
        <div className="wk-card__media">
          <WAspectRatio ratio={mediaRatio}>{media}</WAspectRatio>
        </div>
      )}
      {header != null && (
        <div id={overlay ? headerId : undefined} className="wk-card__header">
          {header}
        </div>
      )}
      {children != null && (
        <div id={overlay ? bodyId : undefined} className="wk-card__body">
          {children}
        </div>
      )}
      {actions != null && (
        <div className="wk-card__actions" onClick={stop} onPointerDown={stop}>
          {actions}
        </div>
      )}
      {tilt && glare && !disabled && <span className="wk-card__glare" aria-hidden="true" />}
    </Tag>
  )
}
