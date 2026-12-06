import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { onBeforeUnmount, ref } from 'vue'
import WProgress from './WProgress.vue'

const meta = {
  title: 'Components/Progress',
  component: WProgress,
  args: { type: 'linear', value: 40, indeterminate: false, wavy: true, thickness: 4, size: 48, label: 'Uploading' },
  argTypes: {
    type: { control: 'inline-radio', options: ['linear', 'circular'] },
    value: { control: { type: 'range', min: 0, max: 100 } },
    thickness: { control: { type: 'range', min: 2, max: 12 } },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Linear and circular, determinate and indeterminate, flat or **M3 Expressive wavy**. The linear wave is a CSS mask tile whose phase travels on the compositor; the circular wave is a ring whose radius oscillates. Value changes ride a spring; a gap and an end stop make progress readable without relying on colour. With reduced motion the wave stops and indeterminate becomes a calm pulse.',
      },
    },
  },
} satisfies Meta<typeof WProgress>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WProgress },
    setup: () => ({ args }),
    template: `<div style="inline-size: min(480px, 100%)"><WProgress v-bind="args" /></div>`,
  }),
}

export const Gallery: Story = {
  render: () => ({
    components: { WProgress },
    setup() {
      const v = ref(10)
      const t = setInterval(() => (v.value = v.value >= 100 ? 0 : v.value + Math.round(Math.random() * 18)), 900)
      onBeforeUnmount(() => clearInterval(t))
      return { v }
    },
    template: `<div class="sb-col" style="inline-size: min(520px, 100%); gap: 28px">
      <WProgress :value="v" label="Flat" />
      <WProgress :value="v" wavy label="Wavy" />
      <WProgress wavy label="Wavy indeterminate" />
      <WProgress label="Indeterminate" />
      <div class="sb-row" style="gap: 24px; align-items: center">
        <WProgress type="circular" :value="v" label="Circular" />
        <WProgress type="circular" :value="v" wavy label="Circular wavy" />
        <WProgress type="circular" label="Circular indeterminate" />
        <WProgress type="circular" wavy label="Circular wavy indeterminate" />
        <WProgress type="circular" :value="v" wavy :size="96" :thickness="8" label="Large" />
      </div>
    </div>`,
  }),
}
