import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { reactive } from 'vue'
import WButton from '../WButton/WButton.vue'
import WCard from '../WCard/WCard.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WThemeProvider from './WThemeProvider.vue'

const meta = {
  title: 'Foundations/Theming',
  component: WThemeProvider,
  parameters: {
    docs: {
      description: {
        component: 'Nestable provider for colour mode, motion personality, reduced-motion policy and **brand seed colours**. Full tonal palettes are generated in OKLCH and checked for WCAG AA contrast. Everything is plain CSS variables, with zero runtime CSS-in-JS.',
      },
    },
  },
} satisfies Meta<typeof WThemeProvider>
export default meta
type Story = StoryObj<typeof meta>

export const BrandSeeds: Story = {
  render: () => ({
    components: { WThemeProvider, WButton, WCard, WSwitch },
    setup: () => ({ seeds: reactive({ primary: '#0b8a6f', secondary: '#5b6b66', tertiary: '#c2410c' }), on: true }),
    template: `<div class="sb-col">
      <div class="sb-row">
        <label v-for="k in ['primary','secondary','tertiary']" :key="k" style="display: grid; gap: 4px; font: 500 12px var(--wk-font-sans)">{{ k }}
          <input type="color" v-model="seeds[k]" style="inline-size: 64px; block-size: 36px; border: 0; background: none" /></label>
      </div>
      <div class="sb-row" style="align-items: stretch">
        <WThemeProvider v-for="t in ['light','dark']" :key="t" :theme="t" :seeds="seeds" style="padding: 24px; border-radius: 24px; display: grid; gap: 12px; inline-size: 300px">
          <strong style="text-transform: capitalize">{{ t }}</strong>
          <div class="sb-row"><WButton>Filled</WButton><WButton variant="tonal">Tonal</WButton><WButton variant="outlined" color="tertiary">Tertiary</WButton></div>
          <WCard variant="filled">Surface container</WCard>
          <WSwitch :model-value="true" label="Switch" />
        </WThemeProvider>
      </div></div>`,
  }),
}

export const PresetsAndShape: Story = {
  name: 'Presets, roundness & fonts',
  parameters: {
    docs: {
      description: {
        story: '`preset` applies a complete built-in theme (seeds + roundness + motion). `roundness` scales the whole radius scale (0 sharp → 2 extra round) and `fonts` swaps font stacks, scoped to the subtree and carried into teleported dialogs and menus. Explicit props override the preset.',
      },
    },
  },
  render: () => ({
    components: { WThemeProvider, WButton, WCard, WSwitch },
    setup: () => ({ presets: ['wave', 'ocean', 'sunset', 'graphite', 'mono'] }),
    template: `<div class="sb-row" style="align-items: stretch">
      <WThemeProvider v-for="p in presets" :key="p" :preset="p" style="padding: 20px; border-radius: 20px; display: grid; gap: 12px; inline-size: 220px">
        <strong style="text-transform: capitalize; font-family: var(--wk-font-display)">{{ p }}</strong>
        <WButton>Continue</WButton>
        <WCard variant="filled">Card radius follows the theme</WCard>
        <WSwitch :model-value="true" label="Switch" />
      </WThemeProvider>
    </div>`,
  }),
}

/**
 * Providers nest: each subtree can force its own colour mode, motion personality and
 * reduced-motion policy (`user` follows the OS). The left panel is driven by the controls.
 */
export const NestedModes: Story = {
  args: { theme: 'light', motion: 'expressive', reducedMotion: 'user' },
  argTypes: {
    theme: { control: 'inline-radio', options: ['auto', 'light', 'dark'] },
    motion: { control: 'inline-radio', options: ['standard', 'expressive'] },
    reducedMotion: { control: 'inline-radio', options: ['user', 'always', 'never'] },
  },
  render: (args) => ({
    components: { WThemeProvider, WButton, WCard },
    setup: () => ({ args }),
    template: `<div class="sb-grid" style="inline-size: min(640px, var(--sb-avail))">
      <WThemeProvider v-bind="args" style="padding: 16px; border-radius: var(--wk-radius-lg); background: var(--wk-color-surface); color: var(--wk-color-on-surface)">
        <WCard variant="outlined"><template #header><strong>Controlled</strong></template>{{ args.theme }} · {{ args.motion }} · reduced motion: {{ args.reducedMotion }}</WCard>
        <div class="sb-row" style="margin-block-start: 12px"><WButton>Press me</WButton><WButton variant="tonal">Tonal</WButton></div>
      </WThemeProvider>
      <WThemeProvider theme="dark" motion="standard" reduced-motion="always" style="padding: 16px; border-radius: var(--wk-radius-lg); background: var(--wk-color-surface); color: var(--wk-color-on-surface)">
        <WCard variant="outlined"><template #header><strong>Nested dark</strong></template>dark · standard · reduced motion: always</WCard>
        <div class="sb-row" style="margin-block-start: 12px"><WButton>Press me</WButton><WButton variant="tonal">Tonal</WButton></div>
      </WThemeProvider>
    </div>`,
  }),
}
