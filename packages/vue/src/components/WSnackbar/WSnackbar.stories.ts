import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { useSnackbar } from '../../composables/useSnackbar.ts'
import WButton from '../WButton/WButton.vue'
import { ref } from 'vue'
import WSnackbar from './WSnackbar.vue'
import WSnackbarHost from './WSnackbarHost.vue'
import WSnackbarQueue from './WSnackbarQueue.vue'

const meta = {
  title: 'Components/Snackbar',
  component: WSnackbarHost,
  args: { position: 'bottom' },
  argTypes: { position: { control: 'inline-radio', options: ['bottom', 'bottom-start', 'bottom-end', 'top'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Place `<WSnackbarHost />` once; call `useSnackbar().show(...)` anywhere. One message at a time (FIFO), duplicates merge, errors can jump the queue. The timer **pauses** on hover, focus, touch and when the tab is hidden. **Swipe sideways** to dismiss — velocity-aware, exits in the swipe direction. Messages are inserted into permanent live regions (`status` / `alert`) so screen readers reliably announce them.\n\n**Declarative**: `<WSnackbarQueue v-model="messages" />` — push strings or message objects into the array; they are taken out and shown one at a time by the component\'s own queue (`dismiss` / `action` events report each outcome).',
      },
    },
  },
} satisfies Meta<typeof WSnackbarHost>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSnackbarHost, WButton },
    setup() {
      const s = useSnackbar()
      let n = 0
      return {
        args,
        simple: () => s.show(`Message archived (${++n})`),
        undo: () => s.show({ message: 'Photo deleted', action: 'Undo', onAction: () => s.show('Photo restored') }),
        long: () => s.show({ message: 'Your changes were saved, but the preview could not be generated because the file is too large for the current plan.', action: 'Upgrade' }),
        persistent: () => s.show({ message: 'You are offline. Changes will sync when you reconnect.', duration: 0 }),
        error: () => s.show({ message: 'Upload failed', action: 'Retry', politeness: 'assertive', urgent: true }),
      }
    },
    template: `<div class="sb-row" style="flex-wrap: wrap; gap: 8px">
      <WButton variant="tonal" @click="simple">Simple</WButton>
      <WButton variant="tonal" @click="undo">With action</WButton>
      <WButton variant="tonal" @click="long">Long text</WButton>
      <WButton variant="tonal" @click="persistent">Persistent</WButton>
      <WButton variant="filled" @click="error">Urgent error</WButton>
      <WSnackbarHost v-bind="args" />
    </div>`,
  }),
}

export const DeclarativeQueue: Story = {
  parameters: { docs: { description: { story: '`WSnackbarQueue`: the `v-model` array is an inbox — it empties as messages are taken in. Up to `totalVisible` (3) show at once, stacked `gap` px apart with the newest nearest the edge; the rest wait their turn (nothing is ever replaced). Swipe or close any one and the others glide into place. `:total-visible="1"` gives the classic one-at-a-time M3 behaviour. The log shows the `dismiss` / `action` events.' } } },
  render: (args) => ({
    components: { WSnackbarQueue, WButton },
    setup() {
      const messages = ref<Array<string | { message: string; action?: string }>>([])
      const log = ref<string[]>([])
      let n = 0
      return {
        args,
        messages,
        log,
        one: () => messages.value.push(`Saved draft ${++n}`),
        burst: () => messages.value.push('Uploading 3 files…', { message: '2 files uploaded', action: 'View' }, '1 file skipped (too large)'),
        onDismiss: (t: { message: string }, r: string) => log.value.unshift(`${t.message} — ${r}`),
        onAction: (t: { message: string }) => log.value.unshift(`${t.message} — action`),
      }
    },
    template: `<div style="display: grid; gap: 12px; justify-items: start">
      <div class="sb-row" style="flex-wrap: wrap; gap: 8px">
        <WButton variant="tonal" @click="one">Push one</WButton>
        <WButton variant="tonal" @click="burst">Push three</WButton>
      </div>
      <code>messages = {{ JSON.stringify(messages) }}</code>
      <ol style="margin: 0; padding-inline-start: 20px; font: var(--wk-type-body-sm-size) var(--wk-font-sans)"><li v-for="(l, i) in log" :key="i">{{ l }}</li></ol>
      <WSnackbarQueue v-model="messages" :position="args.position" @dismiss="onDismiss" @action="onAction" />
    </div>`,
  }),
}

export const SimpleVModel: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '`WSnackbar`: one snackbar, opened with `v-model` (no host or composable needed) — it sets it back to `false` when it closes. `mode="instant"` (default) replaces whatever is on screen (`dismiss` reason `replaced`); `mode="queue"` waits its turn. It shares the slot with `useSnackbar()` messages, so they never overlap.',
      },
    },
  },
  render: () => ({
    components: { WSnackbar, WButton },
    setup: () => ({ saved: ref(false), deleted: ref(false), queued: ref(false), log: ref<string[]>([]) }),
    template: `<div style="display: grid; gap: 12px; justify-items: start">
      <div class="sb-row" style="gap: 8px">
        <WButton variant="tonal" @click="saved = true">Save (instant)</WButton>
        <WButton variant="tonal" @click="deleted = true">Delete (instant, with Undo)</WButton>
        <WButton variant="outlined" @click="queued = true">Sync (queued)</WButton>
      </div>
      <code>saved = {{ saved }} · deleted = {{ deleted }} · queued = {{ queued }}</code>
      <ol style="margin: 0; padding-inline-start: 20px; font: var(--wk-type-body-sm-size) var(--wk-font-sans)"><li v-for="(l, i) in log" :key="i">{{ l }}</li></ol>
      <WSnackbar v-model="saved" text="Changes saved" @dismiss="(r) => log.unshift('saved — ' + r)" />
      <WSnackbar v-model="deleted" text="Photo deleted" action="Undo" @action="log.unshift('deleted — undo')" @dismiss="(r) => log.unshift('deleted — ' + r)" />
      <WSnackbar v-model="queued" mode="queue" text="Sync finished" @dismiss="(r) => log.unshift('sync — ' + r)" />
    </div>`,
  }),
}


const glassMessages = () => [
  { message: 'Photo saved to Library', closable: false },
  { message: 'Message archived', action: 'Undo' },
  { message: 'Upload failed: check your connection', action: 'Retry', politeness: 'assertive' as const },
  { message: 'Your changes were synced to every device signed in to this account.', action: 'Details' },
]

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): each message is a capsule of regular glass in
 * place of the inverse surface (24 px corners; its 40 px buttons, 4 px in, are concentric).
 * Assertive messages are tinted with the error container. A floating layer: it follows the
 * site-wide setting wherever it is declared. It fades and swipes through its content and glass,
 * never as a whole, so it refracts from the first frame to the last. Here the stack is rendered in
 * place (`teleport` off) over the photo.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WSnackbarQueue, WButton },
    setup: () => {
      const messages = ref(glassMessages())
      return { args, messages, again: () => (messages.value = glassMessages()) }
    },
    template: `<section aria-label="Glass snackbars" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']" style="contain: layout; box-sizing: border-box; inline-size: min(640px, var(--sb-avail, 100vw)); min-block-size: 500px; align-items: start">
      <WButton variant="tonal" :glass="args.glass" @click="again">Show them again</WButton>
      <WSnackbarQueue v-model="messages" :glass="args.glass" :position="args.position" :teleport="false" :total-visible="4" :duration="0" :action-duration="0" />
    </section>`,
  }),
}

/** Dark glass: white text, the action lightened; the error tint mixed into the dark wash. */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }
