import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WAvatar from './WAvatar.vue'

const meta = {
  title: 'Components/Avatar',
  component: WAvatar,
  args: { name: 'Ada Lovelace', size: 'lg', shape: 'circle', status: undefined, src: '' },
  argTypes: {
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    shape: { control: 'inline-radio', options: ['circle', 'rounded', 'square'] },
    status: { control: 'inline-radio', options: [undefined, 'online', 'busy', 'away', 'offline'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Image → initials → icon. Images fade in after decoding; broken URLs fall back silently. Initials get a **stable, name-derived OKLCH colour** with fixed lightness and chroma, so every generated pair has the same contrast in light and dark themes.',
      },
    },
  },
} satisfies Meta<typeof WAvatar>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Generated: Story = {
  render: () => ({
    components: { WAvatar },
    setup: () => ({ names: ['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Katherine Johnson', 'Linus Torvalds', 'Margaret Hamilton', 'Tim Berners-Lee', 'Hedy Lamarr', 'Dennis Ritchie', 'Barbara Liskov'] }),
    template: `<div class="sb-row" style="gap: 12px">
      <WAvatar v-for="(n, i) in names" :key="n" :name="n" :status="(['online','busy','away','offline'])[i % 4]" />
    </div>`,
  }),
}

export const Sizes: Story = {
  render: () => ({
    components: { WAvatar },
    template: `<div class="sb-row" style="align-items: center; gap: 12px">
      <WAvatar name="Grace Hopper" size="xs" /><WAvatar name="Grace Hopper" size="sm" /><WAvatar name="Grace Hopper" size="md" />
      <WAvatar name="Grace Hopper" size="lg" shape="rounded" /><WAvatar name="Grace Hopper" size="xl" shape="rounded" status="online" />
      <WAvatar size="lg" />
    </div>`,
  }),
}
