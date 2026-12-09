import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WRating from './WRating.vue'

const meta = {
  title: 'Components/Rating',
  component: WRating,
  args: { modelValue: 3, length: 5, half: false, clearable: false, readonly: false, disabled: false, size: 'md', label: 'Rating' },
  argTypes: { size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] }, color: { control: 'select', options: [undefined, 'primary', 'secondary', 'tertiary', 'error', 'success', 'warning'] } },
  parameters: { docs: { description: { component: 'Stars on native radio buttons, so arrow keys, forms and screen readers work. Offers half steps, a hover preview (mouse only) and `clearable`. `readonly` shows any value (4.3) as an image with a text alternative.' } } },
} satisfies Meta<typeof WRating>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WRating }, setup: () => ({ args, v: ref(args.modelValue) }), template: `<div><WRating v-bind="args" v-model="v" /><p style="font: 13px var(--wk-font-sans)">Value: {{ v }}</p></div>` }),
}
export const HalfSteps: Story = { args: { half: true, modelValue: 2.5, clearable: true, label: 'Half-star rating' } }
export const ReadonlyAverage: Story = { args: { readonly: true, modelValue: 4.3, size: 'sm', label: 'Average rating' } }
export const Sizes: Story = {
  render: () => ({ components: { WRating }, template: `<div style="display: grid; gap: 8px"><WRating :model-value="2" size="sm" label="Small" /><WRating :model-value="3" label="Medium" /><WRating :model-value="4" size="lg" label="Large" /></div>` }),
}
export const RightToLeft: Story = {
  render: () => ({ components: { WRating }, setup: () => ({ v: ref(3.5) }), template: `<div dir="rtl"><WRating v-model="v" half label="Rating, right to left" /></div>` }),
}
