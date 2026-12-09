import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { rules } from '@wavekit/core'
import { ref } from 'vue'
import { useForm } from '../../composables/useForm.ts'
import WCheckbox from '../WCheckbox/WCheckbox.vue'
import WDatePicker from '../WDatePicker/WDatePicker.vue'
import WTextField from '../WTextField/WTextField.vue'
import WButton from '../WButton/WButton.vue'
import WButtonGroup from '../WButtonGroup/WButtonGroup.vue'
import WChip from '../WChip/WChip.vue'
import WChipGroup from '../WChipGroup/WChipGroup.vue'
import WDateRangePicker from '../WDateRangePicker/WDateRangePicker.vue'
import WFileUpload from '../WFileUpload/WFileUpload.vue'
import WRadio from '../WRadio/WRadio.vue'
import WRadioGroup from '../WRadioGroup/WRadioGroup.vue'
import WRangeSlider from '../WRangeSlider/WRangeSlider.vue'
import WScrollField from '../WScrollField/WScrollField.vue'
import WSelect from '../WSelect/WSelect.vue'
import WSlider from '../WSlider/WSlider.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTimePicker from '../WTimePicker/WTimePicker.vue'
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
        <WCheckbox v-bind="form.field('terms')" label="I accept the terms" />
        <div style="display: flex; gap: 8px">
          <WButton type="submit" :loading="form.isSubmitting.value">{{ form.isSubmitting.value ? 'Creating…' : 'Create account' }}</WButton>
          <WButton type="reset" variant="text">Reset</WButton>
        </div>
        <output v-if="result">{{ result }}</output>
      </WForm>`,
  }),
}

/**
 * Every form control takes the same `v-bind="form.field(name)"`: `error` (string → message +
 * aria-describedby, boolean → state only), one `blur` per control (groups too), and `name` for
 * native submission. Submit empty to see all errors; focus lands on the first invalid control.
 */
export const EveryControl: Story = {
  args: { form: undefined as never },
  render: () => ({
    components: { WForm, WTextField, WCheckbox, WSwitch, WSelect, WDatePicker, WDateRangePicker, WTimePicker, WRadioGroup, WRadio, WChipGroup, WChip, WButtonGroup, WSlider, WRangeSlider, WScrollField, WFileUpload, WButton },
    setup: () => {
      const result = ref('')
      const need = (msg: string) => (v: unknown) => (v === null || v === false || v === '' || (Array.isArray(v) && (v.length === 0 || v.every((x) => x === null))) ? msg : true)
      const form = useForm({
        initialValues: {
          plan: null as string | null,
          fruit: null as string | null,
          stay: [null, null] as [string | null, string | null],
          time: null as string | null,
          tags: [] as string[],
          view: null as string | null,
          volume: 0,
          price: [0, 100] as [number, number],
          guests: 0,
          files: [] as File[],
          alerts: false,
          terms: false,
        },
        rules: {
          plan: [need('Choose a plan')],
          fruit: [need('Pick a fruit')],
          stay: [need('Choose your dates')],
          time: [need('Choose an arrival time')],
          tags: [need('Pick at least one tag')],
          view: [need('Pick a view')],
          volume: [(v: number) => v >= 10 || 'Turn it up to at least 10'],
          price: [(v: [number, number]) => v[1] - v[0] <= 60 || 'Narrow the range to 60 or less'],
          guests: [(v: number) => v >= 1 || 'At least one guest'],
          files: [need('Attach a document')],
          alerts: [(v: boolean) => v || 'Alerts are required for this plan'],
          terms: [(v: boolean) => v || 'Please accept the terms'],
        },
        onSubmit: (values) => {
          result.value = JSON.stringify({ ...values, files: values.files.map((f) => f.name) })
        },
      })
      return { form, result, fruits: [{ value: 'apple', label: 'Apple' }, { value: 'pear', label: 'Pear' }] }
    },
    template: `
      <WForm :form="form" style="display: grid; gap: 20px; max-inline-size: 420px">
        <WRadioGroup v-bind="form.field('plan')" label="Plan" helper="You can change it later">
          <WRadio value="basic" label="Basic" /><WRadio value="pro" label="Pro" />
        </WRadioGroup>
        <WSelect v-bind="form.field('fruit')" label="Fruit" :options="fruits" />
        <WDateRangePicker v-bind="form.field('stay')" label="Stay" />
        <WTimePicker v-bind="form.field('time')" label="Arrival" min="14:00" max="22:00" helper="Check-in 14:00–22:00" />
        <WChipGroup v-bind="form.field('tags')" label="Tags" multiple>
          <WChip variant="filter" value="quiet" label="Quiet" /><WChip variant="filter" value="view" label="Sea view" />
        </WChipGroup>
        <WButtonGroup v-bind="form.field('view')" label="View" select="single" :items="[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]" />
        <WSlider v-bind="form.field('volume')" label="Volume" />
        <WRangeSlider v-bind="form.field('price')" label="Price" />
        <WScrollField v-bind="form.field('guests')" label="Guests" :min="0" :max="12" />
        <WFileUpload v-bind="form.field('files')" />
        <WSwitch v-bind="form.field('alerts')" label="Booking alerts" />
        <WCheckbox v-bind="form.field('terms')" label="I accept the terms" />
        <WButton type="submit">Book</WButton>
        <output v-if="result">{{ result }}</output>
      </WForm>`,
  }),
}
