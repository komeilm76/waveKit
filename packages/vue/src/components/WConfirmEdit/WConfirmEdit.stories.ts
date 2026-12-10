import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WCard from '../WCard/WCard.vue'
import WButton from '../WButton/WButton.vue'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WTextField from '../WTextField/WTextField.vue'
import WConfirmEdit from './WConfirmEdit.vue'

const meta = {
  title: 'Components/Confirm Edit',
  component: WConfirmEdit,
  args: { modelValue: undefined, okText: 'OK', cancelText: 'Cancel', color: 'primary', hideActions: false, disabled: undefined },
  argTypes: {
    modelValue: { control: false },
    color: { control: 'select', options: ['primary', 'secondary', 'tertiary', 'error'] },
    disabled: {
      control: 'select',
      options: ['auto', 'true', 'false', 'save', 'cancel'],
      mapping: { auto: undefined, true: true, false: false, save: ['save'], cancel: ['cancel'] },
      description: 'Default (auto): both disabled while nothing changed. `true` / `false` for both, or a list (`[\'save\']`).',
    },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Edit a **copy** of a value and apply it with OK, or throw the edits away with Cancel (Vuetify `v-confirm-edit`). The default slot gets `model` (a ref to the draft — a deep copy, so nested edits never leak), `save`, `cancel`, `isPristine` and the rendered `actions` (place them yourself by rendering `actions`; otherwise they follow the content). The actions are disabled while nothing changed; `disabled` overrides that (`true`, `false`, or `[\'save\']` / `[\'cancel\']`). A new value from outside replaces the draft.',
      },
    },
  },
} satisfies Meta<typeof WConfirmEdit>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  args: { modelValue: 'Ada Lovelace' },
  render: (args) => ({
    components: { WConfirmEdit, WTextField, WButton },
    setup: () => ({ args, name: ref('Ada Lovelace') }),
    template: `<div style="display: grid; gap: 12px; max-width: 360px">
      <WConfirmEdit v-model="name" :ok-text="args.okText" :cancel-text="args.cancelText" :color="args.color" :hide-actions="args.hideActions" :disabled="args.disabled" v-slot="{ model, save, cancel, isPristine }">
        <WTextField v-model="model.value" label="Display name" @keydown.enter="save" />
        <div v-if="args.hideActions" style="display: flex; gap: 8px">
          <WButton variant="tonal" :disabled="isPristine" @click="save">Apply</WButton>
          <WButton variant="text" :disabled="isPristine" @click="cancel">Revert</WButton>
        </div>
      </WConfirmEdit>
      <code>saved = {{ name }}</code>
    </div>`,
  }),
}

export const OwnButtons: Story = {
  name: 'Own buttons (hideActions)',
  parameters: { docs: { description: { story: '`hide-actions` drops the default row; the slot\'s `save`, `cancel` and `isPristine` drive your own controls (Enter in the field applies, too).' } } },
  render: () => ({
    components: { WConfirmEdit, WTextField, WButton },
    setup: () => ({ limit: ref('250') }),
    template: `<div style="display: grid; gap: 12px; max-width: 360px">
      <WConfirmEdit v-model="limit" hide-actions v-slot="{ model, save, cancel, isPristine }">
        <WTextField v-model="model.value" inputmode="numeric" label="Monthly limit" suffix="€" @keydown.enter="save" />
        <div style="display: flex; gap: 8px; justify-content: flex-end">
          <WButton variant="text" :disabled="isPristine" @click="cancel">Revert</WButton>
          <WButton variant="filled" :disabled="isPristine" @click="save">Apply</WButton>
        </div>
      </WConfirmEdit>
      <code>saved = {{ limit }}</code>
    </div>`,
  }),
}

export const ObjectInACard: Story = {
  parameters: { docs: { description: { story: 'An object draft with the actions placed in the card footer via the `actions` slot prop.' } } },
  render: () => ({
    components: { WConfirmEdit, WTextField, WCheckbox, WCard },
    setup: () => ({ profile: ref({ name: 'Grace Hopper', email: 'grace@navy.mil', newsletter: true }) }),
    template: `<div style="display: grid; gap: 12px; max-width: 400px">
      <WConfirmEdit v-model="profile" ok-text="Save" v-slot="{ model, actions, isPristine }">
        <WCard variant="outlined">
          <div style="display: grid; gap: 12px; padding: 16px">
            <strong>Profile {{ isPristine ? '' : '· edited' }}</strong>
            <WTextField v-model="model.value.name" label="Name" />
            <WTextField v-model="model.value.email" label="Email" type="email" />
            <WCheckbox v-model="model.value.newsletter" label="Newsletter" />
            <component :is="actions" />
          </div>
        </WCard>
      </WConfirmEdit>
      <code style="overflow-wrap: anywhere">saved = {{ JSON.stringify(profile) }}</code>
    </div>`,
  }),
}
