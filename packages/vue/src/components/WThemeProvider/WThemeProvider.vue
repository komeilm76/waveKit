<script setup lang="ts">
/**
 * Scopes a theme to a subtree: colour mode, motion scheme, reduced-motion policy and custom
 * seed colours. Nestable — e.g. a dark promo band inside a light page.
 */
import { colorCssVars, type MotionScheme, type ThemeSeeds } from '@wavekit/core'
import { computed, provide, reactive, watchEffect } from 'vue'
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
    /** Render element. */
    as?: string
    /** Apply app-level typography/background (`.wk-app`). */
    app?: boolean
  }>(),
  { as: 'div', app: true, theme: undefined, motion: undefined, reducedMotion: undefined, ripple: undefined, seeds: undefined },
)

const parent = useWaveKit()
const config = reactive({ ...parent })
watchEffect(() => {
  config.theme = props.theme ?? parent.theme
  config.motion = props.motion ?? parent.motion
  config.reducedMotion = props.reducedMotion ?? parent.reducedMotion
  config.ripple = props.ripple ?? parent.ripple
  config.seeds = props.seeds ?? parent.seeds
})
provide(WAVEKIT_KEY, config)

const mode = useColorMode(() => config.theme)
const reduced = useReducedMotion(config)
const style = computed(() => (props.seeds ? colorCssVars(props.seeds, mode.value) : undefined))
</script>

<template>
  <component
    :is="as"
    :class="{ 'wk-app': app, 'wk-theme-provider': true }"
    :data-wk-theme="mode"
    :data-wk-motion="config.motion"
    :data-wk-reduced-motion="reduced ? 'true' : undefined"
    :style="style"
  >
    <slot :mode="mode" :reduced-motion="reduced" />
  </component>
</template>
