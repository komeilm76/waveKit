import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { logicalPlacement, useFloating } from '../../src/composables/useFloating.ts'

describe('useFloating', () => {
  it('logicalPlacement mirrors start/end of top/bottom placements in RTL only', () => {
    expect(logicalPlacement('bottom-start', true)).toBe('bottom-end')
    expect(logicalPlacement('top-end', true)).toBe('top-start')
    expect(logicalPlacement('bottom', true)).toBe('bottom')
    expect(logicalPlacement('right-start', true)).toBe('right-start') // sides stay physical
    expect(logicalPlacement('bottom-start', false)).toBe('bottom-start')
  })

  it('bottom-start lines the surface up with the anchor’s right edge in RTL', async () => {
    const place = async (dir: 'ltr' | 'rtl') => {
      const host = document.createElement('div')
      host.setAttribute('dir', dir)
      document.body.appendChild(host)
      let fl!: ReturnType<typeof useFloating>
      const Comp = defineComponent({
        setup() {
          const a = ref<HTMLElement | null>(null)
          const f = ref<HTMLElement | null>(null)
          fl = useFloating(a, f, true, { placement: 'bottom-start', offset: 0 })
          return () => h('div', [h('button', { ref: a }), h('div', { ref: f, class: 'fl' })])
        },
      })
      const w = mount(Comp, { attachTo: host })
      const [anchor, floating] = [w.get('button').element as HTMLElement, w.get('.fl').element as HTMLElement]
      vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 300, y: 100, width: 100, height: 40 }))
      vi.spyOn(floating, 'offsetWidth', 'get').mockReturnValue(250)
      vi.spyOn(floating, 'offsetHeight', 'get').mockReturnValue(100)
      fl.update()
      await nextTick()
      const left = fl.styles.value.left
      w.unmount()
      host.remove()
      return left
    }
    expect(await place('ltr')).toBe('300px') // left edges aligned
    expect(await place('rtl')).toBe('150px') // right edges aligned: 400 − 250
  })
})
