<script setup lang="ts">
/**
 * WBanner — a prominent, persistent message at the top of a screen or section (below the top app
 * bar), with one or two actions. Non-modal: the page stays usable, and the banner stays until the
 * user acts on it. Show one banner at a time.
 *
 *  - Layout, without measuring: short text keeps the actions on its line, at the end (the
 *    single-line banner). When text and actions do not fit side by side, the actions move below,
 *    aligned to the end. `stacked` always puts them below.
 *  - `icon` slot (drawn in a 40 px circle) or `media` slot (e.g. a WAvatar), `text` or the default
 *    slot, and an `actions` slot that receives `close`, so "Dismiss" needs no extra wiring.
 *  - Opening and closing push the content below (a height reveal); under reduced motion it only
 *    fades.
 *  - The message (not the buttons) is a live region: `role="status"` by default; `alert` for
 *    urgent problems; `none` for banners present at page load. A live region inserted together with
 *    its text is often not announced, so a banner that opens (or mounts) after the page has loaded
 *    first shows its message in an `aria-hidden` copy and swaps in the live copy a moment later:
 *    the same text in the same place, so nothing moves, but screen readers hear it. Server-rendered
 *    (hydrated) banners keep their text as it is: present at page load, nothing to announce.
 *  - `color`: `surface` (default) or a container colour for emphasis. `sticky` keeps it at the top
 *    while the page scrolls under it.
 *  - Closing while the focus is inside moves the focus on (to the next control) first.
 */
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { rescueFocus } from '../../utils/focus.ts'

defineOptions({ name: 'WBanner' })

const props = withDefaults(
  defineProps<{
    text?: string
    color?: 'surface' | 'primary' | 'secondary' | 'tertiary' | 'error'
    /** Always put the actions below the text. */
    stacked?: boolean
    /** Stay at the top of the scroll container while the content scrolls under it. */
    sticky?: boolean
    /** Live-region role of the message. */
    role?: 'status' | 'alert' | 'none'
  }>(),
  { text: undefined, color: 'surface', role: 'status' },
)
const open = defineModel<boolean>('open', { default: true })
const emit = defineEmits<{ close: [] }>()
defineSlots<{
  default?: () => unknown
  icon?: () => unknown
  media?: () => unknown
  actions?: (props: { close: () => void }) => unknown
}>()

const liveRole = computed(() => (props.role === 'none' ? undefined : props.role))
const root = ref<HTMLElement | null>(null)

/** Long enough for assistive technology to register the (empty) live region before the text arrives. */
const ANNOUNCE_DELAY = 150
// While true the message renders in an aria-hidden copy; the live copy replaces it after the delay.
// Rendering starts live everywhere (the server never runs onMounted); a client mount swaps in the
// quiet copy before the first paint. Hydrating server HTML (the component's vnode already has its
// element) keeps the text as rendered: it was there at page load, nothing to announce.
const quiet = ref(false)
const hydrating = !!getCurrentInstance()?.vnode.el
let announceTimer: ReturnType<typeof setTimeout> | undefined
function announceSoon() {
  quiet.value = true
  clearTimeout(announceTimer)
  announceTimer = setTimeout(() => (quiet.value = false), ANNOUNCE_DELAY)
}
onMounted(() => {
  if (!hydrating && open.value && props.role !== 'none') announceSoon()
})
onBeforeUnmount(() => clearTimeout(announceTimer))

// A `pre` watcher runs before the element is (re)rendered: closing can still move the focus on,
// opening renders the quiet copy first.
watch(open, (isOpen) => {
  if (!isOpen) {
    rescueFocus(root.value)
    return
  }
  if (props.role !== 'none') announceSoon()
})
function close() {
  if (!open.value) return
  open.value = false
  emit('close')
}
defineExpose({ close })
</script>

<template>
  <Transition name="wk-banner">
    <div v-if="open" ref="root" :class="['wk-banner', `wk-banner--${color}`, { 'wk-banner--stacked': stacked, 'wk-banner--sticky': sticky }]">
      <div class="wk-banner__clip">
        <div class="wk-banner__inner">
          <div class="wk-banner__body">
            <span v-if="$slots.icon" class="wk-banner__icon" aria-hidden="true"><slot name="icon" /></span>
            <span v-else-if="$slots.media" class="wk-banner__media"><slot name="media" /></span>
            <div class="wk-banner__text" :role="liveRole">
              <div v-if="quiet" key="quiet" aria-hidden="true"><slot>{{ text }}</slot></div>
              <div v-else key="live"><slot>{{ text }}</slot></div>
            </div>
          </div>
          <div v-if="$slots.actions" class="wk-banner__actions"><slot name="actions" :close="close" /></div>
        </div>
      </div>
    </div>
  </Transition>
</template>
