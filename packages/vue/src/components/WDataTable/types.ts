import type { SortRule } from '@wavekit/core'

export interface DataTableColumn<T = Record<string, unknown>> {
  /** Property path (`'name'`, `'address.city'`). */
  key: string
  title: string
  sortable?: boolean
  /** Included in the built-in search (default true). */
  searchable?: boolean
  /** `end` for numbers so digits line up. */
  align?: 'start' | 'center' | 'end'
  /** CSS width (`'120px'`, `'20%'`). */
  width?: string
  /** Display text (also used for search). */
  format?: (value: unknown, row: T) => string
  /** Custom sort comparator for this column. */
  compare?: (a: unknown, b: unknown) => number
  /** Card mode: render as the card's title line. */
  primary?: boolean
  /** Card mode: omit this column. */
  hideInCard?: boolean
}

export type { SortRule }
