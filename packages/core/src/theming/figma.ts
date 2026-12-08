/**
 * Figma Variables export: builds a request body for `POST /v1/files/:file_key/variables`
 * (Figma REST API; Enterprise plans, `file_variables:write` scope). Three collections:
 *
 *  - **WaveKit Color**: modes Light / Dark, one COLOR variable per role (`primary`, `surface/container-high`…)
 *  - **WaveKit Shape**: radius and spacing as FLOAT (px)
 *  - **WaveKit Type**: sizes / line heights / tracking (FLOAT, px), weights (FLOAT), families (STRING)
 *
 * Every variable has picker `scopes` (so colours show up only where they make sense) and
 * `codeSyntax.WEB` = the CSS variable, which Dev Mode shows in code snippets.
 *
 * Pushing the same body twice would duplicate everything, so `reconcileFigmaVariables()`
 * rewrites CREATE actions into UPDATEs for collections/modes/variables that already exist
 * (matched by name), given the response of `GET /v1/files/:file_key/variables/local`.
 */
import { hexToRgb } from '../tokens/color.ts'
import { createColorScheme, defaultSeeds, radiusScale, type ThemeOptions } from '../tokens/theme.ts'
import { fontFamily, spacing, typeScale } from '../tokens/scales.ts'
import { fontStack } from './dtcg.ts'

export type FigmaScope =
  | 'ALL_SCOPES' | 'ALL_FILLS' | 'FRAME_FILL' | 'SHAPE_FILL' | 'TEXT_FILL' | 'STROKE_COLOR' | 'EFFECT_COLOR'
  | 'CORNER_RADIUS' | 'WIDTH_HEIGHT' | 'GAP' | 'FONT_FAMILY' | 'FONT_WEIGHT' | 'FONT_SIZE' | 'LINE_HEIGHT' | 'LETTER_SPACING'

export interface FigmaColor { r: number; g: number; b: number; a: number }
type Value = number | string | boolean | FigmaColor

export interface FigmaCollectionChange { action: 'CREATE' | 'UPDATE'; id: string; name: string; initialModeId?: string }
export interface FigmaModeChange { action: 'CREATE' | 'UPDATE'; id: string; name: string; variableCollectionId: string }
export interface FigmaVariableChange {
  action: 'CREATE' | 'UPDATE'
  id: string
  name: string
  variableCollectionId: string
  resolvedType?: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN'
  description?: string
  scopes?: FigmaScope[]
  codeSyntax?: { WEB?: string; ANDROID?: string; iOS?: string }
}
export interface FigmaModeValue { variableId: string; modeId: string; value: Value }

export interface FigmaVariablesBody {
  variableCollections: FigmaCollectionChange[]
  variableModes: FigmaModeChange[]
  variables: FigmaVariableChange[]
  variableModeValues: FigmaModeValue[]
}

const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d
export function figmaColor(hex: string): FigmaColor {
  const { r, g, b } = hexToRgb(hex)
  return { r: round(r), g: round(g), b: round(b), a: 1 }
}
const px = (css: string) => (css.endsWith('rem') ? parseFloat(css) * 16 : parseFloat(css))

/** Group colour roles into Figma folders: `surface-container-high` → `surface/container-high`. */
export function figmaColorName(role: string): string {
  const groups = ['on-primary', 'on-secondary', 'on-tertiary', 'on-error', 'on-success', 'on-warning', 'surface', 'inverse', 'on-surface', 'on-background', 'outline']
  const g = groups.filter((p) => role === p || role.startsWith(`${p}-`)).sort((a, b) => b.length - a.length)[0]
  if (g && role !== g) return `color/${g}/${role.slice(g.length + 1)}`
  return `color/${role}`
}

function colorScopes(role: string): FigmaScope[] {
  if (role.startsWith('on-') || role === 'inverse-on-surface') return ['TEXT_FILL', 'SHAPE_FILL', 'STROKE_COLOR']
  if (role.startsWith('outline')) return ['STROKE_COLOR']
  if (role === 'shadow' || role === 'scrim') return ['EFFECT_COLOR', 'FRAME_FILL']
  return ['FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR']
}

export function toFigmaVariables(options: ThemeOptions = {}, prefix = 'WaveKit'): FigmaVariablesBody {
  const body: FigmaVariablesBody = { variableCollections: [], variableModes: [], variables: [], variableModeValues: [] }
  const add = (collection: string, name: string, type: FigmaVariableChange['resolvedType'], scopes: FigmaScope[], web: string, values: Record<string, Value>) => {
    const id = `var:${collection}:${name}`
    body.variables.push({ action: 'CREATE', id, name, variableCollectionId: collection, resolvedType: type, scopes, codeSyntax: { WEB: web } })
    for (const [modeId, value] of Object.entries(values)) body.variableModeValues.push({ variableId: id, modeId, value })
  }

  // Colour: Light (initial mode) + Dark
  body.variableCollections.push({ action: 'CREATE', id: 'col:color', name: `${prefix} Color`, initialModeId: 'mode:light' })
  body.variableModes.push({ action: 'UPDATE', id: 'mode:light', name: 'Light', variableCollectionId: 'col:color' })
  body.variableModes.push({ action: 'CREATE', id: 'mode:dark', name: 'Dark', variableCollectionId: 'col:color' })
  const seeds = { ...defaultSeeds, ...options.seeds }
  const light = createColorScheme(seeds, 'light')
  const dark = createColorScheme(seeds, 'dark')
  for (const role of Object.keys(light)) {
    add('col:color', figmaColorName(role), 'COLOR', colorScopes(role), `var(--wk-color-${role})`, {
      'mode:light': figmaColor(light[role]!),
      'mode:dark': figmaColor(dark[role]!),
    })
  }

  // Shape
  body.variableCollections.push({ action: 'CREATE', id: 'col:shape', name: `${prefix} Shape`, initialModeId: 'mode:shape' })
  body.variableModes.push({ action: 'UPDATE', id: 'mode:shape', name: 'Default', variableCollectionId: 'col:shape' })
  for (const [k, v] of Object.entries(radiusScale(options.roundness))) {
    if (k === 'full') continue // 9999px is a CSS idiom, not a useful Figma radius
    add('col:shape', `radius/${k}`, 'FLOAT', ['CORNER_RADIUS'], `var(--wk-radius-${k})`, { 'mode:shape': px(v) })
  }
  for (const [k, v] of Object.entries(spacing)) {
    const key = k.replace('.', '_')
    add('col:shape', `space/${key}`, 'FLOAT', ['GAP', 'WIDTH_HEIGHT'], `var(--wk-space-${key})`, { 'mode:shape': px(v) })
  }

  // Type
  body.variableCollections.push({ action: 'CREATE', id: 'col:type', name: `${prefix} Type`, initialModeId: 'mode:type' })
  body.variableModes.push({ action: 'UPDATE', id: 'mode:type', name: 'Default', variableCollectionId: 'col:type' })
  for (const [k, v] of Object.entries({ ...fontFamily, ...options.fonts })) {
    add('col:type', `family/${k}`, 'STRING', ['FONT_FAMILY'], `var(--wk-font-${k})`, { 'mode:type': fontStack(v)[0]! })
  }
  for (const [role, t] of Object.entries(typeScale)) {
    const [group, size] = role.split('-') as [string, string]
    const base = `${group}/${size}`
    add('col:type', `${base}/size`, 'FLOAT', ['FONT_SIZE'], `var(--wk-type-${role}-size)`, { 'mode:type': px(t.size) })
    add('col:type', `${base}/line-height`, 'FLOAT', ['LINE_HEIGHT'], `var(--wk-type-${role}-line-height)`, { 'mode:type': px(t.lineHeight) })
    add('col:type', `${base}/weight`, 'FLOAT', ['FONT_WEIGHT'], `var(--wk-type-${role}-weight)`, { 'mode:type': t.weight })
    // Figma letter spacing in px: em × font size
    add('col:type', `${base}/tracking`, 'FLOAT', ['LETTER_SPACING'], `var(--wk-type-${role}-tracking)`, {
      'mode:type': round(parseFloat(t.tracking) * px(t.size), 3),
    })
  }
  return body
}

/** The subset of `GET /v1/files/:key/variables/local` → `meta` that reconciliation needs. */
export interface FigmaLocalVariables {
  variableCollections: Record<string, { id: string; name: string; modes: Array<{ modeId: string; name: string }>; remote?: boolean }>
  variables: Record<string, { id: string; name: string; variableCollectionId: string; remote?: boolean }>
}

/**
 * Turn a create-everything body into an idempotent one for a file that may already contain
 * WaveKit variables: existing collections/modes/variables (matched by name) become UPDATEs
 * that reference real ids, and new ones stay CREATEs with temporary ids.
 */
export function reconcileFigmaVariables(body: FigmaVariablesBody, local: FigmaLocalVariables): FigmaVariablesBody {
  const ids = new Map<string, string>() // temp id → real id
  const out: FigmaVariablesBody = { variableCollections: [], variableModes: [], variables: [], variableModeValues: [] }
  const collections = Object.values(local.variableCollections).filter((c) => !c.remote)

  for (const c of body.variableCollections) {
    const existing = collections.find((x) => x.name === c.name)
    if (!existing) {
      out.variableCollections.push(c)
      continue
    }
    ids.set(c.id, existing.id)
    // the initial mode of an existing collection is its first mode
    if (c.initialModeId && existing.modes[0]) ids.set(c.initialModeId, existing.modes[0].modeId)
  }
  for (const m of body.variableModes) {
    const collectionId = ids.get(m.variableCollectionId) ?? m.variableCollectionId
    const existing = collections.find((x) => x.id === collectionId)
    const realMode = ids.get(m.id) ?? existing?.modes.find((x) => x.name === m.name)?.modeId
    if (realMode) {
      ids.set(m.id, realMode)
      out.variableModes.push({ action: 'UPDATE', id: realMode, name: m.name, variableCollectionId: collectionId })
    } else out.variableModes.push({ ...m, variableCollectionId: collectionId })
  }
  const vars = Object.values(local.variables).filter((v) => !v.remote)
  for (const v of body.variables) {
    const collectionId = ids.get(v.variableCollectionId) ?? v.variableCollectionId
    const existing = vars.find((x) => x.variableCollectionId === collectionId && x.name === v.name)
    if (existing) {
      ids.set(v.id, existing.id)
      // resolvedType can't change on UPDATE; omit it
      const { resolvedType: _type, ...rest } = v
      out.variables.push({ ...rest, action: 'UPDATE', id: existing.id, variableCollectionId: collectionId })
    } else out.variables.push({ ...v, variableCollectionId: collectionId })
  }
  for (const mv of body.variableModeValues) {
    out.variableModeValues.push({ ...mv, variableId: ids.get(mv.variableId) ?? mv.variableId, modeId: ids.get(mv.modeId) ?? mv.modeId })
  }
  return out
}
