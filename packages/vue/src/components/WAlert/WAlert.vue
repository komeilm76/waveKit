<script setup lang="ts">
/**
 * WAlert — an inline message about the page or a task: info, success, warning or error.
 *
 *  - Variants: `tonal` (container colours, default), `filled` (strong colour) and `outlined`.
 *  - `title`/`text` props or slots, a type icon (`icon=false` hides it, the `icon` slot replaces it),
 *    an `actions` slot, and an optional close button (`closable`, `v-model:open`).
 *  - Live region by type: `error`/`warning` use `role="alert"` (assertive), `info`/`success` use
 *    `role="status"` (polite). `role` overrides it, e.g. `role="none"` for alerts present at load
 *    that shouldn't be announced.
 *  - Forced colours: a border keeps the shape visible. The close button is a 48 px touch target.
 *  - **Liquid Glass** (`glass`, or the site-wide setting): the alert is a panel of regular glass.
 *    `tonal` is glass tinted with the type's container, `filled` with the type's colour (prominent
 *    glass), `outlined` is clear glass with an edge in the type's colour. Its content (action
 *    buttons) stays plain: no glass on glass. It fades through its content and glass, never as a
 *    whole, so it refracts from the first frame.
 */
import type { GlassPreference } from '@wavekit/core'
import { computed, ref, watch } from 'vue'
import { provideGlassSurface, useGlass } from '../../composables/useGlass.ts'
import { rescueFocus } from '../../utils/focus.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WAlert' })

type AlertType = 'info' | 'success' | 'warning' | 'error'
const props = withDefaults(
  defineProps<{
    type?: AlertType
    variant?: 'tonal' | 'filled' | 'outlined'
    title?: string
    text?: string
    /** Show the type icon. Default true. */
    icon?: boolean
    closable?: boolean
    /** Accessible name of the close button. */
    closeLabel?: string
    /** Live-region role. Default: `alert` for error/warning, `status` for info/success. */
    role?: 'alert' | 'status' | 'none'
    /** Compact padding. */
    dense?: boolean
    /** Liquid Glass panel: `true` (adaptive), `'light'`, `'dark'` (white text) or `false`; unset follows the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { type: 'info', variant: 'tonal', title: undefined, text: undefined, icon: true, closeLabel: 'Close', role: undefined, glass: undefined },
)
const open = defineModel<boolean>('open', { default: true })
const emit = defineEmits<{ close: [] }>()
defineSlots<{ default?: () => unknown; title?: () => unknown; icon?: () => unknown; actions?: () => unknown }>()

const glassTint = useGlass(() => props.glass)
provideGlassSurface(() => glassTint.value !== null)
const liveRole = computed(() => props.role ?? (props.type === 'error' || props.type === 'warning' ? 'alert' : 'status'))
const paths: Record<AlertType, string> = {
  info: 'M11 17h2v-6h-2Zm1-8q.43 0 .71-.29Q13 8.43 13 8t-.29-.71Q12.43 7 12 7t-.71.29Q11 7.57 11 8t.29.71Q11.57 9 12 9Zm0 13q-2.08 0-3.9-.79-1.82-.78-3.17-2.13-1.35-1.35-2.14-3.17Q2 14.08 2 12t.79-3.9q.79-1.82 2.14-3.17Q6.28 3.58 8.1 2.79 9.92 2 12 2t3.9.79q1.82.79 3.17 2.14 1.35 1.35 2.14 3.17Q22 9.92 22 12t-.79 3.9q-.79 1.82-2.14 3.17-1.35 1.35-3.17 2.13Q14.08 22 12 22Z',
  success: 'm10.6 16.6 7.05-7.05-1.4-1.4-5.65 5.65-2.85-2.85-1.4 1.4ZM12 22q-2.08 0-3.9-.79-1.82-.78-3.17-2.13-1.35-1.35-2.14-3.17Q2 14.08 2 12t.79-3.9q.79-1.82 2.14-3.17Q6.28 3.58 8.1 2.79 9.92 2 12 2t3.9.79q1.82.79 3.17 2.14 1.35 1.35 2.14 3.17Q22 9.92 22 12t-.79 3.9q-.79 1.82-2.14 3.17-1.35 1.35-3.17 2.13Q14.08 22 12 22Z',
  warning: 'M1 21 12 2l11 19Zm11-3q.43 0 .71-.29Q13 17.43 13 17t-.29-.71Q12.43 16 12 16t-.71.29Q11 16.57 11 17t.29.71q.28.29.71.29Zm-1-3h2v-5h-2Z',
  error: 'M12 17q.43 0 .71-.29Q13 16.43 13 16t-.29-.71Q12.43 15 12 15t-.71.29Q11 15.57 11 16t.29.71q.28.29.71.29Zm-1-4h2V7h-2Zm1 9q-2.08 0-3.9-.79-1.82-.78-3.17-2.13-1.35-1.35-2.14-3.17Q2 14.08 2 12t.79-3.9q.79-1.82 2.14-3.17Q6.28 3.58 8.1 2.79 9.92 2 12 2t3.9.79q1.82.79 3.17 2.14 1.35 1.35 2.14 3.17Q22 9.92 22 12t-.79 3.9q-.79 1.82-2.14 3.17-1.35 1.35-3.17 2.13Q14.08 22 12 22Z',
}
const root = ref<HTMLElement | null>(null)
// Closed with the button, an action or from outside while it held the focus: move the focus on
// before the alert goes (a `pre` watcher runs before the element is removed).
watch(open, (isOpen) => !isOpen && rescueFocus(root.value))
function close() {
  open.value = false
  emit('close')
}
defineExpose({ close })
</script>

<template>
  <Transition name="wk-alert">
    <div
      v-if="open"
      ref="root"
      :class="[
        'wk-alert',
        `wk-alert--${type}`,
        `wk-alert--${variant}`,
        { 'wk-alert--dense': dense, 'wk-alert--closable': closable, 'wk-alert--glass': glassTint, 'wk-alert--glass-dark': glassTint === 'dark' },
      ]"
      :role="liveRole === 'none' ? undefined : liveRole"
    >
      <WGlass
        v-if="glassTint"
        class="wk-glass-layer wk-glass-layer--regular"
        radius="auto"
        :bezel="dense ? 12 : 14"
        :thickness="dense ? 18 : 22"
        :blur="2"
        :specular="0.5"
        :tint="glassTint"
      />
      <span v-if="icon" class="wk-alert__icon" aria-hidden="true">
        <slot name="icon"><svg viewBox="0 0 24 24" focusable="false"><path :d="paths[type]" /></svg></slot>
      </span>
      <div class="wk-alert__body">
        <div v-if="title || $slots.title" class="wk-alert__title"><slot name="title">{{ title }}</slot></div>
        <div v-if="text || $slots.default" class="wk-alert__text"><slot>{{ text }}</slot></div>
        <div v-if="$slots.actions" class="wk-alert__actions"><slot name="actions" /></div>
      </div>
      <button v-if="closable" type="button" class="wk-alert__close" :aria-label="closeLabel" @click="close">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" /></svg>
      </button>
    </div>
  </Transition>
</template>
