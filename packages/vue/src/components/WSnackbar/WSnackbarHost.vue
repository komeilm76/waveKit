<script setup lang="ts">
/**
 * WSnackbarHost — renders the snackbar queue (place once, near the app root).
 *
 *  - Persistent live regions: one `role="status"` (polite) and one `role="alert"`
 *    (assertive) are always in the DOM, and messages are inserted *into* them. Screen
 *    readers ignore live regions that are created together with their content.
 *  - Timer pauses on hover, keyboard focus, touch, and while the tab is hidden.
 *  - Swipe horizontally to dismiss (touch / pen / mouse drag), with velocity-aware release,
 *    and the exit continues in the swipe direction. Without a swipe it leaves downward.
 *  - Bottom-centre; full-width with margins on compact windows. `--wk-snackbar-offset`
 *    lifts it above a bottom navigation bar or FAB.
 *  - Never steals focus. F6 / a keyboard shortcut is not needed: the action is reachable
 *    by Tab, and the message stays while focused.
 */
import { createVelocityTracker, DRAG_START_THRESHOLD, shouldDismiss, type Toast, type ToastQueue } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, provide, ref, shallowRef } from 'vue'
import { getGlobalSnackbarQueue, SNACKBAR_KEY } from '../../composables/useSnackbar.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'

defineOptions({ name: 'WSnackbarHost' })

const props = withDefaults(
  defineProps<{
    /** Custom queue (defaults to the global one used by `useSnackbar()`). */
    queue?: ToastQueue
    position?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top'
    closeLabel?: string
    teleport?: string | false
  }>(),
  { position: 'bottom', closeLabel: 'Dismiss', teleport: 'body', queue: undefined },
)
defineSlots<{ default?: (p: { toast: Toast; dismiss: () => void }) => unknown }>()

const queue = props.queue ?? getGlobalSnackbarQueue()
provide(SNACKBAR_KEY, queue)
const scope = useThemeScope()

const current = shallowRef<Toast | null>(queue.current)
const stop = queue.subscribe((t) => {
  current.value = t
  dragX.value = 0
  exitDir.value = 0
})
onBeforeUnmount(stop)

/* pausing */
let hovered = false
let focused = false
function setPaused(kind: 'hover' | 'focus', on: boolean) {
  const was = kind === 'hover' ? hovered : focused
  if (was === on) return
  if (kind === 'hover') hovered = on
  else focused = on
  if (on) queue.pause()
  else queue.resume()
}
function onVisibility() {
  if (document.hidden) queue.pause()
  else queue.resume()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibility))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibility))

/* swipe to dismiss */
const dragX = ref(0)
const exitDir = ref(0)
const dragging = ref(false)
const el = ref<HTMLElement | null>(null)
const tracker = createVelocityTracker()
let start: { x: number; y: number; id: number } | null = null

function onPointerDown(e: PointerEvent) {
  if (e.button > 0 || (e.target as HTMLElement).closest('button')) return
  start = { x: e.clientX, y: e.clientY, id: e.pointerId }
  tracker.reset()
  tracker.add(e.clientX, e.timeStamp)
  queue.pause()
}
function onPointerMove(e: PointerEvent) {
  if (!start || e.pointerId !== start.id) return
  const dx = e.clientX - start.x
  tracker.add(e.clientX, e.timeStamp)
  if (!dragging.value) {
    if (Math.abs(e.clientY - start.y) > Math.abs(dx) && Math.abs(e.clientY - start.y) > DRAG_START_THRESHOLD) return end()
    if (Math.abs(dx) < DRAG_START_THRESHOLD) return
    dragging.value = true
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  dragX.value = dx
}
function end() {
  if (!start) return
  start = null
  queue.resume()
  if (!dragging.value) return
  dragging.value = false
  const width = el.value?.offsetWidth || 320
  if (current.value && shouldDismiss(dragX.value, width, tracker.velocity(), { distanceRatio: 0.35 })) {
    exitDir.value = Math.sign(dragX.value)
    queue.dismiss(current.value.id, 'swipe')
  } else {
    dragX.value = 0
  }
}

const style = computed(() => {
  const x = dragging.value || exitDir.value ? dragX.value : 0
  const w = el.value?.offsetWidth || 320
  return {
    '--_x': `${x}px`,
    // Fade as it travels so the "this will go away" outcome is visible before release.
    '--_o': String(Math.max(0.2, 1 - Math.abs(x) / w)),
    '--_exit-x': exitDir.value ? `${exitDir.value * 110}%` : '0px',
  }
})

const regions = [
  { role: 'status', politeness: 'polite' },
  { role: 'alert', politeness: 'assertive' },
] as const
</script>

<template>
  <Teleport :to="teleport || 'body'" :disabled="teleport === false">
    <div v-bind="scope.attrs" :style="scope.style" :class="['wk-snackbar-host', `wk-snackbar-host--${position}`]">
      <div
        v-for="region in regions"
        :key="region.politeness"
        :role="region.role"
        :aria-live="region.politeness"
        aria-atomic="true"
        class="wk-snackbar-host__region"
      >
        <Transition name="wk-snackbar">
          <div
            v-if="current && current.politeness === region.politeness"
            :key="current.id"
            :ref="(r) => (el = r as HTMLElement | null)"
            :class="[
              'wk-snackbar',
              {
                'wk-snackbar--error': region.politeness === 'assertive',
                'wk-snackbar--dragging': dragging,
                'wk-snackbar--multiline': current.message.length > 60,
              },
            ]"
            :style="style"
            @pointerenter="$event.pointerType === 'mouse' && setPaused('hover', true)"
            @pointerleave="$event.pointerType === 'mouse' && setPaused('hover', false)"
            @focusin="setPaused('focus', true)"
            @focusout="setPaused('focus', false)"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="end"
            @pointercancel="end"
          >
            <slot :toast="current" :dismiss="() => queue.dismiss(current!.id, 'close')">
              <span class="wk-snackbar__message">{{ current.message }}</span>
              <button v-if="current.action" type="button" class="wk-snackbar__action" @click="queue.action(current.id)">
                {{ current.action }}
              </button>
              <button
                v-if="current.closable"
                type="button"
                class="wk-snackbar__close"
                :aria-label="closeLabel"
                @click="queue.dismiss(current.id, 'close')"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" />
                </svg>
              </button>
            </slot>
          </div>
        </Transition>
      </div>
    </div>
  </Teleport>
</template>

<style>
@layer wavekit.components {
  .wk-snackbar-host {
    position: fixed;
    z-index: var(--wk-z-toast);
    inset-inline: 0;
    bottom: calc(16px + var(--wk-snackbar-offset, 0px) + env(safe-area-inset-bottom, 0px));
    display: grid;
    justify-items: center;
    padding-inline: 16px;
    pointer-events: none;
  }
  .wk-snackbar-host--top { top: calc(16px + env(safe-area-inset-top, 0px)); bottom: auto; }
  .wk-snackbar-host--bottom-start { justify-items: start; }
  .wk-snackbar-host--bottom-end { justify-items: end; }
  .wk-snackbar-host__region { grid-area: 1 / 1; display: contents; }
  .wk-snackbar {
    grid-area: 1 / 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    inline-size: 100%;
    max-inline-size: 600px;
    min-block-size: 48px;
    padding: 4px 8px 4px 16px;
    border-radius: var(--wk-radius-xs);
    background-color: var(--wk-color-inverse-surface);
    color: var(--wk-color-inverse-on-surface);
    box-shadow: var(--wk-elevation-3);
    font-family: var(--wk-font-sans);
    font-size: var(--wk-type-body-md-size);
    line-height: var(--wk-type-body-md-line-height);
    pointer-events: auto;
    touch-action: pan-y;
    user-select: none;
    transform: translate3d(var(--_x, 0), 0, 0);
    opacity: var(--_o, 1);
    transition:
      transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (min-width: 600px) { .wk-snackbar { inline-size: auto; min-inline-size: 344px; } }
  .wk-snackbar--dragging { transition: none; cursor: grabbing; }
  .wk-snackbar--multiline { align-items: flex-end; flex-wrap: wrap; padding-block: 12px 4px; }
  .wk-snackbar--multiline .wk-snackbar__message { flex-basis: 100%; padding-block-end: 4px; }
  .wk-snackbar--error { border-inline-start: 4px solid var(--wk-color-error); }
  .wk-snackbar__message { flex: 1; padding-block: 10px; padding-inline-end: 8px; }
  .wk-snackbar__action, .wk-snackbar__close {
    position: relative;
    flex: none;
    min-block-size: 40px;
    border: 0;
    border-radius: var(--wk-radius-full);
    background: transparent;
    color: var(--wk-color-inverse-primary);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .wk-snackbar--multiline .wk-snackbar__action { margin-inline-start: auto; }
  .wk-snackbar__action { padding-inline: 12px; }
  .wk-snackbar__close { display: grid; place-items: center; inline-size: 40px; padding: 0; color: inherit; }
  .wk-snackbar__close svg { inline-size: 20px; block-size: 20px; }
  .wk-snackbar__action::before, .wk-snackbar__close::before {
    content: ''; position: absolute; inset: 0; border-radius: inherit; background: currentColor; opacity: 0;
    transition: opacity var(--wk-spring-fast-effects-duration) var(--wk-spring-fast-effects);
  }
  @media (hover: hover) { .wk-snackbar__action:hover::before, .wk-snackbar__close:hover::before { opacity: var(--wk-state-hover); } }
  .wk-snackbar__action:active::before, .wk-snackbar__close:active::before { opacity: var(--wk-state-pressed); }
  .wk-snackbar__action:focus-visible, .wk-snackbar__close:focus-visible { outline: var(--wk-focus-ring-width) solid var(--wk-focus-ring-color); outline-offset: 2px; }

  .wk-snackbar-enter-from { opacity: 0; transform: translate3d(0, 24px, 0) scale(0.96); }
  .wk-snackbar-enter-active {
    transition:
      transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial),
      opacity var(--wk-spring-default-effects-duration) var(--wk-spring-default-effects);
  }
  .wk-snackbar-leave-active {
    transition:
      transform var(--wk-duration-short4) var(--wk-ease-emphasized-accelerate),
      opacity var(--wk-duration-short4) linear;
  }
  .wk-snackbar-leave-to { opacity: 0; transform: translate3d(var(--_exit-x), 8px, 0); }
  .wk-snackbar-host--top .wk-snackbar-enter-from { transform: translate3d(0, -24px, 0) scale(0.96); }
  @media (prefers-reduced-motion: reduce) {
    .wk-snackbar-enter-from, .wk-snackbar-leave-to { transform: none; }
  }
  [data-wk-reduced-motion='true'] .wk-snackbar-enter-from,
  [data-wk-reduced-motion='true'] .wk-snackbar-leave-to { transform: none; }
}
</style>
