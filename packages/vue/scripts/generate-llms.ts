/** Writes llms.txt, llms-full.txt and components/*.md into .storybook/public (served at the Storybook root). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { renderLlmsFiles } from './llms.ts'

const root = path.resolve(import.meta.dirname, '..')
const meta = JSON.parse(readFileSync(path.join(root, 'component-meta.json'), 'utf8'))
const outDir = path.join(root, '.storybook/public')
const files = renderLlmsFiles(meta)
for (const [rel, content] of Object.entries(files)) {
  mkdirSync(path.dirname(path.join(outDir, rel)), { recursive: true })
  writeFileSync(path.join(outDir, rel), content)
}
console.log(`llms.txt: ${Object.keys(files).length} files → ${path.relative(process.cwd(), outDir)}`)
