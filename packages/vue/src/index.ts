/**
 * @wavekit/vue — Vue 3 adapter for WaveKit.
 * Import styles once: `import '@wavekit/vue/styles.css'`.
 */
import './styles/index.css'
export { default as WAspectRatio } from './components/WAspectRatio/WAspectRatio.vue'
export { default as WButton } from './components/WButton/WButton.vue'
export { default as WCard } from './components/WCard/WCard.vue'
export { default as WCheckbox } from './components/WCheckbox/WCheckbox.vue'
export { default as WDialog } from './components/WDialog/WDialog.vue'
export { default as WGlass } from './components/WGlass/WGlass.vue'
export { default as WSlider } from './components/WSlider/WSlider.vue'
export { default as WSpinner } from './components/WSpinner/WSpinner.vue'
export { default as WSwitch } from './components/WSwitch/WSwitch.vue'
export { default as WTabs } from './components/WTabs/WTabs.vue'
export { default as WTextField } from './components/WTextField/WTextField.vue'
export { default as WThemeProvider } from './components/WThemeProvider/WThemeProvider.vue'
export { default as WTooltip } from './components/WTooltip/WTooltip.vue'
export { default as WTransition } from './components/WTransition/WTransition.vue'

export type * from './components/WButton/types.ts'
export type * from './components/WTabs/types.ts'
export { transitionPresets, type TransitionPreset } from './components/WTransition/types.ts'
export type { DialogCloseReason } from './components/WDialog/WDialog.vue'

export * from './composables/index.ts'
export { vRipple } from './directives/ripple.ts'
export * from './context.ts'
export * from './plugin.ts'

export * from '@wavekit/core'
