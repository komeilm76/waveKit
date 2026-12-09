import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WNumberFlow from './WNumberFlow.vue'

const meta = {
  title: 'Motion/Number Flow',
  component: WNumberFlow,
  args: { value: 1234.56, locales: 'en-US', format: { style: 'currency', currency: 'USD' }, trend: 'auto' },
  argTypes: { trend: { control: 'inline-radio', options: ['auto', 'up', 'down', 'none'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Rolling digits keyed by place value: 999 → 1,000 slides in one new digit. Any `Intl.NumberFormat` options work, as does any numbering system (Persian, Arabic-Indic and others). Screen readers hear the formatted value once.',
      },
    },
  },
} satisfies Meta<typeof WNumberFlow>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WNumberFlow },
    setup: () => ({ args }),
    template: `<div style="font: 600 clamp(32px, 11vw, 56px)/1 var(--wk-font-display); padding: 24px"><WNumberFlow v-bind="args" /></div>`,
  }),
}

export const Formats: Story = {
  render: () => ({
    components: { WNumberFlow, WButton },
    setup() {
      const n = ref(1280)
      return { n, bump: (d: number) => (n.value = Math.max(0, n.value + d)), random: () => (n.value = Math.round(Math.random() * 100000) / 10) }
    },
    template: `<div class="sb-col" style="padding: 24px; font-size: 32px; font-weight: 600">
      <div class="sb-row" style="font-size: 16px"><WButton @click="bump(1)">+1</WButton><WButton @click="bump(-1)">−1</WButton>
        <WButton @click="bump(999)">+999</WButton><WButton variant="tonal" @click="random">Random</WButton></div>
      <WNumberFlow :value="n" locales="en-US" />
      <WNumberFlow :value="n" locales="de-DE" :format="{ style: 'currency', currency: 'EUR' }" />
      <WNumberFlow :value="n / 1000" locales="en-US" :format="{ style: 'percent', maximumFractionDigits: 1 }" />
      <WNumberFlow :value="n * 1000" locales="en-US" :format="{ notation: 'compact', maximumFractionDigits: 1 }" />
      <WNumberFlow :value="n" locales="fa-IR" />
      <WNumberFlow :value="n" locales="ar-EG" :format="{ style: 'unit', unit: 'kilometer-per-hour' }" />
    </div>`,
  }),
}
