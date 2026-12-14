import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WTabs from './WTabs.vue'

const items = [
  { value: 'flights', label: 'Flights' },
  { value: 'trips', label: 'Trips', badge: 3 },
  { value: 'explore', label: 'Explore' },
  { value: 'saved', label: 'Saved' },
  { value: 'archived', label: 'Archived', disabled: true },
]

const meta = {
  title: 'Components/Tabs',
  component: WTabs,
  args: { items, variant: 'primary', align: 'start', activation: 'auto', swipeable: true, label: 'Travel sections', orientation: 'horizontal', size: 'lg' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary'] },
    align: { control: 'inline-radio', options: ['start', 'center', 'stretch'] },
    activation: { control: 'inline-radio', options: ['auto', 'manual'] },
    orientation: { control: 'inline-radio', options: ['horizontal', 'vertical'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The indicator is **elastic**: its leading edge moves on a faster spring than its trailing edge, so it stretches',
          'toward the target and contracts on arrival. Panels slide in from the side you navigated toward. On touch screens',
          'you can **swipe the panel** to change tabs. Arrow keys, Home and End move focus (roving tabindex).',
          '`orientation="vertical"` stacks the tabs beside the panel (↑/↓, the indicator on the edge next to the panel).',
          '`size` is `sm` / `md` / `lg` (32 / 40 / 48 px; lg is the M3 default).',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WTabs>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref('flights') }),
    template: `<div style="max-inline-size: 640px">
      <WTabs v-bind="args" v-model="tab">
        <template #default="{ item }">
          <h3 style="margin: 0 0 8px">{{ item.label }}</h3>
          <p style="margin: 0; color: var(--wk-color-on-surface-variant)">Content for “{{ item.label }}”. On a phone, swipe left or right here.</p>
        </template>
      </WTabs></div>`,
  }),
}

export const Secondary: Story = { ...Playground, args: { variant: 'secondary', align: 'stretch' } }

export const Scrollable: Story = {
  args: { items: Array.from({ length: 14 }, (_, i) => ({ value: i, label: `Category ${i + 1}` })) },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref(0) }),
    template: `<div style="max-inline-size: 420px"><WTabs v-bind="args" v-model="tab"><template #default="{ item }">Selected: {{ item.label }}</template></WTabs></div>`,
  }),
}

const tabIcon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`
const iconTabs = [
  { value: 'flights', label: 'Flights', icon: tabIcon('M10.18 9 3 13.5V15l7.18-2.25V17L8.5 18.5V20l3.5-1 3.5 1v-1.5L13.82 17v-4.25L21 15v-1.5L13.82 9V4.5a1.5 1.5 0 0 0-3 0Z') },
  { value: 'trips', label: 'Trips', icon: tabIcon('M14 6V4h-4v2Zm-10 2v11h16V8Zm16-2q.83 0 1.41.59T22 8v11q0 .83-.59 1.41T20 21H4q-.83 0-1.41-.59T2 19V8q0-.83.59-1.41T4 6h4V4q0-.83.59-1.41T10 2h4q.83 0 1.41.59T16 4v2Z'), badge: 3 },
  { value: 'saved', label: 'Saved', icon: tabIcon('m12 21-1.45-1.3q-2.53-2.27-4.17-3.93T3.75 12.8Q2.75 11.5 2.38 10.4T2 8.15Q2 5.8 3.58 4.22T7.5 2.65q1.3 0 2.47.55T12 4.75q.85-1 2.03-1.55t2.47-.55q2.35 0 3.93 1.57T22 8.15q0 1.15-.37 2.25t-1.38 2.4q-1 1.3-2.63 2.97T13.45 19.7Z') },
]

export const WithIcons: Story = {
  render: () => ({
    components: { WTabs },
    setup: () => ({ items: iconTabs, a: ref('flights'), b: ref('trips') }),
    template: `<div style="display:grid;gap:24px;inline-size:min(520px, var(--sb-avail))">
      <WTabs v-model="a" :items="items" align="stretch" label="Travel (primary, stacked icons)" />
      <WTabs v-model="b" :items="items" variant="secondary" align="stretch" label="Travel (secondary, inline icons)" />
    </div>`,
  }),
}

/** Sizes: `sm` 32 px, `md` 40 px, `lg` 48 px (the M3 default); with stacked icons 48 / 56 / 64 px. */
export const Sizes: Story = {
  render: () => ({
    components: { WTabs },
    setup: () => ({ items, iconTabs, t: ref({ sm: 'flights', md: 'flights', lg: 'flights', ism: 'flights', imd: 'flights', ilg: 'flights' }) }),
    template: `<div style="display:grid;gap:20px;inline-size:min(520px, var(--sb-avail))">
      <WTabs v-for="s in ['sm', 'md', 'lg']" :key="s" v-model="t[s]" :items="items" :size="s" :label="'Size ' + s" />
      <WTabs v-for="s in ['sm', 'md', 'lg']" :key="'i' + s" v-model="t['i' + s]" :items="iconTabs" :size="s" align="stretch" :label="'Size ' + s + ' with icons'" />
    </div>`,
  }),
}

/** Vertical: tabs beside the panel; ↑/↓ move, the indicator sits on the edge next to the panel (mirrors in RTL). */
export const Vertical: Story = {
  args: { orientation: 'vertical' },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref('flights'), tab2: ref('trips'), iconTabs }),
    template: `<div style="display:grid;gap:32px;inline-size:min(560px, var(--sb-avail))">
      <WTabs v-bind="args" v-model="tab">
        <template #default="{ item }">
          <h3 style="margin: 0 0 8px">{{ item.label }}</h3>
          <p style="margin: 0; color: var(--wk-color-on-surface-variant)">Content for “{{ item.label }}”. Use ↑ and ↓ to move between the tabs.</p>
        </template>
      </WTabs>
      <WTabs v-model="tab2" :items="iconTabs" orientation="vertical" variant="secondary" size="md" label="Travel (secondary, vertical, md)">
        <template #default="{ item }"><p style="margin: 0">{{ item.label }} panel</p></template>
      </WTabs>
    </div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the tabs render WGlassTabs, the glass tab bar
 * with its draggable lens. Items, label, activation, orientation, icon layout, slots and events carry
 * over. Set `orientation` to `vertical` for the glass column beside the panel (see *Glass, vertical*).
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] }, glassCurvature: { control: 'inline-radio', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] }, glassBubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref('recent') }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><WTabs v-bind="args" v-model="tab" label="Library" :items="[{ value: 'recent', label: 'Recent' }, { value: 'shared', label: 'Shared' }, { value: 'browse', label: 'Browse' }]" /></div>`,
  }),
}

/**
 * `glassCurvature`: the shape of the lens that carries the selection. `convex` (default, iOS 26) is a
 * dome that rises out of the bar: it grows, magnifies the tab under it, casts a shadow, and a press
 * swells the bar. `concave` is a dish pressed into it: it settles inside the bar, shrinks the tab
 * under it, is shaded inside instead of casting a shadow, a press sinks the bar a little, and the
 * resting selection sits sunk in. `lip` is the switch's profile: a convex rim over a centre that
 * zooms out — the rim refracts inward where the dish's reaches outward, the copy shrinks where the
 * dome's grows, and the resting look stays the dome's. Drag the lens or click a tab to see the glass.
 */
export const GlassConcave: Story = {
  name: 'Glass, concave',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, convex: ref('flights'), concave: ref('flights'), lip: ref('flights'), iconTabs }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(560px, var(--sb-avail)); gap: 8px">
      <p class="sb-label" style="margin: 0">Convex (default)</p>
      <WTabs v-bind="args" v-model="convex" :items="iconTabs" label="Convex" glass-curvature="convex" />
      <p class="sb-label" style="margin: 16px 0 0">Concave</p>
      <WTabs v-bind="args" v-model="concave" :items="iconTabs" label="Concave" glass-curvature="concave" />
      <p class="sb-label" style="margin: 16px 0 0">Lip (the switch's profile)</p>
      <WTabs v-bind="args" v-model="lip" :items="iconTabs" label="Lip" glass-curvature="lip" />
    </div>`,
  }),
}

/**
 * Glass bubble sizes (`glassBubble`): how large the lifted lens is against the bar. `inset` settles
 * inside the tab, `onset` reaches the bar's edge, `outset` rises past it. Every size works with every
 * curvature; drag the lens (or click a tab) to lift it. A concave dish at `onset` or `outset` pulls the
 * bar's edge in, as a dish over an edge does.
 */
export const GlassBubbleSizes: Story = {
  name: 'Glass, bubble sizes',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({
      args,
      rows: (['convex', 'concave', 'saddle', 'saddle-inverse'] as const).flatMap((curvature) => (['inset', 'onset', 'outset'] as const).map((bubble) => ({ curvature, bubble, model: ref('flights') }))),
      iconTabs,
    }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(560px, var(--sb-avail)); gap: 8px">
      <template v-for="(row, i) in rows" :key="row.curvature + row.bubble">
        <p class="sb-label" :style="{ margin: i ? '16px 0 0' : '0', textTransform: 'capitalize' }">{{ row.curvature }}, {{ row.bubble }}</p>
        <WTabs v-bind="args" v-model="row.model.value" :items="iconTabs" :label="row.curvature + ', ' + row.bubble" :glass-curvature="row.curvature" :glass-bubble="row.bubble" />
      </template>
    </div>`,
  }),
}

/**
 * The saddles. `glassCurvature="saddle"` is convex from every direction, as iOS 26's lifted tab
 * bubble reads: the rim bends inward at the round ends, and across the bar it bends inward too, so
 * the bar's edge lines *wrap outward* round the top, bottom and corners. The tab under it widens
 * along the bar and flattens across it. `glassCurvature="saddle-inverse"` is the classic saddle:
 * concave along the bar (the ends bend outward, drawing the neighbouring tabs in) and convex across
 * it (the top and bottom bend inward); the tab narrows and stretches tall, and the rim crosses from
 * one bend to the other directly through each corner. At rest they are the same pill as the other
 * curvatures. Drag a lens, or click a tab, to lift it; a vertical bar turns both saddles with its
 * travel.
 */
export const GlassSaddle: Story = {
  name: 'Glass, saddle',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] }, glassBubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({
      args,
      rows: ([['saddle', 'Saddle'], ['saddle-inverse', 'Inverse saddle']] as const).map(([curvature, label]) => ({ curvature, label, h: ref('flights'), v: ref('flights') })),
      iconTabs,
    }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(560px, var(--sb-avail)); gap: 8px">
      <template v-for="(row, i) in rows" :key="row.curvature">
        <p class="sb-label" :style="{ margin: i ? '16px 0 0' : '0' }">{{ row.label }}</p>
        <WTabs v-bind="args" v-model="row.h.value" :items="iconTabs" :label="row.label" :glass-curvature="row.curvature" />
      </template>
      <div style="display: flex; gap: 24px; flex-wrap: wrap; margin-block-start: 16px">
        <div v-for="row in rows" :key="row.curvature" style="display: grid; gap: 8px">
          <p class="sb-label" style="margin: 0">{{ row.label }}, vertical</p>
          <WTabs v-bind="args" v-model="row.v.value" :items="iconTabs" :label="row.label + ', vertical'" :glass-curvature="row.curvature" orientation="vertical" />
        </div>
      </div>
    </div>`,
  }),
}

/** Glass and vertical: a glass column on the leading side of the panel; ↑/↓ move, the lens slides up and down. */
export const GlassVertical: Story = {
  name: 'Glass, vertical',
  args: { glass: true, orientation: 'vertical' },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] }, glassCurvature: { control: 'inline-radio', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] }, glassBubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref('flights'), iconTabs }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(560px, var(--sb-avail)); place-items: stretch">
      <WTabs v-bind="args" v-model="tab" :items="iconTabs" label="Travel">
        <template #default="{ item }">
          <h3 style="margin: 8px 0">{{ item.label }}</h3>
          <p style="margin: 0">Content for “{{ item.label }}”. Use ↑ and ↓ to move between the tabs.</p>
        </template>
      </WTabs>
    </div>`,
  }),
}

/** Glass keeps the bar's layout: `align` start (WTabs' default), center or stretch; secondary tabs keep inline icons. */
export const GlassAlign: Story = {
  name: 'Glass, align',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] }, glassCurvature: { control: 'inline-radio', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] }, glassBubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => ({ args, tab: ref('flights'), iconTabs }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(560px, var(--sb-avail)); place-items: stretch; gap: 16px">
      <WTabs v-bind="args" v-model="tab" :items="iconTabs" label="Start" />
      <WTabs v-bind="args" v-model="tab" :items="iconTabs" label="Center" align="center" />
      <WTabs v-bind="args" v-model="tab" :items="iconTabs" label="Stretch" align="stretch" />
      <WTabs v-bind="args" v-model="tab" :items="iconTabs" label="Secondary" variant="secondary" />
    </div>`,
  }),
}

/**
 * The liquid-glass gallery: every glass bar variation on one page, clearly separated — the four
 * curvatures on a horizontal bar, the four on a vertical bar (each saddle turns with its travel),
 * then every curvature at each bubble size. Drag a lens or click a tab to lift it.
 *
 * The per-direction spec (a horizontal bar; a vertical one swaps the along/cross roles):
 *
 * - `glassCurvature: "convex"` (the default dome): convex from the left, right, top and bottom —
 *   the rim bends inward everywhere, the whole lens magnifies about its centre, the tab under it
 *   grows on both axes, and the bubble casts a shadow (a press swells the bar).
 * - `glassCurvature: "concave"` (the dish): concave from the left, right, top and bottom — the rim
 *   reaches outward everywhere, the lens minifies, the tab under it shrinks, the resting pill sits
 *   sunk into the bar, and the dish is shaded inside instead of casting a shadow (a press sinks the
 *   bar a little).
 * - `glassCurvature: "lip"` (the switch's profile): convex from the left, right, top and bottom at
 *   the rim, while the centre zooms out — the copy shrinks with the centre where a dome's copy
 *   grows. Unlike the dish, its rim still refracts inward; unlike the dome, its centre is a dish.
 * - `glassCurvature: "saddle"` (iOS 26's outward bubble): convex from the left, right, top and
 *   bottom — uniformly 0.75. The ends magnify inward; across the bar the inward bend wraps the
 *   bar's edge lines outward round the top, bottom and corners. The tab widens along the bar and
 *   flattens across it; no corner ever crosses zero (the bend is uniform round the rim).
 * - `glassCurvature: "saddle-inverse"` (the classic saddle): concave from the left and right,
 *   convex from the top and bottom — the ends reach outward past the glass (drawing the
 *   neighbouring tabs in), the top and bottom bend inward, and the rim crosses between the two
 *   bends directly through each corner. The tab narrows along the bar and stretches tall.
 */
export const GlassLiquidGallery: Story = {
  name: 'Glass, liquid gallery',
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] }, glassCurvature: { control: 'inline-radio', options: ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] }, glassBubble: { control: 'inline-radio', options: ['inset', 'onset', 'outset'] } },
  render: (args) => ({
    components: { WTabs },
    setup: () => {
      const curvatures = ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] as const
      const bubbles = ['inset', 'onset', 'outset'] as const
      const hRows = curvatures.map((curvature) => ({ curvature, model: ref('flights') }))
      const vRows = curvatures.map((curvature) => ({ curvature, model: ref('flights') }))
      const bRows = curvatures.flatMap((curvature) => bubbles.map((bubble) => ({ curvature, bubble, model: ref('flights') })))
      return { args, curvatures, bubbles, hRows, vRows, bRows, iconTabs }
    },
    template: `<div class="sb-backdrop sb-backdrop--themed" style="inline-size: min(560px, var(--sb-avail)); gap: 8px">
      <p class="sb-label" style="margin: 0; font-weight: 600">Curvatures · horizontal</p>
      <template v-for="(row, i) in hRows" :key="'h' + row.curvature">
        <p class="sb-label" :style="{ margin: i ? '14px 0 0' : '0', textTransform: 'capitalize' }">{{ row.curvature }}</p>
        <WTabs v-bind="args" v-model="row.model.value" :items="iconTabs" :label="'Liquid glass horizontal, ' + row.curvature" :glass-curvature="row.curvature" />
      </template>

      <p class="sb-label" style="margin: 20px 0 0; font-weight: 600">Curvatures · vertical</p>
      <div style="display: flex; gap: 24px; flex-wrap: wrap; margin-block-start: 8px">
        <div v-for="row in vRows" :key="'v' + row.curvature" style="display: grid; gap: 8px">
          <p class="sb-label" :style="{ margin: 0, textTransform: 'capitalize' }">{{ row.curvature }}</p>
          <WTabs v-bind="args" v-model="row.model.value" :items="iconTabs" :label="'Liquid glass vertical, ' + row.curvature" :glass-curvature="row.curvature" orientation="vertical" />
        </div>
      </div>

      <p class="sb-label" style="margin: 20px 0 0; font-weight: 600">Bubble sizes · inset / onset / outset</p>
      <template v-for="row in bRows" :key="row.curvature + row.bubble">
        <p class="sb-label" :style="{ margin: row.bubble === 'inset' ? '14px 0 0' : '6px 0 0', textTransform: 'capitalize' }">{{ row.curvature }}, {{ row.bubble }}</p>
        <WTabs v-bind="args" v-model="row.model.value" :items="iconTabs" :label="'Liquid glass ' + row.curvature + ', ' + row.bubble + ' bubble'" :glass-curvature="row.curvature" :glass-bubble="row.bubble" />
      </template>
    </div>`,
  }),
}
