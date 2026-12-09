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
import { useClientTeleport } from '../../composables/useClientTeleport.ts'

defineOptions({ name: 'WSnackbarHost' })

// Teleported content renders client-side only (see useClientTeleport: SSR hydration).
const teleportReady = useClientTeleport()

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
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function cancel() {
  if (!start) return
  start = null
  queue.resume()
  dragging.value = false
  dragX.value = 0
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
  <Teleport v-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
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
            @pointercancel="cancel"
            @lostpointercapture="cancel"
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
