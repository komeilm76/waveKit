/**
 * Validation rules and timing policy, framework-neutral.
 *
 * A rule returns `true` (valid) or an error message; it may be async (server checks).
 * Messages are plain strings so apps can translate them; every factory accepts its own message.
 */
import { graphemes } from '../motion/text.ts'

export type RuleResult = true | string
export type Rule<V = unknown, F = Record<string, unknown>> = (value: V, values: F) => RuleResult | Promise<RuleResult>

const isBlank = (v: unknown) => v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && v.length === 0)
/** Length as users perceive it: graphemes, so 👩‍👩‍👧 counts as one character, not 5 code points / 8 UTF-16 units. */
const len = (v: unknown) => (Array.isArray(v) ? v.length : typeof v === 'string' ? graphemes(v).length : 0)

export const rules = {
  required: (message = 'This field is required'): Rule => (v) => (isBlank(v) ? message : true),
  minLength: (n: number, message?: string): Rule => (v) => isBlank(v) || len(v) >= n || (message ?? `Use at least ${n} characters`),
  maxLength: (n: number, message?: string): Rule => (v) => isBlank(v) || len(v) <= n || (message ?? `Use at most ${n} characters`),
  pattern: (re: RegExp, message = 'Invalid format'): Rule => (v) => isBlank(v) || re.test(String(v)) || message,
  /** Pragmatic check (something@something.tld); real verification is a confirmation email. */
  email: (message = 'Enter a valid email address'): Rule => (v) => isBlank(v) || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v)) || message,
  min: (n: number, message?: string): Rule => (v) => isBlank(v) || Number(v) >= n || (message ?? `Must be at least ${n}`),
  max: (n: number, message?: string): Rule => (v) => isBlank(v) || Number(v) <= n || (message ?? `Must be at most ${n}`),
  integer: (message = 'Enter a whole number'): Rule => (v) => isBlank(v) || Number.isInteger(Number(v)) || message,
  /** Equal to another field (password confirmation). */
  sameAs: (field: string, message = 'Values do not match'): Rule => (v, values) => v === (values as Record<string, unknown>)[field] || message,
  /** ISO dates compare lexicographically, so this works for `YYYY-MM-DD` and `HH:mm` too. */
  after: (iso: string, message?: string): Rule => (v) => isBlank(v) || String(v) > iso || (message ?? `Must be after ${iso}`),
  before: (iso: string, message?: string): Rule => (v) => isBlank(v) || String(v) < iso || (message ?? `Must be before ${iso}`),
}

/**
 * Runs rules in order and returns the **first** error (one actionable message beats a
 * list), or null. Synchronous rules short-circuit before async ones start.
 */
export async function validateValue<V, F>(value: V, list: ReadonlyArray<Rule<V, F>>, values: F): Promise<string | null> {
  for (const rule of list) {
    const r = await rule(value, values)
    if (r !== true) return r
  }
  return null
}

/**
 * When to *show* an error ("reward early, punish late"):
 *  - never while the user is still typing into a fresh field;
 *  - after the field is left (blur) or the form is submitted;
 *  - once an error is visible, re-check on every change, so it disappears the moment it is fixed.
 */
export function shouldShowError(state: { touched: boolean; submitted: boolean }): boolean {
  return state.touched || state.submitted
}

export type ValidateOn = 'blur' | 'input' | 'submit'
/** Should a change event trigger validation for this field right now? */
export function shouldValidateOnInput(mode: ValidateOn, state: { touched: boolean; submitted: boolean; hasError: boolean }): boolean {
  if (mode === 'input') return true
  if (state.hasError) return true // let users see the error clear as they fix it
  return mode === 'blur' && state.submitted
}
