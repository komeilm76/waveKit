import path from 'node:path'
import { parseArgs } from 'node:util'
import { getPreset, themePresets } from '@wavekit/core'
import { CliError, paint, type Io } from '../io.ts'
import { CONFIG_FILE, themeOptionsFrom, type WaveKitConfig } from '../options.ts'
import { renderTheme } from './theme.ts'

export type Framework = 'vue' | 'nuxt'

/** Guess the framework from the project's package.json. */
export async function detectFramework(io: Io): Promise<Framework> {
  const pkgPath = path.join(io.cwd, 'package.json')
  if (!(await io.exists(pkgPath))) return 'vue'
  try {
    const pkg = JSON.parse(await io.readFile(pkgPath)) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    return 'nuxt' in deps ? 'nuxt' : 'vue'
  } catch {
    return 'vue'
  }
}

export function setupGuide(framework: Framework, cssPath: string): string {
  if (framework === 'nuxt') {
    return [
      'npm i @wavekit/vue @wavekit/nuxt',
      '',
      '// nuxt.config.ts',
      'export default defineNuxtConfig({',
      "  modules: ['@wavekit/nuxt'],",
      `  css: ['~/${cssPath.replace(/^\.?\/?/, '')}'],`,
      "  wavekit: { theme: 'auto', motion: 'expressive' },",
      '})',
      '',
      '<!-- any component: everything is auto-imported -->',
      '<WButton @click="go">Continue</WButton>',
    ].join('\n')
  }
  return [
    'npm i @wavekit/vue',
    '',
    '// main.ts',
    "import { createApp } from 'vue'",
    "import { createWaveKit } from '@wavekit/vue'",
    "import '@wavekit/vue/styles.css'",
    `import './${path.posix.relative('src', cssPath.replace(/\\/g, '/'))}'`,
    "import App from './App.vue'",
    '',
    "createApp(App).use(createWaveKit({ theme: 'auto', motion: 'expressive' })).mount('#app')",
    '',
    '<!-- App.vue -->',
    '<script setup lang="ts">',
    "import { WButton } from '@wavekit/vue'",
    '</script>',
    '<template><WButton @click="go">Continue</WButton></template>',
  ].join('\n')
}

/**
 * Create wavekit.config.json + the theme CSS file and print setup steps. Never overwrites
 * existing files unless --force.
 */
export async function initCommand(argv: string[], io: Io): Promise<number> {
  const { values } = parseArgs({
    args: argv,
    options: {
      preset: { type: 'string', short: 'p', default: 'wave' },
      primary: { type: 'string' },
      framework: { type: 'string' },
      css: { type: 'string' },
      force: { type: 'boolean' },
    },
    strict: true,
  })
  if (!getPreset(values.preset)) throw new CliError(`Unknown preset "${values.preset}". Available: ${themePresets.map((p) => p.id).join(', ')}`)
  if (values.framework && values.framework !== 'vue' && values.framework !== 'nuxt') throw new CliError('--framework must be "vue" or "nuxt"')
  const framework = (values.framework as Framework | undefined) ?? (await detectFramework(io))
  const cssPath = values.css ?? (framework === 'nuxt' ? 'assets/css/wavekit-theme.css' : 'src/styles/wavekit-theme.css')
  const c = paint(io)

  const configPath = path.join(io.cwd, CONFIG_FILE)
  const cssFile = path.resolve(io.cwd, cssPath)
  if (!values.force) {
    for (const f of [configPath, cssFile]) {
      if (await io.exists(f)) throw new CliError(`${path.relative(io.cwd, f)} already exists (use --force to overwrite)`)
    }
  }
  const config: WaveKitConfig = {
    preset: values.preset,
    ...(values.primary ? { seeds: { primary: values.primary } } : {}),
    output: { css: cssPath },
  }
  // validate through the same path `wavekit theme` uses (hex check etc.), without reading a config
  const { options } = await themeOptionsFrom({ preset: values.preset, primary: values.primary, config: undefined }, { ...io, exists: async () => false })
  await io.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`)
  await io.writeFile(cssFile, renderTheme(options, 'css'))
  io.out(`${c.green('✔')} created ${CONFIG_FILE}`)
  io.out(`${c.green('✔')} created ${path.relative(io.cwd, cssFile)} ${c.dim(`(preset "${values.preset}")`)}`)
  io.out(`\n${c.bold(`Next steps (${framework}):`)}\n\n${setupGuide(framework, cssPath)}\n`)
  io.out(c.dim('Change the theme later with `wavekit theme --primary #0e7490` (writes the CSS above), check it with `wavekit audit`.'))
  return 0
}
