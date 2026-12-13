<script setup lang="ts">
/**
 * WSnackbar — the simple snackbar: `v-model` opens it, it closes itself.
 *
 * ```vue
 * <WSnackbar v-model="saved" text="Draft saved" action="Undo" @action="undo" />
 * ```
 *
 * Two modes for when another snackbar is already on screen:
 *  - `instant` (default): it shows the moment it opens, and the snackbar on screen makes way
 *    (that one closes with reason `replaced`).
 *  - `queue`: it waits until the snackbar on screen has gone (first come, first served).
 *
 * It takes its turn in the app's snackbar queue — the one `useSnackbar()` and `WSnackbarHost` use
 * (or `queue`) — so it never overlaps their messages or another WSnackbar, and it renders itself:
 * no host is needed (a host on the same queue leaves it alone). Timing, pausing (hover, focus,
 * touch, hidden tab), swipe to dismiss and the persistent live regions are the host's.
 *
 * It closes (v-model → `false`) on timeout, action, close button, swipe or replacement, and
 * `dismiss` says which. Setting v-model to `false` closes it, or takes it out of the line while it
 * waits (no `dismiss` then: that was your decision). `text` / `action` update live while shown;
 * `duration`, `closable`, `politeness` and `mode` are read when it opens.
 *
 * `glass` (or the site-wide setting): a capsule of Liquid Glass (WSnackbarHost).
 */
import type { GlassPreference, Toast, ToastDismissReason, ToastQueue } from '@wavekit/core'
import { inject, onBeforeUnmount, onMounted, useId, watch } from 'vue'
import { getGlobalSnackbarQueue, SNACKBAR_KEY } from '../../composables/useSnackbar.ts'
import WSnackbarHost from './WSnackbarHost.vue'

defineOptions({ name: 'WSnackbar' })

const props = withDefaults(
  defineProps<{
    /** The message (or use the default slot). */
    text?: string
    /** Label of the single action button. */
    action?: string
    /** Auto-dismiss delay in ms; 0 = until dismissed. Default 4 s, 7 s with an action. */
    duration?: number
    /** Show a close (×) button. Default: only when it stays (`duration` 0). */
    closable?: boolean
    /** `assertive` (errors) interrupts the screen reader; `polite` (default) waits. */
    politeness?: 'polite' | 'assertive'
    /** `instant`: show now, replacing the snackbar on screen. `queue`: wait for it to go. */
    mode?: 'instant' | 'queue'
    position?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top'
    closeLabel?: string
    teleport?: string | false
    /** The queue to take turns in (default: the app's, as `useSnackbar()`). */
    queue?: ToastQueue
    /** Liquid Glass capsule: `true` (adaptive), `'light'`, `'dark'` or `false`; unset follows the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { text: '', action: undefined, duration: undefined, closable: undefined, politeness: 'polite', mode: 'instant', position: 'bottom', closeLabel: 'Dismiss', teleport: 'body', queue: undefined, glass: undefined },
)
/** Open (shown, or waiting for its turn in `queue` mode). */
const model = defineModel<boolean>({ default: false })
const emit = defineEmits<{
  /** The action button was used (the snackbar then closes with reason `action`). */
  action: []
  /** It closed by itself or by the user (not when v-model was set to `false`). */
  dismiss: [reason: ToastDismissReason]
}>()
defineSlots<{ default?: (p: { dismiss: () => void }) => unknown }>()

const queue = props.queue ?? inject(SNACKBAR_KEY, null) ?? getGlobalSnackbarQueue()
const owner = `wk-snackbar-${useId()}`
const mine = (t: Toast) => t.owner === owner
/** The id of this snackbar's message while open. */
let id: string | null = null
let alive = true

function open() {
  if (id !== null) return
  const self: string = queue.show({
    message: props.text,
    action: props.action,
    duration: props.duration,
    closable: props.closable,
    politeness: props.politeness,
    urgent: props.mode === 'instant',
    owner,
    onAction: () => alive && emit('action'),
    onDismiss: (reason) => {
      if (id !== self) return // closed through v-model: already let go
      id = null
      if (!alive) return
      model.value = false
      emit('dismiss', reason)
    },
  })
  id = self
}
function close() {
  if (id === null) return
  const self = id
  id = null
  queue.dismiss(self, 'programmatic')
}

watch(model, (on) => (on ? open() : close()))
// Client only: a server render has no timers and no screen to show it on.
onMounted(() => model.value && open())
onBeforeUnmount(() => {
  alive = false
  close()
})

defineExpose({
  /** Close it now (reason `programmatic`). */
  dismiss: () => id !== null && queue.dismiss(id, 'programmatic'),
})
</script>

<template>
  <WSnackbarHost :queue="queue" :include="mine" :position="position" :close-label="closeLabel" :teleport="teleport" :glass="glass">
    <template #default="{ toast, dismiss }">
      <span class="wk-snackbar__message"><slot :dismiss="dismiss">{{ text }}</slot></span>
      <button v-if="action" type="button" class="wk-snackbar__action" @click="queue.action(toast.id)">{{ action }}</button>
      <button v-if="toast.closable" type="button" class="wk-snackbar__close" :aria-label="closeLabel" @click="dismiss()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" />
        </svg>
      </button>
    </template>
  </WSnackbarHost>
</template>
