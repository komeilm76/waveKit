/**
 * Interactive glass form controls in the React adapter (the counterpart of Vue's glass-form tests):
 * the glass field's light and give and its wobble on a new error, and the tracked press of the glass
 * checkbox and radio.
 */
import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WCheckbox, WRadio, WTextField } from '../../src/index.ts'

afterEach(() => vi.useRealTimers())

describe('glass field (React)', () => {
  it('hover lights (mouse only) and a press swells the glass container until release', () => {
    const { container } = render(<WTextField label="Name" glass />)
    const c = container.querySelector<HTMLElement>('.wk-field__container')!
    fireEvent.pointerEnter(c, { pointerType: 'touch' })
    expect(c.hasAttribute('data-glass-hover')).toBe(false)
    fireEvent.pointerEnter(c, { pointerType: 'mouse' })
    expect(c.hasAttribute('data-glass-hover')).toBe(true)
    fireEvent.pointerDown(c, { button: 0, pointerType: 'mouse' })
    expect(c.hasAttribute('data-glass-press')).toBe(true)
    expect(c.style.getPropertyValue('--_swell')).not.toBe('')
    fireEvent.pointerUp(window)
    expect(c.hasAttribute('data-glass-press')).toBe(false)
    fireEvent.pointerLeave(c, { pointerType: 'mouse' })
    expect(c.hasAttribute('data-glass-hover')).toBe(false)
  })

  it('a plain, disabled or read-only field does not answer the pointer', () => {
    for (const el of [<WTextField label="A" />, <WTextField label="A" glass disabled />, <WTextField label="A" glass readOnly />]) {
      const { container, unmount } = render(el)
      const c = container.querySelector<HTMLElement>('.wk-field__container')!
      fireEvent.pointerEnter(c, { pointerType: 'mouse' })
      fireEvent.pointerDown(c, { button: 0, pointerType: 'mouse' })
      expect(c.hasAttribute('data-glass-hover')).toBe(false)
      expect(c.hasAttribute('data-glass-press')).toBe(false)
      unmount()
    }
  })

  it('an error appearing wobbles the glass once (no shake); none for an error it mounts with', async () => {
    vi.useFakeTimers()
    const { container, rerender } = render(<WTextField label="E-mail" glass />)
    const root = () => container.querySelector('.wk-field')!
    rerender(<WTextField label="E-mail" glass error="Enter a valid e-mail address" />)
    expect(root().classList.contains('wk-field--wobble')).toBe(true)
    await act(async () => void vi.advanceTimersByTime(10))
    expect(root().classList.contains('wk-animate--shake-x')).toBe(false)
    await act(async () => void vi.advanceTimersByTime(520))
    expect(root().classList.contains('wk-field--wobble')).toBe(false)
    const loaded = render(<WTextField label="E-mail" glass error="Required" />)
    expect(loaded.container.querySelector('.wk-field')!.classList.contains('wk-field--wobble')).toBe(false)
  })
})

describe('glass checkbox and radio (React)', () => {
  it.each([
    ['WCheckbox', () => render(<WCheckbox label="A" glass />), '.wk-checkbox'],
    ['WRadio', () => render(<WRadio label="A" value="a" glass />), '.wk-radio'],
  ])('%s: a press (touch too) is tracked until release, without a swell', (_, make, sel) => {
    const { container } = make()
    const el = container.querySelector<HTMLElement>(sel)!
    fireEvent.pointerDown(el, { button: 0, pointerType: 'touch' })
    expect(el.hasAttribute('data-glass-press')).toBe(true)
    expect(el.style.getPropertyValue('--_swell')).toBe('1')
    fireEvent.pointerUp(window)
    expect(el.hasAttribute('data-glass-press')).toBe(false)
  })

  it('a plain or disabled one tracks nothing', () => {
    for (const el of [<WCheckbox label="A" />, <WCheckbox label="A" glass disabled />, <WRadio label="A" value="a" glass disabled />]) {
      const { container, unmount } = render(el)
      const label = container.querySelector<HTMLElement>('label')!
      fireEvent.pointerDown(label, { button: 0, pointerType: 'mouse' })
      expect(label.hasAttribute('data-glass-press')).toBe(false)
      unmount()
    }
  })
})
