/**
 * WaveKit MCP server (Model Context Protocol), stdio transport, newline-delimited JSON-RPC.
 *
 * Dual-era, per the 2026-07-28 versioning rules:
 *  - **modern** clients send `_meta["io.modelcontextprotocol/protocolVersion"]` on every
 *    request (no handshake). Unsupported version → error -32022 listing supported versions.
 *    `server/discover` returns versions, capabilities, serverInfo and instructions.
 *  - **legacy** clients (2025-11-25 and earlier) do `initialize` → `notifications/initialized`.
 *
 * Only the `tools` capability is offered; every tool is read-only and deterministic.
 * Nothing but protocol messages is ever written to stdout (diagnostics go to stderr).
 */
import { VERSION } from '@wavekit/core'
import type { Io } from '../io.ts'
import { callTool, TOOLS, type ToolContext } from './tools.ts'

export const MODERN_VERSION = '2026-07-28'
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const
export const SUPPORTED_VERSIONS = [MODERN_VERSION, ...LEGACY_VERSIONS]
export const SERVER_INFO = { name: 'wavekit', title: 'WaveKit', version: VERSION }
const META_VERSION = 'io.modelcontextprotocol/protocolVersion'

export const INSTRUCTIONS = [
  'WaveKit is a motion-first, touch-native, accessible Vue 3 UI kit (components are prefixed W, e.g. WButton).',
  'Before writing WaveKit code, call get_component for the exact props/events/slots instead of guessing.',
  'Use list_components to discover components, get_setup_guide for installation, generate_theme for brand themes',
  '(CSS, W3C design tokens or Figma variables) and audit_theme_contrast to verify WCAG AA.',
].join(' ')

type Id = string | number
interface Request { jsonrpc: '2.0'; id?: Id | null; method?: string; params?: Record<string, unknown> & { _meta?: Record<string, unknown> } }
export interface Response { jsonrpc: '2.0'; id: Id | null; result?: Record<string, unknown>; error?: { code: number; message: string; data?: unknown } }

const error = (id: Id | null, code: number, message: string, data?: unknown): Response => ({ jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined ? { data } : {}) } })
const result = (id: Id, r: Record<string, unknown>): Response => ({ jsonrpc: '2.0', id, result: { resultType: 'complete', ...r } })

export function createMcpServer(ctx: ToolContext) {
  const capabilities = { tools: { listChanged: false } }

  async function handle(raw: unknown): Promise<Response | null> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return error(null, -32600, 'Invalid Request')
    const msg = raw as Request
    const isNotification = msg.id === undefined
    if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return isNotification ? null : error(msg.id ?? null, -32600, 'Invalid Request')
    if (isNotification) return null // notifications/initialized, notifications/cancelled… need no reply
    if (msg.id === null || (typeof msg.id !== 'string' && typeof msg.id !== 'number')) return error(null, -32600, 'Invalid Request: id must be a string or number')
    const id = msg.id
    const params = msg.params ?? {}

    // Modern era: version on every request.
    const requested = params._meta?.[META_VERSION]
    if (requested !== undefined && !SUPPORTED_VERSIONS.includes(requested as string)) {
      return error(id, -32022, 'Unsupported protocol version', { supported: SUPPORTED_VERSIONS, requested })
    }

    switch (msg.method) {
      case 'initialize': {
        const asked = params.protocolVersion as string | undefined
        const protocolVersion = asked && (LEGACY_VERSIONS as readonly string[]).includes(asked) ? asked : LEGACY_VERSIONS[0]
        // legacy result shape (no resultType needed, but harmless: absent == "complete")
        return { jsonrpc: '2.0', id, result: { protocolVersion, capabilities, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS } }
      }
      case 'server/discover':
        return result(id, {
          supportedVersions: SUPPORTED_VERSIONS,
          capabilities,
          _meta: { 'io.modelcontextprotocol/serverInfo': SERVER_INFO },
          instructions: INSTRUCTIONS,
          ttlMs: 3_600_000,
          cacheScope: 'public',
        })
      case 'ping':
        return result(id, {})
      case 'tools/list':
        // all tools fit in one page; deterministic order
        return result(id, { tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) })
      case 'tools/call': {
        const name = params.name
        if (typeof name !== 'string' || !TOOLS.some((t) => t.name === name)) return error(id, -32602, `Unknown tool: ${String(name)}`)
        const args = (params.arguments ?? {}) as Record<string, unknown>
        if (typeof args !== 'object' || Array.isArray(args)) return error(id, -32602, 'arguments must be an object')
        try {
          const text = await callTool(name, args, ctx)
          return result(id, { content: [{ type: 'text', text }], isError: false })
        } catch (e) {
          // tool execution errors are reported in-band so the model can self-correct
          return result(id, { content: [{ type: 'text', text: (e as Error).message }], isError: true })
        }
      }
      default:
        return error(id, -32601, `Method not found: ${msg.method}`)
    }
  }
  return { handle }
}

/** stdio loop: one JSON-RPC message per line in, one per line out. */
export async function serveStdio(io: Io, ctx: ToolContext): Promise<number> {
  if (!io.stdin) {
    io.err('mcp: no stdin available')
    return 1
  }
  const server = createMcpServer(ctx)
  io.err(`WaveKit MCP server ${VERSION} ready on stdio (protocol ${SUPPORTED_VERSIONS.join(', ')})`)
  for await (const line of io.stdin) {
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      io.out(JSON.stringify(error(null, -32700, 'Parse error')))
      continue
    }
    const res = await server.handle(parsed)
    if (res) io.out(JSON.stringify(res))
  }
  return 0
}
