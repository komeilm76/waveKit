/**
 * Site-wide Liquid Glass in the React adapter (the counterpart of Vue's glass-unification tests):
 * the `glass` prop, `WaveKitProvider` / `WThemeProvider` `glass`, and the surface rule.
 */
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GlassSurface, useGlass, WaveKitProvider, WButton, WCard, WTextField, WThemeProvider } from '../../src/index.ts'

function Probe({ local, layer }: { local?: boolean | 'light' | 'dark'; layer?: boolean }) {
  return <i data-tint={String(useGlass(local, { layer }))} />
}
const tint = (c: HTMLElement) => c.querySelector('i')!.getAttribute('data-tint')

describe('useGlass', () => {
  it('resolves prop → provider, and the surface rule (layers excepted)', () => {
    expect(tint(render(<Probe />).container)).toBe('null')
    expect(tint(render(<WaveKitProvider glass><Probe /></WaveKitProvider>).container)).toBe('light')
    expect(tint(render(<WThemeProvider glass="dark"><Probe /></WThemeProvider>).container)).toBe('dark')
    expect(tint(render(<WaveKitProvider glass="dark"><Probe local={false} /></WaveKitProvider>).container)).toBe('null')
    expect(tint(render(<WaveKitProvider glass><GlassSurface on><Probe /></GlassSurface></WaveKitProvider>).container)).toBe('null')
    expect(tint(render(<WaveKitProvider glass><GlassSurface on><Probe layer /></GlassSurface></WaveKitProvider>).container)).toBe('light')
    expect(tint(render(<WaveKitProvider glass><GlassSurface on><Probe local="dark" /></GlassSurface></WaveKitProvider>).container)).toBe('dark')
  })
})

describe('glass-capable components', () => {
  it('WButton follows the site; a text button only its own prop', () => {
    const { container } = render(
      <WaveKitProvider glass>
        <WButton className="a">A</WButton>
        <WButton className="t" variant="text">T</WButton>
      </WaveKitProvider>,
    )
    expect(container.querySelector('.a')!.classList.contains('wk-button--glass')).toBe(true)
    expect(container.querySelector('.a > .wk-glass-layer.wk-glass-layer--thin')).not.toBeNull()
    expect(container.querySelector('.t')!.classList.contains('wk-button--glass')).toBe(false)
  })
  it('a button inside a glass card stays plain (the card is a surface)', () => {
    const { container } = render(
      <WaveKitProvider glass>
        <WCard>
          <WButton className="in">In</WButton>
        </WCard>
      </WaveKitProvider>,
    )
    expect(container.querySelector('.wk-card')!.classList.contains('wk-card--glass')).toBe(true)
    expect(container.querySelector('.in')!.classList.contains('wk-button--glass')).toBe(false)
  })
  it('WCard reads the site-wide setting (it used to ignore it)', () => {
    const { container } = render(
      <WThemeProvider glass="dark">
        <WCard>Body</WCard>
      </WThemeProvider>,
    )
    expect(container.querySelector('.wk-card')!.classList.contains('wk-card--glass-dark')).toBe(true)
  })
  it('WTextField glass replaces the outline with a glass container', () => {
    const { container } = render(<WTextField label="Find" variant="outlined" glass="dark" />)
    const root = container.querySelector('.wk-field')!
    expect([...root.classList]).toEqual(expect.arrayContaining(['wk-field--filled', 'wk-field--glass', 'wk-field--glass-dark']))
    expect(container.querySelector('.wk-field__outline')).toBeNull()
    expect(container.querySelector('.wk-field__container > .wk-glass-layer')).not.toBeNull()
  })
})
