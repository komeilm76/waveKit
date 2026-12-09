import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WAlert from './WAlert.vue'

const meta = {
  title: 'Components/Alert',
  component: WAlert,
  args: { type: 'info', variant: 'tonal', title: 'Update available', text: 'A new version is ready to install.', closable: false, dense: false },
  argTypes: {
    type: { control: 'inline-radio', options: ['info', 'success', 'warning', 'error'] },
    variant: { control: 'inline-radio', options: ['tonal', 'filled', 'outlined'] },
  },
  parameters: { docs: { description: { component: 'Inline message (info, success, warning, error) in three variants. Errors and warnings are assertive (`role="alert"`), info and success are polite (`role="status"`). Closable with a 48 px button and `v-model:open`.' } } },
} satisfies Meta<typeof WAlert>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const AllTypes: Story = {
  render: () => ({
    components: { WAlert },
    template: `<div style="display: grid; gap: 12px; max-inline-size: 560px">
      <template v-for="v in ['tonal', 'filled', 'outlined']" :key="v">
        <WAlert v-for="t in ['info', 'success', 'warning', 'error']" :key="v + t" :type="t" :variant="v" role="none" :text="v + ' ' + t + ' alert'" />
      </template>
    </div>`,
  }),
}

export const ClosableWithActions: Story = {
  render: () => ({
    components: { WAlert, WButton },
    setup: () => ({ open: ref(true) }),
    template: `<div style="max-inline-size: 560px">
      <WAlert v-model:open="open" type="warning" title="Storage almost full" closable>
        You have used 95% of your storage.
        <template #actions><WButton variant="text">Manage storage</WButton></template>
      </WAlert>
      <WButton v-if="!open" variant="tonal" @click="open = true">Show again</WButton>
    </div>`,
  }),
}
