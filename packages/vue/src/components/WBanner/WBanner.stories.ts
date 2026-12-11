import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { icons, iconSvg } from '../../stories/icons.ts'
import WAppBar from '../WAppBar/WAppBar.vue'
import WAvatar from '../WAvatar/WAvatar.vue'
import WButton from '../WButton/WButton.vue'
import WBanner from './WBanner.vue'

const mail = iconSvg(icons.mail)
const warning = iconSvg('M1 21 12 2l11 19Zm11-3q.43 0 .71-.29Q13 17.43 13 17t-.29-.71Q12.43 16 12 16t-.71.29Q11 16.57 11 17t.29.71q.28.29.71.29Zm-1-3h2v-5h-2Z')

const meta = {
  title: 'Components/Banner',
  component: WBanner,
  args: { text: 'Your email address is not verified yet.', color: 'surface', stacked: false, sticky: false, role: 'status' },
  argTypes: {
    color: { control: 'select', options: ['surface', 'primary', 'secondary', 'tertiary', 'error'] },
    role: { control: 'inline-radio', options: ['status', 'alert', 'none'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'A prominent, persistent, non-modal message at the top of a screen with one or two actions. Short text keeps the actions on its line; longer text moves them below (no measuring). Opening and closing push the content. The message, not the buttons, is the live region.',
      },
    },
  },
} satisfies Meta<typeof WBanner>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WBanner, WButton },
    setup: () => {
      const open = ref(true)
      return { args, open, mail }
    },
    template: `<div style="display: grid; gap: 16px">
      <WBanner v-bind="args" v-model:open="open">
        <template #icon><span v-html="mail" /></template>
        <template #actions="{ close }"><WButton variant="text" @click="close">Dismiss</WButton><WButton variant="text" @click="close">Verify</WButton></template>
      </WBanner>
      <p style="margin: 0 16px; font-family: var(--wk-font-sans)">Page content. <WButton variant="tonal" size="sm" @click="open = !open">{{ open ? 'Hide the banner' : 'Show the banner' }}</WButton></p>
    </div>`,
  }),
}

/** Text that does not fit beside the actions: they move below, aligned to the end. */
export const LongText: Story = {
  render: () => ({
    components: { WBanner, WButton },
    setup: () => ({ warning }),
    template: `<WBanner color="error" role="alert">
      <template #icon><span v-html="warning" /></template>
      We couldn't sync your last three changes because the connection dropped. They are saved on this device and will upload automatically when you're back online.
      <template #actions="{ close }"><WButton variant="text" @click="close">Dismiss</WButton><WButton variant="text">Retry now</WButton></template>
    </WBanner>`,
  }),
}

export const Stacked: Story = {
  render: () => ({
    components: { WBanner, WButton, WAvatar },
    template: `<WBanner stacked text="Ada shared “Q3 roadmap” with you.">
      <template #media><WAvatar name="Ada Lovelace" /></template>
      <template #actions="{ close }"><WButton variant="text" @click="close">Not now</WButton><WButton variant="text">Open</WButton></template>
    </WBanner>`,
  }),
}

export const Colors: Story = {
  render: () => ({
    components: { WBanner, WButton },
    setup: () => ({ colors: ['surface', 'primary', 'secondary', 'tertiary', 'error'] as const, mail }),
    template: `<div style="display: grid; gap: 12px">
      <WBanner v-for="c in colors" :key="c" :color="c" role="none" :text="'color=&quot;' + c + '&quot;: a short message'">
        <template #icon><span v-html="mail" /></template>
        <template #actions><WButton variant="text">Action</WButton></template>
      </WBanner>
    </div>`,
  }),
}

/** Below the top app bar, sticky in the scrolling content: messages scroll beneath it. Closing pulls them back up. */
export const InPage: Story = {
  render: () => ({
    components: { WBanner, WButton, WAppBar },
    setup: () => ({ open: ref(true) }),
    template: `<div style="border: 1px solid var(--wk-color-outline-variant)">
      <WAppBar title="Inbox" scroll-target="#banner-scroller" />
      <div id="banner-scroller" tabindex="0" role="region" aria-label="Messages" style="block-size: 360px; overflow: auto">
      <WBanner v-model:open="open" sticky text="You're offline. Changes will sync when you reconnect.">
        <template #actions="{ close }"><WButton variant="text" @click="close">Dismiss</WButton></template>
      </WBanner>
      <div style="padding: 8px 16px; font-family: var(--wk-font-sans)">
        <WButton variant="tonal" size="sm" @click="open = !open">{{ open ? 'Hide the banner' : 'Show the banner' }}</WButton>
        <p v-for="n in 30" :key="n" style="margin: 0; padding: 10px 0">Message {{ n }}</p>
      </div>
      </div>
    </div>`,
  }),
}
