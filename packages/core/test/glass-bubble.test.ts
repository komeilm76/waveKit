import { describe, expect, it } from 'vitest'
import { lensDragScale, switchBubbleGap, switchBubbleOptics, switchBubbleThickness } from '../src/index.ts'

// Knob box and track thickness (px) per size, as switch.css: the inset variant's track is its knob.
const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const
const INSET = { knob: [20, 24, 32, 40, 48], track: [20, 24, 32, 40, 48] }
const OUTSET = { knob: [14, 16, 20, 26, 30], track: [10, 12, 14, 18, 22] }

describe('glass bubble sizes (switch)', () => {
  it('thickness: as switch.css draws it (measured in a browser, every size)', () => {
    const measured = {
      inset: { inset: [16, 20, 28, 35, 42], onset: [20, 24, 32, 40, 48], outset: [22.5, 27, 36, 45, 54] },
      outset: { inset: [6, 8, 10, 14, 18], onset: [10, 12, 14, 18, 22], outset: [15.75, 18, 22.5, 29.25, 33.75] },
    } as const
    for (const [variant, dims] of [['inset', INSET], ['outset', OUTSET]] as const) {
      SIZES.forEach((size, i) => {
        for (const bubble of ['inset', 'onset', 'outset'] as const) {
          expect(switchBubbleThickness(bubble, dims.knob[i]!, dims.track[i]!), `${variant} ${size} ${bubble}`).toBeCloseTo(measured[variant][bubble][i]!, 6)
        }
      })
    }
  })

  it('the inset gap is 2px, or a sixteenth of a thick track', () => {
    expect(switchBubbleGap(10)).toBe(2)
    expect(switchBubbleGap(32)).toBe(2)
    expect(switchBubbleGap(40)).toBe(2.5)
    expect(switchBubbleGap(48)).toBe(3)
  })

  it('outset keeps the tuned optics (bezel knob × 0.44, depth × 0.375); the smaller sizes scale them down', () => {
    for (const k of [...INSET.knob, ...OUTSET.knob]) {
      expect(switchBubbleOptics('outset', k, k)).toEqual({ bezel: Math.round(k * 0.44), thickness: Math.round(k * 0.375) })
    }
    expect(switchBubbleOptics('onset', 32, 32)).toEqual({ bezel: 13, thickness: 11 })
    expect(switchBubbleOptics('inset', 32, 32)).toEqual({ bezel: 11, thickness: 9 })
    expect(switchBubbleOptics('inset', 14, 10)).toEqual({ bezel: 2, thickness: 2 })
    // never wider than the bubble's half-thickness (its rim would cross its middle)
    for (const [dims] of [[INSET], [OUTSET]] as const) {
      dims.knob.forEach((k, i) => {
        for (const bubble of ['inset', 'onset', 'outset'] as const) {
          expect(switchBubbleOptics(bubble, k, dims.track[i]!).bezel).toBeLessThanOrEqual(switchBubbleThickness(bubble, k, dims.track[i]!) / 2)
        }
      })
    }
  })
})

describe('lensDragScale (the tabs lens while it moves)', () => {
  // The glass is laid out 2 × max(0, growBy) larger than the tab and only ever drawn 1:1 or smaller.
  it('at rest the lifted lens draws exactly 1:1 with its layout (outset)', () => {
    expect(lensDragScale(76, 10, 1, 0)).toBeCloseTo(96 / 76, 12)
    expect(lensDragScale(54, 10, 1, 0)).toBeCloseTo(74 / 54, 12)
  })
  it('the speed stretch shares the layout budget instead of adding to it: never upscaled', () => {
    // full lift, fast: the budget is spent, so the stretch gives way — drawn stays at the layout
    expect(lensDragScale(76, 10, 1, 0.2)).toBeCloseTo(96 / 76, 12)
    expect(lensDragScale(76, 10, 1, 0.02)).toBeCloseTo(96 / 76, 12)
    // mid-lift, fast: same cap
    expect(lensDragScale(76, 10, 0.4, 0.2)).toBeCloseTo(96 / 76, 12)
    // slow mid-lift: the natural (uncapped) scale
    expect(lensDragScale(76, 10, 0.4, 0)).toBeCloseTo(1 + (0.4 * 20) / 76, 12)
  })
  it('an inset lens (laid out at rest size, negative growBy) never stretches past its layout', () => {
    expect(lensDragScale(76, -2, 1, 0.2)).toBe(1)
    expect(lensDragScale(76, -2, 1, 0)).toBeCloseTo(72 / 76, 12)
    expect(lensDragScale(76, -2, 0, 0.2)).toBe(1)
  })
  it('monotone in growth: the bubble only ever grows with the lift', () => {
    let last = 0
    for (let g = 0; g <= 1.0001; g += 0.05) {
      const v = lensDragScale(76, 10, g, 0.15)
      expect(v).toBeGreaterThanOrEqual(last - 1e-12)
      expect(v).toBeLessThanOrEqual(96 / 76 + 1e-12)
      last = v
    }
  })
})
