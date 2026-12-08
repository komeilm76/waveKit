import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import { act, StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  useColorMode,
  useMediaQuery,
  useReducedMotion,
  useWaveKit,
  useWindowSizeClass,
  WAspectRatio,
  WButton,
  WSpinner,
  WThemeProvider,
  WTransition,
} from '../../src/index.ts'
import { flushTransitions, setMedia, setViewport } from '../helpers.ts'

describe('WButton', () => {
  it('clicks, and blocks clicks while disabled or loading', () => {
    const onClick = vi.fn()
    const { rerender } = render(<WButton onClick={onClick}>Save</WButton>)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    rerender(
      <WButton onClick={onClick} loading loadingLabel="Saving">
        Save
      </WButton>,
    )
    const busy = screen.getByRole('button')
    expect(busy.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(busy)
    rerender(
      <WButton onClick={onClick} disabled>
        Save
      </WButton>,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders a link, and a disabled link loses its href', () => {
    const { rerender } = render(<WButton href="/docs">Docs</WButton>)
    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('href')).toBe('/docs')
    rerender(
      <WButton href="/docs" disabled>
        Docs
      </WButton>,
    )
    expect(screen.getByText('Docs').closest('a')!.hasAttribute('href')).toBe(false)
  })

  it('forwards refs', () => {
    let el: HTMLElement | null = null
    render(<WButton ref={(e: HTMLElement | null) => void (el = e)}>Ref</WButton>)
    expect(el).toBe(screen.getByRole('button'))
  })
})

describe('WSpinner and WAspectRatio', () => {
  it('spinner is a labelled progressbar only when labelled, decorative otherwise', () => {
    const { rerender, container } = render(<WSpinner />)
    expect(container.querySelector('[role]')).toBeNull()
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true')
    rerender(<WSpinner label="Loading" />)
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeTruthy()
  })

  it('aspect ratio accepts "w:h" strings and numbers', () => {
    const { container, rerender } = render(<WAspectRatio ratio="4:3" />)
    expect((container.firstElementChild as HTMLElement).style.aspectRatio).toBe('4 / 3')
    rerender(<WAspectRatio ratio={1.5} />)
    expect((container.firstElementChild as HTMLElement).style.aspectRatio).toBe('1.5 / 1')
  })
})

describe('WThemeProvider and context', () => {
  it('writes the theme attributes and provides config to descendants', () => {
    let seen: ReturnType<typeof useWaveKit> | null = null
    function Probe() {
      seen = useWaveKit()
      return null
    }
    const { container } = render(
      <WThemeProvider theme="dark" motion="standard" reducedMotion="always">
        <Probe />
      </WThemeProvider>,
    )
    const root = container.firstElementChild as HTMLElement
    expect(root.classList.contains('wk-theme-provider')).toBe(true)
    expect(root.dataset.wkTheme).toBe('dark')
    expect(root.dataset.wkMotion).toBe('standard')
    expect(seen!.theme).toBe('dark')
    expect(seen!.reducedMotion).toBe('always')
  })

  it('nested providers inherit and override (props > preset > parent)', () => {
    let seen: ReturnType<typeof useWaveKit> | null = null
    function Probe() {
      seen = useWaveKit()
      return null
    }
    render(
      <WThemeProvider theme="dark" ripple={false}>
        <WThemeProvider preset="forest">
          <Probe />
        </WThemeProvider>
      </WThemeProvider>,
    )
    expect(seen!.theme).toBe('dark')
    expect(seen!.ripple).toBe(false)
    expect(seen!.motion).toBe('standard')
  })

  it('applies preset seeds as CSS custom properties', () => {
    const { container } = render(<WThemeProvider preset="sunset" theme="light" />)
    expect((container.firstElementChild as HTMLElement).getAttribute('style')).toContain('--wk-')
  })
})

describe('hooks', () => {
  it('useMediaQuery follows matchMedia changes', () => {
    const { result } = renderHook(() => useMediaQuery('(min-width: 840px)'))
    act(() => setMedia('(min-width: 840px)', true))
    expect(result.current).toBe(true)
    act(() => setMedia('(min-width: 840px)', false))
    expect(result.current).toBe(false)
  })

  it('useWindowSizeClass maps breakpoints to M3 classes', () => {
    const { result } = renderHook(() => useWindowSizeClass())
    act(() => setViewport(1280))
    expect(result.current).toBe('large')
    act(() => setViewport(700))
    expect(result.current).toBe('medium')
    act(() => setViewport(360))
    expect(result.current).toBe('compact')
  })

  it('useReducedMotion respects the policy and the OS setting', () => {
    act(() => setMedia('(prefers-reduced-motion: reduce)', true))
    expect(renderHook(() => useReducedMotion({ reducedMotion: 'user' })).result.current).toBe(true)
    expect(renderHook(() => useReducedMotion({ reducedMotion: 'never' })).result.current).toBe(false)
    act(() => setMedia('(prefers-reduced-motion: reduce)', false))
    expect(renderHook(() => useReducedMotion({ reducedMotion: 'always' })).result.current).toBe(true)
  })

  it('useColorMode resolves auto from the OS', () => {
    act(() => setMedia('(prefers-color-scheme: dark)', true))
    expect(renderHook(() => useColorMode('auto')).result.current).toBe('dark')
    expect(renderHook(() => useColorMode('light')).result.current).toBe('light')
    act(() => setMedia('(prefers-color-scheme: dark)', false))
  })
})

describe('StrictMode', () => {
  it('does not replay the enter transition on double-invoked effects', async () => {
    const onBeforeEnter = vi.fn()
    render(
      <StrictMode>
        <WTransition show name="fade" onBeforeEnter={onBeforeEnter}>
          <p>Hi</p>
        </WTransition>
      </StrictMode>,
    )
    await flushTransitions(3)
    expect(onBeforeEnter).not.toHaveBeenCalled()
    expect(document.querySelector('p')!.className).toBe('')
  })
})
