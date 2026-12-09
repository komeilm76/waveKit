import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WRangeSlider from './WRangeSlider.vue'

const meta = {
  title: 'Components/RangeSlider',
  component: WRangeSlider,
  args: { label: 'Price', min: 0, max: 1000, step: 10, minDistance: 0, bubble: true, ticks: false, disabled: false },
  parameters: {
    docs: {
      description: {
        component:
          'Two thumbs on one track (M3 range slider). Press the track to grab the **closer** thumb; the thumbs never cross, and `minDistance` keeps them apart. Each thumb is its own slider for assistive tech ("Minimum", "Maximum"), and its limit is the other thumb. Keyboard per thumb: arrows, PageUp/PageDown, Home/End. Works in RTL. With `name`, the form receives both values under one name.',
      },
    },
  },
} satisfies Meta<typeof WRangeSlider>
export default meta
type Story = StoryObj<typeof meta>

const price = (v: number) => `€${v}`

export const Playground: Story = {
  args: { format: price },
  render: (args) => ({
    components: { WRangeSlider },
    setup: () => ({ args, v: ref<[number, number]>([200, 650]) }),
    template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WRangeSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>`,
  }),
}

export const MinimumDistance: Story = {
  ...Playground,
  args: { label: 'Opening hours', min: 6, max: 22, step: 1, minDistance: 2, ticks: true, format: (v: number) => `${v}:00`, labels: { start: 'Opens', end: 'Closes' } },
}

export const Disabled: Story = { ...Playground, args: { disabled: true, format: price } }
