/**
 * Pure planning step of the Nuxt module: from options + component metadata, decide what to
 * register. `module.ts` applies the plan with @nuxt/kit; tests exercise the plan directly.
 */
import { resolveThemeOptions, themeToCss, type MotionScheme, type ThemeOptions, type ThemeSeeds } from '@wavekit/core'

export interface ModuleOptions {
  /** Auto-import components: `true` (all), `false`, or an allow-list such as `['WButton', 'WDialog']`. */
  components: boolean | string[]
  /** Auto-import composables (useForm, useSpring, useSnackbar…) and `useWaveKit`. */
  composables: boolean
  /** Register v-ripple, v-motion and v-reveal. */
  directives: boolean
  /** Add `@wavekit/vue/styles.css` to the app. */
  css: boolean
  /** Initial colour mode. `auto` follows the OS via CSS (SSR-safe, no flash). */
  theme: 'light' | 'dark' | 'auto'
  motion: MotionScheme
  reducedMotion: 'user' | 'always' | 'never'
  ripple: boolean
  /**
   * Persist the user's colour-mode choice in this cookie so the server renders
   * `<html data-wk-theme>` correctly on the next visit (no flash). `false` disables it.
   */
  colorModeCookie: string | false
  /**
   * Build-time theme: generated once into CSS (served with the app, no runtime cost, no
   * flash in either mode). Any of preset / seeds / roundness / fonts enables it.
   */
  preset?: string
  seeds?: Partial<ThemeSeeds>
  roundness?: number
  fonts?: ThemeOptions['fonts']
}

export const defaults: ModuleOptions = {
  components: true,
  composables: true,
  directives: true,
  css: true,
  theme: 'auto',
  motion: 'expressive',
  reducedMotion: 'user',
  ripple: true,
  colorModeCookie: 'wk-theme',
}

export interface MetaLike {
  components: Array<{ name: string }>
  composables: Array<{ name: string }>
}

export interface Plan {
  components: Array<{ name: string; export: string; filePath: string }>
  imports: Array<{ name: string; from: string }>
  css: string[]
  themeCss: string | null
  plugin: string
  warnings: string[]
}

const PKG = '@wavekit/vue'

export function planWaveKit(input: Partial<ModuleOptions>, meta: MetaLike): Plan {
  const o: ModuleOptions = { ...defaults, ...input }
  const warnings: string[] = []
  const known = new Set(meta.components.map((c) => c.name))

  let names: string[] = []
  if (o.components === true) names = [...known]
  else if (Array.isArray(o.components)) {
    for (const n of o.components) {
      if (known.has(n)) names.push(n)
      else warnings.push(`[wavekit] components: unknown component "${n}" ignored`)
    }
  }
  const components = names.sort().map((name) => ({ name, export: name, filePath: PKG }))

  const imports = o.composables
    ? [...new Set([...meta.composables.map((c) => c.name), 'useWaveKit'])].sort().map((name) => ({ name, from: PKG }))
    : []

  const css = o.css ? [`${PKG}/styles.css`] : []

  const wantsTheme = o.preset !== undefined || o.seeds !== undefined || o.roundness !== undefined || o.fonts !== undefined
  let themeCss: string | null = null
  if (wantsTheme) {
    const options = resolveThemeOptions(o.preset, { seeds: o.seeds, roundness: o.roundness, fonts: o.fonts, motion: o.motion })
    themeCss = `/* WaveKit theme — generated at build time by @wavekit/nuxt */\n${themeToCss(options)}\n`
  }

  return { components, imports, css, themeCss, plugin: pluginSource(o), warnings }
}

/**
 * The runtime plugin (generated JS). On the server it reads the colour-mode cookie and renders
 * `data-wk-theme` / `data-wk-motion` on <html>, so the first paint is already correct.
 */
export function pluginSource(o: ModuleOptions): string {
  const runtime = {
    theme: o.theme,
    motion: o.motion,
    reducedMotion: o.reducedMotion,
    ripple: o.ripple,
    directives: o.directives,
    cookie: o.colorModeCookie,
  }
  return `import { computed, watch } from 'vue'
import { defineNuxtPlugin, useCookie, useHead } from '#imports'
import { createWaveKit } from '${PKG}'

const options = ${JSON.stringify(runtime)}
const MODES = ['light', 'dark', 'auto']

export default defineNuxtPlugin({
  name: 'wavekit',
  enforce: 'pre',
  setup(nuxtApp) {
    const cookie = options.cookie ? useCookie(options.cookie, { sameSite: 'lax', maxAge: 60 * 60 * 24 * 365, path: '/' }) : null
    const stored = cookie && MODES.includes(cookie.value) ? cookie.value : null
    const wavekit = createWaveKit({
      theme: stored || options.theme,
      motion: options.motion,
      reducedMotion: options.reducedMotion,
      ripple: options.ripple,
      directives: options.directives,
    })
    nuxtApp.vueApp.use(wavekit)
    useHead({
      htmlAttrs: {
        // 'auto' stays implicit: the prefers-color-scheme media query decides, on the server too
        'data-wk-theme': computed(() => (wavekit.config.theme === 'auto' ? undefined : wavekit.config.theme)),
        'data-wk-motion': computed(() => wavekit.config.motion),
      },
    })
    if (cookie) watch(() => wavekit.config.theme, (mode) => { cookie.value = mode })
    return { provide: { wavekitConfig: wavekit.config } }
  },
})
`
}
