import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WDateRangePicker, { type DateRange } from './WDateRangePicker.vue'

const meta = {
  title: 'Data/Date Range Picker',
  component: WDateRangePicker,
  args: { label: 'Trip dates', variant: 'filled', helper: '', locale: undefined, sheet: 'auto', disabled: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'outlined', 'underlined'] }, size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
    locale: { control: 'select', options: [undefined, 'en-US', 'en-GB', 'de-DE', 'fa-IR', 'ja-JP'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'M3 date range input: two typeable fields (start, end) in a labelled group plus a range calendar. Typing follows the locale order and each field validates on its own (format, availability, end ≥ start), keeping the text and explaining the problem. The calendar picks start then end with a hover/focus preview; on desktop a complete range commits immediately, on phones the bottom sheet stages it until OK. Form values are ISO via `start-name` / `end-name`.',
      },
    },
  },
} satisfies Meta<typeof WDateRangePicker>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WDateRangePicker },
    setup: () => ({ args, v: ref<DateRange>([null, null]) }),
    template: `<div style="inline-size: min(420px, 100%)"><WDateRangePicker v-bind="args" v-model="v" style="inline-size: 100%" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const WithLimits: Story = {
  render: () => ({
    components: { WDateRangePicker },
    setup: () => ({ v: ref<DateRange>(['2026-12-10', '2026-12-14']) }),
    template: `<div style="inline-size: min(420px, 100%)"><WDateRangePicker v-model="v" label="Stay" min="2026-12-06" max="2027-06-30" helper="Within the next 6 months" variant="outlined" start-name="check_in" end-name="check_out" style="inline-size: 100%" /></div>`,
  }),
}
export const German: Story = { ...Playground, args: { locale: 'de-DE', label: 'Reisezeitraum', labels: { start: 'Anreise', end: 'Abreise', open: 'Zeitraum wählen' } } }
export const BottomSheet: Story = { ...Playground, args: { sheet: 'always' } }

/** `glass` reaches both fields (the range calendar stays opaque: dense, content-like UI is never glass). */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WDateRangePicker },
    setup: () => ({ args, v: ref<DateRange>(['2026-12-14', '2026-12-18']) }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(460px, var(--sb-avail))"><WDateRangePicker v-bind="args" v-model="v" style="inline-size: 100%" /></div>`,
  }),
}
