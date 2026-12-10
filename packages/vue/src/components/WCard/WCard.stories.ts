import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WCard from './WCard.vue'

const art = (hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 225"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 90% 65%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 80% 45%)"/></linearGradient></defs><rect width="400" height="225" fill="url(#g)"/><circle cx="300" cy="70" r="40" fill="rgba(255,255,255,.55)"/><path d="M0 225 L120 110 L210 190 L280 130 L400 225Z" fill="rgba(0,0,0,.25)"/></svg>`)}`

const meta = {
  title: 'Components/Card',
  component: WCard,
  args: { variant: 'elevated', interactive: false, tilt: false, glare: true, tiltMax: 8, padding: 'md', mediaRatio: '16 / 9', disabled: false, loading: false, orientation: 'vertical' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['elevated', 'filled', 'outlined', 'glass'] },
    padding: { control: 'inline-radio', options: ['none', 'sm', 'md', 'lg'] },
    orientation: { control: 'inline-radio', options: ['vertical', 'horizontal'] },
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
          'The built-in header takes `title` / `subtitle` (a real heading) with `leading` (avatar) and `trailing` (menu) slots;',
          '`orientation="horizontal"` puts the media beside the content; `loading` shows a bar along the top edge.',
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

const avatarImg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#00897b"/><text x="20" y="26" font-family="sans-serif" font-size="16" fill="#fff" text-anchor="middle">MK</text></svg>')}`

/**
 * The built-in M3 card header: \`title\` (a real heading, \`heading-level\`) and \`subtitle\`, an avatar in
 * \`leading\` and an overflow button in \`trailing\`. On a clickable card the trailing button stays its own
 * control (the card's primary action becomes a stretched overlay named by the title).
 */
export const Header: Story = {
  render: () => ({
    components: { WCard, WButton },
    setup: () => ({ img: art(260), avatarImg, more: iconSvg(icons.more) }),
    template: `<div class="sb-grid" style="inline-size: min(720px, var(--sb-avail))">
      <WCard title="Dolomites trail" subtitle="12 km · 4 h · Moderate">
        <template #leading><img :src="avatarImg" alt="" /></template>
        <template #trailing><WButton icon variant="text" color="neutral" aria-label="More options"><template #leading><span v-html="more" /></template></WButton></template>
        Ridge walk with views over three valleys. Best in early autumn.
      </WCard>
      <WCard variant="outlined" interactive title="Lago di Braies" subtitle="Clickable card · trailing menu">
        <template #media><img :src="img" alt="" /></template>
        <template #trailing><WButton icon variant="text" color="neutral" aria-label="More options"><template #leading><span v-html="more" /></template></WButton></template>
        Easy loop around the lake.
      </WCard>
    </div>`,
  }),
}

/** \`orientation="horizontal"\`: media at the inline start (mirrored in RTL), as wide as \`--wk-card-media-size\` (40 %). */
export const Horizontal: Story = {
  render: () => ({
    components: { WCard, WButton },
    setup: () => ({ img: art(140), img2: art(320) }),
    template: `<div style="display: grid; gap: 16px; inline-size: min(560px, var(--sb-avail))">
      <WCard orientation="horizontal" media-ratio="1" title="Seiser Alm" subtitle="Meadow walk · 6 km">
        <template #media><img :src="img" alt="" /></template>
        Europe's largest high-alpine meadow, gentle paths and huts.
        <template #actions><WButton variant="text">Details</WButton><WButton variant="tonal">Save</WButton></template>
      </WCard>
      <WCard orientation="horizontal" variant="filled" href="#tre-cime" media-ratio="4 / 3" style="--wk-card-media-size: 120px" title="Tre Cime" subtitle="Link card · 120 px media">
        <template #media><img :src="img2" alt="" /></template>
      </WCard>
    </div>`,
  }),
}

/** \`loading\`: an indeterminate bar along the top edge, \`aria-busy\` on the card. */
export const Loading: Story = {
  render: () => ({
    components: { WCard },
    setup: () => ({ img: art(40) }),
    template: `<WCard loading title="Fetching conditions…" subtitle="Updated every 10 minutes" style="inline-size: min(320px, var(--sb-avail))">
      <template #media><img :src="img" alt="" /></template>
      Snow, wind and hut opening times.
    </WCard>`,
  }),
}
