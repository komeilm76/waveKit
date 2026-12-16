import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WExpansionPanel from '../WExpansionPanel/WExpansionPanel.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTextField from '../WTextField/WTextField.vue'
import WExpansionPanels from './WExpansionPanels.vue'

const meta = {
  title: 'Components/Expansion Panels',
  component: WExpansionPanels,
  subcomponents: { WExpansionPanel },
  args: { multiple: false, mandatory: false, variant: 'elevated', layout: 'connected', headingLevel: 3, disabled: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['elevated', 'filled', 'outlined'] },
    layout: { control: 'inline-radio', options: ['connected', 'separated'] },
    headingLevel: { control: 'inline-radio', options: [2, 3, 4, 5, 6] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'An accordion: headers that expand to reveal content, under one `v-model`. One panel at a time by default,',
          '`multiple` for any number, `mandatory` to keep one open. Headers are real buttons inside headings (`heading-level`),',
          'with ↑/↓/Home/End between them. The content keeps its state while collapsed, and its height animates with the',
          'motion scheme’s spring (instant under reduced motion). `WExpansionPanel` also works on its own with `v-model:open`.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WExpansionPanels>
export default meta
type Story = StoryObj<typeof meta>

const faq = [
  { value: 'ship', title: 'How long does shipping take?', body: 'Orders leave our warehouse within one working day. Delivery inside the EU takes 2–4 days.' },
  { value: 'return', title: 'Can I return an item?', body: 'Yes, within 30 days. Print the label from your order page and drop the parcel at any partner shop.' },
  { value: 'pay', title: 'Which payment methods do you accept?', body: 'Cards, PayPal, Apple Pay, Google Pay and bank transfer.' },
  { value: 'gift', title: 'Do you offer gift wrapping?', body: 'Add gift wrapping at checkout. We never put prices in gift parcels.', disabled: true },
]

export const Playground: Story = {
  render: (args) => ({
    components: { WExpansionPanels, WExpansionPanel },
    setup: () => ({ args, faq, open: ref<string | string[] | null>('ship') }),
    template: `<div style="inline-size: min(560px, var(--sb-avail))">
  <WExpansionPanels v-bind="args" v-model="open">
    <WExpansionPanel v-for="q in faq" :key="q.value" :value="q.value" :title="q.title" :disabled="q.disabled">{{ q.body }}</WExpansionPanel>
  </WExpansionPanels>
  <p style="margin-top: 12px; font: var(--wk-type-body-sm-size) var(--wk-font-sans); color: var(--wk-color-on-surface-variant)">v-model: {{ JSON.stringify(open) }}</p>
</div>`,
  }),
}

export const Settings: Story = {
  name: 'Settings (icons, subtitles, actions)',
  args: { multiple: true, layout: 'separated', variant: 'outlined' },
  render: (args) => ({
    components: { WExpansionPanels, WExpansionPanel, WButton, WSwitch, WTextField },
    setup: () => ({ args, open: ref<string[]>(['account']), name: ref('Ada Lovelace'), push: ref(true), mail: ref(false), iconSvg, icons }),
    template: `<div style="inline-size: min(560px, var(--sb-avail))">
  <WExpansionPanels v-bind="args" v-model="open">
    <WExpansionPanel value="account" title="Account" :subtitle="name">
      <template #icon><span v-html="iconSvg(icons.person)" /></template>
      <WTextField v-model="name" label="Display name" />
      <template #actions><WButton variant="text">Cancel</WButton><WButton variant="tonal">Save</WButton></template>
    </WExpansionPanel>
    <WExpansionPanel value="notifications" title="Notifications" :subtitle="[push && 'Push', mail && 'Email'].filter(Boolean).join(', ') || 'Off'">
      <template #icon><span v-html="iconSvg(icons.mail)" /></template>
      <div style="display: grid; gap: 12px"><WSwitch v-model="push" label="Push notifications" /><WSwitch v-model="mail" label="Email digest" /></div>
    </WExpansionPanel>
    <WExpansionPanel value="advanced" title="Advanced" subtitle="Developer options">
      <template #icon><span v-html="iconSvg(icons.settings)" /></template>
      Experimental features may change or disappear without notice.
    </WExpansionPanel>
  </WExpansionPanels>
</div>`,
  }),
}

export const Variants: Story = {
  render: () => ({
    components: { WExpansionPanels, WExpansionPanel },
    setup: () => ({ variants: ['elevated', 'filled', 'outlined'] as const, layouts: ['connected', 'separated'] as const }),
    template: `<div style="display: grid; gap: 24px; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); inline-size: min(880px, var(--sb-avail))">
  <template v-for="l in layouts" :key="l">
    <section v-for="v in variants" :key="v + l">
      <p style="margin: 0 0 8px; font: var(--wk-type-label-lg-size) var(--wk-font-sans); color: var(--wk-color-on-surface-variant)">{{ v }} · {{ l }}</p>
      <WExpansionPanels :variant="v" :layout="l" model-value="b">
        <WExpansionPanel value="a" :title="'First (' + v + ' · ' + l + ')'">Content of the first panel.</WExpansionPanel>
        <WExpansionPanel value="b" :title="'Second (' + v + ' · ' + l + ')'" subtitle="Open">Content of the second panel.</WExpansionPanel>
        <WExpansionPanel value="c" :title="'Third (' + v + ' · ' + l + ')'" disabled>Disabled.</WExpansionPanel>
      </WExpansionPanels>
    </section>
  </template>
</div>`,
  }),
}

export const Mandatory: Story = {
  name: 'Mandatory (one always open)',
  args: { mandatory: true },
  render: (args) => ({
    components: { WExpansionPanels, WExpansionPanel },
    setup: () => ({ args, step: ref('1') }),
    template: `<WExpansionPanels v-bind="args" v-model="step" style="inline-size: min(480px, var(--sb-avail))">
  <WExpansionPanel value="1" title="1. Shipping address">Street, city and postcode.</WExpansionPanel>
  <WExpansionPanel value="2" title="2. Delivery">Standard or express.</WExpansionPanel>
  <WExpansionPanel value="3" title="3. Payment">Card or PayPal.</WExpansionPanel>
</WExpansionPanels>`,
  }),
}

export const Standalone: Story = {
  render: () => ({
    components: { WExpansionPanel },
    setup: () => ({ open: ref(false) }),
    template: `<div style="inline-size: min(480px, var(--sb-avail))">
  <WExpansionPanel v-model:open="open" variant="filled" title="Order details" subtitle="3 items · €84.90" :heading-level="2">
    Two notebooks, one fountain pen. Ships in one parcel.
  </WExpansionPanel>
  <p style="font: var(--wk-type-body-sm-size) var(--wk-font-sans); color: var(--wk-color-on-surface-variant)">open: {{ open }}</p>
</div>`,
  }),
}

export const LongContent: Story = {
  name: 'Long titles and content',
  render: () => ({
    components: { WExpansionPanels, WExpansionPanel },
    template: `<WExpansionPanels model-value="a" style="inline-size: min(420px, var(--sb-avail))">
  <WExpansionPanel value="a" title="A very long panel title that needs to wrap onto a second line on narrow phones" subtitle="And a supporting line that is also fairly long">
    <p v-for="n in 4" :key="n" style="margin: 0 0 8px">Paragraph {{ n }}: height animates to the content's natural size without measuring, so content that changes size while open just reflows.</p>
  </WExpansionPanel>
  <WExpansionPanel value="b" title="Short">Short content.</WExpansionPanel>
</WExpansionPanels>`,
  }),
}
