import { getDirection, navigationIntent } from '@wavekit/core'
import { onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/** Elements that take part in roving focus by default. */
export const ROVING_ITEMS = 'button, [role="button"], a[href], input, select, [role="radio"], [role="checkbox"], [role="switch"]'

export interface RovingFocusOptions {
  orientation: MaybeRefOrGetter<'horizontal' | 'vertical' | 'both'>
  /** Selector for the items (default: buttons, links and form controls). */
  items?: string
  /** Items inside an element matching this selector are skipped (nested widgets). */
  exclude?: string
  /**
   * While focus is not on one of the items, the tab stop goes to this item when it is one (the
   * selected toggle, the checked option — as in a radio group; the header nearest the current
   * step). Otherwise the last focused item keeps it.
   */
  preferred?: () => Element | null | undefined
  /** `false` turns the pattern off: the tabindex it set is removed, so every item is a tab stop again. */
  enabled?: MaybeRefOrGetter<boolean>
}

/**
 * The WAI-ARIA toolbar keyboard pattern (also used for other one-tab-stop groups): a single tab
 * stop, arrow keys move between items (RTL-aware; flipped only on the horizontal axis), Home/End
 * jump to the ends, disabled items are skipped, and text fields keep their caret keys (arrows,
 * Home, End). Only keys pressed on an item are handled, so content elsewhere in the container
 * (a stepper panel) keeps its own keys. The tab stop follows focus however it arrives (click,
 * programmatic); when focus leaves the items, it returns to `preferred` if given; a MutationObserver keeps
 * it valid as items appear, disappear, become disabled or change their pressed/selected state.
 *
 * Bind `onKeydown` and `onFocusIn` on the container; `sync()` re-computes the tab stop.
 */
export function useRovingFocus(root: Ref<HTMLElement | null>, options: RovingFocusOptions) {
  const selector = options.items ?? ROVING_ITEMS
  /** Every element the group manages (disabled ones too: a focused item may become disabled). */
  const candidates = () =>
    [...(root.value?.querySelectorAll<HTMLElement>(selector) ?? [])].filter(
      (el) => !(el instanceof HTMLInputElement && el.type === 'hidden') && !(options.exclude && el.closest(options.exclude)),
    )
  const items = () => candidates().filter((el) => !el.matches(':disabled,[aria-disabled="true"]'))
  const enabled = () => toValue(options.enabled) ?? true
  const touched = new WeakSet<HTMLElement>()
  let active = 0

  function sync(focusOutside?: boolean) {
    if (!enabled()) {
      for (const el of candidates()) if (touched.has(el)) (el.removeAttribute('tabindex'), touched.delete(el))
      return
    }
    const list = items()
    const outside = focusOutside ?? !candidates().includes(document.activeElement as HTMLElement)
    const want = outside ? options.preferred?.() : null
    const i = want ? list.indexOf(want as HTMLElement) : -1
    if (i >= 0) active = i
    active = Math.min(active, Math.max(0, list.length - 1))
    for (const el of candidates()) {
      const stop = el === list[active]
      el.tabIndex = stop ? 0 : -1
      touched.add(el)
    }
  }
  function onFocusIn(e: FocusEvent) {
    if (!enabled()) return
    const i = items().indexOf(e.target as HTMLElement)
    if (i >= 0 && i !== active) {
      active = i
      sync(false)
    }
  }
  function onFocusOut(e: FocusEvent) {
    const next = e.relatedTarget as HTMLElement | null
    if (enabled() && options.preferred && !(next && candidates().includes(next))) sync(true)
  }
  function onKeydown(e: KeyboardEvent) {
    if (!enabled()) return
    const intent = navigationIntent(e.key, toValue(options.orientation), getDirection(root.value) === 'rtl')
    if (!intent) return
    const t = e.target as HTMLElement
    if (!candidates().includes(t)) return
    const editable =
      (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button'].includes(t.type)) ||
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement ||
      t.isContentEditable
    if (editable) return
    const list = items()
    if (!list.length) return
    e.preventDefault()
    const n = list.length
    // From a focused item that has just become disabled, step from where it sat.
    const from = list.includes(t) ? list.indexOf(t) : active
    active = intent === 'first' ? 0 : intent === 'last' ? n - 1 : (from + (intent === 'next' ? 1 : -1) + n) % n
    sync(false)
    list[active]!.focus()
  }

  let mo: MutationObserver | null = null
  onMounted(() => {
    sync()
    root.value?.addEventListener('focusout', onFocusOut)
    if (typeof MutationObserver !== 'undefined' && root.value) {
      mo = new MutationObserver(() => sync())
      mo.observe(root.value, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'aria-disabled', 'aria-pressed', 'aria-checked', 'aria-selected', 'aria-current'],
      })
    }
  })
  watch(enabled, () => sync())
  onBeforeUnmount(() => {
    mo?.disconnect()
    root.value?.removeEventListener('focusout', onFocusOut)
  })
  return { sync: () => sync(), onKeydown, onFocusIn }
}
