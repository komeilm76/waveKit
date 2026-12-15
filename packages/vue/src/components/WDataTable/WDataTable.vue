<script setup lang="ts" generic="T extends object">
/**
 * WDataTable — sortable, searchable, selectable data table that becomes a **card list on
 * phones**, with pagination or virtual scrolling for large data.
 *
 *  - Semantic `<table>` with a caption, `scope="col"` headers and `aria-sort`; sort buttons
 *    live inside the headers. Click sorts asc → desc → off; **Shift+click** adds a column
 *    (multi-sort, with priority numbers).
 *  - Locale-aware natural sorting ("Item 2" before "Item 10"), empty values always last.
 *  - Accent-insensitive search across columns ("zurich" finds "Zürich").
 *  - Selection with a tri-state "select all (on this page)" checkbox; Shift+click selects a range.
 *  - Phones (`cardMode="auto"`): each row is a card of label/value pairs and a "Sort by"
 *    control replaces the (now hidden) headers. Horizontal-scrolling tables are hostile on
 *    touch; cards are not.
 *  - Large data: `virtual` renders only the visible rows (sticky header, honest scrollbar,
 *    `aria-rowcount`/`aria-rowindex` so screen readers know the real size).
 *  - Server mode (`manual`): the table only emits sort/search/page changes; you pass the
 *    current page of rows and `total`.
 *  - A polite live region announces sort changes and result counts.
 *  - `grid`: the WAI-ARIA data grid keyboard model (one tab stop, arrow keys between cells,
 *    Enter activates the row — `row-activate` — and Space selects it). Without it the table
 *    stays a plain table in the Tab order of its controls, and a row click is pointer-only.
 */
import { filterRows, nextSort, paginate, sortRows, defaultAccessor, type SortRule } from '@wavekit/core'
import { computed, ref, useId, watch } from 'vue'
import { useVirtualList } from '../../composables/useVirtualList.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { useDataGrid } from './useDataGrid.ts'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WPagination from '../WPagination/WPagination.vue'
import WSkeleton from '../WSkeleton/WSkeleton.vue'
import WTextField from '../WTextField/WTextField.vue'
import type { DataTableColumn } from './types.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'

defineOptions({ name: 'WDataTable' })

type Key = string | number
const props = withDefaults(
  defineProps<{
    columns: DataTableColumn<T>[]
    rows: T[]
    rowKey?: string | ((row: T) => Key)
    /** Accessible name; visually hidden unless `showCaption`. */
    caption: string
    showCaption?: boolean
    selectable?: boolean
    /** Show the built-in search field. */
    searchable?: boolean
    /** Rows per page; 0 disables pagination. */
    pageSize?: number
    /** Render only visible rows (use with `height`). Disables pagination. */
    virtual?: boolean
    /** Scroll height (CSS) for virtual / sticky-header tables. */
    height?: string
    /** Row height for virtual tables; `undefined` derives it from `density` (52 / 44 / 36 px). */
    rowHeight?: number
    loading?: boolean
    /** The shared density ladder: `default` 52 px rows (roomiest), `comfortable` 44, `compact` 36. Also sets `[data-density]` on the root, so controls inside cells densify with the table. */
    density?: Density
    cardMode?: 'auto' | 'always' | 'never'
    /** Server-side data: rows are already sorted/filtered/paged; give `total`. */
    manual?: boolean
    total?: number
    locale?: string
    /**
     * Interactive grid (WAI-ARIA data grid): one tab stop for the table, arrow keys move between
     * cells, Enter on a cell activates its row (`row-activate`), Space toggles its selection. A
     * cell with a single control (sort button, checkbox, link) focuses that control; a cell with
     * several takes focus itself — Enter / F2 go in, Esc comes back. Table layout only (not cards).
     */
    grid?: boolean
    labels?: {
      search?: string
      noResults?: string
      selectAll?: string
      selectRow?: (index: number) => string
      sortBy?: string
      none?: string
      ascending?: string
      descending?: string
      range?: (from: number, to: number, total: number) => string
      sorted?: (column: string, dir: 'asc' | 'desc') => string
      results?: (n: number) => string
    }
  }>(),
  {
    rowKey: 'id', showCaption: false, selectable: false, searchable: false, pageSize: 10, virtual: false, height: undefined, rowHeight: undefined,
    loading: false, density: undefined, cardMode: 'auto', manual: false, total: undefined, locale: undefined, grid: false, labels: () => ({}),
  },
)
/** The row ladder mirrors the CSS composition (52 px + the density height delta): one vocabulary,
 * so the virtualiser's itemSize and the rows' `block-size` can never drift apart again. */
const effectiveRowHeight = computed(() => props.rowHeight ?? ({ default: 52, comfortable: 44, compact: 36 } as const)[props.density ?? 'default'])
const sort = defineModel<SortRule[]>('sort', { default: () => [] })
const search = defineModel<string>('search', { default: '' })
const page = defineModel<number>('page', { default: 1 })
const selected = defineModel<Key[]>('selected', { default: () => [] })
const emit = defineEmits<{
  /**
   * A pointer shortcut only: without `grid`, rows are not focusable, so keyboard and
   * screen-reader users cannot trigger it. Use `grid` and `row-activate`, or also put the row's
   * primary action in a focusable cell control (a link or button in a `#cell-*` slot).
   */
  'row-click': [row: T, event: MouseEvent]
  /** The row was activated: clicked, or Enter on one of its cells in `grid` mode. */
  'row-activate': [row: T, event: MouseEvent | KeyboardEvent]
}>()
defineSlots<
  Record<`cell-${string}`, (p: { row: T; value: unknown; column: DataTableColumn<T> }) => unknown> & {
    toolbar?: (p: { selected: Key[] }) => unknown
    empty?: () => unknown
    card?: (p: { row: T; selected: boolean }) => unknown
  }
>()

const t = computed(() => ({
  search: props.labels.search ?? 'Search',
  noResults: props.labels.noResults ?? 'No results',
  selectAll: props.labels.selectAll ?? 'Select all rows on this page',
  selectRow: props.labels.selectRow ?? ((i: number) => `Select row ${i}`),
  sortBy: props.labels.sortBy ?? 'Sort by',
  none: props.labels.none ?? 'None',
  ascending: props.labels.ascending ?? 'Ascending',
  descending: props.labels.descending ?? 'Descending',
  range: props.labels.range ?? ((a: number, b: number, n: number) => `${a}–${b} of ${n}`),
  sorted: props.labels.sorted ?? ((c: string, d: 'asc' | 'desc') => `Sorted by ${c}, ${d === 'asc' ? 'ascending' : 'descending'}`),
  results: props.labels.results ?? ((n: number) => `${n} ${n === 1 ? 'result' : 'results'}`),
}))
const uid = useId()
const sizeClass = useWindowSizeClass()
const asCards = computed(() => props.cardMode === 'always' || (props.cardMode === 'auto' && sizeClass.value === 'compact'))

const keyOf = (row: T): Key => (typeof props.rowKey === 'function' ? props.rowKey(row) : (defaultAccessor(row, props.rowKey) as Key))
const valueOf = (row: T, key: string) => defaultAccessor(row, key)
const textOf = (row: T, col: DataTableColumn<T>) => {
  const v = valueOf(row, col.key)
  return col.format ? col.format(v, row) : v == null ? '' : v instanceof Date ? v.toLocaleDateString(props.locale) : String(v)
}

/* pipeline: filter → sort → page */
const processed = computed(() => {
  if (props.manual) return props.rows
  const searchKeys = props.columns.filter((c) => c.searchable !== false).map((c) => c.key)
  const byKey = Object.fromEntries(props.columns.map((c) => [c.key, c]))
  const filtered = filterRows(props.rows, search.value, searchKeys, {
    format: (v, k, row) => (byKey[k]?.format ? byKey[k]!.format!(v, row) : String(v ?? '')),
  })
  const compare = Object.fromEntries(props.columns.filter((c) => c.compare).map((c) => [c.key, c.compare!]))
  return sortRows(filtered, sort.value, { locale: props.locale, compare })
})
const totalCount = computed(() => (props.manual ? (props.total ?? props.rows.length) : processed.value.length))
const paged = computed(() => !props.virtual && props.pageSize > 0)
const info = computed(() => paginate(totalCount.value, page.value, paged.value ? props.pageSize : Math.max(1, totalCount.value)))
watch(search, () => (page.value = 1))
watch(() => info.value.page, (p) => p !== page.value && (page.value = p))
const pageRows = computed(() => (props.manual || !paged.value ? processed.value : processed.value.slice(info.value.start, info.value.end)))

/* virtual */
const body = ref<HTMLElement | null>(null)
const virtualOn = computed(() => props.virtual && !asCards.value)
const { range, reveal } = useVirtualList({
  enabled: virtualOn,
  count: () => pageRows.value.length,
  list: body,
  itemSize: effectiveRowHeight.value,
  itemSelector: '.wk-data-table__row',
})
const visible = computed(() =>
  (virtualOn.value ? pageRows.value.slice(range.value.start, range.value.end) : pageRows.value).map((row, i) => ({
    row,
    key: keyOf(row),
    index: (virtualOn.value ? range.value.start : 0) + i,
  })),
)

/* sorting */
const live = ref('')
function toggleSort(col: DataTableColumn<T>, e?: MouseEvent) {
  // read the new value from a local: with a parent v-model, `sort.value` updates a tick later
  const next = nextSort(sort.value, col.key, !!e?.shiftKey)
  sort.value = next
  const rule = next.find((r) => r.key === col.key)
  live.value = rule ? t.value.sorted(col.title, rule.dir) : ''
}
const sortOf = (key: string) => sort.value.find((r) => r.key === key)
const ariaSort = (key: string) => {
  const s = sort.value[0]
  return s?.key === key ? (s.dir === 'asc' ? 'ascending' : 'descending') : sortOf(key) ? 'other' : 'none'
}
const sortIndex = (key: string) => (sort.value.length > 1 ? sort.value.findIndex((r) => r.key === key) + 1 : 0)
watch(totalCount, (n, o) => {
  if (n !== o && search.value) live.value = t.value.results(n)
})

/* card-mode sort control */
const sortable = computed(() => props.columns.filter((c) => c.sortable))
function onCardSort(e: Event) {
  const key = (e.target as HTMLSelectElement).value
  sort.value = key ? [{ key, dir: sort.value[0]?.dir ?? 'asc' }] : []
}
function flipCardDir() {
  const s = sort.value[0]
  if (s) sort.value = [{ key: s.key, dir: s.dir === 'asc' ? 'desc' : 'asc' }]
}

/* selection */
const selectedSet = computed(() => new Set(selected.value))
const pageKeys = computed(() => pageRows.value.map(keyOf))
const allState = computed(() => {
  const n = pageKeys.value.filter((k) => selectedSet.value.has(k)).length
  return n === 0 ? 'none' : n === pageKeys.value.length ? 'all' : 'some'
})
let anchor: number | null = null
/** Shift state of the last pointer/key press on a row checkbox (range selection). */
const shift = ref(false)
function toggleRow(index: number, range = false) {
  const key = keyOf(pageRows.value[index]!)
  const on = !selectedSet.value.has(key)
  let keys = [key]
  if (range && anchor !== null) {
    const [a, b] = anchor < index ? [anchor, index] : [index, anchor]
    keys = pageKeys.value.slice(a, b + 1)
  }
  anchor = index
  const set = new Set(selected.value)
  keys.forEach((k) => (on ? set.add(k) : set.delete(k)))
  selected.value = [...set]
}
function toggleAll() {
  const set = new Set(selected.value)
  if (allState.value === 'all') pageKeys.value.forEach((k) => set.delete(k))
  else pageKeys.value.forEach((k) => set.add(k))
  selected.value = [...set]
}
/* grid mode */
const tableEl = ref<HTMLTableElement | null>(null)
const gridOn = computed(() => props.grid && !asCards.value)
const grid = useDataGrid({
  table: tableEl,
  enabled: () => gridOn.value,
  // The "no results" row is navigable too (row 0), so the message can be read; skeletons are not.
  rowCount: () => (props.loading ? 0 : Math.max(1, pageRows.value.length)),
  isDataRow: (r) => !props.loading && r < pageRows.value.length,
  reveal: (r) => reveal(r),
  pageStep: () => {
    // A screenful of rows minus one (context is kept); 10 when there is no layout to measure.
    const height = tableEl.value?.parentElement?.clientHeight ?? 0
    return height > 0 ? Math.max(1, Math.floor(height / effectiveRowHeight.value) - 1) : 10
  },
  onActivate: (r, e) => emit('row-activate', pageRows.value[r]!, e),
  onToggle: (r, e) => props.selectable && toggleRow(r, e.shiftKey),
})
function onRowClick(row: T, e: MouseEvent) {
  emit('row-click', row, e)
  emit('row-activate', row, e)
}
const colCount = computed(() => props.columns.length + (props.selectable ? 1 : 0))
const skeletonRows = computed(() => Math.min(paged.value ? props.pageSize : 6, 8))
</script>

<template>
  <div v-bind="densityAttrs(density)" :class="['wk-data-table', { 'wk-data-table--comfortable': density === 'comfortable', 'wk-data-table--compact': density === 'compact', 'wk-data-table--cards': asCards }]">
    <div v-if="searchable || $slots.toolbar" class="wk-data-table__toolbar">
      <WTextField v-if="searchable" v-model="search" class="wk-data-table__search" :label="t.search" type="search" clearable variant="outlined">
        <template #leading>
          <svg viewBox="0 0 24 24" aria-hidden="true" width="24" height="24">
            <path d="m19.6 21-6.3-6.3q-.75.6-1.73.95Q10.6 16 9.5 16q-2.73 0-4.61-1.89Q3 12.23 3 9.5t1.89-4.61Q6.77 3 9.5 3t4.61 1.89Q16 6.77 16 9.5q0 1.1-.35 2.08-.35.97-.95 1.72l6.3 6.3ZM9.5 14q1.88 0 3.19-1.31Q14 11.38 14 9.5t-1.31-3.19Q11.38 5 9.5 5T6.31 6.31Q5 7.63 5 9.5t1.31 3.19Q7.63 14 9.5 14Z" fill="currentColor" />
          </svg>
        </template>
      </WTextField>
      <slot name="toolbar" :selected="selected" />
    </div>
    <div class="wk-visually-hidden" role="status" aria-live="polite">{{ live }}</div>

    <!-- Card list (phones) -->
    <template v-if="asCards">
      <div v-if="sortable.length" class="wk-data-table__card-sort">
        <label :for="`${uid}-sort`">{{ t.sortBy }}</label>
        <select :id="`${uid}-sort`" :value="sort[0]?.key ?? ''" @change="onCardSort">
          <option value="">{{ t.none }}</option>
          <option v-for="c in sortable" :key="c.key" :value="c.key">{{ c.title }}</option>
        </select>
        <button
          v-if="sort[0]"
          type="button"
          class="wk-data-table__card-dir"
          :aria-label="sort[0].dir === 'asc' ? t.ascending : t.descending"
          @click="flipCardDir"
        >
          <svg :class="{ 'wk-data-table__arrow--desc': sort[0].dir === 'desc' }" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 20V7.83l-5.6 5.6L4 12l8-8 8 8-1.4 1.43-5.6-5.6V20Z" fill="currentColor" /></svg>
        </button>
      </div>
      <p v-if="showCaption" class="wk-data-table__caption">{{ caption }}</p>
      <ul class="wk-data-table__cards" :aria-label="caption" :aria-busy="loading || undefined">
        <template v-if="loading">
          <li v-for="i in skeletonRows" :key="`s${i}`" class="wk-data-table__card"><WSkeleton :lines="3" /></li>
        </template>
        <li v-else-if="!pageRows.length" class="wk-data-table__empty"><slot name="empty">{{ t.noResults }}</slot></li>
        <li
          v-for="{ row, key, index } in loading ? [] : visible"
          v-else
          :key="key"
          :class="['wk-data-table__card', { 'wk-data-table__card--selected': selectedSet.has(key) }]"
        >
          <slot name="card" :row="row" :selected="selectedSet.has(key)">
            <div class="wk-data-table__card-head">
              <WCheckbox
                v-if="selectable"
                :model-value="selectedSet.has(key)"
                :aria-label="t.selectRow(info.start + index + 1)"
                @update:model-value="toggleRow(index)"
              />
              <span class="wk-data-table__card-title">{{ textOf(row, columns.find((c) => c.primary) ?? columns[0]!) }}</span>
            </div>
            <dl class="wk-data-table__card-fields">
              <template v-for="col in columns.filter((c) => !c.hideInCard && c !== (columns.find((x) => x.primary) ?? columns[0]))" :key="col.key">
                <dt>{{ col.title }}</dt>
                <dd>
                  <slot :name="`cell-${col.key}`" :row="row" :value="valueOf(row, col.key)" :column="col">{{ textOf(row, col) }}</slot>
                </dd>
              </template>
            </dl>
          </slot>
        </li>
      </ul>
    </template>

    <!-- Table -->
    <div
      v-else
      class="wk-data-table__scroll"
      :style="{ maxBlockSize: height }"
      role="region"
      :aria-labelledby="`${uid}-caption`"
      :tabindex="gridOn ? undefined : 0"
    >
      <table
        ref="tableEl"
        class="wk-data-table__table"
        :role="gridOn ? 'grid' : undefined"
        :aria-multiselectable="gridOn && selectable ? 'true' : undefined"
        :aria-rowcount="virtualOn ? pageRows.length + 1 : undefined"
        :aria-busy="loading || undefined"
        @keydown="grid.onKeydown"
        @focusin="grid.onFocusIn"
      >
        <caption :id="`${uid}-caption`" :class="showCaption ? 'wk-data-table__caption' : 'wk-visually-hidden'">{{ caption }}</caption>
        <colgroup>
          <col v-if="selectable" style="inline-size: 56px" />
          <col v-for="col in columns" :key="col.key" :style="{ inlineSize: col.width }" />
        </colgroup>
        <thead>
          <tr :aria-rowindex="virtualOn ? 1 : undefined" :data-row="gridOn ? -1 : undefined">
            <th v-if="selectable" scope="col" class="wk-data-table__select">
              <WCheckbox
                :model-value="allState === 'all'"
                :indeterminate="allState === 'some'"
                :aria-label="t.selectAll"
                :disabled="!pageRows.length"
                @update:model-value="toggleAll"
              />
            </th>
            <th
              v-for="col in columns"
              :key="col.key"
              scope="col"
              :class="['wk-data-table__th', `wk-data-table__cell--${col.align ?? 'start'}`, { 'wk-data-table__th--sorted': !!sortOf(col.key) }]"
              :aria-sort="col.sortable ? ariaSort(col.key) : undefined"
            >
              <button v-if="col.sortable" type="button" class="wk-data-table__sort" @click="toggleSort(col, $event)">
                <span>{{ col.title }}</span>
                <svg
                  :class="['wk-data-table__arrow', { 'wk-data-table__arrow--desc': sortOf(col.key)?.dir === 'desc' }]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M11 20V7.83l-5.6 5.6L4 12l8-8 8 8-1.4 1.43-5.6-5.6V20Z" fill="currentColor" />
                </svg>
                <span v-if="sortIndex(col.key)" class="wk-data-table__sort-index" aria-hidden="true">{{ sortIndex(col.key) }}</span>
              </button>
              <template v-else>{{ col.title }}</template>
            </th>
          </tr>
        </thead>
        <tbody ref="body">
          <template v-if="loading">
            <tr v-for="i in skeletonRows" :key="`s${i}`" class="wk-data-table__row">
              <td v-for="c in colCount" :key="c"><WSkeleton /></td>
            </tr>
          </template>
          <tr v-else-if="!pageRows.length" :data-row="gridOn ? 0 : undefined">
            <td :colspan="colCount" class="wk-data-table__empty"><slot name="empty">{{ t.noResults }}</slot></td>
          </tr>
          <template v-else>
            <tr v-if="virtualOn && range.before" aria-hidden="true" class="wk-data-table__spacer"><td :colspan="colCount" :style="{ blockSize: `${range.before}px` }" /></tr>
            <tr
              v-for="{ row, key, index } in visible"
              :key="key"
              :class="['wk-data-table__row', { 'wk-data-table__row--selected': selectedSet.has(key) }]"
              :aria-rowindex="virtualOn ? index + 2 : undefined"
              :aria-selected="selectable ? selectedSet.has(key) : undefined"
              :data-row="gridOn ? index : undefined"
              @click="onRowClick(row, $event)"
            >
              <td v-if="selectable" class="wk-data-table__select" @click.stop @pointerdown="shift = $event.shiftKey" @keydown="shift = $event.shiftKey">
                <WCheckbox :model-value="selectedSet.has(key)" :aria-label="t.selectRow(info.start + index + 1)" @update:model-value="toggleRow(index, shift)" />
              </td>
              <td v-for="col in columns" :key="col.key" :class="`wk-data-table__cell--${col.align ?? 'start'}`">
                <slot :name="`cell-${col.key}`" :row="row" :value="valueOf(row, col.key)" :column="col">{{ textOf(row, col) }}</slot>
              </td>
            </tr>
            <tr v-if="virtualOn && range.after" aria-hidden="true" class="wk-data-table__spacer"><td :colspan="colCount" :style="{ blockSize: `${range.after}px` }" /></tr>
          </template>
        </tbody>
      </table>
    </div>

    <div v-if="paged && totalCount > 0" class="wk-data-table__footer">
      <span class="wk-data-table__range">{{ t.range(info.start + 1, info.end, totalCount) }}</span>
      <WPagination v-model:page="page" :page-count="info.pageCount" :label="`${caption}: pages`" />
    </div>
  </div>
</template>
