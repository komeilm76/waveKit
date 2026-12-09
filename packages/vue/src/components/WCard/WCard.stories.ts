import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WCard from './WCard.vue'

const art = (hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 225"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 90% 65%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 80% 45%)"/></linearGradient></defs><rect width="400" height="225" fill="url(#g)"/><circle cx="300" cy="70" r="40" fill="rgba(255,255,255,.55)"/><path d="M0 225 L120 110 L210 190 L280 130 L400 225Z" fill="rgba(0,0,0,.25)"/></svg>`)}`

const meta = {
  title: 'Components/Card',
  component: WCard,
  args: { variant: 'elevated', interactive: false, tilt: false, glare: true, tiltMax: 8, padding: 'md', mediaRatio: '16 / 9', disabled: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['elevated', 'filled', 'outlined', 'glass'] },
    padding: { control: 'inline-radio', options: ['none', 'sm', 'md', 'lg'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'A surface for related content. `interactive` makes the **whole card one target**: hover lift (mouse only), press',
          'squish, ripple, keyboard focus. `tilt` adds a spring-driven **3D perspective tilt** with a moving glare and parallax',
          'depth on the media layer. Tilt runs for mouse and pen only, because tilting under a finger feels broken, and is disabled under reduced motion.',
          '`mediaRatio` reserves space for the image up front, so there is no layout shift.',
          '`disabled` turns off the primary action (announced as disabled, not focusable) and dims the content to 38 %;',
          'buttons in the `actions` slot are yours, so disable them too.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WCard>
export default meta
type Story = StoryObj<typeof meta>

const template = `<WCard v-bind="args" style="inline-size: min(320px, var(--sb-avail))">
  <template #media><img :src="img" alt="Abstract mountains at sunset" /></template>
  <template #header><h3 style="margin:0; font-size: var(--wk-type-title-lg-size)">Dolomites trail</h3>
    <p style="margin:4px 0 0; color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-sm-size)">12 km · 4 h · Moderate</p></template>
  <p style="margin:0">Ridge walk with views over three valleys. Best in early autumn.</p>
  <template #actions><WButton variant="text">Details</WButton><WButton variant="tonal">Save</WButton></template>
</WCard>`

export const Playground: Story = {
  render: (args) => ({ components: { WCard, WButton }, setup: () => ({ args, img: art(20) }), template }),
}

export const Interactive: Story = { ...Playground, args: { interactive: true } }
export const Tilt3D: Story = { ...Playground, args: { tilt: true, interactive: true, tiltMax: 10 }, name: '3D tilt + glare' }

export const Variants: Story = {
  render: (args) => ({
    components: { WCard },
    setup: () => ({ args, variants: ['elevated', 'filled', 'outlined'] }),
    template: `<div class="sb-grid" style="inline-size: min(800px, var(--sb-avail))">
      <WCard v-for="v in variants" :key="v" v-bind="args" :variant="v" interactive>
        <template #header><strong style="text-transform: capitalize">{{ v }}</strong></template>
        Hover me with a mouse, press me with a finger.
      </WCard></div>`,
  }),
}

export const Disabled: Story = {
  render: (args) => ({
    components: { WCard, WButton },
    setup: () => ({ args, variants: ['elevated', 'filled', 'outlined'], img: art(200) }),
    template: `<div class="sb-grid" style="inline-size: min(800px, var(--sb-avail))">
      <WCard v-for="v in variants" :key="v" v-bind="args" :variant="v" interactive disabled media-ratio="21 / 9">
        <template #media><img :src="img" alt="" /></template>
        <template #header><strong style="text-transform: capitalize">{{ v }}</strong></template>
        Unavailable until the trail reopens.
        <template #actions><WButton variant="text" disabled>Notify me</WButton></template>
      </WCard></div>`,
  }),
}

export const GlassGallery: Story = {
  args: { variant: 'glass', tilt: true, interactive: true },
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    components: { WCard },
    setup: () => ({ args, items: [20, 140, 260, 320].map((h, i) => ({ h, img: art(h), i })), heart: iconSvg(icons.heart) }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh"><div class="sb-grid" style="inline-size: min(1000px, 92vw)">
      <WCard v-for="it in items" :key="it.i" v-bind="args" class="wk-animate wk-animate--fade-in-up" :style="{ '--wk-stagger-index': it.i }">
        <template #media><img :src="it.img" alt="" /></template>
        <template #header><strong style="color: white">Collection {{ it.i + 1 }}</strong></template>
        <span style="color: rgb(255 255 255 / .85)">Frosted surface with spring tilt.</span>
      </WCard></div></div>`,
  }),
}
