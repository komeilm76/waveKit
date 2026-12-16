<script setup lang="ts">
/**
 * WPagination — page navigation that never changes width while paging (a constant number
 * of slots with ellipses), so buttons don't move under the pointer.
 *
 * Phones (compact window) get a compact "‹ Page 3 of 20 ›" form with large targets instead
 * of a row of tiny numbers. `<nav>` landmark, `aria-current="page"`, real buttons; arrow keys
 * move between the buttons, Home/End jump to the first/last page.
 */
import { paginationItems } from '@wavekit/core'
import { computed, nextTick } from 'vue'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'
import { densityAttrs, type Density } from '../../utils/density.ts'

defineOptions({ name: 'WPagination' })

const page = defineModel<number>('page', { default: 1 })
const props = withDefaults(
  defineProps<{
    /** Total pages, or give `total` + `pageSize`. */
    pageCount?: number
    total?: number
    pageSize?: number
    siblings?: number
    boundaries?: number
    /** `auto`: compact on phones. */
    variant?: 'auto' | 'full' | 'compact'
    disabled?: boolean
    /** The pager's density (full-strength on the 40 px buttons; 32 px floor). Unset inherits the nearest `[data-density]`. */
    density?: Density
    label?: string
    /** Localisable labels. */
    labels?: { previous?: string; next?: string; page?: (n: number) => string; status?: (page: number, count: number) => string }
  }>(),
  { pageCount: undefined, total: undefined, pageSize: 10, siblings: 1, boundaries: 1, variant: 'auto', disabled: false, density: undefined, label: 'Pagination', labels: () => ({}) },
)
const emit = defineEmits<{ change: [page: number] }>()

const count = computed(() => Math.max(1, props.pageCount ?? Math.ceil((props.total ?? 0) / Math.max(1, props.pageSize))))
const current = computed(() => Math.min(Math.max(1, page.value), count.value))
const items = computed(() => paginationItems(current.value, count.value, props.siblings, props.boundaries))
const sizeClass = useWindowSizeClass()
const compact = computed(() => props.variant === 'compact' || (props.variant === 'auto' && sizeClass.value === 'compact'))
const t = computed(() => ({
  previous: props.labels.previous ?? 'Previous page',
  next: props.labels.next ?? 'Next page',
  page: props.labels.page ?? ((n: number) => `Page ${n}`),
  status: props.labels.status ?? ((p: number, c: number) => `Page ${p} of ${c}`),
}))

function go(n: number) {
  const p = Math.min(Math.max(1, n), count.value)
  if (p === current.value || props.disabled) return
  page.value = p
  emit('change', p)
}
function onKeydown(e: KeyboardEvent) {
  const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const rtl = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl'
  const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key]
  if (step && i >= 0) {
    e.preventDefault()
    buttons[(i + step + buttons.length) % buttons.length]?.focus()
  } else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    const list = e.currentTarget as HTMLElement
    go(e.key === 'Home' ? 1 : count.value)
    // the buttons re-label in place: follow the new current page with focus
    void nextTick(() => list.querySelector<HTMLElement>('[aria-current="page"]')?.focus())
  }
}
</script>

<template>
  <nav v-bind="densityAttrs(density)" :class="['wk-pagination', { 'wk-pagination--compact': compact, 'wk-pagination--disabled': disabled }]" :aria-label="label">
    <ul class="wk-pagination__list" @keydown="onKeydown">
      <li>
        <button type="button" class="wk-pagination__button wk-pagination__arrow" :aria-label="t.previous" :disabled="disabled || current <= 1" @click="go(current - 1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4-4.6-4.6Z" fill="currentColor" /></svg>
        </button>
      </li>
      <li v-if="compact" class="wk-pagination__status" aria-live="polite">{{ t.status(current, count) }}</li>
      <template v-else>
        <li v-for="(item, i) in items" :key="typeof item === 'number' ? `p${i}` : item">
          <span v-if="typeof item !== 'number'" class="wk-pagination__ellipsis" aria-hidden="true">…</span>
          <button
            v-else
            type="button"
            :class="['wk-pagination__button', { 'wk-pagination__button--current': item === current }]"
            :aria-label="t.page(item)"
            :aria-current="item === current ? 'page' : undefined"
            :disabled="disabled"
            @click="go(item)"
          >
            {{ item }}
          </button>
        </li>
      </template>
      <li>
        <button type="button" class="wk-pagination__button wk-pagination__arrow" :aria-label="t.next" :disabled="disabled || current >= count" @click="go(current + 1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6Z" fill="currentColor" /></svg>
        </button>
      </li>
    </ul>
  </nav>
</template>
