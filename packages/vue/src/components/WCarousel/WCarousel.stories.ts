import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WCarousel, { type CarouselItem } from './WCarousel.vue'

const art = (hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 85% 68%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360} 75% 38%)"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="290" cy="110" r="46" fill="rgba(255,255,255,.55)"/><path d="M0 400 L130 210 L220 320 L300 230 L400 400Z" fill="rgba(0,0,0,.28)"/></svg>`)}`

const places: CarouselItem[] = [
  ['Dolomites', 'Italy', 210],
  ['Lofoten', 'Norway', 260],
  ['Atacama', 'Chile', 20],
  ['Patagonia', 'Argentina', 150],
  ['Hokkaido', 'Japan', 320],
  ['Sahara', 'Morocco', 40],
  ['Fjordland', 'New Zealand', 180],
  ['Saxon Switzerland', 'Germany', 110],
].map(([label, supportingText, hue]) => ({ key: label as string, label: label as string, supportingText: supportingText as string, src: art(hue as number), alt: '' }))

const meta = {
  title: 'Components/Carousel',
  component: WCarousel,
  args: { items: places, layout: 'multi-browse', align: 'start', itemWidth: 240, smallWidth: 56, gap: 8, label: 'Destinations', clickable: true, controls: false },
  argTypes: {
    layout: { control: 'inline-radio', options: ['multi-browse', 'uncontained', 'hero', 'full-screen'] },
    align: { control: 'inline-radio', options: ['start', 'center'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Native scrolling with M3 keyline masking: items keep uniform slots and only their mask resizes (large → medium → small, mirrored at the end), so touch, trackpads, snapping and screen readers behave normally. Labels fade as items shrink. Keyboard: focus the carousel and use the arrow keys (mirrored in RTL), Home and End; focusing a masked item brings it forward. Mice can drag; `controls` adds previous/next buttons. Images here are inline SVG.',
      },
    },
  },
  render: (args) => ({
    components: { WCarousel },
    setup: () => ({ args, picked: ref<string>('—') }),
    template: `<div style="inline-size:min(720px, var(--sb-avail))">
      <WCarousel v-bind="args" @select="(it) => (picked = it.label)" />
      <p>Selected: <strong>{{ picked }}</strong></p>
    </div>`,
  }),
} satisfies Meta<typeof WCarousel>
export default meta
type Story = StoryObj<typeof meta>

export const MultiBrowse: Story = {}

export const Hero: Story = { args: { layout: 'hero', controls: true } }

export const HeroCentered: Story = { args: { layout: 'hero', align: 'center', controls: true } }

export const Uncontained: Story = { args: { layout: 'uncontained', itemWidth: 200 } }

export const FullScreen: Story = {
  args: { layout: 'full-screen', clickable: false },
  render: (args) => ({
    components: { WCarousel },
    setup: () => ({ args }),
    template: `<div style="block-size:420px;inline-size:min(420px, var(--sb-avail));border-radius:16px;overflow:clip">
      <WCarousel v-bind="args" />
    </div>`,
  }),
}

export const CustomItems: Story = {
  args: { clickable: false, itemWidth: 200, height: 180 },
  render: (args) => ({
    components: { WCarousel },
    setup: () => ({ args }),
    template: `<div style="inline-size:min(720px, var(--sb-avail))">
      <WCarousel v-bind="args">
        <template #item="{ item, index }">
          <div :style="{ blockSize: '100%', display: 'grid', placeItems: 'center', background: 'var(--wk-color-' + (index % 2 ? 'tertiary' : 'secondary') + '-container)', color: 'var(--wk-color-on-' + (index % 2 ? 'tertiary' : 'secondary') + '-container)', font: '500 22px/1.2 var(--wk-font-sans)' }">{{ item.label }}</div>
        </template>
      </WCarousel>
    </div>`,
  }),
}

export const RightToLeft: Story = {
  args: { controls: true },
  render: (args) => ({
    components: { WCarousel },
    setup: () => ({ args }),
    template: `<div dir="rtl" style="inline-size:min(720px, var(--sb-avail))"><WCarousel v-bind="args" label="وجهات" prev-label="السابق" next-label="التالي" /></div>`,
  }),
}
