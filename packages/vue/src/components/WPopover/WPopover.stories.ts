import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WPopover from './WPopover.vue'

const meta = {
  title: 'Components/Popover',
  component: WPopover,
  args: { placement: 'bottom-start', offset: 8, matchWidth: false, autoFocus: true, closeOnFocusOut: false, label: 'Filters' },
  argTypes: {
    placement: { control: 'select', options: ['bottom-start', 'bottom', 'bottom-end', 'top-start', 'top', 'top-end', 'left-start', 'left', 'left-end', 'right-start', 'right', 'right-end'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Non-modal anchored surface — the foundation of Menu and Select. Light-dismiss (pointer-down outside, Esc on the top-most layer only), focus moves in on open and back to the trigger on Esc. Positioned by the framework-agnostic `computePosition` in `@wavekit/core` (flip, shift, size, transform-origin), updated on scroll, resize and visual-viewport changes. Teleported surfaces inherit the surrounding theme provider (dark mode, brand seeds, motion scheme).',
      },
    },
  },
} satisfies Meta<typeof WPopover>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WPopover, WButton, WCheckbox },
    setup: () => ({ args, f: ref<string[]>(['new']) }),
    template: `<WPopover v-bind="args">
      <template #activator="{ props }"><WButton v-bind="props" variant="outlined">Filters ({{ f.length }})</WButton></template>
      <template #default="{ close }">
        <div class="sb-col" style="padding: 12px 16px; gap: 0">
          <WCheckbox v-model="f" value="new" label="New arrivals" />
          <WCheckbox v-model="f" value="sale" label="On sale" />
          <WCheckbox v-model="f" value="stock" label="In stock" />
          <WButton variant="text" style="align-self: flex-end" @click="close('select')">Done</WButton>
        </div>
      </template>
    </WPopover>`,
  }),
}

/**
 * Liquid Glass: the surface is a panel of regular glass (tinted with the theme's surface, so it stays
 * legible over anything); its content stays plain and scrolls inside the glass. It grows out of the
 * trigger and fades through its glass and content, so the refraction is there from the first frame.
 */
export const Glass: Story = {
  args: { glass: true, label: 'Filters' },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WPopover, WButton, WCheckbox },
    setup: () => ({ args, f: ref<string[]>(['new']) }),
    template: `<section
      aria-label="Glass popover"
      :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"
      style="box-sizing: border-box; inline-size: min(640px, var(--sb-avail, 100vw)); min-block-size: 420px; place-items: start"
    >
      <WPopover v-bind="args">
        <template #activator="{ props }"><WButton v-bind="props" variant="tonal" :glass="args.glass">Filters ({{ f.length }})</WButton></template>
        <template #default="{ close }">
          <div class="sb-col" style="padding: 12px 16px; gap: 0">
            <WCheckbox v-model="f" value="new" label="New arrivals" />
            <WCheckbox v-model="f" value="sale" label="On sale" />
            <WCheckbox v-model="f" value="stock" label="In stock" />
            <WButton variant="text" style="align-self: flex-end" @click="close('select')">Done</WButton>
          </div>
        </template>
      </WPopover>
    </section>`,
  }),
}

/** Dark glass: white content on a dark wash, for photos and video. */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark', label: 'Filters' } }
