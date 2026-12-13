import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WSlider from './WSlider.vue'

const meta = {
  title: 'Components/Slider',
  component: WSlider,
  args: { label: 'Volume', min: 0, max: 100, step: 1, bubble: true, ticks: false, disabled: false },
  parameters: {
    docs: {
      description: {
        component: 'Press anywhere to jump, then drag. On touch the page still scrolls vertically. While dragging, the thumb turns into a thin pill and a value bubble appears **above the finger**, where the finger does not hide it. Keyboard: arrows, PageUp/PageDown, Home/End. Works in RTL.',
      },
    },
  },
} satisfies Meta<typeof WSlider>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(40) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>` }),
}

// Its own value: the Playground's 40 lies outside 0–10 (the thumb pinned at the end).
export const Stepped: Story = {
  args: { label: 'Rating', min: 0, max: 10, step: 1, ticks: true },
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(7) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>` }),
}

export const Formatted: Story = {
  args: { label: 'Opacity', min: 0, max: 1, step: 0.05, format: (v: number) => `${Math.round(v * 100)} %` },
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(0.6) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><div :style="{ opacity: v, height: '48px', borderRadius: '12px', background: 'var(--wk-color-primary)', marginTop: '16px' }" /></div>` }),
}

export const Disabled: Story = { ...Playground, args: { disabled: true } }

export const Sizes: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({ v: ref(40), sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const }),
    template: `<div style="display:grid;gap:16px;inline-size:min(420px, var(--sb-avail));padding-top:48px">
      <WSlider v-for="s in sizes" :key="s" v-model="v" :size="s" :label="'Size ' + s" />
    </div>`,
  }),
}

export const Centered: Story = {
  args: { label: 'Exposure', min: -2, max: 2, step: 0.1, centered: true, format: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV` },
  render: (args) => ({ components: { WSlider }, setup: () => ({ args, v: ref(0.7) }), template: `<div style="inline-size: min(420px, var(--sb-avail)); padding-top: 48px"><WSlider v-bind="args" v-model="v" /><p class="sb-label">value: {{ v }}</p></div>` }),
}

export const Vertical: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({ a: ref(60), b: ref(30), c: ref(0) }),
    template: `<div style="display:flex;gap:40px;align-items:end;padding-block:16px;padding-inline-start:72px">
      <WSlider v-model="a" orientation="vertical" label="Volume" />
      <WSlider v-model="b" orientation="vertical" size="lg" label="Bass" />
      <WSlider v-model="c" orientation="vertical" size="md" centered :min="-12" :max="12" label="Treble" />
    </div>`,
  }),
}

const volumeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 5V4L7 9H3Zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.5 4.5 0 0 0 16.5 12Z"/></svg>'
const sunIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM11 1h2v3h-2Zm0 19h2v3h-2ZM3.5 4.9l1.4-1.4 2.1 2.1-1.4 1.4Zm12.6 12.6 1.4-1.4 2.1 2.1-1.4 1.4ZM1 11h3v2H1Zm19 0h3v2h-3ZM3.5 19.1l2.1-2.1 1.4 1.4-2.1 2.1ZM16.1 6.5l2.1-2.1 1.4 1.4-2.1 2.1Z"/></svg>'

/** Marks: labelled stops under the track. A labelled mark is also what screen readers hear when the value sits on it. */
export const Marks: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({
      speed: ref(50),
      temp: ref(20),
      speeds: [{ value: 0, label: 'Off' }, { value: 25, label: 'Low' }, { value: 50, label: 'Medium' }, { value: 75, label: 'High' }, { value: 100, label: 'Max' }],
      temps: [16, 18, 20, 22, 24, 26, 28].map((v) => ({ value: v, label: `${v}°` })),
    }),
    template: `<div style="display:grid;gap:32px;inline-size:min(420px, var(--sb-avail));padding-top:48px">
      <WSlider v-model="speed" :marks="speeds" :step="25" label="Fan speed" size="sm" />
      <WSlider v-model="temp" :marks="temps" :min="16" :max="28" :step="2" label="Temperature" :format="(v) => v + ' °C'" />
    </div>`,
  }),
}

/** Inset icon (md / lg / xl): at the start of the active track; it moves past the handle when the fill gets too short. */
export const InsetIcon: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({ a: ref(60), b: ref(8), c: ref(45), volumeIcon, sunIcon }),
    template: `<div style="display:grid;gap:16px;inline-size:min(420px, var(--sb-avail));padding-top:48px">
      <WSlider v-model="a" size="md" :icon="volumeIcon" label="Volume (md)" />
      <WSlider v-model="b" size="lg" :icon="volumeIcon" label="Volume (lg, short fill: icon outside)" />
      <WSlider v-model="c" size="xl" :icon="sunIcon" label="Brightness (xl)" />
    </div>`,
  }),
}

/** Every variant at a glance: standard, stepped, centred, marks, inset icon, vertical. */
export const Variants: Story = {
  render: () => ({
    components: { WSlider },
    setup: () => ({ v: ref({ a: 40, b: 6, c: 0.5, d: 50, e: 70, f: 60, g: 3 }), volumeIcon }),
    template: `<div style="display:flex;flex-wrap:wrap;gap:40px;align-items:end;padding-top:48px">
      <div style="display:grid;gap:24px;inline-size:min(360px, var(--sb-avail))">
        <WSlider v-model="v.a" label="Standard" />
        <WSlider v-model="v.b" :max="10" ticks label="Stepped (ticks)" />
        <WSlider v-model="v.c" :min="-2" :max="2" :step="0.1" centered label="Centred" />
        <WSlider v-model="v.d" :step="25" :marks="[{ value: 0, label: '0' }, { value: 50, label: '50' }, { value: 100, label: '100' }]" label="Marks" />
        <WSlider v-model="v.e" size="md" :icon="volumeIcon" label="Inset icon" />
      </div>
      <div style="display:flex;gap:32px;padding-inline-start:72px">
        <WSlider v-model="v.f" orientation="vertical" size="sm" label="Vertical" />
        <WSlider v-model="v.g" orientation="vertical" :max="4" :marks="[{ value: 0, label: 'Low' }, { value: 2, label: 'Mid' }, { value: 4, label: 'High' }]" label="Marks" />
      </div>
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): a translucent track and a white knob that
 * swells into a clear lens while dragged, so the fill refracts through it. The knob is centred on
 * the value, so the track keeps half a knob of room at each end. Keyboard, marks, the value bubble
 * and the vertical orientation work as on the standard slider.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSlider },
    setup: () => ({ args, a: ref(40), b: ref(70), c: ref(25) }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-row" style="align-items: center; gap: 40px">
      <div class="sb-col" style="inline-size: min(300px, 60vw)">
        <WSlider v-bind="args" v-model="a" label="Volume" />
        <WSlider v-bind="args" v-model="b" label="Brightness" size="sm" :marks="[0, 50, 100]" />
        <WSlider v-bind="args" :model-value="60" label="Disabled" disabled />
        <WSlider v-bind="args" :model-value="10" label="Minimum level" error="At least 20" />
      </div>
      <WSlider v-bind="args" v-model="c" label="Level" orientation="vertical" />
    </div></div>`,
  }),
}

/** Glass at every size: on the thick md / lg / xl tracks the knob is an upright handle (at most 48 px along the track), so it never hides the value. */
export const GlassSizes: Story = {
  name: 'Glass, sizes',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSlider },
    setup: () => ({ args, v: ref(40), sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const, upright: ['xs', 'md', 'xl'] as const }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-row" style="align-items: center; gap: 40px">
      <div class="sb-col" style="inline-size: min(320px, 60vw)">
        <WSlider v-for="s in sizes" :key="s" v-bind="args" v-model="v" :size="s" :label="'Size ' + s" />
      </div>
      <div class="sb-row" style="block-size: 220px; gap: 24px">
        <WSlider v-for="s in upright" :key="s" v-bind="args" v-model="v" :size="s" orientation="vertical" :label="s" />
      </div>
    </div></div>`,
  }),
}
