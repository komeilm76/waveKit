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
 *  - motion: grows out of the anchor with a fast spatial spring; exits quickly. `motion` swaps in
 *    script-driven hooks (WMenu's glass morph), and `cover` lays the surface over its anchor
 *  - **Liquid Glass** (`glass`, or the site-wide setting): the surface is a panel of regular glass
 *    whose content scrolls inside it. A floating layer: it follows the site setting even from inside
 *    a glass surface, and fades through its glass and content, never as a whole. Components built on
 *    WPopover that paint their own surface (WMenu, WSelect, the pickers, WSearch) set `glass: false`.
 */
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { getDirection, getTabbable, onDismiss, type Placement } from '@wavekit/core'
import { useFloating } from '../../composables/useFloating.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { useGlass } from '../../composables/useGlass.ts'
import type { GlassPreference } from '../../context.ts'
import WGlass from '../WGlass/WGlass.vue'

defineOptions({ name: 'WPopover', inheritAttrs: false })

// Teleported content renders client-side only (see useClientTeleport: SSR hydration).
const teleportReady = useClientTeleport()

/** Same vocabulary as WDialog / WSideSheet / WNavigationDrawer: Escape is `'esc'` everywhere. */
export type PopoverCloseReason = 'outside' | 'esc' | 'focus-out' | 'toggle' | 'select' | 'programmatic'

/**
 * Script-driven enter / leave motion that replaces the CSS transition (WMenu's Liquid Glass morph).
 * `enter` runs once the surface is in the document and positioned; each hook must call `done` when
 * its motion ends. `cancel` stops a motion that is interrupted (closed while still opening, reopened
 * while closing).
 */
export interface PopoverMotion {
  enter: (el: HTMLElement, done: () => void) => void
  leave: (el: HTMLElement, done: () => void) => void
  cancel?: (el: HTMLElement) => void
}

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
    /** Lay the surface over the anchor instead of beside it (`offset` is ignored). */
    cover?: boolean
    /** Script-driven enter / leave motion instead of the CSS transition. */
    motion?: PopoverMotion
    /** Liquid Glass surface (`true` adaptive, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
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
    motion: undefined,
    glass: undefined,
  },
)
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ close: [reason: PopoverCloseReason]; opened: []; closed: [] }>()
defineSlots<{
  activator?: (p: { props: Record<string, unknown>; open: boolean }) => unknown
  default?: (p: { close: (reason?: PopoverCloseReason) => void; side: string }) => unknown
}>()

const surfaceId = `wk-popover-${useId()}`
const scope = useThemeScope()
// A layer of its own: glass by the site setting even when opened from a glass surface. On glass its
// content sits in the WGlass, which marks it as on glass; off glass the content keeps the surface it
// was declared on, as before (the components built on this one decide for their own content).
const glassTint = useGlass(() => props.glass, { layer: true })
const anchorWrap = ref<HTMLElement | null>(null)
const surface = ref<HTMLElement | null>(null)
const anchorEl = computed(
  () => props.anchor ?? (anchorWrap.value?.firstElementChild as HTMLElement | null) ?? anchorWrap.value,
)
const { styles, result, update } = useFloating(anchorEl, surface, open, {
  placement: () => props.placement,
  cover: () => props.cover,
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

/** What had focus when the popover opened — focus goes back there when the anchor can't take it
 * (an `anchor` that is a wrapper, like the date and time pickers' field + toggle). */
let returnTo: HTMLElement | null = null
watch(open, (isOpen) => {
  if (isOpen && typeof document !== 'undefined') returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
})

function restoreFocus(leaving: HTMLElement | null) {
  // A `close` listener may already have put focus somewhere on purpose (the date picker's field).
  // `leaving` is the surface as it was before closing: during the leave transition it is still in
  // the document (and may still hold focus) while the `surface` ref is already null.
  const now = document.activeElement
  if (now && now !== document.body && !leaving?.contains(now)) return
  const a = anchorEl.value
  a?.focus({ preventScroll: true })
  if (a && document.activeElement === a) return
  if (returnTo?.isConnected && !leaving?.contains(returnTo)) returnTo.focus({ preventScroll: true })
}

/* Closed from outside (`v-model:open` set to false by an Apply / Cancel button inside it, or by the
   app) while the focus is inside: the surface is about to leave the document and would take the
   focus with it, to <body>. Send it back to the activator, as Esc does. (Runs before the render,
   while the surface is still there. After an Esc the focus has already gone back, so this is a no-op:
   `restoreFocus` leaves focus that is outside the leaving surface alone.) */
watch(open, (isOpen, was) => {
  if (isOpen || !was || typeof document === 'undefined') return
  const leaving = surface.value
  if (leaving?.contains(document.activeElement)) void nextTick(() => restoreFocus(leaving))
})

function close(reason: PopoverCloseReason = 'programmatic') {
  if (!open.value) return
  const leaving = surface.value
  open.value = false
  emit('close', reason)
  if (reason === 'esc' || reason === 'select' || reason === 'toggle') void nextTick(() => restoreFocus(leaving))
}

function toggle() {
  if (props.disabled) return
  if (open.value) close('toggle')
  else open.value = true
}

// Source = "open AND rendered", immediate: an initially-open popover must be dismissible too, and
// while hydrating, the teleported surface only exists after mount (useClientTeleport).
watch(
  () => open.value && teleportReady.value,
  async (isOpen) => {
    stopDismiss?.()
    stopDismiss = null
    // Immediate watchers also run during SSR: nothing to wire up without a document.
    if (!isOpen || typeof document === 'undefined') return
    stopDismiss = onDismiss({
      inside: () => [surface.value, anchorWrap.value, props.anchor],
      onDismiss: (reason) => close(reason === 'escape' ? 'esc' : reason),
      closeOnFocusOut: props.closeOnFocusOut,
    })
    await nextTick()
    if (props.autoFocus && surface.value) {
      const target = surface.value.querySelector<HTMLElement>('[autofocus]') ?? getTabbable(surface.value)[0] ?? surface.value
      target.focus({ preventScroll: true })
    }
    emit('opened')
  },
  { flush: 'post', immediate: true },
)
onBeforeUnmount(() => stopDismiss?.())

const mergedActivatorProps = computed(() => ({
  'aria-haspopup': props.role === 'dialog' ? 'dialog' : props.role,
  'aria-expanded': open.value ? 'true' : 'false',
  'aria-controls': open.value ? surfaceId : undefined,
  onClick: toggle,
  ...props.activatorProps,
}))

/** With a script motion the Transition only sequences: no CSS classes, the hooks own the timing. */
const transitionHooks = computed<Record<string, unknown>>(() => {
  const motion = props.motion
  if (!motion) return {}
  return {
    css: false,
    // An initially open surface runs its motion too (a morph that hides its anchor must, or the
    // anchor would stay visible under it).
    appear: true,
    onEnter: (el: Element, done: () => void) => {
      // Position first, and apply it now (the re-render would only land after this hook): the
      // motion measures the surface against its anchor.
      if (!surface.value) surface.value = el as HTMLElement
      update()
      Object.assign((el as HTMLElement).style, styles.value)
      motion.enter(el as HTMLElement, done)
    },
    onLeave: (el: Element, done: () => void) => motion.leave(el as HTMLElement, done),
    onEnterCancelled: (el: Element) => motion.cancel?.(el as HTMLElement),
    onLeaveCancelled: (el: Element) => motion.cancel?.(el as HTMLElement),
  }
})

defineExpose({ close, surface, anchor: anchorEl, surfaceId })
</script>

<template>
  <span v-if="$slots.activator" ref="anchorWrap" class="wk-popover-anchor">
    <slot name="activator" :props="mergedActivatorProps" :open="open" />
  </span>
  <Teleport v-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <Transition name="wk-popover" v-bind="transitionHooks" @after-leave="emit('closed')">
      <div
        v-if="open"
        :id="surfaceId"
        ref="surface"
        v-bind="{ ...$attrs, ...scope.attrs }"
        :role="role"
        :dir="dir"
        :aria-label="label"
        :tabindex="autoFocus ? -1 : undefined"
        :class="[
          'wk-popover',
          `wk-popover--${side}`,
          { 'wk-popover--glass': glassTint, 'wk-popover--glass-dark': glassTint === 'dark' },
          surfaceClass,
        ]"
        :style="[scope.style, styles]"
      >
        <WGlass
          v-if="glassTint"
          class="wk-popover__glass"
          :radius="20"
          :bezel="16"
          :thickness="30"
          :blur="6"
          :specular="0.55"
          :tint="glassTint"
        >
          <slot :close="close" :side="side" />
        </WGlass>
        <slot v-else :close="close" :side="side" />
      </div>
    </Transition>
  </Teleport>
</template>
