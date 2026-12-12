/**
 * WButton — the primary action primitive.
 *
 * - 6 variants × 6 colours × 5 sizes, round or square shape, icon-only mode
 * - Press feedback: spring scale + shape morph (corners tighten on press, M3 Expressive style)
 *   + touch-aware ripple. Hover state layer only on hover-capable devices (no sticky hover).
 * - Disabled uses `aria-disabled` so the control stays discoverable by keyboard/screen readers.
 * - Loading keeps the button width stable (no layout shift) and announces `aria-busy`.
 * - Small sizes get an invisible 48 px hit area (WCAG 2.5.8 target size).
 * - Liquid Glass (`glass`, or the site-wide `glass` setting): a thin glass layer behind the content.
 *   `filled` is tinted glass, `tonal` / `outlined` / `elevated` clear glass; a `text` button follows
 *   only its own `glass` prop. `variant="glass"` (clear glass) is kept as an alias.
 */
import { useEffect, useState, type ElementType, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { useWaveKit, type GlassPreference } from '../../context.tsx'
import { useGlass } from '../../hooks/useGlass.tsx'
import { useRipple } from '../../hooks/useRipple.ts'
import { CssTransition } from '../../internal/CssTransition.tsx'
import { cx } from '../../internal/cx.ts'
import { isDev } from '../../internal/env.ts'
import { useMergedRefs } from '../../internal/refs.ts'
import { WGlass } from '../WGlass/WGlass.tsx'
import { WSpinner } from '../WSpinner/WSpinner.tsx'
import type { ButtonColor, ButtonSize, ButtonVariant } from './types.ts'

export interface WButtonProps extends Omit<HTMLAttributes<HTMLElement>, 'color'> {
  variant?: ButtonVariant
  color?: ButtonColor
  size?: ButtonSize
  shape?: 'round' | 'square'
  /** Square/circular icon-only button. Requires `aria-label`. */
  icon?: boolean
  disabled?: boolean
  loading?: boolean
  /** Accessible text announced while loading. */
  loadingLabel?: string
  block?: boolean
  ripple?: boolean
  /** Renders an `<a>` when set. */
  href?: string
  type?: 'button' | 'submit' | 'reset'
  as?: ElementType
  leading?: ReactNode
  trailing?: ReactNode
  /** Liquid Glass surface: `true` adaptive, `'dark'` (white text, for photos), `false` to opt out of the site-wide setting. */
  glass?: GlassPreference
  ref?: Ref<HTMLElement>
}

const spinnerSizes: Record<ButtonSize, number> = { xs: 14, sm: 16, md: 18, lg: 20, xl: 24 }
/** Thin glass, its bend kept in the rim (a third of the height) and clear of the label. */
const glassBezels: Record<ButtonSize, number> = { xs: 8, sm: 10, md: 12, lg: 14, xl: 16 }

export function WButton({
  variant = 'filled',
  color = 'primary',
  size = 'md',
  shape = 'round',
  icon = false,
  disabled = false,
  loading = false,
  loadingLabel = 'Loading',
  block = false,
  ripple = true,
  href,
  type = 'button',
  as,
  leading,
  trailing,
  glass,
  children,
  className,
  ref,
  onClick,
  onKeyDown,
  onKeyUp,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onBlur,
  ...rest
}: WButtonProps) {
  const [pressed, setPressed] = useState(false)
  const inactive = disabled || loading
  const Tag: ElementType = as ?? (href ? 'a' : 'button')
  const rippleRef = useRipple({ disabled: !ripple || inactive, centered: icon })
  const merged = useMergedRefs<HTMLElement>(ref, rippleRef)
  const config = useWaveKit()
  const inherited = useGlass(glass)
  // `variant="glass"` is always glass (dark when the site's glass is dark); a text button has no surface.
  const glassTint =
    variant === 'glass' ? (glass === 'dark' || (glass !== 'light' && config.glass === 'dark') ? 'dark' : 'light') : variant === 'text' && glass === undefined ? null : inherited

  let a11y: Record<string, unknown>
  if (Tag === 'button') a11y = { type }
  else if (Tag === 'a') {
    const target = inactive ? undefined : href
    // A disabled link has no href, so restore focusability and keep link semantics.
    a11y = target ? { href: target } : { role: 'link', tabIndex: 0 }
  } else a11y = { role: 'button', tabIndex: 0 }

  const label = rest['aria-label'] ?? rest['aria-labelledby']
  useEffect(() => {
    if (isDev() && icon && !label) console.warn('[wavekit] <WButton icon> needs an aria-label so screen-reader users know what it does.')
  }, [icon, label])

  const press = (on: boolean) => setPressed(on && !inactive)
  const handleClick = (e: MouseEvent<HTMLElement>) => {
    if (inactive) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    onClick?.(e)
  }
  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(e)
    if (e.key === ' ' || e.key === 'Enter') press(true)
    // Native <a> doesn't activate on Space; make link-buttons behave like buttons.
    if (e.key === ' ' && Tag !== 'button') e.preventDefault()
  }
  const handleKeyUp = (e: KeyboardEvent<HTMLElement>) => {
    onKeyUp?.(e)
    press(false)
    if (e.key === ' ' && Tag !== 'button' && !inactive) e.currentTarget.click()
  }

  return (
    <Tag
      {...a11y}
      {...rest}
      ref={merged}
      className={cx(
        'wk-button',
        `wk-button--${variant}`,
        `wk-button--${color}`,
        `wk-button--${size}`,
        `wk-button--${shape}`,
        {
          'wk-button--icon': icon,
          'wk-button--block': block,
          'wk-button--loading': loading,
          'wk-button--glass': glassTint !== null && variant !== 'glass',
          'wk-button--glass-dark': glassTint === 'dark',
        },
        className,
      )}
      aria-disabled={inactive ? 'true' : undefined}
      aria-busy={loading ? 'true' : undefined}
      data-pressed={pressed ? '' : undefined}
      onClick={handleClick}
      onPointerDown={(e: PointerEvent<HTMLElement>) => (onPointerDown?.(e), press(true))}
      onPointerUp={(e: PointerEvent<HTMLElement>) => (onPointerUp?.(e), press(false))}
      onPointerLeave={(e: PointerEvent<HTMLElement>) => (onPointerLeave?.(e), press(false))}
      onPointerCancel={(e: PointerEvent<HTMLElement>) => (onPointerCancel?.(e), press(false))}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={(e: FocusEvent<HTMLElement>) => (onBlur?.(e), press(false))}
    >
      {glassTint && (
        <WGlass
          as="span"
          className="wk-glass-layer wk-glass-layer--thin"
          radius="auto"
          bezel={glassBezels[size]}
          thickness={glassBezels[size] * 1.5}
          blur={2}
          specular={0.55}
          tint={glassTint}
        />
      )}
      <span className="wk-button__content">
        {leading != null && <span className="wk-button__icon">{leading}</span>}
        {children != null && children !== false && <span className="wk-button__label">{children}</span>}
        {trailing != null && <span className="wk-button__icon">{trailing}</span>}
      </span>
      <CssTransition name="wk-button-spinner" show={loading}>
        <span className="wk-button__spinner">
          <WSpinner size={spinnerSizes[size]} thickness={2.5} />
          <span className="wk-visually-hidden">{loadingLabel}</span>
        </span>
      </CssTransition>
    </Tag>
  )
}
