/**
 * Everything the CLI touches in the outside world, behind one interface so commands are
 * pure and testable (tests pass an in-memory Io; `nodeIo()` is the real thing).
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

export interface Io {
  cwd: string
  env: Record<string, string | undefined>
  out: (text: string) => void
  err: (text: string) => void
  readFile: (file: string) => Promise<string>
  writeFile: (file: string, content: string) => Promise<void>
  exists: (file: string) => Promise<boolean>
  fetch: typeof fetch
  /** Lines from stdin (MCP stdio transport). */
  stdin?: AsyncIterable<string>
  /** Terminal colours allowed? */
  color: boolean
}

export function nodeIo(): Io {
  return {
    cwd: process.cwd(),
    env: process.env,
    out: (t) => process.stdout.write(t.endsWith('\n') ? t : `${t}\n`),
    err: (t) => process.stderr.write(t.endsWith('\n') ? t : `${t}\n`),
    readFile: (f) => readFile(f, 'utf8'),
    writeFile: async (f, c) => {
      await mkdir(path.dirname(f), { recursive: true })
      await writeFile(f, c)
    },
    exists: async (f) => stat(f).then(() => true, () => false),
    fetch: globalThis.fetch,
    stdin: lines(process.stdin),
    color: !!process.stdout.isTTY && !process.env.NO_COLOR,
  }
}

export async function* lines(stream: NodeJS.ReadableStream): AsyncIterable<string> {
  let buffer = ''
  for await (const chunk of stream) {
    buffer += chunk.toString()
    let i: number
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).replace(/\r$/, '')
      buffer = buffer.slice(i + 1)
      if (line.trim()) yield line
    }
  }
  if (buffer.trim()) yield buffer
}

export class CliError extends Error {
  readonly exitCode: number
  constructor(message: string, exitCode = 1) {
    super(message)
    this.exitCode = exitCode
  }
}

/** ANSI helpers that respect `io.color`. */
export function paint(io: Io) {
  const wrap = (code: string) => (s: string) => (io.color ? `\x1b[${code}m${s}\x1b[0m` : s)
  return { bold: wrap('1'), dim: wrap('2'), red: wrap('31'), green: wrap('32'), yellow: wrap('33'), cyan: wrap('36') }
}
