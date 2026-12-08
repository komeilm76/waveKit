import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { vReveal } from '../../directives/reveal.ts'
import WScrollProgress from '../WScrollProgress/WScrollProgress.vue'
import WStackCards from './WStackCards.vue'

const meta = {
  title: 'Motion/Scroll',
  component: WStackCards,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Scroll-driven effects. Each one uses CSS `animation-timeline` on the compositor where the browser supports it, and a rAF-coalesced passive fallback elsewhere. `v-reveal` scrubs the WaveKit keyframes with scroll position, and `WStackCards` deals cards like a deck.',
      },
    },
  },
} satisfies Meta<typeof WStackCards>
export default meta
type Story = StoryObj<typeof meta>

const colors = [260, 200, 140, 30, 330]
export const StackingCards: Story = {
  render: () => ({
    components: { WStackCards, WScrollProgress },
    setup: () => ({ colors }),
    template: `<div>
      <WScrollProgress fixed />
      <div style="max-inline-size: 640px; margin: 0 auto; padding: 24px">
        <h2>Stacking cards ↓</h2><p>Each card sticks slightly below the previous one, and the cards behind it recede.</p>
        <WStackCards :top="48" :offset="18">
          <article v-for="(h, i) in colors" :key="i" :style="{ blockSize: '320px', borderRadius: '28px', padding: '28px', boxSizing: 'border-box', color: 'white',
            background: 'linear-gradient(135deg, oklch(62% 0.17 ' + h + '), oklch(42% 0.15 ' + (h + 40) + '))', boxShadow: '0 -8px 30px rgb(0 0 0 / .15)' }">
            <h3 style="margin: 0; font-size: 28px">Chapter {{ i + 1 }}</h3>
          </article>
        </WStackCards>
        <div style="block-size: 80vh" />
      </div>
    </div>`,
  }),
}

export const RevealOnScroll: Story = {
  name: 'v-reveal (scroll-scrubbed)',
  render: () => ({
    directives: { reveal: vReveal },
    template: `<div style="max-inline-size: 640px; margin: 0 auto; padding: 24px">
      <p>Scroll ↓ — in Chromium the animation follows the scrollbar (scrub back up). Other browsers play it once.</p>
      <div style="block-size: 60vh" />
      <div v-for="p in ['fade-in-up', 'scale-in', 'blur-in', 'flip-in-x', 'fade-in-left', 'zoom-in']" :key="p" v-reveal="p" class="sb-tile" style="margin-block: 24px; block-size: 160px">{{ p }}</div>
      <img v-reveal="'scale-in'" class="wk-scroll-parallax" alt="" style="inline-size: 100%; block-size: 240px; border-radius: 24px; background: linear-gradient(135deg, #7f5af0, #2cb67d)" />
      <div style="block-size: 60vh" />
    </div>`,
  }),
}
