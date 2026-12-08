import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import WPagination from './WPagination.vue'

const meta = {
  title: 'Data/Pagination',
  component: WPagination,
  args: { pageCount: 20, siblings: 1, boundaries: 1, variant: 'auto' },
  argTypes: { variant: { control: 'inline-radio', options: ['auto', 'full', 'compact'] } },
  parameters: {
    docs: {
      description: {
        component:
          'Page navigation in a `<nav>` landmark with `aria-current="page"`. The number of buttons is **constant** (ellipses take the place of hidden pages), so targets never jump under the pointer as you click through pages. Arrow keys move between buttons (mirrored in RTL), Home/End jump to the first/last page. On phones it collapses to ‹ Page 3 of 20 › with 48 px targets.',
      },
    },
  },
} satisfies Meta<typeof WPagination>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WPagination },
    setup: () => ({ args, page: ref(1) }),
    template: `<div><WPagination v-bind="args" v-model:page="page" /><p>Page: {{ page }}</p></div>`,
  }),
}
export const Compact: Story = { ...Playground, args: { variant: 'compact' } }
export const FromTotal: Story = {
  render: () => ({
    components: { WPagination },
    setup: () => ({ page: ref(5) }),
    template: `<WPagination v-model:page="page" :total="1234" :page-size="25" :siblings="2" variant="full" />`,
  }),
}
