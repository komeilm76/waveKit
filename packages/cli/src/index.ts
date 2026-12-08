/**
 * @wavekit/cli — `wavekit <command>`. `main()` never calls process.exit; it returns the exit
 * code, so it can be embedded and tested.
 */
import { VERSION } from '@wavekit/core'
import { auditCommand } from './commands/audit.ts'
import { figmaCommand } from './commands/figma.ts'
import { initCommand } from './commands/init.ts'
import { mcpCommand } from './commands/mcp.ts'
import { presetsCommand } from './commands/presets.ts'
import { shareCommand } from './commands/share.ts'
import { themeCommand } from './commands/theme.ts'
import { HELP } from './help.ts'
import { CliError, nodeIo, paint, type Io } from './io.ts'

export { renderTheme } from './commands/theme.ts'
export { createMcpServer, SUPPORTED_VERSIONS } from './mcp/server.ts'
export { componentMarkdown, findComponent, loadMeta, summary, type ComponentMeta, type WaveKitMeta } from './meta.ts'
export type { Io } from './io.ts'

const COMMANDS: Record<string, (argv: string[], io: Io) => Promise<number>> = {
  init: initCommand,
  theme: themeCommand,
  audit: auditCommand,
  presets: presetsCommand,
  share: shareCommand,
  figma: figmaCommand,
  mcp: mcpCommand,
}

export async function main(argv: string[], io: Io = nodeIo()): Promise<number> {
  const [command, ...rest] = argv
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    io.out(HELP)
    return 0
  }
  if (command === '--version' || command === '-v') {
    io.out(VERSION)
    return 0
  }
  const run = COMMANDS[command]
  if (!run) {
    io.err(`Unknown command "${command}". Run \`wavekit --help\`.`)
    return 2
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    io.out(HELP)
    return 0
  }
  try {
    return await run(rest, io)
  } catch (e) {
    const c = paint(io)
    // parseArgs errors (unknown/missing flag values) are usage errors
    const code = (e as { code?: string }).code
    if (typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS')) {
      io.err(`${c.red('✘')} ${(e as Error).message}\nRun \`wavekit ${command} --help\`.`)
      return 2
    }
    if (e instanceof CliError) {
      io.err(`${c.red('✘')} ${e.message}`)
      return e.exitCode
    }
    throw e
  }
}
