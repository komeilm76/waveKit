/**
 * WCheckbox — a real (visually hidden) `<input type="checkbox">`, so forms, labels, screen
 * readers, autofill and browser validation all work natively. The visual box draws its check
 * mark with an animated SVG stroke and pops with a spatial spring.
 *
 * `checked` is a boolean, or an array when `value` is set (checkbox groups).
 */
import { useId, useRef, type ChangeEvent, type CSSProperties, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { useRipple } from '../../hooks/useRipple.ts'
import { cx } from '../../internal/cx.ts'
import { useIsoLayoutEffect } from '../../internal/env.ts'
import { useMergedRefs } from '../../internal/refs.ts'
import { useControllable } from '../../internal/useControllable.ts'

export type CheckboxModel = boolean | Array<string | number>

export interface WCheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'checked' | 'defaultChecked' | 'value' | 'children' | 'onChange'> {
  checked?: CheckboxModel
  defaultChecked?: CheckboxModel
  onCheckedChange?: (checked: CheckboxModel) => void
  label?: string
  value?: string | number
  indeterminate?: boolean
  error?: boolean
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
  const halo = useRipple({ centered: true, disabled })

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
      className={cx('wk-checkbox', { 'wk-checkbox--checked': isOn || indeterminate, 'wk-checkbox--disabled': disabled, 'wk-checkbox--error': error }, className)}
      style={style}
      htmlFor={inputId}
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
      </span>
      {(label || children) && <span className="wk-checkbox__label">{children ?? label}</span>}
    </label>
  )
}
