import {
  auditContrast,
  defaultSeeds,
  getPreset,
  resolveThemeOptions,
  themePresets,
  type ThemeOptions,
  type ThemeSeeds,
} from '@wavekit/core'
import { renderTheme, type ThemeFormat } from '../commands/theme.ts'
import { setupGuide } from '../commands/init.ts'
import { componentMarkdown, findComponent, summary, type WaveKitMeta } from '../meta.ts'
import { normalizeHex, SEED_FLAGS } from '../options.ts'

export interface ToolContext {
  meta: () => Promise<WaveKitMeta | null>
}

interface Tool {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: { readOnlyHint: true; idempotentHint: true; openWorldHint: false }
}

const ro = { readOnlyHint: true, idempotentHint: true, openWorldHint: false } as const

const themeProps = {
  preset: { type: 'string', enum: themePresets.map((p) => p.id), description: 'Start from a built-in preset.' },
  seeds: {
    type: 'object',
    description: 'Seed colours as hex (#rrggbb). Full tonal palettes and light/dark roles are generated from these.',
    properties: Object.fromEntries(SEED_FLAGS.map((s) => [s, { type: 'string', pattern: '^#?[0-9a-fA-F]{6}$' }])),
    additionalProperties: false,
  },
  roundness: { type: 'number', minimum: 0, maximum: 2, description: 'Corner scale: 0 sharp, 1 default, 2 extra round.' },
  motion: { type: 'string', enum: ['expressive', 'standard'] },
} as const

export const TOOLS: Tool[] = [
  {
    name: 'list_components',
    title: 'List WaveKit components',
    description: 'List every WaveKit Vue component with a one-line summary. Optionally filter by a search query (matches names and descriptions).',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'e.g. "date", "navigation", "glass"' } }, additionalProperties: false },
    annotations: ro,
  },
  {
    name: 'get_component',
    title: 'Get component API',
    description: 'Full API reference for one component: description, props (types and defaults), events, slots, exposed methods and a usage example. Accepts "WButton", "button" or "w-button".',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false },
    annotations: ro,
  },
  {
    name: 'list_composables',
    title: 'List composables and directives',
    description: 'List WaveKit Vue composables (useForm, useSpring, useFloating…) and directives (v-ripple, v-motion, v-reveal) with their documentation.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: ro,
  },
  {
    name: 'list_theme_presets',
    title: 'List theme presets',
    description: 'Built-in theme presets (seed colours, roundness, motion scheme). All pass WCAG 2.2 AA in light and dark mode.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: ro,
  },
  {
    name: 'generate_theme',
    title: 'Generate a theme',
    description: 'Generate a WaveKit theme from a preset and/or seed colours. Formats: "css" (custom properties for light/dark/motion; load after the WaveKit stylesheet), "dtcg" (W3C Design Tokens 2025.10, one mode), "figma" (Figma Variables REST API POST body), "json" (theme options for WThemeProvider / createWaveKit).',
    inputSchema: {
      type: 'object',
      properties: { ...themeProps, format: { type: 'string', enum: ['css', 'dtcg', 'figma', 'json'], default: 'css' }, mode: { type: 'string', enum: ['light', 'dark'], default: 'light', description: 'dtcg only' } },
      additionalProperties: false,
    },
    annotations: ro,
  },
  {
    name: 'audit_theme_contrast',
    title: 'Audit theme contrast',
    description: 'Check every foreground/background colour-role pair of a theme against WCAG 2.2 AA (4.5:1 text, 3:1 UI) in light and dark mode.',
    inputSchema: { type: 'object', properties: { preset: themeProps.preset, seeds: themeProps.seeds }, additionalProperties: false },
    annotations: ro,
  },
  {
    name: 'get_setup_guide',
    title: 'Get setup guide',
    description: 'Installation and setup steps for a Vue (Vite) or Nuxt project.',
    inputSchema: { type: 'object', properties: { framework: { type: 'string', enum: ['vue', 'nuxt'], default: 'vue' } }, additionalProperties: false },
    annotations: ro,
  },
]

function themeFromArgs(args: Record<string, unknown>): ThemeOptions {
  const preset = args.preset as string | undefined
  if (preset !== undefined && (typeof preset !== 'string' || !getPreset(preset))) {
    throw new Error(`Unknown preset "${String(preset)}". Available: ${themePresets.map((p) => p.id).join(', ')}`)
  }
  const seeds: Partial<ThemeSeeds> = {}
  if (args.seeds !== undefined) {
    if (!args.seeds || typeof args.seeds !== 'object') throw new Error('seeds must be an object of hex colours')
    for (const [k, v] of Object.entries(args.seeds as Record<string, unknown>)) {
      if (!(SEED_FLAGS as readonly string[]).includes(k)) throw new Error(`Unknown seed "${k}". Seeds: ${SEED_FLAGS.join(', ')}`)
      seeds[k as keyof ThemeSeeds] = normalizeHex(String(v), `seeds.${k}`)
    }
  }
  const opts: ThemeOptions = { seeds }
  if (args.roundness !== undefined) {
    const r = Number(args.roundness)
    if (!Number.isFinite(r) || r < 0 || r > 2) throw new Error('roundness must be between 0 and 2')
    opts.roundness = r
  }
  if (args.motion !== undefined) {
    if (args.motion !== 'expressive' && args.motion !== 'standard') throw new Error('motion must be "expressive" or "standard"')
    opts.motion = args.motion
  }
  return resolveThemeOptions(preset, opts)
}

async function requireMeta(ctx: ToolContext): Promise<WaveKitMeta> {
  const meta = await ctx.meta()
  if (!meta) throw new Error('Component metadata not found. Install @wavekit/vue in this project (npm i @wavekit/vue).')
  return meta
}

export async function callTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  switch (name) {
    case 'list_components': {
      const meta = await requireMeta(ctx)
      const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''
      const list = meta.components.filter((c) => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
      if (!list.length) return `No components match "${q}". Call list_components without a query to see all ${meta.components.length}.`
      return [`${list.length} WaveKit component(s) (${meta.package}@${meta.version}):`, '', ...list.map((c) => `- ${c.name}: ${summary(c.description)}`)].join('\n')
    }
    case 'get_component': {
      const meta = await requireMeta(ctx)
      const c = typeof args.name === 'string' ? findComponent(meta, args.name) : undefined
      if (!c) {
        const q = String(args.name ?? '').toLowerCase().replace(/^w/, '')
        const close = meta.components.filter((x) => x.name.toLowerCase().includes(q.slice(0, 4))).map((x) => x.name)
        throw new Error(`No component named "${String(args.name)}".${close.length ? ` Did you mean: ${close.join(', ')}?` : ''} Use list_components.`)
      }
      return componentMarkdown(c)
    }
    case 'list_composables': {
      const meta = await requireMeta(ctx)
      return ['# Composables', '', ...meta.composables.map((x) => `## ${x.name}\n\n${x.description}\n`), '# Directives', '', ...meta.directives.map((x) => `## ${x.name}\n\n${x.description}\n`)].join('\n')
    }
    case 'list_theme_presets':
      return themePresets.map((p) => `- ${p.id} (${p.name}): ${p.description} Seeds: ${JSON.stringify(p.options.seeds)}; roundness ${p.options.roundness ?? 1}; motion ${p.options.motion ?? 'expressive'}.`).join('\n')
    case 'generate_theme': {
      const format = (args.format ?? 'css') as ThemeFormat
      if (!['css', 'dtcg', 'figma', 'json'].includes(format)) throw new Error('format must be css, dtcg, figma or json')
      const mode = args.mode === 'dark' ? 'dark' : 'light'
      return renderTheme(themeFromArgs(args), format, { mode })
    }
    case 'audit_theme_contrast': {
      const opts = themeFromArgs(args)
      const seeds = { ...defaultSeeds, ...opts.seeds }
      const lines: string[] = []
      let failures = 0
      for (const mode of ['light', 'dark'] as const) {
        const checks = auditContrast(seeds, mode)
        const failed = checks.filter((c) => !c.pass)
        failures += failed.length
        lines.push(`## ${mode} mode: ${checks.length - failed.length}/${checks.length} pass`)
        for (const c of failed.length ? failed : checks.slice().sort((a, b) => a.ratio - b.ratio).slice(0, 3)) {
          lines.push(`- ${c.pass ? 'PASS' : 'FAIL'} ${c.foreground} on ${c.background}: ${c.ratio}:1 (needs ${c.required}:1)`)
        }
      }
      return [`# Contrast audit: ${failures ? `${failures} failure(s)` : 'all pairs pass WCAG 2.2 AA'}`, '', ...lines].join('\n')
    }
    case 'get_setup_guide': {
      const fw = args.framework === 'nuxt' ? 'nuxt' : 'vue'
      return `# WaveKit setup (${fw})\n\nOptional first step: \`npx @wavekit/cli init --framework ${fw}\` creates a theme file.\n\n\`\`\`\n${setupGuide(fw, fw === 'nuxt' ? 'assets/css/wavekit-theme.css' : 'src/styles/wavekit-theme.css')}\n\`\`\``
    }
  }
  throw new Error(`Unknown tool ${name}`)
}
