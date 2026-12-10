import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WDatePicker from './WDatePicker.vue'

const meta = {
  title: 'Data/Date Picker',
  component: WDatePicker,
  args: { label: 'Departure', variant: 'filled', helper: '', locale: undefined, sheet: 'auto', disabled: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
    locale: { control: 'select', options: [undefined, 'en-US', 'en-GB', 'de-DE', 'fa-IR', 'ja-JP'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Typed input **and** a calendar. Typing is fastest for known dates (birthdays, card expiry) and follows the locale order (`MM/DD/YYYY`, `DD.MM.YYYY`…); ISO and Persian/Arabic digits are accepted too. Invalid text is kept and explained, never silently erased. The calendar opens in a popover (click commits) or, on phones, a bottom sheet with Cancel/OK. Alt+↓ opens it from the keyboard. The form value is always ISO `YYYY-MM-DD`.',
      },
    },
  },
} satisfies Meta<typeof WDatePicker>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WDatePicker },
    setup: () => ({ args, v: ref<string | null>(null) }),
    template: `<div style="inline-size: min(320px, 100%)"><WDatePicker v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const WithLimits: Story = {
  render: () => ({
    components: { WDatePicker },
    setup: () => ({ v: ref<string | null>('2026-12-10') }),
    template: `<WDatePicker v-model="v" label="Check-in" min="2026-12-06" max="2027-06-30" helper="Within the next 6 months" variant="outlined" />`,
  }),
}
export const German: Story = { ...Playground, args: { locale: 'de-DE', label: 'Geburtsdatum' } }
