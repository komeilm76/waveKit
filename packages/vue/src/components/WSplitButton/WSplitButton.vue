<script setup lang="ts">
/**
 * WSplitButton — a primary action plus a menu of related actions (M3 Expressive).
 *
 *  - Two real buttons joined by a 2 px gap: inner corners small, outer corners round.
 *  - Opening the menu **morphs the trailing button into a circle** and spins the chevron —
 *    the control visibly "becomes" the thing that is open.
 *  - Trailing button: `aria-haspopup="menu"`, `aria-expanded`, accessible name `menuLabel`.
 *    ↓ / ↑ on it open the menu at the first / last item (via WMenu).
 */
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import type { ButtonColor, ButtonSize } from '../WButton/types.ts'
import WMenu from '../WMenu/WMenu.vue'
import type { MenuItem } from '../WMenu/types.ts'

defineOptions({ name: 'WSplitButton' })

withDefaults(
  defineProps<{
    label?: string
    items: MenuItem[]
    variant?: 'filled' | 'tonal' | 'outlined' | 'elevated'
    color?: ButtonColor
    size?: ButtonSize
    disabled?: boolean
    menuLabel?: string
  }>(),
  { label: undefined, variant: 'filled', color: 'primary', size: 'md', menuLabel: 'More options' },
)
const emit = defineEmits<{ click: [e: MouseEvent]; select: [value: string | number, item: MenuItem] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown }>()
const open = ref(false)
</script>

<template>
  <div :class="['wk-split-button', `wk-split-button--${size}`, { 'wk-split-button--open': open }]">
    <WButton class="wk-split-button__main" :variant="variant" :color="color" :size="size" :disabled="disabled" @click="emit('click', $event)">
      <template v-if="$slots.leading" #leading><slot name="leading" /></template>
      <slot>{{ label }}</slot>
    </WButton>
    <WMenu v-model:open="open" :items="items" :disabled="disabled" placement="bottom-end" @select="(v, i) => emit('select', v, i)">
      <template #activator="{ props: menuProps }">
        <WButton
          v-bind="menuProps"
          class="wk-split-button__toggle"
          :variant="variant"
          :color="color"
          :size="size"
          :disabled="disabled"
          icon
          :aria-label="menuLabel"
        >
          <template #leading>
            <svg class="wk-split-button__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.4 6 9.4 7.4 8l4.6 4.6L16.6 8 18 9.4Z" /></svg>
          </template>
        </WButton>
      </template>
    </WMenu>
  </div>
</template>

<style>
@layer wavekit.components {
  .wk-split-button { display: inline-flex; align-items: stretch; gap: 2px; }
  .wk-split-button .wk-popover-anchor { display: inline-flex; }
  .wk-split-button .wk-split-button__main { border-start-end-radius: var(--wk-radius-sm); border-end-end-radius: var(--wk-radius-sm); }
  .wk-split-button .wk-split-button__toggle {
    inline-size: calc(var(--_h) * 0.9);
    border-start-start-radius: var(--wk-radius-sm);
    border-end-start-radius: var(--wk-radius-sm);
  }
  .wk-split-button--lg .wk-split-button__main, .wk-split-button--xl .wk-split-button .wk-split-button__main { border-start-end-radius: var(--wk-radius-md); border-end-end-radius: var(--wk-radius-md); }
  .wk-split-button--lg .wk-split-button__toggle, .wk-split-button--xl .wk-split-button__toggle { border-start-start-radius: var(--wk-radius-md); border-end-start-radius: var(--wk-radius-md); }
  .wk-split-button--open .wk-split-button__toggle.wk-split-button__toggle { inline-size: var(--_h); border-radius: var(--wk-radius-full); }
  .wk-split-button__chevron {
    fill: currentColor;
    transition: transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-split-button--open .wk-split-button__chevron { transform: rotate(180deg); }
  .wk-split-button .wk-split-button__toggle {
    transition:
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      border-radius var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      inline-size var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial),
      box-shadow var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      background-color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects),
      color var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
}
</style>
