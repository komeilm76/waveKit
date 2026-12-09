import { getSpring, settleTime, springProgress, springTokenNames, type MotionScheme } from '@wavekit/core'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WButton from '../components/WButton/WButton.vue'

const meta = {
  title: 'Foundations/Motion',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'WaveKit motion follows Material 3 Expressive’s **spring tokens**: `{fast|default|slow}-{spatial|effects}`.',
          '*Spatial* springs (position, size, radius) may overshoot. *Effects* springs (colour, opacity) never do.',
          'Every token is solved analytically and compiled to CSS `linear()`, so the motion is real physics with no JavaScript per frame.',
        ].join(' '),
      },
    },
  },
} satisfies Meta
export default meta

const path = (scheme: MotionScheme, name: (typeof springTokenNames)[number], w = 240, h = 120) => {
  const spring = getSpring(name, scheme)
  const T = settleTime(spring)
  const pts: string[] = []
  for (let i = 0; i <= 80; i++) {
    const t = (i / 80) * T
    const y = springProgress(spring, t)
    pts.push(`${((i / 80) * w).toFixed(1)},${(h - y * (h * 0.75) - h * 0.1).toFixed(1)}`)
  }
  return { d: `M${pts.join(' L')}`, ms: Math.round(T * 1000) }
}

export const SpringTokens: StoryObj = {
  render: (_args, ctx) => ({
    setup() {
      const scheme = computed(() => (ctx.globals.motion ?? 'expressive') as MotionScheme)
      const curves = computed(() => springTokenNames.map((n) => ({ n, ...path(scheme.value, n) })))
      return { curves, scheme }
    },
    template: `<div><p class="sb-label">Scheme: {{ scheme }} (switch in toolbar)</p>
      <div class="sb-grid" style="grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))">
        <figure v-for="c in curves" :key="c.n" style="margin: 0; padding: 12px; border-radius: 16px; background: var(--wk-color-surface-container)">
          <svg viewBox="0 0 240 120" style="inline-size: 100%; overflow: visible">
            <line x1="0" x2="240" y1="21" y2="21" stroke="var(--wk-color-outline-variant)" stroke-dasharray="4 4" />
            <path :d="c.d" fill="none" stroke="var(--wk-color-primary)" stroke-width="2.5" stroke-linecap="round" />
          </svg>
          <figcaption style="font: 500 13px var(--wk-font-sans)">{{ c.n }} · <span style="color: var(--wk-color-on-surface-variant)">{{ c.ms }} ms</span></figcaption>
        </figure></div></div>`,
  }),
}

export const SpringRace: StoryObj = {
  render: () => ({
    components: { WButton },
    setup: () => ({ on: ref(false), names: ['fast-spatial', 'default-spatial', 'slow-spatial'] }),
    template: `<div class="sb-col" style="inline-size: min(640px, var(--sb-avail))">
      <WButton @click="on = !on">Run</WButton>
      <div v-for="n in names" :key="n" style="position: relative; block-size: 56px; border-radius: 28px; background: var(--wk-color-surface-container)">
        <div :style="{ position: 'absolute', insetBlock: '4px', insetInlineStart: '4px', inlineSize: '48px', borderRadius: '24px', background: 'var(--wk-color-primary)',
          transform: on ? 'translateX(calc(min(640px, var(--sb-avail)) - 56px))' : 'none',
          transition: 'transform var(--wk-spring-' + n + '-duration) var(--wk-spring-' + n + ')' }" />
        <span style="position: absolute; inset-inline-start: 64px; inset-block: 0; display: grid; align-items: center; font: 500 13px var(--wk-font-sans)">{{ n }}</span>
      </div></div>`,
  }),
}

export const ShapeMorph: StoryObj = {
  name: 'Shape morph & perspective',
  render: () => ({
    setup: () => ({ flipped: ref(false), round: ref(false) }),
    template: `<div class="sb-row" style="gap: 48px">
      <button @click="round = !round" :style="{ inlineSize: '120px', blockSize: '120px', border: 0, cursor: 'pointer', background: 'var(--wk-color-tertiary-container)', color: 'var(--wk-color-on-tertiary-container)',
        borderRadius: round ? '60px' : '16px', transform: round ? 'rotate(45deg) scale(.9)' : 'none',
        transition: 'border-radius var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial), transform var(--wk-spring-default-spatial-duration) var(--wk-spring-default-spatial)' }">Tap to morph</button>
      <div style="perspective: 800px">
        <button @click="flipped = !flipped" aria-label="Flip card" :style="{ position: 'relative', inlineSize: '160px', blockSize: '220px', border: 0, padding: 0, background: 'none', cursor: 'pointer',
          transformStyle: 'preserve-3d', transform: flipped ? 'rotateY(180deg)' : 'none', transition: 'transform var(--wk-spring-slow-spatial-duration) var(--wk-spring-slow-spatial)' }">
          <span style="position: absolute; inset: 0; display: grid; place-items: center; border-radius: 20px; backface-visibility: hidden; background: var(--wk-color-primary); color: var(--wk-color-on-primary); font: 600 18px var(--wk-font-sans)">Front</span>
          <span style="position: absolute; inset: 0; display: grid; place-items: center; border-radius: 20px; backface-visibility: hidden; transform: rotateY(180deg); background: var(--wk-color-secondary-container); color: var(--wk-color-on-secondary-container); font: 600 18px var(--wk-font-sans)">Back</span>
        </button>
      </div></div>`,
  }),
}

export const AttentionSeekers: StoryObj = {
  render: () => ({
    setup() {
      const list = ['pulse', 'heartbeat', 'shake-x', 'head-shake', 'wobble', 'jello', 'rubber-band', 'tada', 'bounce', 'flash']
      const active = ref<string | null>(null)
      const play = (n: string) => {
        active.value = null
        requestAnimationFrame(() => (active.value = n))
      }
      return { list, active, play }
    },
    template: `<div class="sb-row">
      <button v-for="n in list" :key="n" @click="play(n)" :class="['wk-animate', active === n && 'wk-animate--' + n]" @animationend="active = null"
        style="padding: 12px 16px; border: 0; border-radius: 12px; background: var(--wk-color-secondary-container); color: var(--wk-color-on-secondary-container); font: 500 13px var(--wk-font-sans); cursor: pointer">{{ n }}</button>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'Animate.css-style utilities. They carry no information, so they are **removed** under reduced motion, not just shortened.' } } },
}
