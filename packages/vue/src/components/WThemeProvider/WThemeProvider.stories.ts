import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { reactive } from 'vue'
import WButton from '../WButton/WButton.vue'
import WCard from '../WCard/WCard.vue'
import WSelect from '../WSelect/WSelect.vue'
import WSlider from '../WSlider/WSlider.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTabs from '../WTabs/WTabs.vue'
import WTextField from '../WTextField/WTextField.vue'
import WToolbar from '../WToolbar/WToolbar.vue'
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

/**
 * **Site-wide Liquid Glass.** One setting turns every glass-capable component into glass: buttons
 * with a container, cards, fields, switches, sliders, toolbars, tabs, menus and dialogs
 * (`createWaveKit({ glass: true })` app-wide, or `<WThemeProvider glass>` for a subtree; `'dark'`
 * for white text over photos). A component's own `glass` prop wins, so `:glass="false"` keeps one
 * opaque, and a nested `<WThemeProvider :glass="false">` turns a dense region off (glass costs
 * about three blurs per surface: keep about 20 refracting surfaces in view). Content of a glass
 * surface (the card's button here) stays plain: glass inside glass only sees the panel.
 * Glass shows what is behind it: here `:app="false"` keeps the provider from painting the page
 * background over the backdrop.
 */
export const SiteWideGlass: Story = {
  name: 'Site-wide Liquid Glass',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WThemeProvider, WButton, WCard, WSwitch, WSlider, WSelect, WTabs, WTextField, WToolbar },
    setup: () => ({ args, s: reactive({ name: 'Ada', on: true, vol: 40, fruit: 'pear', tab: 'all' }) }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="place-items: stretch; align-content: center">
      <WThemeProvider :glass="args.glass" :app="false" style="display: grid; gap: 16px; inline-size: min(560px, 100%); margin-inline: auto">
        <WTabs v-model="s.tab" label="Filter" :items="[{ value: 'all', label: 'All' }, { value: 'photos', label: 'Photos' }, { value: 'people', label: 'People' }]" />
        <div class="sb-row">
          <WTextField v-model="s.name" label="Name" style="flex: 1 1 200px" />
          <WSelect v-model="s.fruit" label="Fruit" :options="['apple', 'pear', 'plum']" style="flex: 1 1 160px" />
        </div>
        <div class="sb-row"><WSwitch v-model="s.on" label="Sync" /><WSlider v-model="s.vol" label="Volume" style="flex: 1 1 200px" /></div>
        <WCard>
          <template #header><strong>A glass card</strong></template>
          Its button sits on the glass, so it stays plain.
          <template #actions><WButton variant="tonal">Open</WButton></template>
        </WCard>
        <div class="sb-row"><WButton>Filled: tinted glass</WButton><WButton variant="tonal">Tonal: clear glass</WButton><WButton variant="outlined" :glass="false">Opted out</WButton></div>
        <WToolbar label="Actions" style="justify-self: center"><WButton variant="text">Copy</WButton><WButton variant="text">Share</WButton><WButton variant="text">Delete</WButton></WToolbar>
      </WThemeProvider>
    </div>`,
  }),
}
