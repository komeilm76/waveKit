# 🌊 WaveKit

**Motion-first, touch-native, accessible UI components.** Vue and React (Angular next), all on one framework-agnostic core. Both adapters render the same DOM, and their CSS is byte-identical.

- 🎢 **Real spring physics**: Material 3 Expressive spring tokens, solved analytically and compiled to CSS `linear()`. Zero JS per frame.
- 👆 **Every input is first-class**: drag-to-toggle switches, swipeable tabs, long-press tooltips, flick-to-dismiss bottom sheets, 48 px targets, hover only where hover exists.
- 🫧 **Liquid Glass**: physically-based refraction (Snell's law → SVG displacement maps) with an automatic frosted fallback, plus glass tabs (drag the lens between tabs), glass menus (morph out of their button, as on iOS 26; press and slide), toolbar, switch, slider and magnifier.
- ✨ **Motion engine**: declarative `WMotion` / `v-motion` poses, interruptible springs that keep their velocity, exits and grid staggers, card → dialog shared elements, scroll-scrubbed reveals, number flow and screen-reader-safe text reveal. All of it in a few kB with no dependency.
- 📋 **Data and forms that respect people**: dates you can type *or* pick (locale order, popover on desktop, sheet on phones), tables that turn into cards on phones, natural multi-sort, error messages that wait for blur but clear on the fixing keystroke, uploads with drop, paste and camera.
- 🎨 **Zero-runtime theming**: OKLCH palettes from brand seeds, WCAG AA verified, CSS variables and cascade layers. Seven presets that set colour, corner roundness and motion together, plus a theme editor component with a live contrast audit and shareable links.
- 🧰 **Ecosystem**: a CLI (`init`, `theme`, `audit` for CI, Figma push), W3C design tokens and Figma Variables export, a Nuxt module with flash-free SSR colour mode, and an MCP server plus `llms.txt` so AI assistants know the real API.
- ♿ **Accessible by default**: WAI-ARIA patterns, focus management, keyboard parity, reduced motion that *degrades* instead of deleting.
- 🧪 **Tested and documented**: Vitest (3062 tests, including a cross-framework parity suite that proves Vue and React render identical DOM, and an audit that runs axe, ID-reference, leak, SSR and hydration checks on every story) and Storybook 11 for both frameworks, with a11y checks, theme, motion and RTL toolbars, and phone, tablet and desktop viewports.

## Packages
| Package | Description |
|---|---|
| [`@wavekit/core`](packages/core) | Tokens, colour, springs, motion engine, glass physics, DOM behaviours, and all component CSS. No framework dependency. |
| [`@wavekit/vue`](packages/vue) | Vue 3 components, composables, directives and plugin |
| [`@wavekit/react`](packages/react) | React 19 components and hooks: same DOM and CSS as Vue (21 components so far, more porting in v1.0) |
| [`@wavekit/nuxt`](packages/nuxt) | Nuxt 3/4 module: auto-imports, build-time theme CSS, SSR colour mode from a cookie |
| [`@wavekit/cli`](packages/cli) | `wavekit` command line and MCP server: themes, contrast audit, DTCG/Figma tokens |

## Quick start
```bash
npm i @wavekit/vue
```
```ts
import { createApp } from 'vue'
import { createWaveKit } from '@wavekit/vue'
import '@wavekit/vue/styles.css'
import App from './App.vue'

createApp(App).use(createWaveKit({ theme: 'auto', motion: 'expressive' })).mount('#app')
```
```vue
<script setup lang="ts">
import { ref } from 'vue'
import { WButton, WDialog, WSwitch } from '@wavekit/vue'
const open = ref(false)
const wifi = ref(true)
</script>

<template>
  <WSwitch v-model="wifi" label="Wi-Fi" icons />
  <WDialog v-model:open="open" title="Hello" description="On phones I become a bottom sheet.">
    <template #activator="{ props }"><WButton v-bind="props">Open</WButton></template>
    <template #actions="{ close }"><WButton @click="close()">OK</WButton></template>
  </WDialog>
</template>
```

### React
```bash
npm i @wavekit/react
```
```tsx
import { WThemeProvider, WButton, WDialog } from '@wavekit/react'
import '@wavekit/react/styles.css'

export function App() {
  return (
    <WThemeProvider preset="ocean">
      <WDialog
        title="Delete file?"
        activator={(props) => <WButton {...props}>Delete</WButton>}
        actions={(close) => <WButton onClick={() => close()}>Confirm</WButton>}
      >
        This cannot be undone.
      </WDialog>
    </WThemeProvider>
  )
}
```
Vue's `v-model` becomes `value`/`onValueChange` (or `checked`, `selected`, `open`), with `default*` props for uncontrolled use. Named slots become props of the same name.

### Nuxt
```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@wavekit/nuxt'],
  wavekit: { preset: 'ocean', theme: 'auto' }, // components, composables and CSS are auto-registered
})
```

### CLI, design tokens and AI assistants
```bash
npx @wavekit/cli init --preset sunset           # wavekit.config.json + theme CSS + setup steps
npx @wavekit/cli theme --format dtcg -o tokens/wavekit.json
npx @wavekit/cli audit --primary "#facc15"      # WCAG 2.2 contrast report, exit 1 on failure
FIGMA_TOKEN=… npx @wavekit/cli figma push --file <figma url> --dry-run
```
MCP (Claude, Cursor, VS Code…): `{ "mcpServers": { "wavekit": { "command": "npx", "args": ["-y", "@wavekit/cli", "mcp"] } } }`. Storybook also serves `/llms.txt`, `/llms-full.txt` and a Markdown page per component.

## Components (90)
- **Foundations:** `WThemeProvider` (presets, roundness, fonts) · `WThemeEditor` · `WTransition` · `WAspectRatio` · `WGlass` · `WDivider`
- **Actions:** `WButton` · `WButtonGroup` (shape-shifting / connected; toggle group of your own WButtons) · `WSplitButton` · `WFab` (+ extended) · `WFabMenu` · `WChip` / `WChipGroup` · `WSlideGroup` / `WSlideGroupItem` · `WToolbar` (docked / floating)
- **Inputs:** `WSwitch` (5 sizes, inset/outset, round/square, vertical, indeterminate) · `WCheckbox` · `WRadio` / `WRadioGroup` · `WTextField` · `WSelect` (virtualised, bottom sheet on phones) · `WCombobox` (autocomplete, server search) · `WSearch` · `WSlider` · `WRangeSlider` · `WScrollField` · `WNumberInput` · `WOtpInput` (SMS autofill) · `WTimeInput` (masked, ↑/↓ steps) · `WMaskInput` (phone, card, custom tokens, growing masks) · `WColorPicker` (2D square, hue / alpha, hex, eyedropper, swatches) · `WConfirmEdit` (edit a copy, OK / Cancel) · `WRating`
- **Navigation:** `WAppBar` · `WNavigationBar` · `WNavigationRail` · `WNavigationDrawer` · `WNavigationScaffold` (adapts by window size class) · `WTabs` · `WBreadcrumbs` (router links, auto-fit collapse, collapse menu) · `WTreeView` (ARIA tree, cascading selection, search, lazy children) · `WFooter` / `WFooterLinks` (landmark, link columns, scaffold slot)
- **Overlays:** `WDialog` (bottom sheet on phones, full screen) · `WPopover` · `WMenu` (submenus, glass) · `WTooltip` · `WSideSheet` · `WSnackbar` (`v-model`, instant or queued) · `WSnackbarHost` (+ `useSnackbar`, stacks) · `WSnackbarQueue` (declarative `v-model` inbox, several at once) · `WAlert` · `WBanner`
- **Display & feedback:** `WList` / `WListItem` (swipe actions) · `WCard` (3D tilt) · `WBadge` · `WAvatar` / `WAvatarGroup` · `WProgress` (M3 wavy) · `WSpinner` · `WLoadingIndicator` (morphing shapes) · `WCarousel` · `WExpansionPanels` / `WExpansionPanel` · `WTimeline` · `WEmptyState` · `WImg` (reserved box, blurred preview, `<picture>`) · `WKbd` · `WInfiniteScroll`
- **Motion:** `WMotion` (poses, gestures, in-view, `layout`, `layoutId`) · `WPresence` (exits, stagger, move FLIP) · `WNumberFlow` · `WTextReveal` · `WStackCards` · `WScrollProgress`
- **Glass:** a `glass` prop on buttons, cards, fields, switches, sliders, search, toolbars, tabs, menus and dialogs, switched site-wide with `createWaveKit({ glass: true })` or `<WThemeProvider glass>` · `WGlassTabs` (lens, drag between tabs) · `WGlassMagnifier` · `WGlassAlert` (iOS 26 alert: capsule actions, press and slide). Deprecated, removed in the next major: `WGlassToolbar`, `WGlassSwitch`, `WGlassSlider`, `WGlassField` (use the standard component with `glass`)
- **Data & forms:** `WDataTable` (multi-sort, search, selection, virtual rows, cards on phones) · `WPagination` · `WCalendar` (range) · `WDatePicker` · `WDateRangePicker` · `WTimePicker` (clock dial) · `WForm` (+ `useForm` / `useField`) · `WFileUpload` · `WStepper` · `WSkeleton`

Composables: `useMediaQuery` · `useReducedMotion` · `useColorMode` · `useWindowSizeClass` · `usePointerModality` · `useSpring` · `useRipple` · `useTilt` · `useFloating` · `useThemeScope` · `useSnackbar` · `useVirtualList` · `useScrollBehavior` · `useInView` · `useScrollProgress` · `useForm` · `useField`. Directives: `v-ripple` · `v-motion` · `v-reveal` · `v-click-outside` · `v-intersect` · `v-mutate` · `v-resize` · `v-scroll` · `v-touch` · `v-touch-hold` · `v-tooltip` · `v-drag` (all registered by `createWaveKit()`; pass `directives: false` or a list to opt out).

## Development
```bash
npm install
npm test               # Vitest: core, vue, react (+ SSR), parity (Vue ≡ React DOM), cli, nuxt, repo guards
npm run typecheck      # tsc + vue-tsc --strictTemplates
npm run build          # core, vue, react (vite lib + d.ts), cli, nuxt
npm run storybook      # Vue: http://localhost:6006 (also generates llms.txt)
npm run storybook:react   # React: http://localhost:6007
npm run meta           # regenerate component-meta.json after changing a component API
npm run tokens -w @wavekit/core   # regenerate tokens.css from TS
```

## Documentation
- 📚 [Knowledge base](docs/Knowledge/README.md): research on MUI, Ant Design, Vuetify, ui-layouts, Material 3, Liquid Glass, Animate.css, Motion, GSAP and Anime.js, plus UX principles, the motion system, data and forms, multi-device input, tokens, the ecosystem (CLI, MCP, DTCG, Figma, Nuxt) and architecture.
- 🗺️ [Roadmap](docs/ROADMAP.md)

## License
MIT
