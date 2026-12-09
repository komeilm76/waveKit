import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { flushTransitions } from '../helpers.ts'
import { WAvatar, WBadge, WCard, WChip, WDivider, WGlass, WProgress, WTransition, transitionPresets } from '../../src/index.ts'

describe('WDivider', () => {
  it('is an <hr> by default and a separator <div> when vertical or labelled', () => {
    const { container, rerender } = render(<WDivider />)
    expect(container.firstElementChild!.tagName).toBe('HR')
    rerender(<WDivider vertical />)
    expect(screen.getByRole('separator').getAttribute('aria-orientation')).toBe('vertical')
    rerender(<WDivider label="or" />)
    expect(screen.getByRole('separator').textContent).toContain('or')
  })

  it('is hidden from assistive tech when decorative', () => {
    const { container } = render(<WDivider vertical decorative />)
    expect(container.querySelector('[role="separator"]')).toBeNull()
  })
})

describe('WBadge', () => {
  it('caps the count and uses the label for assistive tech', () => {
    const { container } = render(<WBadge content={120} label="120 unread" />)
    const badge = container.querySelector('.wk-badge__badge')!
    expect(badge.textContent).toBe('99+')
    expect(container.textContent).toContain('120 unread')
  })

  it('hides zero unless showZero', () => {
    const { container, rerender } = render(<WBadge content={0} />)
    expect(container.querySelector('.wk-badge__badge')).toBeNull()
    rerender(<WBadge content={0} showZero />)
    expect(container.querySelector('.wk-badge__badge')?.textContent).toBe('0')
  })
})

describe('WAvatar', () => {
  it('shows initials with a stable name-derived hue', () => {
    const { container } = render(<WAvatar name="Ada Lovelace" />)
    expect(container.textContent).toContain('AL')
    const hue = (container.firstElementChild as HTMLElement).style.getPropertyValue('--_hue')
    const again = render(<WAvatar name="Ada Lovelace" />).container.firstElementChild as HTMLElement
    expect(again.style.getPropertyValue('--_hue')).toBe(hue)
  })

  it('falls back to initials when the image fails', () => {
    const { container } = render(<WAvatar name="Ada Lovelace" src="broken.jpg" />)
    const img = container.querySelector('img')!
    act(() => {
      img.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('AL')
  })

  it('accepts numeric sizes', () => {
    const { container } = render(<WAvatar size={72} />)
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--_size')).toBe('72px')
  })
})

describe('WProgress', () => {
  it('exposes value and range on a determinate bar', () => {
    render(<WProgress value={40} label="Upload" />)
    const bar = screen.getByRole('progressbar', { name: 'Upload' })
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
  })

  it('omits aria-valuenow when indeterminate', () => {
    render(<WProgress label="Loading" />)
    expect(screen.getByRole('progressbar').hasAttribute('aria-valuenow')).toBe(false)
  })

  it('renders an SVG ring when circular', () => {
    const { container } = render(<WProgress type="circular" value={25} />)
    expect(container.querySelector('svg circle, svg path')).not.toBeNull()
  })
})

describe('WChip', () => {
  it('toggles a filter chip', () => {
    const onSelectedChange = vi.fn()
    render(<WChip variant="filter" label="Vegan" onSelectedChange={onSelectedChange} />)
    const chip = screen.getByRole('button', { name: /Vegan/ })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(chip)
    expect(onSelectedChange).toHaveBeenCalledWith(true)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
  })

  it('removes an input chip with the button and with Backspace/Delete', () => {
    const onRemove = vi.fn()
    const { container } = render(<WChip variant="input" label="ada@example.com" onRemove={onRemove} />)
    fireEvent.click(container.querySelector('.wk-chip__remove')!)
    fireEvent.keyDown(container.querySelector('.wk-chip__action')!, { key: 'Backspace' })
    expect(onRemove).toHaveBeenCalledTimes(2)
  })

  it('does not activate when disabled', () => {
    const onClick = vi.fn()
    render(<WChip label="Off" disabled onClick={onClick} />)
    fireEvent.click(screen.getByRole('button', { name: 'Off' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('WCard', () => {
  it('with actions, the primary action is an overlay button named by the header (no nesting)', () => {
    const onClick = vi.fn()
    render(
      <WCard interactive header="Trip" actions={<button type="button">Share</button>} onClick={onClick}>
        Body
      </WCard>,
    )
    const overlay = screen.getByRole('button', { name: 'Trip' })
    expect(overlay.className).toBe('wk-card__overlay')
    expect(overlay.closest('[role="button"]:not(.wk-card__overlay)')).toBeNull()
    fireEvent.click(overlay)
    expect(onClick).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('disabled: announced, not focusable, never clicks', () => {
    const onClick = vi.fn()
    const { rerender, container } = render(
      <WCard interactive disabled onClick={onClick}>
        Off
      </WCard>,
    )
    const card = screen.getByRole('button', { name: 'Off' })
    expect(card.getAttribute('aria-disabled')).toBe('true')
    expect(card.hasAttribute('tabindex')).toBe(false)
    fireEvent.click(card)
    fireEvent.keyDown(card, { key: 'Enter' })
    fireEvent.pointerDown(card)
    expect(onClick).not.toHaveBeenCalled()
    expect(card.hasAttribute('data-pressed')).toBe(false)
    rerender(<WCard href="/x" disabled header="T" actions={<button type="button">A</button>} />)
    const link = container.querySelector('.wk-card__overlay')!
    expect(link.tagName).toBe('A')
    expect(link.hasAttribute('href')).toBe(false)
    expect(link.getAttribute('aria-disabled')).toBe('true')
  })

  it('is a keyboard-operable button when interactive', () => {
    const onClick = vi.fn()
    render(
      <WCard interactive onClick={onClick}>
        Tap me
      </WCard>,
    )
    const card = screen.getByRole('button', { name: 'Tap me' })
    expect(card.tabIndex).toBe(0)
    fireEvent.keyDown(card, { key: 'Enter' })
    fireEvent.keyDown(card, { key: ' ' })
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('passes attributes through and chains user handlers with its own', () => {
    const onKeyDown = vi.fn()
    const onClick = vi.fn()
    render(
      <WCard interactive onClick={onClick} onKeyDown={onKeyDown} data-testid="card" style={{ marginTop: 4 }}>
        Tap
      </WCard>,
    )
    const card = screen.getByTestId('card')
    expect(card.style.marginTop).toBe('4px')
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onKeyDown).toHaveBeenCalledTimes(1)
  })

  it('renders as a link with href and puts media in an aspect-ratio box', () => {
    const { container } = render(<WCard href="/x" mediaRatio="1:1" media={<img src="p.jpg" alt="" />} />)
    expect(container.querySelector('a.wk-card')?.getAttribute('href')).toBe('/x')
    expect(container.querySelector('.wk-aspect img')).not.toBeNull()
  })
})

describe('WGlass', () => {
  it('uses the blur fallback (no SVG refraction) when forced', () => {
    const { container } = render(<WGlass fallback>Content</WGlass>)
    expect(container.querySelector('.wk-glass')).not.toBeNull()
    expect(container.querySelector('.wk-glass--refraction')).toBeNull()
    expect(container.textContent).toContain('Content')
  })
})

describe('WTransition', () => {
  it('lists the presets and mounts/unmounts with show', async () => {
    expect(transitionPresets).toContain('fade')
    const { container, rerender } = render(
      <WTransition show name="fade">
        <p>Hi</p>
      </WTransition>,
    )
    expect(container.querySelector('p')).not.toBeNull()
    rerender(
      <WTransition show={false} name="fade" duration={10}>
        <p>Hi</p>
      </WTransition>,
    )
    await flushTransitions()
    expect(container.querySelector('p')).toBeNull()
  })
})
