import { getDirection } from '@wavekit/core'
import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

/**
 * WAI-ARIA data grid keyboard model for WDataTable's `grid` mode (internal).
 *
 * One tab stop for the whole table. Arrow keys move between cells (←/→ mirrored in RTL),
 * Home/End go to the row's ends, Ctrl+Home/End to the first/last cell, and PageUp/PageDown
 * move by a page of rows. A cell holding exactly one non-editable widget (sort button,
 * checkbox, link, button) is focused *as that widget*, so Enter/Space work natively. Other
 * cells take focus themselves:
 *   - a plain data cell: Enter "activates" the row and Space toggles its selection;
 *   - a cell with several widgets or an editable one (text field, select, slider): Enter / F2
 *     moves focus into its first widget, where the keys belong to the widget; Esc / F2 brings
 *     focus back to the cell.
 * The active cell is remembered by position (row, column), so it survives virtual scrolling,
 * sorting and re-renders. Rows are `tr[data-row]`: `-1` is the header, `0…n-1` the body.
 */

const FOCUSABLE = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([data-wk-grid-cell])',
].join(', ')

/** Widgets whose own keys (arrows, Home/End, Space) must not be taken over by the grid. */
function keepsKeys(el: Element): boolean {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) return !['checkbox', 'button', 'submit', 'reset', 'image', 'file', 'color'].includes(el.type)
  if ((el as HTMLElement).isContentEditable) return true
  const role = el.getAttribute('role')
  return !!role && ['textbox', 'combobox', 'spinbutton', 'slider', 'listbox', 'radiogroup', 'tablist', 'menubar', 'tree', 'grid'].includes(role)
}

export interface DataGridOptions {
  table: Readonly<Ref<HTMLTableElement | null>>
  enabled: () => boolean
  /** Number of navigable body rows (0…n-1). */
  rowCount: () => number
  /** Whether body row `r` is a data row (not the "no results" row). */
  isDataRow: (r: number) => boolean
  /** Make body row `r` rendered (virtual scrolling) and scrolled into view. */
  reveal: (r: number) => void
  /** Rows to move for PageUp / PageDown. */
  pageStep: () => number
  onActivate: (r: number, e: KeyboardEvent) => void
  onToggle: (r: number, e: KeyboardEvent) => void
}

export function useDataGrid(o: DataGridOptions) {
  const active = { r: -1, c: 0 }

  const rowEl = (r: number) => o.table.value?.querySelector<HTMLTableRowElement>(`tr[data-row="${r}"]`) ?? null
  const cellsOf = (tr: HTMLTableRowElement) => [...tr.children].filter((c): c is HTMLTableCellElement => c instanceof HTMLTableCellElement)
  const widgetsOf = (cell: Element) =>
    [...cell.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !(el as HTMLButtonElement).disabled && !el.closest('[inert]'))
  function targetOf(cell: HTMLTableCellElement): HTMLElement {
    const w = widgetsOf(cell)
    return w.length === 1 && !keepsKeys(w[0]!) ? w[0]! : cell
  }
  const lastRow = () => o.rowCount() - 1
  /** Position of a cell element, or null when it is not a grid cell of this table. */
  function positionOf(el: Element | null): { r: number; c: number; cell: HTMLTableCellElement } | null {
    const cell = el?.closest<HTMLTableCellElement>('td, th')
    const tr = cell?.parentElement
    if (!cell || !(tr instanceof HTMLTableRowElement) || tr.dataset.row === undefined || !o.table.value?.contains(tr)) return null
    return { r: Number(tr.dataset.row), c: cellsOf(tr).indexOf(cell), cell }
  }

  /** Remembers a widget's own tabindex once, so turning the mode off can put it back. */
  function setTab(el: HTMLElement, value: '0' | '-1') {
    if (!el.hasAttribute('data-wk-grid-cell') && !el.hasAttribute('data-wk-grid-tab')) el.setAttribute('data-wk-grid-tab', el.getAttribute('tabindex') ?? '')
    if (el.getAttribute('tabindex') !== value) el.setAttribute('tabindex', value)
  }

  /** Re-applies the tab stops: every widget and cell target -1, the active target 0. */
  function sync() {
    const table = o.table.value
    if (!table) return
    if (!o.enabled()) return restore()
    const rows = [...table.querySelectorAll<HTMLTableRowElement>('tr[data-row]')]
    for (const tr of rows) {
      for (const cell of cellsOf(tr)) {
        const widgets = widgetsOf(cell)
        widgets.forEach((w) => setTab(w, '-1'))
        const target = targetOf(cell)
        if (target === cell) {
          cell.setAttribute('data-wk-grid-cell', '')
          setTab(cell, '-1')
        } else if (cell.hasAttribute('data-wk-grid-cell')) {
          cell.removeAttribute('data-wk-grid-cell')
          cell.removeAttribute('tabindex')
        }
      }
    }
    // Clamp (rows can disappear: a search, a smaller page) and fall back to a rendered row.
    active.r = Math.min(active.r, lastRow())
    let tr = rowEl(active.r)
    if (!tr) {
      tr = rowEl(-1) ?? rows[0] ?? null
      if (!tr) return
      active.r = Number(tr.dataset.row)
    }
    const cells = cellsOf(tr)
    active.c = Math.max(0, Math.min(active.c, cells.length - 1))
    const cell = cells[active.c]
    if (cell) setTab(targetOf(cell), '0')
  }

  function restore() {
    const table = o.table.value
    if (!table) return
    table.querySelectorAll<HTMLElement>('[data-wk-grid-tab]').forEach((el) => {
      const was = el.getAttribute('data-wk-grid-tab')
      if (was) el.setAttribute('tabindex', was)
      else el.removeAttribute('tabindex')
      el.removeAttribute('data-wk-grid-tab')
    })
    table.querySelectorAll<HTMLElement>('[data-wk-grid-cell]').forEach((el) => {
      el.removeAttribute('data-wk-grid-cell')
      el.removeAttribute('tabindex')
    })
  }

  async function focusCell(r: number, c: number) {
    r = Math.max(-1, Math.min(r, lastRow()))
    if (r >= 0 && !rowEl(r)) {
      o.reveal(r)
      await nextTick()
    }
    const tr = rowEl(r)
    if (!tr) return
    const cells = cellsOf(tr)
    const cell = cells[Math.max(0, Math.min(c, cells.length - 1))]
    if (!cell) return
    active.r = r
    active.c = cells.indexOf(cell)
    sync()
    if (r >= 0) o.reveal(r)
    targetOf(cell).focus()
  }

  function onFocusIn(e: FocusEvent) {
    if (!o.enabled()) return
    const pos = positionOf(e.target as Element)
    if (!pos || (pos.r === active.r && pos.c === active.c)) return
    active.r = pos.r
    active.c = pos.c
    sync()
  }

  function onKeydown(e: KeyboardEvent) {
    if (!o.enabled() || e.defaultPrevented || e.isComposing) return
    const pos = positionOf(e.target as Element)
    if (!pos) return
    const { r, c, cell } = pos
    const target = targetOf(cell)
    // Focus inside a cell whose stop is the cell itself: the widget owns the keys, except the
    // ones that leave it.
    if (e.target !== target) {
      if (e.key === 'Escape' || e.key === 'F2') {
        e.preventDefault()
        void focusCell(r, c)
      }
      return
    }
    const rtl = getDirection(cell) === 'rtl'
    const cols = cellsOf(cell.parentElement as HTMLTableRowElement).length
    let next: [number, number] | null = null
    switch (e.key) {
      case 'ArrowRight':
        next = [r, c + (rtl ? -1 : 1)]
        break
      case 'ArrowLeft':
        next = [r, c + (rtl ? 1 : -1)]
        break
      case 'ArrowDown':
        next = [r + 1, c]
        break
      case 'ArrowUp':
        next = [r - 1, c]
        break
      case 'Home':
        next = e.ctrlKey || e.metaKey ? [-1, 0] : [r, 0]
        break
      case 'End':
        next = e.ctrlKey || e.metaKey ? [lastRow(), Number.MAX_SAFE_INTEGER] : [r, cols - 1]
        break
      case 'PageDown':
        next = [Math.min(lastRow(), r + o.pageStep()), c]
        break
      case 'PageUp':
        next = [r - o.pageStep() < 0 && r >= 0 ? 0 : r - o.pageStep(), c]
        break
      case 'Enter':
      case 'F2': {
        if (target !== cell) return // a lone widget: Enter is its own (button, link)
        const first = widgetsOf(cell)[0]
        if (first) first.focus()
        else if (e.key === 'Enter' && r >= 0 && o.isDataRow(r)) o.onActivate(r, e)
        else return
        e.preventDefault()
        return
      }
      case ' ':
        if (target !== cell || r < 0 || !o.isDataRow(r)) return
        e.preventDefault()
        o.onToggle(r, e)
        return
      default:
        return
    }
    e.preventDefault()
    if (next[0] < -1 || next[0] > lastRow() || next[1] < 0 || (next[1] >= cols && next[1] !== Number.MAX_SAFE_INTEGER)) return
    void focusCell(next[0], next[1])
  }

  // Keep the tab stops right as rows render, scroll in (virtual), change or get disabled.
  let mo: MutationObserver | null = null
  let queued = false
  const schedule = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      sync()
    })
  }
  watch(
    [o.table, o.enabled],
    ([table, on]) => {
      mo?.disconnect()
      mo = null
      if (!table) return
      if (on && typeof MutationObserver !== 'undefined') {
        mo = new MutationObserver(schedule)
        mo.observe(table, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
      }
      sync()
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(() => mo?.disconnect())

  return { onKeydown, onFocusIn, sync, focusCell }
}
