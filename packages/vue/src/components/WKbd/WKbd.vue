<script setup lang="ts">
/**
 * WKbd — a keyboard shortcut, e.g. `<WKbd keys="mod+k" />` → ⌘ K on Apple platforms, Ctrl K
 * elsewhere.
 *
 *  - Renders the HTML pattern for key combinations: `<kbd>` around one `<kbd>` per key.
 *  - `keys`: keys joined by `+`. A space separates a sequence (`"g i"` = press g, then i). `mod`
 *    means ⌘ on Apple platforms and Ctrl elsewhere. `alt`, `shift`, `ctrl`, `meta`, `enter`, `esc`,
 *    `up`/`down`/`left`/`right`, `backspace`, `tab` and `space` get their usual symbols.
 *  - Symbols are hidden from screen readers and replaced by their names ("Command K").
 *  - The platform is resolved after mount (`platform="auto"`), so server HTML and hydration match.
 *    Server HTML uses the non-Apple names.
 *  - The row is always left-to-right (bidi-isolated), also in RTL pages — key names are Latin and
 *    shortcuts read like OS menus. Localise the sequence word with `thenLabel`.
 *  - Without `keys`, the default slot is wrapped as a single key.
 */
import { computed, onMounted, ref } from 'vue'

defineOptions({ name: 'WKbd' })

const props = withDefaults(
  defineProps<{
    keys?: string
    platform?: 'auto' | 'apple' | 'other'
    /** Word between the steps of a sequence (`"g i"`) — localise it (e.g. `"ثم"`, `"dann"`). */
    thenLabel?: string
  }>(),
  { keys: undefined, platform: 'auto', thenLabel: 'then' },
)
defineSlots<{ default?: () => unknown }>()

const apple = ref(props.platform === 'apple')
onMounted(() => {
  if (props.platform !== 'auto') return
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  apple.value = /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || navigator.platform || navigator.userAgent)
})
const isApple = computed(() => (props.platform === 'auto' ? apple.value : props.platform === 'apple'))

type Key = { symbol: string; name: string }
function key(raw: string): Key {
  const k = raw.trim().toLowerCase()
  const mac: Record<string, Key> = {
    mod: { symbol: '⌘', name: 'Command' },
    meta: { symbol: '⌘', name: 'Command' },
    alt: { symbol: '⌥', name: 'Option' },
    shift: { symbol: '⇧', name: 'Shift' },
    ctrl: { symbol: '⌃', name: 'Control' },
  }
  const other: Record<string, Key> = {
    mod: { symbol: 'Ctrl', name: 'Control' },
    meta: { symbol: 'Win', name: 'Windows' },
    alt: { symbol: 'Alt', name: 'Alt' },
    shift: { symbol: 'Shift', name: 'Shift' },
    ctrl: { symbol: 'Ctrl', name: 'Control' },
  }
  const common: Record<string, Key> = {
    enter: { symbol: '↵', name: 'Enter' },
    esc: { symbol: 'Esc', name: 'Escape' },
    escape: { symbol: 'Esc', name: 'Escape' },
    up: { symbol: '↑', name: 'Up arrow' },
    down: { symbol: '↓', name: 'Down arrow' },
    left: { symbol: '←', name: 'Left arrow' },
    right: { symbol: '→', name: 'Right arrow' },
    backspace: { symbol: '⌫', name: 'Backspace' },
    tab: { symbol: 'Tab', name: 'Tab' },
    space: { symbol: 'Space', name: 'Space' },
  }
  const found = (isApple.value ? mac : other)[k] ?? common[k]
  if (found) return found
  const label = raw.trim().length === 1 ? raw.trim().toUpperCase() : raw.trim()
  return { symbol: label, name: label }
}
/** Steps of a sequence, each a combination of keys. */
const steps = computed(() => (props.keys ?? '').trim().split(/\s+/).filter(Boolean).map((step) => step.split('+').filter(Boolean).map(key)))
</script>

<template>
  <kbd v-if="!keys" class="wk-kbd wk-kbd--key"><slot /></kbd>
  <kbd v-else class="wk-kbd">
    <template v-for="(combo, s) in steps" :key="s">
      <span v-if="s > 0" class="wk-kbd__then">{{ thenLabel }}</span>
      <template v-for="(k, i) in combo" :key="i">
        <span v-if="i > 0" class="wk-kbd__plus" aria-hidden="true">+</span>
        <kbd class="wk-kbd__key">
          <span v-if="k.symbol !== k.name" aria-hidden="true">{{ k.symbol }}</span>
          <span :class="{ 'wk-visually-hidden': k.symbol !== k.name }">{{ k.name }}</span>
        </kbd>
      </template>
    </template>
  </kbd>
</template>
