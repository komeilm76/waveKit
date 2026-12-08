// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMotionBinding, getSpring, registerSharedLayout, sharedLayoutCount, trackInteraction } from '../src/index.ts'

interface Fake {
  el: Element
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
  onfinish: null | (() => void)
  cancel: () => void
}
let anims: Fake[] = []
beforeEach(() => {
  anims = []
  HTMLElement.prototype.animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const a: Fake = { el: this, keyframes, options, onfinish: null, cancel: () => {} }
    anims.push(a)
    return a as unknown as Animation
  } as unknown as typeof HTMLElement.prototype.animate
})
afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate
  document.body.innerHTML = ''
})
const ptr = (type: string, pointerType = 'mouse') => {
  const e = new MouseEvent(type, { bubbles: true }) as MouseEvent & { pointerType: string }
  Object.defineProperty(e, 'pointerType', { value: pointerType })
  return e
}
const lastTransform = () => String(anims.at(-1)?.keyframes[1]?.transform)

describe('trackInteraction', () => {
  function setup() {
    const el = document.createElement('button')
    document.body.appendChild(el)
    const states: string[] = []
    const stop = trackInteraction(el, (s) => states.push(`${+s.hover}${+s.press}${+s.focus}`))
    return { el, states, stop }
  }

  it('ignores touch hover (no sticky hover on phones)', () => {
    const { el, states } = setup()
    el.dispatchEvent(ptr('pointerenter', 'touch'))
    expect(states).toEqual([])
    el.dispatchEvent(ptr('pointerenter', 'pen'))
    expect(states).toEqual(['100'])
  })

  it('releases press anywhere (pointer dragged off the element) and on cancel', () => {
    const { el, states } = setup()
    el.dispatchEvent(ptr('pointerdown'))
    document.body.dispatchEvent(ptr('pointerup'))
    el.dispatchEvent(ptr('pointerdown', 'touch'))
    window.dispatchEvent(ptr('pointercancel', 'touch'))
    expect(states).toEqual(['010', '000', '010', '000'])
  })

  it('ignores secondary mouse buttons', () => {
    const { el, states } = setup()
    const e = ptr('pointerdown')
    Object.defineProperty(e, 'button', { value: 2 })
    el.dispatchEvent(e)
    expect(states).toEqual([])
  })

  it('Enter / Space press only when the element itself is the target, no auto-repeat', () => {
    const { el, states } = setup()
    const child = document.createElement('input')
    el.appendChild(child)
    child.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(states).toEqual([])
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true }))
    el.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }))
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(states).toEqual(['010', '000', '010'])
  })

  it('focus counts only when :focus-visible; blur clears focus and press', () => {
    const { el, states } = setup()
    const matches = vi.spyOn(el, 'matches').mockReturnValue(false)
    el.focus()
    expect(states).toEqual([])
    el.blur()
    matches.mockReturnValue(true)
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    el.blur()
    expect(states).toEqual(['001', '011', '000'])
  })

  it('cleanup removes every listener', () => {
    const { el, states, stop } = setup()
    stop()
    el.dispatchEvent(ptr('pointerenter'))
    el.dispatchEvent(ptr('pointerdown'))
    expect(states).toEqual([])
  })
})

describe('createMotionBinding — state stack', () => {
  it('press > hover > base; channels nobody claims return to defaults', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    const b = createMotionBinding(el, { animate: { x: 10 }, hover: { scale: 1.1, rotate: 5 }, press: { scale: 0.9 } }, { autoStart: true })
    el.dispatchEvent(ptr('pointerenter'))
    expect(lastTransform()).toBe('translate3d(10px, 0px, 0px) rotate(5deg) scale(1.1)')
    el.dispatchEvent(ptr('pointerdown'))
    expect(lastTransform()).toBe('translate3d(10px, 0px, 0px) rotate(5deg) scale(0.9)')
    window.dispatchEvent(ptr('pointerup'))
    el.dispatchEvent(ptr('pointerleave'))
    expect(lastTransform()).toBe('translate3d(10px, 0px, 0px)')
    b.destroy()
    el.dispatchEvent(ptr('pointerenter'))
    expect(lastTransform()).toBe('translate3d(10px, 0px, 0px)')
  })

  it('exit tweens and resolves when the animation finishes', async () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    const b = createMotionBinding(el, { initial: false, animate: { opacity: 1 }, exit: { opacity: 0 } }, { autoStart: true })
    const done = b.exit()
    const a = anims.at(-1)!
    expect(a.options).toMatchObject({ duration: 200 })
    a.onfinish?.()
    await expect(done).resolves.toBe(true)
    expect(el.style.opacity).toBe('0')
  })

  it('exit without an exit pose resolves immediately', async () => {
    const el = document.createElement('div')
    const b = createMotionBinding(el, { animate: { x: 1 } }, { autoStart: false })
    await expect(b.exit()).resolves.toBe(true)
  })
})

describe('registerSharedLayout', () => {
  const spring = () => getSpring('default-spatial')
  function box(rect: Partial<DOMRect>, radius = '0px') {
    const el = document.createElement('div')
    el.style.borderRadius = radius
    document.body.appendChild(el)
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, ...rect }) as DOMRect
    return el
  }

  it('animates from the previous element and back, and counts members', () => {
    const a = box({ left: 0, top: 0, width: 100, height: 100 }, '12px')
    const b = box({ left: 100, top: 50, width: 200, height: 400 }, '24px')
    const offA = registerSharedLayout('x', a, { spring })
    expect(anims).toHaveLength(0) // nothing to come from
    const offB = registerSharedLayout('x', b, { spring })
    expect(sharedLayoutCount('x')).toBe(2)
    expect(a.style.visibility).toBe('hidden')
    expect(anims[0]!.keyframes[0]).toMatchObject({ transform: 'translate(-100px, -50px) scale(0.5, 0.25)', borderRadius: '24px / 48px' })
    offB()
    expect(a.style.visibility).toBe('')
    expect(anims[1]!.el).toBe(a)
    offA()
    expect(sharedLayoutCount('x')).toBe(0)
  })

  it('uses a recent snapshot when the old element is already gone (route change)', () => {
    const a = box({ left: 0, top: 0, width: 50, height: 50 })
    registerSharedLayout('y', a, { spring })()
    const b = box({ left: 20, top: 30, width: 100, height: 100 })
    registerSharedLayout('y', b, { spring })
    expect(anims.at(-1)!.keyframes[0]!.transform).toBe('translate(-20px, -30px) scale(0.5, 0.5)')
  })

  it('does not animate under reduced motion', () => {
    const a = box({ width: 10, height: 10 })
    const b = box({ width: 20, height: 20 })
    registerSharedLayout('z', a, { spring, reducedMotion: () => true })
    registerSharedLayout('z', b, { spring, reducedMotion: () => true })
    expect(anims).toHaveLength(0)
  })
})
