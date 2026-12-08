/**
 * @wavekit/nuxt
 *
 * ```ts
 * export default defineNuxtConfig({
 *   modules: ['@wavekit/nuxt'],
 *   wavekit: { preset: 'ocean', theme: 'auto' },
 * })
 * ```
 * Every WaveKit component and composable is auto-imported (tree-shaken: only what a page
 * uses is bundled), styles are added, an optional build-time theme is generated, and colour
 * mode is server-rendered on <html> from a cookie, so there's no flash of the wrong theme.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { addComponent, addImports, addPluginTemplate, addTemplate, defineNuxtModule, useLogger } from '@nuxt/kit'
import { defaults, planWaveKit, type MetaLike, type ModuleOptions } from './plan.ts'

export type { ModuleOptions } from './plan.ts'
export { planWaveKit, pluginSource, defaults } from './plan.ts'

/** Component metadata shipped with @wavekit/vue, resolved from the app (rootDir) first. */
export function loadVueMeta(rootDir: string): MetaLike {
  for (const base of [`${rootDir}/package.json`, import.meta.url]) {
    try {
      return JSON.parse(readFileSync(createRequire(base).resolve('@wavekit/vue/component-meta.json'), 'utf8')) as MetaLike
    } catch {
      /* next */
    }
  }
  throw new Error('[wavekit] @wavekit/vue is not installed. Run `npm i @wavekit/vue`.')
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: '@wavekit/nuxt',
    configKey: 'wavekit',
    compatibility: { nuxt: '>=3.15.0' },
  },
  defaults,
  setup(options, nuxt) {
    const logger = useLogger('wavekit')
    const plan = planWaveKit(options, loadVueMeta(nuxt.options.rootDir))
    for (const w of plan.warnings) logger.warn(w)

    for (const c of plan.components) addComponent(c)
    if (plan.imports.length) addImports(plan.imports)

    // base styles first, then the generated theme so it overrides the defaults
    nuxt.options.css.unshift(...plan.css)
    if (plan.themeCss) {
      const css = plan.themeCss
      const template = addTemplate({ filename: 'wavekit/theme.css', getContents: () => css, write: true })
      nuxt.options.css.splice(plan.css.length, 0, template.dst)
    }

    addPluginTemplate({ filename: 'wavekit/plugin.mjs', getContents: () => plan.plugin })
  },
})
