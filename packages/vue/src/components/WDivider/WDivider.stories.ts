import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WDivider from './WDivider.vue'

const meta = {
  title: 'Components/Divider',
  component: WDivider,
  args: { inset: 'none', vertical: false, decorative: false },
  argTypes: { inset: { control: 'inline-radio', options: ['none', 'start', 'middle'] } },
  parameters: {
    docs: {
      description: {
        component:
          'A thin separator (`role="separator"`, or purely visual with `decorative`). Full width, inset from the start (aligns with text after leading media), inset on both sides, vertical between toolbar items, or labelled.',
      },
    },
  },
} satisfies Meta<typeof WDivider>
export default meta
type Story = StoryObj<typeof meta>

const row = 'padding: 12px 16px; margin: 0'
export const Playground: Story = {
  render: (args) => ({
    components: { WDivider },
    setup: () => ({ args, row }),
    template: `<div style="inline-size: min(360px, var(--sb-avail)); background: var(--wk-color-surface-container-low); border-radius: 12px">
      <p :style="row">Above</p><WDivider v-bind="args" /><p :style="row">Below</p>
    </div>`,
  }),
}

export const Insets: Story = {
  render: () => ({
    components: { WDivider },
    setup: () => ({ row }),
    template: `<div style="inline-size: min(360px, var(--sb-avail)); background: var(--wk-color-surface-container-low); border-radius: 12px">
      <p :style="row">Full width (inset="none")</p><WDivider />
      <p :style="row">Inset start</p><WDivider inset="start" />
      <p :style="row">Inset middle</p><WDivider inset="middle" />
      <p :style="row">Last row</p>
    </div>`,
  }),
}

export const VerticalAndLabelled: Story = {
  render: () => ({
    components: { WDivider },
    template: `<div class="sb-col" style="inline-size: min(360px, var(--sb-avail))">
      <div style="display: flex; align-items: center; gap: 12px; block-size: 40px">
        <span>Bold</span><WDivider vertical decorative /><span>Italic</span><WDivider vertical inset="middle" decorative /><span>Underline</span>
      </div>
      <WDivider label="or continue with" />
    </div>`,
  }),
}
