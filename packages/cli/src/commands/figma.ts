import { parseArgs } from 'node:util'
import { reconcileFigmaVariables, toFigmaVariables, type FigmaLocalVariables, type FigmaVariablesBody } from '@wavekit/core'
import { CliError, paint, type Io } from '../io.ts'
import { themeFlagSpec, themeOptionsFrom } from '../options.ts'

const API = 'https://api.figma.com/v1'

/** Accept a bare key or a Figma URL (figma.com/design/<key>/… or /file/<key>/…). */
export function parseFileKey(input: string): string {
  const m = /figma\.com\/(?:design|file|board)\/([A-Za-z0-9]+)/.exec(input)
  const key = m ? m[1]! : input.trim()
  if (!/^[A-Za-z0-9]{10,64}$/.test(key)) throw new CliError(`Not a Figma file key or URL: ${input}`)
  return key
}

async function figmaRequest<T>(io: Io, token: string, method: 'GET' | 'POST', url: string, body?: unknown): Promise<T> {
  const res = await io.fetch(url, {
    method,
    headers: { 'X-Figma-Token': token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const text = await res.text()
  let json: { message?: string; err?: string } & Record<string, unknown> = {}
  try {
    json = JSON.parse(text)
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    const hint = res.status === 403 ? ' (the Variables REST API needs a Figma Enterprise plan and a token with file_variables:read/write scopes)' : ''
    throw new CliError(`Figma API ${method} ${new URL(url).pathname} → ${res.status}: ${json.message ?? json.err ?? text.slice(0, 200)}${hint}`)
  }
  return json as T
}

export function summarize(body: FigmaVariablesBody): string {
  const count = (arr: Array<{ action?: string }>, a: string) => arr.filter((x) => x.action === a).length
  return `${count(body.variables, 'CREATE')} variables to create, ${count(body.variables, 'UPDATE')} to update, ${body.variableModeValues.length} values in ${body.variableCollections.length} new collection(s)`
}

/**
 * `wavekit figma export` — print the POST body.
 * `wavekit figma push --file <key|url>` — GET local variables, reconcile (idempotent), POST.
 */
export async function figmaCommand(argv: string[], io: Io): Promise<number> {
  const [sub, ...rest] = argv
  if (sub !== 'push' && sub !== 'export') throw new CliError('Usage: wavekit figma <export|push> [options]   (wavekit figma push --file <key|url>)')
  const { values } = parseArgs({
    args: rest,
    options: { ...themeFlagSpec, file: { type: 'string' }, token: { type: 'string' }, prefix: { type: 'string' }, 'dry-run': { type: 'boolean' } },
    strict: true,
  })
  const { options, config } = await themeOptionsFrom(values, io)
  const prefix = values.prefix ?? config.figma?.prefix ?? 'WaveKit'
  const body = toFigmaVariables(options, prefix)
  if (sub === 'export') {
    io.out(JSON.stringify(body, null, 2))
    return 0
  }
  const c = paint(io)
  const fileInput = values.file ?? config.figma?.fileKey
  if (!fileInput) throw new CliError('figma push needs --file <key|url> (or figma.fileKey in wavekit.config.json)')
  const key = parseFileKey(fileInput)
  const token = values.token ?? io.env.FIGMA_TOKEN
  if (!token) throw new CliError('Set FIGMA_TOKEN (a personal access token with file_variables:read and file_variables:write) or pass --token')

  const local = await figmaRequest<{ meta: FigmaLocalVariables }>(io, token, 'GET', `${API}/files/${key}/variables/local`)
  const reconciled = reconcileFigmaVariables(body, local.meta)
  io.err(`${c.cyan('ℹ')} ${summarize(reconciled)}`)
  if (values['dry-run']) {
    io.out(JSON.stringify(reconciled, null, 2))
    return 0
  }
  const result = await figmaRequest<{ meta?: { tempIdToRealId?: Record<string, string> } }>(io, token, 'POST', `${API}/files/${key}/variables`, reconciled)
  const created = Object.keys(result.meta?.tempIdToRealId ?? {}).length
  io.err(`${c.green('✔')} Figma variables synced (${created} new object(s)). Collections: ${prefix} Color / Shape / Type.`)
  return 0
}
