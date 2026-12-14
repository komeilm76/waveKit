import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { wallpaperStyle } from '../../../.storybook/wallpapers'
import { glassPresets, type GlassPreset } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import WButton from '../WButton/WButton.vue'
import WButtonGroup from '../WButtonGroup/WButtonGroup.vue'
import WColorPicker from '../WColorPicker/WColorPicker.vue'
import WSlider from '../WSlider/WSlider.vue'
import WGlass from './WGlass.vue'

const meta = {
  title: 'Effects/Liquid Glass',
  component: WGlass,
  args: { radius: 32, bezel: 22, thickness: 32, refraction: 1, blur: 1, specular: 0.6, surface: 'convex-squircle', tint: 'light', fallback: false, minScale: 0.25, dispersion: 0, feather: 0 },
  argTypes: {
    surface: { control: 'inline-radio', options: ['convex-circle', 'convex-squircle', 'concave', 'lip'] },
    tint: { control: 'inline-radio', options: ['light', 'dark', 'none'] },
    refraction: { control: { type: 'range', min: 0, max: 1.5, step: 0.05 } },
    specular: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
    minScale: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
    dispersion: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
    feather: { control: { type: 'range', min: 0, max: 3, step: 0.1 } },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: [
          '**Physically-based Liquid Glass.** The bezel is modelled as a height function (convex squircle by default). Light',
          'bends at it following **Snell’s law** (n = 1.5), and the resulting displacement field is baked into an `feDisplacementMap`,',
          'plus a rim-light specular map. Chromium renders true refraction through `backdrop-filter: url(#…)`.',
          'Safari and Firefox get a carefully tuned frosted fallback (blur, saturation and rim light), so the page never breaks.',
          'Maps only rebuild when the size changes. Animate `refraction` freely, because it only changes the filter scale.',
          'Edge controls from the iOS 26 study: `minScale` (how hard the rim may squeeze the backdrop; the raw ray-traced',
          'profile would fold it over), `dispersion` (a red/blue split in the outer band of the rim) and `feather` (a soft',
          'outline, the highlight peaking just inside it). The tab bar’s selection bubble is the soft-edged example (see Soft bubble).',
        ].join(' '),
      },
    },
  },
} satisfies Meta<typeof WGlass>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WGlass },
    setup: () => ({ args }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh">
      <WGlass v-bind="args" style="inline-size: min(360px, 80vw); block-size: 200px; display: grid; place-items: center">
        <span style="font: 600 28px/1 var(--wk-font-sans); color: white; text-shadow: 0 1px 8px rgb(0 0 0 / .4)">Liquid Glass</span>
      </WGlass></div>`,
  }),
}

export const DraggableLens: Story = {
  name: 'Draggable lens (touch & mouse)',
  args: { radius: 80, bezel: 40, thickness: 48 },
  render: (args) => ({
    components: { WGlass },
    setup() {
      const SIZE = 160
      const area = ref<HTMLElement | null>(null)
      const pos = ref({ x: 120, y: 120 })
      const dragging = ref(false)
      /** Keep the whole lens inside the backdrop, so it can never be lost off-screen. */
      const place = (x: number, y: number) => {
        const r = area.value?.getBoundingClientRect()
        pos.value = r ? { x: Math.min(Math.max(0, x), r.width - SIZE), y: Math.min(Math.max(0, y), r.height - SIZE) } : { x, y }
      }
      let start: { x: number; y: number; px: number; py: number } | null = null
      const down = (e: PointerEvent) => {
        if (!e.isPrimary || e.button > 0) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        start = { x: e.clientX, y: e.clientY, px: pos.value.x, py: pos.value.y }
        dragging.value = true
      }
      const move = (e: PointerEvent) => {
        if (start) place(start.px + e.clientX - start.x, start.py + e.clientY - start.y)
      }
      const up = () => {
        start = null
        dragging.value = false
      }
      /** Arrow keys move it too (Shift for bigger steps). */
      const key = (e: KeyboardEvent) => {
        const step = e.shiftKey ? 40 : 8
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
        if (!d) return
        e.preventDefault()
        place(pos.value.x + d[0]!, pos.value.y + d[1]!)
      }
      const onResize = () => place(pos.value.x, pos.value.y)
      onMounted(() => window.addEventListener('resize', onResize))
      onBeforeUnmount(() => window.removeEventListener('resize', onResize))
      return { args, area, pos, dragging, down, move, up, key, SIZE }
    },
    template: `<div ref="area" class="sb-backdrop" style="position: relative; border-radius: 0; min-block-size: 100vh; place-items: start">
      <div role="group" tabindex="0" aria-label="Glass lens: drag it, or move it with the arrow keys" class="sb-lens"
        :style="{ position: 'absolute', left: pos.x + 'px', top: pos.y + 'px', inlineSize: SIZE + 'px', blockSize: SIZE + 'px', borderRadius: args.radius + 'px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @keydown="key">
        <WGlass v-bind="args" tint="none" style="inline-size: 100%; block-size: 100%" />
      </div>
      <p style="position: absolute; inset-block-end: 16px; inset-inline-start: 16px; margin: 0; color: white; font: 500 14px var(--wk-font-sans)">Drag the lens, or focus it and use the arrow keys. Chromium shows real refraction; other browsers show frosted glass.</p>
    </div>`,
  }),
}

export const AnimatedRefraction: Story = {
  render: (args) => ({
    components: { WGlass, WSlider },
    setup: () => ({ args, r: ref(1) }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh; gap: 24px">
      <WGlass v-bind="args" :refraction="r" style="inline-size: 300px; block-size: 160px" />
      <WGlass v-bind="args" tint="dark" style="padding: 12px 20px; inline-size: min(320px, 80vw)"><WSlider v-model="r" label="Refraction" :min="0" :max="1.5" :step="0.05" /></WGlass>
    </div>`,
  }),
}

export const FallbackComparison: Story = {
  render: (args) => ({
    components: { WGlass },
    setup: () => ({ args }),
    template: `<div class="sb-backdrop" style="border-radius: 0; min-block-size: 100vh"><div class="sb-row" style="gap: 32px">
      <WGlass v-bind="args" style="inline-size: 220px; block-size: 140px; display: grid; place-items: center; color: white">Refraction</WGlass>
      <WGlass v-bind="args" fallback style="inline-size: 220px; block-size: 140px; display: grid; place-items: center; color: white">Frosted fallback</WGlass>
    </div></div>`,
  }),
}

/**
 * The tab bar's lifted selection bubble, as a standalone surface: a wide convex-circle rim that only squeezes the
 * backdrop to half (`min-scale` 0.5), a 0.6 px feathered outline with the highlight just inside it, and a slight
 * red/blue split where content crosses the rim (`dispersion` 0.3). Compare with the crisp default next to it.
 */
export const SoftBubble: Story = {
  name: 'Soft bubble',
  render: () => ({
    components: { WGlass },
    template: `<div class="sb-backdrop" style="min-block-size: 100vh; border-radius: 0; display: flex; flex-wrap: wrap; gap: 32px; place-content: center; padding: 24px">
      <WGlass tint="none" :radius="999" surface="convex-circle" :bezel="24" :thickness="18" :min-scale="0.5" :blur="0" :specular="0.75" :feather="0.6" :dispersion="0.3"
        style="inline-size: 184px; block-size: 140px; display: grid; place-items: center; color: white; font-weight: 600">Soft</WGlass>
      <WGlass tint="none" :radius="999" :blur="0" style="inline-size: 184px; block-size: 140px; display: grid; place-items: center; color: white; font-weight: 600">Default</WGlass>
    </div>`,
  }),
}

/**
 * **Glass lab.** The shared vocabulary tool: every dial of the rim lives here, so a look can be
 * named and pasted back as a preset. Two coloured rods cross behind the bubble (adjustable colour
 * and thickness) to study the reflection and the bend; the bubble's length, width and radius are
 * adjustable; a bend is set at four or eight points round the rim (convex, flat or concave, with
 * its own magnitude); refraction, zoom (the whole-surface lens), dispersion and the rim depth are
 * sliders. **Copy** exports every setting as JSON — paste it back in a request and the look gets a
 * name.
 *
 * The bend points are `[T, TR, R, BR, B, BL, L, TL]`, clockwise from the top, each −1 … 1. With
 * four points the straight edges inherit the average of their two corners (T = (TL+TR)/2 and so
 * on), so the shape stays continuous round the rim.
 */
export const GlassLab: Story = {
  name: 'Glass lab',
  parameters: { layout: 'fullscreen' },
  render: (args, ctx) => ({
    components: { WGlass, WSlider, WButtonGroup, WColorPicker, WButton },
    setup: () => {
      // ── The rim ───────────────────────────────────────────────────────────────────────────────
      /** The eight bend magnitudes (0 … 1), clockwise from the top: T, TR, R, BR, B, BL, L, TL. */
      const mag = reactive([0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75, 0.75])
      /** The eight bend signs: +1 convex, 0 flat, −1 concave. */
      const sign = reactive<number[]>([1, 1, 1, 1, 1, 1, 1, 1])
      /** How many points the user bends: the four corners or all eight rim points. */
      const points = ref<'4' | '8'>('8')
      /** The corner indices (TL, TR, BR, BL) in the eight-point order. */
      const cornerAt = [7, 1, 3, 5]
      /** The bend at each rim point: in four-point mode the straight edges average their corners. */
      const rimBends = computed(() => {
        const b = mag.map((m, i) => m * sign[i]!)
        if (points.value === '8') return b
        const edge = (a: number, c: number) => (b[a]! + b[c]!) / 2
        return [edge(7, 1), b[1]!, edge(1, 3), b[3]!, edge(3, 5), b[5]!, edge(5, 7), b[7]!]
      })
      const bendItems = [
        { value: '1', label: 'Convex' },
        { value: '0', label: 'Flat' },
        { value: '-1', label: 'Concave' },
      ]
      const pointLabels = ['T', 'TR', 'R', 'BR', 'B', 'BL', 'L', 'TL']
      const cornerLabels = ['TL', 'TR', 'BR', 'BL']
      /** The rows shown: all eight points, or the four corners, each with its current dial. */
      const rows = computed(() => {
        const idx = points.value === '8' ? pointLabels.map((_, i) => i) : cornerAt
        return idx.map((i) => ({ label: points.value === '8' ? pointLabels[i]! : cornerLabels[cornerAt.indexOf(i)]!, i, sign: String(sign[i]), mag: mag[i]! }))
      })
      const setSign = (i: number, v: unknown) => {
        if (typeof v !== 'string') return
        sign[i] = Number(v)
      }
      const setMag = (i: number, v: unknown) => {
        if (typeof v !== 'number') return
        mag[i] = v
      }

      // ── The glass ──────────────────────────────────────────────────────────────────────────────
      const material = ref<GlassPreset>('crystal')
      const materials = (Object.keys(glassPresets) as GlassPreset[]).map((p) => ({ value: p, label: p }))
      const setMaterial = (v: unknown) => {
        if (typeof v === 'string' && v in glassPresets) material.value = v as GlassPreset
      }
      const setPoints = (v: unknown) => {
        if (v === '4' || v === '8') points.value = v
      }
      const refraction = ref(1)
      const zoom = ref(1)
      const dispersion = ref(0.3)
      const bezel = ref(24)
      const width = ref(260)
      const height = ref(190)
      const radius = ref(48)

      // ── The rods ───────────────────────────────────────────────────────────────────────────────
      const rod = reactive({
        v: { color: '#ff5252', thickness: 10 },
        h: { color: '#40c4ff', thickness: 10 },
      })
      const rodSwatches = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ffffff']

      // ── Copy the whole lab ─────────────────────────────────────────────────────────────────────
      const copied = ref(false)
      let copiedTimer: ReturnType<typeof setTimeout> | null = null
      const settings = computed(() => ({
        corners: Number(points.value),
        rimBends: rimBends.value.map((v) => Math.round(v * 100) / 100),
        bendPoints: points.value === '8' ? pointLabels : cornerLabels,
        bendSigns: points.value === '8' ? sign.map((s) => (s > 0 ? 'convex' : s < 0 ? 'concave' : 'flat')) : cornerAt.map((i) => (sign[i]! > 0 ? 'convex' : sign[i]! < 0 ? 'concave' : 'flat')),
        bendMagnitudes: points.value === '8' ? mag.map((m) => Math.round(m * 100) / 100) : cornerAt.map((i) => Math.round(mag[i]! * 100) / 100),
        material: material.value,
        refraction: refraction.value,
        zoom: zoom.value,
        dispersion: dispersion.value,
        bezel: bezel.value,
        size: { width: width.value, height: height.value, radius: radius.value },
        rods: {
          vertical: { color: rod.v.color, thickness: rod.v.thickness },
          horizontal: { color: rod.h.color, thickness: rod.h.thickness },
        },
      }))
      const settingsText = computed(() => JSON.stringify(settings.value, null, 2))
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(settingsText.value)
        } catch {
          // The preview may deny the clipboard: select the text so a manual copy still works.
          const ta = document.createElement('textarea')
          ta.value = settingsText.value
          document.body.appendChild(ta)
          ta.select()
          document.execCommand('copy')
          ta.remove()
        }
        copied.value = true
        if (copiedTimer) clearTimeout(copiedTimer)
        copiedTimer = setTimeout(() => (copied.value = false), 1600)
      }
      onBeforeUnmount(() => copiedTimer && clearTimeout(copiedTimer))

      const backdrop = wallpaperStyle(ctx.globals.wallpaper)?.background ?? 'linear-gradient(160deg, #37474f, #263238)'
      const panel = 'display: grid; gap: 10px'
      const fieldLabel = 'font: 500 12px/16px var(--wk-font-sans); color: var(--wk-color-on-surface-variant)'
      return {
        args, points, rows, bendItems, setSign, setMag, setPoints, setMaterial, material, materials, refraction, zoom, dispersion, bezel, width, height, radius, rod, rodSwatches, copied, copy, settingsText, rimBends, backdrop, panel, fieldLabel,
      }
    },
    template: `<div :style="{ position: 'relative', minBlockSize: '100vh', background: backdrop, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '32px', padding: '32px 16px' }">
      <div :style="{ position: 'relative', flex: '1 1 520px', minInlineSize: 'min(520px, 92vw)', blockSize: 'min(72vh, 640px)' }">
        <!-- The two rods cross behind the bubble: the glass bends them, nothing else does. -->
        <div aria-hidden="true" :style="{ position: 'absolute', left: '50%', top: 0, inlineSize: rod.v.thickness + 'px', blockSize: '100%', background: rod.v.color, transform: 'translateX(-50%)' }" />
        <div aria-hidden="true" :style="{ position: 'absolute', top: '50%', left: 0, blockSize: rod.h.thickness + 'px', inlineSize: '100%', background: rod.h.color, transform: 'translateY(-50%)' }" />
        <!-- Positioned by calc, not a transform: a transformed glass becomes Chromium's backdrop root,
             and its own refraction would then see only the glass's (empty) content. -->
        <WGlass v-bind="args" :material="material" :rim-bends="rimBends" :zoom="zoom" :refraction="refraction" :dispersion="dispersion" :bezel="bezel" :radius="radius" tint="none"
          :style="{ position: 'absolute', left: 'calc(50% - ' + (width / 2) + 'px)', top: 'calc(50% - ' + (height / 2) + 'px)', inlineSize: width + 'px', blockSize: height + 'px' }" />
      </div>
      <section aria-label="Glass lab" :style="{ position: 'relative', display: 'grid', gap: '18px', padding: '20px', borderRadius: '24px', background: 'var(--wk-color-surface)', color: 'var(--wk-color-on-surface)', boxShadow: '0 10px 40px rgb(0 0 0 / .25)', maxInlineSize: 'min(430px, 92vw)', maxBlockSize: '82vh', overflowY: 'auto' }">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
          <strong style="font: 600 15px/20px var(--wk-font-sans)">Glass lab</strong>
          <div style="display: flex; gap: 8px; align-items: center">
            <WButtonGroup :model-value="points" @update:model-value="setPoints" :items="[{ value: '4', label: '4 points' }, { value: '8', label: '8 points' }]" select="single" mandatory variant="connected" size="xs" label="Bend points" />
            <WButton size="sm" :variant="copied ? 'filled' : 'tonal'" @click="copy">{{ copied ? 'Copied ✓' : 'Copy' }}</WButton>
          </div>
        </div>
        <div v-for="r in rows" :key="r.i" style="display: grid; gap: 4px">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px">
            <span :style="fieldLabel">{{ r.label }}</span>
            <WButtonGroup :model-value="r.sign" @update:model-value="(v) => setSign(r.i, v)" :items="bendItems" select="single" mandatory variant="connected" size="xs" :label="r.label + ' bend'" />
          </div>
          <WSlider :model-value="r.mag" @update:model-value="(v) => setMag(r.i, v)" :min="0" :max="1" :step="0.05" :label="r.label + ' bend magnitude'" size="xs" />
        </div>
        <div :style="panel">
          <span :style="fieldLabel">Material</span>
          <WButtonGroup :model-value="material" @update:model-value="setMaterial" :items="materials" select="single" mandatory variant="connected" size="xs" label="Material" block />
        </div>
        <WSlider v-model="refraction" :min="0" :max="1.5" :step="0.05" label="Refraction" />
        <WSlider v-model="zoom" :min="0.7" :max="1.3" :step="0.01" label="Zoom (the whole-surface lens)" :format="(v) => '×' + v.toFixed(2)" />
        <WSlider v-model="dispersion" :min="0" :max="1" :step="0.05" label="Dispersion" />
        <WSlider v-model="bezel" :min="8" :max="40" :step="1" label="Rim depth (bezel)" />
        <WSlider v-model="width" :min="120" :max="420" :step="2" label="Bubble width" />
        <WSlider v-model="height" :min="100" :max="320" :step="2" label="Bubble length" />
        <WSlider v-model="radius" :min="12" :max="160" :step="2" label="Corner radius" />
        <div :style="panel">
          <span :style="fieldLabel">Vertical rod — colour and thickness</span>
          <WColorPicker v-model="rod.v.color" format="hex" :swatches="rodSwatches" label="Vertical rod colour" />
          <WSlider v-model="rod.v.thickness" :min="2" :max="40" :step="1" label="Vertical rod thickness" />
        </div>
        <div :style="panel">
          <span :style="fieldLabel">Horizontal rod — colour and thickness</span>
          <WColorPicker v-model="rod.h.color" format="hex" :swatches="rodSwatches" label="Horizontal rod colour" />
          <WSlider v-model="rod.h.thickness" :min="2" :max="40" :step="1" label="Horizontal rod thickness" />
        </div>
        <div :style="panel">
          <span :style="fieldLabel">All settings (the Copy button puts this on your clipboard)</span>
          <code style="display: block; font: 500 11px/16px ui-monospace, monospace; white-space: pre-wrap; word-break: break-word; padding: 10px; border-radius: 12px; background: var(--wk-color-surface-variant); color: var(--wk-color-on-surface-variant)">{{ settingsText }}</code>
        </div>
      </section>
    </div>`,
  }),
}

/* ---------------------------------------------------------------- Styles guide */

/** The demo scene every sample sits over: fine diagonal lines (the rim bends them), saturated
 * colour fields with hard edges (shift, frost and the prism split show on them) and a base wash. */
const guideScene = (dark: boolean) =>
  [
    `repeating-linear-gradient(135deg, ${dark ? 'rgb(255 255 255 / 0.14)' : 'rgb(255 255 255 / 0.4)'} 0 3px, transparent 3px 16px)`,
    'radial-gradient(circle at 18% 24%, #ff7a59 0 14%, transparent 14.2%)',
    'radial-gradient(circle at 82% 70%, #06d6a0 0 15%, transparent 15.2%)',
    dark ? 'linear-gradient(150deg, #10123a, #2c1755 55%, #0e2a3e)' : 'linear-gradient(150deg, #4f7cff, #a46bff 55%, #ff8fb1)',
  ].join(', ')

/**
 * The styles of Liquid Glass: every bezel profile the kit renders, live over one scene, with what
 * its rays do. Read each tile at its **rim** (the diagonal lines bend there, the colour fields
 * shift) and at its **centre** (the scene's drift shows what the middle magnifies or minifies).
 */
export const GlassStyles: Story = {
  name: 'Styles guide',
  parameters: { layout: 'fullscreen' },
  render: (args, ctx) => ({
    components: { WGlass },
    setup: () => {
      const dark = ctx.globals.theme === 'dark'
      const styles: { name: string; slug: string; desc: string; use: string; w: string; h: string; radius: string; glass: Record<string, unknown> }[] = [
        {
          name: 'Convex circle', slug: 'convex-circle',
          desc: 'A spherical dome. The rim bends rays toward the centre, so the rim magnifies inward and everything it shows lies inside the boundary; content crossing the edge gains a slight red/blue split.',
          use: 'Thumbs, the tab lens, the magnifier (surface "convex-circle").',
          w: '140px',
          h: '140px',
          radius: '999px',
          glass: { edge: 'magnify', surface: 'convex-circle', radius: 999, bezel: 26, thickness: 20, minScale: 0.5, blur: 0, specular: 0.75, feather: 0.6, dispersion: 0.3, tint: 'none' },
        },
        {
          name: 'Convex squircle', slug: 'convex-squircle',
          desc: 'The same inward bend on Apple\u2019s squircle profile: the flat-to-curve transition is softer, so stretched into rectangles the rim shows no harsh interior edge and the bezel reads optically thinner than its physical size.',
          use: 'The system bevel on bars, cards, buttons and panels (surface "convex-squircle").',
          w: '200px',
          h: '120px',
          radius: '34px',
          glass: { edge: 'magnify', surface: 'convex-squircle', radius: 34, bezel: 26, thickness: 20, minScale: 0.5, blur: 0, specular: 0.75, feather: 0.6, dispersion: 0.3, tint: 'none' },
        },
        {
          name: 'Concave', slug: 'concave',
          desc: 'The bowl. Every rim sample pushes outward, past the boundary — the dish shows what lies beyond its edge and minifies what is under it. One behaviour all round; nothing bends inward.',
          use: 'WSwitch and WTabs glassCurvature "concave".',
          w: '200px',
          h: '100px',
          radius: '999px',
          glass: { radius: 999, bezel: 16, material: { preset: 'clear', curvature: 'concave', thickness: 'regular', frost: 'none' }, tint: 'none' },
        },
        {
          name: 'Lip', slug: 'lip',
          desc: 'Convex on the outside, concave in the middle (kube.io\u2019s switch): the rim refracts inward like a dome while the centre zooms out. Not a dish — its rim bends the other way; not a dome — its centre shrinks. The raw profile folds at knob proportions, so the kit composes it: a convex bevel over a minifying lens.',
          use: 'WSwitch and WTabs glassCurvature "lip".',
          w: '200px',
          h: '100px',
          radius: '999px',
          glass: { radius: 999, bezel: 16, material: { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' }, zoom: 0.95, tint: 'none' },
        },
        {
          name: 'Saddle', slug: 'saddle',
          desc: 'Convex from every direction, uniformly 0.75. The round ends magnify inward, and the bar\u2019s edge lines wrap outward round the rim instead of pinching in. No corner ever crosses zero — the uniform gain is the smooth transition (iOS 26\u2019s lifted bubble).',
          use: 'WTabs glassCurvature "saddle" (saddleCorner "outward").',
          w: '200px',
          h: '100px',
          radius: '999px',
          glass: { radius: 999, bezel: 16, feather: 0.6, material: { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' }, saddle: 'x', saddleCorner: 'outward', tint: 'none' },
        },
        {
          name: 'Saddle-inverse', slug: 'saddle-inverse',
          desc: 'The classic anticlastic saddle: concave along the bar — the round ends reach outward, drawing the neighbouring tabs in — and convex across it, the top and bottom bending inward. The rim crosses between the two bends directly through each corner.',
          use: 'WTabs glassCurvature "saddle-inverse" (saddleCorner "direct").',
          w: '200px',
          h: '100px',
          radius: '999px',
          glass: { radius: 999, bezel: 16, feather: 0.6, material: { preset: 'clear', curvature: 'convex', thickness: 'regular', frost: 'none' }, saddle: 'x', saddleCorner: 'direct', tint: 'none' },
        },
      ]
      return { styles, scene: guideScene(dark) }
    },
    template: `<div class="sb-backdrop sb-backdrop--themed" style="min-block-size: 100vh; padding: 44px 28px 72px">
      <header style="inline-size: min(880px, 100%); margin: 0 auto 30px">
        <h1 style="font: 700 26px/1.2 var(--wk-font-sans); margin: 0 0 10px">The styles of Liquid Glass</h1>
        <p style="margin: 0; color: var(--wk-color-on-surface-variant); font: 400 14px/1.55 var(--wk-font-sans)">
          Every bezel profile the kit renders, live over one scene. Read each tile at its
          <strong>rim</strong> — the diagonal lines bend there and the colour fields shift — and at its
          <strong>centre</strong>, which magnifies, minifies or zooms out on its own. Rays always bend at
          the edge; the profile decides in which direction.
        </p>
      </header>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 30px; inline-size: min(1180px, 100%); margin: 0 auto">
        <section v-for="s in styles" :key="s.slug" :aria-labelledby="'style-' + s.slug" style="display: grid; gap: 12px; align-content: start">
          <div :style="{ background: scene, blockSize: '190px', display: 'grid', placeItems: 'center', borderRadius: '22px', overflow: 'hidden' }">
            <WGlass v-bind="s.glass" :style="{ inlineSize: s.w, blockSize: s.h, borderRadius: s.radius, display: 'block' }" />
          </div>
          <div>
            <h2 :id="'style-' + s.slug" style="font: 600 15px/1.3 var(--wk-font-sans); margin: 0 0 6px">{{ s.name }}</h2>
            <p style="margin: 0 0 6px; font: 400 13px/1.5 var(--wk-font-sans); color: var(--wk-color-on-surface-variant)">{{ s.desc }}</p>
            <p style="margin: 0; font: 500 12px/1.4 var(--wk-font-sans); color: var(--wk-color-primary)">Ships in: {{ s.use }}</p>
          </div>
        </section>
      </div>
    </div>`,
  }),
}
