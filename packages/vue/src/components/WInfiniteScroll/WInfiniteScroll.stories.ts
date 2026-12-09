import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WInfiniteScroll from './WInfiniteScroll.vue'

type Done = (s: 'ok' | 'empty' | 'error') => void
const row = 'padding: 12px 16px; border-block-end: 1px solid var(--wk-color-outline-variant); font: 14px var(--wk-font-sans)'
const meta = {
  title: 'Components/Infinite Scroll',
  component: WInfiniteScroll,
  parameters: { docs: { description: { component: 'Loads more as the end comes into view, and again while it stays in view. `done("empty")` stops and `done("error")` shows Retry. `mode="manual"` shows a Load more button. With `side="start"`, prepended content keeps the scroll position (chat history). It sets `aria-busy` and announces a polite status.' } } },
} satisfies Meta<typeof WInfiniteScroll>
export default meta
type Story = StoryObj<typeof meta>

export const Feed: Story = {
  render: () => ({
    components: { WInfiniteScroll },
    setup() {
      const items = ref(Array.from({ length: 10 }, (_, i) => i + 1))
      const load = ({ done }: { done: Done }) =>
        setTimeout(() => {
          const n = items.value.length
          if (n >= 50) return done('empty')
          items.value.push(...Array.from({ length: 10 }, (_, i) => n + i + 1))
          done('ok')
        }, 600)
      return { items, load }
    },
    template: `<WInfiniteScroll :height="320" @load="load" style="border-radius: 16px; background: var(--wk-color-surface-container-low)" tabindex="0" role="region" aria-label="Feed">
      <div v-for="i in items" :key="i" style="${row}">Item {{ i }}</div>
    </WInfiniteScroll>`,
  }),
}

export const ChatHistory: Story = {
  render: () => ({
    components: { WInfiniteScroll },
    setup() {
      const first = ref(80)
      const items = ref(Array.from({ length: 20 }, (_, i) => 80 + i))
      const load = ({ done }: { done: Done }) =>
        setTimeout(() => {
          if (first.value <= 0) return done('empty')
          const from = Math.max(0, first.value - 20)
          items.value.unshift(...Array.from({ length: first.value - from }, (_, i) => from + i))
          first.value = from
          done('ok')
        }, 600)
      return { items, load }
    },
    template: `<WInfiniteScroll side="start" :height="320" empty-text="Start of the conversation" @load="load" style="border-radius: 16px; background: var(--wk-color-surface-container-low)" tabindex="0" role="region" aria-label="Messages">
      <div v-for="i in items" :key="i" style="${row}">Message {{ i }}</div>
    </WInfiniteScroll>`,
  }),
}

export const Manual: Story = {
  render: () => ({
    components: { WInfiniteScroll },
    setup() {
      const items = ref(Array.from({ length: 5 }, (_, i) => i + 1))
      const load = ({ done }: { done: Done }) =>
        setTimeout(() => {
          const n = items.value.length
          items.value.push(...Array.from({ length: 5 }, (_, i) => n + i + 1))
          done(n >= 15 ? 'empty' : 'ok')
        }, 400)
      return { items, load }
    },
    template: `<WInfiniteScroll mode="manual" @load="load"><div v-for="i in items" :key="i" style="${row}">Result {{ i }}</div></WInfiniteScroll>`,
  }),
}
