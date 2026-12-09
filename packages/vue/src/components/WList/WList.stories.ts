import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WAvatar from '../WAvatar/WAvatar.vue'
import WButton from '../WButton/WButton.vue'
import WDivider from '../WDivider/WDivider.vue'
import WListItem from '../WListItem/WListItem.vue'
import type { SwipeAction } from '../WListItem/types.ts'
import WSwitch from '../WSwitch/WSwitch.vue'
import WList from './WList.vue'

const meta = {
  title: 'Components/List',
  component: WList,
  args: { dividers: false, leading: true, animated: true },
  parameters: {
    docs: {
      description: {
        component:
          'Lists with 1–3 line items, leading/trailing slots, links or buttons. **Swipe actions** (touch / pen): the row follows your finger, the action colour and icon pop when the commit point is passed (with a haptic tick on Android), releasing commits, dragging back cancels; dismissed rows fly out and the list *collapses the gap* so the rest glide up. Every swipe action is also a real button — shown on hover with a mouse and on keyboard focus.',
      },
    },
  },
} satisfies Meta<typeof WList>
export default meta
type Story = StoryObj<typeof meta>

const people = ['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Katherine Johnson', 'Linus Torvalds', 'Margaret Hamilton']
const subjects = ['Spring tokens review', 'Lunch on Friday?', 'Re: liquid glass shader', 'Flight details', 'Patch for the rail', 'Apollo checklist']

export const SwipeToArchive: Story = {
  render: (args) => ({
    components: { WList, WListItem, WAvatar, WButton },
    setup() {
      const seed = () => people.map((name, i) => ({ id: i, name, subject: subjects[i]!, read: i > 2 }))
      const mails = ref(seed())
      const log = ref('Swipe a row right to archive, left to delete (touch / pen) — or hover / Tab to the buttons.')
      const archive: SwipeAction = { value: 'archive', label: 'Archive', color: 'primary', icon: iconSvg(icons.archive) }
      const remove: SwipeAction = { value: 'delete', label: 'Delete', color: 'error', icon: iconSvg(icons.delete) }
      function onAction(id: number, a: SwipeAction, via: string) {
        const m = mails.value.find((x) => x.id === id)
        mails.value = mails.value.filter((x) => x.id !== id)
        log.value = `${a.label}d “${m?.subject}” via ${via}`
      }
      return { args, mails, archive, remove, onAction, log, reset: () => (mails.value = seed()) }
    },
    template: `<div style="max-inline-size:480px">
      <p style="min-block-size:3em">{{ log }}</p>
      <WList v-bind="args">
        <WListItem
          v-for="m in mails" :key="m.id"
          :headline="m.name" :supporting="m.subject"
          :start-action="archive" :end-action="remove"
          @click="m.read = true"
          @action="(a, via) => onAction(m.id, a, via)"
        >
          <template #leading><WAvatar :name="m.name" /></template>
          <template #trailing><span :style="{ fontWeight: m.read ? 400 : 700 }">{{ m.read ? '9:4' + m.id : 'now' }}</span></template>
        </WListItem>
      </WList>
      <WButton v-if="mails.length < 6" variant="text" @click="reset">Reset</WButton>
    </div>`,
  }),
}

export const Settings: Story = {
  args: { dividers: true, leading: true },
  render: (args) => ({
    components: { WList, WListItem, WSwitch, WDivider },
    setup: () => ({ args, wifi: ref(true), bt: ref(false), gear: iconSvg(icons.settings), mail: iconSvg(icons.mail), person: iconSvg(icons.person) }),
    template: `<div style="max-inline-size:480px">
      <WList v-bind="args">
        <WListItem key="a" headline="Account" supporting="Ada Lovelace · ada@example.com" href="#account">
          <template #leading><span v-html="person" style="display:inline-flex" /></template>
        </WListItem>
        <WListItem key="b" headline="Notifications" supporting="Mentions and direct messages" @click="() => {}">
          <template #leading><span v-html="mail" style="display:inline-flex" /></template>
        </WListItem>
        <WListItem key="c" headline="Wi-Fi" :supporting="wifi ? 'Connected' : 'Off'">
          <template #leading><span v-html="gear" style="display:inline-flex" /></template>
          <template #trailing><WSwitch v-model="wifi" aria-label="Wi-Fi" /></template>
        </WListItem>
        <WListItem key="d" overline="Advanced" headline="Developer options" supporting="Motion debugging, layout bounds, and the slow-animation multiplier for inspecting springs frame by frame." three-line disabled />
      </WList>
      <WDivider label="or" style="margin-block:16px" />
      <p style="margin:0">Dividers: in-list items are separated (inset after leading media); <code>WDivider</code> also supports a label and vertical orientation.</p>
    </div>`,
  }),
}

export const Segmented: Story = {
  args: { variant: 'segmented', leading: true },
  render: (args) => ({
    components: { WList, WListItem, WSwitch },
    setup: () => ({ args, active: ref('b'), wifi: ref(true), gear: iconSvg(icons.settings), mail: iconSvg(icons.mail), person: iconSvg(icons.person) }),
    template: `<div style="inline-size:min(420px, var(--sb-avail));display:grid;gap:16px">
      <WList v-bind="args">
        <WListItem key="a" headline="Account" supporting="ada@example.com" interactive :active="active === 'a'" @click="active = 'a'">
          <template #leading><span v-html="person" style="display:inline-flex" /></template>
        </WListItem>
        <WListItem key="b" headline="Notifications" supporting="Mentions only" interactive :active="active === 'b'" @click="active = 'b'">
          <template #leading><span v-html="mail" style="display:inline-flex" /></template>
        </WListItem>
        <WListItem key="c" headline="Wi-Fi" :supporting="wifi ? 'Connected' : 'Off'">
          <template #leading><span v-html="gear" style="display:inline-flex" /></template>
          <template #trailing><WSwitch v-model="wifi" aria-label="Wi-Fi" /></template>
        </WListItem>
      </WList>
      <WList v-bind="args" :leading="false">
        <WListItem key="x" headline="A single segmented item" supporting="Rounded on every corner" />
      </WList>
    </div>`,
  }),
}
