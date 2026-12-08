<script setup lang="ts">
/**
 * WCard — a surface for related content.
 *
 * - Variants: elevated, filled, outlined, glass.
 * - `interactive`: hover lift (mouse only), press scale, ripple, keyboard focusable.
 *   Rendered as <a> with `href`, as <button>-like otherwise — the whole card is one target.
 * - `tilt`: spring-driven 3D perspective tilt with a moving glare highlight and parallax
 *   depth on the media layer. Mouse/pen only; disabled under reduced motion.
 * - `mediaRatio`: reserves the media box (no layout shift).
 */
import { computed, ref } from 'vue'
import { useRipple } from '../../composables/useRipple.ts'
import { useTilt } from '../../composables/useTilt.ts'
import WAspectRatio from '../WAspectRatio/WAspectRatio.vue'

defineOptions({ name: 'WCard' })

const props = withDefaults(
  defineProps<{
    variant?: 'elevated' | 'filled' | 'outlined' | 'glass'
    interactive?: boolean
    tilt?: boolean
    tiltMax?: number
    glare?: boolean
    href?: string
    as?: string
    padding?: 'none' | 'sm' | 'md' | 'lg'
    mediaRatio?: string | number
  }>(),
  { variant: 'elevated', tiltMax: 8, glare: true, padding: 'md', href: undefined, as: undefined, mediaRatio: '16 / 9' },
)
const emit = defineEmits<{ click: [e: MouseEvent] }>()
defineSlots<{ media?: () => unknown; header?: () => unknown; default?: () => unknown; actions?: () => unknown }>()

const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
const tag = computed(() => props.as ?? (props.href ? 'a' : props.interactive ? 'div' : 'div'))
const clickable = computed(() => props.interactive || Boolean(props.href))

useRipple(el, { disabled: () => !clickable.value })
useTilt(el, () => props.tilt, { max: props.tiltMax })

function onClick(e: MouseEvent) {
  if (clickable.value) emit('click', e)
}
function onKey(e: KeyboardEvent) {
  if (!clickable.value || props.href) return
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).click()
  }
}
</script>

<template>
  <component
    :is="tag"
    ref="el"
    :href="href"
    :role="clickable && !href ? 'button' : undefined"
    :tabindex="clickable && !href ? 0 : undefined"
    :class="[
      'wk-card',
      `wk-card--${variant}`,
      `wk-card--pad-${padding}`,
      { 'wk-card--interactive': clickable, 'wk-card--tilt': tilt },
    ]"
    :data-pressed="pressed ? '' : undefined"
    @click="onClick"
    @keydown="onKey"
    @pointerdown="pressed = clickable"
    @pointerup="pressed = false"
    @pointerleave="pressed = false"
    @pointercancel="pressed = false"
  >
    <div v-if="$slots.media" class="wk-card__media">
      <WAspectRatio :ratio="mediaRatio"><slot name="media" /></WAspectRatio>
    </div>
    <div v-if="$slots.header" class="wk-card__header"><slot name="header" /></div>
    <div v-if="$slots.default" class="wk-card__body"><slot /></div>
    <div v-if="$slots.actions" class="wk-card__actions" @click.stop @pointerdown.stop><slot name="actions" /></div>
    <span v-if="tilt && glare" class="wk-card__glare" aria-hidden="true" />
  </component>
</template>
