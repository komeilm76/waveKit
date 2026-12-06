import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { renderTokensCss } from '../scripts/generate-tokens-css.ts'
import { windowSizeClass } from '../src/tokens/scales.ts'

describe('tokens.css', () => {
  it('is in sync with the TypeScript tokens (run `npm run tokens -w @wavekit/core` if this fails)', () => {
    const file = readFileSync(fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url)), 'utf8')
    expect(file).toBe(renderTokensCss())
  })
})

describe('window size classes', () => {
  it('maps widths to Material 3 size classes', () => {
    expect(windowSizeClass(360)).toBe('compact')
    expect(windowSizeClass(600)).toBe('medium')
    expect(windowSizeClass(1024)).toBe('expanded')
    expect(windowSizeClass(1440)).toBe('large')
    expect(windowSizeClass(1920)).toBe('xlarge')
  })
})
