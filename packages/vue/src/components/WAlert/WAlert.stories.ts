import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WAlert from './WAlert.vue'

const meta = {
  title: 'Components/Alert',
  component: WAlert,
  args: { type: 'info', variant: 'tonal', title: 'Update available', text: 'A new version is ready to install.', closable: false, dense: false },
  argTypes: {
    type: { control: 'inline-radio', options: ['info', 'success', 'warning', 'error'] },
    variant: { control: 'inline-radio', options: ['tonal', 'filled', 'outlined'] },
  },
  parameters: { docs: { description: { component: 'Inline message (info, success, warning, error) in three variants. Errors and warnings are assertive (`role="alert"`), info and success are polite (`role="status"`). Closable with a 48 px button and `v-model:open`.' } } },
} satisfies Meta<typeof WAlert>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const AllTypes: Story = {
  render: () => ({
    components: { WAlert },
    template: `<div style="display: grid; gap: 12px; max-inline-size: 560px">
      <template v-for="v in ['tonal', 'filled', 'outlined']" :key="v">
        <WAlert v-for="t in ['info', 'success', 'warning', 'error']" :key="v + t" :type="t" :variant="v" role="none" :text="v + ' ' + t + ' alert'" />
      </template>
    </div>`,
  }),
}

export const ClosableWithActions: Story = {
  render: () => ({
    components: { WAlert, WButton },
    setup: () => ({ open: ref(true) }),
    template: `<div style="max-inline-size: 560px">
      <WAlert v-model:open="open" type="warning" title="Storage almost full" closable>
        You have used 95% of your storage.
        <template #actions><WButton variant="text">Manage storage</WButton></template>
      </WAlert>
      <WButton v-if="!open" variant="tonal" @click="open = true">Show again</WButton>
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the alert is a panel of regular glass.
 * `tonal` is glass tinted with the type's container, `filled` with the type's colour (prominent
 * glass), `outlined` clear glass with an edge in the type's colour. Action buttons stay plain (no
 * glass on glass). Closing fades the content and the glass, never the alert as a whole, so it
 * refracts to the last frame.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [true, 'dark'] } },
  render: (args) => ({
    components: { WAlert, WButton },
    setup: () => ({ args, open: ref(true), types: ['info', 'success', 'warning', 'error'] as const }),
    template: `<section aria-label="Glass alerts" class="sb-backdrop sb-backdrop--themed"><div style="display: grid; gap: 12px; inline-size: min(560px, 100%)">
      <WAlert v-model:open="open" :glass="args.glass" type="info" title="Update available" text="A new version is ready to install." closable>
        <template #actions><WButton variant="text" size="sm" @click="open = false">Later</WButton><WButton variant="filled" size="sm">Install</WButton></template>
      </WAlert>
      <WButton v-if="!open" variant="tonal" glass style="justify-self: start" @click="open = true">Show the alert again</WButton>
      <WAlert v-for="t in types" :key="'t' + t" :glass="args.glass" :type="t" role="none" :text="'Tonal ' + t + ' alert on glass'" />
      <WAlert v-for="t in ['success', 'error']" :key="'f' + t" :glass="args.glass" :type="t" variant="filled" role="none" :text="'Filled ' + t + ' alert on glass'" />
      <WAlert v-for="t in ['warning', 'info']" :key="'o' + t" :glass="args.glass" :type="t" variant="outlined" role="none" dense closable :text="'Outlined, dense ' + t" />
    </div></section>`,
  }),
}

/** Dark glass: white text, the type's colour mixed into the dark wash; filled keeps its tint. */
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }
