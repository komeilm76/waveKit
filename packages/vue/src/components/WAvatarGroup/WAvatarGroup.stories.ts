import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WAvatar from '../WAvatar/WAvatar.vue'
import WAvatarGroup from './WAvatarGroup.vue'

const people = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Katherine Johnson', 'Linus Torvalds', 'Margaret Hamilton']
const meta = {
  title: 'Components/Avatar Group',
  component: WAvatarGroup,
  args: { max: 4, size: 'md', spacing: 'normal', label: 'Editors' },
  argTypes: { size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] }, spacing: { control: 'inline-radio', options: ['tight', 'normal', 'loose'] } },
  parameters: { docs: { description: { component: 'Overlapping avatars with a surface-coloured ring. `max` adds a "+N" avatar with an accessible name ("and 3 more").' } } },
} satisfies Meta<typeof WAvatarGroup>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WAvatarGroup, WAvatar },
    setup: () => ({ args, people }),
    template: `<WAvatarGroup v-bind="args"><WAvatar v-for="p in people" :key="p" :name="p" :size="args.size" /></WAvatarGroup>`,
  }),
}
