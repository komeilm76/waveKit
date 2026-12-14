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
  /**
   * The uniform press settle (iOS 26): the scale dips by this factor while a pointer is down, on
   * the same spring as the hover, so a tilted element (whose inline transform would defeat a CSS
   * press rule) still gives way under the finger. `0` (default) is off. A press that starts on a
   * nested control (a button, link or field) does not settle the surface.
   */
  pressScale?: number
}

export function attachTilt(el: HTMLElement, options: TiltOptions = {}): () => void {
  const { max = 8, perspective = 800, scale = 1.02, disabled = () => false, pressScale = 0 } = options
  const spring = options.spring ?? fromDampingRatio(0.7, 260)
  const rx = new SpringSimulation(spring, 0, { restDelta: 0.01 })
  const ry = new SpringSimulation(spring, 0, { restDelta: 0.01 })
  const sc = new SpringSimulation(spring, 1, { restDelta: 0.0005, restSpeed: 0.001 })
  /** The press settle: 1 at rest, `pressScale` while a pointer is down (multiplied into the render). */
  const ps = new SpringSimulation(spring, 1, { restDelta: 0.0005, restSpeed: 0.001 })
  let raf = 0
  let last = 0

  function render(): void {
    const s = (sc.position * ps.position).toFixed(4)
    el.style.transform = `perspective(${perspective}px) rotateX(${rx.position.toFixed(3)}deg) rotateY(${ry.position.toFixed(3)}deg) scale(${s})`
    el.style.setProperty('--wk-tilt-x', `${rx.position.toFixed(3)}deg`)
    el.style.setProperty('--wk-tilt-y', `${ry.position.toFixed(3)}deg`)
  }

  function frame(now: number): void {
    const dt = Math.min(0.064, (now - last) / 1000 || 1 / 60)
    last = now
    const moving = [rx.step(dt), ry.step(dt), sc.step(dt), ps.step(dt)].some(Boolean)
    render()
    raf = moving ? requestAnimationFrame(frame) : 0
    if (!moving && sc.position === 1 && ps.position === 1) el.style.transform = ''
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
  /* The press settle: a pointer down anywhere on the surface dips the scale on the same spring, so
     a tilted card gives way like the FAB does (its inline transform defeats a CSS press rule). A
     press that begins on a nested control — a button, a link, a field — belongs to that control. */
  const onDown = (e: PointerEvent) => {
    if (!pressScale || disabled()) return
    if ((e.target as Element | null)?.closest('button, a, input, select, textarea, label, [role="button"], [aria-disabled="true"]')) return
    ps.setTarget(pressScale)
    kick()
  }
  const onUp = () => {
    if (ps.target !== 1) ps.setTarget(1)
    kick()
  }
  if (pressScale) {
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('pointerleave', onUp)
  }
  return () => {
    cancelAnimationFrame(raf)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerleave', onLeave)
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onUp)
    el.removeEventListener('pointerleave', onUp)
    el.style.transform = ''
    for (const v of ['--wk-tilt-x', '--wk-tilt-y', '--wk-glare-x', '--wk-glare-y', '--wk-tilt-active']) el.style.removeProperty(v)
  }
}
