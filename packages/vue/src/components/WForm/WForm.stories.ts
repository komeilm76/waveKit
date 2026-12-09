import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { rules } from '@wavekit/core'
import { ref } from 'vue'
import { useForm } from '../../composables/useForm.ts'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WDatePicker from '../WDatePicker/WDatePicker.vue'
import WTextField from '../WTextField/WTextField.vue'
import WButton from '../WButton/WButton.vue'
import WForm from './WForm.vue'

const meta = {
  title: 'Data/Form',
  component: WForm,
  parameters: {
    docs: {
      description: {
        component:
          '`useForm()` + `<WForm>` implement one error-timing policy: errors appear **after blur or submit** (never while typing the first time), then re-validate **on every keystroke** so they disappear as soon as the value is fixed. Submit validates everything and focuses the first invalid field (or the linked error summary). Async rules are race-safe. Try "taken" as the username.',
      },
    },
  },
} satisfies Meta<typeof WForm>
export default meta
type Story = StoryObj<typeof meta>

const taken = (v: unknown) => new Promise<true | string>((r) => setTimeout(() => r(String(v).toLowerCase() === 'taken' ? 'This username is taken' : true), 300))

export const SignUp: Story = {
  args: { form: undefined as never },
  render: () => ({
    components: { WForm, WTextField, WCheckbox, WDatePicker, WButton },
    setup: () => {
      const result = ref('')
      const form = useForm({
        initialValues: { username: '', email: '', password: '', birthday: null as string | null, terms: false },
        rules: {
          username: [rules.required(), rules.minLength(3), taken],
          email: [rules.required(), rules.email()],
          password: [rules.required(), rules.minLength(8, 'Use at least 8 characters')],
          birthday: [rules.required('Enter your date of birth')],
          terms: [(v: boolean) => v || 'Please accept the terms'],
        },
        onSubmit: async (values) => {
          await new Promise((r) => setTimeout(r, 600))
          result.value = JSON.stringify(values)
        },
      })
      return { form, result }
    },
    template: `
      <WForm :form="form" summary :field-labels="{ username: 'Username', email: 'Email', password: 'Password', birthday: 'Date of birth', terms: 'Terms' }" style="max-inline-size: 380px">
        <WTextField v-bind="form.field('username')" label="Username" autocomplete="username" />
        <WTextField v-bind="form.field('email')" label="Email" type="email" autocomplete="email" />
        <WTextField v-bind="form.field('password')" label="Password" type="password" autocomplete="new-password" helper="At least 8 characters" />
        <WDatePicker v-bind="form.field('birthday')" label="Date of birth" max="2026-12-06" />
        <WCheckbox v-bind="form.field('terms')" :error="!!form.errors.value.terms" label="I accept the terms" />
        <p v-if="form.errors.value.terms" style="margin: 0; color: var(--wk-color-error)">{{ form.errors.value.terms }}</p>
        <div style="display: flex; gap: 8px">
          <WButton type="submit" :loading="form.isSubmitting.value">{{ form.isSubmitting.value ? 'Creating…' : 'Create account' }}</WButton>
          <WButton type="reset" variant="text">Reset</WButton>
        </div>
        <output v-if="result">{{ result }}</output>
      </WForm>`,
  }),
}
