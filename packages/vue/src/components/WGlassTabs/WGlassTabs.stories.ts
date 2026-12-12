import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import type { TabItem } from '../WTabs/types.ts'
import WGlassTabs from './WGlassTabs.vue'

const meta = {
  title: 'Effects/Glass tabs',
  component: WGlassTabs,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Liquid Glass tabs, modelled on the iOS 26 tab bar: a floating glass capsule with a selection lens. Tap or click a tab to select it, or press the active tab and drag the lens onto another tab, then let go. While held, the lens lifts into clear glass and magnifies the tab under it. The selected look is clipped to the lens, so a tab half under it is half tinted. WAI-ARIA tabs semantics: arrow keys, Home and End. Dragging is an extra; a tap always does the same.',
      },
    },
  },
  args: { items: [] },
} satisfies Meta<typeof WGlassTabs>
export default meta
type Story = StoryObj<typeof meta>

const bar: TabItem[] = [
  { value: 'home', label: 'Home', icon: iconSvg(icons.home) },
  { value: 'explore', label: 'Explore', icon: iconSvg(icons.explore) },
  { value: 'inbox', label: 'Inbox', icon: iconSvg(icons.mail), badge: 3 },
  { value: 'profile', label: 'Profile', icon: iconSvg(icons.person) },
]

/** A tab bar over a colourful backdrop. Press the selected tab and drag it onto another one. */
export const TabBar: Story = {
  render: () => ({
    components: { WGlassTabs },
    setup: () => ({ tab: ref('home'), bar }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; align-content: end; padding-block-end: 24px">
      <WGlassTabs v-model="tab" :items="bar" label="Sections" tint="dark" />
      <p style="color: white; font: 500 14px/1.5 var(--wk-font-sans); margin: 16px 0 0">Selected: {{ tab }}</p>
    </div>`,
  }),
}

/** Text-only tabs with panels (`inline` layout, 48 px), dark glass, one disabled tab. */
export const WithPanels: Story = {
  render: () => ({
    components: { WGlassTabs },
    setup: () => ({
      tab: ref('day'),
      items: [
        { value: 'day', label: 'Day' },
        { value: 'week', label: 'Week' },
        { value: 'month', label: 'Month' },
        { value: 'year', label: 'Year', disabled: true },
      ] satisfies TabItem[],
    }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; align-content: center">
      <WGlassTabs v-model="tab" :items="items" label="Range" tint="dark">
        <template #default="{ item }">
          <p style="color: white; font: 500 16px/1.5 var(--wk-font-sans); text-align: center; margin: 0">Showing the {{ item.label.toLowerCase() }} view.</p>
        </template>
      </WGlassTabs>
    </div>`,
  }),
}

/**
 * `orientation="vertical"`: a glass column on the leading side of the panel, as the visionOS tab bar
 * (it moves to the right in RTL). The lens slides up and down; ↑/↓ move. Left: icons beside the
 * labels (the vertical default). Right: `iconLayout="stacked"`, a narrow rail.
 */
export const Vertical: Story = {
  render: () => ({
    components: { WGlassTabs },
    setup: () => ({ tab: ref('home'), rail: ref('explore'), bar }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); align-content: center; gap: 32px">
      <WGlassTabs v-model="tab" :items="bar" label="Sections" orientation="vertical" tint="dark">
        <template #default="{ item }">
          <h3 style="color: white; font: 600 18px/1.4 var(--wk-font-sans); margin: 8px 0 4px">{{ item.label }}</h3>
          <p style="color: white; font: 500 14px/1.5 var(--wk-font-sans); margin: 0">Use the up and down arrow keys, or drag the lens.</p>
        </template>
      </WGlassTabs>
      <WGlassTabs v-model="rail" :items="bar" label="Sections (rail)" orientation="vertical" icon-layout="stacked" tint="dark" style="justify-self: center" />
    </div>`,
  }),
}

/**
 * Right to left, light glass: the arrow keys and the drag follow the reading direction. `light` glass keeps the theme's
 * text colour, so it sits on a scene that follows the colour mode (switch the theme); `dark` glass always has white
 * text, for dark content in either mode.
 */
export const RightToLeft: Story = {
  render: () => ({
    components: { WGlassTabs },
    setup: () => ({
      tab: ref('home'),
      items: [
        { value: 'home', label: 'خانه', icon: iconSvg(icons.home) },
        { value: 'explore', label: 'کاوش', icon: iconSvg(icons.explore) },
        { value: 'profile', label: 'نمایه', icon: iconSvg(icons.person) },
      ] satisfies TabItem[],
    }),
    template: `<div dir="rtl" class="sb-backdrop sb-backdrop--themed" style="border-radius: 0; min-block-size: 100vh">
      <WGlassTabs v-model="tab" :items="items" label="بخش‌ها" />
    </div>`,
  }),
}
