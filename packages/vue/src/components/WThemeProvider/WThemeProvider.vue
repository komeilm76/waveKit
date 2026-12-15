<script setup lang="ts">
/**
 * Scopes a theme to a subtree: colour mode, motion scheme, reduced-motion policy, seed
 * colours, corner roundness, fonts and Liquid Glass — or a whole built-in `preset`. Nestable (e.g. a dark
 * promo band inside a light page) and carried into teleported dialogs/menus via context.
 *
 * Precedence: explicit props > preset > parent provider.
 */
import { providerThemeAttr, resolveProviderConfig, themeStyle, type ColorMode, type MotionScheme, type ThemeOptions, type ThemeSeeds } from '@wavekit/core'
import { computed, onBeforeUnmount, onMounted, provide, reactive, ref, watchEffect } from 'vue'
import { WAVEKIT_KEY, providerRoots, useWaveKit, type GlassClarity, type GlassPreference, type ReducedMotionPolicy, type ThemeMode } from '../../context.ts'
import { useColorMode } from '../../composables/useColorMode.ts'
import { useReducedMotion } from '../../composables/useReducedMotion.ts'

defineOptions({ name: 'WThemeProvider' })

const props = withDefaults(
  defineProps<{
    theme?: ThemeMode
    motion?: MotionScheme
    reducedMotion?: ReducedMotionPolicy
    ripple?: boolean
    /**
     * Liquid Glass for every component with a glass surface inside (`true` adaptive, `'dark'`, or
     * `false` to turn an inherited glass site off for a dense region). A component's own `glass` prop wins.
     */
    glass?: GlassPreference
    /** The glass transparency level (iOS 27's system slider): `clear` ultra-clear, `regular` default, `dense` most tinted. Ambient glass (a `WGlass` without its own material) takes it; a material, a layer level or a state wash always wins. */
    glassClarity?: GlassClarity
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
    glass: undefined,
    glassClarity: undefined,
    seeds: undefined,
    preset: undefined,
    roundness: undefined,
    fonts: undefined,
  },
)

const parent = useWaveKit()
const config = reactive({ ...parent })
// Precedence (props > preset > parent) is framework-neutral: see resolveProviderConfig in core.
const resolved = computed(() => resolveProviderConfig(parent, props))
watchEffect(() => Object.assign(config, resolved.value.config))
provide(WAVEKIT_KEY, config)

/** Scoped: the resolved colour mode and whether motion is reduced, for theme-aware content. */
defineSlots<{ default?: (p: { mode: ColorMode; reducedMotion: boolean }) => unknown }>()
const mode = useColorMode(() => config.theme)
const reduced = useReducedMotion(config)
const style = computed(() => themeStyle(resolved.value.own, mode.value))

// SSR: the server can't know the OS colour scheme, so `auto` (without seeds) renders no
// data-wk-theme and the `prefers-color-scheme` media query in tokens.css decides. The resolved
// mode is applied once mounted.
const mounted = ref(false)
onMounted(() => (mounted.value = true))
// Directives (v-ripple, v-motion, v-tooltip…) find this provider's config through its root element.
// A function ref: Vue sets refs before it runs directive `mounted` hooks, so a directive inside the
// provider already sees it on its first animation.
let rootEl: Element | null = null
function setRoot(el: unknown) {
  const next = el instanceof Element ? el : ((el as { $el?: Element } | null)?.$el ?? null)
  if (next === rootEl) return
  if (rootEl) providerRoots.delete(rootEl)
  rootEl = next
  if (rootEl) providerRoots.set(rootEl, config)
}
onBeforeUnmount(() => setRoot(null))
const themeAttr = computed(() => providerThemeAttr(config.theme, mode.value, Boolean(resolved.value.own.seeds), mounted.value))
</script>

<template>
  <component
    :is="as"
    :ref="setRoot"
    :class="{ 'wk-app': app, 'wk-theme-provider': true }"
    :data-wk-theme="themeAttr"
    :data-wk-motion="config.motion"
    :data-glass-clarity="config.glassClarity"
    :data-wk-reduced-motion="reduced ? 'true' : undefined"
    :style="style"
  >
    <slot :mode="mode" :reduced-motion="reduced" />
  </component>
</template>
