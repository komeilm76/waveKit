import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { themeToCss } from '@wavekit/core'
import { defaults, planWaveKit, pluginSource, type MetaLike } from '../src/plan.ts'

const kit = vi.hoisted(() => ({
  addComponent: vi.fn(),
  addImports: vi.fn(),
  addTemplate: vi.fn((t: { filename: string }) => ({ ...t, dst: `/app/.nuxt/${t.filename}` })),
  addPluginTemplate: vi.fn(),
  warn: vi.fn(),
}))
vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: (def: unknown) => def,
  addComponent: kit.addComponent,
  addImports: kit.addImports,
  addTemplate: kit.addTemplate,
  addPluginTemplate: kit.addPluginTemplate,
  useLogger: () => ({ warn: kit.warn }),
}))

const meta = JSON.parse(readFileSync(fileURLToPath(new URL('../../vue/component-meta.json', import.meta.url)), 'utf8')) as MetaLike

describe('planWaveKit', () => {
  it('auto-imports every component from @wavekit/vue (named exports → tree-shakable)', () => {
    const plan = planWaveKit({}, meta)
    expect(plan.components).toHaveLength(meta.components.length)
    expect(plan.components.find((c) => c.name === 'WButton')).toEqual({ name: 'WButton', export: 'WButton', filePath: '@wavekit/vue' })
    expect(plan.css).toEqual(['@wavekit/vue/styles.css'])
    expect(plan.themeCss).toBeNull()
    expect(plan.warnings).toEqual([])
  })
  it('supports an allow-list and warns about unknown names', () => {
    const plan = planWaveKit({ components: ['WDialog', 'WButton', 'WNope'] }, meta)
    expect(plan.components.map((c) => c.name)).toEqual(['WButton', 'WDialog'])
    expect(plan.warnings[0]).toContain('WNope')
    expect(planWaveKit({ components: false }, meta).components).toEqual([])
  })
  it('auto-imports composables plus useWaveKit, or none', () => {
    const names = planWaveKit({}, meta).imports.map((i) => i.name)
    expect(names).toEqual(expect.arrayContaining(['useForm', 'useSnackbar', 'useSpring', 'useWaveKit']))
    expect(new Set(names).size).toBe(names.length)
    expect(planWaveKit({ composables: false }, meta).imports).toEqual([])
    expect(planWaveKit({ css: false }, meta).css).toEqual([])
  })
  it('generates a build-time theme when preset/seeds/roundness/fonts are set', () => {
    const plan = planWaveKit({ preset: 'forest', seeds: { primary: '#0e7490' }, roundness: 0 }, meta)
    expect(plan.themeCss).toContain(themeToCss({ seeds: { primary: '#0e7490', secondary: '#57534e', tertiary: '#b45309' }, roundness: 0, motion: 'expressive', fonts: undefined }))
    expect(plan.themeCss).toContain('--wk-radius-md: 0px')
    expect(planWaveKit({ roundness: 2 }, meta).themeCss).toContain('--wk-radius-md: 24px')
  })
  it('plugin: cookie-backed SSR colour mode on <html>, options inlined', () => {
    const src = pluginSource({ ...defaults, theme: 'dark', motion: 'standard', colorModeCookie: 'my-mode' })
    expect(src).toContain('"theme":"dark"')
    expect(src).toContain('"motion":"standard"')
    expect(src).toContain('"cookie":"my-mode"')
    expect(src).toContain("from '#imports'")
    expect(src).toContain("'data-wk-theme'")
    expect(src).toContain('nuxtApp.vueApp.use(wavekit)')
    expect(pluginSource({ ...defaults, colorModeCookie: false })).toContain('"cookie":false')
  })
  it('the generated plugin is valid JavaScript', async () => {
    const src = pluginSource(defaults)
    // strip the module syntax, then let the JS parser check the rest
    const body = src.replace(/^import .*$/gm, '').replace('export default ', 'return ')
    expect(() => new Function('defineNuxtPlugin', 'useCookie', 'useHead', 'computed', 'watch', 'createWaveKit', body)).not.toThrow()
  })
  it('the plugin behaves: stored cookie wins, auto stays implicit, changes persist', () => {
    const src = pluginSource(defaults)
    const body = src.replace(/^import .*$/gm, '').replace('export default ', 'return ')
    const cookie = { value: 'dark' as string | undefined }
    const heads: Array<Record<string, { value: unknown }>> = []
    const watchers: Array<[() => unknown, (v: unknown) => void]> = []
    const config = { theme: '', motion: '' }
    const factory = new Function('defineNuxtPlugin', 'useCookie', 'useHead', 'computed', 'watch', 'createWaveKit', body)
    const plugin = factory(
      (p: unknown) => p,
      () => cookie,
      (h: { htmlAttrs: Record<string, { value: unknown }> }) => heads.push(h.htmlAttrs),
      (fn: () => unknown) => ({ get value() { return fn() } }),
      (src: () => unknown, cb: (v: unknown) => void) => watchers.push([src, cb]),
      (opts: { theme: string; motion: string }) => {
        Object.assign(config, opts)
        return { config, install() {} }
      },
    ) as { setup: (app: { vueApp: { use: (p: unknown) => void } }) => { provide: Record<string, unknown> } }
    const use = vi.fn()
    const res = plugin.setup({ vueApp: { use } })
    expect(use).toHaveBeenCalledOnce()
    expect(config.theme).toBe('dark')
    expect(heads[0]!['data-wk-theme']!.value).toBe('dark')
    config.theme = 'auto'
    expect(heads[0]!['data-wk-theme']!.value).toBeUndefined()
    watchers[0]![1]('light')
    expect(cookie.value).toBe('light')
    expect(res.provide.wavekitConfig).toBe(config)
    cookie.value = 'purple' // tampered cookie → ignored
    plugin.setup({ vueApp: { use } })
    expect(config.theme).toBe('auto')
  })
})

describe('module setup (kit mocked)', () => {
  beforeEach(() => Object.values(kit).forEach((f) => f.mockClear()))
  const run = async (options: Record<string, unknown>) => {
    const mod = (await import('../src/module.ts')).default as unknown as {
      meta: { name: string; configKey: string }
      defaults: Record<string, unknown>
      setup: (o: unknown, nuxt: unknown) => void
    }
    const nuxt = { options: { rootDir: fileURLToPath(new URL('..', import.meta.url)), css: ['~/assets/app.css'] } }
    mod.setup({ ...mod.defaults, ...options }, nuxt)
    return { mod, nuxt }
  }
  it('declares meta and defaults', async () => {
    const { mod } = await run({})
    expect(mod.meta).toMatchObject({ name: '@wavekit/nuxt', configKey: 'wavekit' })
    expect(mod.defaults).toEqual(defaults)
  })
  it('registers components, imports, css (before app css) and the plugin', async () => {
    const { nuxt } = await run({})
    expect(kit.addComponent).toHaveBeenCalledTimes(meta.components.length)
    expect(kit.addImports).toHaveBeenCalledOnce()
    expect(nuxt.options.css).toEqual(['@wavekit/vue/styles.css', '~/assets/app.css'])
    expect(kit.addPluginTemplate).toHaveBeenCalledWith(expect.objectContaining({ filename: 'wavekit/plugin.mjs' }))
    expect(kit.addTemplate).not.toHaveBeenCalled()
  })
  it('inserts the generated theme right after the base styles', async () => {
    const { nuxt } = await run({ preset: 'sunset', components: ['WButton', 'Bogus'] })
    expect(nuxt.options.css).toEqual(['@wavekit/vue/styles.css', '/app/.nuxt/wavekit/theme.css', '~/assets/app.css'])
    const tpl = kit.addTemplate.mock.calls[0]![0] as unknown as { getContents: () => string }
    expect(tpl.getContents()).toContain('--wk-color-primary')
    expect(kit.warn).toHaveBeenCalledWith(expect.stringContaining('Bogus'))
    expect(kit.addComponent).toHaveBeenCalledTimes(1)
  })
})
