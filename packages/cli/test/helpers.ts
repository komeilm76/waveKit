import path from 'node:path'
import type { Io } from '../src/io.ts'

export interface MemIo extends Io {
  files: Map<string, string>
  stdout: string[]
  stderr: string[]
  requests: Array<{ url: string; method: string; headers: Record<string, string>; body?: unknown }>
}

/** In-memory Io rooted at /proj. `responses` maps "METHOD path" → JSON response (or [status, body]). */
export function memIo(opts: { files?: Record<string, string>; env?: Record<string, string>; responses?: Record<string, unknown>; stdin?: string[] } = {}): MemIo {
  const cwd = '/proj'
  const files = new Map(Object.entries(opts.files ?? {}).map(([k, v]) => [path.resolve(cwd, k), v]))
  const stdout: string[] = []
  const stderr: string[] = []
  const requests: MemIo['requests'] = []
  const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    requests.push({ url, method, headers: (init?.headers ?? {}) as Record<string, string>, body })
    const key = `${method} ${new URL(url).pathname}`
    const r = opts.responses?.[key]
    if (r === undefined) return new Response('not mocked', { status: 500 })
    const [status, payload] = Array.isArray(r) ? (r as [number, unknown]) : [200, r]
    return new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), { status })
  }) as typeof fetch
  return {
    cwd,
    env: opts.env ?? {},
    files,
    stdout,
    stderr,
    requests,
    out: (t) => stdout.push(t),
    err: (t) => stderr.push(t),
    readFile: async (f) => {
      const v = files.get(path.resolve(cwd, f))
      if (v === undefined) throw Object.assign(new Error(`ENOENT: ${f}`), { code: 'ENOENT' })
      return v
    },
    writeFile: async (f, c) => void files.set(path.resolve(cwd, f), c),
    exists: async (f) => files.has(path.resolve(cwd, f)),
    fetch: fetchImpl,
    stdin: opts.stdin ? (async function* () { yield* opts.stdin! })() : undefined,
    color: false,
  }
}
