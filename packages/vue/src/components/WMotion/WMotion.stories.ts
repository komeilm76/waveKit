import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WCard from '../WCard/WCard.vue'
import WPresence from '../WPresence/WPresence.vue'
import WMotion from './WMotion.vue'

const meta = {
  title: 'Motion/WMotion',
  component: WMotion,
  parameters: {
    docs: {
      description: {
        component: [
          '**Declarative, interruptible spring motion.** Describe *poses* (`initial`, `animate`, `hover`, `press`, `focus`, `inView`, `exit`)',
          'and WaveKit animates between them with the theme’s spring tokens, encoded as CSS `linear()` and played by WAAPI on the compositor.',
          'Interrupting an animation keeps its velocity. Hover ignores touch, so phones get no sticky hover. Press also works with Enter and Space.',
          'Focus counts only when it is `:focus-visible`. Under reduced motion, position changes are instant and fades become short.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WMotion>
export default meta
type Story = StoryObj<typeof meta>

export const Gestures: Story = {
  name: 'Hover / press / focus',
  render: () => ({
    components: { WMotion },
    template: `<div class="sb-row" style="gap: 32px; padding: 32px">
      <WMotion as="button" class="sb-tile" :hover="{ scale: 1.06, y: -4 }" :press="{ scale: 0.94 }" :focus="{ scale: 1.04 }">Spring button</WMotion>
      <WMotion as="button" class="sb-tile" :hover="{ rotate: 6 }" :press="{ rotate: -6, scale: 0.9 }">Wobble</WMotion>
      <WMotion as="button" class="sb-tile" :hover="{ rotateX: 18, rotateY: -18, z: 30 }" style="perspective: 600px">3D</WMotion>
    </div>`,
  }),
}

export const Interruptible: Story = {
  name: 'Interruptible (keeps velocity)',
  render: () => ({
    components: { WMotion, WButton },
    setup() {
      const at = ref(0)
      return { at, pose: computed(() => ({ x: at.value * 220, rotate: at.value * 180, radius: at.value ? 48 : 12 })) }
    },
    template: `<div class="sb-col" style="padding: 24px">
      <p style="margin:0">Click quickly: the box reverses from its current speed instead of jumping.</p>
      <div class="sb-row"><WButton @click="at = at ? 0 : 1">Toggle</WButton></div>
      <WMotion :animate="pose" style="inline-size: 80px; block-size: 80px; background: var(--wk-color-primary)" />
    </div>`,
  }),
}

export const EnterExit: Story = {
  name: 'Enter / exit with presence',
  render: () => ({
    components: { WMotion, WPresence, WButton },
    setup: () => ({ shown: ref(true) }),
    template: `<div class="sb-col" style="padding: 24px; min-block-size: 220px">
      <div class="sb-row"><WButton @click="shown = !shown">{{ shown ? 'Hide' : 'Show' }}</WButton></div>
      <WPresence>
        <WMotion v-if="shown" :initial="{ opacity: 0, scale: 0.8, y: 30, blur: 8 }" :animate="{ opacity: 1, scale: 1, y: 0, blur: 0 }"
          :exit="{ opacity: 0, scale: 0.9, y: -12 }" class="sb-tile" style="inline-size: 240px">Hello 👋</WMotion>
      </WPresence>
    </div>`,
  }),
}

export const InView: Story = {
  name: 'Reveal in view',
  render: () => ({
    components: { WMotion },
    template: `<div tabindex="0" role="region" aria-label="Scrollable sections" style="block-size: 360px; overflow: auto; padding: 24px" class="sb-col">
      <p>Scroll ↓</p><div style="block-size: 320px" />
      <WMotion v-for="i in 6" :key="i" :initial="{ opacity: 0, y: 40, scale: 0.96 }" :in-view="{ opacity: 1, y: 0, scale: 1 }"
        :in-view-options="{ amount: 0.4 }" class="sb-tile">Section {{ i }}</WMotion>
    </div>`,
  }),
}

const photos = [
  { id: 'a', title: 'Dolomites', hue: 210 },
  { id: 'b', title: 'Lofoten', hue: 280 },
  { id: 'c', title: 'Atacama', hue: 20 },
  { id: 'd', title: 'Patagonia', hue: 150 },
]
export const SharedLayout: Story = {
  name: 'Shared element: card → dialog',
  parameters: { layout: 'fullscreen' },
  render: () => ({
    components: { WMotion, WPresence, WCard, WButton },
    setup() {
      const open = ref<string | null>(null)
      const current = computed(() => photos.find((p) => p.id === open.value))
      const bg = (h: number) => `linear-gradient(135deg, oklch(70% 0.15 ${h}), oklch(45% 0.15 ${h + 40}))`
      return { open, current, photos, bg }
    },
    template: `<div style="padding: 24px; min-block-size: 100vh; box-sizing: border-box">
      <p style="margin-top:0">Tap a card. The same element grows into the dialog (FLIP plus springs), then returns to its exact place when you close it.</p>
      <div class="sb-grid">
        <WMotion v-for="p in photos" :key="p.id" as="button" :layout-id="'photo-' + p.id" :hover="{ y: -4 }" :press="{ scale: 0.97 }"
          @click="open = p.id" :style="{ background: bg(p.hue), aspectRatio: '4 / 3', border: 0, borderRadius: '20px', color: 'white', font: '600 20px var(--wk-font-sans)', cursor: 'pointer' }">
          {{ p.title }}
        </WMotion>
      </div>
      <WPresence>
        <WMotion v-if="current" key="scrim" :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :exit="{ opacity: 0 }" @click="open = null"
          style="position: fixed; inset: 0; background: rgb(0 0 0 / .45)" />
      </WPresence>
      <div v-if="current" role="dialog" aria-modal="true" :aria-label="current.title" @keydown.esc="open = null"
        style="position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none">
        <WMotion :layout-id="'photo-' + current.id" :style="{ background: bg(current.hue), inlineSize: 'min(640px, 92vw)', aspectRatio: '16 / 10', borderRadius: '32px', pointerEvents: 'auto', display: 'grid', alignContent: 'end', padding: '24px', boxSizing: 'border-box', color: 'white' }">
          <h2 style="margin: 0 0 12px">{{ current.title }}</h2>
          <div><WButton variant="tonal" @click="open = null">Close</WButton></div>
        </WMotion>
      </div>
    </div>`,
  }),
}
