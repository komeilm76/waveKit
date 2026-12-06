import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { useSnackbar } from '../../composables/useSnackbar.ts'
import WButton from '../WButton/WButton.vue'
import WSnackbarHost from './WSnackbarHost.vue'

const meta = {
  title: 'Components/Snackbar',
  component: WSnackbarHost,
  args: { position: 'bottom' },
  argTypes: { position: { control: 'inline-radio', options: ['bottom', 'bottom-start', 'bottom-end', 'top'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Place `<WSnackbarHost />` once; call `useSnackbar().show(...)` anywhere. One message at a time (FIFO), duplicates merge, errors can jump the queue. The timer **pauses** on hover, focus, touch and when the tab is hidden. **Swipe sideways** to dismiss — velocity-aware, exits in the swipe direction. Messages are inserted into permanent live regions (`status` / `alert`) so screen readers reliably announce them.',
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
