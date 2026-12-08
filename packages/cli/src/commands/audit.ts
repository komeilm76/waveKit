import { parseArgs } from 'node:util'
import { auditContrast, defaultSeeds, type ContrastCheck } from '@wavekit/core'
import { paint, type Io } from '../io.ts'
import { themeFlagSpec, themeOptionsFrom } from '../options.ts'

/** Contrast audit for both modes. Exit code 1 when any pair fails — drop it into CI. */
export async function auditCommand(argv: string[], io: Io): Promise<number> {
  const { values } = parseArgs({ args: argv, options: { ...themeFlagSpec, json: { type: 'boolean' }, all: { type: 'boolean' } }, strict: true })
  const { options } = await themeOptionsFrom(values, io)
  const seeds = { ...defaultSeeds, ...options.seeds }
  const report = { light: auditContrast(seeds, 'light'), dark: auditContrast(seeds, 'dark') }
  const failures = [...report.light, ...report.dark].filter((r) => !r.pass).length
  if (values.json) {
    io.out(JSON.stringify({ pass: failures === 0, failures, ...report }, null, 2))
    return failures ? 1 : 0
  }
  io.out(formatAudit(report, io, !!values.all))
  return failures ? 1 : 0
}

export function formatAudit(report: Record<'light' | 'dark', ContrastCheck[]>, io: Io, all = false): string {
  const c = paint(io)
  const lines: string[] = []
  for (const mode of ['light', 'dark'] as const) {
    const rows = report[mode]
    const failed = rows.filter((r) => !r.pass)
    lines.push(c.bold(`${mode} mode`) + c.dim(` — ${rows.length - failed.length}/${rows.length} pairs pass WCAG 2.2 AA`))
    for (const r of all ? rows : failed.length ? failed : rows.slice().sort((a, b) => a.ratio - b.ratio).slice(0, 3)) {
      const mark = r.pass ? c.green('✔') : c.red('✘')
      lines.push(`  ${mark} ${`${r.foreground} on ${r.background}`.padEnd(48)} ${r.ratio.toFixed(2).padStart(5)}:1  ${c.dim(`needs ${r.required}:1 (${r.kind})`)}`)
    }
    if (!all && !failed.length) lines.push(c.dim('  (lowest three shown; --all for every pair)'))
  }
  const total = report.light.filter((r) => !r.pass).length + report.dark.filter((r) => !r.pass).length
  lines.push(total ? c.red(`\n${total} pair(s) fail.`) : c.green('\nAll pairs pass.'))
  return lines.join('\n')
}
