import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { useSnackbar } from '../../composables/useSnackbar.ts'
import WButton from '../WButton/WButton.vue'
import { ref } from 'vue'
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
  parameters: { docs: { description: { story: '`WSnackbarQueue`: the `v-model` array is an inbox — it empties as messages are taken in. The log shows the `dismiss` / `action` events.' } } },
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
