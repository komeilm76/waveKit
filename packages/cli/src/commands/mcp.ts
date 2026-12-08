import type { Io } from '../io.ts'
import { loadMeta } from '../meta.ts'
import { serveStdio } from '../mcp/server.ts'

export async function mcpCommand(_argv: string[], io: Io): Promise<number> {
  let cached: Awaited<ReturnType<typeof loadMeta>> | undefined
  return serveStdio(io, { meta: async () => (cached ??= await loadMeta(io)) })
}
