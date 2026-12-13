/**
 * WTextField — text input with floating label (filled or outlined), helper / error text, counter,
 * prefix/suffix, clear button, password reveal and multi-line mode.
 *
 * UX & a11y details:
 * - Real `<label for>` + `aria-describedby` for helper/error, `aria-invalid` on error.
 * - Error text lives in a polite live region; the field gives one gentle shake when an error
 *   appears (removed under reduced motion).
 * - Input font-size is ≥ 16 px so iOS Safari never zooms the page on focus.
 * - Outlined variant uses a notched outline so the floating label never overlaps the border.
 * - Liquid Glass (`glass`, or the site-wide `glass` setting): the filled layout on a rounded glass
 *   container; the variant's own container gives way, so `variant` only matters with glass off.
 * - Multi-line grows with content (`field-sizing: content`, graceful fallback).
 */
import { useEffect, useId, useImperativeHandle, useRef, useState, type CSSProperties, type FocusEvent, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import type { GlassPreference } from '../../context.tsx'
import { GlassSurface, useGlass } from '../../hooks/useGlass.tsx'
import { useGlassTouch, useGlassWobble } from '../../hooks/useGlassTouch.ts'
import { useReducedMotion } from '../../hooks/useReducedMotion.ts'
import { cx } from '../../internal/cx.ts'
import { WGlass } from '../WGlass/WGlass.tsx'
import { WSpinner } from '../WSpinner/WSpinner.tsx'
import { useControllable } from '../../internal/useControllable.ts'

export interface WTextFieldHandle {
  focus(): void
  blur(): void
  el: HTMLInputElement | HTMLTextAreaElement | null
}

export interface WTextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'prefix' | 'onChange' | 'size'> {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  label?: string
  variant?: 'filled' | 'outlined'
  /** Liquid Glass container (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. Replaces the variant's container. */
  glass?: GlassPreference
  helper?: string
  /** `true` for an error state, or a message string. */
  error?: string | boolean
  clearable?: boolean
  /** Busy (validating, fetching suggestions): a spinner in the field and `aria-busy`. */
  loading?: boolean
  counter?: boolean
  prefix?: string
  suffix?: string
  multiline?: boolean
  rows?: number
  leading?: ReactNode
  trailing?: ReactNode
  onClear?: () => void
  className?: string
  style?: CSSProperties
  ref?: Ref<WTextFieldHandle>
}

const ICON_CLEAR = 'M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z'
const ICON_SHOW = 'M12 16q1.88 0 3.19-1.31Q16.5 13.38 16.5 11.5t-1.31-3.19Q13.88 7 12 7T8.81 8.31Q7.5 9.63 7.5 11.5t1.31 3.19Q10.13 16 12 16Zm0-1.8q-1.13 0-1.91-.79-.79-.78-.79-1.91t.79-1.91q.78-.79 1.91-.79t1.91.79q.79.78.79 1.91t-.79 1.91q-.78.79-1.91.79Zm0 4.8q-3.65 0-6.65-2.04T1 11.5q1.35-3.42 4.35-5.46T12 4q3.65 0 6.65 2.04T23 11.5q-1.35 3.42-4.35 5.46T12 19Z'
const ICON_HIDE = 'm19.8 22.6-4.2-4.15q-.88.28-1.76.41-.89.14-1.84.14-3.78 0-6.73-2.09Q2.33 14.83 1 11.5q.53-1.33 1.33-2.47.8-1.15 1.82-2.08L1.4 4.2l1.4-1.4 18.4 18.4ZM12 16q.28 0 .53-.03.25-.02.52-.07l-5.4-5.4q-.05.27-.07.52-.03.25-.03.48 0 1.88 1.31 3.19Q10.13 16 12 16Zm7.3.45-3.18-3.15q.18-.42.28-.86.1-.44.1-.94 0-1.88-1.31-3.19Q13.88 7 12 7q-.5 0-.94.1-.44.1-.86.3L7.65 4.85q1.03-.43 2.1-.64Q10.83 4 12 4q3.78 0 6.73 2.09Q21.68 8.18 23 11.5q-.58 1.48-1.51 2.75-.94 1.28-2.19 2.2Z'

/** Types whose native input always shows its own text (a date mask, a colour swatch…): the label stays floated. */
const SELF_FILLED = new Set(['date', 'time', 'datetime-local', 'month', 'week', 'color', 'file'])

export function WTextField({
  value,
  defaultValue = '',
  onValueChange,
  label,
  variant = 'filled',
  glass,
  type = 'text',
  placeholder,
  helper,
  error,
  disabled = false,
  readOnly = false,
  loading = false,
  required = false,
  clearable = false,
  maxLength,
  counter = false,
  prefix,
  suffix,
  multiline = false,
  rows = 3,
  id,
  name,
  autoComplete,
  leading,
  trailing,
  onClear,
  onFocus,
  onBlur,
  className,
  style,
  ref,
  ...rest
}: WTextFieldProps) {
  const [model, setModel] = useControllable(value, defaultValue, onValueChange)
  const autoId = useId()
  const inputId = id ?? `wk-field-${autoId}`
  const supportId = `${inputId}-support`
  const control = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const [focused, setFocused] = useState(false)
  const glassTint = useGlass(glass)
  const [revealed, setRevealed] = useState(false)
  const [shaking, setShaking] = useState(false)

  useImperativeHandle(ref, () => ({
    focus: () => control.current?.focus(),
    blur: () => control.current?.blur(),
    get el() {
      return control.current
    },
  }))

  const hasError = Boolean(error)
  const errorText = typeof error === 'string' ? error : ''
  const supportText = errorText || helper || ''
  const filled = model !== '' && model != null
  const floated = focused || filled || Boolean(placeholder) || Boolean(prefix) || SELF_FILLED.has(type)
  const isPassword = type === 'password'
  const inputType = isPassword && revealed ? 'text' : type

  // Interactive glass (as Vue's useFieldGlass): the light follows the pointer, a press blooms it and
  // gives the field; the field's own buttons light it without the give.
  const locked = Boolean(disabled || readOnly)
  const glassTouch = useGlassTouch({ skip: '.wk-field__action, .wk-select__chevron', enabled: () => glassTint !== null && !locked })
  // A glass field wobbles its glass once as an error appears, unless it is being typed in.
  const reducedMotion = useReducedMotion()
  const wobble = useGlassWobble(hasError, glassTint !== null && !focused && !locked && !reducedMotion)

  // A plain field shakes once when an error appears (not on every re-render while it stays).
  const hadError = useRef(hasError)
  useEffect(() => {
    if (hasError && !hadError.current && !glassTint) {
      setShaking(false)
      // No cleanup on purpose: StrictMode's re-run would cancel the shake (setState after unmount is a no-op).
      setTimeout(() => setShaking(true), 0)
    }
    hadError.current = hasError
  }, [hasError])

  const clear = () => {
    setModel('')
    onClear?.()
    control.current?.focus()
  }
  const shared = {
    ...rest,
    id: inputId,
    ref: control,
    className: 'wk-field__input',
    value: model,
    placeholder,
    disabled,
    readOnly,
    required,
    maxLength,
    name,
    autoComplete,
    'aria-invalid': hasError ? ('true' as const) : undefined,
    'aria-busy': loading ? ('true' as const) : undefined,
    'aria-describedby': supportText || counter ? supportId : undefined,
    onChange: (e: { target: { value: string } }) => setModel(e.target.value),
    onFocus: (e: FocusEvent<HTMLInputElement>) => {
      setFocused(true)
      onFocus?.(e)
    },
    onBlur: (e: FocusEvent<HTMLInputElement>) => {
      setFocused(false)
      onBlur?.(e)
    },
  }

  return (
    // Slot content (a trailing button) sits on the glass: it does not follow the site-wide setting.
    <GlassSurface on={glassTint !== null}>
    <div
      className={cx(
        'wk-field',
        ...(glassTint ? ['wk-field--filled', 'wk-field--glass', ...(glassTint === 'dark' ? ['wk-field--glass-dark'] : []), ...(wobble ? ['wk-field--wobble'] : [])] : [`wk-field--${variant}`]),
        {
          'wk-field--focused': focused,
          'wk-field--floated': floated,
          'wk-field--error': hasError,
          'wk-field--disabled': disabled,
          'wk-field--readonly': readOnly && !disabled,
          'wk-field--loading': loading,
          'wk-field--multiline': multiline,
          'wk-field--has-label': !!label,
          'wk-animate wk-animate--shake-x': shaking,
        },
        className,
      )}
      style={style}
      onAnimationEnd={() => setShaking(false)}
    >
      <div
        className="wk-field__container"
        {...glassTouch}
        onClick={(e) => {
          // A control in a slot (a picker toggle, a link) keeps its own click instead of losing focus to the input.
          const hit = (e.target as Element | null)?.closest('button, a[href], input, select, textarea, [tabindex]')
          if (hit && hit !== control.current) return
          control.current?.focus()
        }}
      >
        {/* Thin glass with its bend kept in the rim, clear of the label and the value (as Vue's md field). */}
        {glassTint && <WGlass as="span" className="wk-glass-layer wk-glass-layer--thin" radius="auto" bezel={14} thickness={21} blur={2} specular={0.55} tint={glassTint} />}
        {leading != null && <span className="wk-field__icon wk-field__icon--leading">{leading}</span>}
        <div className="wk-field__body">
          {label && (
            <label className="wk-field__label" htmlFor={inputId}>
              {label}
              {required && (
                <span className="wk-field__required" aria-hidden="true">
                  *
                </span>
              )}
            </label>
          )}
          <div className="wk-field__row">
            {prefix && (
              <span className="wk-field__affix" aria-hidden="true">
                {prefix}
              </span>
            )}
            {multiline ? <textarea {...(shared as object)} rows={rows} /> : <input {...shared} type={inputType} />}
            {suffix && (
              <span className="wk-field__affix" aria-hidden="true">
                {suffix}
              </span>
            )}
          </div>
        </div>
        {loading && <WSpinner className="wk-field__spinner" size={20} />}
        {clearable && filled && !disabled && !readOnly && (
          <button
            type="button"
            className="wk-field__action"
            aria-label="Clear"
            // Pressing it keeps focus (and the caret, and a touch keyboard) in the input.
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation()
              clear()
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d={ICON_CLEAR} />
            </svg>
          </button>
        )}
        {isPassword && (
          <button
            type="button"
            className="wk-field__action"
            aria-label={revealed ? 'Hide password' : 'Show password'}
            aria-pressed={revealed ? 'true' : 'false'}
            disabled={disabled}
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation()
              setRevealed(!revealed)
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d={revealed ? ICON_SHOW : ICON_HIDE} />
            </svg>
          </button>
        )}
        {trailing != null && <span className="wk-field__icon wk-field__icon--trailing">{trailing}</span>}
        {!glassTint && variant === 'outlined' && (
          <fieldset className="wk-field__outline" aria-hidden="true">
            <legend className="wk-field__notch">{label && <span>{`${label}${required ? ' *' : ''}`}</span>}</legend>
          </fieldset>
        )}
      </div>
      {/* Always rendered: a live region must exist before its text changes (see the Vue adapter). */}
      <div id={supportId} className={supportText || counter ? 'wk-field__support' : 'wk-field__support wk-field__support--empty'}>
        <span className="wk-field__support-text" aria-live="polite">
          {supportText}
        </span>
        {counter && (
          <span className="wk-field__counter">
            {model.length}
            {maxLength ? ` / ${maxLength}` : null}
          </span>
        )}
      </div>
    </div>
    </GlassSurface>
  )
}
