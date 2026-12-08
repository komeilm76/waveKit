/**
 * 3D tilt with perspective and a moving glare highlight, driven by springs.
 *
 *  - Only reacts to hover-capable pointers (mouse, pen). Touch users scroll over cards; tilting
 *    under a finger feels broken, so touch is ignored by design.
 *  - Springs (not CSS transitions) keep velocity, so fast mouse movements never "snap".
 *  - Exposes CSS variables so any element can react:
 *      --wk-tilt-x / --wk-tilt-y   (deg)  current rotation
 *      --wk-glare-x / --wk-glare-y (%)    pointer position for a radial glare
 *      --wk-tilt-active            (0|1)
 */
import { SpringSimulation, fromDampingRatio, type SpringConfig } from '../motion/spring.ts'

export interface TiltOptions {
  /** Maximum rotation in degrees. */
  max?: number
  /** CSS perspective distance in px. */
  perspective?: number
  /** Scale while hovered. */
  scale?: number
  spring?: SpringConfig
  disabled?: () => boolean
}

export function attachTilt(el: HTMLElement, options: TiltOptions = {}): () => void {
  const { max = 8, perspective = 800, scale = 1.02, disabled = () => false } = options
  const spring = options.spring ?? fromDampingRatio(0.7, 260)
  const rx = new SpringSimulation(spring, 0, { restDelta: 0.01 })
  const ry = new SpringSimulation(spring, 0, { restDelta: 0.01 })
  const sc = new SpringSimulation(spring, 1, { restDelta: 0.0005, restSpeed: 0.001 })
  let raf = 0
  let last = 0

  function render(): void {
    el.style.transform = `perspective(${perspective}px) rotateX(${rx.position.toFixed(3)}deg) rotateY(${ry.position.toFixed(3)}deg) scale(${sc.position.toFixed(4)})`
    el.style.setProperty('--wk-tilt-x', `${rx.position.toFixed(3)}deg`)
    el.style.setProperty('--wk-tilt-y', `${ry.position.toFixed(3)}deg`)
  }

  function frame(now: number): void {
    const dt = Math.min(0.064, (now - last) / 1000 || 1 / 60)
    last = now
    const moving = [rx.step(dt), ry.step(dt), sc.step(dt)].some(Boolean)
    render()
    raf = moving ? requestAnimationFrame(frame) : 0
    if (!moving && sc.position === 1) el.style.transform = ''
  }

  function kick(): void {
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }

  let active = false

  function onMove(e: PointerEvent): void {
    if (e.pointerType === 'touch') return
    if (disabled()) {
      // Disabled mid-hover: relax back to rest instead of freezing at the last angle.
      if (active) onLeave()
      return
    }
    const rect = el.getBoundingClientRect()
    // A zero-size box (display:none, collapsing, detached) would yield NaN targets — springs then
    // never settle and the rAF loop would run forever.
    if (!(rect.width > 0 && rect.height > 0)) return
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    active = true
    rx.setTarget((0.5 - py) * 2 * max)
    ry.setTarget((px - 0.5) * 2 * max)
    sc.setTarget(scale)
    el.style.setProperty('--wk-glare-x', `${(px * 100).toFixed(1)}%`)
    el.style.setProperty('--wk-glare-y', `${(py * 100).toFixed(1)}%`)
    el.style.setProperty('--wk-tilt-active', '1')
    kick()
  }

  function onLeave(): void {
    active = false
    rx.setTarget(0)
    ry.setTarget(0)
    sc.setTarget(1)
    el.style.setProperty('--wk-tilt-active', '0')
    kick()
  }

  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerleave', onLeave)
  return () => {
    cancelAnimationFrame(raf)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerleave', onLeave)
    el.style.transform = ''
    for (const v of ['--wk-tilt-x', '--wk-tilt-y', '--wk-glare-x', '--wk-glare-y', '--wk-tilt-active']) el.style.removeProperty(v)
  }
}
