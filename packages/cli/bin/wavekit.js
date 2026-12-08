#!/usr/bin/env node
import { main } from '../dist/index.js'

// `wavekit presets | head` closes the pipe early: that's not an error, just stop quietly.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (error) => {
    if (error.code === 'EPIPE') process.exit(process.exitCode ?? 0)
    throw error
  })
}

process.exitCode = await main(process.argv.slice(2))
