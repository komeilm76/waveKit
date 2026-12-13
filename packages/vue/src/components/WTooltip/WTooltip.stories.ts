import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WTooltip from './WTooltip.vue'

const meta = {
  title: 'Components/Tooltip',
  component: WTooltip,
  args: { text: 'Share this page', placement: 'top', delay: 400, disabled: false },
  argTypes: { placement: { control: 'inline-radio', options: ['top', 'bottom', 'left', 'right'] } },
  parameters: {
    docs: {
      description: {
        component: 'Works with **every input**: mouse hover (after a delay), keyboard focus (immediately), and touch **long-press**, which auto-hides 1.5 s after release. It flips to the other side when there is no room, can be hovered, and Esc dismisses it (WCAG 1.4.13).',
      },
    },
  },
} satisfies Meta<typeof WTooltip>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTooltip, WButton },
    setup: () => ({ args, share: iconSvg(icons.share) }),
    template: `<div style="padding: 64px"><WTooltip v-bind="args"><WButton icon variant="tonal" aria-label="Share"><template #leading><span v-html="share" /></template></WButton></WTooltip></div>`,
  }),
}

export const Placements: Story = {
  render: () => ({
    components: { WTooltip, WButton },
    template: `<div class="sb-row" style="padding: 64px">
      <WTooltip v-for="p in ['top','bottom','left','right']" :key="p" :placement="p" :text="'Tooltip on ' + p"><WButton variant="outlined">{{ p }}</WButton></WTooltip>
    </div>`,
  }),
}

export const Rich: Story = {
  render: () => ({
    components: { WTooltip, WButton },
    setup: () => ({}),
    template: `<div style="display:flex;gap:48px;padding:140px 16px 16px;flex-wrap:wrap">
      <WTooltip variant="rich" title="Grid view" text="Shows photos as a dense grid. Pinch to change the column count." placement="top">
        <WButton variant="tonal">Rich (no actions)</WButton>
      </WTooltip>
      <WTooltip variant="rich" title="Auto-backup is off" text="New photos stay on this device only. Turn on backup to keep them safe in your account." placement="top">
        <WButton variant="outlined">Rich with actions</WButton>
        <template #actions="{ close }">
          <WButton variant="text" @click="close()">Turn on</WButton>
          <WButton variant="text" @click="close()">Not now</WButton>
        </template>
      </WTooltip>
    </div>`,
  }),
}

/** `v-model:open` shows a hint programmatically (onboarding, "Copied!"); hover/focus keep updating it. */
export const Controlled: Story = {
  render: (args) => ({
    components: { WTooltip, WButton },
    setup: () => {
      const open = ref(false)
      const copy = () => {
        open.value = true
        setTimeout(() => (open.value = false), 1500)
      }
      return { args, open, copy }
    },
    template: `<div style="padding: 64px"><WTooltip v-bind="args" v-model:open="open" text="Copied!"><WButton variant="tonal" @click="copy">Copy link</WButton></WTooltip></div>`,
  }),
}

/**
 * Liquid Glass: a one-line tip is a capsule of regular glass, a rich tip a rounded pane; both grow out
 * of their trigger and fade through their glass and text, never as a whole. Shown open; hover, focus
 * or a long-press reopen them.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WTooltip, WButton },
    setup: () => ({ args, plain: ref(true), rich: ref(true), share: iconSvg(icons.share) }),
    template: `<section
      aria-label="Glass tooltips"
      :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"
      style="box-sizing: border-box; inline-size: min(640px, var(--sb-avail, 100vw)); min-block-size: 420px; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-around; gap: 48px; padding-block: 220px 48px"
    >
      <WTooltip v-model:open="plain" :glass="args.glass" text="Share this page" placement="top">
        <WButton icon variant="tonal" :glass="args.glass" aria-label="Share"><template #leading><span v-html="share" /></template></WButton>
      </WTooltip>
      <WTooltip
        v-model:open="rich"
        :glass="args.glass"
        variant="rich"
        title="Auto-backup is off"
        text="New photos stay on this device only. Turn on backup to keep them safe in your account."
        placement="top"
      >
        <WButton variant="tonal" :glass="args.glass">Rich with actions</WButton>
        <template #actions="{ close }">
          <WButton variant="text" @click="close()">Turn on</WButton>
          <WButton variant="text" @click="close()">Not now</WButton>
        </template>
      </WTooltip>
    </section>`,
  }),
}

/** Dark glass: white text, the actions lightened (as the dark glass focus ring is). */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }
