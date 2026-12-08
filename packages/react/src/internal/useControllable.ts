import { useCallback, useRef, useState } from 'react'

/**
 * Controlled/uncontrolled state, the React counterpart of Vue's `defineModel`.
 * Controlled when `value !== undefined`; `onChange` fires only for real changes.
 */
export function useControllable<T>(value: T | undefined, defaultValue: T, onChange?: (next: T) => void): [T, (next: T) => void] {
  const [inner, setInner] = useState<T>(defaultValue)
  const controlled = value !== undefined
  const current = controlled ? value : inner
  const latest = useRef({ current, controlled, onChange })
  latest.current = { current, controlled, onChange }
  const set = useCallback((next: T) => {
    const l = latest.current
    if (Object.is(next, l.current)) return
    if (!l.controlled) setInner(next)
    // Keep reads within the same event consistent (e.g. two toggles in one handler).
    l.current = next
    l.onChange?.(next)
  }, [])
  return [current, set]
}
