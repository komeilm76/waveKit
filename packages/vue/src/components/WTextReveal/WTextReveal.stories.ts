import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WTextReveal from './WTextReveal.vue'

const meta = {
  title: 'Motion/Text Reveal',
  component: WTextReveal,
  args: { text: 'Interfaces that feel alive, and stay accessible.', as: 'h2', by: 'word', effect: 'mask', trigger: 'mount' },
  argTypes: {
    by: { control: 'inline-radio', options: ['word', 'char'] },
    effect: { control: 'inline-radio', options: ['fade-up', 'blur', 'mask', 'fade'] },
    trigger: { control: 'inline-radio', options: ['mount', 'in-view'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Word or character reveals with a capped stagger. Splitting is grapheme-aware, so emoji, accents and Indic scripts stay intact. Screen readers read one hidden copy of the sentence instead of letter-by-letter fragments.',
      },
    },
  },
} satisfies Meta<typeof WTextReveal>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTextReveal, WButton },
    setup: () => ({ args, k: ref(0) }),
    template: `<div style="padding: 24px"><WButton variant="tonal" @click="k++">Replay</WButton>
      <WTextReveal :key="k" v-bind="args" style="font: 700 clamp(28px, 5vw, 56px)/1.15 var(--wk-font-display); max-inline-size: 18ch" /></div>`,
  }),
}

export const Effects: Story = {
  render: () => ({
    components: { WTextReveal, WButton },
    setup: () => ({ k: ref(0) }),
    template: `<div class="sb-col" style="padding: 24px; font: 600 28px/1.25 var(--wk-font-display)">
      <div><WButton variant="tonal" @click="k++">Replay</WButton></div>
      <template v-for="e in ['fade-up', 'blur', 'mask', 'fade']" :key="e + k">
        <WTextReveal :effect="e" trigger="mount" :text="'Effect: ' + e + ' — smooth & readable ✨'" />
      </template>
      <WTextReveal :key="'c' + k" by="char" effect="blur" trigger="mount" text="Character by character" />
    </div>`,
  }),
}
