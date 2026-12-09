import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WMotion from '../WMotion/WMotion.vue'
import WPresence from './WPresence.vue'

const meta = {
  title: 'Motion/WPresence',
  component: WPresence,
  parameters: {
    docs: {
      description: {
        component: [
          '**Exit animations and staggered entrances.** Children leaving the tree play their `exit` pose before they are removed.',
          'Children that enter in the same tick are staggered: in a line, from the centre, or as a ripple across a grid.',
          'The total spread is capped at 600 ms, so long lists never feel slow. Exits stagger twice as fast as enters.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WPresence>
export default meta
type Story = StoryObj<typeof meta>

export const ListStagger: Story = {
  name: 'List stagger + exits',
  render: () => ({
    components: { WPresence, WMotion, WButton },
    setup() {
      let next = 6
      const items = ref([1, 2, 3, 4, 5])
      return {
        items,
        add: () => items.value.splice(Math.floor(Math.random() * (items.value.length + 1)), 0, next++),
        remove: (i: number) => (items.value = items.value.filter((x) => x !== i)),
        shuffle: () => (items.value = [...items.value].sort(() => Math.random() - 0.5)),
      }
    },
    template: `<div class="sb-col" style="padding: 24px; max-inline-size: 420px">
      <div class="sb-row"><WButton @click="add">Add</WButton><WButton variant="tonal" @click="shuffle">Shuffle</WButton></div>
      <WPresence group tag="ul" :stagger="50" style="list-style: none; margin: 0; padding: 0; display: grid; gap: 8px">
        <WMotion v-for="i in items" :key="i" as="li" layout :initial="{ opacity: 0, x: -24 }" :animate="{ opacity: 1, x: 0 }"
          :exit="{ opacity: 0, x: 40, scale: 0.9 }" class="sb-tile" style="display: flex; justify-content: space-between">
          Item {{ i }} <WButton variant="text" size="sm" @click="remove(i)">Remove</WButton>
        </WMotion>
      </WPresence>
    </div>`,
  }),
}

export const GridStagger: Story = {
  name: 'Grid ripple from the centre',
  render: () => ({
    components: { WPresence, WMotion, WButton },
    setup() {
      const key = ref(0)
      const from = ref<'center' | 'first' | 'last'>('center')
      return { key, from }
    },
    template: `<div class="sb-col" style="padding: 24px">
      <div class="sb-row">
        <WButton v-for="f in ['center', 'first', 'last']" :key="f" :variant="from === f ? 'filled' : 'outlined'" @click="from = f; key++">From {{ f }}</WButton>
      </div>
      <WPresence :key="key" group tag="div" :stagger="{ each: 35, grid: [8, 6], from }"
        style="display: grid; grid-template-columns: repeat(8, 1fr); gap: 8px; max-inline-size: 520px">
        <WMotion v-for="i in 48" :key="i" :initial="{ opacity: 0, scale: 0.4 }" :animate="{ opacity: 1, scale: 1 }"
          :style="{ aspectRatio: '1', borderRadius: '12px', background: 'oklch(65% 0.14 ' + (i * 7 + 200) + ')' }" />
      </WPresence>
    </div>`,
  }),
}

/**
 * Single child swapped by `key`. `mode` decides the overlap: `default` runs exit and enter
 * together, `out-in` waits for the exit, `in-out` lets the new one enter first.
 */
export const SwapModes: Story = {
  name: 'Swap modes',
  args: { mode: 'out-in' },
  argTypes: { mode: { control: 'inline-radio', options: ['default', 'out-in', 'in-out'] } },
  render: (args) => ({
    components: { WPresence, WMotion, WButton },
    setup() {
      const words = ['Draft', 'In review', 'Published']
      const i = ref(0)
      return { args, words, i, next: () => (i.value = (i.value + 1) % words.length) }
    },
    template: `<div class="sb-col" style="padding: 24px; align-items: start">
      <WButton @click="next">Next status</WButton>
      <div style="display: grid; min-block-size: 64px; min-inline-size: 200px">
        <WPresence v-bind="args">
          <WMotion :key="i" :initial="{ opacity: 0, y: 16 }" :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0, y: -16 }"
            class="sb-tile" style="grid-area: 1 / 1">{{ words[i] }}</WMotion>
        </WPresence>
      </div>
    </div>`,
  }),
}
