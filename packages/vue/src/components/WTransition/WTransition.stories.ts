import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WCard from '../WCard/WCard.vue'
import WTransition from './WTransition.vue'
import { transitionPresets } from './types.ts'

const meta = {
  title: 'Effects/Transitions',
  component: WTransition,
  args: { name: 'fade-up', spring: true, stagger: 40 },
  argTypes: { name: { control: 'select', options: transitionPresets }, mode: { control: 'inline-radio', options: ['default', 'out-in', 'in-out'] } },
  parameters: {
    docs: {
      description: {
        component: [
          'Enter and leave presets for `<Transition>` and `<TransitionGroup>`. **Entrances use a spatial spring**, compiled to CSS `linear()`,',
          'so they run on the compositor. **Exits are shorter and accelerate away**, because users care about what comes next.',
          'Groups get **staggered** cascades and **FLIP move** animations automatically. Under reduced motion every preset',
          'turns into a cross-fade: the meaning stays, the movement goes. Toggle *Motion* in the toolbar to compare the expressive and standard springs.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WTransition>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTransition, WButton, WCard },
    setup: () => ({ args, show: ref(true) }),
    template: `<div class="sb-col" style="align-items: center; min-block-size: 260px">
      <WButton @click="show = !show">{{ show ? 'Hide' : 'Show' }}</WButton>
      <WTransition v-bind="args" :group="false"><WCard v-if="show" style="inline-size: 260px"><strong>{{ args.name }}</strong><p style="margin: 4px 0 0">Spring-driven entrance.</p></WCard></WTransition>
    </div>`,
  }),
}

export const AllPresets: Story = {
  render: () => ({
    components: { WTransition, WButton },
    setup: () => ({ show: ref(true), presets: transitionPresets }),
    template: `<div class="sb-col" style="align-items: center">
      <WButton @click="show = !show">Toggle all</WButton>
      <div class="sb-grid" style="inline-size: min(900px, 92vw); grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); perspective: 800px">
        <div v-for="p in presets" :key="p" style="block-size: 90px; display: grid; place-items: center; border: 1px dashed var(--wk-color-outline-variant); border-radius: 16px; overflow: hidden">
          <WTransition :name="p"><div v-if="show" style="padding: 12px 16px; border-radius: 12px; background: var(--wk-color-primary-container); color: var(--wk-color-on-primary-container); font: 500 13px var(--wk-font-sans)">{{ p }}</div></WTransition>
        </div>
      </div></div>`,
  }),
}

export const StaggeredList: Story = {
  render: (args) => ({
    components: { WTransition, WButton },
    setup() {
      let next = 6
      const items = ref([1, 2, 3, 4, 5])
      const add = () => items.value.splice(Math.floor(Math.random() * (items.value.length + 1)), 0, next++)
      const remove = (id: number) => (items.value = items.value.filter((i) => i !== id))
      const shuffle = () => (items.value = [...items.value].sort(() => Math.random() - 0.5))
      return { args, items, add, remove, shuffle }
    },
    template: `<div class="sb-col" style="inline-size: min(360px, var(--sb-avail))">
      <div class="sb-row"><WButton size="sm" @click="add">Add</WButton><WButton size="sm" variant="tonal" @click="shuffle">Shuffle</WButton></div>
      <WTransition v-bind="args" group tag="ul" appear style="list-style: none; margin: 0; padding: 0; display: grid; gap: 8px">
        <li v-for="(i, idx) in items" :key="i" :data-index="idx" style="display: flex; justify-content: space-between; align-items: center; padding-block: 8px; padding-inline: 16px 8px; border-radius: 12px; background: var(--wk-color-surface-container-high)">
          Item {{ i }} <WButton size="xs" variant="text" color="error" @click="remove(i)">Remove</WButton>
        </li>
      </WTransition></div>`,
  }),
}
