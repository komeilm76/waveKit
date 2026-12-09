<script setup lang="ts">
/**
 * WCard — a surface for related content.
 *
 * - Variants: elevated, filled, outlined, glass.
 * - `interactive`: hover lift (mouse only), press scale, ripple, keyboard focusable.
 *   Rendered as <a> with `href`, as <button>-like otherwise — the whole card is one target.
 *   With an `actions` slot the card cannot itself be a button/link (interactive controls must not
 *   be nested, and an <a> may not contain <button>s): the root stays a plain container and a
 *   full-size overlay <button>/<a> — named by the header — is the primary action, with the
 *   actions stacked above it (the "stretched primary action" pattern).
 * - `tilt`: spring-driven 3D perspective tilt with a moving glare highlight and parallax
 *   depth on the media layer. Mouse/pen only; disabled under reduced motion.
 * - `mediaRatio`: reserves the media box (no layout shift).
 * - `disabled`: the primary action (whole card, link or overlay) stops responding and is
 *   announced as disabled; the content dims to the M3 38 %. Buttons in the `actions` slot belong
 *   to the app: disable them yourself (they are left undimmed so they don't fade twice).
 */
import { computed, ref, useId, useSlots } from 'vue'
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
    disabled?: boolean
  }>(),
  { variant: 'elevated', tiltMax: 8, glare: true, padding: 'md', href: undefined, as: undefined, mediaRatio: '16 / 9' },
)
const emit = defineEmits<{ click: [e: MouseEvent] }>()
defineSlots<{ media?: () => unknown; header?: () => unknown; default?: () => unknown; actions?: () => unknown }>()

const el = ref<HTMLElement | null>(null)
const pressed = ref(false)
const slots = useSlots()
const uid = useId()
const clickable = computed(() => props.interactive || Boolean(props.href))
/** Clickable and not disabled: the card responds to input. */
const live = computed(() => clickable.value && !props.disabled)
/** Clickable card with nested actions → overlay primary action instead of an interactive root. */
const overlay = computed(() => clickable.value && Boolean(slots.actions))
const tag = computed(() => props.as ?? (props.href && !overlay.value ? 'a' : 'div'))
const headerId = `wk-card-header-${uid}`
const bodyId = `wk-card-body-${uid}`
const overlayLabelledBy = computed(() => (slots.header ? headerId : slots.default ? bodyId : undefined))

/** Root attributes for the card itself being the action (no overlay). */
const rootAction = computed(() => {
  if (!clickable.value || overlay.value) return {}
  const dis = props.disabled ? 'true' : undefined
  // A disabled link keeps link semantics but loses its href (the standard disabled-link pattern).
  if (props.href) return { href: props.disabled ? undefined : props.href, role: props.disabled ? 'link' : undefined, 'aria-disabled': dis }
  return { role: 'button', tabindex: props.disabled ? undefined : 0, 'aria-disabled': dis }
})
const overlayAttrs = computed(() =>
  props.href
    ? { href: props.disabled ? undefined : props.href, role: props.disabled ? 'link' : undefined, 'aria-disabled': props.disabled ? 'true' : undefined }
    : { type: 'button', disabled: props.disabled || undefined },
)

useRipple(el, { disabled: () => !live.value })
useTilt(el, () => props.tilt && !props.disabled, () => ({ max: props.tiltMax }))

function onClick(e: MouseEvent) {
  if (live.value) emit('click', e)
}
function onKey(e: KeyboardEvent) {
  // In overlay mode the native <button>/<a> handles Enter/Space itself.
  if (!live.value || props.href || overlay.value) return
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
    v-bind="rootAction"
    :class="[
      'wk-card',
      `wk-card--${variant}`,
      `wk-card--pad-${padding}`,
      { 'wk-card--interactive': live, 'wk-card--disabled': disabled, 'wk-card--tilt': tilt && !disabled },
    ]"
    :data-pressed="pressed ? '' : undefined"
    @click="onClick"
    @keydown="onKey"
    @pointerdown="pressed = live"
    @pointerup="pressed = false"
    @pointerleave="pressed = false"
    @pointercancel="pressed = false"
  >
    <component
      :is="href ? 'a' : 'button'"
      v-if="overlay"
      class="wk-card__overlay"
      v-bind="overlayAttrs"
      :aria-labelledby="overlayLabelledBy"
    />
    <div v-if="$slots.media" class="wk-card__media">
      <WAspectRatio :ratio="mediaRatio"><slot name="media" /></WAspectRatio>
    </div>
    <div v-if="$slots.header" :id="overlay ? headerId : undefined" class="wk-card__header"><slot name="header" /></div>
    <div v-if="$slots.default" :id="overlay ? bodyId : undefined" class="wk-card__body"><slot /></div>
    <div v-if="$slots.actions" class="wk-card__actions" @click.stop @pointerdown.stop><slot name="actions" /></div>
    <span v-if="tilt && glare && !disabled" class="wk-card__glare" aria-hidden="true" />
  </component>
</template>
