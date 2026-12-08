import { parseArgs } from 'node:util'
import { encodeTheme } from '@wavekit/core'
import type { Io } from '../io.ts'
import { themeFlagSpec, themeOptionsFrom } from '../options.ts'

/** Print a compact share code for the theme (`?theme=<code>` in the theme editor / Storybook). */
export async function shareCommand(argv: string[], io: Io): Promise<number> {
  const { values } = parseArgs({ args: argv, options: { ...themeFlagSpec }, strict: true })
  const { options } = await themeOptionsFrom(values, io)
  io.out(encodeTheme(options))
  return 0
}
