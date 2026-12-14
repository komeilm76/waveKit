import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { WCheckbox, WChip, WRadio, WRadioGroup, WSlider, WSwitch, WTextField, type WTextFieldHandle } from '../../src/index.ts'
import { pointer } from '../helpers.ts'

describe('WSwitch', () => {
  it('toggles uncontrolled and reports the change', () => {
    const onCheckedChange = vi.fn()
    render(<WSwitch label="Wi-Fi" onCheckedChange={onCheckedChange} />)
    const sw = screen.getByRole('switch', { name: 'Wi-Fi' })
    expect(sw.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(sw)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(sw.getAttribute('aria-checked')).toBe('true')
  })

  it('stays put when controlled until the parent updates', () => {
    const onCheckedChange = vi.fn()
    render(<WSwitch label="Wi-Fi" checked={false} onCheckedChange={onCheckedChange} />)
    fireEvent.click(screen.getByRole('switch'))
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
  })

  it('ignores clicks when disabled', () => {
    const onCheckedChange = vi.fn()
    render(<WSwitch label="Wi-Fi" disabled onCheckedChange={onCheckedChange} />)
    fireEvent.click(screen.getByRole('switch'))
    expect(onCheckedChange).not.toHaveBeenCalled()
  })

  it('native forms: submits "on" only while on and enabled — like a checkbox', () => {
    const { container, rerender } = render(<form><WSwitch name="n" label="A" /></form>)
    const data = () => [...new FormData(container.querySelector('form')!).entries()]
    expect(data()).toEqual([]) // off sends nothing (was `n=`)
    fireEvent.click(screen.getByRole('switch'))
    expect(data()).toEqual([['n', 'on']])
    rerender(<form><WSwitch name="n" label="A" checked disabled /></form>)
    expect(data()).toEqual([])
  })
})

describe('WSwitch glassBubble', () => {
  it('outset by default; inset or onset with either curvature; only with glass', () => {
    const { container, rerender } = render(<WSwitch label="Wi-Fi" glass />)
    const classes = () => [...container.querySelector('.wk-switch')!.classList].filter((c) => c.startsWith('wk-switch--bubble-'))
    expect(classes()).toEqual(['wk-switch--bubble-outset'])
    for (const glassCurvature of ['convex', 'concave', 'lip', 'saddle', 'saddle-inverse'] as const) {
      for (const glassBubble of ['inset', 'onset', 'outset'] as const) {
        rerender(<WSwitch label="Wi-Fi" glass glassCurvature={glassCurvature} glassBubble={glassBubble} />)
        expect(classes(), `${glassCurvature} ${glassBubble}`).toEqual([`wk-switch--bubble-${glassBubble}`])
        expect(container.querySelectorAll('.wk-switch__bubble')).toHaveLength(1)
      }
    }
    rerender(<WSwitch label="Wi-Fi" glassBubble="inset" />)
    expect(classes()).toEqual([])
  })
})

describe('WSwitch glassCurvature', () => {
  it('convex (default) is the ray-traced dome; concave a thin concave material, and only with glass', () => {
    const { container, rerender } = render(<WSwitch label="Wi-Fi" glass />)
    const root = () => container.querySelector('.wk-switch')!
    const bubbles = () => container.querySelectorAll('.wk-switch__bubble')
    expect(root().classList.contains('wk-switch--glass-concave')).toBe(false)
    expect(bubbles()).toHaveLength(1)
    expect(bubbles()[0]!.classList.contains('wk-glass--material')).toBe(false)
    rerender(<WSwitch label="Wi-Fi" glass glassCurvature="concave" />)
    expect(root().classList.contains('wk-switch--glass-concave')).toBe(true)
    expect(bubbles()).toHaveLength(1)
    expect([...bubbles()[0]!.classList]).toEqual(expect.arrayContaining(['wk-glass--material', 'wk-glass--curve-concave', 'wk-glass--depth-thin', 'wk-glass--clarity-clear']))
    expect(bubbles()[0]!.parentElement!.classList.contains('wk-switch__thumb')).toBe(true)
    rerender(<WSwitch label="Wi-Fi" glass={false} glassCurvature="concave" />)
    expect(root().classList.contains('wk-switch--glass-concave')).toBe(false)
    expect(bubbles()).toHaveLength(0)
  })
  it('"lip" is its own variation: a convex material with a minifying lens — not the concave dish', () => {
    const { container, rerender } = render(<WSwitch label="Wi-Fi" glass glassCurvature="lip" />)
    const root = () => container.querySelector('.wk-switch')!
    const bubbles = () => container.querySelectorAll('.wk-switch__bubble')
    expect(root().classList.contains('wk-switch--glass-concave')).toBe(false) // the lip keeps the convex resting look
    expect(bubbles()).toHaveLength(1)
    expect([...bubbles()[0]!.classList]).toEqual(expect.arrayContaining(['wk-glass--material', 'wk-glass--curve-convex', 'wk-glass--depth-thin', 'wk-glass--clarity-clear']))
    expect(bubbles()[0]!.parentElement!.classList.contains('wk-switch__thumb')).toBe(true)
    rerender(<WSwitch label="Wi-Fi" glass glassCurvature="concave" />)
    expect([...bubbles()[0]!.classList]).toEqual(expect.arrayContaining(['wk-glass--curve-concave']))
    expect(bubbles()[0]!.classList).not.toContain('wk-glass--curve-convex')
  })

  it('"saddle" / "saddle-inverse" bend a convex material per axis (as WTabs); only with glass', () => {
    const { container, rerender } = render(<WSwitch label="Wi-Fi" glass glassCurvature="saddle" />)
    const root = () => container.querySelector('.wk-switch')!
    const bubbles = () => container.querySelectorAll('.wk-switch__bubble')
    expect(root().classList.contains('wk-switch--glass-concave')).toBe(false) // the saddles keep the convex resting look
    expect(bubbles()).toHaveLength(1)
    expect([...bubbles()[0]!.classList]).toEqual(expect.arrayContaining(['wk-glass--material', 'wk-glass--curve-convex', 'wk-glass--depth-thin', 'wk-glass--clarity-clear']))
    expect(bubbles()[0]!.parentElement!.classList.contains('wk-switch__thumb')).toBe(true)
    rerender(<WSwitch label="Wi-Fi" glass glassCurvature="saddle-inverse" />)
    expect([...bubbles()[0]!.classList]).toEqual(expect.arrayContaining(['wk-glass--curve-convex'])) // a convex material, turned per axis
    rerender(<WSwitch label="Wi-Fi" glass glassCurvature="convex" />)
    expect(bubbles()[0]!.classList.contains('wk-glass--material')).toBe(false) // back to the plain ray-traced dome
    rerender(<WSwitch label="Wi-Fi" glass={false} glassCurvature="saddle" />)
    expect(bubbles()).toHaveLength(0)
  })
})

describe('WCheckbox', () => {
  it('toggles a boolean model', () => {
    const onCheckedChange = vi.fn()
    render(<WCheckbox label="Accept" onCheckedChange={onCheckedChange} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Accept' }))
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('adds and removes its value in an array model', () => {
    function Group() {
      const [v, setV] = useState<string[]>(['a'])
      return (
        <>
          <WCheckbox label="A" value="a" checked={v} onCheckedChange={(n) => setV(n as string[])} />
          <WCheckbox label="B" value="b" checked={v} onCheckedChange={(n) => setV(n as string[])} />
          <output>{v.join(',')}</output>
        </>
      )
    }
    render(<Group />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'B' }))
    expect(screen.getByRole('status').textContent).toBe('a,b')
    fireEvent.click(screen.getByRole('checkbox', { name: 'A' }))
    expect(screen.getByRole('status').textContent).toBe('b')
  })

  it('reflects indeterminate on the DOM property (exposed natively as "mixed")', () => {
    const { rerender } = render(<WCheckbox label="All" indeterminate />)
    const box = screen.getByRole('checkbox') as HTMLInputElement
    expect(box.indeterminate).toBe(true)
    rerender(<WCheckbox label="All" />)
    expect(box.indeterminate).toBe(false)
  })
})

describe('WRadioGroup', () => {
  it('selects through the group and shares the name', () => {
    const onValueChange = vi.fn()
    render(
      <WRadioGroup label="Size" name="size" defaultValue="s" onValueChange={onValueChange}>
        <WRadio value="s" label="Small" />
        <WRadio value="l" label="Large" />
      </WRadioGroup>,
    )
    expect(screen.getByRole('radiogroup', { name: 'Size' })).toBeTruthy()
    const large = screen.getByRole('radio', { name: 'Large' }) as HTMLInputElement
    expect(large.name).toBe('size')
    fireEvent.click(large)
    expect(onValueChange).toHaveBeenCalledWith('l')
    expect(large.checked).toBe(true)
    expect((screen.getByRole('radio', { name: 'Small' }) as HTMLInputElement).checked).toBe(false)
  })

  it('disables every radio when the group is disabled', () => {
    render(
      <WRadioGroup label="Plan" disabled>
        <WRadio value="a" label="A" />
      </WRadioGroup>,
    )
    expect((screen.getByRole('radio') as HTMLInputElement).disabled).toBe(true)
  })
})

describe('WTextField', () => {
  it('is labelled, typed into and cleared', () => {
    const onValueChange = vi.fn()
    const onClear = vi.fn()
    render(<WTextField label="Name" clearable onValueChange={onValueChange} onClear={onClear} />)
    const input = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Ada' } })
    expect(onValueChange).toHaveBeenLastCalledWith('Ada')
    expect(input.value).toBe('Ada')
    fireEvent.click(screen.getByRole('button', { name: /clear/i }))
    expect(input.value).toBe('')
    expect(onClear).toHaveBeenCalled()
  })

  it('announces an error message and marks the input invalid', () => {
    render(<WTextField label="Email" error="Enter a valid email" />)
    const input = screen.getByRole('textbox', { name: 'Email' })
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const describedBy = input.getAttribute('aria-describedby') ?? ''
    expect(describedBy.split(' ').map((id) => document.getElementById(id)?.textContent).join(' ')).toContain('Enter a valid email')
  })

  it('reveals a password and exposes an imperative focus handle', () => {
    let handle: WTextFieldHandle | null = null
    render(<WTextField label="Password" type="password" defaultValue="s3cret" ref={(h) => void (handle = h)} />)
    const input = screen.getByLabelText('Password') as HTMLInputElement
    expect(input.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { pressed: false }))
    expect(input.type).toBe('text')
    act(() => handle!.focus())
    expect(document.activeElement).toBe(input)
  })

  it('renders a textarea when multiline', () => {
    render(<WTextField label="Bio" multiline rows={3} />)
    expect(screen.getByRole('textbox', { name: 'Bio' }).tagName).toBe('TEXTAREA')
  })
})

describe('WTextField actions', () => {
  it('pressing Clear or the reveal toggle keeps focus in the input; the toggle is disabled with its field', () => {
    const { container, rerender } = render(<WTextField label="P" type="password" defaultValue="abc" clearable />)
    const actions = container.querySelectorAll('.wk-field__action')
    expect(actions.length).toBeGreaterThan(0)
    for (const b of actions) {
      const down = pointer('pointerdown')
      b.dispatchEvent(down)
      expect(down.defaultPrevented).toBe(true)
    }
    rerender(<WTextField label="P" type="password" defaultValue="abc" disabled />)
    expect((container.querySelector('[aria-pressed]') as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('WSlider', () => {
  it('onValueCommit only fires when the value changed (native range parity)', () => {
    const onValueCommit = vi.fn()
    const { container } = render(<WSlider label="V" defaultValue={100} onValueCommit={onValueCommit} />)
    const thumb = screen.getByRole('slider')
    fireEvent.keyDown(thumb, { key: 'End' })
    fireEvent.keyDown(thumb, { key: 'ArrowUp' })
    expect(onValueCommit).not.toHaveBeenCalled()
    const track = container.querySelector<HTMLElement>('.wk-slider__hit')!
    track.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 48, right: 200, bottom: 48, x: 0, y: 0, toJSON() {} }) as DOMRect
    act(() => void track.dispatchEvent(pointer('pointerdown', { clientX: 200 })))
    act(() => void track.dispatchEvent(pointer('pointerup', { clientX: 200 })))
    expect(onValueCommit).not.toHaveBeenCalled()
    fireEvent.keyDown(thumb, { key: 'Home' })
    expect(onValueCommit).toHaveBeenCalledWith(0)
  })

  it('handles the keyboard (End, Home, arrows, PageUp) and commits', () => {
    const onValueChange = vi.fn()
    const onValueCommit = vi.fn()
    render(<WSlider label="Volume" defaultValue={50} onValueChange={onValueChange} onValueCommit={onValueCommit} />)
    const thumb = screen.getByRole('slider', { name: 'Volume' })
    fireEvent.keyDown(thumb, { key: 'End' })
    expect(thumb.getAttribute('aria-valuenow')).toBe('100')
    fireEvent.keyDown(thumb, { key: 'Home' })
    expect(thumb.getAttribute('aria-valuenow')).toBe('0')
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    fireEvent.keyDown(thumb, { key: 'PageUp' })
    expect(thumb.getAttribute('aria-valuenow')).toBe('11')
    expect(onValueChange).toHaveBeenLastCalledWith(11)
    expect(onValueCommit).toHaveBeenCalledTimes(4)
  })

  it('works uncontrolled without any callbacks', () => {
    render(<WSlider label="Volume" />)
    const thumb = screen.getByRole('slider')
    fireEvent.keyDown(thumb, { key: 'End' })
    expect(thumb.getAttribute('aria-valuenow')).toBe('100')
  })

  it('jumps to the pointer position and snaps to the step', () => {
    const onValueCommit = vi.fn()
    const { container } = render(<WSlider label="V" step={10} onValueCommit={onValueCommit} />)
    const hit = container.querySelector('.wk-slider__hit') as HTMLElement
    hit.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 4, right: 200, bottom: 4, x: 0, y: 0, toJSON: () => ({}) })
    act(() => {
      hit.dispatchEvent(pointer('pointerdown', { clientX: 67 }))
    })
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('30')
    act(() => {
      hit.dispatchEvent(pointer('pointerup', { clientX: 67 }))
    })
    expect(onValueCommit).toHaveBeenCalledWith(30)
  })

  it('formats the value text', () => {
    render(<WSlider label="T" defaultValue={20} format={(v) => `${v} °C`} />)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('20 °C')
  })

  it('a pointer press focuses the thumb without the keyboard ring; keys after it show the keyboard state', () => {
    const { container } = render(<WSlider label="V" defaultValue={10} />)
    const hit = container.querySelector('.wk-slider__hit') as HTMLElement
    hit.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 4, right: 200, bottom: 4, x: 0, y: 0, toJSON: () => ({}) })
    const thumb = screen.getByRole('slider')
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    const down = pointer('pointerdown', { clientX: 20, clientY: 2, isPrimary: true })
    act(() => {
      hit.dispatchEvent(down)
    })
    expect(down.defaultPrevented).toBe(true)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false })
    focus.mockRestore()
    act(() => {
      hit.dispatchEvent(pointer('pointerup', { clientX: 20, clientY: 2, isPrimary: true }))
    })
    expect(document.activeElement).toBe(thumb)
    expect(thumb.classList.contains('wk-slider__thumb--keyboard')).toBe(false)
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(thumb.classList.contains('wk-slider__thumb--keyboard')).toBe(true)
    act(() => {
      hit.dispatchEvent(pointer('pointerdown', { clientX: 20, clientY: 2, isPrimary: true }))
    })
    expect(thumb.classList.contains('wk-slider__thumb--keyboard')).toBe(false)
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    fireEvent.blur(thumb)
    expect(thumb.classList.contains('wk-slider__thumb--keyboard')).toBe(false)
  })
})

describe('attribute routing (wrapper roots → the real control)', () => {
  it('WSwitch: aria/data/handlers reach the switch; className/style stay on the wrapper; handlers chain', () => {
    const onClick = vi.fn()
    const onCheckedChange = vi.fn()
    const { container } = render(<WSwitch aria-label="Dark mode" data-x="1" className="mine" style={{ marginTop: 4 }} onClick={onClick} onCheckedChange={onCheckedChange} />)
    const sw = screen.getByRole('switch', { name: 'Dark mode' })
    expect(sw.getAttribute('data-x')).toBe('1')
    const root = container.firstElementChild as HTMLElement
    expect(root.classList.contains('mine')).toBe(true)
    expect(root.style.marginTop).toBe('4px')
    expect(root.hasAttribute('aria-label')).toBe(false)
    fireEvent.click(sw)
    expect(onCheckedChange).toHaveBeenCalledWith(true) // the component's own handler still runs…
    expect(onClick).toHaveBeenCalledTimes(1) // …and so does the user's
  })

  it('WSlider: aria-label and onKeyDown reach the thumb without breaking keyboard control', () => {
    const onKeyDown = vi.fn()
    const onValueChange = vi.fn()
    const { container } = render(<WSlider aria-label="Volume" className="mine" defaultValue={10} onKeyDown={onKeyDown} onValueChange={onValueChange} />)
    const thumb = screen.getByRole('slider', { name: 'Volume' })
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(onValueChange).toHaveBeenCalledWith(11)
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    expect((container.firstElementChild as HTMLElement).classList.contains('mine')).toBe(true)
  })

  it('WChip: aria/data reach the action button; className stays on the wrapper', () => {
    const { container } = render(<WChip label="Tag" aria-describedby="hint" data-x="1" className="mine" />)
    const action = container.querySelector('.wk-chip__action')!
    expect(action.getAttribute('aria-describedby')).toBe('hint')
    expect(action.getAttribute('data-x')).toBe('1')
    expect((container.firstElementChild as HTMLElement).classList.contains('mine')).toBe(true)
  })
})
