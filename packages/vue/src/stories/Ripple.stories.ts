import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { vRipple } from '../directives/ripple.ts'

const meta = {
  title: 'Effects/Ripple directive',
  parameters: { docs: { description: { component: '`v-ripple` adds an ink ripple to any element. It starts from the touch point and from the centre on keyboard Enter/Space. It waits briefly on touch so scrolling does not trigger ripples, and it cancels when the pointer leaves.' } } },
} satisfies Meta
export default meta

export const Directive: StoryObj = {
  render: () => ({
    directives: { ripple: vRipple },
    template: `<div class="sb-row">
      <div v-ripple tabindex="0" role="button" style="display: grid; place-items: center; inline-size: 220px; block-size: 140px; border-radius: 24px; background: var(--wk-color-primary-container); color: var(--wk-color-on-primary-container); font: 500 14px var(--wk-font-sans); cursor: pointer">Tap / click / Enter</div>
      <div v-ripple.centered tabindex="0" role="button" style="display: grid; place-items: center; inline-size: 140px; block-size: 140px; border-radius: 50%; background: var(--wk-color-surface-container-highest); font: 500 14px var(--wk-font-sans); cursor: pointer">Centered</div>
    </div>`,
  }),
}
