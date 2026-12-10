import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WCard from '../WCard/WCard.vue'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WTextField from '../WTextField/WTextField.vue'
import WConfirmEdit from './WConfirmEdit.vue'

const meta = {
  title: 'Components/Confirm Edit',
  component: WConfirmEdit,
  args: { modelValue: undefined, okText: 'OK', cancelText: 'Cancel', color: 'primary', hideActions: false },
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
    components: { WConfirmEdit, WTextField },
    setup: () => ({ args, name: ref('Ada Lovelace') }),
    template: `<div style="display: grid; gap: 12px; max-width: 360px">
      <WConfirmEdit v-model="name" :ok-text="args.okText" :cancel-text="args.cancelText" :color="args.color" :hide-actions="args.hideActions" v-slot="{ model }">
        <WTextField v-model="model.value" label="Display name" />
      </WConfirmEdit>
      <code>saved = {{ name }}</code>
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
