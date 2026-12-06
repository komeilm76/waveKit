import { SpringSimulation, getSpring, type SpringConfig, type SpringTokenName } from '@wavekit/core'
import { getCurrentScope, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useWaveKit } from '../context.ts'
import { useReducedMotion } from './useReducedMotion.ts'

export interface UseSpringOptions {
  /** A spring token (follows the active motion scheme) or a raw spring config. */
  spring?: SpringTokenName | SpringConfig
}

/**
 * Animate a number toward a reactive target with real spring physics.
 * Interruptible: retargeting keeps velocity. Under reduced motion it jumps instantly.
 *
 * @example const x = useSpring(() => open.value ? 240 : 0, { spring: 'default-spatial' })
 */
export function useSpring(target: MaybeRefOrGetter<number>, options: UseSpringOptions = {}): Readonly<Ref<number>> {
  const config = useWaveKit()
  const reduced = useReducedMotion()
  const resolve = (): SpringConfig =>
    typeof options.spring === 'object' ? options.spring : getSpring(options.spring ?? 'default-spatial', config.motion)

  const initial = toValue(target)
  const sim = new SpringSimulation(resolve(), initial)
  const value = ref(initial)
  let raf = 0
  let last = 0

  const frame = (now: number) => {
    const dt = Math.min(0.064, (now - last) / 1000 || 1 / 60)
    last = now
    const moving = sim.step(dt)
    value.value = sim.position
    raf = moving ? requestAnimationFrame(frame) : 0
  }

  watch(
    () => toValue(target),
    (next) => {
      if (reduced.value || typeof requestAnimationFrame === 'undefined') {
        sim.jumpTo(next)
        value.value = next
        return
      }
      sim.config = resolve()
      sim.setTarget(next)
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    },
  )

  if (getCurrentScope()) onScopeDispose(() => cancelAnimationFrame(raf))
  return value
}
