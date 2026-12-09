// @vitest-environment jsdom
/** Regression tests for core bugs found by the v1.0 stability review (docs/Knowledge/stability-audit.md). */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachRipple } from '../src/dom/ripple.ts'
import { attachTilt } from '../src/dom/tilt.ts'

function pointer(type: string, init: Partial<PointerEventInit> = {}) {
  const Ctor = (globalThis.PointerEvent ?? MouseEvent) as typeof MouseEvent
  const e = new Ctor(type, { bubbles: true, cancelable: true, clientX: 10, clientY: 10, ...init })
  Object.defineProperty(e, 'pointerType', { value: init.pointerType ?? 'mouse' })
  return e
}
const rect = (width: number, height: number) => () => ({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0, toJSON() {} })

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('attachTilt hardening', () => {
  it('ignores pointer moves over a zero-size box (no NaN targets, no endless rAF loop)', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    const el = document.body.appendChild(document.createElement('div'))
    el.getBoundingClientRect = rect(0, 0)
    const detach = attachTilt(el)
    el.dispatchEvent(pointer('pointermove', { clientX: 5, clientY: 5 }))
    expect(raf).not.toHaveBeenCalled()
    expect(el.style.getPropertyValue('--wk-tilt-active')).toBe('')
    expect(el.style.transform).not.toContain('NaN')
    detach()
  })

  it('relaxes to rest when disabled mid-hover instead of freezing at the last angle', () => {
    let disabled = false
    const el = document.body.appendChild(document.createElement('div'))
    el.getBoundingClientRect = rect(100, 100)
    const detach = attachTilt(el, { disabled: () => disabled })
    el.dispatchEvent(pointer('pointermove', { clientX: 90, clientY: 10 }))
    expect(el.style.getPropertyValue('--wk-tilt-active')).toBe('1')
    disabled = true
    el.dispatchEvent(pointer('pointermove', { clientX: 95, clientY: 5 }))
    expect(el.style.getPropertyValue('--wk-tilt-active')).toBe('0')
    detach()
  })

  it('clamps the glare position to the box and cleans every custom property on detach', () => {
    const el = document.body.appendChild(document.createElement('div'))
    el.getBoundingClientRect = rect(100, 100)
    const detach = attachTilt(el)
    el.dispatchEvent(pointer('pointermove', { clientX: 150, clientY: -20 })) // outside (scaled hit area)
    expect(el.style.getPropertyValue('--wk-glare-x')).toBe('100.0%')
    expect(el.style.getPropertyValue('--wk-glare-y')).toBe('0.0%')
    detach()
    for (const v of ['--wk-tilt-x', '--wk-tilt-y', '--wk-glare-x', '--wk-glare-y', '--wk-tilt-active']) expect(el.style.getPropertyValue(v)).toBe('')
    expect(el.style.transform).toBe('')
  })
})

describe('attachRipple — live `centered` option', () => {
  it('reads a getter on every press (e.g. a button that becomes an icon button)', () => {
    vi.useFakeTimers()
    let centered = true
    const host = document.body.appendChild(document.createElement('button'))
    host.getBoundingClientRect = rect(100, 40)
    const detach = attachRipple(host, { centered: () => centered })
    const press = () => {
      host.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }))
      const wave = host.querySelector<HTMLElement>('.wk-ripple')!
      const left = parseFloat(wave.style.left) + parseFloat(wave.style.width) / 2
      window.dispatchEvent(pointer('pointerup'))
      vi.advanceTimersByTime(1000)
      return left
    }
    expect(press()).toBeCloseTo(50) // ripple centre = box centre
    centered = false
    expect(press()).toBeCloseTo(10) // ripple centre = pointer
    detach()
    vi.useRealTimers()
  })
})

describe('preferences.css (forced colours / reduced transparency / more contrast)', () => {
  const styles = join(__dirname, '../src/styles')
  const css = readFileSync(join(styles, 'preferences.css'), 'utf8')
  const components = readdirSync(join(styles, 'components'))
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(join(styles, 'components', f), 'utf8'))
    .join('\n')

  it('is part of the main stylesheet', () => {
    expect(readFileSync(join(styles, 'index.css'), 'utf8')).toContain("@import './preferences.css';")
  })

  it('only targets classes that exist (guards against silent renames)', () => {
    const runtimeOnly = new Set(['wk-app', 'wk-theme-provider']) // set by the adapters, not by component CSS
    const classes = [...new Set(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/\.wk-[a-z0-9_-]+/g) ?? [])].map((c) => c.slice(1))
    const missing = classes.filter((c) => !runtimeOnly.has(c) && !new RegExp(`\\.${c}(?![a-z0-9_-])`).test(components))
    expect(missing).toEqual([])
  })

  it('covers the three user preferences', () => {
    for (const q of ['(forced-colors: active)', '(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)']) expect(css).toContain(q)
  })
})

describe('attachTilt spring loop', () => {
  it('animates toward the pointer, relaxes on leave, then stops the loop and clears the transform', () => {
    const queue: FrameRequestCallback[] = []
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => (queue.push(cb), queue.length))
    const el = document.body.appendChild(document.createElement('div'))
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect
    const detach = attachTilt(el, { max: 10 })
    let now = performance.now()
    const run = (limit: number) => {
      let frames = 0
      while (queue.length && frames < limit) {
        now += 16
        queue.shift()!(now)
        frames++
      }
      return frames
    }
    // Pointer in the top-right corner: tilt back (rotateX > 0) and to the right (rotateY > 0).
    el.dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 0 }))
    run(5)
    const mid = el.style.transform
    expect(mid).toMatch(/^perspective\(800px\) rotateX\([\d.]+deg\) rotateY\([\d.]+deg\) scale\(1\.0\d+\)$/)
    expect(parseFloat(el.style.getPropertyValue('--wk-tilt-x'))).toBeGreaterThan(0)
    expect(el.style.getPropertyValue('--wk-glare-x')).toBe('100.0%')
    expect(el.style.getPropertyValue('--wk-glare-y')).toBe('0.0%')
    // Settles near the target (max 10°) and stops requesting frames.
    expect(run(600)).toBeLessThan(600)
    expect(parseFloat(el.style.getPropertyValue('--wk-tilt-x'))).toBeCloseTo(10, 0)
    // Leave: springs return to rest, the loop ends and the inline transform is removed.
    el.dispatchEvent(pointer('pointerleave'))
    expect(el.style.getPropertyValue('--wk-tilt-active')).toBe('0')
    expect(run(600)).toBeLessThan(600)
    expect(queue).toHaveLength(0)
    expect(el.style.transform).toBe('')
    detach()
    expect(el.style.getPropertyValue('--wk-tilt-x')).toBe('')
    raf.mockRestore()
  })

  it('getDirection falls back to the computed direction when no dir attribute applies', async () => {
    const { getDirection } = await import('../src/utils/env.ts')
    const el = document.body.appendChild(document.createElement('span'))
    el.style.direction = 'rtl'
    expect(getDirection(el)).toBe('rtl')
    el.style.direction = 'ltr'
    expect(getDirection(el)).toBe('ltr')
    expect(getDirection(null)).toBe('ltr')
  })
})
