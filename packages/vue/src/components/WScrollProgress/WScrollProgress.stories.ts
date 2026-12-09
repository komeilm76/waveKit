import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WScrollProgress from './WScrollProgress.vue'

const meta = {
  title: 'Motion/Scroll progress',
  component: WScrollProgress,
  args: { color: 'primary', thickness: 4, fixed: false },
  argTypes: {
    color: { control: 'inline-radio', options: ['primary', 'secondary', 'tertiary'] },
    thickness: { control: { type: 'range', min: 2, max: 12, step: 1 } },
    container: { control: false },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Reading-progress bar. Tracks the page (native `animation-timeline: scroll()`, zero JS) or any scroll `container` (rAF-coalesced fallback). `fixed` pins it to the top of the viewport. Decorative: hidden from assistive tech.',
      },
    },
  },
} satisfies Meta<typeof WScrollProgress>
export default meta
type Story = StoryObj<typeof meta>

const paragraphs = Array.from({ length: 14 }, (_, i) => `Paragraph ${i + 1}. Scroll this box: the bar fills as you read and empties as you scroll back.`)

export const Playground: Story = {
  render: (args) => ({
    components: { WScrollProgress },
    setup: () => ({ args, box: ref<HTMLElement | null>(null), paragraphs }),
    template: `<div style="inline-size: min(420px, var(--sb-avail)); border: 1px solid var(--wk-color-outline-variant); border-radius: var(--wk-radius-md); overflow: hidden">
      <WScrollProgress v-bind="args" :container="box" />
      <div ref="box" tabindex="0" aria-label="Article" style="block-size: 260px; overflow: auto; padding: 0 16px">
        <p v-for="p in paragraphs" :key="p">{{ p }}</p>
      </div>
    </div>`,
  }),
}

export const Colours: Story = {
  render: (args) => ({
    components: { WScrollProgress },
    setup: () => ({ args, box: ref<HTMLElement | null>(null), paragraphs, colors: ['primary', 'secondary', 'tertiary'] as const }),
    template: `<div style="inline-size: min(420px, var(--sb-avail)); border: 1px solid var(--wk-color-outline-variant); border-radius: var(--wk-radius-md); overflow: hidden">
      <div style="display: grid; gap: 4px">
        <WScrollProgress v-for="c in colors" :key="c" v-bind="args" :color="c" :container="box" />
      </div>
      <div ref="box" tabindex="0" aria-label="Article" style="block-size: 200px; overflow: auto; padding: 0 16px">
        <p v-for="p in paragraphs" :key="p">{{ p }}</p>
      </div>
    </div>`,
  }),
}
