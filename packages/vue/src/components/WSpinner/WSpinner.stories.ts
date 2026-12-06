import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WSpinner from './WSpinner.vue'

const meta = {
  title: 'Components/Spinner',
  component: WSpinner,
  args: { label: 'Loading' },
  parameters: { docs: { description: { component: 'Indeterminate activity indicator. It is decorative unless `label` is set, which makes it a named `progressbar`. Under reduced motion it rotates slowly instead of disappearing, because users still need to know something is happening.' } } },
} satisfies Meta<typeof WSpinner>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Sizes: Story = {
  render: () => ({ components: { WSpinner }, template: `<div class="sb-row" style="color: var(--wk-color-primary)"><WSpinner v-for="s in [16, 24, 40, 64]" :key="s" :size="s" /></div>` }),
}
