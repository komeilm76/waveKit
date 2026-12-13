<script setup lang="ts">
/**
 * WSnackbarQueue — the multi-instance snackbar (Vuetify's `v-snackbar-queue`): push messages into
 * a `v-model` array and up to `totalVisible` (3) are on screen at once, stacked `gap` px apart; the
 * rest always wait their turn — nothing is replaced or cut short to make room. When one goes, the
 * stack closes the gap and the next one comes in.
 *
 * ```vue
 * <WSnackbarQueue v-model="messages" />
 * messages.value.push('Saved')
 * messages.value.push({ message: 'Deleted 3 items', action: 'Undo', onAction: restore })
 * ```
 *
 *  - The array is an inbox: items are taken out as soon as they arrive (the model goes back to
 *    `[]`) and wait in this component's own queue, so the same text can be pushed again later.
 *  - Same behaviour as `useSnackbar()` + `WSnackbarHost` (FIFO, de-duplication, timers that pause on
 *    hover / focus / touch / hidden tab, swipe to dismiss, persistent live regions) — but scoped to
 *    this component instead of the app-wide queue. Each visible message has its own clock; a hover
 *    or focus on any of them holds them all, so the stack doesn't shift under the pointer.
 *  - `totalVisible: 1` gives one at a time (the M3 default for app-wide messages).
 *  - `duration`, `actionDuration`, `maxQueue` and `totalVisible` are read once, when the component
 *    is created.
 *  - `dismiss` / `action` events report every message's outcome; the default slot replaces the
 *    message content (`{ toast, dismiss }`). Unmounting drops whatever is still waiting.
 */
import { createToastQueue, type GlassPreference, type Toast, type ToastDismissReason, type ToastOptions } from '@wavekit/core'
import { onBeforeUnmount, watch } from 'vue'
import WSnackbarHost from './WSnackbarHost.vue'

defineOptions({ name: 'WSnackbarQueue' })

const props = withDefaults(
  defineProps<{
    /** Auto-dismiss delay (ms) of plain messages; 0 = until dismissed. Read once. */
    duration?: number
    /** Auto-dismiss delay (ms) of messages with an action. Read once. */
    actionDuration?: number
    /** Most messages kept waiting; the oldest are dropped beyond it. Read once. */
    maxQueue?: number
    /** Messages on screen at once; the rest wait. Read once. */
    totalVisible?: number
    /** Space between stacked messages, px. */
    gap?: number
    /** Default for messages that don't set `closable`. */
    closable?: boolean
    position?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top'
    closeLabel?: string
    teleport?: string | false
    /** Liquid Glass messages (`true`, `'dark'`); `false` opts out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { duration: 4000, actionDuration: 7000, maxQueue: 10, totalVisible: 3, gap: 8, closable: undefined, position: 'bottom', closeLabel: 'Dismiss', teleport: 'body', glass: undefined },
)
const model = defineModel<Array<string | ToastOptions>>({ default: () => [] })
const emit = defineEmits<{
  /** A message ended: left the screen, or was removed / dropped / cleared while waiting. Not
   *  emitted once the component is unmounting (what is left is dropped silently). */
  dismiss: [toast: Toast, reason: ToastDismissReason]
  /** The action button of a message was used. */
  action: [toast: Toast]
}>()
defineSlots<{ default?: (p: { toast: Toast; dismiss: () => void }) => unknown }>()

const queue = createToastQueue({ duration: props.duration, actionDuration: props.actionDuration, maxQueue: props.maxQueue, maxVisible: props.totalVisible })
let alive = true

function take(item: string | ToastOptions) {
  const o: ToastOptions = typeof item === 'string' ? { message: item } : item
  let self: Toast | null = null
  const id = queue.show({
    ...o,
    closable: o.closable ?? props.closable,
    onAction: () => {
      o.onAction?.()
      if (alive && self) emit('action', self)
    },
    onDismiss: (reason) => {
      o.onDismiss?.(reason)
      if (alive && self) emit('dismiss', self, reason)
    },
  })
  // The normalised toast (id, duration…) as the queue holds it. A de-duplicated push returns the
  // existing message's id; its own callbacks report that one, these are never called.
  self = [...queue.visible, ...queue.pending].find((t) => t.id === id) ?? null
}

watch(
  model,
  (list) => {
    if (!list?.length) return
    const items = list.slice()
    model.value = []
    items.forEach(take)
  },
  { immediate: true, deep: true },
)

onBeforeUnmount(() => {
  alive = false
  queue.clear()
})

defineExpose({
  /** Dismiss the oldest visible message (`reason` defaults to `programmatic`). */
  dismiss: (reason?: ToastDismissReason) => queue.current && queue.dismiss(queue.current.id, reason),
  /** Dismiss every visible message and everything waiting (reason `cleared`). */
  clear: () => queue.clear(),
  /** The underlying queue (`show`, `pending`, `paused`…). */
  queue,
})
</script>

<template>
  <WSnackbarHost :queue="queue" :gap="gap" :position="position" :close-label="closeLabel" :teleport="teleport" :glass="glass">
    <template v-if="$slots.default" #default="p">
      <slot v-bind="p" />
    </template>
  </WSnackbarHost>
</template>
