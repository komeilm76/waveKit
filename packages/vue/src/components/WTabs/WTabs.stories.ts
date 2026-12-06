import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WTabs from './WTabs.vue'

const items = [
  { value: 'flights', label: 'Flights' },
  { value: 'trips', label: 'Trips', badge: 3 },
  { value: 'explore', label: 'Explore' },
  { value: 'saved', label: 'Saved' },
  { value: 'archived', label: 'Archived', disabled: true },
]

const meta = {
  title: 'Components/Tabs',
  component: WTabs,
  args: { items, variant: 'primary', align: 'start', activation: 'auto', swipeable: true, label: 'Travel sections' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary'] },
    align: { control: 'inline-radio', options: ['start', 'center', 'stretch'] },
    activation: { control: 'inline-radio', options: ['auto', 'manual'] },
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The indicator is **elastic**: its leading edge moves on a faster spring than its trailing edge, so it stretches',
          'toward the target and contracts on arrival. Panels slide in from the side you navigated toward. On touch screens',
          'you can **swipe the panel** to change tabs. Arrow keys, Home and End move focus (roving tabindex).',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WTabs>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref('flights') }),
    template: `<div style="max-inline-size: 640px">
      <WTabs v-bind="args" v-model="tab">
        <template #default="{ item }">
          <h3 style="margin: 0 0 8px">{{ item.label }}</h3>
          <p style="margin: 0; color: var(--wk-color-on-surface-variant)">Content for “{{ item.label }}”. On a phone, swipe left or right here.</p>
        </template>
      </WTabs></div>`,
  }),
}

export const Secondary: Story = { ...Playground, args: { variant: 'secondary', align: 'stretch' } }

export const Scrollable: Story = {
  args: { items: Array.from({ length: 14 }, (_, i) => ({ value: i, label: `Category ${i + 1}` })) },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref(0) }),
    template: `<div style="max-inline-size: 420px"><WTabs v-bind="args" v-model="tab"><template #default="{ item }">Selected: {{ item.label }}</template></WTabs></div>`,
  }),
}
