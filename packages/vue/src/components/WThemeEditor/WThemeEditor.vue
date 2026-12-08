<script setup lang="ts">
/**
 * WThemeEditor — build a brand theme visually and take it anywhere.
 *
 * - Start from a preset, then tune seed colours, corner roundness and the motion scheme.
 * - Live preview of real WaveKit components in light *and* dark mode (a scoped
 *   WThemeProvider, so the editor's own UI never changes under the user's pointer).
 * - Built-in WCAG 2.2 contrast audit of every role pair, in both modes.
 * - Export: CSS custom properties, W3C design tokens (DTCG 2025.10), Figma Variables API body,
 *   a CLI command / Nuxt config, or a share link (`?theme=` code, validated on import).
 * - `v-model` is the theme (`ThemeOptions`): feed it to `<WThemeProvider>`, `themeToCss()`
 *   or `wavekit theme --share`.
 */
import {
  auditContrast,
  decodeTheme,
  defaultSeeds,
  encodeTheme,
  resolveThemeOptions,
  themePresets,
  themeToCss,
  toDesignTokens,
  toFigmaVariables,
  type ThemeOptions,
  type ThemeSeeds,
} from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import WBadge from '../WBadge/WBadge.vue'
import WButton from '../WButton/WButton.vue'
import WButtonGroup from '../WButtonGroup/WButtonGroup.vue'
import WCard from '../WCard/WCard.vue'
import WChip from '../WChip/WChip.vue'
import WChipGroup from '../WChipGroup/WChipGroup.vue'
import WProgress from '../WProgress/WProgress.vue'
import WSlider from '../WSlider/WSlider.vue'
import WSwitch from '../WSwitch/WSwitch.vue'
import WTabs from '../WTabs/WTabs.vue'
import WTextField from '../WTextField/WTextField.vue'
import WThemeProvider from '../WThemeProvider/WThemeProvider.vue'

defineOptions({ name: 'WThemeEditor' })

export type ThemeExportFormat = 'css' | 'dtcg' | 'figma' | 'cli' | 'share'

const props = withDefaults(
  defineProps<{
    /** Heading text (rendered as an h2). */
    title?: string
    /** Read `?theme=` from the URL on mount and keep it updated (history.replaceState). */
    syncUrl?: boolean
    /** Base URL for share links (default: the current page). */
    shareBase?: string
    /** Initially previewed colour mode. */
    previewMode?: 'light' | 'dark'
  }>(),
  { title: 'Theme editor', syncUrl: false, shareBase: undefined, previewMode: 'light' },
)
const theme = defineModel<ThemeOptions>({ default: () => ({}) })
const emit = defineEmits<{ copy: [format: ThemeExportFormat, text: string] }>()

const SEEDS: Array<{ key: keyof ThemeSeeds; label: string }> = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'tertiary', label: 'Tertiary' },
  { key: 'neutral', label: 'Neutral' },
  { key: 'error', label: 'Error' },
  { key: 'success', label: 'Success' },
  { key: 'warning', label: 'Warning' },
]
const HEX = /^#?([0-9a-f]{6})$/i
// `useId` is SSR-stable (a random id would mismatch on hydration).
const uid = `wk-te-${useId()}`

const presetId = ref<string | number | null>(null)
const mode = ref<'light' | 'dark'>(props.previewMode)
const showMore = ref(false)
const tab = ref<ThemeExportFormat>('css')
const status = ref('')

/** Effective value of a seed (neutral falls back to primary, like the generator). */
function seedValue(key: keyof ThemeSeeds): string {
  const s = theme.value.seeds ?? {}
  return (s[key] ?? (key === 'neutral' ? s.primary : undefined) ?? defaultSeeds[key]).toLowerCase()
}
const hexDrafts = ref<Partial<Record<keyof ThemeSeeds, string>>>({})
const hexErrors = ref<Partial<Record<keyof ThemeSeeds, string>>>({})

function update(patch: ThemeOptions) {
  theme.value = { ...theme.value, ...patch, seeds: { ...theme.value.seeds, ...patch.seeds } }
}
function setSeed(key: keyof ThemeSeeds, value: string) {
  const m = HEX.exec(value.trim())
  if (!m) {
    hexErrors.value = { ...hexErrors.value, [key]: 'Use a 6-digit hex colour, e.g. #4f46e5' }
    return
  }
  hexErrors.value = { ...hexErrors.value, [key]: undefined }
  hexDrafts.value = { ...hexDrafts.value, [key]: undefined }
  presetId.value = null
  update({ seeds: { [key]: `#${m[1]!.toLowerCase()}` } })
}
function commitHex(key: keyof ThemeSeeds) {
  const draft = hexDrafts.value[key]
  if (draft !== undefined) setSeed(key, draft)
}
function applyPreset(id: string | number | null | Array<string | number>) {
  if (typeof id !== 'string') return
  presetId.value = id
  hexDrafts.value = {}
  hexErrors.value = {}
  theme.value = resolveThemeOptions(id)
}

const roundness = computed({
  get: () => theme.value.roundness ?? 1,
  set: (r: number) => update({ roundness: Math.round(r * 100) / 100 }),
})
const motion = computed({
  get: () => theme.value.motion ?? 'expressive',
  set: (m) => update({ motion: m as ThemeOptions['motion'] }),
})

// ── audit ───────────────────────────────────────────────────────────────────
const audit = computed(() => {
  const seeds = { ...defaultSeeds, ...theme.value.seeds }
  const light = auditContrast(seeds, 'light')
  const dark = auditContrast(seeds, 'dark')
  const all = [...light.map((c) => ({ ...c, mode: 'light' as const })), ...dark.map((c) => ({ ...c, mode: 'dark' as const }))]
  const failures = all.filter((c) => !c.pass)
  const weakest = all.slice().sort((a, b) => a.ratio / a.required - b.ratio / b.required)[0]!
  return { total: all.length, failures, weakest }
})

// ── export ──────────────────────────────────────────────────────────────────
const shareCode = computed(() => encodeTheme(theme.value))
const shareUrl = computed(() => {
  const base = props.shareBase ?? (typeof location !== 'undefined' ? `${location.origin}${location.pathname}` : '')
  return `${base}?theme=${shareCode.value}`
})
const tabs: Array<{ value: ThemeExportFormat; label: string }> = [
  { value: 'css', label: 'CSS' },
  { value: 'dtcg', label: 'Tokens' },
  { value: 'figma', label: 'Figma' },
  { value: 'cli', label: 'CLI / Nuxt' },
  { value: 'share', label: 'Share' },
]
const FILES: Record<ThemeExportFormat, { name: string; type: string }> = {
  css: { name: 'wavekit-theme.css', type: 'text/css' },
  dtcg: { name: `wavekit.${'light'}.tokens.json`, type: 'application/json' },
  figma: { name: 'wavekit-figma-variables.json', type: 'application/json' },
  cli: { name: 'wavekit-setup.txt', type: 'text/plain' },
  share: { name: 'wavekit-theme-link.txt', type: 'text/plain' },
}
// only the visible format is generated (CSS for a slider drag is cheap; Figma JSON less so)
const exportText = computed(() => {
  const t = theme.value
  switch (tab.value) {
    case 'css':
      return `${themeToCss(t)}\n`
    case 'dtcg':
      return `${JSON.stringify(toDesignTokens(t, mode.value), null, 2)}\n`
    case 'figma':
      return `${JSON.stringify(toFigmaVariables(t), null, 2)}\n`
    case 'cli': {
      const nuxt = { ...(t.seeds && Object.keys(t.seeds).length ? { seeds: t.seeds } : {}), ...(t.roundness !== undefined ? { roundness: t.roundness } : {}), ...(t.motion ? { motion: t.motion } : {}) }
      return [
        '# Vue / Vite: write the theme CSS (load it after @wavekit/vue/styles.css)',
        `npx @wavekit/cli theme --share ${shareCode.value} -o src/styles/wavekit-theme.css`,
        '',
        '# W3C design tokens (light + dark files)',
        `npx @wavekit/cli theme --share ${shareCode.value} --format dtcg -o tokens/wavekit.json`,
        '',
        '# Push to Figma variables (Enterprise plan; FIGMA_TOKEN with file_variables scopes)',
        `npx @wavekit/cli figma push --share ${shareCode.value} --file <figma-file-url>`,
        '',
        '# Nuxt: nuxt.config.ts',
        `export default defineNuxtConfig({ modules: ['@wavekit/nuxt'], wavekit: ${JSON.stringify(nuxt)} })`,
        '',
      ].join('\n')
    }
    case 'share':
      return `${shareUrl.value}\n`
  }
  return ''
})
const exportLabel = computed(() => tabs.find((t) => t.value === tab.value)!.label)
const fileName = computed(() => (tab.value === 'dtcg' ? `wavekit.${mode.value}.tokens.json` : FILES[tab.value].name))

let statusTimer: ReturnType<typeof setTimeout> | undefined
function announce(text: string) {
  status.value = text
  clearTimeout(statusTimer)
  statusTimer = setTimeout(() => (status.value = ''), 2500)
}
async function copy() {
  const text = exportText.value
  try {
    await navigator.clipboard.writeText(text)
    announce(`${exportLabel.value} copied to the clipboard`)
    emit('copy', tab.value, text)
  } catch {
    announce('Copy failed — select the text and copy it manually')
  }
}
function selectTab(value: string | number | undefined) {
  const t = tabs.find((x) => x.value === value)
  if (t) tab.value = t.value
}
function download() {
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(new Blob([exportText.value], { type: FILES[tab.value].type }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName.value
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
  announce(`Downloaded ${fileName.value}`)
}

// ── URL sync ────────────────────────────────────────────────────────────────
onMounted(() => {
  if (!props.syncUrl) return
  const code = new URLSearchParams(location.search).get('theme')
  const decoded = code ? decodeTheme(code) : null
  if (decoded) theme.value = decoded
})
let urlTimer: ReturnType<typeof setTimeout> | undefined
watch(shareCode, (code) => {
  if (!props.syncUrl || typeof history === 'undefined') return
  clearTimeout(urlTimer)
  urlTimer = setTimeout(() => {
    const url = new URL(location.href)
    url.searchParams.set('theme', code)
    history.replaceState(history.state, '', url)
  }, 250)
})
onBeforeUnmount(() => {
  clearTimeout(urlTimer)
  clearTimeout(statusTimer)
})

// ── preview data ────────────────────────────────────────────────────────────
const demoSwitch = ref(true)
const demoSlider = ref(60)
const demoChip = ref<string | number | null>('week')
const demoText = ref('Ada Lovelace')
const roles = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning'] as const
const surfaces = ['surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest'] as const
const formatRoundness = (v: number) => `${v.toFixed(2)}×`
</script>

<template>
  <section class="wk-theme-editor" :aria-labelledby="`${uid}-title`">
    <header class="wk-theme-editor__header">
      <h2 :id="`${uid}-title`" class="wk-theme-editor__title">{{ title }}</h2>
      <WBadge
        inline
        :color="audit.failures.length ? 'error' : 'primary'"
        :content="audit.failures.length ? `${audit.failures.length} contrast issue${audit.failures.length > 1 ? 's' : ''}` : `AA ✓ ${audit.total}/${audit.total}`"
        :label="audit.failures.length ? `${audit.failures.length} colour pairs fail WCAG AA` : `All ${audit.total} colour pairs pass WCAG AA`"
      />
    </header>

    <div class="wk-theme-editor__layout">
      <!-- Controls -->
      <div class="wk-theme-editor__controls">
        <section class="wk-theme-editor__group" :aria-labelledby="`${uid}-presets`">
          <h3 :id="`${uid}-presets`" class="wk-theme-editor__group-title">Start from a preset</h3>
          <WChipGroup :model-value="presetId" layout="wrap" label="Presets" @update:model-value="applyPreset">
            <WChip v-for="p in themePresets" :key="p.id" variant="filter" :value="p.id" :label="p.name">
              <template #leading>
                <span class="wk-theme-editor__dot" :style="{ background: p.options.seeds?.primary }" aria-hidden="true" />
              </template>
            </WChip>
          </WChipGroup>
        </section>

        <section class="wk-theme-editor__group" :aria-labelledby="`${uid}-colors`">
          <h3 :id="`${uid}-colors`" class="wk-theme-editor__group-title">Colours</h3>
          <p class="wk-theme-editor__hint">Palettes and light/dark roles are generated in OKLCH. Text contrast is guaranteed by tone, not by the seed.</p>
          <ul class="wk-theme-editor__seeds">
            <li v-for="s in showMore ? SEEDS : SEEDS.slice(0, 4)" :key="s.key" class="wk-theme-editor__seed">
              <label class="wk-theme-editor__swatch" :style="{ background: seedValue(s.key) }">
                <span class="wk-visually-hidden">{{ s.label }} colour picker</span>
                <input type="color" :value="seedValue(s.key)" :data-seed="s.key" @input="setSeed(s.key, ($event.target as HTMLInputElement).value)" />
              </label>
              <!-- Enter commits too (keydown bubbles from the inner input) -->
              <div class="wk-theme-editor__hex" @keydown.enter="commitHex(s.key)">
                <WTextField
                  :model-value="hexDrafts[s.key] ?? seedValue(s.key)"
                  :label="s.label"
                  :error="hexErrors[s.key]"
                  variant="outlined"
                  :maxlength="7"
                  autocomplete="off"
                  :data-seed-hex="s.key"
                  @update:model-value="(v: string) => (hexDrafts = { ...hexDrafts, [s.key]: v })"
                  @blur="commitHex(s.key)"
                />
              </div>
            </li>
          </ul>
          <WButton variant="text" size="sm" :aria-expanded="showMore" @click="showMore = !showMore">
            {{ showMore ? 'Fewer colours' : 'Status colours (error, success, warning)' }}
          </WButton>
        </section>

        <section class="wk-theme-editor__group" :aria-labelledby="`${uid}-shape`">
          <h3 :id="`${uid}-shape`" class="wk-theme-editor__group-title">Shape</h3>
          <div class="wk-theme-editor__shape">
            <WSlider v-model="roundness" :min="0" :max="2" :step="0.05" :format="formatRoundness" label="Corner roundness" />
            <span class="wk-theme-editor__shape-sample" :style="{ borderRadius: `${Math.round(16 * roundness)}px` }" aria-hidden="true" />
          </div>
        </section>

        <section class="wk-theme-editor__group" :aria-labelledby="`${uid}-motion`">
          <h3 :id="`${uid}-motion`" class="wk-theme-editor__group-title">Motion</h3>
          <WButtonGroup
            :model-value="motion"
            variant="connected"
            select="single"
            mandatory
            label="Motion scheme"
            @update:model-value="(v) => (v === 'standard' || v === 'expressive') && (motion = v)"
            :items="[
              { value: 'expressive', label: 'Expressive' },
              { value: 'standard', label: 'Standard' },
            ]"
          />
          <p class="wk-theme-editor__hint">
            {{ motion === 'expressive' ? 'Bouncy spatial springs that overshoot slightly — delightful, consumer apps.' : 'Calm, critically damped springs — dense, productive tools.' }}
          </p>
        </section>
      </div>

      <!-- Preview -->
      <div class="wk-theme-editor__preview-column">
        <div class="wk-theme-editor__preview-bar">
          <h3 class="wk-theme-editor__group-title">Preview</h3>
          <WButtonGroup
            :model-value="mode"
            variant="connected"
            select="single"
            mandatory
            size="sm"
            label="Preview colour mode"
            @update:model-value="(v) => (v === 'light' || v === 'dark') && (mode = v)"
            :items="[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]"
          />
        </div>
        <WThemeProvider
          class="wk-theme-editor__preview"
          :theme="mode"
          :seeds="theme.seeds && Object.keys(theme.seeds).length ? theme.seeds : defaultSeeds"
          :roundness="roundness"
          :motion="motion"
          :fonts="theme.fonts"
          data-testid="theme-preview"
        >
          <WCard variant="elevated">
            <template #header>
              <div class="wk-theme-editor__card-head">
                <strong>Weekly summary</strong>
                <WBadge :content="3" label="3 new" color="tertiary" inline />
              </div>
            </template>
            <WChipGroup :model-value="demoChip" mandatory label="Range" @update:model-value="(v) => !Array.isArray(v) && (demoChip = v)">
              <WChip variant="filter" value="day" label="Day" />
              <WChip variant="filter" value="week" label="Week" />
              <WChip variant="filter" value="month" label="Month" />
            </WChipGroup>
            <WProgress :value="demoSlider" label="Goal progress" class="wk-theme-editor__progress" />
            <WSlider v-model="demoSlider" label="Goal" :bubble="false" />
            <WTextField v-model="demoText" label="Name" helper="Shown on your profile" />
            <WSwitch v-model="demoSwitch" label="Notifications" />
            <template #actions>
              <WButton variant="text">Later</WButton>
              <WButton variant="tonal">Details</WButton>
              <WButton>Continue</WButton>
            </template>
          </WCard>
          <div class="wk-theme-editor__buttons">
            <WButton color="secondary" variant="outlined" size="sm">Secondary</WButton>
            <WButton color="tertiary" variant="tonal" size="sm">Tertiary</WButton>
            <WButton color="error" variant="text" size="sm">Delete</WButton>
          </div>
          <ul class="wk-theme-editor__roles" aria-label="Colour roles">
            <li v-for="r in roles" :key="r" class="wk-theme-editor__role" :style="{ background: `var(--wk-color-${r})`, color: `var(--wk-color-on-${r})` }">
              {{ r }}
              <span class="wk-theme-editor__role-container" :style="{ background: `var(--wk-color-${r}-container)`, color: `var(--wk-color-on-${r}-container)` }">container</span>
            </li>
          </ul>
          <div class="wk-theme-editor__surfaces" aria-hidden="true">
            <span v-for="s in surfaces" :key="s" :style="{ background: `var(--wk-color-${s})` }" :title="s" />
          </div>
        </WThemeProvider>

        <details class="wk-theme-editor__audit" :open="audit.failures.length > 0">
          <summary>
            Contrast audit:
            {{ audit.failures.length ? `${audit.failures.length} of ${audit.total} pairs fail` : `all ${audit.total} pairs pass WCAG 2.2 AA` }}
          </summary>
          <ul>
            <li v-for="c in audit.failures.length ? audit.failures : [audit.weakest]" :key="`${c.mode}-${c.foreground}-${c.background}`" :data-pass="c.pass">
              {{ c.pass ? 'Lowest margin' : 'Fails' }} ({{ c.mode }}): {{ c.foreground }} on {{ c.background }} — {{ c.ratio.toFixed(2) }}:1, needs {{ c.required }}:1
            </li>
          </ul>
        </details>
      </div>
    </div>

    <!-- Export -->
    <section class="wk-theme-editor__export" :aria-labelledby="`${uid}-export`">
      <h3 :id="`${uid}-export`" class="wk-theme-editor__group-title">Export</h3>
      <WTabs :model-value="tab" :items="tabs" label="Export format" align="start" @update:model-value="selectTab">
        <div class="wk-theme-editor__export-actions">
          <WButton size="sm" variant="tonal" @click="copy">Copy {{ exportLabel }}</WButton>
          <WButton v-if="tab !== 'share'" size="sm" variant="text" @click="download">Download {{ fileName }}</WButton>
          <span v-if="tab === 'dtcg'" class="wk-theme-editor__hint">DTCG documents hold one mode — this is the {{ mode }} file (switch the preview to export the other).</span>
        </div>
        <pre class="wk-theme-editor__code" tabindex="0" :aria-label="`${exportLabel} export`"><code>{{ exportText }}</code></pre>
      </WTabs>
    </section>
    <p class="wk-visually-hidden" role="status" aria-live="polite">{{ status }}</p>
  </section>
</template>
