/**
 * WRadioGroup — `role="radiogroup"` container sharing name / value / disabled with its WRadio
 * children.
 *
 * Roving focus comes from the platform: radios that share a `name` form one tab stop, Tab lands
 * on the checked radio (or the first), and arrow keys move *and* select, including RTL and
 * wrap-around, in every browser and with every screen reader.
 */
import type { GlassPreference } from '@wavekit/core'
import { useId, useMemo, type ReactNode, type HTMLAttributes } from 'react'
import { GlassScope, useGlass } from '../../hooks/useGlass.tsx'
import { cx } from '../../internal/cx.ts'
import { useControllable } from '../../internal/useControllable.ts'
import { RadioGroupContext, type RadioValue } from './context.ts'

export interface WRadioGroupProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className' | 'defaultValue' | 'disabled' | 'error' | 'glass' | 'helper' | 'label' | 'name' | 'onValueChange' | 'orientation' | 'required' | 'value'> {
  value?: RadioValue | null
  defaultValue?: RadioValue | null
  onValueChange?: (value: RadioValue) => void
  label?: ReactNode
  name?: string
  orientation?: 'vertical' | 'horizontal'
  disabled?: boolean
  error?: boolean
  helper?: string
  /** Liquid Glass for the radios (a scope, as `<WThemeProvider glass>`; a radio's own prop wins); `false` opts the group out. */
  glass?: GlassPreference
  required?: boolean
  className?: string
  children?: ReactNode
}

export function WRadioGroup({
  value,
  defaultValue = null,
  onValueChange,
  label,
  name,
  orientation = 'vertical',
  disabled = false,
  error = false,
  helper,
  glass,
  required = false,
  className,
  children,
  ...rest
}: WRadioGroupProps) {
  const [model, setModel] = useControllable<RadioValue | null>(value, defaultValue, onValueChange as (v: RadioValue | null) => void)
  const uid = useId()
  const labelId = `wk-radio-group-label-${uid}`
  const helperId = `wk-radio-group-helper-${uid}`
  const groupName = name ?? `wk-radio-${uid}`
  // Dark glass radios carry white text: so do the group's label and helper beside them.
  const glassTint = useGlass(glass)
  const ctx = useMemo(
    () => ({ name: groupName, value: model, disabled, error, select: (v: RadioValue) => setModel(v) }),
    [groupName, model, disabled, error, setModel],
  )
  return (
    <GlassScope glass={glass}>
      <RadioGroupContext.Provider value={ctx}>
        <div
          {...rest}
          role="radiogroup"
          className={cx('wk-radio-group', `wk-radio-group--${orientation}`, { 'wk-radio-group--error': error, 'wk-radio-group--glass-dark': glassTint === 'dark' }, className)}
          aria-labelledby={label ? labelId : undefined}
          // A user-supplied aria-describedby wins, as with Vue's attribute fallthrough.
          aria-describedby={rest['aria-describedby'] ?? (helper ? helperId : undefined)}
          aria-disabled={disabled ? 'true' : undefined}
          aria-required={required ? 'true' : undefined}
          aria-invalid={error ? 'true' : undefined}
        >
          {label && (
            <div id={labelId} className="wk-radio-group__label">
              {label}
            </div>
          )}
          <div className="wk-radio-group__items">{children}</div>
          {helper && (
            <div id={helperId} className="wk-radio-group__helper">
              {helper}
            </div>
          )}
        </div>
      </RadioGroupContext.Provider>
    </GlassScope>
  )
}
