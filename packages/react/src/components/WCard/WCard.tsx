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
 * - `glassMaterial` (as in Vue): the glass's look in named settings, a preset (`clear` default,
 *   `regular`, `frosted`, `satin`, `crystal`) or `{ preset?, finish, curvature, thickness, frost,
 *   clarity, dispersion }`. Changes morph; a live glass card energises under the pointer.
 */
import { useId, useState, type ElementType, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type HTMLAttributes } from 'react'
import { useRipple } from '../../hooks/useRipple.ts'
import { useTilt } from '../../hooks/useTilt.ts'
import { cx } from '../../internal/cx.ts'
import { chain } from '../../internal/events.ts'
import { useMergedRefs } from '../../internal/refs.ts'
import { WAspectRatio } from '../WAspectRatio/WAspectRatio.tsx'
import { WGlass } from '../WGlass/WGlass.tsx'
import { GlassSurface, useGlass } from '../../hooks/useGlass.tsx'
import { useWaveKit } from '../../context.tsx'
import type { GlassMaterialInput } from '@wavekit/core'

export interface WCardProps extends Omit<HTMLAttributes<HTMLElement>, 'actions' | 'as' | 'children' | 'className' | 'disabled' | 'glare' | 'header' | 'href' | 'interactive' | 'media' | 'mediaRatio' | 'onClick' | 'padding' | 'ref' | 'tilt' | 'tiltMax' | 'variant'> {
  variant?: 'elevated' | 'filled' | 'outlined' | 'glass'
  /** Liquid Glass surface (`true` adaptive, `'dark'`): a thick glass layer behind the content. `variant="glass"` is an alias. */
  glass?: boolean | 'light' | 'dark'
  /** The glass's look in named settings: a preset (`clear` default, `regular`, `frosted`, `satin`, `crystal`) or `{ preset?, finish, curvature, thickness, frost, clarity, dispersion }`. Changes morph. */
  glassMaterial?: GlassMaterialInput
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
  glass,
  interactive = false,
  tilt = false,
  tiltMax = 8,
  glare = true,
  href,
  as,
  padding = 'md',
  mediaRatio = '16 / 9',
  disabled = false,
  glassMaterial = 'clear',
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
  /** A mouse or pen over the card (touch has no hover: pressing lights it instead). */
  const [hovered, setHovered] = useState(false)
  const clickable = interactive || Boolean(href)
  const live = clickable && !disabled
  const overlay = clickable && actions != null
  const config = useWaveKit()
  const inherited = useGlass(glass)
  // `variant="glass"` is always glass (its tint from the prop, then the site-wide setting); otherwise
  // the `glass` prop, then the site-wide setting (not inside another glass surface).
  const glassTint = variant === 'glass' ? (glass === 'dark' || (glass !== 'light' && config.glass === 'dark') ? 'dark' : 'light') : inherited
  const Tag: ElementType = as ?? (href && !overlay ? 'a' : 'div')
  const uid = useId()
  const headerId = `wk-card-header-${uid}`
  const bodyId = `wk-card-body-${uid}`
  const ripple = useRipple({ disabled: !live })
  // The press settle rides the tilt's spring (the inline transform defeats the CSS press rule).
  const tiltRef = useTilt(tilt && !disabled, { max: tiltMax, pressScale: interactive ? 0.96 : 0 })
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
        {
          'wk-card--interactive': live,
          'wk-card--disabled': disabled,
          'wk-card--tilt': tilt && !disabled,
          'wk-card--glass': glassTint !== null && variant !== 'glass',
          'wk-card--glass-dark': glassTint === 'dark',
        },
        className,
      )}
      data-pressed={pressed ? '' : undefined}
      onClick={(e: MouseEvent<HTMLElement>) => live && onClick?.(e)}
      onKeyDown={chain(onKeyDown, rest.onKeyDown)}
      onPointerDown={chain(() => setPressed(live), rest.onPointerDown)}
      onPointerUp={chain(() => setPressed(false), rest.onPointerUp)}
      onPointerEnter={chain((e: { pointerType: string }) => setHovered(e.pointerType !== 'touch'), rest.onPointerEnter)}
      onPointerLeave={chain(() => {
        setPressed(false)
        setHovered(false)
      }, rest.onPointerLeave)}
      onPointerCancel={chain(() => setPressed(false), rest.onPointerCancel)}
    >
      {glassTint && <WGlass as="span" className="wk-glass-layer" radius="auto" bezel="auto" material={glassMaterial} energized={live && (hovered || pressed)} tint={glassTint} />}
      {overlay &&
        (href ? (
          <a className="wk-card__overlay" {...linkAttrs} aria-labelledby={labelledBy} />
        ) : (
          <button className="wk-card__overlay" type="button" disabled={disabled || undefined} aria-labelledby={labelledBy} />
        ))}
      <GlassSurface on={glassTint !== null}>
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
      </GlassSurface>
      {tilt && glare && !disabled && <span className="wk-card__glare" aria-hidden="true" />}
    </Tag>
  )
}
