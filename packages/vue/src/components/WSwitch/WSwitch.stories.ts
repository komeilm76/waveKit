import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { computed, ref } from 'vue'
import WSwitch from './WSwitch.vue'

const meta = {
  title: 'Components/Switch',
  component: WSwitch,
  args: { label: 'Wi-Fi', size: 'md', variant: 'inset', shape: 'round', orientation: 'horizontal', icons: false, disabled: false, labelPosition: 'end' },
  argTypes: {
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    variant: { control: 'inline-radio', options: ['inset', 'outset'] },
    shape: { control: 'inline-radio', options: ['round', 'square'] },
    orientation: { control: 'inline-radio', options: ['horizontal', 'vertical'] },
    labelPosition: { control: 'inline-radio', options: ['start', 'end'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'A switch toggles a setting **immediately**. Tap, click, Space/Enter, tap the label, or **drag the thumb** like on iOS/Android. The thumb grows while pressed and springs across; a tiny haptic tick confirms the change on supporting phones.\n\n- **Forms** (`name`): submits `value` (default `on`) only while on and enabled, like a checkbox, and resets with the form.\n- `trueValue` / `falseValue` model other values; `readonly` stays focusable but can\'t change; `loading` shows a spinner and blocks toggling while an immediate save runs; `hint` adds support text (replaced by an `error` message).\n- `size` (`xs`–`xl`), `variant` (`inset` — the M3 thumb inside the track — or `outset` — a thin track with a raised thumb that overhangs it) and `orientation="vertical"` (upright; on is up; drag vertically).\n- `shape="square"`: rounded-square track and thumb (Vuetify\'s `inset="square"`), every size and both variants.\n- `indeterminate` (`v-model:indeterminate`): neither on nor off — the thumb rests mid-track with a dash. ARIA has no mixed switch, so while mixed it is announced as a checkbox with `aria-checked="mixed"`; the next toggle picks a side.',
      },
    },
  },
} satisfies Meta<typeof WSwitch>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WSwitch },
    setup: () => ({ args, on: ref(true) }),
    template: `<WSwitch v-bind="args" v-model="on" />`,
  }),
}

export const WithIcons: Story = { ...Playground, args: { icons: true, label: 'Notifications' } }

export const SettingsList: Story = {
  render: () => ({
    components: { WSwitch },
    setup: () => ({ s: ref({ wifi: true, bt: false, airplane: false, dnd: true }) }),
    template: `<div class="sb-col" style="inline-size: min(360px, 100%)">
      <WSwitch v-model="s.wifi" label="Wi-Fi" label-position="start" style="justify-content: space-between" icons />
      <WSwitch v-model="s.bt" label="Bluetooth" label-position="start" style="justify-content: space-between" icons />
      <WSwitch v-model="s.airplane" label="Airplane mode" label-position="start" style="justify-content: space-between" icons />
      <WSwitch v-model="s.dnd" label="Do not disturb" label-position="start" style="justify-content: space-between" icons />
    </div>`,
  }),
}

export const Disabled: Story = { ...Playground, args: { disabled: true } }

export const SavingImmediately: Story = {
  parameters: { docs: { description: { story: 'A switch that saves on change: `loading` while the request runs (spinner, `aria-busy`, no double toggles); a failure rolls back and shows the error.' } } },
  render: () => ({
    components: { WSwitch },
    setup() {
      const on = ref(false)
      const loading = ref(false)
      const error = ref('')
      let fail = false
      async function save(next: boolean) {
        loading.value = true
        error.value = ''
        await new Promise((r) => setTimeout(r, 1200))
        loading.value = false
        fail = !fail
        if (!fail) return
        on.value = !next
        error.value = 'Could not save — try again'
      }
      return { on, loading, error, save }
    },
    template: `<WSwitch v-model="on" label="Back up photos" helper="Every other attempt fails, to show the rollback" :loading="loading" :error="error || undefined" @change="save" />`,
  }),
}

export const ValuesAndForms: Story = {
  render: () => ({
    components: { WSwitch },
    setup: () => {
      const answer = ref<'yes' | 'no'>('no')
      const sent = ref('')
      return {
        answer,
        sent,
        submit: (e: Event) => (sent.value = new URLSearchParams(new FormData(e.target as HTMLFormElement) as unknown as Record<string, string>).toString() || '(nothing)'),
      }
    },
    template: `<form class="sb-col" style="gap: 12px; align-items: flex-start" @submit.prevent="submit" @reset="sent = ''">
      <WSwitch v-model="answer" true-value="yes" false-value="no" name="newsletter" value="subscribed" label="Newsletter" helper="The model is 'yes' / 'no'; the form sends newsletter=subscribed only while on" />
      <WSwitch :model-value="true" readonly label="Managed by your organisation" />
      <code>model = {{ answer }}</code>
      <div class="sb-row" style="gap: 8px"><button type="submit">Submit</button><button type="reset">Reset</button></div>
      <code v-if="sent">submitted: {{ sent }}</code>
    </form>`,
  }),
}

/** Five sizes × both variants. Drag travel follows the geometry, so dragging works at every size. */
export const SizesAndVariants: Story = {
  render: () => ({
    components: { WSwitch },
    setup: () => ({ sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const, variants: ['inset', 'outset'] as const, on: ref<Record<string, boolean>>({}) }),
    template: `<div style="display:grid;grid-template-columns:auto repeat(5, auto);gap:16px 20px;align-items:center;justify-items:start;max-inline-size:100%;overflow-x:auto;padding:12px">
      <span />
      <span v-for="s in sizes" :key="s" style="font: var(--wk-type-label-md-weight) var(--wk-type-label-md-size) var(--wk-font-sans)">{{ s }}</span>
      <template v-for="v in variants" :key="v">
        <span style="font: var(--wk-type-label-md-weight) var(--wk-type-label-md-size) var(--wk-font-sans)">{{ v }}</span>
        <WSwitch v-for="s in sizes" :key="v + s" :size="s" :variant="v" icons :aria-label="v + ' ' + s" :model-value="on[v + s] ?? s === 'md'" @update:model-value="on[v + s] = $event" />
      </template>
    </div>`,
  }),
}

/** Upright switches: off at the bottom, on at the top; drag the thumb up or down. RTL doesn't flip them. */
export const Vertical: Story = {
  render: () => ({
    components: { WSwitch },
    setup: () => ({ a: ref(true), b: ref(false), c: ref(true), d: ref(false) }),
    template: `<div style="display:flex;gap:32px;align-items:center;flex-wrap:wrap">
      <WSwitch v-model="a" orientation="vertical" label="Lights" />
      <WSwitch v-model="b" orientation="vertical" icons size="lg" label="Heating" />
      <WSwitch v-model="c" orientation="vertical" variant="outset" label="Fan" />
      <WSwitch v-model="d" orientation="vertical" variant="outset" size="xl" icons label="Alarm" />
    </div>`,
  }),
}

/** The outset variant through every state. */
export const OutsetStates: Story = {
  render: () => ({
    components: { WSwitch },
    setup: () => ({ a: ref(false), b: ref(true) }),
    template: `<div class="sb-col" style="gap:16px">
      <WSwitch v-model="a" variant="outset" label="Off" />
      <WSwitch v-model="b" variant="outset" icons label="On, with icons" />
      <WSwitch :model-value="false" variant="outset" error="Required" label="Error" />
      <WSwitch :model-value="true" variant="outset" readonly label="Read-only" />
      <WSwitch :model-value="true" variant="outset" loading label="Saving…" />
      <WSwitch :model-value="false" variant="outset" disabled label="Disabled off" />
      <WSwitch :model-value="true" variant="outset" disabled label="Disabled on" />
    </div>`,
  }),
}

export const Square: Story = {
  parameters: { docs: { description: { story: '`shape="square"` (Vuetify `inset="square"`): corners scale with the track — md is 6 px track / 4 px thumb. Works with `outset` and `vertical` too.' } } },
  render: () => ({
    components: { WSwitch },
    setup: () => ({ sizes: ['xs', 'sm', 'md', 'lg', 'xl'] as const, on: ref(true), off: ref(false) }),
    template: `<div style="display: grid; gap: 16px">
      <div class="sb-row" style="gap: 20px"><WSwitch v-for="s in sizes" :key="s" v-model="on" shape="square" :size="s" :aria-label="'Square ' + s" /></div>
      <div class="sb-row" style="gap: 20px"><WSwitch v-for="s in sizes" :key="s" v-model="off" shape="square" :size="s" icons :aria-label="'Square off ' + s" /></div>
      <div class="sb-row" style="gap: 20px"><WSwitch v-model="on" shape="square" variant="outset" label="Outset" /><WSwitch v-model="on" shape="square" orientation="vertical" label="Vertical" /></div>
    </div>`,
  }),
}

export const Indeterminate: Story = {
  parameters: { docs: { description: { story: 'A "notify on all channels" switch summarising the ones below: mixed while they disagree. Toggling it picks a side for every channel.' } } },
  render: () => ({
    components: { WSwitch },
    setup() {
      const channels = ref({ email: true, push: false, sms: false })
      const all = computed(() => Object.values(channels.value).every(Boolean))
      const mixed = computed(() => !all.value && Object.values(channels.value).some(Boolean))
      const setAll = (v: boolean) => (channels.value = { email: v, push: v, sms: v })
      return { channels, all, mixed, setAll }
    },
    template: `<div style="display: grid; gap: 12px; justify-items: start">
      <WSwitch :model-value="all" :indeterminate="mixed" label="All channels" @update:model-value="setAll" @update:indeterminate="() => {}" />
      <div style="display: grid; gap: 8px; padding-inline-start: 24px">
        <WSwitch v-model="channels.email" size="sm" label="Email" />
        <WSwitch v-model="channels.push" size="sm" label="Push" />
        <WSwitch v-model="channels.sms" size="sm" label="SMS" />
      </div>
      <div class="sb-row" style="gap: 20px"><WSwitch indeterminate shape="square" label="Square" /><WSwitch indeterminate variant="outset" label="Outset" /><WSwitch indeterminate disabled label="Disabled" /></div>
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): an outline-free track and a white knob that
 * swells into a clear convex bubble while pressed or dragged, so the track colour refracts through
 * it. Press and hold a switch to see it. Every size, variant, shape and state keeps working.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] }, glassCurvature: { control: 'inline-radio', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] }, glassBubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] } },
  render: (args) => ({
    components: { WSwitch },
    setup: () => ({ args, s: ref({ a: true, b: false, c: true, d: false }) }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><div class="sb-col">
      <WSwitch v-bind="args" v-model="s.a" label="Wi-Fi" size="lg" />
      <WSwitch v-bind="args" v-model="s.b" label="Bluetooth" icons />
      <WSwitch v-bind="args" v-model="s.c" label="Outset" variant="outset" />
      <WSwitch v-bind="args" v-model="s.d" label="Read-only" readonly />
      <WSwitch v-bind="args" :model-value="true" label="Disabled" disabled />
      <WSwitch v-bind="args" :model-value="false" label="Accept the terms" error="Required" />
      <WSwitch v-bind="args" :model-value="true" label="Saving" loading />
      <WSwitch v-bind="args" :model-value="false" label="Some on" indeterminate />
      <WSwitch v-bind="args" v-model="s.c" label="Outset, square" variant="outset" shape="square" />
    </div></div>`,
  }),
}

/**
 * `glassCurvature`: the shape of the glass. `convex` (default) is the dome above, which magnifies the
 * track; `concave` is a dish that shrinks it, its rim reaching outward and lit from below, and its
 * resting knob is dimpled; `lip` is the switch's own profile (kube.io): convex on the outside,
 * concave in the middle — the centre zooms out while the edges still refract inward, which is what
 * separates it from the dish (whose rim reaches outward too); `saddle` is convex from every direction,
 * the rim wrapping outward round the whole edge; `saddle-inverse` is concave along the travel and
 * convex across it, its corners crossing between the two bends. Press and hold a switch in each column
 * to compare the glass.
 */
export const GlassConcave: Story = {
  name: 'Glass, concave',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSwitch },
    setup: () => ({ args, s: ref({ a: true, b: false, c: true, d: true, e: false, f: true, g: false, h: true, i: true, j: false, k: true, l: true, m: false, n: true, o: true }) }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(920px, var(--sb-avail))">
      <div style="display: flex; flex-wrap: wrap; gap: 32px; justify-content: center">
        <section aria-label="Convex" class="sb-col">
          <WSwitch v-bind="args" v-model="s.a" label="Convex" size="lg" glass-curvature="convex" />
          <WSwitch v-bind="args" v-model="s.b" label="Icons" icons glass-curvature="convex" />
          <WSwitch v-bind="args" v-model="s.c" label="Outset" variant="outset" glass-curvature="convex" />
        </section>
        <section aria-label="Concave" class="sb-col">
          <WSwitch v-bind="args" v-model="s.d" label="Concave" size="lg" glass-curvature="concave" />
          <WSwitch v-bind="args" v-model="s.e" label="Icons" icons glass-curvature="concave" />
          <WSwitch v-bind="args" v-model="s.f" label="Outset" variant="outset" glass-curvature="concave" />
        </section>
        <section aria-label="Lip" class="sb-col">
          <WSwitch v-bind="args" v-model="s.g" label="Lip" size="lg" glass-curvature="lip" />
          <WSwitch v-bind="args" v-model="s.h" label="Icons" icons glass-curvature="lip" />
          <WSwitch v-bind="args" v-model="s.i" label="Outset" variant="outset" glass-curvature="lip" />
        </section>
        <section aria-label="Saddle" class="sb-col">
          <WSwitch v-bind="args" v-model="s.j" label="Saddle" size="lg" glass-curvature="saddle" />
          <WSwitch v-bind="args" v-model="s.k" label="Icons" icons glass-curvature="saddle" />
          <WSwitch v-bind="args" v-model="s.l" label="Outset" variant="outset" glass-curvature="saddle" />
        </section>
        <section aria-label="Saddle-inverse" class="sb-col">
          <WSwitch v-bind="args" v-model="s.m" label="Saddle-inverse" size="lg" glass-curvature="saddle-inverse" />
          <WSwitch v-bind="args" v-model="s.n" label="Icons" icons glass-curvature="saddle-inverse" />
          <WSwitch v-bind="args" v-model="s.o" label="Outset" variant="outset" glass-curvature="saddle-inverse" />
        </section>
      </div>
    </div>`,
  }),
}

/**
 * `glassBubble`: the pressed bubble's size against the track. `inset` sits inside the track, `onset` is
 * as thick as the track, `outset` (default) overhangs it. Every size works with either curvature and
 * both variants (on the thin outset track an inset bubble is small, as the track is). Press and hold a
 * switch to see its bubble.
 */
export const GlassBubbleSizes: Story = {
  name: 'Glass, bubble sizes',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WSwitch },
    setup: () => ({
      args,
      sizes: ['inset', 'onset', 'outset'] as const,
      curvatures: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] as const,
      s: ref<Record<string, boolean>>({}),
    }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(880px, var(--sb-avail))">
      <div style="display: grid; grid-template-columns: auto repeat(4, auto); gap: 20px 40px; align-items: center; justify-content: center">
        <span />
        <p v-for="c in curvatures" :key="c" class="sb-label" style="margin: 0; text-transform: capitalize">{{ c }}</p>
        <template v-for="b in sizes" :key="b">
          <p class="sb-label" style="margin: 0; text-transform: capitalize">{{ b }}</p>
          <div v-for="c in curvatures" :key="c" class="sb-col" style="gap: 12px">
            <WSwitch v-bind="args" :model-value="s[c + b] ?? true" @update:model-value="s[c + b] = $event" label="Standard" size="lg" :glass-curvature="c" :glass-bubble="b" />
            <WSwitch v-bind="args" :model-value="s[c + b + 'o'] ?? false" @update:model-value="s[c + b + 'o'] = $event" label="Outset variant" size="lg" variant="outset" :glass-curvature="c" :glass-bubble="b" />
          </div>
        </template>
      </div>
    </div>`,
  }),
}
