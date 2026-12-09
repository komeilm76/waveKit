import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import WToolbar from '../../src/components/WToolbar/WToolbar.vue'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

function toolbar(props: Record<string, unknown> = {}, slots: Record<string, () => unknown> = {}, dir?: string) {
  const w = mount(
    defineComponent({
      setup: () => () =>
        h('div', { dir }, [
          h(WToolbar, { label: 'Actions', ...props }, {
            default: () => [h('button', { class: 'b' }, 'Edit'), h('button', { class: 'b', disabled: true }, 'Share'), h('button', { class: 'b' }, 'Delete')],
            ...slots,
          }),
        ]),
    }),
    { attachTo: document.body },
  )
  mounted.push(w)
  return { w, buttons: w.findAll('.b').map((b) => b.element as HTMLElement), root: w.find('.wk-toolbar') }
}

describe('WToolbar', () => {
  it('is a labelled toolbar with one tab stop; floating + standard + horizontal by default', () => {
    const { w, buttons, root } = toolbar()
    const bar = w.find('[role="toolbar"]')
    expect(bar.attributes()).toMatchObject({ 'aria-label': 'Actions', 'aria-orientation': 'horizontal' })
    expect([buttons[0]!.tabIndex, buttons[2]!.tabIndex]).toEqual([0, -1]) // the disabled one is skipped (not focusable)
    expect(root.classes()).toEqual(expect.arrayContaining(['wk-toolbar--floating', 'wk-toolbar--standard', 'wk-toolbar--horizontal', 'wk-toolbar--static']))
  })

  it('arrows rove (skipping disabled items), Home/End jump; RTL flips the arrows', () => {
    const { buttons } = toolbar()
    buttons[0]!.focus()
    key(buttons[0]!, 'ArrowRight')
    expect(document.activeElement).toBe(buttons[2])
    key(buttons[2]!, 'Home')
    expect(document.activeElement).toBe(buttons[0])
    mounted.splice(0).forEach((w) => w.unmount())
    const rtl = toolbar({}, {}, 'rtl')
    rtl.buttons[0]!.focus()
    key(rtl.buttons[0]!, 'ArrowLeft')
    expect(document.activeElement).toBe(rtl.buttons[2])
  })

  it('vertical floating toolbars use ↑/↓; a docked toolbar is always horizontal', () => {
    const v = toolbar({ orientation: 'vertical' })
    expect(v.w.find('[role="toolbar"]').attributes('aria-orientation')).toBe('vertical')
    v.buttons[0]!.focus()
    key(v.buttons[0]!, 'ArrowDown')
    expect(document.activeElement).toBe(v.buttons[2])
    const d = toolbar({ type: 'docked', orientation: 'vertical' })
    expect(d.w.find('[role="toolbar"]').attributes('aria-orientation')).toBe('horizontal')
    expect(d.root.classes()).toEqual(expect.arrayContaining(['wk-toolbar--docked', 'wk-toolbar--horizontal']))
  })

  it('variants: vibrant colour, fixed position', () => {
    const { root } = toolbar({ color: 'vibrant', position: 'fixed' })
    expect(root.classes()).toEqual(expect.arrayContaining(['wk-toolbar--vibrant', 'wk-toolbar--fixed']))
  })

  it('the FAB slot renders beside the toolbar, outside its roving group', () => {
    const { w, buttons } = toolbar({}, { fab: () => h('button', { class: 'fab' }, '+') })
    const fab = w.find('.wk-toolbar__fab .fab')
    expect(fab.exists()).toBe(true)
    expect(w.find('[role="toolbar"] .fab').exists()).toBe(false)
    expect((fab.element as HTMLElement).tabIndex).toBe(0)
    expect([buttons[0]!.tabIndex, buttons[2]!.tabIndex]).toEqual([0, -1]) // the disabled one is skipped (not focusable)
    expect(w.find('.wk-toolbar').classes()).toContain('wk-toolbar--with-fab')
  })

  it('hide-on-scroll hides it while scrolling down and shows it again on scroll up', async () => {
    const scroller = document.createElement('div')
    scroller.id = 'sc'
    document.body.appendChild(scroller)
    const { root } = toolbar({ hideOnScroll: true, scrollTarget: '#sc' })
    const scrollTo = async (y: number) => {
      Object.defineProperty(scroller, 'scrollTop', { configurable: true, value: y })
      scroller.dispatchEvent(new Event('scroll'))
      await new Promise((r) => requestAnimationFrame(() => r(null)))
      await nextTick()
    }
    await scrollTo(0)
    await scrollTo(200)
    await scrollTo(400)
    expect(root.classes()).toContain('wk-toolbar--hidden')
    await scrollTo(300)
    await scrollTo(150)
    expect(root.classes()).not.toContain('wk-toolbar--hidden')
  })
})
