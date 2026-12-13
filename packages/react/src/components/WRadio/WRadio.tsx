/**
 * WRadio — a real `<input type="radio">` (visually hidden) with an animated dot.
 *
 * Inside WRadioGroup it takes name / checked / disabled from the group. Standalone it is checked
 * when `checked === value` (controlled) and reports `onCheckedChange(value)`. The inner dot scales
 * in with a fast spatial spring; the outer ring changes colour with an effects spring.
 *
 * `glass` (or the site-wide setting, or a glass WRadioGroup; liquid-glass.md §19): the ring is a
 * glass bead, filled with tinted glass when checked, its white dot springing in. While pressed it
 * swells into a clear convex lens (`.wk-radio__bubble`), as the glass switch's knob does.
 */
import type { GlassPreference } from '@wavekit/core'
import { useContext, useId, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react'
import { useGlass } from '../../hooks/useGlass.tsx'
import { useGlassTouch } from '../../hooks/useGlassTouch.ts'
import { useRipple } from '../../hooks/useRipple.ts'
import { cx } from '../../internal/cx.ts'
import { useControllable } from '../../internal/useControllable.ts'
import { WGlass } from '../WGlass/WGlass.tsx'
import { RadioGroupContext, type RadioValue } from '../WRadioGroup/context.ts'

export interface WRadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'checked' | 'defaultChecked' | 'children' | 'onChange'> {
  value: RadioValue
  /** Standalone use: the selected value of the radio set. */
  checked?: RadioValue | null
  defaultChecked?: RadioValue | null
  onCheckedChange?: (value: RadioValue) => void
  label?: string
  /** Secondary line under the label. */
  description?: string
  /** Liquid Glass (`true` adaptive, `'dark'` white text over photos); `false` opts out of the site-wide setting (and of a glass WRadioGroup). */
  glass?: GlassPreference
  children?: ReactNode
  className?: string
  style?: CSSProperties
}

export function WRadio({
  value,
  checked,
  defaultChecked = null,
  onCheckedChange,
  label,
  description,
  glass,
  disabled = false,
  name,
  id,
  className,
  style,
  children,
  ...rest
}: WRadioProps) {
  const group = useContext(RadioGroupContext)
  const [model, setModel] = useControllable<RadioValue | null>(checked, defaultChecked, onCheckedChange as (v: RadioValue | null) => void)
  const autoId = useId()
  const inputId = id ?? `wk-radio-${autoId}`
  const descId = `wk-radio-desc-${autoId}`
  const isDisabled = disabled || Boolean(group?.disabled)
  const glassTint = useGlass(glass)
  // The press that shows the lens: tracked, as iOS applies `:active` to a label unreliably.
  const glassTouch = useGlassTouch({ swell: 0, enabled: () => glassTint !== null && !isDisabled })
  const halo = useRipple({ centered: true, disabled: isDisabled || glassTint !== null })
  const isOn = group ? group.value === value : model === value
  const error = Boolean(group?.error)

  const onChange = () => {
    if (group) group.select(value)
    else setModel(value)
  }

  return (
    <label
      className={cx('wk-radio', {
          'wk-radio--checked': isOn,
          'wk-radio--disabled': isDisabled,
          'wk-radio--error': error,
          'wk-radio--glass': glassTint,
          'wk-radio--glass-dark': glassTint === 'dark',
        }, className)}
      style={style}
      htmlFor={inputId}
      {...glassTouch}
    >
      <span ref={halo} className="wk-radio__control">
        <input
          {...rest}
          id={inputId}
          className="wk-radio__input"
          type="radio"
          name={group?.name ?? name}
          value={String(value)}
          checked={isOn}
          disabled={isDisabled}
          aria-describedby={description ? descId : undefined}
          onChange={onChange}
        />
        <span className="wk-radio__ring" aria-hidden="true">
          <span className="wk-radio__dot" />
        </span>
        {/* The pressed lens: convex, clear (no wash), a slight red/blue split at its rim. */}
        {glassTint && (
          <WGlass
            as="span"
            aria-hidden="true"
            className="wk-radio__bubble"
            edge="magnify"
            surface="convex-circle"
            radius="auto"
            bezel={10}
            thickness={9}
            minScale={0.5}
            blur={0}
            specular={0.7}
            dispersion={0.3}
            tint="none"
          />
        )}
      </span>
      {(label || description || children) && (
        <span className="wk-radio__text">
          <span className="wk-radio__label">{children ?? label}</span>
          {description && (
            <span id={descId} className="wk-radio__desc">
              {description}
            </span>
          )}
        </span>
      )}
    </label>
  )
}
