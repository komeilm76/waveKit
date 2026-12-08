/**
 * Table data operations: stable multi-column sorting with locale-aware collation, accent-
 * insensitive search across columns, and pagination maths. Pure functions; adapters render.
 */
import { matchText } from '../utils/search.ts'

export type SortDirection = 'asc' | 'desc'
export interface SortRule {
  key: string
  dir: SortDirection
}

export type Accessor<T> = (row: T, key: string) => unknown

export const defaultAccessor = <T>(row: T, key: string): unknown =>
  key.split('.').reduce<unknown>((v, k) => (v == null ? undefined : (v as Record<string, unknown>)[k]), row)

function isEmpty(v: unknown): boolean {
  return v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v))
}

/** Compare two cell values: numbers numerically, dates chronologically, strings by locale (natural: "item 2" < "item 10"). */
export function compareValues(a: unknown, b: unknown, collator: Intl.Collator): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  return collator.compare(String(a), String(b))
}

/**
 * Stable multi-key sort. Empty values (null, undefined, '', NaN) always go **last**, in both
 * directions, because users scanning a sorted column look for real values first.
 */
export function sortRows<T>(rows: readonly T[], rules: readonly SortRule[], options: { locale?: string; accessor?: Accessor<T>; compare?: Record<string, (a: unknown, b: unknown) => number> } = {}): T[] {
  if (!rules.length) return [...rows]
  const collator = new Intl.Collator(options.locale, { numeric: true, sensitivity: 'base' })
  const get = options.accessor ?? defaultAccessor
  return rows
    .map((row, index) => ({ row, index }))
    .sort((x, y) => {
      for (const { key, dir } of rules) {
        const a = get(x.row, key)
        const b = get(y.row, key)
        const ea = isEmpty(a)
        const eb = isEmpty(b)
        if (ea || eb) {
          if (ea && eb) continue
          return ea ? 1 : -1
        }
        const c = (options.compare?.[key] ?? ((p, q) => compareValues(p, q, collator)))(a, b)
        if (c) return dir === 'asc' ? c : -c
      }
      return x.index - y.index
    })
    .map((e) => e.row)
}

/**
 * Header click: asc → desc → unsorted. With `multi` (Shift+click) the column is added to or
 * cycled within the existing rules; without it, it replaces them.
 */
export function nextSort(rules: readonly SortRule[], key: string, multi = false): SortRule[] {
  const current = rules.find((r) => r.key === key)
  const next: SortRule | null = !current ? { key, dir: 'asc' } : current.dir === 'asc' ? { key, dir: 'desc' } : null
  if (!multi) return next ? [next] : []
  const others = rules.filter((r) => r.key !== key)
  if (!next) return others
  return current ? rules.map((r) => (r.key === key ? next : r)) : [...others, next]
}

/** Rows where any of `keys` contains every word of `query` (accent/case-insensitive). */
export function filterRows<T>(rows: readonly T[], query: string, keys: readonly string[], options: { accessor?: Accessor<T>; format?: (value: unknown, key: string, row: T) => string } = {}): T[] {
  const words = query.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return [...rows]
  const get = options.accessor ?? defaultAccessor
  return rows.filter((row) => {
    const text = keys.map((k) => (options.format ? options.format(get(row, k), k, row) : String(get(row, k) ?? ''))).join('\u0000')
    return words.every((w) => matchText(text, w))
  })
}

export interface PageInfo {
  page: number
  pageCount: number
  /** Inclusive start index. */
  start: number
  /** Exclusive end index. */
  end: number
}

/** 1-based page; out-of-range pages are clamped (e.g. after filtering shrinks the data). */
export function paginate(total: number, page: number, pageSize: number): PageInfo {
  const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  const p = Math.min(Math.max(1, Math.round(page) || 1), pageCount)
  const start = (p - 1) * pageSize
  return { page: p, pageCount, start, end: Math.min(total, start + pageSize) }
}

export type PaginationItem = number | 'start-ellipsis' | 'end-ellipsis'

/**
 * Page buttons with ellipses, e.g. `1 … 4 5 6 … 20`. The number of items is **constant**
 * (`2·boundaries + 2·siblings + 3`) whenever pageCount is large enough, so the control
 * never changes width while paging and buttons don't slide under the user's pointer.
 */
export function paginationItems(page: number, pageCount: number, siblings = 1, boundaries = 1): PaginationItem[] {
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i)
  const slots = boundaries * 2 + siblings * 2 + 3
  if (pageCount <= slots) return range(1, pageCount)
  const startPages = range(1, boundaries)
  const endPages = range(pageCount - boundaries + 1, pageCount)
  const siblingsStart = Math.max(Math.min(page - siblings, pageCount - boundaries - siblings * 2 - 1), boundaries + 2)
  const siblingsEnd = Math.min(Math.max(page + siblings, boundaries + siblings * 2 + 2), pageCount - boundaries - 1)
  return [
    ...startPages,
    ...(siblingsStart > boundaries + 2 ? ['start-ellipsis' as const] : boundaries + 1 < pageCount - boundaries ? [boundaries + 1] : []),
    ...range(siblingsStart, siblingsEnd),
    ...(siblingsEnd < pageCount - boundaries - 1 ? ['end-ellipsis' as const] : pageCount - boundaries > boundaries ? [pageCount - boundaries] : []),
    ...endPages,
  ]
}
