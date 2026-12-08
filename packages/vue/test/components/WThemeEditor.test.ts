import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createColorScheme, decodeTheme, defaultSeeds, encodeTheme, getPreset, type ThemeOptions } from '@wavekit/core'
import WThemeEditor from '../../src/components/WThemeEditor/WThemeEditor.vue'
import WThemeProvider from '../../src/components/WThemeProvider/WThemeProvider.vue'
import WDialog from '../../src/components/WDialog/WDialog.vue'

const wrappers: VueWrapper[] = []
function setup(props: Record<string, unknown> = {}) {
  let model: ThemeOptions = (props.modelValue as ThemeOptions) ?? {}
  let w: VueWrapper | undefined
  w = mount(WThemeEditor, {
    // a controlled parent: write the update back into the prop (may fire during mount, before `w` exists)
    props: { modelValue: model, 'onUpdate:modelValue': (v: ThemeOptions) => { model = v; void w?.setProps({ modelValue: v }) }, ...props },
    attachTo: document.body,
  })
  void w.setProps({ modelValue: model })
  wrappers.push(w)
  return { w: w as VueWrapper, model: () => model }
}
afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount())
  history.replaceState(null, '', '/')
})

const preview = (w: VueWrapper) => w.get('[data-testid="theme-preview"]')

describe('WThemeEditor', () => {
  it('renders a labelled region with the audit badge and the default preview', () => {
    const { w } = setup()
    const region = w.get('section.wk-theme-editor')
    expect(document.getElementById(region.attributes('aria-labelledby')!)!.textContent).toBe('Theme editor')
    expect(w.text()).toMatch(/AA ✓ \d+\/\d+/)
    expect(preview(w).attributes('data-wk-theme')).toBe('light')
    expect(preview(w).attributes('style')).toContain(`--wk-color-primary: ${createColorScheme(defaultSeeds, 'light').primary}`)
  })

  it('applies a preset (seeds + roundness + motion) through v-model', async () => {
    const { w, model } = setup()
    const chip = w.findAll('.wk-chip__action').find((c) => c.text().includes('Sunset'))!
    await chip.trigger('click')
    expect(model()).toEqual({ ...getPreset('sunset')!.options, fonts: undefined })
    await nextTick()
    expect(preview(w).attributes('style')).toContain('--wk-radius-md: 18px')
    expect(preview(w).attributes('data-wk-motion')).toBe('expressive')
  })

  it('edits a seed from the colour picker and from the hex field (with validation)', async () => {
    const { w, model } = setup()
    await w.get('input[type="color"][data-seed="primary"]').setValue('#0e7490')
    expect(model().seeds?.primary).toBe('#0e7490')
    const hex = w.get('input[data-seed-hex="secondary"]') // WTextField forwards attrs to its <input>
    await hex.setValue('nope')
    await hex.trigger('blur')
    expect(w.text()).toContain('Use a 6-digit hex colour')
    expect(model().seeds?.secondary).toBeUndefined()
    await hex.setValue('#AABBCC')
    await hex.trigger('keydown', { key: 'Enter' })
    expect(model().seeds?.secondary).toBe('#aabbcc')
    expect(w.text()).not.toContain('Use a 6-digit hex colour')
  })

  it('shows status seeds on demand', async () => {
    const { w } = setup()
    expect(w.find('[data-seed="error"]').exists()).toBe(false)
    const toggle = w.findAll('button').find((b) => b.text().startsWith('Status colours'))!
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(w.find('[data-seed="error"]').exists()).toBe(true)
  })

  it('roundness slider and motion scheme update the model', async () => {
    const { w, model } = setup()
    const slider = w.get('.wk-theme-editor__shape [role="slider"]')
    await slider.trigger('keydown', { key: 'End' })
    expect(model().roundness).toBe(2)
    expect(slider.attributes('aria-valuetext')).toBe('2.00×')
    const standard = w.findAll('button').find((b) => b.text() === 'Standard')!
    await standard.trigger('click')
    expect(model().motion).toBe('standard')
    await nextTick()
    expect(preview(w).attributes('data-wk-motion')).toBe('standard')
  })

  it('previews dark mode without changing the theme', async () => {
    const { w, model } = setup()
    await w.findAll('button').find((b) => b.text() === 'Dark')!.trigger('click')
    expect(preview(w).attributes('data-wk-theme')).toBe('dark')
    expect(preview(w).attributes('style')).toContain(`--wk-color-surface: ${createColorScheme(defaultSeeds, 'dark').surface}`)
    expect(model()).toEqual({})
  })

  it('exports CSS / DTCG / Figma / CLI / share, generating only the visible format', async () => {
    const { w } = setup({ modelValue: { seeds: { primary: '#e11d48' } } })
    const code = () => w.get('.wk-theme-editor__code').text()
    expect(code()).toContain('--wk-color-primary')
    const tab = (label: string) => w.findAll('[role="tab"]').find((t) => t.text() === label)!.trigger('click')
    await tab('Tokens')
    expect(JSON.parse(code()).color.$type).toBe('color')
    expect(w.text()).toContain('wavekit.light.tokens.json')
    await tab('Figma')
    expect(JSON.parse(code()).variableCollections).toHaveLength(3)
    await tab('CLI / Nuxt')
    const share = encodeTheme({ seeds: { primary: '#e11d48' } })
    expect(code()).toContain(`npx @wavekit/cli theme --share ${share}`)
    expect(code()).toContain(`"seeds":{"primary":"#e11d48"}`)
    await tab('Share')
    expect(code()).toContain(`?theme=${share}`)
    expect(w.text()).not.toContain('Download')
  })

  it('copies to the clipboard and announces it politely', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const { w } = setup()
    await w.findAll('button').find((b) => b.text() === 'Copy CSS')!.trigger('click')
    await nextTick()
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('--wk-color-primary'))
    expect(w.get('[role="status"]').text()).toBe('CSS copied to the clipboard')
    expect(w.emitted('copy')![0]![0]).toBe('css')
    writeText.mockRejectedValueOnce(new Error('denied'))
    await w.findAll('button').find((b) => b.text() === 'Copy CSS')!.trigger('click')
    await nextTick()
    await nextTick()
    expect(w.get('[role="status"]').text()).toContain('Copy failed')
  })

  it('downloads a file via an object URL', async () => {
    const create = vi.fn(() => 'blob:x')
    const revoke = vi.fn()
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { w } = setup()
    await w.findAll('button').find((b) => b.text().startsWith('Download'))!.trigger('click')
    expect(create).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(w.get('[role="status"]').text()).toBe('Downloaded wavekit-theme.css')
    click.mockRestore()
  })

  it('syncUrl: reads a valid ?theme= code on mount and writes changes back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    history.replaceState(null, '', `/?theme=${encodeTheme({ seeds: { primary: '#15803d' }, roundness: 0.5 })}`)
    const { w, model } = setup({ syncUrl: true })
    expect(model()).toEqual({ seeds: { primary: '#15803d' }, roundness: 0.5 })
    await nextTick() // let the test's controlled parent apply the mount-time update
    await w.get('input[type="color"][data-seed="tertiary"]').setValue('#b45309')
    vi.advanceTimersByTime(300)
    expect(decodeTheme(new URLSearchParams(location.search).get('theme')!)).toEqual({ seeds: { primary: '#15803d', tertiary: '#b45309' }, roundness: 0.5 })
    vi.useRealTimers()
  })

  it('syncUrl ignores a malformed code', () => {
    history.replaceState(null, '', '/?theme=%3Cscript%3E')
    const { model } = setup({ syncUrl: true })
    expect(model()).toEqual({})
  })
})

describe('WThemeProvider presets / roundness / fonts', () => {
  it('preset sets seeds, radius and motion; props override it', async () => {
    const w = mount(WThemeProvider, { props: { preset: 'graphite', theme: 'light' } })
    const style = w.attributes('style')!
    expect(style).toContain(`--wk-color-primary: ${createColorScheme({ ...defaultSeeds, ...getPreset('graphite')!.options.seeds }, 'light').primary}`)
    expect(style).toContain('--wk-radius-md: 5px')
    expect(w.attributes('data-wk-motion')).toBe('standard')
    await w.setProps({ roundness: 2, motion: 'expressive' })
    expect(w.attributes('style')).toContain('--wk-radius-md: 24px')
    expect(w.attributes('data-wk-motion')).toBe('expressive')
  })
  it('fonts become --wk-font-* variables; nothing extra is emitted without overrides', () => {
    const w = mount(WThemeProvider, { props: { fonts: { sans: 'Vazirmatn, sans-serif' } } })
    expect(w.attributes('style')).toContain('--wk-font-sans: Vazirmatn, sans-serif')
    expect(mount(WThemeProvider).attributes('style')).toBeUndefined()
  })
  it('unknown presets are ignored', () => {
    const w = mount(WThemeProvider, { props: { preset: 'nope' } })
    expect(w.attributes('style')).toBeUndefined()
  })
  it('teleported surfaces inherit roundness and fonts', async () => {
    const w = mount(
      {
        components: { WThemeProvider, WDialog },
        template: `<WThemeProvider :roundness="0" :fonts="{ sans: 'Mono X' }" theme="light"><WDialog :open="true" title="T">Body</WDialog></WThemeProvider>`,
      },
      { attachTo: document.body },
    )
    await nextTick()
    const dialog = document.querySelector<HTMLElement>('.wk-dialog')!
    expect(dialog.getAttribute('style')).toContain('--wk-radius-md: 0px')
    expect(dialog.getAttribute('style')).toContain('--wk-font-sans: Mono X')
    w.unmount()
  })
})
