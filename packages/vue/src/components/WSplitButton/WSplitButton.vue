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
