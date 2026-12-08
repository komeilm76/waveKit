/**
 * WChip — M3 chip in four flavours:
 *  - `assist`     (default) a button for a contextual action ("Add to calendar")
 *  - `filter`     a toggle: `aria-pressed`, check mark that grows in with a spatial spring
 *  - `input`      a piece of user input with a remove button; Backspace / Delete removes it
 *  - `suggestion` a quick reply / suggested query
 */
import type { HTMLAttributes } from 'react'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { useRipple } from '../../hooks/useRipple.ts'
import { cx } from '../../internal/cx.ts'
import { withHandlers } from '../../internal/events.ts'
import { useControllable } from '../../internal/useControllable.ts'

export interface WChipProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className' | 'defaultSelected' | 'disabled' | 'elevated' | 'href' | 'label' | 'leading' | 'onClick' | 'onRemove' | 'onSelectedChange' | 'removeLabel' | 'selected' | 'trailing' | 'variant'> {
  variant?: 'assist' | 'filter' | 'input' | 'suggestion'
  label?: string
  elevated?: boolean
  disabled?: boolean
  /** Filter chips: selected state. */
  selected?: boolean
  defaultSelected?: boolean
  onSelectedChange?: (selected: boolean) => void
  /** Accessible label of the remove button (input chips). */
  removeLabel?: string
  href?: string
  leading?: ReactNode
  trailing?: ReactNode
  children?: ReactNode
  onClick?: (e: MouseEvent<HTMLElement>) => void
  onRemove?: () => void
  className?: string
}

const check = 'M9.55 18 3.85 12.3l1.43-1.43 4.27 4.28 9.17-9.18 1.43 1.43Z'
const close = 'M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z'

export function WChip({
  variant = 'assist',
  label,
  elevated = false,
  disabled = false,
  selected,
  defaultSelected = false,
  onSelectedChange,
  removeLabel,
  href,
  leading,
  trailing,
  children,
  onClick,
  onRemove,
  className,
  style,
  ...rest
}: WChipProps) {
  const [isOn, setOn] = useControllable(selected, defaultSelected, onSelectedChange)
  const ripple = useRipple({ disabled })
  const isFilter = variant === 'filter'
  const Tag = href ? 'a' : 'button'

  const handleClick = (e: MouseEvent<HTMLElement>) => {
    if (disabled) return
    if (isFilter) setOn(!isOn)
    onClick?.(e)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (variant === 'input' && (e.key === 'Backspace' || e.key === 'Delete') && !disabled) {
      e.preventDefault()
      onRemove?.()
    }
  }

  return (
    // className/style style the wrapper; every other prop goes to the interactive element. Mirrors Vue.
    <span
      style={style}
      className={cx(
        'wk-chip',
        `wk-chip--${variant}`,
        { 'wk-chip--selected': isOn, 'wk-chip--elevated': elevated, 'wk-chip--disabled': disabled, 'wk-chip--has-leading': leading != null || (isFilter && isOn) },
        className,
      )}
    >
      <Tag
        {...withHandlers(rest, { onKeyDown })}
        ref={ripple}
        className="wk-chip__action"
        type={href ? undefined : 'button'}
        href={href && !disabled ? href : undefined}
        disabled={!href && disabled ? true : undefined}
        aria-disabled={href && disabled ? 'true' : undefined}
        aria-pressed={isFilter ? (isOn ? 'true' : 'false') : undefined}
        onClick={handleClick}
      >
        {(leading != null || isFilter) && (
          <span className="wk-chip__leading" aria-hidden="true">
            {isFilter && isOn ? (
              <svg className="wk-chip__check" viewBox="0 0 24 24">
                <path d={check} fill="currentColor" />
              </svg>
            ) : (
              leading
            )}
          </span>
        )}
        <span className="wk-chip__label">{children ?? label}</span>
        {trailing != null && variant !== 'input' && (
          <span className="wk-chip__trailing" aria-hidden="true">
            {trailing}
          </span>
        )}
      </Tag>
      {variant === 'input' && (
        <button
          type="button"
          className="wk-chip__remove"
          tabIndex={-1}
          disabled={disabled}
          aria-label={removeLabel ?? `Remove ${label ?? ''}`.trim()}
          onClick={(e) => {
            e.stopPropagation()
            onRemove?.()
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={close} fill="currentColor" />
          </svg>
        </button>
      )}
    </span>
  )
}
