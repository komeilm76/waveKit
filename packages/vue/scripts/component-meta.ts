/**
 * Extract the public API of every exported component (props, events, slots, exposed) with
 * vue-component-meta (the Vue language tools' type checker) plus the leading JSDoc block of
 * each SFC as its description. Pure function so tests and the generator share it.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createChecker, type PropertyMetaSchema } from 'vue-component-meta'

export interface PropMeta { name: string; type: string; required: boolean; default?: string; description: string }
export interface EventMeta { name: string; type: string; description: string }
export interface SlotMeta { name: string; type: string; description: string }
export interface ComponentMeta {
  name: string
  file: string
  description: string
  props: PropMeta[]
  events: EventMeta[]
  slots: SlotMeta[]
  exposed: string[]
}
export interface ExportMeta { name: string; description: string }
export interface WaveKitMeta {
  $comment: string
  package: string
  version: string
  components: ComponentMeta[]
  composables: ExportMeta[]
  directives: ExportMeta[]
}

const root = path.resolve(import.meta.dirname, '..')

/** `export { default as WButton } from './components/WButton/WButton.vue'` → [name, file]. */
export function exportedComponents(indexSource: string): Array<[string, string]> {
  return [...indexSource.matchAll(/export \{ default as (W\w+)(?:, [^}]*)? \} from '\.\/(components\/[^']+\.vue)'/g)].map((m) => [m[1]!, m[2]!])
}

/**
 * The component's doc block: the first JSDoc comment in any <script> block that starts with
 * the component name (imports may precede it); otherwise the first JSDoc comment.
 */
export function leadingDoc(source: string, name?: string): string {
  const scripts = [...source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).join('\n')
  const blocks = [...scripts.matchAll(/\/\*\*((?:(?!\*\/)[\s\S])*)\*\//g)].map((m) => docText(m[0]))
  return (name && blocks.find((b) => b.startsWith(name))) || blocks[0] || ''
}

/** Expand alias types (`ButtonVariant | undefined`) into their literal unions using the schema. */
function expandType(type: string, schema: PropertyMetaSchema): string {
  if (typeof schema === 'object' && schema.kind === 'enum' && Array.isArray(schema.schema)) {
    let parts = schema.schema.map((s) => (typeof s === 'string' ? s : s.type)).filter((s) => s !== 'undefined')
    if (parts.includes('false') && parts.includes('true')) parts = [...parts.filter((p) => p !== 'false' && p !== 'true'), 'boolean']
    if (parts.every((p) => p.length < 60)) return parts.join(' | ')
  }
  return type.replace(/ \| undefined$/, '')
}

/** Keys of `defineExpose({ a, b: c, d })` in an SFC (shorthand and `key: value` entries). */
function declaredExposes(source: string): Set<string> {
  const body = /defineExpose\(\{([\s\S]*?)\}\)/.exec(source)?.[1] ?? ''
  return new Set([...body.matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*(?=[:,]|$)/g)].map((m) => m[1]!))
}

export function collectMeta(): WaveKitMeta {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { name: string; version: string }
  const index = readFileSync(path.join(root, 'src/index.ts'), 'utf8')
  const checker = createChecker(path.join(root, 'tsconfig.json'), {
    forceUseTs: true,
    printer: { newLine: 1 },
    // expand aliases (ButtonVariant → 'filled' | 'tonal' …) but don't walk DOM/Vue types
    schema: { ignore: ['HTMLElement', 'Element', 'Event', 'MouseEvent', 'KeyboardEvent', 'PointerEvent', 'File', 'Date', 'VNode', 'Component'] },
  })
  const components: ComponentMeta[] = exportedComponents(index).map(([name, rel]) => {
    const file = path.join(root, 'src', rel)
    const meta = checker.getComponentMeta(file)
    const source = readFileSync(file, 'utf8')
    return {
      name,
      file: `src/${rel}`,
      description: leadingDoc(source, name),
      props: meta.props
        .filter((p) => !p.global)
        .map((p) => ({
          name: p.name,
          type: expandType(p.type, p.schema),
          required: p.required,
          ...(p.default !== undefined ? { default: p.default } : {}),
          description: p.description,
        })),
      events: meta.events.map((e) => ({ name: e.name, type: e.type, description: e.description })),
      slots: meta.slots.map((s) => ({ name: s.name, type: s.type, description: s.description })),
      // vue-component-meta drops an exposed name that is also a prop (WPopover exposes `anchor`,
      // the resolved anchor element), so the SFC's own defineExpose keys are merged back in.
      exposed: [
        ...new Set([
          ...meta.exposed.filter((e) => !e.name.startsWith('$') && !meta.props.some((p) => p.name === e.name)).map((e) => e.name),
          ...declaredExposes(source),
        ]),
      ],
    }
  })

  const composablesIndex = readFileSync(path.join(root, 'src/composables/index.ts'), 'utf8')
  const composables: ExportMeta[] = []
  for (const m of composablesIndex.matchAll(/from '\.\/(use\w+)\.ts'/g)) {
    const src = readFileSync(path.join(root, 'src/composables', `${m[1]}.ts`), 'utf8')
    const fileDoc = /\/\*\*(?:(?!\*\/)[\s\S])*\*\//.exec(src)?.[0] ?? ''
    for (const fn of src.matchAll(/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?export function (use\w+)/g)) {
      // doc directly above the function, else the file's leading doc block
      composables.push({ name: fn[2]!, description: docText(fn[1] ?? fileDoc) })
    }
  }
  // Every directive in the registry (directives/index.ts), documented by the JSDoc right above its
  // `export const vName` (the first comment in a file can belong to an options interface).
  const directivesIndex = readFileSync(path.join(root, 'src/directives/index.ts'), 'utf8')
  const directives: ExportMeta[] = [...directivesIndex.matchAll(/import \{ v\w+ \} from '\.\/([\w-]+)\.ts'/g)].map((m) => {
    const src = readFileSync(path.join(root, 'src/directives', `${m[1]}.ts`), 'utf8')
    const doc = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*export const v\w+/.exec(src)?.[1] ?? ''
    return { name: `v-${m[1]}`, description: docText(doc) }
  })

  return {
    $comment: 'GENERATED by `npm run meta -w @wavekit/vue` (scripts/generate-meta.ts). Do not edit.',
    package: pkg.name,
    version: pkg.version,
    components,
    composables: composables.sort((a, b) => a.name.localeCompare(b.name)),
    directives,
  }
}

function docText(block: string): string {
  return block
    .replace(/^\/\*\*|\*\/$/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*\* ?/, ''))
    .join('\n')
    .trim()
}
