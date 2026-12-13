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

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the stars sit on a capsule of glass, the
 * filled ones glowing in their colour. Press and hold a star: a clear convex lens swells over it.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WRating },
    setup: () => ({ args, a: ref(3), b: ref(3.5), c: ref(0) }),
    template: `<section aria-label="Glass ratings" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"><div class="sb-col" style="gap: 20px; align-items: flex-start">
      <WRating :glass="args.glass" v-model="a" label="Service" />
      <WRating :glass="args.glass" v-model="b" half size="lg" color="warning" label="Food" />
      <WRating :glass="args.glass" v-model="c" size="sm" label="Required" :error="true" />
      <WRating :glass="args.glass" :model-value="4.3" readonly label="Average" />
      <WRating :glass="args.glass" :model-value="2" disabled label="Disabled" />
    </div></section>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }
