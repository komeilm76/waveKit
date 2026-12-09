import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WDivider from '../WDivider/WDivider.vue'
import WGlassMagnifier from '../WGlassMagnifier/WGlassMagnifier.vue'
import WGlassSlider from '../WGlassSlider/WGlassSlider.vue'
import WGlassSwitch from '../WGlassSwitch/WGlassSwitch.vue'
import WGlassToolbar from './WGlassToolbar.vue'

const meta = {
  title: 'Effects/Glass controls',
  component: WGlassToolbar,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Liquid Glass controls. When pressed, the thumbs swell into clear lenses, so the colour beneath refracts through them: true refraction on Chromium, a frosted fallback elsewhere. Every control is built on native semantics: a `role="switch"` button, `<input type="range">`, and the WAI-ARIA toolbar pattern.',
      },
    },
  },
} satisfies Meta<typeof WGlassToolbar>
export default meta
type Story = StoryObj<typeof meta>

const ic = { prev: iconSvg(icons.skipPrevious), play: iconSvg(icons.play), next: iconSvg(icons.skipNext), stop: iconSvg(icons.stop) }
export const Controls: Story = {
  render: () => ({
    components: { WGlassToolbar, WGlassSwitch, WGlassSlider, WButton },
    setup: () => ({ on: ref(true), vol: ref(40), ic }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; align-content: center; gap: 40px">
      <WGlassToolbar label="Playback" tint="dark">
        <WButton variant="text" icon aria-label="Previous"><span v-html="ic.prev" /></WButton>
        <WButton variant="text" icon aria-label="Play"><span v-html="ic.play" /></WButton>
        <WButton variant="text" icon aria-label="Next"><span v-html="ic.next" /></WButton>
        <WButton variant="text" icon aria-label="Stop" disabled><span v-html="ic.stop" /></WButton>
      </WGlassToolbar>
      <WGlassSwitch v-model="on"><span style="color: white">Wi-Fi {{ on ? 'on' : 'off' }}</span></WGlassSwitch>
      <div style="inline-size: min(320px, 80vw)"><WGlassSlider v-model="vol" label="Volume" :value-text="v => v + '%'" /></div>
    </div>`,
  }),
}

export const Magnifier: Story = {
  render: () => ({
    components: { WGlassMagnifier },
    template: `<WGlassMagnifier :size="180" style="block-size: 100vh">
      <div class="sb-backdrop" style="border-radius: 0; block-size: 100%; align-content: center">
        <p style="color: white; font: 600 22px/1.5 var(--wk-font-sans); max-inline-size: 28ch; text-align: center">Drag the lens, or focus it and use the arrow keys. The text bends at the rim, like real glass.</p>
      </div>
    </WGlassMagnifier>`,
  }),
}

/** Vertical orientation (arrow Up/Down move between items) with a divider between groups. */
export const Vertical: Story = {
  render: () => ({
    components: { WGlassToolbar, WButton, WDivider },
    setup: () => ({ ic }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; align-content: center">
      <WGlassToolbar label="Playback" tint="dark" orientation="vertical">
        <WButton variant="text" icon aria-label="Previous"><span v-html="ic.prev" /></WButton>
        <WButton variant="text" icon aria-label="Play"><span v-html="ic.play" /></WButton>
        <WButton variant="text" icon aria-label="Next"><span v-html="ic.next" /></WButton>
        <WDivider decorative />
        <WButton variant="text" icon aria-label="Stop" disabled><span v-html="ic.stop" /></WButton>
      </WGlassToolbar>
    </div>`,
  }),
  parameters: { layout: 'fullscreen' },
}

