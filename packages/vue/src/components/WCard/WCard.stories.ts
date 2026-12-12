import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WGlass from '../WGlass/WGlass.vue'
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

/** A landscape wallpaper for the glass gallery: day for the light theme, dusk for the dark one. Ridges,
 * a sun and the lake's ripples give the glass edges to bend: refraction over a flat colour is invisible. */
const wallpaper = (dark: boolean) => {
  const c = dark
    ? { sky: ['#140f3a', '#4b2380', '#e2687a', '#ffb877'], sun: '#ffd8a0', far: '#8a3f86', mid: '#4f2470', near: '#22123f', lake: '#2b1850', ripple: 'rgba(255,190,140,.55)', star: 'rgba(255,255,255,.8)' }
    : { sky: ['#2f86ef', '#5fb0ff', '#a9dcff', '#e9f7ff'], sun: '#fff6cf', far: '#7c9ee0', mid: '#4f8a7e', near: '#2f7a4c', lake: '#3d9be9', ripple: 'rgba(255,255,255,.7)', star: 'rgba(255,255,255,0)' }
  const stars = dark ? Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 137) % 1600}" cy="${(i * 71) % 380}" r="${i % 3 ? 1.2 : 2}" fill="${c.star}"/>`).join('') : ''
  const clouds = dark ? '' : [[260, 160, 120], [520, 110, 80], [1180, 190, 140], [1420, 120, 90]].map(([x, y, r]) => `<g fill="rgba(255,255,255,.85)"><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r! * 0.32}"/><ellipse cx="${x! - r! * 0.35}" cy="${y! - r! * 0.18}" rx="${r! * 0.45}" ry="${r! * 0.3}"/><ellipse cx="${x! + r! * 0.3}" cy="${y! - r! * 0.22}" rx="${r! * 0.5}" ry="${r! * 0.34}"/></g>`).join('')
  const ripples = Array.from({ length: 26 }, (_, i) => `<rect x="${(i * 211) % 1400}" y="${640 + i * 14}" width="${120 + ((i * 53) % 220)}" height="3" rx="1.5" fill="${c.ripple}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sky[0]}"/><stop offset=".35" stop-color="${c.sky[1]}"/><stop offset=".55" stop-color="${c.sky[2]}"/><stop offset=".64" stop-color="${c.sky[3]}"/></linearGradient></defs><rect width="1600" height="1000" fill="url(#s)"/>${stars}<circle cx="1120" cy="520" r="120" fill="${c.sun}"/>${clouds}<path d="M0 560 L160 420 L300 520 L470 360 L640 520 L780 430 L960 560 L1120 410 L1300 540 L1450 440 L1600 520 V640 H0Z" fill="${c.far}"/><path d="M0 600 L220 480 L380 590 L560 470 L760 610 L940 500 L1140 620 L1340 520 L1600 610 V660 H0Z" fill="${c.mid}"/><rect y="640" width="1600" height="360" fill="${c.lake}"/>${ripples}<path d="M0 1000 V800 Q240 720 520 820 T1040 800 T1600 760 V1000Z" fill="${c.near}"/></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") center / cover no-repeat`
}

/**
 * Liquid Glass cards over a busy wallpaper (switch the toolbar theme for the dusk/dark version). The
 * glass is nearly clear: its rim gathers the wallpaper just outside the card and bends it in (edge
 * adhesion), a thin hairline lit from the top-left separates it from the backdrop, and the media sits
 * inset in the glass with concentric corners so the rim runs unbroken. Text uses the theme's colours,
 * which the glass's material keeps legible over anything.
 */
export const GlassGallery: Story = {
  args: { variant: 'glass', tilt: true, interactive: true },
  parameters: { layout: 'fullscreen' },
  render: (args, ctx) => ({
    components: { WCard, WButton, WGlass },
    setup: () => ({
      args,
      backdrop: wallpaper(ctx.globals.theme === 'dark'),
      heart: iconSvg(icons.heart),
      items: [
        { h: 20, title: 'Dolomites', sub: '12 places · Updated today', count: '24 photos' },
        { h: 140, title: 'Lake Bled', sub: '5 places · Shared with Mia', count: '9 photos' },
        { h: 260, title: 'Night skies', sub: '8 places · Long exposures', count: '31 photos' },
        { h: 320, title: 'Coastline', sub: '3 places · Spring trip', count: '12 photos' },
      ].map((it, i) => ({ ...it, i, img: art(it.h) })),
    }),
    template: `<div :style="{ minBlockSize: '100vh', display: 'grid', placeItems: 'center', padding: '22vh 0 48px', background: backdrop }">
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr)); gap: 24px; inline-size: min(1080px, 90vw)">
        <WCard v-for="it in items" :key="it.i" v-bind="args" :title="it.title" :subtitle="it.sub" class="wk-animate wk-animate--fade-in-up" :style="{ '--wk-stagger-index': it.i, '--wk-card-radius': '28px' }">
          <template #media>
            <img :src="it.img" alt="" />
            <WGlass as="span" tint="dark" :radius="999" :bezel="10" :thickness="14" :blur="3" style="position: absolute; inset-block-end: 10px; inset-inline-start: 10px; padding: 4px 10px; font: 500 12px/16px var(--wk-font-sans)">{{ it.count }}</WGlass>
          </template>
          <template #trailing><WButton icon variant="text" color="neutral" :aria-label="'Favourite ' + it.title"><template #leading><span v-html="heart" /></template></WButton></template>
        </WCard>
      </div></div>`,
  }),
}

const avatarImg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#00897b"/><text x="20" y="26" font-family="sans-serif" font-size="16" fill="#fff" text-anchor="middle">MK</text></svg>')}`

/**
 * The built-in M3 card header: `title` (a real heading, `heading-level`) and `subtitle`, an avatar in
 * `leading` and an overflow button in `trailing`. On a clickable card the trailing button stays its own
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

/** `orientation="horizontal"`: media at the inline start (mirrored in RTL), as wide as `--wk-card-media-size` (40 %). */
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

/** `loading`: an indeterminate bar along the top edge, `aria-busy` on the card. */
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
