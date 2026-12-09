import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WButton from '../WButton/WButton.vue'
import WEmptyState from './WEmptyState.vue'

const inbox = `<svg viewBox="0 0 24 24"><path d="M5 21q-.82 0-1.41-.59Q3 19.82 3 19V5q0-.82.59-1.41Q4.18 3 5 3h14q.82 0 1.41.59Q21 4.18 21 5v14q0 .82-.59 1.41Q19.82 21 19 21Zm7-5q.95 0 1.73-.55.77-.55 1.07-1.45H19V5H5v9h4.2q.3.9 1.07 1.45Q11.05 16 12 16Z" /></svg>`
const meta = {
  title: 'Components/Empty State',
  component: WEmptyState,
  args: { title: 'Your inbox is empty', text: 'New messages will appear here.', size: 'md' },
  argTypes: { size: { control: 'inline-radio', options: ['sm', 'md'] } },
  parameters: { docs: { description: { component: 'What to show when there is nothing to show: media or a tonal icon, an optional headline, a title (heading level of your choice), text and the next action.' } } },
} satisfies Meta<typeof WEmptyState>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WEmptyState, WButton },
    setup: () => ({ args, inbox }),
    template: `<WEmptyState v-bind="args"><template #icon><span v-html="inbox" style="display: contents" /></template><template #actions><WButton>Compose</WButton></template></WEmptyState>`,
  }),
}
export const NotFound: Story = {
  render: () => ({
    components: { WEmptyState, WButton },
    template: `<WEmptyState headline="404" title="Page not found" text="The page may have moved. Check the address or go back home."><template #actions><WButton>Go home</WButton><WButton variant="text">Report a broken link</WButton></template></WEmptyState>`,
  }),
}
export const Small: Story = { args: { size: 'sm', title: 'No results', text: 'Try a different search term.' } }
