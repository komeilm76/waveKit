/**
 * Site-wide Liquid Glass: how a component's `glass` prop and the provider's preference combine
 * (docs/Knowledge/liquid-glass-unification.md §3).
 */
import { describe, expect, it } from 'vitest'
import { defaultConfig, resolveGlass, resolveProviderConfig } from '../src/config/index.ts'

describe('resolveGlass', () => {
  it('no preference anywhere: not glass', () => {
    expect(resolveGlass(undefined, undefined)).toBeNull()
    expect(defaultConfig.glass).toBeUndefined()
  })
  it('true and "light" are the adaptive glass; "dark" is dark glass', () => {
    expect(resolveGlass(true, undefined)).toBe('light')
    expect(resolveGlass('light', undefined)).toBe('light')
    expect(resolveGlass('dark', undefined)).toBe('dark')
  })
  it('undefined inherits the provider', () => {
    expect(resolveGlass(undefined, true)).toBe('light')
    expect(resolveGlass(undefined, 'dark')).toBe('dark')
    expect(resolveGlass(undefined, false)).toBeNull()
  })
  it('the local prop wins both ways (false opts out inside a glass site)', () => {
    expect(resolveGlass(false, 'dark')).toBeNull()
    expect(resolveGlass('light', 'dark')).toBe('light')
    expect(resolveGlass('dark', false)).toBe('dark')
  })
})

describe('resolveProviderConfig — glass', () => {
  it('a provider without `glass` passes its parent on', () => {
    expect(resolveProviderConfig({ ...defaultConfig, glass: 'dark' }, {}).config.glass).toBe('dark')
  })
  it('a provider sets it, and `false` turns a region off', () => {
    expect(resolveProviderConfig(defaultConfig, { glass: true }).config.glass).toBe(true)
    expect(resolveProviderConfig({ ...defaultConfig, glass: true }, { glass: false }).config.glass).toBe(false)
  })
  it('glass is not written onto the provider element (it is a component choice, not a theme)', () => {
    expect(resolveProviderConfig(defaultConfig, { glass: true }).own).not.toHaveProperty('glass')
  })
})
