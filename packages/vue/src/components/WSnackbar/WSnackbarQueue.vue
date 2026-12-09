<script setup lang="ts">
/**
 * WSnackbarQueue — declarative snackbars: push messages into a `v-model` array and they are
 * shown one at a time.
 *
 * ```vue
 * <WSnackbarQueue v-model="messages" />
 * messages.value.push('Saved')
 * messages.value.push({ message: 'Deleted 3 items', action: 'Undo', onAction: restore })
 * ```
 *
 *  - The array is an inbox: items are taken out as soon as they arrive (the model goes back to
 *    `[]`) and wait in this component's own queue, so the same text can be pushed again later.
 *  - Same behaviour as `useSnackbar()` + `WSnackbarHost` (one at a time, FIFO, de-duplication,
 *    `urgent`, timers that pause on hover / focus / touch / hidden tab, swipe to dismiss,
 *    persistent live regions) — but scoped to this component instead of the app-wide queue.
 *  - `duration`, `actionDuration` and `maxQueue` are read once, when the component is created.
 *  - `dismiss` / `action` events report every message's outcome; the default slot replaces the
 *    message content (`{ toast, dismiss }`). Unmounting drops whatever is still waiting.
 */
import { createToastQueue, type Toast, type ToastDismissReason, type ToastOptions } from '@wavekit/core'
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
    /** Default for messages that don't set `closable`. */
    closable?: boolean
    position?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top'
    closeLabel?: string
    teleport?: string | false
  }>(),
  { duration: 4000, actionDuration: 7000, maxQueue: 10, closable: undefined, position: 'bottom', closeLabel: 'Dismiss', teleport: 'body' },
)
const model = defineModel<Array<string | ToastOptions>>({ default: () => [] })
const emit = defineEmits<{
  /** A message left the screen (or was dropped on unmount). */
  dismiss: [toast: Toast, reason: ToastDismissReason]
  /** The action button of a message was used. */
  action: [toast: Toast]
}>()
defineSlots<{ default?: (p: { toast: Toast; dismiss: () => void }) => unknown }>()

const queue = createToastQueue({ duration: props.duration, actionDuration: props.actionDuration, maxQueue: props.maxQueue })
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
  self = [queue.current, ...queue.pending].find((t) => t?.id === id) ?? null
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
  /** Dismiss the visible message (`reason` defaults to `programmatic`). */
  dismiss: (reason?: ToastDismissReason) => queue.current && queue.dismiss(queue.current.id, reason),
  /** Drop the visible message and everything waiting. */
  clear: () => queue.clear(),
  /** The underlying queue (`show`, `pending`, `paused`…). */
  queue,
})
</script>

<template>
  <WSnackbarHost :queue="queue" :position="position" :close-label="closeLabel" :teleport="teleport">
    <template v-if="$slots.default" #default="p">
      <slot v-bind="p" />
    </template>
  </WSnackbarHost>
</template>
