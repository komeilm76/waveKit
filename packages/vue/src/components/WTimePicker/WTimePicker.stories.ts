import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WTimePicker from './WTimePicker.vue'

const meta = {
  title: 'Data/Time Picker',
  component: WTimePicker,
  args: { label: 'Meeting time', variant: 'filled', step: 5, locale: undefined, hour12: undefined, sheet: 'auto' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
    locale: { control: 'select', options: [undefined, 'en-US', 'en-GB', 'de-DE', 'fa-IR'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Type a time (`9`, `930`, `9:30 pm`, `21:30`) or use the panel: large hour/minute spinbuttons (↑/↓, digits), an AM/PM toggle in 12-hour locales, and a **clock dial** you can drag with a finger (it advances to minutes after the hour, as in Material 3). The 24-hour dial has an inner ring for 13–00. Model: `HH:mm`.',
      },
    },
  },
} satisfies Meta<typeof WTimePicker>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTimePicker },
    setup: () => ({ args, v: ref<string | null>('09:30') }),
    template: `<div style="inline-size: min(320px, 100%)"><WTimePicker v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const TwentyFourHour: Story = { ...Playground, args: { hour12: false, label: 'Abfahrt', locale: 'de-DE' } }
