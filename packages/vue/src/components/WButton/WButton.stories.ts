import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButtonGroup from '../WButtonGroup/WButtonGroup.vue'
import WSplitButton from '../WSplitButton/WSplitButton.vue'
import WButton from './WButton.vue'

const meta = {
  title: 'Components/Button',
  component: WButton,
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'tonal', 'outlined', 'text', 'elevated', 'glass'] },
    color: { control: 'select', options: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    shape: { control: 'inline-radio', options: ['round', 'square'] },
    block: { control: 'inline-radio', options: [false, true, 'compact'] },
  },
  args: { variant: 'filled', color: 'primary', size: 'md', shape: 'round', disabled: false, loading: false, block: false },
  parameters: {
    docs: {
      description: {
        component: [
          'Buttons communicate actions. WaveKit buttons **squish on press** (scale + corner morph on a spatial spring),',
          'have a **48 px minimum hit area** even at `xs`, show a **ripple from the touch point**, and only show hover',
          'states on devices that can actually hover. Disabled buttons use `aria-disabled` so they stay focusable and',
          'screen-reader users can still discover them.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WButton>

export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args }),
    // A fixed-width frame, so `block` has a width to fill (the canvas centres and shrink-wraps).
    template: `<div style="display: flex; justify-content: center; inline-size: min(360px, var(--sb-avail, 100%))"><WButton v-bind="args">Get started</WButton></div>`,
  }),
}

export const Variants: Story = {
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args, variants: ['filled', 'tonal', 'outlined', 'text', 'elevated'] }),
    template: `<div class="sb-row"><WButton v-for="v in variants" :key="v" v-bind="args" :variant="v">{{ v }}</WButton></div>`,
  }),
}

export const Colors: Story = {
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args, colors: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'], variants: ['filled', 'tonal', 'outlined'] }),
    template: `<div class="sb-col">
      <div v-for="v in variants" :key="v" class="sb-row">
        <WButton v-for="c in colors" :key="c" v-bind="args" :variant="v" :color="c">{{ c }}</WButton>
      </div></div>`,
  }),
}

export const Sizes: Story = {
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args, sizes: ['xs', 'sm', 'md', 'lg', 'xl'] }),
    template: `<div class="sb-row"><WButton v-for="s in sizes" :key="s" v-bind="args" :size="s">Size {{ s }}</WButton></div>`,
  }),
}

export const WithIcons: Story = {
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args, add: iconSvg(icons.add), send: iconSvg(icons.send), heart: iconSvg(icons.heart) }),
    template: `<div class="sb-row">
      <WButton v-bind="args"><template #leading><span v-html="add" /></template>Compose</WButton>
      <WButton v-bind="args" variant="tonal">Send<template #trailing><span v-html="send" /></template></WButton>
      <WButton v-bind="args" icon aria-label="Like"><template #leading><span v-html="heart" /></template></WButton>
      <WButton v-bind="args" icon variant="tonal" shape="square" aria-label="Like"><template #leading><span v-html="heart" /></template></WButton>
      <WButton v-bind="args" icon variant="outlined" aria-label="Like"><template #leading><span v-html="heart" /></template></WButton>
    </div>`,
  }),
}

export const Loading: Story = {
  render: (args) => ({
    components: { WButton },
    setup() {
      const busy = ref(false)
      const save = () => {
        busy.value = true
        setTimeout(() => (busy.value = false), 2000)
      }
      return { args, busy, save }
    },
    template: `<WButton v-bind="args" :loading="busy" loading-label="Saving…" @click="save">Save changes</WButton>`,
  }),
  parameters: { docs: { description: { story: 'Width is preserved while loading (no layout shift); the label is announced via `aria-busy` + live text.' } } },
}

export const Glass: Story = {
  args: { variant: 'glass' },
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args, play: iconSvg(icons.play) }),
    template: `<div class="sb-backdrop"><div class="sb-row">
      <WButton v-bind="args" size="lg"><template #leading><span v-html="play" /></template>Play</WButton>
      <WButton v-bind="args" size="lg" icon aria-label="Play"><template #leading><span v-html="play" /></template></WButton>
    </div></div>`,
  }),
}

/**
 * **Glass on every variant** (`glass`, or the site-wide setting): `filled` is tinted glass, `tonal`,
 * `outlined` and `elevated` clear glass, and `text` takes glass only from its own prop. Each row
 * shows the enabled, disabled and loading states; hover, focus and press keep the standard state
 * layers on top of the glass. `glass="dark"` carries white text over photos.
 */
export const GlassStates: Story = {
  name: 'Glass states',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WButton },
    setup: () => ({ args, variants: ['filled', 'tonal', 'outlined', 'elevated', 'text'] as const, add: iconSvg(icons.add) }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div style="display: grid; grid-template-columns: repeat(4, auto); gap: 12px 16px; align-items: center">
      <template v-for="v in variants" :key="v">
        <WButton :variant="v" :glass="args.glass">{{ v }}</WButton>
        <WButton :variant="v" :glass="args.glass" disabled>Disabled</WButton>
        <WButton :variant="v" :glass="args.glass" loading loading-label="Saving">Loading</WButton>
        <WButton :variant="v" :glass="args.glass" icon :aria-label="'Add (' + v + ')'"><template #leading><span v-html="add" /></template></WButton>
      </template>
    </div></div>`,
  }),
}

/**
 * `block` makes a button fill its container: sign-in forms, sheet and dialog actions, mobile footers.
 * `block="compact"` does so only in compact windows (below 600 px) — side by side on a desktop,
 * stacked full-width thumb targets on a phone. WButtonGroup and WSplitButton take the same values.
 */
export const FullWidth: Story = {
  name: 'Full width (block)',
  render: () => ({
    components: { WButton, WButtonGroup, WSplitButton },
    setup: () => ({ items: [{ value: 'draft', label: 'Save as draft' }, { value: 'template', label: 'Save as template' }] }),
    template: `<div style="display: grid; gap: 24px; inline-size: min(420px, var(--sb-avail, 100%))">
      <section style="display: grid; gap: 8px">
        <WButton block>Continue with e-mail</WButton>
        <WButton block variant="outlined">Continue with a passkey</WButton>
        <WButton block variant="text">Use another account</WButton>
      </section>
      <section aria-label="Compact only" style="display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end">
        <WButton block="compact" variant="text">Cancel</WButton>
        <WButton block="compact">Save</WButton>
      </section>
      <WButtonGroup block variant="connected" select="single" :model-value="'week'" label="Range"
        :items="[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]" />
      <WSplitButton block label="Save" :items="items" />
    </div>`,
  }),
}

export const AsLink: Story = {
  args: { href: 'https://github.com/komeilm76/waveKit', variant: 'outlined' },
  render: (args) => ({ components: { WButton }, setup: () => ({ args }), template: `<WButton v-bind="args" target="_blank">Open repository</WButton>` }),
}

export const Disabled: Story = {
  args: { disabled: true },
  render: Variants.render,
}

export const Toggle: Story = {
  render: () => ({
    components: { WButton },
    setup() {
      const variants = ['filled', 'tonal', 'outlined', 'elevated', 'text'] as const
      const on = ref<Record<string, boolean>>({ filled: true, tonal: false, outlined: true, elevated: false, text: true })
      const iconOn = ref<Record<string, boolean>>({ filled: false, tonal: true, outlined: false, elevated: true, text: false })
      return { variants, on, iconOn, heart: iconSvg(icons.heart) }
    },
    template: `<div style="display:grid;gap:16px">
      <div class="sb-row"><WButton v-for="v in variants" :key="v" :variant="v" v-model:selected="on[v]">{{ v }}</WButton></div>
      <div class="sb-row"><WButton v-for="v in variants" :key="v" :variant="v" icon :aria-label="'Favourite (' + v + ')'" v-model:selected="iconOn[v]"><span v-html="heart" /></WButton></div>
    </div>`,
  }),
  parameters: {
    docs: {
      description: {
        story:
          'M3 Expressive toggle buttons: bind `v-model:selected` and the button gets `aria-pressed`. Each variant has its own unselected and selected colours, and the shape morphs on selection (round → square; square buttons go round).',
      },
    },
  },
}

export const IconWidths: Story = {
  render: () => ({
    components: { WButton },
    setup: () => ({ widths: ['narrow', 'default', 'wide'] as const, sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const, edit: iconSvg(icons.edit) }),
    template: `<div style="display:grid;gap:12px">
      <div v-for="s in sizes" :key="s" class="sb-row">
        <WButton v-for="w in widths" :key="w" icon variant="tonal" :size="s" :width="w" :aria-label="'Edit (' + s + ', ' + w + ')'"><span v-html="edit" /></WButton>
      </div>
    </div>`,
  }),
  parameters: { docs: { description: { story: 'Icon buttons in the three M3 widths (`narrow`, `default`, `wide`) at every size. The 48 px hit area is kept for narrow buttons.' } } },
}
