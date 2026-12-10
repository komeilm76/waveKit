import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WButton, WDialog, WTabs, WTooltip, type DialogCloseReason } from '../../src/index.ts'
import { advanceInSteps, pointer, setViewport } from '../helpers.ts'

const items = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma', disabled: true },
  { value: 'd', label: 'Delta' },
]

describe('WTabs', () => {
  it('selects the first enabled tab and links tab ↔ panel', () => {
    render(<WTabs items={items} label="Sections" panels={{ a: 'Alpha panel' }} />)
    const tab = screen.getByRole('tab', { name: 'Alpha' })
    expect(tab.getAttribute('aria-selected')).toBe('true')
    const panel = screen.getByRole('tabpanel')
    expect(tab.getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-labelledby')).toBe(tab.id)
  })

  it('does not point aria-controls at a panel that is not rendered', () => {
    render(<WTabs items={items} />)
    expect(screen.getByRole('tab', { name: 'Alpha' }).hasAttribute('aria-controls')).toBe(false)
  })

  it('moves with arrows, skips disabled tabs and supports Home/End', () => {
    const onValueChange = vi.fn()
    render(<WTabs items={items} defaultValue="b" onValueChange={onValueChange} />)
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Beta' }), { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenLastCalledWith('d')
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Delta' }), { key: 'Home' })
    expect(onValueChange).toHaveBeenLastCalledWith('a')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Alpha' }))
  })

  it('manual activation moves focus only until Enter', () => {
    const onValueChange = vi.fn()
    render(<WTabs items={items} activation="manual" onValueChange={onValueChange} />)
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Alpha' }), { key: 'ArrowRight' })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Beta' }))
  })

  it('renders the panel from a children function', () => {
    render(<WTabs items={items} defaultValue="d">{(item) => <p>Panel {item.label}</p>}</WTabs>)
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel Delta')
  })
})

describe('WTooltip', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
  afterEach(() => vi.useRealTimers())

  it('describes its trigger and opens after the hover delay', () => {
    render(
      <WTooltip text="Copy link">
        <button type="button">Copy</button>
      </WTooltip>,
    )
    const button = screen.getByRole('button', { name: 'Copy' })
    const tip = document.getElementById(button.getAttribute('aria-describedby')!)!
    expect(tip.getAttribute('role')).toBe('tooltip')
    expect(tip.textContent).toBe('Copy link')
    act(() => {
      button.parentElement!.dispatchEvent(pointer('pointerover'))
      button.parentElement!.dispatchEvent(pointer('pointerenter', { bubbles: false }))
    })
    expect(tip.style.display).toBe('none')
    act(() => {
      vi.advanceTimersByTime(450)
    })
    expect(tip.style.display).not.toBe('none')
  })

  it('opens on touch long-press and closes on Escape', async () => {
    render(
      <WTooltip text="Info">
        <button type="button">i</button>
      </WTooltip>,
    )
    const trigger = screen.getByRole('button').parentElement!
    const tip = screen.getByRole('tooltip', { hidden: true })
    act(() => {
      trigger.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    })
    await advanceInSteps(520)
    expect(tip.style.display).not.toBe('none')
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    await advanceInSteps(400)
    expect(tip.style.display).toBe('none')
  })

  it('inside a dialog, the first Escape dismisses only the tooltip', async () => {
    const onOpenChange = vi.fn()
    render(
      <WDialog open onOpenChange={onOpenChange} title="Share">
        <WTooltip text="Copy link">
          <button type="button">Copy</button>
        </WTooltip>
      </WDialog>,
    )
    await advanceInSteps(50)
    const trigger = screen.getByRole('button', { name: 'Copy' }).parentElement!
    const tip = screen.getByRole('tooltip', { hidden: true })
    act(() => {
      trigger.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }))
    })
    await advanceInSteps(520)
    expect(tip.style.display).not.toBe('none')
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await advanceInSteps(400)
    expect(tip.style.display).toBe('none')
    expect(onOpenChange).not.toHaveBeenCalled()
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe('WDialog', () => {
  beforeEach(() => setViewport(1280))

  function Harness(props: { onClose?: (r: DialogCloseReason) => void; persistent?: boolean }) {
    const [open, setOpen] = useState(false)
    return (
      <WDialog
        open={open}
        onOpenChange={setOpen}
        onClose={props.onClose}
        persistent={props.persistent}
        title="Delete file?"
        description="This cannot be undone."
        activator={(p) => <WButton {...p}>Delete</WButton>}
        actions={(close) => <button onClick={() => close()}>Confirm</button>}
      >
        Body
      </WDialog>
    )
  }

  describe('sheet drag (compact windows)', () => {
    const openSheet = async (onClose = vi.fn()) => {
      setViewport(390)
      render(<Harness onClose={onClose} />)
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
      await act(() => new Promise((r) => setTimeout(r, 20)))
      const grabber = document.querySelector<HTMLElement>('.wk-dialog__grabber')!
      const at = (type: string, y: number) => act(() => void grabber.dispatchEvent(pointer(type, { clientY: y, pointerType: 'touch' })))
      return { onClose, at }
    }

    it('dragging down past the threshold dismisses', async () => {
      const { onClose, at } = await openSheet()
      await at('pointerdown', 100)
      await at('pointermove', 400)
      await at('pointerup', 400)
      expect(onClose).toHaveBeenCalledWith('drag')
    })

    it.each(['pointercancel', 'lostpointercapture'])('%s snaps back instead of dismissing', async (type) => {
      const { onClose, at } = await openSheet()
      await at('pointerdown', 100)
      await at('pointermove', 400)
      await at(type, 400)
      expect(onClose).not.toHaveBeenCalled()
      const dialog = document.querySelector<HTMLElement>('.wk-dialog')!
      expect(dialog.classList.contains('wk-dialog--dragging')).toBe(false)
      expect(dialog.style.getPropertyValue('--_drag')).toBe('0px')
      await at('pointermove', 600) // a hover after a lost capture must not drag
      expect(dialog.classList.contains('wk-dialog--dragging')).toBe(false)
    })

    it('a press on the header close button never captures the pointer (its click must reach it)', async () => {
      await openSheet()
      const header = document.querySelector<HTMLElement>('.wk-dialog__header')!
      const close = document.querySelector<HTMLElement>('.wk-dialog__header .wk-dialog__close')!
      expect(close).not.toBeNull()
      const capture = vi.fn()
      header.setPointerCapture = capture
      await act(() => void close.dispatchEvent(pointer('pointerdown', { clientY: 20 })))
      await act(() => void close.dispatchEvent(pointer('pointermove', { clientY: 120 })))
      expect(capture).not.toHaveBeenCalled()
      expect(document.querySelector('.wk-dialog--dragging')).toBeNull()
    })

    it('touch: a tap that wobbles 6 px is not a drag; capture starts only once it is one', async () => {
      await openSheet()
      const grabber = document.querySelector<HTMLElement>('.wk-dialog__grabber')!
      const capture = vi.fn()
      grabber.setPointerCapture = capture
      const at = (type: string, y: number) => act(() => void grabber.dispatchEvent(pointer(type, { clientY: y, pointerType: 'touch' })))
      await at('pointerdown', 100)
      await at('pointermove', 106)
      expect(document.querySelector('.wk-dialog--dragging')).toBeNull()
      expect(capture).not.toHaveBeenCalled()
      await at('pointermove', 160)
      expect(document.querySelector('.wk-dialog--dragging')).toBeTruthy()
      expect(capture).toHaveBeenCalledTimes(1)
      await at('pointerup', 160)
    })
  })

  it('opens from the activator as a labelled, described modal', async () => {
    render(<Harness />)
    const activator = screen.getByRole('button', { name: 'Delete' })
    expect(activator.getAttribute('aria-haspopup')).toBe('dialog')
    fireEvent.click(activator)
    await act(() => new Promise((r) => setTimeout(r, 20)))
    const dialog = screen.getByRole('dialog', { name: 'Delete file?' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(activator.getAttribute('aria-expanded')).toBe('true')
  })

  it.each([
    ['esc', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
    ['backdrop', () => fireEvent.click(document.querySelector('.wk-dialog__scrim')!)],
    ['close-button', () => fireEvent.click(document.querySelector('.wk-dialog__close')!)],
    ['action', () => fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))],
  ] as const)('closes with reason %s', async (reason, doClose) => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    act(doClose)
    expect(onClose).toHaveBeenCalledWith(reason)
    expect(screen.getByRole('button', { name: 'Delete', hidden: true }).getAttribute('aria-expanded')).toBe('false')
  })

  it('Escape that cancels an input-method composition leaves the dialog open', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true }))
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('persistent dialogs ignore Escape and the backdrop', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} persistent />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      fireEvent.click(document.querySelector('.wk-dialog__scrim')!)
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('moves focus into the dialog and restores it on close', async () => {
    render(<Harness />)
    const activator = screen.getByRole('button', { name: 'Delete' })
    activator.focus()
    fireEvent.click(activator)
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(document.activeElement).toBe(activator)
  })

  it('locks page scroll while open', async () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(document.documentElement.style.overflow || document.body.style.overflow).toBe('hidden')
  })
})
