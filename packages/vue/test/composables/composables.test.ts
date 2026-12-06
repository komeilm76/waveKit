import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { useColorMode, useMediaQuery, usePointerModality, useReducedMotion, useSpring, useWindowSizeClass } from '../../src/composables/index.ts'
import { createWaveKit } from '../../src/plugin.ts'
import { setMedia, setViewport } from '../helpers.ts'

function withSetup<T>(fn: () => T, plugins: unknown[] = []) {
  let result!: T
  const w = mount(defineComponent({ setup: () => ((result = fn()), () => h('div')) }), { global: { plugins: plugins as never } })
  return { result, w }
}

describe('composables', () => {
  it('useMediaQuery reacts to changes', async () => {
    const { result } = withSetup(() => useMediaQuery('(hover: hover)'))
    expect(result.value).toBe(false)
    setMedia('(hover: hover)', true)
    await nextTick()
    expect(result.value).toBe(true)
  })

  it('useWindowSizeClass follows M3 breakpoints', async () => {
    setViewport(390)
    const { result } = withSetup(() => useWindowSizeClass())
    expect(result.value).toBe('compact')
    setViewport(700)
    await nextTick()
    expect(result.value).toBe('medium')
    setViewport(1000)
    await nextTick()
    expect(result.value).toBe('expanded')
    setViewport(1300)
    await nextTick()
    expect(result.value).toBe('large')
  })

  it('useColorMode', async () => {
    const mode = ref<'light' | 'dark' | 'auto'>('auto')
    setMedia('(prefers-color-scheme: dark)', true)
    const { result } = withSetup(() => useColorMode(mode))
    expect(result.value).toBe('dark')
    mode.value = 'light'
    await nextTick()
    expect(result.value).toBe('light')
    setMedia('(prefers-color-scheme: dark)', false)
  })

  it('useReducedMotion honours the plugin policy', () => {
    setMedia('(prefers-reduced-motion: reduce)', false)
    expect(withSetup(() => useReducedMotion()).result.value).toBe(false)
    expect(withSetup(() => useReducedMotion(), [createWaveKit({ reducedMotion: 'always' })]).result.value).toBe(true)
  })

  it('usePointerModality tracks the last input type', async () => {
    const { result } = withSetup(() => usePointerModality())
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
    await nextTick()
    expect(result.value).toBe('touch')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    await nextTick()
    expect(result.value).toBe('keyboard')
  })

  it('useSpring animates toward the target and settles', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const target = ref(0)
    const { result } = withSetup(() => useSpring(target, { spring: 'fast-spatial' }))
    expect(result.value).toBe(0)
    target.value = 100
    await nextTick()
    vi.advanceTimersByTime(48)
    expect(result.value).toBeGreaterThan(0)
    expect(result.value).toBeLessThan(100)
    vi.advanceTimersByTime(3000)
    expect(result.value).toBe(100)
    vi.useRealTimers()
  })

  it('useSpring jumps immediately under reduced motion', async () => {
    const target = ref(0)
    const { result } = withSetup(() => useSpring(target), [createWaveKit({ reducedMotion: 'always' })])
    target.value = 10
    await nextTick()
    expect((result as Ref<number>).value).toBe(10)
  })
})

describe('createWaveKit', () => {
  it('provides a reactive config and registers v-ripple', () => {
    const kit = createWaveKit({ motion: 'standard' })
    const { w } = withSetup(() => null, [kit])
    expect(kit.config.motion).toBe('standard')
    expect(w.vm.$wavekit.motion).toBe('standard')
    expect(w.vm.$.appContext.directives.ripple).toBeDefined()
  })
})
