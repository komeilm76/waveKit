/**
 * Keyboard helpers shared by every composite widget (tabs, menus, listboxes, radio groups,
 * chip groups, navigation bars).
 */

/**
 * Index of the next enabled item. `from = -1` with step 1 finds the first; `from = length`
 * with step -1 finds the last. Returns `from` (clamped) if nothing is enabled.
 */
export function findEnabledIndex(isDisabled: (index: number) => boolean, length: number, from: number, step: 1 | -1, loop = true): number {
  if (length === 0) return -1
  for (let k = 1; k <= length; k++) {
    let i = from + step * k
    if (loop) i = ((i % length) + length) % length
    else if (i < 0 || i >= length) break
    if (!isDisabled(i)) return i
  }
  return Math.min(Math.max(from, 0), length - 1)
}

export type NavigationKey = 'next' | 'prev' | 'first' | 'last'

/**
 * Map a keyboard event to an intent for a given orientation, respecting RTL for horizontal
 * widgets. Returns null for keys the widget should ignore.
 */
export function navigationIntent(key: string, orientation: 'horizontal' | 'vertical' | 'both' = 'vertical', rtl = false): NavigationKey | null {
  const h = orientation !== 'vertical'
  const v = orientation !== 'horizontal'
  if (key === 'Home') return 'first'
  if (key === 'End') return 'last'
  if (v && key === 'ArrowDown') return 'next'
  if (v && key === 'ArrowUp') return 'prev'
  if (h && key === 'ArrowRight') return rtl ? 'prev' : 'next'
  if (h && key === 'ArrowLeft') return rtl ? 'next' : 'prev'
  return null
}

/**
 * Typeahead ("type to select"), as in native <select>:
 *  - characters typed within `timeout` ms accumulate into a search string
 *  - repeated presses of the same letter cycle through items starting with it
 *  - search starts *after* the current item, wraps, skips disabled items
 */
export function createTypeahead(timeout = 500) {
  let buffer = ''
  let last = 0
  return {
    /** Returns the matched index, or -1. `key` must be a single printable character. */
    search(key: string, labels: readonly string[], current: number, isDisabled: (i: number) => boolean = () => false, now = Date.now()): number {
      if (key.length !== 1) return -1
      if (now - last > timeout) buffer = ''
      last = now
      buffer += key.toLowerCase()
      const n = labels.length
      const cycling = buffer.length > 1 && buffer.split('').every((c) => c === buffer[0])
      const query = cycling ? buffer[0]! : buffer
      const start = cycling || buffer.length === 1 ? current + 1 : current
      for (let k = 0; k < n; k++) {
        const i = (((start + k) % n) + n) % n
        if (!isDisabled(i) && labels[i]!.trim().toLowerCase().startsWith(query)) return i
      }
      return -1
    },
    reset() {
      buffer = ''
    },
  }
}

/** True for keys that should feed a typeahead (printable, no modifiers). */
export function isTypeaheadKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey
}
