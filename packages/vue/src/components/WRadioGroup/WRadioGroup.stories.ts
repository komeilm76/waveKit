import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WRadio from '../WRadio/WRadio.vue'
import WRadioGroup from './WRadioGroup.vue'

const meta = {
  title: 'Components/Radio',
  component: WRadioGroup,
  args: { label: 'Delivery', orientation: 'vertical', disabled: false, error: false, helper: '' },
  argTypes: { orientation: { control: 'inline-radio', options: ['vertical', 'horizontal'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Native radios grouped under `role="radiogroup"`. Tab lands on the checked option; arrow keys move **and** select (RTL-aware) — implemented by the browser, so it is identical to platform behaviour for every assistive technology. The dot scales in with a fast spatial spring and squeezes while pressed. 48 px targets everywhere.',
      },
    },
  },
} satisfies Meta<typeof WRadioGroup>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WRadioGroup, WRadio },
    setup: () => ({ args, v: ref('standard') }),
    template: `<WRadioGroup v-bind="args" v-model="v">
      <WRadio value="standard" label="Standard" description="3–5 business days · Free" />
      <WRadio value="express" label="Express" description="1–2 business days · €9.90" />
      <WRadio value="pickup" label="Store pickup" description="Unavailable in your area" disabled />
    </WRadioGroup>`,
  }),
}
export const Horizontal: Story = {
  args: { orientation: 'horizontal', label: 'Size' },
  render: (args) => ({
    components: { WRadioGroup, WRadio },
    setup: () => ({ args, v: ref('m') }),
    template: `<WRadioGroup v-bind="args" v-model="v"><WRadio value="s" label="S" /><WRadio value="m" label="M" /><WRadio value="l" label="L" /><WRadio value="xl" label="XL" /></WRadioGroup>`,
  }),
}
export const WithError: Story = { ...Playground, args: { error: true, helper: 'Please choose a delivery option' } }

/**
 * **Liquid Glass** (`glass` on the group scopes every radio; a radio's own `glass` wins): each ring is
 * a glass bead, filled with tinted glass when checked, its white dot springing in. Press and hold: a
 * clear convex lens swells over the ring. `glass="dark"` carries white text over photos.
 */
export const Glass: Story = {
  args: { glass: true, helper: 'Arrives in 2–4 days' },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WRadioGroup, WRadio },
    setup: () => ({ args, v: ref('standard'), w: ref('') }),
    template: `<section aria-label="Glass radios" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"><div class="sb-col">
      <WRadioGroup v-bind="args" v-model="v">
        <WRadio value="standard" label="Standard" description="Free" />
        <WRadio value="express" label="Express" description="€9.90" />
        <WRadio value="pickup" label="Pick-up" disabled />
      </WRadioGroup>
      <WRadioGroup :glass="args.glass" label="Size" orientation="horizontal" v-model="w" error="Choose a size">
        <WRadio value="s" label="S" /><WRadio value="m" label="M" /><WRadio value="l" label="L" />
      </WRadioGroup>
    </div></section>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark', helper: 'Arrives in 2–4 days' } }
