import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WTimeInput from './WTimeInput.vue'

const meta = {
  title: 'Data/Time Input',
  component: WTimeInput,
  args: { label: 'Start time', variant: 'filled', seconds: false, step: 1, hour12: undefined, locale: undefined, disabled: false, readonly: false, picker: false, formatHint: true },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    hour12: { control: 'inline-radio', options: [undefined, true, false] },
    locale: { control: 'select', options: [undefined, 'en-US', 'en-GB', 'de-DE', 'fa-IR', 'ar-EG'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'A typed time field (Vuetify `v-time-input`). Type digits and the separators fill in (`9` → `09:`, `0930`); `a` / `p` set the period in 12-hour locales; Persian and Arabic digits work. **↑ / ↓** step the segment under the caret (minutes by `step`, staying within `min` / `max`). The value is applied on blur and Enter (`updateOn`): half-typed or out-of-range times show an error and keep the previous value. Model: `HH:mm` / `HH:mm:ss` (24-hour) or `null`. The digits always read left to right, also in RTL pages. While you type, a grey **format hint** shows the rest of the shape after the text (`formatHint`). `picker` adds a clock button (and Alt+↓) that opens the Time Picker panel — dial, hour / minute inputs, AM / PM — in a popover, or a bottom sheet on phones.',
      },
    },
  },
} satisfies Meta<typeof WTimeInput>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTimeInput },
    setup: () => ({ args, time: ref<string | null>('09:30') }),
    template: `<div style="display: grid; gap: 12px; max-width: 280px">
      <WTimeInput v-bind="args" v-model="time" />
      <code>value = {{ JSON.stringify(time) }}</code>
    </div>`,
  }),
}

export const WithPicker: Story = {
  name: 'With picker',
  parameters: { docs: { description: { story: '`picker`: type, or open the dial with the clock button / Alt+↓. OK applies hours and minutes within `min` / `max` (seconds are kept); Cancel and Esc change nothing.' } } },
  render: () => ({
    components: { WTimeInput },
    setup: () => ({ start: ref<string | null>('09:30'), alarm: ref<string | null>(null) }),
    template: `<div style="display: grid; gap: 16px; max-width: 280px">
      <WTimeInput v-model="start" picker label="Meeting" locale="en-US" min="08:00" max="18:00" :step="5" helper="Between 8 AM and 6 PM" />
      <WTimeInput v-model="alarm" picker label="Alarm (24-hour)" :hour12="false" />
      <code>meeting = {{ JSON.stringify(start) }}, alarm = {{ JSON.stringify(alarm) }}</code>
    </div>`,
  }),
}

export const OpeningHours: Story = {
  parameters: { docs: { description: { story: '`min` / `max` and a 15-minute `step`: try typing 07:00, or holding ↑ in the minutes.' } } },
  render: () => ({
    components: { WTimeInput },
    setup: () => ({ open: ref<string | null>('09:00'), close: ref<string | null>('17:30') }),
    template: `<div class="sb-row" style="gap: 16px; align-items: start">
      <WTimeInput v-model="open" label="Opens" min="08:00" :max="close ?? '20:00'" :step="15" helper="08:00 – closing" style="width: 200px" />
      <WTimeInput v-model="close" label="Closes" :min="open ?? '08:00'" max="20:00" :step="15" helper="opening – 20:00" style="width: 200px" />
    </div>`,
  }),
}

export const Formats: Story = {
  render: () => ({
    components: { WTimeInput },
    setup: () => ({ t: ref<string | null>('21:05:30') }),
    template: `<div style="display: grid; gap: 16px; max-width: 280px">
      <WTimeInput v-model="t" label="12-hour (en-US)" locale="en-US" />
      <WTimeInput v-model="t" label="24-hour (de-DE)" locale="de-DE" />
      <WTimeInput v-model="t" label="With seconds" seconds :hour12="false" />
      <WTimeInput v-model="t" label="Outlined, read-only" variant="outlined" readonly />
      <WTimeInput v-model="t" label="Disabled" disabled />
      <code>value = {{ JSON.stringify(t) }}</code>
    </div>`,
  }),
}
