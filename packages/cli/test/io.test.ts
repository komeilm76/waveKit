import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { afterAll, describe, expect, it } from 'vitest'
import { CliError, lines, nodeIo, paint } from '../src/io.ts'
import { mcpCommand } from '../src/commands/mcp.ts'
import { memIo } from './helpers.ts'

const dir = mkdtempSync(path.join(tmpdir(), 'wk-cli-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('nodeIo', () => {
  it('reads, writes (creating folders) and checks files on disk', async () => {
    const io = nodeIo()
    const file = path.join(dir, 'a/b/theme.css')
    expect(await io.exists(file)).toBe(false)
    await io.writeFile(file, ':root{}')
    expect(await io.exists(file)).toBe(true)
    expect(await io.readFile(file)).toBe(':root{}')
    expect(readFileSync(file, 'utf8')).toBe(':root{}')
    expect(io.cwd).toBe(process.cwd())
    expect(typeof io.fetch).toBe('function')
  })
  it('lines() splits chunks into trimmed non-empty lines (CRLF tolerant, trailing line kept)', async () => {
    const stream = Readable.from(['{"a":1}\r\n{"b"', ':2}\n\n', '{"c":3}'])
    const out: string[] = []
    for await (const l of lines(stream)) out.push(l)
    expect(out).toEqual(['{"a":1}', '{"b":2}', '{"c":3}'])
  })
  it('paint() only colours when allowed', () => {
    expect(paint({ ...memIo(), color: true }).red('x')).toBe('\x1b[31mx\x1b[0m')
    expect(paint(memIo()).red('x')).toBe('x')
    expect(new CliError('boom', 3).exitCode).toBe(3)
  })
})

describe('wavekit mcp', () => {
  it('serves stdio using component metadata resolved from node_modules (cached)', async () => {
    const io = {
      ...memIo({
        stdin: [
          JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_components', arguments: { query: 'theme' } } }),
          JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_component', arguments: { name: 'theme-editor' } } }),
        ],
      }),
      cwd: path.resolve(import.meta.dirname, '..'),
      readFile: async (f: string) => readFileSync(f, 'utf8'),
    }
    expect(await mcpCommand([], io)).toBe(0)
    const [list, editor] = io.stdout.map((l) => JSON.parse(l).result.content[0].text as string)
    expect(list).toContain('WThemeEditor')
    expect(list).toContain('WThemeProvider')
    expect(editor).toContain('# WThemeEditor')
  })
  it('fails cleanly without stdin', async () => {
    const io = memIo()
    expect(await mcpCommand([], io)).toBe(1)
    expect(io.stderr.join('')).toContain('no stdin')
  })
})
