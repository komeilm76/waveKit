<script setup lang="ts">
/**
 * WGlassToolbar — a floating Liquid Glass capsule for actions (editor bars, media controls,
 * bottom toolbars on phones). Implements the WAI-ARIA toolbar pattern: one tab stop, arrow
 * keys move between items (RTL-aware), Home/End jump; disabled items are skipped.
 *
 * @deprecated Use `<WToolbar glass>`. Removed in the next major release.
 */
import { ref } from 'vue'
import { useRovingFocus } from '../../composables/useRovingFocus.ts'
import WGlass from '../WGlass/WGlass.vue'
import { warnDeprecated } from '../../utils/deprecate.ts'

defineOptions({ name: 'WGlassToolbar' })
warnDeprecated('WGlassToolbar', '<WToolbar glass>')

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
const { sync, onKeydown, onFocusIn } = useRovingFocus(root, { orientation: () => props.orientation, exclude: '.wk-glass-toolbar__nested' })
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
