<script setup lang="ts">
/**
 * WGlassToolbar — a floating Liquid Glass capsule for actions (editor bars, media controls,
 * bottom toolbars on phones). Implements the WAI-ARIA toolbar pattern: one tab stop, arrow
 * keys move between items (RTL-aware), Home/End jump; disabled items are skipped.
 */
import { getDirection, navigationIntent } from '@wavekit/core'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WGlassToolbar' })

const props = withDefaults(
  defineProps<{
    orientation?: 'horizontal' | 'vertical'
    tint?: 'light' | 'dark' | 'none'
    /** Accessible name — a toolbar should always have one. */
    label?: string
  }>(),
  { orientation: 'horizontal', tint: 'light', label: undefined },
)
defineSlots<{ default?: () => unknown }>()

const root = ref<HTMLElement | null>(null)
const ITEMS = 'button, [role="button"], a[href], input, select, [role="radio"], [role="checkbox"], [role="switch"]'
const items = () =>
  [...(root.value?.querySelectorAll<HTMLElement>(ITEMS) ?? [])].filter(
    (el) => !el.matches(':disabled,[aria-disabled="true"]') && !el.closest('.wk-glass-toolbar__nested'),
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
  const intent = navigationIntent(e.key, props.orientation, getDirection(root.value) === 'rtl')
  if (!intent) return
  // Let text inputs keep their caret keys.
  const t = e.target as HTMLElement
  if (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button'].includes(t.type) && (intent === 'next' || intent === 'prev')) return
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
defineExpose({ sync })
</script>

<template>
  <WGlass :radius="999" :bezel="14" :thickness="22" :tint="tint" :class="['wk-glass-toolbar', `wk-glass-toolbar--${orientation}`]">
    <div
      ref="root"
      role="toolbar"
      class="wk-glass-toolbar__inner"
      :aria-orientation="orientation"
      :aria-label="label"
      @keydown="onKeydown"
      @focusin="onFocusIn"
    >
      <slot />
    </div>
  </WGlass>
</template>

<style>
@layer wavekit.components {
  .wk-glass-toolbar { display: inline-flex; padding: 6px; }
  .wk-glass-toolbar__inner { display: flex; align-items: center; gap: 4px; }
  .wk-glass-toolbar--vertical .wk-glass-toolbar__inner { flex-direction: column; }
  .wk-glass-toolbar__inner > .wk-divider { align-self: stretch; margin: 6px 2px; }
}
</style>
