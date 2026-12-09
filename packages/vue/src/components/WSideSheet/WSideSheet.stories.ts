import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WSlider from '../WSlider/WSlider.vue'
import WSideSheet from './WSideSheet.vue'

const meta = {
  title: 'Components/Side Sheet',
  component: WSideSheet,
  args: { title: 'Filters', modal: true, side: 'end', detached: false, width: 360, showBack: false },
  argTypes: {
    modal: { control: 'inline-radio', options: [true, false, 'auto'] },
    side: { control: 'inline-radio', options: ['start', 'end'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Secondary content beside the main view. **Modal** (default): a dialog over a scrim — focus trap and restore, Esc, scrim, and a **swipe toward its edge** to close (rubber-bands inward; drags starting on fields or sliders are left alone). **Standard** (`modal=false`): an `<aside>` in the layout whose width animates, so the content reflows; closed, it is hidden from focus and screen readers but keeps its state. `modal="auto"` switches at the expanded breakpoint (840 px). Optional back button for multi-step sheets; the `actions` slot is a footer under a divider.',
      },
    },
  },
} satisfies Meta<typeof WSideSheet>
export default meta
type Story = StoryObj<typeof meta>

const filters = `
  <p style="margin:0 0 8px">Narrow the results.</p>
  <div style="display:grid;gap:4px">
    <WCheckbox v-model="f.unread" label="Unread only" />
    <WCheckbox v-model="f.attachments" label="Has attachments" />
    <WCheckbox v-model="f.starred" label="Starred" />
  </div>
  <p style="margin:16px 0 4px">Max size: {{ f.size }} MB</p>
  <WSlider v-model="f.size" :min="1" :max="50" label="Max size" />`

const setupFilters = () => ({ f: ref({ unread: true, attachments: false, starred: false, size: 10 }).value })

export const Modal: Story = {
  render: (args) => ({
    components: { WSideSheet, WButton, WCheckbox, WSlider },
    setup: () => ({ args, open: ref(false), ...setupFilters() }),
    template: `<div>
      <WButton variant="tonal" @click="open = true">Open filters</WButton>
      <WSideSheet v-bind="args" v-model:open="open">
        ${filters}
        <template #actions="{ close }">
          <WButton variant="filled" @click="close()">Apply</WButton>
          <WButton variant="outlined" @click="close()">Cancel</WButton>
        </template>
      </WSideSheet>
    </div>`,
  }),
}

export const Detached: Story = {
  args: { detached: true },
  render: Modal.render,
}

export const Standard: Story = {
  args: { modal: false },
  render: (args) => ({
    components: { WSideSheet, WButton, WCheckbox, WSlider },
    setup: () => ({ args, open: ref(true), ...setupFilters() }),
    template: `<div style="display:flex;block-size:460px;max-inline-size:var(--sb-avail);border:1px solid var(--wk-color-outline-variant);border-radius:12px;overflow:clip">
      <main style="flex:1 1 0;min-inline-size:0;padding:16px">
        <WButton variant="tonal" :aria-expanded="String(open)" @click="open = !open">{{ open ? 'Hide' : 'Show' }} filters</WButton>
        <p>Main content reflows while the sheet opens and closes.</p>
        <p>Unread only: <strong>{{ f.unread }}</strong> · max size <strong>{{ f.size }} MB</strong></p>
      </main>
      <WSideSheet v-bind="args" v-model:open="open">${filters}</WSideSheet>
    </div>`,
  }),
}

export const MultiStep: Story = {
  args: { title: 'Settings' },
  render: (args) => ({
    components: { WSideSheet, WButton, WCheckbox },
    setup: () => ({ args, open: ref(false), step: ref<'root' | 'notifications'>('root'), on: ref(true) }),
    template: `<div>
      <WButton variant="tonal" @click="step = 'root'; open = true">Open settings</WButton>
      <WSideSheet v-bind="args" v-model:open="open" :title="step === 'root' ? 'Settings' : 'Notifications'" :show-back="step !== 'root'" @back="step = 'root'">
        <div v-if="step === 'root'" style="display:grid;gap:8px;justify-items:start">
          <WButton variant="text" @click="step = 'notifications'">Notifications</WButton>
          <WButton variant="text" disabled>Privacy</WButton>
        </div>
        <WCheckbox v-else v-model="on" label="Email notifications" />
      </WSideSheet>
    </div>`,
  }),
}

export const StartSideRightToLeft: Story = {
  args: { side: 'start', title: 'التصفية' },
  render: (args) => ({
    components: { WSideSheet, WButton },
    setup: () => ({ args, open: ref(false) }),
    template: `<div dir="rtl">
      <WButton variant="tonal" @click="open = true">فتح</WButton>
      <WSideSheet v-bind="args" v-model:open="open" close-label="إغلاق"><p>المحتوى</p></WSideSheet>
    </div>`,
  }),
}
