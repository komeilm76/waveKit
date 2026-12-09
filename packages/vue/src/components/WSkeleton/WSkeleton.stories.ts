import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WSkeleton from './WSkeleton.vue'

const meta = {
  title: 'Data/Skeleton',
  component: WSkeleton,
  args: { shape: 'text', lines: 3, animation: 'wave' },
  argTypes: {
    shape: { control: 'inline-radio', options: ['text', 'rect', 'rounded', 'circle'] },
    animation: { control: 'inline-radio', options: ['wave', 'pulse', 'none'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Placeholder that mirrors the **shape of the content to come**, so the layout does not jump when data arrives (better perceived speed than a spinner for content areas). Hidden from assistive tech — put `aria-busy` on the region instead. The shimmer is replaced by a static tone under reduced motion and runs right-to-left in RTL.',
      },
    },
  },
} satisfies Meta<typeof WSkeleton>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WSkeleton }, setup: () => ({ args }), template: `<div style="max-inline-size: 420px"><WSkeleton v-bind="args" /></div>` }),
}

export const CardPlaceholder: Story = {
  render: () => ({
    components: { WSkeleton, WButton },
    setup: () => {
      const loading = ref(true)
      return { loading }
    },
    template: `
      <div style="display: grid; gap: 12px; max-inline-size: 360px">
        <WButton variant="tonal" size="sm" @click="loading = !loading">{{ loading ? 'Show content' : 'Show skeleton' }}</WButton>
        <article :aria-busy="loading" style="display: grid; grid-template-columns: 56px 1fr; gap: 12px; align-items: center; padding: 16px; border-radius: 16px; background: var(--wk-color-surface-container-low)">
          <template v-if="loading">
            <WSkeleton shape="circle" width="56px" />
            <WSkeleton :lines="2" />
            <WSkeleton shape="rounded" height="160px" style="grid-column: 1 / -1" />
          </template>
          <template v-else>
            <div style="inline-size: 56px; block-size: 56px; border-radius: 50%; background: var(--wk-color-primary)"></div>
            <div><strong>Ada Lovelace</strong><br /><small>Posted 2 hours ago</small></div>
            <div style="grid-column: 1 / -1; block-size: 160px; border-radius: 12px; background: linear-gradient(135deg, var(--wk-color-primary-container), var(--wk-color-tertiary-container))"></div>
          </template>
        </article>
      </div>`,
  }),
}
