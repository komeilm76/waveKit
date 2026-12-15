<script setup lang="ts">
/**
 * WSplitButton — a primary action plus a menu of related actions (M3 Expressive).
 *
 *  - Two real buttons joined by a 2 px gap: inner corners small, outer corners round.
 *  - Opening the menu **morphs the trailing button into a circle** and spins the chevron —
 *    the control visibly "becomes" the thing that is open.
 *  - Trailing button: `aria-haspopup="menu"`, `aria-expanded`, accessible name `menuLabel`.
 *    ↓ / ↑ on it open the menu at the first / last item (via WMenu).
 *  - Keyboard: both halves stay in the Tab order — they are two different actions, and a single
 *    tab stop would hide the menu from people who move with Tab or a screen reader's virtual
 *    cursor. → / ← (mirrored in RTL) also hop between the halves, as in a segmented control.
 *  - `glass` (`true`, `'dark'`, `false`): both halves and the menu, as under `<WThemeProvider glass>`;
 *    left unset, they follow the site-wide setting.
 */
import { getDirection, navigationIntent } from '@wavekit/core'
import { ref } from 'vue'
import { provideGlassScope } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WButton from '../WButton/WButton.vue'
import type { ButtonColor, ButtonSize } from '../WButton/types.ts'
import WMenu from '../WMenu/WMenu.vue'
import type { MenuItem } from '../WMenu/types.ts'

defineOptions({ name: 'WSplitButton' })

const props = withDefaults(
  defineProps<{
    label?: string
    items: MenuItem[]
    /** Style of both halves: `filled` (default), `tonal`, `outlined` or `elevated` (as WButton). */
    variant?: 'filled' | 'tonal' | 'outlined' | 'elevated'
    color?: ButtonColor
    size?: ButtonSize
    disabled?: boolean
    /** Busy: the main action shows its spinner in place (WButton's contract) and swallows clicks; the menu stays available. */
    loading?: boolean
    /** Accessible text announced on the main action while loading. */
    loadingLabel?: string
    menuLabel?: string
    /** Full width (the main action grows): `true` always, `'compact'` only in compact windows. */
    block?: boolean | 'compact'
    /** Liquid Glass for both halves and the menu (`true`, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { label: undefined, glass: undefined, variant: 'filled', color: 'primary', size: 'md', loadingLabel: 'Loading', menuLabel: 'More options' },
)
const emit = defineEmits<{ click: [e: MouseEvent]; select: [value: string | number, item: MenuItem] }>()
defineSlots<{ default?: () => unknown; leading?: () => unknown }>()
provideGlassScope(() => props.glass)
const open = ref(false)
const root = ref<HTMLElement | null>(null)

/** ←/→ between the two halves (no wrap-around: there are only two). */
function onKeydown(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  const intent = navigationIntent(e.key, 'horizontal', getDirection(root.value) === 'rtl')
  if (intent !== 'next' && intent !== 'prev') return
  const main = root.value?.querySelector<HTMLElement>('.wk-split-button__main')
  const toggle = root.value?.querySelector<HTMLElement>('.wk-split-button__toggle')
  const target = intent === 'next' && e.target === main ? toggle : intent === 'prev' && e.target === toggle ? main : null
  if (!target || target.matches(':disabled,[aria-disabled="true"]')) return
  e.preventDefault()
  target.focus()
}
</script>

<template>
  <div
    ref="root"
    :class="[
      'wk-split-button',
      `wk-split-button--${size}`,
      { 'wk-split-button--open': open, 'wk-split-button--block': block === true, 'wk-split-button--block-compact': block === 'compact' },
    ]"
    @keydown="onKeydown"
  >
    <WButton class="wk-split-button__main" :variant="variant" :color="color" :size="size" :disabled="disabled" :loading="loading" :loading-label="loadingLabel" @click="emit('click', $event)">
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
