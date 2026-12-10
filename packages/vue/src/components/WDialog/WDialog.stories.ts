import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTextField from '../WTextField/WTextField.vue'
import WMenu from '../WMenu/WMenu.vue'
import WDialog from './WDialog.vue'

const meta = {
  title: 'Components/Dialog',
  component: WDialog,
  args: { title: 'Discard draft?', description: 'Your message will be permanently deleted.', size: 'sm', sheet: 'auto', persistent: false, glass: false },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg', 'full'] },
    sheet: { control: 'inline-radio', options: ['auto', 'always', 'never'] },
    fullscreen: { control: 'inline-radio', options: [false, true, 'compact'] },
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

/**
 * M3 **full-screen dialog** (`fullscreen`): edge to edge with no corners. A 56 px header holds the close icon, the title and
 * the `confirm` slot ("Save"). The header tints once the content scrolls under it. With unsaved changes, `beforeClose` asks
 * "Discard changes?" in a nested dialog first. Menus and selects open above it.
 */
export const FullScreen: Story = {
  args: { title: 'New event', description: undefined, fullscreen: true },
  parameters: { docs: { story: { inline: false, height: '640px' } } },
  render: (args) => ({
    components: { WDialog, WButton, WTextField, WSwitch, WMenu },
    setup() {
      const open = ref(false)
      const title = ref('')
      const place = ref('')
      const notes = ref('')
      const allDay = ref(false)
      const repeat = ref('Does not repeat')
      const repeatItems = ['Does not repeat', 'Every day', 'Every week', 'Every month'].map((label) => ({ value: label, label }))
      const confirming = ref(false)
      let answer: ((discard: boolean) => void) | null = null
      const dirty = () => Boolean(title.value || place.value || notes.value)
      const reset = () => {
        title.value = place.value = notes.value = ''
      }
      const beforeClose = (reason: string) => {
        if (reason === 'action' || !dirty()) return true
        confirming.value = true
        return new Promise<boolean>((resolve) => (answer = resolve))
      }
      const decide = (discard: boolean) => {
        confirming.value = false
        answer?.(discard)
        answer = null
      }
      return { args, open, title, place, notes, allDay, repeat, repeatItems, confirming, beforeClose, decide, reset }
    },
    template: `<WDialog v-bind="args" v-model:open="open" :before-close="beforeClose" @closed="reset">
      <template #activator="{ props }"><WButton v-bind="props">New event</WButton></template>
      <template #confirm="{ close }"><WButton variant="text" @click="close('action')">Save</WButton></template>
      <div class="sb-col">
        <WTextField v-model="title" label="Title" autofocus />
        <WTextField v-model="place" label="Location" />
        <WSwitch v-model="allDay" label="All day" />
        <WMenu :items="repeatItems" label="Repeat" @select="(v) => (repeat = v)">
          <template #activator="{ props }"><WButton v-bind="props" variant="outlined">{{ repeat }}</WButton></template>
        </WMenu>
        <WTextField v-model="notes" label="Notes" multiline :rows="4" />
        <p v-for="n in 12" :key="n" style="margin: 0">Scroll the content: the header takes the container colour and lifts (elevation 2). Line {{ n }}.</p>
      </div>
    </WDialog>
    <WDialog v-model:open="confirming" title="Discard changes?" description="The event has not been saved." hide-close
      @update:open="(v) => !v && decide(false)">
      <template #actions>
        <WButton variant="text" @click="decide(false)">Keep editing</WButton>
        <WButton variant="text" @click="decide(true)">Discard</WButton>
      </template>
    </WDialog>`,
  }),
}

/**
 * `fullscreen="compact"`: full screen on phones, a basic dialog (with the confirm action in its actions row) on wider windows.
 * "Cancel" renders only in the basic layout (`v-if="!fullscreen"` on the `actions` slot): full screen, the close icon is the cancel.
 */
export const FullScreenOnCompact: Story = {
  args: { title: 'Rename file', description: undefined, fullscreen: 'compact' },
  render: (args) => ({
    components: { WDialog, WButton, WTextField },
    setup: () => ({ args, open: ref(false), name: ref('report.pdf') }),
    template: `<WDialog v-bind="args" v-model:open="open">
      <template #activator="{ props }"><WButton v-bind="props" variant="tonal">Rename</WButton></template>
      <WTextField v-model="name" label="File name" autofocus />
      <template #actions="{ close, fullscreen }"><WButton v-if="!fullscreen" variant="text" @click="close()">Cancel</WButton></template>
      <template #confirm="{ close }"><WButton variant="text" @click="close('action')">Save</WButton></template>
    </WDialog>`,
  }),
}
