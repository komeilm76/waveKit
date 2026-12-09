import { getDirection, navigationIntent } from '@wavekit/core'
import { onBeforeUnmount, onMounted, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

/** Elements that take part in roving focus by default. */
export const ROVING_ITEMS = 'button, [role="button"], a[href], input, select, [role="radio"], [role="checkbox"], [role="switch"]'

export interface RovingFocusOptions {
  orientation: MaybeRefOrGetter<'horizontal' | 'vertical'>
  /** Selector for the items (default: buttons, links and form controls). */
  items?: string
  /** Items inside an element matching this selector are skipped (nested widgets). */
  exclude?: string
}

/**
 * The WAI-ARIA toolbar keyboard pattern (also used for other one-tab-stop groups): a single tab
 * stop, arrow keys move between items (RTL-aware; flipped only on the horizontal axis), Home/End
 * jump to the ends, disabled items are skipped, and text fields keep their caret keys. The tab stop
 * follows focus however it arrives (click, programmatic), and a MutationObserver keeps it valid as
 * items appear, disappear or become disabled.
 *
 * Bind `onKeydown` and `onFocusIn` on the container; `sync()` re-computes the tab stop.
 */
export function useRovingFocus(root: Ref<HTMLElement | null>, options: RovingFocusOptions) {
  const selector = options.items ?? ROVING_ITEMS
  const items = () =>
    [...(root.value?.querySelectorAll<HTMLElement>(selector) ?? [])].filter(
      (el) => !el.matches(':disabled,[aria-disabled="true"]') && !(options.exclude && el.closest(options.exclude)),
    )
  let active = 0

  function sync() {
    const list = items()
    active = Math.min(active, Math.max(0, list.length - 1))
    list.forEach((el, i) => (el.tabIndex = i === active ? 0 : -1))
  }
  function onFocusIn(e: FocusEvent) {
    const i = items().indexOf(e.target as HTMLElement)
    if (i >= 0 && i !== active) {
      active = i
      sync()
    }
  }
  function onKeydown(e: KeyboardEvent) {
    const intent = navigationIntent(e.key, toValue(options.orientation), getDirection(root.value) === 'rtl')
    if (!intent) return
    const t = e.target as HTMLElement
    const editable =
      (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button'].includes(t.type)) ||
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement ||
      t.isContentEditable
    if (editable && (intent === 'next' || intent === 'prev')) return
    const list = items()
    if (!list.length) return
    e.preventDefault()
    const n = list.length
    active = intent === 'first' ? 0 : intent === 'last' ? n - 1 : (active + (intent === 'next' ? 1 : -1) + n) % n
    sync()
    list[active]!.focus()
  }

  let mo: MutationObserver | null = null
  onMounted(() => {
    sync()
    if (typeof MutationObserver !== 'undefined' && root.value) {
      mo = new MutationObserver(sync)
      mo.observe(root.value, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled'] })
    }
  })
  onBeforeUnmount(() => mo?.disconnect())
  return { sync, onKeydown, onFocusIn }
}
