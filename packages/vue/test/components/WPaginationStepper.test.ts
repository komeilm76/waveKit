import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import WPagination from '../../src/components/WPagination/WPagination.vue'
import WSkeleton from '../../src/components/WSkeleton/WSkeleton.vue'
import WStepper from '../../src/components/WStepper/WStepper.vue'
import { setViewport } from '../helpers.ts'

const mounted: VueWrapper[] = []
const track = <T extends VueWrapper>(w: T) => (mounted.push(w), w)
const key = (el: Element, k: string, init: KeyboardEventInit = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
const flush = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}
beforeEach(() => setViewport(1280))
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

describe('WSkeleton', () => {
  it('is hidden from assistive tech and renders lines with a shorter last line', () => {
    const w = track(mount(WSkeleton, { props: { lines: 3 } }))
    expect(w.attributes('aria-hidden')).toBe('true')
    const lines = w.findAll('.wk-skeleton__line, .wk-skeleton')
    expect(lines.length).toBeGreaterThanOrEqual(3)
    expect(w.html()).toContain('60%')
  })
  it('applies shape, size and animation modifiers', () => {
    const w = track(mount(WSkeleton, { props: { shape: 'circle', width: '40px', animation: 'pulse' } }))
    expect(w.classes().join(' ')).toMatch(/circle/)
    expect(w.classes().join(' ')).toMatch(/pulse/)
    expect(w.attributes('style')).toContain('40px')
  })
})

describe('WPagination', () => {
  function mountPager(props: Record<string, unknown> = {}, start = 1) {
    const page = ref(start)
    const w = track(
      mount(
        defineComponent({
          setup: () => () => h(WPagination, { pageCount: 20, page: page.value, 'onUpdate:page': (p: number) => (page.value = p), ...props }),
        }),
        { attachTo: document.body },
      ),
    )
    return { w, page, buttons: () => w.findAll('.wk-pagination__button') }
  }

  it('is a labelled nav with aria-current on the current page', () => {
    const { w } = mountPager({ label: 'Results pages' }, 5)
    expect(w.find('nav').attributes('aria-label')).toBe('Results pages')
    expect(w.find('[aria-current="page"]').text()).toBe('5')
  })

  it('keeps a constant number of items as the page changes', async () => {
    const { w, page } = mountPager()
    const count = () => w.findAll('.wk-pagination__list > li').length
    const first = count()
    for (const p of [2, 5, 10, 17, 20]) {
      page.value = p
      await nextTick()
      expect(count()).toBe(first)
    }
  })

  it('navigates with arrows, numbers and disables the edges', async () => {
    const { w, page } = mountPager()
    const prev = w.find('[aria-label="Previous page"]')
    expect(prev.attributes('disabled')).toBeDefined()
    await w.find('[aria-label="Next page"]').trigger('click')
    expect(page.value).toBe(2)
    await w.find('[aria-label="Page 20"]').trigger('click')
    expect(page.value).toBe(20)
    expect(w.find('[aria-label="Next page"]').attributes('disabled')).toBeDefined()
  })

  it('derives the page count from total + pageSize', () => {
    const { w } = mountPager({ pageCount: undefined, total: 95, pageSize: 10 })
    expect(w.find('[aria-label="Page 10"]').exists()).toBe(true)
    expect(w.find('[aria-label="Page 11"]').exists()).toBe(false)
  })

  it('roves focus with arrow keys and Home/End', async () => {
    const { w } = mountPager({}, 3)
    const current = w.find<HTMLElement>('[aria-current="page"]').element
    current.focus()
    key(current, 'ArrowRight')
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('Page 4')
    key(document.activeElement!, 'End')
    await flush()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Page 20')
    expect(w.find('[aria-current="page"]').text()).toBe('20')
    key(document.activeElement!, 'Home')
    await flush()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Page 1')
  })

  it('shows "Page X of Y" in compact mode and on phones', async () => {
    const { w } = mountPager({ variant: 'compact' }, 3)
    expect(w.find('.wk-pagination__status').text()).toBe('Page 3 of 20')
    setViewport(400)
    const phone = mountPager({}, 2)
    await nextTick()
    expect(phone.w.find('.wk-pagination__status').exists()).toBe(true)
  })
})

describe('WStepper', () => {
  const steps = [{ title: 'Account' }, { title: 'Profile', optional: true }, { title: 'Plan' }, { title: 'Review' }]
  function mountStepper(props: Record<string, unknown> = {}, start = 0) {
    const step = ref(start)
    const w = track(
      mount(
        defineComponent({
          setup: () => () =>
            h(
              WStepper,
              { steps, modelValue: step.value, 'onUpdate:modelValue': (v: number) => (step.value = v), ...props },
              { default: (p: { step: { title: string }; next: () => void; prev: () => void }) => h('div', [h('p', `Panel ${p.step.title}`), h('button', { class: 'next', onClick: p.next }, 'Next'), h('button', { class: 'prev', onClick: p.prev }, 'Back')]) },
            ),
        }),
        { attachTo: document.body },
      ),
    )
    return { w, step }
  }

  it('marks the current step and exposes position text', () => {
    const { w } = mountStepper({}, 1)
    expect(w.find('[aria-current="step"]').text()).toContain('Profile')
    expect(w.text()).toContain('Step 2 of 4')
    expect(w.text()).toContain('Optional')
  })

  it('next/prev move between steps and focus the new panel', async () => {
    const { w, step } = mountStepper()
    await w.find('.next').trigger('click')
    await flush()
    expect(step.value).toBe(1)
    expect(w.text()).toContain('Panel Profile')
    expect(document.activeElement?.classList.contains('wk-stepper__panel')).toBe(true)
    await w.find('.prev').trigger('click')
    await flush()
    expect(step.value).toBe(0)
  })

  it('linear mode blocks jumping ahead but allows going back', async () => {
    const { w, step } = mountStepper({ linear: true }, 2)
    const headers = w.findAll('.wk-stepper__header')
    expect(headers[3]!.element.tagName).toBe('DIV')
    await headers[0]!.trigger('click')
    expect(step.value).toBe(0)
  })

  it('non-linear mode lets you jump to any step; completed steps show a check', async () => {
    const { w, step } = mountStepper({ linear: false }, 2)
    expect(w.findAll('.wk-stepper__step--done').length).toBe(2)
    await w.findAll('.wk-stepper__header')[3]!.trigger('click')
    expect(step.value).toBe(3)
  })

  it('errors are announced and styled', () => {
    const { w } = mountStepper({ steps: [{ title: 'A', completed: true }, { title: 'B', error: 'Card declined' }, { title: 'C' }] }, 1)
    expect(w.find('.wk-stepper__step--error').text()).toContain('Card declined')
  })

  it('orientation auto becomes vertical on phones', async () => {
    setViewport(400)
    const { w } = mountStepper()
    await nextTick()
    expect(w.find('.wk-stepper--vertical').exists()).toBe(true)
    expect(w.text()).toContain('Panel Account')
  })

  it('exposes goTo()', async () => {
    const r = ref<InstanceType<typeof WStepper> | null>(null)
    const step = ref(0)
    track(mount(defineComponent({ setup: () => () => h(WStepper, { ref: r, steps, linear: false, modelValue: step.value, 'onUpdate:modelValue': (v: number) => (step.value = v) }) }), { attachTo: document.body }))
    r.value!.goTo(2)
    expect(step.value).toBe(2)
  })
})
