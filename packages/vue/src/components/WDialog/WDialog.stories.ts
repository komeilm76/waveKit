import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTextField from '../WTextField/WTextField.vue'
import WDialog from './WDialog.vue'

const meta = {
  title: 'Components/Dialog',
  component: WDialog,
  args: { title: 'Discard draft?', description: 'Your message will be permanently deleted.', size: 'sm', sheet: 'auto', persistent: false, glass: false },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg', 'full'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          '**Adapts to the device.** On tablets and desktops it is a centred dialog that grows out of the point you tapped',
          'or clicked, which keeps spatial context. On phones (compact width) it becomes a **bottom sheet** that is easy to reach with the thumb.',
          'Drag it down or flick it to dismiss; dragging upward rubber-bands. It traps focus and restores it on close, locks page scroll without a layout jump,',
          'and Esc closes only the top-most dialog. A `persistent` dialog gives a gentle "nope" pulse instead of closing.',
          'Try the phone viewport in the toolbar.',
        ].join(' '),
      },
      story: { inline: false, height: '420px' },
    },
  },
} satisfies Meta<typeof WDialog>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WDialog, WButton },
    setup: () => ({ args, open: ref(false) }),
    template: `<WDialog v-bind="args" v-model:open="open">
      <template #activator="{ props }"><WButton v-bind="props" color="error" variant="tonal">Discard draft</WButton></template>
      <template #actions="{ close }">
        <WButton variant="text" @click="close()">Cancel</WButton>
        <WButton color="error" @click="close()">Discard</WButton>
      </template>
    </WDialog>`,
  }),
}

export const Form: Story = {
  args: { title: 'New contact', description: undefined, size: 'md' },
  render: (args) => ({
    components: { WDialog, WButton, WTextField, WSwitch },
    setup: () => ({ args, open: ref(false), name: ref(''), email: ref(''), fav: ref(false) }),
    template: `<WDialog v-bind="args" v-model:open="open">
      <template #activator="{ props }"><WButton v-bind="props">Add contact</WButton></template>
      <div class="sb-col">
        <WTextField v-model="name" label="Name" autocomplete="name" autofocus />
        <WTextField v-model="email" label="Email" type="email" inputmode="email" autocomplete="email" />
        <WSwitch v-model="fav" label="Add to favourites" />
      </div>
      <template #actions="{ close }">
        <WButton variant="text" @click="close()">Cancel</WButton>
        <WButton @click="close()">Save</WButton>
      </template>
    </WDialog>`,
  }),
}

export const BottomSheet: Story = { ...Playground, args: { sheet: 'always', title: 'Share', description: 'Drag the handle down or flick to dismiss.' } }
export const Persistent: Story = { ...Playground, args: { persistent: true, title: 'Unsaved changes', description: 'Click outside or press Esc — the dialog refuses with a gentle pulse.' } }
export const Glass: Story = {
  args: { glass: true },
  render: (args) => ({
    components: { WDialog, WButton },
    setup: () => ({ args, open: ref(false) }),
    template: `<div class="sb-backdrop"><WDialog v-bind="args" v-model:open="open">
      <template #activator="{ props }"><WButton v-bind="props" variant="glass" size="lg">Open glass dialog</WButton></template>
      <template #actions="{ close }"><WButton @click="close()">OK</WButton></template>
    </WDialog></div>`,
  }),
}
