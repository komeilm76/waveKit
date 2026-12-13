<script setup lang="ts">
/**
 * WSnackbarHost — renders the snackbar queue (place once, near the app root).
 *
 *  - Persistent live regions: one `role="status"` (polite) and one `role="alert"`
 *    (assertive) are always in the DOM, and messages are inserted *into* them. Screen
 *    readers ignore live regions that are created together with their content.
 *  - Renders every visible message of its queue: one by default (M3), a stack when the queue
 *    allows several (`createToastQueue({ maxVisible })`, WSnackbarQueue's `totalVisible`). Newest
 *    nearest the screen edge, `gap` px apart; the others glide to their new place when one goes.
 *  - Timer pauses on hover, keyboard focus, touch, and while the tab is hidden (named queue
 *    holds: a message promoted while the tab is hidden waits; a message that goes away releases the
 *    hover / focus / drag holds it had — no pointerleave / focusout fires for removed nodes;
 *    unmounting releases all of them).
 *  - Swipe horizontally to dismiss (touch / pen / mouse drag), with velocity-aware release,
 *    and the exit continues in the swipe direction. Without a swipe it leaves downward.
 *  - Bottom-centre; full-width with margins on compact windows. `--wk-snackbar-offset`
 *    lifts it above a bottom navigation bar or FAB.
 *  - Never steals focus. F6 / a keyboard shortcut is not needed: the action is reachable
 *    by Tab, and the message stays while focused.
 *  - `include` picks the messages it renders; by default all but the ones a `WSnackbar` renders
 *    itself (they share the slot, so the two never overlap).
 *  - **Liquid Glass** (`glass`, or the site-wide setting): each message is a capsule of regular glass
 *    (adaptive, or `'dark'` with white text) in place of the inverse surface; assertive messages are
 *    tinted with the error container. A floating layer: it follows the site-wide setting wherever
 *    it is declared. It fades through its content and glass, never as a whole (no refraction lost).
 */
import { createDragSession, getDirection, shouldDismiss, type GlassPreference, type Toast, type ToastQueue } from '@wavekit/core'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef, useId } from 'vue'
import { getGlobalSnackbarQueue, SNACKBAR_KEY } from '../../composables/useSnackbar.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'
import { useThemeScope } from '../../composables/useThemeScope.ts'
import { useClientTeleport } from '../../composables/useClientTeleport.ts'
import { useGlass } from '../../composables/useGlass.ts'
import WGlass from '../WGlass/WGlass.vue'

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
    /** Space between stacked messages, px. */
    gap?: number
    /** Which messages this host renders (default: every one not owned by a `WSnackbar`). */
    include?: (toast: Toast) => boolean
    /** Liquid Glass messages: `true` (adaptive), `'light'`, `'dark'` or `false`; unset follows the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { position: 'bottom', closeLabel: 'Dismiss', teleport: 'body', queue: undefined, gap: 8, include: undefined, glass: undefined },
)
defineSlots<{ default?: (p: { toast: Toast; dismiss: () => void }) => unknown }>()

const queue = props.queue ?? getGlobalSnackbarQueue()
provide(SNACKBAR_KEY, queue)
const scope = useThemeScope()
const reduced = useReducedMotion()
/** A floating layer: above whatever it was declared in, so it follows the site-wide setting. */
const glassTint = useGlass(() => props.glass, { layer: true })

const all = shallowRef<readonly Toast[]>(queue.visible)
const items = computed(() => all.value.filter(props.include ?? ((t) => !t.owner)))
/** Several at once: each new message is announced on its own (not the whole region again). */
const stacked = queue.maxVisible > 1
/* Teleported to <body>: keep the writing direction of the place the host is declared in (the
 * Teleport leaves its anchor there). Read again whenever a message appears, like WDialog does on open. */
const instance = getCurrentInstance()
const dir = ref<'ltr' | 'rtl'>()
function readDir() {
  const anchor = instance?.subTree.el as Node | null | undefined
  if (anchor?.parentElement) dir.value = getDirection(anchor.parentElement)
}
const stop = queue.subscribe(() => {
  const before = items.value.length
  snapshot()
  all.value = queue.visible
  if (items.value.length > before) readDir()
  const ids = new Set(items.value.map((t) => t.id))
  // A message that went away releases the holds it had (its element fires no leave events).
  for (const h of ['hover', 'focus', 'drag'] as const) if (holders[h] !== null && !ids.has(holders[h]!)) setHold(h, null)
  if (drag.id !== null && !ids.has(drag.id)) Object.assign(drag, { id: null, x: 0 })
  void nextTick(glide)
})

/* pausing — named holds, so repeated / missing events can't unbalance the queue */
type Hold = 'hover' | 'focus' | 'drag' | 'hidden'
/** Which message holds each kind (`hidden` belongs to the page: any non-null id). */
const holders: Record<Hold, string | null> = { hover: null, focus: null, drag: null, hidden: null }
// Scoped per host, so two hosts on one shared queue can't release each other's holds.
const holdPrefix = `${useId()}:`
function setHold(h: Hold, id: string | null) {
  const was = holders[h]
  holders[h] = id
  if (was === null && id !== null) queue.pause(holdPrefix + h)
  else if (was !== null && id === null) queue.resume(holdPrefix + h)
}
function release(h: Hold, id: string) {
  if (holders[h] === id) setHold(h, null)
}
function onVisibility() {
  setHold('hidden', document.hidden ? 'page' : null)
}
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility)
  onVisibility()
  void nextTick(readDir) // the Teleport mounts once `teleportReady`
})
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', onVisibility)
  for (const h of ['hover', 'focus', 'drag', 'hidden'] as const) setHold(h, null)
})

/* swipe to dismiss — one message at a time */
const drag = reactive<{ id: string | null; x: number; w: number; dragging: boolean }>({ id: null, x: 0, w: 320, dragging: false })
const session = createDragSession({ axis: 'x' })

function onPointerDown(e: PointerEvent, t: Toast) {
  if (e.button > 0 || (e.target as HTMLElement).closest('button, a') || session.active) return
  if (session.start(e)) {
    Object.assign(drag, { id: t.id, x: 0, w: (e.currentTarget as HTMLElement).offsetWidth || 320 })
    setHold('drag', t.id)
  }
}
function onPointerMove(e: PointerEvent, t: Toast) {
  if (drag.id !== t.id) return
  const m = session.move(e)
  if (!m) return
  if (m.phase === 'rejected') return cancel(e, t) // vertical: not a dismiss gesture
  if (m.phase !== 'dragging') return
  if (m.started) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  drag.dragging = true
  drag.x = m.delta
}
/** pointercancel / lostpointercapture: the gesture was taken away (scroll takeover, capture lost) —
 * snap back and never commit. lostpointercapture also follows every pointerup, when this is a no-op. */
function cancel(e: PointerEvent, t: Toast) {
  if (drag.id !== t.id || !session.active) return
  session.cancel(e)
  if (session.active) return // another pointer's event
  release('drag', t.id)
  Object.assign(drag, { id: null, x: 0, dragging: false })
}
function end(e: PointerEvent, t: Toast) {
  if (drag.id !== t.id || !session.active) return
  const release_ = session.end(e)
  if (session.active) return // another pointer's event
  release('drag', t.id)
  const el = e.currentTarget as HTMLElement
  const x = drag.x
  Object.assign(drag, { id: null, x: 0, dragging: false })
  if (!release_) return
  const width = el.offsetWidth || 320
  if (shouldDismiss(release_.delta, width, release_.velocity, { distanceRatio: 0.35 })) {
    // The element leaves without being patched again: hand it the exit (from where the finger let
    // go, onwards in the swipe direction) directly.
    el.classList.remove('wk-snackbar--dragging')
    el.style.setProperty('--_x', `${x}px`)
    el.style.setProperty('--_exit-x', `${Math.sign(x) * 110}%`)
    queue.dismiss(t.id, 'swipe')
  }
}

function itemStyle(t: Toast, i: number) {
  const s: Record<string, string> = { order: String(i) }
  if (drag.id === t.id && drag.dragging) {
    s['--_x'] = `${drag.x}px`
    // Fade as it travels so the "this will go away" outcome is visible before release.
    s['--_o'] = String(Math.max(0.2, 1 - Math.abs(drag.x) / drag.w))
  }
  return s
}

/* stack motion: a leaving message keeps its place (out of flow) while the others glide (FLIP) */
const hostEl = ref<HTMLElement | null>(null)
let rects = new Map<string, number>()
function liveItems(): HTMLElement[] {
  return [...(hostEl.value?.querySelectorAll<HTMLElement>('.wk-snackbar[data-toast]:not(.wk-snackbar-leave-active)') ?? [])]
}
function snapshot() {
  rects = new Map(liveItems().map((el) => [el.dataset.toast!, el.getBoundingClientRect().top]))
}
function glide() {
  if (reduced.value) return
  for (const el of liveItems()) {
    const before = rects.get(el.dataset.toast!)
    if (before === undefined || typeof el.animate !== 'function') continue
    const dy = before - el.getBoundingClientRect().top
    if (Math.abs(dy) < 0.5) continue
    const cs = getComputedStyle(el)
    const duration = parseFloat(cs.getPropertyValue('--wk-spring-default-spatial-duration')) || 500
    const easing = cs.getPropertyValue('--wk-spring-default-spatial').trim() || 'ease'
    el.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration, easing })
  }
  rects.clear()
}
/** Pin the leaving message where it is, out of the flow, so the rest can close the gap. It is
 * measured from the edge the host is anchored to, which stays put while the stack shrinks. */
function pin(node: Element) {
  const el = node as HTMLElement
  const host = hostEl.value
  if (!host) return
  const r = el.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  const block = props.position === 'top' ? { top: `${r.top - h.top}px` } : { bottom: `${h.bottom - r.bottom}px` }
  Object.assign(el.style, { position: 'absolute', ...block, left: `${r.left - h.left}px`, width: `${r.width}px`, margin: '0' })
}
/** Each region's messages, with their place in the whole stack (oldest first). */
const byRegion = computed(() => {
  const out: Record<'polite' | 'assertive', Array<{ t: Toast; i: number }>> = { polite: [], assertive: [] }
  items.value.forEach((t, i) => out[t.politeness].push({ t, i }))
  return out
})

const regions = [
  { role: 'status', politeness: 'polite' },
  { role: 'alert', politeness: 'assertive' },
] as const
</script>

<template>
  <Teleport v-if="teleportReady" :to="teleport || 'body'" :disabled="teleport === false">
    <div
      ref="hostEl"
      v-bind="scope.attrs"
      :dir="dir"
      :style="[scope.style, { '--_gap': `${gap}px` }]"
      :class="['wk-snackbar-host', `wk-snackbar-host--${position}`]"
    >
      <div
        v-for="region in regions"
        :key="region.politeness"
        :role="region.role"
        :aria-live="region.politeness"
        :aria-atomic="stacked ? 'false' : 'true'"
        class="wk-snackbar-host__region"
      >
        <TransitionGroup name="wk-snackbar" @before-leave="pin">
            <div
              v-for="{ t, i } in byRegion[region.politeness]"
              :key="t.id"
              :data-toast="t.id"
              :class="[
                'wk-snackbar',
                {
                  'wk-snackbar--error': region.politeness === 'assertive',
                  'wk-snackbar--dragging': drag.id === t.id && drag.dragging,
                  'wk-snackbar--multiline': t.message.length > 60,
                  'wk-snackbar--glass': glassTint,
                  'wk-snackbar--glass-dark': glassTint === 'dark',
                },
              ]"
              :style="itemStyle(t, i)"
              @pointerenter="$event.pointerType === 'mouse' && setHold('hover', t.id)"
              @pointerleave="$event.pointerType === 'mouse' && release('hover', t.id)"
              @focusin="setHold('focus', t.id)"
              @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node | null) && release('focus', t.id)"
              @pointerdown="onPointerDown($event, t)"
              @pointermove="onPointerMove($event, t)"
              @pointerup="end($event, t)"
              @pointercancel="cancel($event, t)"
              @lostpointercapture.self="cancel($event, t)"
            >
              <WGlass
                v-if="glassTint"
                class="wk-glass-layer wk-glass-layer--regular"
                radius="auto"
                :bezel="14"
                :thickness="21"
                :blur="2"
                :specular="0.5"
                :tint="glassTint"
              />
              <slot :toast="t" :dismiss="() => queue.dismiss(t.id, 'close')">
                <span class="wk-snackbar__message">{{ t.message }}</span>
                <button v-if="t.action" type="button" class="wk-snackbar__action" @click="queue.action(t.id)">
                  {{ t.action }}
                </button>
                <button
                  v-if="t.closable"
                  type="button"
                  class="wk-snackbar__close"
                  :aria-label="closeLabel"
                  @click="queue.dismiss(t.id, 'close')"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" />
                  </svg>
                </button>
              </slot>
            </div>
        </TransitionGroup>
      </div>
    </div>
  </Teleport>
</template>
