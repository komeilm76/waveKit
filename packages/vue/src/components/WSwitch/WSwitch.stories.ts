import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WSwitch from './WSwitch.vue'

const meta = {
  title: 'Components/Switch',
  component: WSwitch,
  args: { label: 'Wi-Fi', size: 'md', icons: false, disabled: false, labelPosition: 'end' },
  argTypes: { size: { control: 'inline-radio', options: ['sm', 'md'] }, labelPosition: { control: 'inline-radio', options: ['start', 'end'] } },
  parameters: {
    docs: {
      description: {
        component:
          'A switch toggles a setting **immediately**. Tap, click, Space/Enter, tap the label, or **drag the thumb** like on iOS/Android. The thumb grows while pressed and springs across; a tiny haptic tick confirms the change on supporting phones.',
      },
    },
  },
} satisfies Meta<typeof WSwitch>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSwitch },
    setup: () => ({ args, on: ref(true) }),
    template: `<WSwitch v-bind="args" v-model="on" />`,
  }),
}

export const WithIcons: Story = { ...Playground, args: { icons: true, label: 'Notifications' } }

export const SettingsList: Story = {
  render: () => ({
    components: { WSwitch },
    setup: () => ({ s: ref({ wifi: true, bt: false, airplane: false, dnd: true }) }),
    template: `<div class="sb-col" style="inline-size: min(360px, 100%)">
      <WSwitch v-model="s.wifi" label="Wi-Fi" label-position="start" style="justify-content: space-between" icons />
      <WSwitch v-model="s.bt" label="Bluetooth" label-position="start" style="justify-content: space-between" icons />
      <WSwitch v-model="s.airplane" label="Airplane mode" label-position="start" style="justify-content: space-between" icons />
      <WSwitch v-model="s.dnd" label="Do not disturb" label-position="start" style="justify-content: space-between" icons />
    </div>`,
  }),
}

export const Disabled: Story = { ...Playground, args: { disabled: true } }
