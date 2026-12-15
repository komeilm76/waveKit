/**
 * Input/output contracts between components.
 *
 * Vue never complains when a parent passes a prop the child doesn't declare, listens to an event the
 * child never emits, or fills a slot the child doesn't have: the first two silently become DOM
 * attributes/listeners, the last is dropped. This test parses **every SFC template and every story
 * template** with Vue's own compiler and checks each `<W…>` usage against the child's real runtime
 * `props`/`emits`, the slots in `component-meta.json`, and the literal values of union-typed props.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parse as parseSfc } from '@vue/compiler-sfc'
import { parse as parseTemplate, NodeTypes, type ElementNode, type RootNode, type TemplateChildNode } from '@vue/compiler-dom'
import { camelize, capitalize, hyphenate } from '@vue/shared'
import { describe, expect, it } from 'vitest'
import type { Component } from 'vue'
import * as W from '../src/index.ts'
import WClockDial from '../src/components/WTimePicker/WClockDial.vue'
import WNavCore from '../src/components/WNavigation/WNavCore.vue'
import WTimePanel from '../src/components/WTimePicker/WTimePanel.vue'
import NumberFlowDigit from '../src/components/WNumberFlow/NumberFlowDigit.vue'
import WSearchList from '../src/components/WSearch/WSearchList.vue'
import meta from '../component-meta.json'

const SRC = join(__dirname, '../src')
const registry: Record<string, Component> = { ...(W as unknown as Record<string, Component>), WNavCore, WClockDial, WTimePanel, NumberFlowDigit, WSearchList }
const metaByName = new Map(meta.components.map((c) => [c.name, c]))

type Runtime = { props?: Record<string, unknown> | string[]; emits?: Record<string, unknown> | string[]; inheritAttrs?: boolean }
const keys = (x: Record<string, unknown> | string[] | undefined) => (Array.isArray(x) ? x : Object.keys(x ?? {}))

/** Attributes that legitimately fall through to the root element (or are Vue-reserved). */
const FALLTHROUGH = /^(class|style|key|ref|id|role|title|tabindex|dir|lang|hidden|inert|slot|is|aria-.+|data-.+|v-.+)$/
/** Native HTML attributes that components forward to their native element (link, input, button). */
const NATIVE_ATTRS = new Set(
  'target rel download hreflang referrerpolicy autofocus autocomplete autocapitalize autocorrect spellcheck inputmode enterkeyhint name type form formaction min max step pattern minlength maxlength readonly placeholder accept capture multiple size cols rows wrap value checked selected open loading decoding alt width height draggable translate contenteditable'.split(
    ' ',
  ),
)
/** Native DOM events (fall through as listeners when not declared as emits). */
const NATIVE_EVENTS = new Set(
  'click dblclick contextmenu keydown keyup keypress focus blur focusin focusout input change submit reset pointerdown pointerup pointermove pointerenter pointerleave pointercancel mousedown mouseup mouseenter mouseleave touchstart touchend touchmove wheel scroll dragstart dragend dragover drop animationend transitionend'.split(' '),
)

/** `"a" | "b" | undefined` → ['a','b']; null when the type is not a pure string-literal union. */
function literalUnion(type: string): string[] | null {
  const parts = type.split('|').map((p) => p.trim()).filter((p) => p !== 'undefined')
  if (!parts.length || !parts.every((p) => /^"[^"]*"$/.test(p))) return null
  return parts.map((p) => p.slice(1, -1))
}

const usages = { count: 0 }
/** Template-literal slot keys such as `cell-${string}` (component-meta.json cannot express them). */
function dynamicSlots(file: string): RegExp[] {
  const src = readFileSync(join(SRC, '..', file), 'utf8')
  return [...src.matchAll(/`([\w-]+)\$\{string\}`/g)].map((m) => new RegExp(`^${m[1]}.+$`))
}

interface Finding {
  where: string
  message: string
}

function check(ast: RootNode, where: string, findings: Finding[]) {
  const visit = (node: RootNode | TemplateChildNode) => {
    if (node.type === NodeTypes.ELEMENT) inspect(node)
    if ('children' in node && Array.isArray(node.children)) for (const c of node.children) visit(c as TemplateChildNode)
    if (node.type === NodeTypes.IF) for (const b of node.branches) b.children.forEach(visit)
    if (node.type === NodeTypes.FOR) node.children.forEach(visit)
  }
  const inspect = (el: ElementNode) => {
    const name = /^W[A-Z]/.test(el.tag) || el.tag === 'NumberFlowDigit' ? el.tag : /^w-/.test(el.tag) ? capitalize(camelize(el.tag)) : null
    if (!name) return
    const comp = registry[name] as Runtime | undefined
    const at = `${where}:${el.loc.start.line} <${el.tag}>`
    if (!comp) return findings.push({ where: at, message: `unknown component ${name}` }) as unknown as void
    const props = new Set(keys(comp.props))
    const emits = new Set(keys(comp.emits))
    usages.count++
    const info = metaByName.get(name)
    const propType = new Map((info?.props ?? []).map((p) => [p.name, p.type]))

    const checkProp = (raw: string, staticValue?: string) => {
      const cam = camelize(raw)
      if (props.has(cam)) {
        const union = staticValue !== undefined ? literalUnion(propType.get(cam) ?? '') : null
        if (union && !union.includes(staticValue!)) findings.push({ where: at, message: `${raw}="${staticValue}" is not one of ${union.join(' | ')}` })
        return
      }
      if (FALLTHROUGH.test(raw) || FALLTHROUGH.test(hyphenate(raw)) || NATIVE_ATTRS.has(raw.toLowerCase())) return
      findings.push({ where: at, message: `prop "${raw}" is not declared by ${name}` })
    }
    const checkEvent = (raw: string) => {
      const evs = [raw, camelize(raw), hyphenate(raw)]
      if (evs.some((e) => emits.has(e))) return
      if (NATIVE_EVENTS.has(raw.toLowerCase())) return
      findings.push({ where: at, message: `event "${raw}" is never emitted by ${name}` })
    }

    for (const p of el.props) {
      if (p.type === NodeTypes.ATTRIBUTE) checkProp(p.name, p.value?.content ?? '')
      else if (p.type === NodeTypes.DIRECTIVE) {
        const arg = p.arg && p.arg.type === NodeTypes.SIMPLE_EXPRESSION && p.arg.isStatic ? p.arg.content : null
        if (p.name === 'bind' && arg) checkProp(arg)
        else if (p.name === 'on' && arg) checkEvent(arg)
        else if (p.name === 'model') {
          const model = arg ?? 'modelValue'
          checkProp(model)
          checkEvent(`update:${model}`)
        }
      }
    }
    // Named slots filled through <template #name>.
    if (info) {
      const slots = new Set(info.slots.map((s) => s.name))
      const dynamic = dynamicSlots(info.file)
      for (const child of el.children) {
        if (child.type !== NodeTypes.ELEMENT || child.tag !== 'template') continue
        const slot = child.props.find((p) => p.type === NodeTypes.DIRECTIVE && p.name === 'slot')
        if (!slot || slot.type !== NodeTypes.DIRECTIVE) continue
        const sname = slot.arg && slot.arg.type === NodeTypes.SIMPLE_EXPRESSION && slot.arg.isStatic ? slot.arg.content : null
        if (sname && !slots.has(sname) && !dynamic.some((re) => re.test(sname))) findings.push({ where: at, message: `slot "#${sname}" does not exist on ${name} (has: ${[...slots].join(', ') || 'none'})` })
      }
    }
  }
  visit(ast)
}

function files(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name), ext) : d.name.endsWith(ext) ? [join(dir, d.name)] : []))
}

/** Story templates: every `template: \`…\`` literal (no `${}` interpolation inside). */
function storyTemplates(src: string): Array<{ line: number; html: string }> {
  const out: Array<{ line: number; html: string }> = []
  const re = /template:\s*`([\s\S]*?)`/g
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m[1]!.includes('${')) continue
    out.push({ line: src.slice(0, m.index).split('\n').length, html: m[1]! })
  }
  return out
}

describe('component contracts (props, events, slots, literal values)', () => {
  it('every <W…> used inside a component template matches the child contract', () => {
    const findings: Finding[] = []
    for (const file of files(join(SRC, 'components'), '.vue')) {
      const { descriptor } = parseSfc(readFileSync(file, 'utf8'), { filename: file })
      if (descriptor.template?.ast) check(descriptor.template.ast, relative(SRC, file), findings)
    }
    expect(usages.count).toBeGreaterThanOrEqual(70) // sanity: the walker sees every nested usage (70 at the time of writing)
    expect(findings).toEqual([])
  })

  it('every <W…> used in a story template matches the component contract', () => {
    const findings: Finding[] = []
    for (const file of files(join(SRC), '.stories.ts')) {
      const src = readFileSync(file, 'utf8')
      for (const t of storyTemplates(src)) {
        const ast = parseTemplate(t.html, { isCustomElement: () => false })
        const before = findings.length
        check(ast, relative(SRC, file), findings)
        for (const f of findings.slice(before)) f.where = f.where.replace(/:(\d+) /, (_, l) => `:${Number(l) + t.line - 1} `)
      }
    }
    expect(findings).toEqual([])
  })

  it('story args only use declared props or events (typos would silently become attributes)', async () => {
    const findings: Finding[] = []
    for (const file of files(join(SRC), '.stories.ts')) {
      const mod = (await import(/* @vite-ignore */ file)) as Record<string, { args?: Record<string, unknown> } | undefined> & {
        default: { component?: Runtime; args?: Record<string, unknown>; title?: string }
      }
      const comp = mod.default.component
      if (!comp) continue
      const props = new Set(keys(comp.props))
      const emits = new Set(keys(comp.emits).map((e) => `on${capitalize(camelize(e))}`))
      const all = [['meta', mod.default.args] as const, ...Object.entries(mod).filter(([k]) => k !== 'default').map(([k, s]) => [k, s?.args] as const)]
      for (const [story, args] of all) {
        for (const key of Object.keys(args ?? {})) {
          if (props.has(key) || emits.has(key) || FALLTHROUGH.test(key) || /^on[A-Z]/.test(key)) continue
          findings.push({ where: `${relative(SRC, file)} › ${story}`, message: `arg "${key}" is not a prop of ${mod.default.title}` })
        }
      }
    }
    expect(findings).toEqual([])
  })
})

describe('CSS ↔ component contract', () => {
  /** Recursively lists files under `dir` whose name matches `re`. */
  const files = (dir: string, re: RegExp): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = join(dir, d.name)
      return d.isDirectory() ? files(p, re) : re.test(d.name) ? [p] : []
    })

  it('every .wk-* class in the shared CSS is produced by some component (catches selector typos and dead CSS)', () => {
    const root = join(__dirname, '..', '..')
    const css = files(join(root, 'core/src/styles'), /\.css$/)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    const classes = new Set([...css.matchAll(/\.(wk-[\w-]+)/g)].map((m) => m[1]!))
    const src = [...files(join(root, 'vue/src'), /^(?!.*\.stories\.).*\.(vue|ts)$/), ...files(join(root, 'core/src'), /\.ts$/)]
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n')
    // Dynamic classes: `wk-button--${variant}` or 'wk-chip--' + kind.
    const prefixes = [...src.matchAll(/(wk-[\w-]*?)\$\{/g), ...src.matchAll(/'(wk-[\w-]+)'\s*\+/g)].map((m) => m[1]!)
    const unused = [...classes].filter(
      (c) => !new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(src) && !prefixes.some((p) => c.startsWith(p)),
    )
    expect(classes.size).toBeGreaterThan(500)
    expect(unused).toEqual([])
  })
})
