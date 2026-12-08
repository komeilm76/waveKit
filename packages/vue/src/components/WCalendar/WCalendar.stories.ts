import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WCalendar from './WCalendar.vue'

const meta = {
  title: 'Data/Calendar',
  component: WCalendar,
  args: { range: false, locale: undefined, min: undefined, max: undefined },
  argTypes: { locale: { control: 'select', options: [undefined, 'en-US', 'en-GB', 'de-DE', 'fa-IR', 'ar-EG', 'ja-JP'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Month grid following the WAI-ARIA **date grid** pattern: one tab stop, arrows move by day/week (mirrored in RTL), PageUp/PageDown by month (+Shift: year), Home/End to the week edges. Always six rows, so the height never jumps between months. The first weekday and names come from the locale. Swipe left/right changes month on touch; the title opens a year list. `range` mode previews the range under the pointer or focus.',
      },
    },
  },
} satisfies Meta<typeof WCalendar>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WCalendar },
    setup: () => ({ args, v: ref<string | null>('2026-12-06') }),
    template: `<div><WCalendar v-bind="args" v-model="v" /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const Range: Story = {
  render: () => ({
    components: { WCalendar },
    setup: () => ({ v: ref<[string, string] | null>(['2026-12-08', '2026-12-12']) }),
    template: `<div><WCalendar v-model="v" range /><p>Value: <code>{{ v }}</code></p></div>`,
  }),
}
export const Constrained: Story = {
  render: () => ({
    components: { WCalendar },
    setup: () => ({ v: ref<string | null>(null), weekend: (iso: string) => [0, 6].includes(new Date(iso + 'T00:00:00Z').getUTCDay()) }),
    template: `<WCalendar v-model="v" min="2026-12-03" max="2027-01-20" default-month="2026-12-01" :is-date-disabled="weekend" />`,
  }),
}
export const Persian: Story = { ...Playground, args: { locale: 'fa-IR' } }
