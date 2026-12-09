import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WAspectRatio from './WAspectRatio.vue'

const meta = {
  title: 'Components/AspectRatio',
  component: WAspectRatio,
  args: { ratio: '16 / 9', fit: 'cover' },
  argTypes: { fit: { control: 'inline-radio', options: ['cover', 'contain', 'fill'] }, ratio: { control: 'select', options: ['1 / 1', '4 / 3', '3 / 2', '16 / 9', '21 / 9', '9 / 16'] } },
  parameters: { docs: { description: { component: 'Native CSS `aspect-ratio` box. It reserves space before media loads (no CLS). Accepts `16/9`, `16:9` or a number. Media children fill it with `object-fit`.' } } },
} satisfies Meta<typeof WAspectRatio>
export default meta
type Story = StoryObj<typeof meta>

const svg = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="#493cdb"/><circle cx="150" cy="100" r="70" fill="#b8c2ff"/></svg>')}`

export const Playground: Story = {
  render: (args) => ({ components: { WAspectRatio }, setup: () => ({ args, svg }), template: `<div style="inline-size: min(480px, var(--sb-avail)); border-radius: 16px; overflow: hidden"><WAspectRatio v-bind="args"><img :src="svg" alt="Circle illustration" /></WAspectRatio></div>` }),
}

export const Ratios: Story = {
  render: () => ({
    components: { WAspectRatio },
    template: `<div class="sb-row" style="align-items: start">
      <div v-for="r in ['1 / 1','4 / 3','16 / 9','9 / 16']" :key="r" style="inline-size: 140px">
        <WAspectRatio :ratio="r" style="background: var(--wk-color-primary-container); border-radius: 12px; display: grid; place-items: center">
          <span style="color: var(--wk-color-on-primary-container); font: 600 14px var(--wk-font-sans)">{{ r }}</span>
        </WAspectRatio></div></div>`,
  }),
}
