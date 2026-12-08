/** Writes component-meta.json (the machine-readable API used by the MCP server, llms.txt and Nuxt). */
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { collectMeta } from './component-meta.ts'

const out = path.resolve(import.meta.dirname, '../component-meta.json')
const t0 = Date.now()
const meta = collectMeta()
writeFileSync(out, `${JSON.stringify(meta, null, 2)}\n`)
console.log(`component-meta.json: ${meta.components.length} components, ${meta.composables.length} composables (${Date.now() - t0} ms)`)
