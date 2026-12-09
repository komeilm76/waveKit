<script setup lang="ts">
/**
 * WSnackbarHost — renders the snackbar queue (place once, near the app root).
 *
 *  - Persistent live regions: one `role="status"` (polite) and one `role="alert"`
 *    (assertive) are always in the DOM, and messages are inserted *into* them. Screen
 *    readers ignore live regions that are created together with their content.
 *  - Timer pauses on hover, keyboard focus, touch, and while the tab is hidden (named queue
 *    holds: a message promoted while the tab is hidden waits; replacing the message releases the
 *    hover / focus holds of the element that went away; unmounting releases all of them).
 *  - Swipe horizontally to dismiss (touch / pen / mouse drag), with velocity-aware release,
 *    and the exit continues in the swipe direction. Without a swipe it leaves downward.
 *  - Bottom-centre; full-width with margins on compact windows. `--wk-snackbar-offset`
 *    lifts it above a bottom navigation bar or FAB.
 *  - Never steals focus. F6 / a keyboard shortcut is not needed: the action is reachable
 *    by Tab, and the message stays while focused.
 */
import { createDragSession, shouldDismiss, type Toast, type ToastQueue } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, provide, ref, shallowRef, useId } from 'vue'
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
  // The previous element is gone (no pointerleave / focusout fires for removed nodes): release its
  // holds, or the next message would ignore hover / focus — or never time out.
  if (t?.id !== current.value?.id) for (const h of ['hover', 'focus', 'drag'] as const) setHold(h, false)
  current.value = t
  dragX.value = 0
  exitDir.value = 0
})

/* pausing — named holds, so repeated / missing events can't unbalance the queue */
const HOLDS = ['hover', 'focus', 'drag', 'hidden'] as const
type Hold = (typeof HOLDS)[number]
const held = new Set<Hold>()
// Scoped per host, so two hosts on one shared queue can't release each other's holds.
const holdPrefix = `${useId()}:`
function setHold(h: Hold, on: boolean) {
  if (on === held.has(h)) return
  if (on) held.add(h), queue.pause(holdPrefix + h)
  else held.delete(h), queue.resume(holdPrefix + h)
}
function onVisibility() {
  setHold('hidden', document.hidden)
}
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility)
  onVisibility()
})
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', onVisibility)
  for (const h of HOLDS) setHold(h, false)
})

/* swipe to dismiss */
const dragX = ref(0)
const exitDir = ref(0)
const dragging = ref(false)
const el = ref<HTMLElement | null>(null)
const drag = createDragSession({ axis: 'x' })

function onPointerDown(e: PointerEvent) {
  if (e.button > 0 || (e.target as HTMLElement).closest('button, a')) return
  if (drag.start(e)) setHold('drag', true)
}
function onPointerMove(e: PointerEvent) {
  const m = drag.move(e)
  if (!m) return
  if (m.phase === 'rejected') return cancel(e) // vertical: not a dismiss gesture
  if (m.phase !== 'dragging') return
  if (m.started) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  dragging.value = true
  dragX.value = m.delta
}
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function cancel(e: PointerEvent) {
  if (!drag.active) return
  drag.cancel(e)
  if (drag.active) return // another pointer's event
  setHold('drag', false)
  dragging.value = false
  dragX.value = 0
}
function end(e: PointerEvent) {
  if (!drag.active) return
  const release = drag.end(e)
  if (drag.active) return // another pointer's event
  setHold('drag', false)
  dragging.value = false
  if (!release) return
  const width = el.value?.offsetWidth || 320
  if (current.value && shouldDismiss(release.delta, width, release.velocity, { distanceRatio: 0.35 })) {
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
            @pointerenter="$event.pointerType === 'mouse' && setHold('hover', true)"
            @pointerleave="$event.pointerType === 'mouse' && setHold('hover', false)"
            @focusin="setHold('focus', true)"
            @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node | null) && setHold('focus', false)"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="end"
            @pointercancel="cancel"
            @lostpointercapture.self="cancel"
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
