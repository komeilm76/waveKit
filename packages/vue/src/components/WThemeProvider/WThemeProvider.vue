<script setup lang="ts">
/**
 * Scopes a theme to a subtree: colour mode, motion scheme, reduced-motion policy, seed
 * colours, corner roundness and fonts — or a whole built-in `preset`. Nestable (e.g. a dark
 * promo band inside a light page) and carried into teleported dialogs/menus via context.
 *
 * Precedence: explicit props > preset > parent provider.
 */
import { colorCssVars, fontCssVars, getPreset, shapeCssVars, type MotionScheme, type ThemeOptions, type ThemeSeeds } from '@wavekit/core'
import { computed, onMounted, provide, reactive, ref, watchEffect } from 'vue'
import { WAVEKIT_KEY, useWaveKit, type ReducedMotionPolicy, type ThemeMode } from '../../context.ts'
import { useColorMode } from '../../composables/useColorMode.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'

defineOptions({ name: 'WThemeProvider' })

const props = withDefaults(
  defineProps<{
    theme?: ThemeMode
    motion?: MotionScheme
    reducedMotion?: ReducedMotionPolicy
    ripple?: boolean
    /** Custom seed colours; full palettes are generated in OKLCH. */
    seeds?: Partial<ThemeSeeds>
    /** Built-in preset id (`ocean`, `sunset`, `graphite`…); individual props override it. */
    preset?: string
    /** Corner roundness: 0 sharp, 1 default, 2 extra round. */
    roundness?: number
    /** Font stack overrides (`{ sans: "'Vazirmatn', sans-serif" }`). */
    fonts?: ThemeOptions['fonts']
    /** Render element. */
    as?: string
    /** Apply app-level typography/background (`.wk-app`). */
    app?: boolean
  }>(),
  {
    as: 'div',
    app: true,
    theme: undefined,
    motion: undefined,
    reducedMotion: undefined,
    ripple: undefined,
    seeds: undefined,
    preset: undefined,
    roundness: undefined,
    fonts: undefined,
  },
)

const parent = useWaveKit()
const config = reactive({ ...parent })
const preset = computed(() => (props.preset ? getPreset(props.preset)?.options : undefined))
// What this provider sets itself (props or preset) — inherited values cascade through the DOM.
const ownSeeds = computed(() => (props.seeds || preset.value?.seeds ? { ...preset.value?.seeds, ...props.seeds } : undefined))
const ownRoundness = computed(() => props.roundness ?? preset.value?.roundness)
const ownFonts = computed(() => props.fonts ?? preset.value?.fonts)
watchEffect(() => {
  config.theme = props.theme ?? parent.theme
  config.motion = props.motion ?? preset.value?.motion ?? parent.motion
  config.reducedMotion = props.reducedMotion ?? parent.reducedMotion
  config.ripple = props.ripple ?? parent.ripple
  config.seeds = ownSeeds.value ?? parent.seeds
  config.roundness = ownRoundness.value ?? parent.roundness
  config.fonts = ownFonts.value ?? parent.fonts
})
provide(WAVEKIT_KEY, config)

const mode = useColorMode(() => config.theme)
const reduced = useReducedMotion(config)
const style = computed(() => {
  if (!ownSeeds.value && ownRoundness.value === undefined && !ownFonts.value) return undefined
  return {
    ...(ownSeeds.value ? colorCssVars(ownSeeds.value, mode.value) : {}),
    ...(ownRoundness.value !== undefined ? shapeCssVars(ownRoundness.value) : {}),
    ...fontCssVars(ownFonts.value),
  }
})

// SSR: the server can't know the OS colour scheme, so `auto` (without seeds) renders no
// data-wk-theme and the `prefers-color-scheme` media query in tokens.css decides — no light
// flash for dark-mode users, and the hydration render matches the server markup. The
// resolved mode is applied once mounted.
const mounted = ref(false)
onMounted(() => (mounted.value = true))
const themeAttr = computed(() => (config.theme === 'auto' && !ownSeeds.value && !mounted.value ? undefined : mode.value))
</script>

<template>
  <component
    :is="as"
    :class="{ 'wk-app': app, 'wk-theme-provider': true }"
    :data-wk-theme="themeAttr"
    :data-wk-motion="config.motion"
    :data-wk-reduced-motion="reduced ? 'true' : undefined"
    :style="style"
  >
    <slot :mode="mode" :reduced-motion="reduced" />
  </component>
</template>
