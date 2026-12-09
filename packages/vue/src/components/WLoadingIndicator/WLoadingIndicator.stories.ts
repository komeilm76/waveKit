import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { onBeforeUnmount, ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WLoadingIndicator from './WLoadingIndicator.vue'

const meta = {
  title: 'Components/Loading Indicator',
  component: WLoadingIndicator,
  args: { size: 48, contained: false, color: 'primary', label: 'Loading' },
  argTypes: {
    color: { control: 'inline-radio', options: ['primary', 'secondary', 'tertiary'] },
    size: { control: { type: 'range', min: 24, max: 160, step: 4 } },
    value: { control: { type: 'range', min: 0, max: 100, step: 1 } },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'The M3 Expressive loading indicator: a shape that morphs through seven Material shapes on a spring while it turns.',
          'Use it for waits under about five seconds and for pull-to-refresh; use WProgress for longer or measurable work.',
          '`contained` puts it in a tonal circle for busy backgrounds. A `value` makes it determinate (circle → soft burst).',
          'It animates only while visible, and holds still with a gentle pulse under reduced motion.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WLoadingIndicator>

export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Variants: Story = {
  render: () => ({
    components: { WLoadingIndicator },
    setup: () => ({ colors: ['primary', 'secondary', 'tertiary'] as const }),
    template: `<div style="display:grid;gap:16px">
      <div class="sb-row"><WLoadingIndicator v-for="c in colors" :key="c" :color="c" :label="'Loading (' + c + ')'" /></div>
      <div class="sb-row"><WLoadingIndicator v-for="c in colors" :key="c" :color="c" contained :label="'Loading (' + c + ', contained)'" /></div>
      <div class="sb-row"><WLoadingIndicator :size="24" label="Loading (small)" /><WLoadingIndicator :size="48" label="Loading (default)" /><WLoadingIndicator :size="96" contained label="Loading (large)" /></div>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'Default and contained, in each accent colour and at several sizes.' } } },
}

export const Determinate: Story = {
  render: () => ({
    components: { WLoadingIndicator, WButton },
    setup() {
      const value = ref(0)
      let timer: ReturnType<typeof setInterval> | undefined
      const run = () => {
        clearInterval(timer)
        value.value = 0
        timer = setInterval(() => {
          value.value = Math.min(100, value.value + 4)
          if (value.value >= 100) clearInterval(timer)
        }, 80)
      }
      onBeforeUnmount(() => clearInterval(timer))
      return { value, run }
    },
    template: `<div class="sb-row">
      <WLoadingIndicator contained :value="value" label="Refreshing" />
      <span style="min-inline-size:4ch">{{ value }} %</span>
      <WButton variant="tonal" @click="run">Run</WButton>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'With a `value` it is determinate (e.g. the pull distance of pull-to-refresh): a circle that grows into a soft burst.' } } },
}

export const PullToRefresh: Story = {
  render: () => ({
    components: { WLoadingIndicator, WButton },
    setup() {
      const loading = ref(false)
      const refresh = () => {
        loading.value = true
        setTimeout(() => (loading.value = false), 2500)
      }
      return { loading, refresh }
    },
    template: `<div style="inline-size:min(360px, var(--sb-avail, 100%));border-radius:16px;background:var(--wk-color-surface-container);padding:16px;display:grid;gap:12px;justify-items:center">
      <WLoadingIndicator v-if="loading" contained label="Refreshing messages" />
      <WButton variant="tonal" :disabled="loading" @click="refresh">{{ loading ? 'Refreshing…' : 'Refresh messages' }}</WButton>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'The contained indicator is the M3 pull-to-refresh affordance.' } } },
}
