import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WImg from './WImg.vue'

/** A self-contained landscape (no network in Storybook or tests). */
const art = (hue: number, w = 1600, h = 900) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 80% 72%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 70% 88%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#s)"/><circle cx="${w * 0.72}" cy="${h * 0.3}" r="${h * 0.11}" fill="hsl(${(hue + 180) % 360} 90% 92%)"/><path d="M0 ${h} L${w * 0.28} ${h * 0.46} L${w * 0.5} ${h * 0.74} L${w * 0.7} ${h * 0.52} L${w} ${h}Z" fill="hsl(${hue} 40% 30%)"/><path d="M0 ${h} L${w * 0.18} ${h * 0.7} L${w * 0.42} ${h} Z" fill="hsl(${hue} 35% 20%)"/></svg>`)}`
/** The same scene as a 16 × 9 thumbnail: what a server would send as the blurred preview. */
const thumb = (hue: number) => art(hue, 16, 9)
const broken = 'data:image/png;base64,AAAA'

const meta = {
  title: 'Components/Image',
  component: WImg,
  args: { src: art(210), alt: 'Mountains under a pale sky', aspectRatio: '16/9', fit: 'cover', rounded: 'lg', width: 360, transition: true },
  argTypes: {
    fit: { control: 'inline-radio', options: ['cover', 'contain', 'fill', 'none', 'scale-down'] },
    rounded: { control: 'select', options: ['none', 'xs', 'sm', 'md', 'lg', 'xl', 'full'] },
    loading: { control: 'inline-radio', options: ['lazy', 'eager'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'A responsive image that loads gracefully: a reserved box (aspect ratio or width × height, so nothing shifts), a fade-in once decoded over a blurred preview, a placeholder or a tonal surface, an error state, `srcset`/`<picture>` sources, `object-fit`, a legibility gradient and overlaid content. `alt` is required ("" for decorative images).',
      },
    },
  },
} satisfies Meta<typeof WImg>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const FitAndRatio: Story = {
  render: () => ({
    components: { WImg },
    setup: () => ({ src: art(28, 900, 1200), fits: ['cover', 'contain', 'fill', 'scale-down'] as const }),
    template: `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; max-width: 680px">
      <figure v-for="f in fits" :key="f" style="margin: 0">
        <WImg :src="src" alt="A portrait-format mountain scene" aspect-ratio="1" :fit="f" rounded="md" />
        <figcaption style="font: var(--wk-type-label-md-size) / 1.4 var(--wk-font-sans); margin-block-start: 6px">fit="{{ f }}"</figcaption>
      </figure>
    </div>`,
  }),
}

/** Click "Load" to watch the blurred preview, the placeholder and the tonal surface hand over to the image. */
export const Loading: Story = {
  render: () => ({
    components: { WImg, WButton },
    setup: () => {
      const loaded = ref(false)
      return { loaded, src: art(150), thumb: thumb(150), art2: art(300) }
    },
    template: `<div style="display: grid; gap: 16px; max-width: 760px">
      <div><WButton @click="loaded = !loaded">{{ loaded ? 'Reset' : 'Load' }}</WButton></div>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px">
        <WImg :src="loaded ? src : undefined" :lazy-src="thumb" alt="Green hills (blurred preview first)" aspect-ratio="16/9" rounded="md" />
        <WImg :src="loaded ? art2 : undefined" alt="Purple hills (placeholder first)" aspect-ratio="16/9" rounded="md">
          <template #placeholder><span style="font: var(--wk-type-label-lg-size) / 1 var(--wk-font-sans)">Loading…</span></template>
        </WImg>
        <WImg :src="loaded ? src : undefined" alt="Green hills (tonal surface first)" aspect-ratio="16/9" rounded="md" />
      </div>
    </div>`,
  }),
}

export const Broken: Story = {
  render: () => ({
    components: { WImg },
    setup: () => ({ broken }),
    template: `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; max-width: 760px">
      <WImg :src="broken" alt="A photo that failed to load" aspect-ratio="16/9" rounded="md" />
      <WImg :src="broken" alt="A photo that failed to load" aspect-ratio="16/9" rounded="md">
        <template #error><span style="font: var(--wk-type-body-md-size) / 1.4 var(--wk-font-sans); padding: 16px; text-align: center">This photo is unavailable</span></template>
      </WImg>
    </div>`,
  }),
}

export const Overlay: Story = {
  render: () => ({
    components: { WImg },
    setup: () => ({ src: art(20) }),
    template: `<WImg :src="src" alt="" aspect-ratio="16/9" rounded="xl" gradient="to top, rgb(0 0 0 / 0.7), transparent 55%" :width="420">
      <div style="margin-block-start: auto; padding: 20px; color: #fff; font-family: var(--wk-font-sans)">
        <div style="font: var(--wk-type-label-md-size) / 1.4 var(--wk-font-sans); letter-spacing: 0.04em; text-transform: uppercase">Travel</div>
        <div style="font: var(--wk-type-title-lg-size) / 1.3 var(--wk-font-sans)">Sunset over the ridge</div>
      </div>
    </WImg>`,
  }),
}

/** `sources` renders a `<picture>`: a square crop on narrow viewports, the wide scene from 600 px up. */
export const ArtDirection: Story = {
  render: () => ({
    components: { WImg },
    setup: () => ({ sources: [{ media: '(min-width: 600px)', srcset: art(260) }], square: art(260, 800, 800) }),
    template: `<WImg :src="square" :sources="sources" alt="Mountains at dusk" rounded="lg" :width="480" />`,
  }),
}
