import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WKbd from './WKbd.vue'

const meta = {
  title: 'Components/Kbd',
  component: WKbd,
  args: { keys: 'mod+k', platform: 'auto' },
  argTypes: { platform: { control: 'inline-radio', options: ['auto', 'apple', 'other'] } },
  parameters: { docs: { description: { component: 'Keyboard shortcuts as nested `<kbd>` elements. `mod` is ⌘ on Apple platforms and Ctrl elsewhere (resolved after mount, so hydration is safe). Symbols are hidden from screen readers and replaced by names. A space separates a sequence ("g i").' } } },
} satisfies Meta<typeof WKbd>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Shortcuts: Story = {
  render: () => ({
    components: { WKbd },
    template: `<dl style="display: grid; grid-template-columns: max-content auto; gap: 8px 24px; font: 14px var(--wk-font-sans)">
      <dt>Search</dt><dd style="margin: 0"><WKbd keys="mod+k" /></dd>
      <dt>Save</dt><dd style="margin: 0"><WKbd keys="mod+s" platform="apple" /></dd>
      <dt>Go to inbox</dt><dd style="margin: 0"><WKbd keys="g i" /></dd>
      <dt>Close</dt><dd style="margin: 0"><WKbd>Esc</WKbd></dd>
      <dt>Move</dt><dd style="margin: 0"><WKbd keys="alt+shift+up" /></dd>
    </dl>`,
  }),
}
