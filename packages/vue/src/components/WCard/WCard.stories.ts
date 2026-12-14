import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { wallpaperStyle } from '../../../.storybook/wallpapers'
import { glassMaterialOptions, glassPresets, type GlassMaterialSpec, type GlassPreset } from '@wavekit/core'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import WButtonGroup from '../WButtonGroup/WButtonGroup.vue'
import WGlass from '../WGlass/WGlass.vue'
import WChip from '../WChip/WChip.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTextField from '../WTextField/WTextField.vue'
import WCard from './WCard.vue'

const art = (hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 225"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 90% 65%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 80% 45%)"/></linearGradient></defs><rect width="400" height="225" fill="url(#g)"/><circle cx="300" cy="70" r="40" fill="rgba(255,255,255,.55)"/><path d="M0 225 L120 110 L210 190 L280 130 L400 225Z" fill="rgba(0,0,0,.25)"/></svg>`)}`

const meta = {
  title: 'Components/Card',
  component: WCard,
  args: { variant: 'elevated', interactive: false, tilt: false, glare: true, tiltMax: 8, padding: 'md', mediaRatio: '16 / 9', disabled: false, loading: false, orientation: 'vertical' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['elevated', 'filled', 'outlined', 'glass'] },
    padding: { control: 'inline-radio', options: ['none', 'sm', 'md', 'lg'] },
    orientation: { control: 'inline-radio', options: ['vertical', 'horizontal'] },
    glassMaterial: { control: 'select', options: Object.keys(glassPresets) },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'A surface for related content. `interactive` makes the **whole card one target**: hover lift (mouse only), press',
          'squish, ripple, keyboard focus. `tilt` adds a spring-driven **3D perspective tilt** with a moving glare and parallax',
          'depth on the media layer. Tilt runs for mouse and pen only, because tilting under a finger feels broken, and is disabled under reduced motion.',
          '`mediaRatio` reserves space for the image up front, so there is no layout shift.',
          '`disabled` turns off the primary action (announced as disabled, not focusable) and dims the content to 38 %;',
          'buttons in the `actions` slot are yours, so disable them too.',
          'The built-in header takes `title` / `subtitle` (a real heading) with `leading` (avatar) and `trailing` (menu) slots;',
          '`orientation="horizontal"` puts the media beside the content; `loading` shows a bar along the top edge.',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WCard>
export default meta
type Story = StoryObj<typeof meta>

const template = `<WCard v-bind="args" style="inline-size: min(320px, var(--sb-avail))">
  <template #media><img :src="img" alt="Abstract mountains at sunset" /></template>
  <template #header><h3 style="margin:0; font-size: var(--wk-type-title-lg-size)">Dolomites trail</h3>
    <p style="margin:4px 0 0; color: var(--wk-color-on-surface-variant); font-size: var(--wk-type-body-sm-size)">12 km · 4 h · Moderate</p></template>
  <p style="margin:0">Ridge walk with views over three valleys. Best in early autumn.</p>
  <template #actions><WButton variant="text">Details</WButton><WButton variant="tonal">Save</WButton></template>
</WCard>`

export const Playground: Story = {
  render: (args) => ({ components: { WCard, WButton }, setup: () => ({ args, img: art(20) }), template }),
}

export const Interactive: Story = { ...Playground, args: { interactive: true } }
export const Tilt3D: Story = { ...Playground, args: { tilt: true, interactive: true, tiltMax: 10 }, name: '3D tilt + glare' }

export const Variants: Story = {
  render: (args) => ({
    components: { WCard },
    setup: () => ({ args, variants: ['elevated', 'filled', 'outlined'] }),
    template: `<div class="sb-grid" style="inline-size: min(800px, var(--sb-avail))">
      <WCard v-for="v in variants" :key="v" v-bind="args" :variant="v" interactive>
        <template #header><strong style="text-transform: capitalize">{{ v }}</strong></template>
        Hover me with a mouse, press me with a finger.
      </WCard></div>`,
  }),
}

export const Disabled: Story = {
  render: (args) => ({
    components: { WCard, WButton },
    setup: () => ({ args, variants: ['elevated', 'filled', 'outlined'], img: art(200) }),
    template: `<div class="sb-grid" style="inline-size: min(800px, var(--sb-avail))">
      <WCard v-for="v in variants" :key="v" v-bind="args" :variant="v" interactive disabled media-ratio="21 / 9">
        <template #media><img :src="img" alt="" /></template>
        <template #header><strong style="text-transform: capitalize">{{ v }}</strong></template>
        Unavailable until the trail reopens.
        <template #actions><WButton variant="text" disabled>Notify me</WButton></template>
      </WCard></div>`,
  }),
}

/** A landscape wallpaper for the glass gallery: day for the light theme, dusk for the dark one. Ridges,
 * a sun and the lake's ripples give the glass edges to bend: refraction over a flat colour is invisible. */
const wallpaper = (dark: boolean) => {
  const c = dark
    ? { sky: ['#140f3a', '#4b2380', '#e2687a', '#ffb877'], sun: '#ffd8a0', far: '#8a3f86', mid: '#4f2470', near: '#22123f', lake: '#2b1850', ripple: 'rgba(255,190,140,.55)', star: 'rgba(255,255,255,.8)' }
    : { sky: ['#2f86ef', '#5fb0ff', '#a9dcff', '#e9f7ff'], sun: '#fff6cf', far: '#7c9ee0', mid: '#4f8a7e', near: '#2f7a4c', lake: '#3d9be9', ripple: 'rgba(255,255,255,.7)', star: 'rgba(255,255,255,0)' }
  const stars = dark ? Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 137) % 1600}" cy="${(i * 71) % 380}" r="${i % 3 ? 1.2 : 2}" fill="${c.star}"/>`).join('') : ''
  const clouds = dark ? '' : [[260, 160, 120], [520, 110, 80], [1180, 190, 140], [1420, 120, 90]].map(([x, y, r]) => `<g fill="rgba(255,255,255,.85)"><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r! * 0.32}"/><ellipse cx="${x! - r! * 0.35}" cy="${y! - r! * 0.18}" rx="${r! * 0.45}" ry="${r! * 0.3}"/><ellipse cx="${x! + r! * 0.3}" cy="${y! - r! * 0.22}" rx="${r! * 0.5}" ry="${r! * 0.34}"/></g>`).join('')
  const ripples = Array.from({ length: 26 }, (_, i) => `<rect x="${(i * 211) % 1400}" y="${640 + i * 14}" width="${120 + ((i * 53) % 220)}" height="3" rx="1.5" fill="${c.ripple}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sky[0]}"/><stop offset=".35" stop-color="${c.sky[1]}"/><stop offset=".55" stop-color="${c.sky[2]}"/><stop offset=".64" stop-color="${c.sky[3]}"/></linearGradient></defs><rect width="1600" height="1000" fill="url(#s)"/>${stars}<circle cx="1120" cy="520" r="120" fill="${c.sun}"/>${clouds}<path d="M0 560 L160 420 L300 520 L470 360 L640 520 L780 430 L960 560 L1120 410 L1300 540 L1450 440 L1600 520 V640 H0Z" fill="${c.far}"/><path d="M0 600 L220 480 L380 590 L560 470 L760 610 L940 500 L1140 620 L1340 520 L1600 610 V660 H0Z" fill="${c.mid}"/><rect y="640" width="1600" height="360" fill="${c.lake}"/>${ripples}<path d="M0 1000 V800 Q240 720 520 820 T1040 800 T1600 760 V1000Z" fill="${c.near}"/></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") center / cover no-repeat`
}

/** The scene's background: the toolbar's wallpaper global when one is picked (it applies to every
 * liquid-glass page), the story's own designed scene (`wallpaper` / `scene`) on the default stripes. */
const boardBackdrop = (ctx: { globals: Record<string, string> }, fallback: string) => wallpaperStyle(ctx.globals.wallpaper)?.background ?? fallback

/**
 * Liquid Glass cards over a busy wallpaper (switch the toolbar theme for the dusk/dark version). The
 * glass is nearly clear: its rim gathers the wallpaper just outside the card and bends it in (edge
 * adhesion), a thin hairline lit from the top-left separates it from the backdrop, and the media sits
 * inset in the glass with concentric corners so the rim runs unbroken. Text uses the theme's colours,
 * which the glass's material keeps legible over anything.
 */
export const GlassGallery: Story = {
  args: { variant: 'glass', tilt: true, interactive: true },
  parameters: { layout: 'fullscreen' },
  render: (args, ctx) => ({
    components: { WCard, WButton, WGlass },
    setup: () => ({
      args,
      backdrop: boardBackdrop(ctx, wallpaper(ctx.globals.theme === 'dark')),
      heart: iconSvg(icons.heart),
      items: [
        { h: 20, title: 'Dolomites', sub: '12 places · Updated today', count: '24 photos' },
        { h: 140, title: 'Lake Bled', sub: '5 places · Shared with Mia', count: '9 photos' },
        { h: 260, title: 'Night skies', sub: '8 places · Long exposures', count: '31 photos' },
        { h: 320, title: 'Coastline', sub: '3 places · Spring trip', count: '12 photos' },
      ].map((it, i) => ({ ...it, i, img: art(it.h) })),
    }),
    template: `<div :style="{ minBlockSize: '100vh', display: 'grid', placeItems: 'center', padding: '22vh 0 48px', background: backdrop }">
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr)); gap: 24px; inline-size: min(1080px, 90vw)">
        <WCard v-for="it in items" :key="it.i" v-bind="args" :title="it.title" :subtitle="it.sub" class="wk-animate wk-animate--fade-in-up" :style="{ '--wk-stagger-index': it.i, '--wk-card-radius': '28px' }">
          <template #media>
            <img :src="it.img" alt="" />
            <WGlass as="span" tint="dark" :radius="999" :bezel="10" :thickness="14" :blur="3" style="position: absolute; inset-block-end: 10px; inset-inline-start: 10px; padding: 4px 10px; font: 500 12px/16px var(--wk-font-sans)">{{ it.count }}</WGlass>
          </template>
          <template #trailing><WButton icon variant="text" color="neutral" :aria-label="'Favourite ' + it.title"><template #leading><span v-html="heart" /></template></WButton></template>
        </WCard>
      </div></div>`,
  }),
}

/* ---------------------------------------------------------------- Glass materials */

/**
 * A backdrop made to show what glass does to it: fine diagonal lines (lensing bends them at the
 * rim and scales them across the surface), bold type (magnified or minified), and saturated colour
 * fields with hard edges (frost, vibrancy and the prism split show on them).
 */
const scene = (dark: boolean) =>
  [
    `repeating-linear-gradient(135deg, ${dark ? 'rgb(255 255 255 / 0.1)' : 'rgb(255 255 255 / 0.32)'} 0 2px, transparent 2px 18px)`,
    'radial-gradient(circle at 12% 22%, #ff7a59 0 9%, transparent 9.2%)',
    'radial-gradient(circle at 86% 16%, #ffd166 0 7%, transparent 7.2%)',
    'radial-gradient(circle at 64% 78%, #06d6a0 0 11%, transparent 11.2%)',
    'radial-gradient(circle at 30% 88%, #7b5cff 0 8%, transparent 8.2%)',
    dark ? 'linear-gradient(160deg, #0d1030, #2a1650 55%, #0f2a3e)' : 'linear-gradient(160deg, #4f7cff, #a46bff 50%, #ff8fb1)',
  ].join(', ')

const WORDS = ['Refraction', 'Lensing', 'Light', 'Depth', 'Clarity', 'Frost', 'Prism', 'Liquid']
/** Rows of large type behind the glass (decorative, hidden from assistive technology). */
const typeLayer = `<div aria-hidden="true" style="position: absolute; inset: 0; overflow: hidden; pointer-events: none; display: grid; align-content: space-around; font: 800 clamp(40px, 7vw, 96px)/1 var(--wk-font-sans); letter-spacing: -0.02em; white-space: nowrap; color: rgb(255 255 255 / 0.28)">
  <div v-for="r in 6" :key="r" :style="{ transform: 'translateX(' + (r % 2 ? -4 : -12) + '%)' }">{{ words.slice(r % 4).concat(words).join(' · ') }}</div>
</div>`

const describe = (m: GlassMaterialSpec) => [m.finish, m.curvature, m.thickness, m.frost === 'none' ? 'no frost' : `${m.frost} frost`, `${m.clarity} tint`, m.dispersion === 'none' ? 'no dispersion' : `${m.dispersion} dispersion`]
const chip = 'display: inline-block; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, currentColor 10%, transparent); font: 500 11px/16px var(--wk-font-sans)'

/**
 * **Glass materials.** `glass-material` sets how the glass looks in named settings, not numbers:
 * a preset, or `{ preset?, finish, curvature, thickness, frost, clarity, dispersion }`. Each card
 * is one material over the same backdrop — watch the lines bend at the rim (convex pulls the
 * backdrop in from further inside, concave reaches out past the edge), the type grow or shrink
 * under the glass, the frost, the rim light and the glossy sheen or matte grain. Hover a card: the
 * glass energises (a deeper lens, brighter light), as Apple's does under the finger.
 */
/** Content on dark glass: plain controls (no glass inside glass) read their theme colours, which the
 *  card flips to white (the primary lightened), so an outlined field, a chip, a switch and the
 *  buttons stay legible in either theme. */
export const GlassDarkContent: Story = {
  name: 'Glass, dark content',
  args: { glass: 'dark', variant: 'elevated' },
  render: (args) => ({
    components: { WCard, WButton, WChip, WSwitch, WTextField },
    setup: () => ({ args, name: ref('Ana'), on: ref(true), design: ref(false), research: ref(true) }),
    template: `<div class="sb-backdrop sb-backdrop--themed"><WCard v-bind="args" title="Profile" subtitle="Shown to your team" style="inline-size: min(380px, 100%)">
      <div style="display: grid; gap: 16px">
        <WTextField v-model="name" variant="outlined" label="Display name" helper="Up to 32 characters" />
        <div style="display: flex; gap: 8px; flex-wrap: wrap"><WChip v-model:selected="design" variant="filter">Design</WChip><WChip v-model:selected="research" variant="filter">Research</WChip></div>
        <WSwitch v-model="on" label="Show my status" />
      </div>
      <template #actions><WButton variant="text">Cancel</WButton><WButton variant="outlined">Preview</WButton><WButton>Save</WButton></template>
    </WCard></div>`,
  }),
}

/**
 * Glass states: a disabled glass card dims its content and its glass by its parts (an opacity on the
 * whole glass would turn its refraction into a plain blur — a backdrop root); a loading card shows
 * the spinner over the glass. Both keep the tint and the rim.
 */
export const GlassStates: Story = {
  name: 'Glass, states',
  args: { glass: true, variant: 'elevated' },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WCard, WButton },
    setup: () => ({ args }),
    template: `<div class="sb-backdrop sb-backdrop--themed" style="display: flex; flex-wrap: wrap; gap: 24px; align-items: start">
      <WCard v-bind="args" title="Disabled" subtitle="Not available on your plan" :interactive="true" disabled style="inline-size: min(300px, 100%)">
        <p style="margin: 0">Content of a disabled glass card: dimmed by its parts, the glass still refracts.</p>
        <template #actions><WButton variant="text">Details</WButton></template>
      </WCard>
      <WCard v-bind="args" title="Loading" :loading="true" style="inline-size: min(300px, 100%)">
        <p style="margin: 0">Content is loading; the spinner sits over the glass.</p>
        <template #actions><WButton variant="text">Cancel</WButton></template>
      </WCard>
    </div>`,
  }),
}

export const GlassMaterials: Story = {
  args: { glass: true, interactive: true },
  parameters: { layout: 'fullscreen' },
  render: (args, ctx) => ({
    components: { WCard },
    setup: () => {
      const cards: { title: string; note: string; material: GlassPreset | (Partial<GlassMaterialSpec> & { preset?: GlassPreset }) }[] = [
        { title: 'Regular', note: 'iOS 26 Regular: legible over anything.', material: 'regular' },
        { title: 'Clear', note: 'iOS 26 Clear: for glass over media.', material: 'clear' },
        { title: 'Crystal', note: 'Thick, polished, prismatic.', material: 'crystal' },
        { title: 'Frosted', note: 'Etched: diffuse light, fine grain.', material: 'frosted' },
        { title: 'Satin', note: 'Softened highlights, light frost.', material: 'satin' },
        { title: 'Concave', note: 'The rim reaches outside; minifies.', material: { preset: 'clear', curvature: 'concave', thickness: 'thick' } },
        { title: 'Flat', note: 'No lensing: frost, tint and light only.', material: { preset: 'regular', curvature: 'flat', frost: 'light', clarity: 'clear' } },
        { title: 'Dense matte', note: 'Quiet, opaque, for busy backdrops.', material: { preset: 'frosted', clarity: 'dense', thickness: 'thick' } },
      ]
      const resolve = (m: (typeof cards)[number]['material']) => {
        const base = glassPresets[typeof m === 'string' ? m : (m.preset ?? 'regular')]
        return typeof m === 'string' ? base : { ...base, ...m }
      }
      return { args, cards: cards.map((c) => ({ ...c, spec: describe(resolve(c.material)) })), backdrop: boardBackdrop(ctx, scene(ctx.globals.theme === 'dark')), words: WORDS, chip }
    },
    template: `<div :style="{ position: 'relative', minBlockSize: '100vh', padding: '48px 0', background: backdrop, display: 'grid', placeItems: 'center' }">
      ${typeLayer}
      <div style="position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: 28px; inline-size: min(1140px, 92vw)">
        <WCard v-for="c in cards" :key="c.title" v-bind="args" :glass-material="c.material" :title="c.title" :subtitle="c.note" :style="{ '--wk-card-radius': '30px', minBlockSize: '210px' }">
          <div style="display: flex; flex-wrap: wrap; gap: 6px"><span v-for="s in c.spec" :key="s" :style="chip">{{ s }}</span></div>
        </WCard>
      </div>
    </div>`,
  }),
}

/**
 * **Material lab.** Change any setting and the glass morphs into it: curvature, frost, finish and
 * lensing animate (convex → flat → concave is one continuous bend), the tint and the shadow
 * cross-fade. "Tour" walks through the presets. Under reduced motion changes apply at once.
 */
export const GlassMaterialLab: Story = {
  args: { glass: true, interactive: true },
  parameters: { layout: 'fullscreen' },
  render: (args, ctx) => ({
    components: { WCard, WButton, WButtonGroup },
    setup: () => {
      const spec = reactive<GlassMaterialSpec>({ ...glassPresets.clear })
      const preset = ref<GlassPreset | null>('clear')
      const presets = Object.keys(glassPresets) as GlassPreset[]
      const groups = (Object.keys(glassMaterialOptions) as (keyof GlassMaterialSpec)[]).map((key) => ({
        key,
        items: glassMaterialOptions[key].map((v) => ({ value: v, label: v })),
      }))
      const applyPreset = (p: GlassPreset | null) => {
        if (!p) return
        preset.value = p
        Object.assign(spec, glassPresets[p])
      }
      const setField = (key: keyof GlassMaterialSpec, v: unknown) => {
        if (typeof v !== 'string') return
        ;(spec as Record<string, string>)[key] = v
        // Still a preset? Name it, else it is a custom material.
        preset.value = presets.find((p) => (Object.keys(spec) as (keyof GlassMaterialSpec)[]).every((k) => glassPresets[p][k] === spec[k])) ?? null
      }
      const material = computed(() => ({ ...spec }))
      let timer: ReturnType<typeof setInterval> | null = null
      const touring = ref(false)
      const tour = () => {
        if (timer) {
          clearInterval(timer)
          timer = null
          touring.value = false
          return
        }
        touring.value = true
        let i = presets.indexOf(preset.value ?? 'clear')
        const tours: (() => void)[] = [
          ...presets.map((p) => () => applyPreset(p)),
          () => setField('curvature', 'concave'),
          () => setField('curvature', 'flat'),
          () => setField('curvature', 'convex'),
        ]
        timer = setInterval(() => {
          i = (i + 1) % tours.length
          tours[i]!()
        }, 1800)
      }
      onBeforeUnmount(() => timer && clearInterval(timer))
      const code = computed(() => {
        if (preset.value) return `glass-material="${preset.value}"`
        const base = glassPresets.clear
        const diff = (Object.keys(spec) as (keyof GlassMaterialSpec)[]).filter((k) => spec[k] !== base[k]).map((k) => `${k}: '${spec[k]}'`)
        return `:glass-material="{ preset: 'clear'${diff.length ? ', ' + diff.join(', ') : ''} }"`
      })
      return { args, spec, preset, presets: presets.map((p) => ({ value: p, label: p })), groups, applyPreset, setField, material, tour, touring, code, backdrop: boardBackdrop(ctx, scene(ctx.globals.theme === 'dark')), words: WORDS }
    },
    template: `<div :style="{ position: 'relative', minBlockSize: '100vh', background: backdrop, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '40px', padding: '40px 16px' }">
      ${typeLayer}
      <WCard v-bind="args" :glass-material="material" title="Liquid Glass" subtitle="Change a setting: the glass morphs" :style="{ position: 'relative', inlineSize: 'min(420px, 92vw)', minBlockSize: '300px', '--wk-card-radius': '36px' }">
        <code style="display: block; font: 500 12px/18px ui-monospace, monospace; word-break: break-word">{{ code }}</code>
      </WCard>
      <section aria-label="Glass material" style="position: relative; display: grid; gap: 14px; padding: 20px; border-radius: 24px; background: var(--wk-color-surface); color: var(--wk-color-on-surface); box-shadow: 0 10px 40px rgb(0 0 0 / .25); max-inline-size: min(520px, 92vw)">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
          <strong style="font: 600 15px/20px var(--wk-font-sans)">Preset</strong>
          <WButton size="sm" :variant="touring ? 'filled' : 'tonal'" @click="tour">{{ touring ? 'Stop tour' : 'Tour' }}</WButton>
        </div>
        <WButtonGroup :model-value="preset" @update:model-value="applyPreset" :items="presets" select="single" variant="connected" size="xs" label="Preset" />
        <div v-for="g in groups" :key="g.key" style="display: grid; gap: 6px">
          <span style="font: 500 12px/16px var(--wk-font-sans); color: var(--wk-color-on-surface-variant); text-transform: capitalize">{{ g.key }}</span>
          <WButtonGroup :model-value="spec[g.key]" @update:model-value="(v) => setField(g.key, v)" :items="g.items" select="single" mandatory variant="connected" size="xs" :label="g.key" block />
        </div>
      </section>
    </div>`,
  }),
}

const avatarImg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#00897b"/><text x="20" y="26" font-family="sans-serif" font-size="16" fill="#fff" text-anchor="middle">MK</text></svg>')}`

/**
 * The built-in M3 card header: `title` (a real heading, `heading-level`) and `subtitle`, an avatar in
 * `leading` and an overflow button in `trailing`. On a clickable card the trailing button stays its own
 * control (the card's primary action becomes a stretched overlay named by the title).
 */
export const Header: Story = {
  render: () => ({
    components: { WCard, WButton },
    setup: () => ({ img: art(260), avatarImg, more: iconSvg(icons.more) }),
    template: `<div class="sb-grid" style="inline-size: min(720px, var(--sb-avail))">
      <WCard title="Dolomites trail" subtitle="12 km · 4 h · Moderate">
        <template #leading><img :src="avatarImg" alt="" /></template>
        <template #trailing><WButton icon variant="text" color="neutral" aria-label="More options"><template #leading><span v-html="more" /></template></WButton></template>
        Ridge walk with views over three valleys. Best in early autumn.
      </WCard>
      <WCard variant="outlined" interactive title="Lago di Braies" subtitle="Clickable card · trailing menu">
        <template #media><img :src="img" alt="" /></template>
        <template #trailing><WButton icon variant="text" color="neutral" aria-label="More options"><template #leading><span v-html="more" /></template></WButton></template>
        Easy loop around the lake.
      </WCard>
    </div>`,
  }),
}

/** `orientation="horizontal"`: media at the inline start (mirrored in RTL), as wide as `--wk-card-media-size` (40 %). */
export const Horizontal: Story = {
  render: () => ({
    components: { WCard, WButton },
    setup: () => ({ img: art(140), img2: art(320) }),
    template: `<div style="display: grid; gap: 16px; inline-size: min(560px, var(--sb-avail))">
      <WCard orientation="horizontal" media-ratio="1" title="Seiser Alm" subtitle="Meadow walk · 6 km">
        <template #media><img :src="img" alt="" /></template>
        Europe's largest high-alpine meadow, gentle paths and huts.
        <template #actions><WButton variant="text">Details</WButton><WButton variant="tonal">Save</WButton></template>
      </WCard>
      <WCard orientation="horizontal" variant="filled" href="#tre-cime" media-ratio="4 / 3" style="--wk-card-media-size: 120px" title="Tre Cime" subtitle="Link card · 120 px media">
        <template #media><img :src="img2" alt="" /></template>
      </WCard>
    </div>`,
  }),
}

/** `loading`: an indeterminate bar along the top edge, `aria-busy` on the card. */
export const Loading: Story = {
  render: () => ({
    components: { WCard },
    setup: () => ({ img: art(40) }),
    template: `<WCard loading title="Fetching conditions…" subtitle="Updated every 10 minutes" style="inline-size: min(320px, var(--sb-avail))">
      <template #media><img :src="img" alt="" /></template>
      Snow, wind and hut opening times.
    </WCard>`,
  }),
}
