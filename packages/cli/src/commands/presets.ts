import { parseArgs } from 'node:util'
import { themePresets } from '@wavekit/core'
import { paint, type Io } from '../io.ts'

export async function presetsCommand(argv: string[], io: Io): Promise<number> {
  const { values } = parseArgs({ args: argv, options: { json: { type: 'boolean' } }, strict: true })
  if (values.json) {
    io.out(JSON.stringify(themePresets, null, 2))
    return 0
  }
  const c = paint(io)
  for (const p of themePresets) {
    io.out(`${c.bold(p.id.padEnd(10))} ${p.options.seeds?.primary ?? ''}  ${c.dim(p.description)}`)
  }
  return 0
}
