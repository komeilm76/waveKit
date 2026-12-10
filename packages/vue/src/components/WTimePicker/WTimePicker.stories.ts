import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WTimePicker from './WTimePicker.vue'

const meta = {
  title: 'Data/Time Picker',
  component: WTimePicker,
  args: { label: 'Meeting time', variant: 'filled', step: 5, locale: undefined, hour12: undefined, sheet: 'auto' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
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

/** `min` / `max` bound the time within one day: a typed time outside shows an error; the panel disables OK. */
export const BusinessHours: Story = { ...Playground, args: { label: 'Appointment', min: '09:00', max: '17:30', step: 15, helper: 'Open 9:00–17:30' } }
/** Focusable and submitted, but neither typing nor the panel can change it. */
export const ReadOnly: Story = { ...Playground, args: { label: 'Check-in', readonly: true } }
