/**
 * WCheckbox — a real (visually hidden) `<input type="checkbox">`, so forms, labels, screen
 * readers, autofill and browser validation all work natively. The visual box draws its check
 * mark with an animated SVG stroke and pops with a spatial spring.
 *
 * `checked` is a boolean, or an array when `value` is set (checkbox groups).
 *
 * `glass` (or the site-wide setting; liquid-glass.md §19): the box is a glass bead, filled with
 * tinted glass when checked. While pressed it swells into a clear convex lens (`.wk-checkbox__bubble`),
 * as the glass switch's knob does.
 */
import type { GlassPreference } from '@wavekit/core'
import { useId, useRef, type ChangeEvent, type CSSProperties, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { useGlass } from '../../hooks/useGlass.tsx'
import { useGlassTouch } from '../../hooks/useGlassTouch.ts'
import { useRipple } from '../../hooks/useRipple.ts'
import { cx } from '../../internal/cx.ts'
import { useIsoLayoutEffect } from '../../internal/env.ts'
import { useMergedRefs } from '../../internal/refs.ts'
import { useControllable } from '../../internal/useControllable.ts'
import { WGlass } from '../WGlass/WGlass.tsx'

export type CheckboxModel = boolean | Array<string | number>

export interface WCheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'checked' | 'defaultChecked' | 'value' | 'children' | 'onChange'> {
  checked?: CheckboxModel
  defaultChecked?: CheckboxModel
  onCheckedChange?: (checked: CheckboxModel) => void
  label?: string
  value?: string | number
  indeterminate?: boolean
  error?: boolean
  /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting. */
  glass?: GlassPreference
  children?: ReactNode
  className?: string
  style?: CSSProperties
  ref?: Ref<HTMLInputElement>
}

export function WCheckbox({
  checked,
  defaultChecked = false,
  onCheckedChange,
  label,
  value,
  indeterminate = false,
  disabled = false,
  error = false,
  glass,
  name,
  required = false,
  id,
  className,
  style,
  children,
  ref,
  ...rest
}: WCheckboxProps) {
  const [model, setModel] = useControllable<CheckboxModel>(checked, defaultChecked, onCheckedChange)
  const autoId = useId()
  const inputId = id ?? `wk-checkbox-${autoId}`
  const input = useRef<HTMLInputElement | null>(null)
  const inputRef = useMergedRefs(ref, input)
  const glassTint = useGlass(glass)
  // The press that shows the lens: tracked, as iOS applies `:active` to a label unreliably.
  const glassTouch = useGlassTouch({ swell: 0, enabled: () => glassTint !== null && !disabled })
  const halo = useRipple({ centered: true, disabled: disabled || glassTint !== null })

  const isOn = Array.isArray(model) ? value !== undefined && model.includes(value) : Boolean(model)
  useIsoLayoutEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate
  }, [indeterminate])

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const next = e.target.checked
    if (Array.isArray(model)) {
      const v = value as string | number
      setModel(next ? [...model.filter((x) => x !== v), v] : model.filter((x) => x !== v))
    } else setModel(next)
  }

  return (
    <label
      className={cx('wk-checkbox', {
          'wk-checkbox--checked': isOn || indeterminate,
          'wk-checkbox--disabled': disabled,
          'wk-checkbox--error': error,
          'wk-checkbox--glass': glassTint,
          'wk-checkbox--glass-dark': glassTint === 'dark',
        }, className)}
      style={style}
      htmlFor={inputId}
      {...glassTouch}
    >
      <span ref={halo} className="wk-checkbox__control">
        <input
          {...rest}
          id={inputId}
          ref={inputRef}
          className="wk-checkbox__input"
          type="checkbox"
          checked={isOn}
          disabled={disabled}
          name={name}
          value={value}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          onChange={onChange}
        />
        <span className="wk-checkbox__box" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            {indeterminate ? (
              <path className="wk-checkbox__mark" d="M6 12h12" pathLength={1} />
            ) : (
              <path className="wk-checkbox__mark" d="M5 12.25l4.5 4.5L19 7.25" pathLength={1} />
            )}
          </svg>
        </span>
        {/* The pressed lens: convex, clear (no wash), a slight red/blue split at its rim. */}
        {glassTint && (
          <WGlass
            as="span"
            aria-hidden="true"
            className="wk-checkbox__bubble"
            edge="magnify"
            surface="convex-squircle"
            radius="auto"
            bezel={9}
            thickness={8}
            minScale={0.5}
            blur={0}
            specular={0.7}
            dispersion={0.3}
            tint="none"
          />
        )}
      </span>
      {(label || children) && <span className="wk-checkbox__label">{children ?? label}</span>}
    </label>
  )
}
