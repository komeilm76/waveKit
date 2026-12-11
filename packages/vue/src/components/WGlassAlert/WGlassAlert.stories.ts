import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WGlassField from '../WGlassField/WGlassField.vue'
import WGlassAlert, { type GlassAlertAction } from './WGlassAlert.vue'

const meta = {
  title: 'Effects/Glass alert',
  component: WGlassAlert,
  args: {
    title: 'Delete photo?',
    message: 'This photo will be deleted from all your devices.',
    actions: [
      { label: 'Cancel', role: 'cancel' },
      { label: 'Delete', role: 'destructive' },
    ],
    tint: 'light',
    stacked: false,
  },
  argTypes: { tint: { control: 'inline-radio', options: ['light', 'dark'] } },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: [
          'The iOS 26 alert on Liquid Glass. A thick glass panel asks one question over a dimmed page: a title and a message on the leading side, and capsule buttons below.',
          'Two buttons sit side by side and three stack (two long labels stack too). **Cancel** goes first in a row and last in a stack, and Esc chooses it;',
          'the **preferred** action is filled and Enter chooses it; a **destructive** one is red. Press a button and slide onto another to choose that one instead, as on iOS.',
          'It is a WAI-ARIA `alertdialog`: focus moves to the least destructive button (or a field), stays inside, and returns to the opener. A tap outside does nothing.',
        ].join(' '),
      },
      story: { inline: false, height: '560px' },
    },
  },
} satisfies Meta<typeof WGlassAlert>
export default meta
type Story = StoryObj<typeof meta>

/** A page to dim and refract: tiles, colour and text behind the panel. */
const scene = (inner: string, dark = false) => `<div class="sb-backdrop ${dark ? '' : 'sb-backdrop--themed'}" style="border-radius: 0; min-block-size: 100vh; align-content: center; gap: 16px">
  <p style="margin: 0; max-inline-size: 34ch; text-align: center; font: 600 20px/1.4 var(--wk-font-sans)${dark ? '; color: white' : ''}">Glass needs something behind it: a photo, colour, a page of text.</p>
  ${inner}
</div>`

export const Playground: Story = {
  render: (args) => ({
    components: { WGlassAlert, WButton },
    setup: () => ({ args, open: ref(false), last: ref('') }),
    template: scene(`<WButton color="error" variant="tonal" @click="open = true">Delete photo</WButton>
      <output aria-live="polite" style="min-block-size: 1.5em">{{ last && 'Chose: ' + last }}</output>
      <WGlassAlert v-bind="args" v-model:open="open" @action="(a) => (last = a.label)" />`),
  }),
}

/** The default action is filled, and Enter chooses it. It sits on the trailing side of a row. */
export const Preferred: Story = {
  args: {
    title: 'Save changes?',
    message: 'Your edits will be saved to iCloud.',
    actions: [
      { label: 'Cancel', role: 'cancel' },
      { label: 'Save', preferred: true },
    ],
  },
  render: Playground.render,
}

/** Three actions stack, with Cancel last. */
export const Stacked: Story = {
  args: {
    title: 'Save this draft?',
    message: 'If you don’t save it, your changes will be lost.',
    actions: [
      { label: 'Save draft', preferred: true },
      { label: 'Delete draft', role: 'destructive' },
      { label: 'Cancel', role: 'cancel' },
    ],
  },
  render: Playground.render,
}

/** Two labels that do not fit side by side stack automatically (iOS measures them too). */
export const LongLabels: Story = {
  args: {
    title: 'Allow “Maps” to use your location?',
    message: 'Your location is used to show nearby places and directions.',
    actions: [
      { label: 'Allow while using the app', preferred: true },
      { label: 'Don’t allow', role: 'cancel' },
    ],
  },
  render: Playground.render,
}

/**
 * A field in the default slot draws flat on the panel (glass inside glass only sees the panel).
 * Focus starts in the field, and Enter there chooses the preferred action, which stays disabled
 * until there is a name.
 */
export const WithField: Story = {
  args: { title: 'Rename album', message: 'Enter a new name for this album.', actions: undefined },
  render: (args) => ({
    components: { WGlassAlert, WGlassField, WButton },
    setup: () => {
      const name = ref('Summer 2026')
      const actions = computed<GlassAlertAction[]>(() => [
        { label: 'Cancel', role: 'cancel' },
        { label: 'Rename', preferred: true, disabled: name.value.trim() === '' },
      ])
      return { args, open: ref(false), name, actions, last: ref('') }
    },
    template: scene(`<WButton @click="open = true">Rename album</WButton>
      <output aria-live="polite" style="min-block-size: 1.5em">{{ last }}</output>
      <WGlassAlert v-bind="args" :actions="actions" v-model:open="open" @action="(a) => a.preferred && (last = 'Renamed to ' + name)">
        <WGlassField v-model="name" label="Album name" />
      </WGlassAlert>`),
  }),
}

/** Dark glass with white text, for dark content (photos, video) in either colour mode. */
export const Dark: Story = {
  args: {
    tint: 'dark',
    title: 'Stop recording?',
    message: 'The video recorded so far will be saved to your library.',
    actions: [
      { label: 'Keep recording', role: 'cancel' },
      { label: 'Stop', preferred: true },
    ],
  },
  render: (args) => ({
    components: { WGlassAlert, WButton },
    setup: () => ({ args, open: ref(false) }),
    template: scene(`<WButton @click="open = true">Stop recording</WButton><WGlassAlert v-bind="args" v-model:open="open" />`, true),
  }),
}
