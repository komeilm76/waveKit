<script setup lang="ts">
/**
 * WPopover — non-modal floating surface anchored to its activator.
 *
 * The foundation for WMenu and WSelect (and anything custom: filters, pickers, rich
 * tooltips). Responsibilities:
 *  - positioning via core `computePosition` (flip / shift / max-height / transform-origin),
 *    kept up to date on scroll, resize and mobile-keyboard viewport changes
 *  - light dismiss: pointer-down outside, Escape (top-most layer only), optional focus-out
 *  - focus: optionally moves focus into the surface on open, and restores it to the activator
 *    when closed with the keyboard or Escape (not when the user clicked elsewhere)
 *  - motion: grows out of the anchor with a fast spatial spring; exits quickly
 */
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { getDirection, getTabbable, onDismiss, type Placement } from '@wavekit/core'
import { useFloating } from '../../composables/useFloating.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'

defineOptions({ name: 'WPopover', inheritAttrs: false })

export type PopoverCloseReason = 'outside' | 'escape' | 'focus-out' | 'toggle' | 'select' | 'programmatic'

const props = withDefaults(
  defineProps<{
    placement?: Placement
    offset?: number
    /** Surface is at least as wide as the activator. */
    matchWidth?: boolean
    /** ARIA role of the surface (`dialog` for generic content, `menu`, `listbox`…). */
    role?: string
    /** Accessible name of the surface (when it has no visible title). */
    label?: string
    /** Move focus into the surface on open (first tabbable / [autofocus]). */
    autoFocus?: boolean
    closeOnFocusOut?: boolean
    disabled?: boolean
    /** Extra props merged into the activator props (e.g. keyboard handlers). */
    activatorProps?: Record<string, unknown>
    surfaceClass?: unknown
    teleport?: string | false
    /**
     * External anchor element (instead of the activator slot) — used by submenus, context
     * menus and anything whose trigger is rendered elsewhere.
     */
    anchor?: HTMLElement | null
  }>(),
  {
    placement: 'bottom-start',
    offset: 4,
    role: 'dialog',
    label: undefined,
    autoFocus: true,
    activatorProps: () => ({}),
    surfaceClass: undefined,
    teleport: 'body',
    anchor: undefined,
  },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ close: [reason: PopoverCloseReason]; opened: [] }>()
defineSlots<{
  activator?: (p: { props: Record<string, unknown>; open: boolean }) => unknown
  default?: (p: { close: (reason?: PopoverCloseReason) => void; side: string }) => unknown
}>()

const surfaceId = `wk-popover-${useId()}`
const scope = useThemeScope()
const anchorWrap = ref<HTMLElement | null>(null)
const surface = ref<HTMLElement | null>(null)
const anchorEl = computed(
  () => props.anchor ?? (anchorWrap.value?.firstElementChild as HTMLElement | null) ?? anchorWrap.value,
)
const { styles, result } = useFloating(anchorEl, surface, open, {
  placement: () => props.placement,
  offset: props.offset,
  matchWidth: props.matchWidth,
})
const side = computed(() => result.value?.side ?? 'bottom')

let stopDismiss: (() => void) | null = null

// Teleporting to <body> drops an inherited dir="rtl" — copy it from the anchor before render.
const dir = ref<'ltr' | 'rtl'>('ltr')
watch(open, (isOpen) => {
  if (isOpen) dir.value = getDirection(anchorEl.value)
}, { immediate: true })

function close(reason: PopoverCloseReason = 'programmatic') {
  if (!open.value) return
  open.value = false
  emit('close', reason)
  if (reason === 'escape' || reason === 'select' || reason === 'toggle') {
    void nextTick(() => anchorEl.value?.focus({ preventScroll: true }))
  }
}

function toggle() {
  if (props.disabled) return
  if (open.value) close('toggle')
  else open.value = true
}

watch(
  open,
  async (isOpen) => {
    stopDismiss?.()
    stopDismiss = null
    if (!isOpen) return
    stopDismiss = onDismiss({
      inside: () => [surface.value, anchorWrap.value, props.anchor],
      onDismiss: (reason) => close(reason),
      closeOnFocusOut: props.closeOnFocusOut,
    })
    await nextTick()
    if (props.autoFocus && surface.value) {
      const target = surface.value.querySelector<HTMLElement>('[autofocus]') ?? getTabbable(surface.value)[0] ?? surface.value
      target.focus({ preventScroll: true })
    }
    emit('opened')
  },
  { flush: 'post' },
)
onBeforeUnmount(() => stopDismiss?.())

const mergedActivatorProps = computed(() => ({
  'aria-haspopup': props.role === 'dialog' ? 'dialog' : props.role,
  'aria-expanded': open.value ? 'true' : 'false',
  'aria-controls': open.value ? surfaceId : undefined,
  onClick: toggle,
  ...props.activatorProps,
}))

defineExpose({ close, surface, anchor: anchorEl, surfaceId })
</script>

<template>
  <span v-if="$slots.activator" ref="anchorWrap" class="wk-popover-anchor">
    <slot name="activator" :props="mergedActivatorProps" :open="open" />
  </span>
  <Teleport :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-popover">
      <div
        v-if="open"
        :id="surfaceId"
        ref="surface"
        v-bind="{ ...$attrs, ...scope.attrs }"
        :role="role"
        :dir="dir"
        :aria-label="label"
        :tabindex="autoFocus ? -1 : undefined"
        :class="['wk-popover', `wk-popover--${side}`, surfaceClass]"
        :style="[scope.style, styles]"
      >
        <slot :close="close" :side="side" />
      </div>
    </Transition>
  </Teleport>
</template>

<style>
@layer wavekit.components {
  .wk-popover-anchor { display: inline-flex; vertical-align: middle; }
  .wk-popover {
    z-index: var(--wk-z-popover);
    box-sizing: border-box;
    min-inline-size: 112px;
    max-inline-size: min(360px, calc(100vw - 16px));
    overflow: auto;
    overscroll-behavior: contain;
    border-radius: var(--wk-radius-md);
    background-color: var(--wk-color-surface-container);
    color: var(--wk-color-on-surface);
    box-shadow: var(--wk-elevation-2);
    font-family: var(--wk-font-sans);
    outline: none;
  }
  .wk-popover-enter-active {
    transition:
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects),
      transform var(--wk-spring-fast-spatial-duration) var(--wk-spring-fast-spatial);
  }
  .wk-popover-leave-active {
    transition:
      opacity var(--wk-duration-short2) linear,
      transform var(--wk-duration-short2) var(--wk-ease-emphasized-accelerate);
  }
  .wk-popover-enter-from, .wk-popover-leave-to { opacity: 0; }
  .wk-popover--bottom.wk-popover-enter-from, .wk-popover--top.wk-popover-enter-from { transform: scale(0.94, 0.8); }
  .wk-popover--left.wk-popover-enter-from, .wk-popover--right.wk-popover-enter-from { transform: scale(0.8, 0.94); }
  .wk-popover-leave-to { transform: scale(0.97); }
  @media (prefers-reduced-motion: reduce) {
    .wk-popover-enter-from, .wk-popover-leave-to { transform: none !important; }
  }
  [data-wk-reduced-motion='true'] .wk-popover-enter-from,
  [data-wk-reduced-motion='true'] .wk-popover-leave-to { transform: none !important; }
}
</style>
