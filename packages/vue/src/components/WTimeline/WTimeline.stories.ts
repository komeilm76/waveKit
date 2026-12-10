import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WTimeline from './WTimeline.vue'

const order = [
  { title: 'Order placed', time: 'Mon 09:12', state: 'done' as const },
  { title: 'Packed', time: 'Mon 16:40', state: 'done' as const },
  { title: 'Shipped', time: 'Tue 08:05', state: 'active' as const, text: 'Left the warehouse in Leipzig' },
  { title: 'Out for delivery', state: 'pending' as const },
  { title: 'Delivered', state: 'pending' as const },
]
const meta = {
  title: 'Components/Timeline',
  component: WTimeline,
  args: { items: order, align: 'start', horizontal: false, dense: false },
  argTypes: { align: { control: 'inline-radio', options: ['start', 'alternate'] } },
  parameters: { docs: { description: { component: 'Ordered events with dots and connectors. States are done, active (`aria-current="step"`) and pending (dashed). `alternate` zig-zags when the container is wide and stacks on phones (container query). `horizontal` lays the events out in a row of equal columns that scrolls sideways when narrow (the active step is scrolled into view); with `alternate` it zig-zags above and below the line.' } } },
} satisfies Meta<typeof WTimeline>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Alternate: Story = { args: { align: 'alternate' } }
export const Horizontal: Story = { args: { horizontal: true } }
/** Horizontal + alternate: events zig-zag above and below the line; times sit on the other side. */
export const HorizontalAlternate: Story = { args: { horizontal: true, align: 'alternate' } }
/** The `opposite` slot sits above the line in a horizontal timeline. Narrow rows scroll sideways with the active step in view. */
export const HorizontalWithOpposite: Story = {
  args: { horizontal: true },
  render: (args) => ({
    components: { WTimeline },
    setup: () => ({ args }),
    template: `<div style="max-inline-size: 420px"><WTimeline v-bind="args"><template #opposite="{ item }"><span class="wk-timeline__time">{{ item.time ?? 'Expected Thu' }}</span></template><template #item="{ item }"><div class="wk-timeline__title">{{ item.title }}</div></template></WTimeline></div>`,
  }),
}
export const Colors: Story = {
  args: {
    items: [
      { title: 'Deployed', time: '12:00', state: 'done' as const, color: 'success' as const },
      { title: 'Warning raised', time: '12:04', state: 'done' as const, color: 'warning' as const },
      { title: 'Incident', time: '12:10', state: 'active' as const, color: 'error' as const, text: 'Rolled back' },
    ],
    dense: true,
  },
}
