import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { WButton, WDialog, WTabs, WTextField, WTooltip, type DialogCloseReason } from '../index.ts'

const meta = { title: 'Components/Navigation & overlays', parameters: { layout: 'padded' } } satisfies Meta
export default meta

const items = [
  { value: 'overview', label: 'Overview' },
  { value: 'specs', label: 'Specs', badge: 2 },
  { value: 'reviews', label: 'Reviews' },
  { value: 'faq', label: 'FAQ', disabled: true },
]

export const Tabs: StoryObj<typeof WTabs> = {
  args: { variant: 'primary', align: 'start', activation: 'auto', swipeable: true },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary'] },
    align: { control: 'inline-radio', options: ['start', 'center', 'stretch'] },
    activation: { control: 'inline-radio', options: ['auto', 'manual'] },
  },
  render: (args) => (
    <div style={{ maxInlineSize: 560 }}>
      <WTabs {...args} items={items} label="Product">
        {(item) => (
          <p style={{ padding: 16 }}>
            {item.label} — swipe horizontally on touch, use ←/→ on a keyboard. The indicator&apos;s edges travel on different springs.
          </p>
        )}
      </WTabs>
    </div>
  ),
}

export const Tooltips: StoryObj<typeof WTooltip> = {
  render: () => (
    <div style={{ display: 'flex', gap: 16, padding: 48 }}>
      {(['top', 'bottom', 'left', 'right'] as const).map((p) => (
        <WTooltip key={p} text={`Placed ${p}`} placement={p}>
          <WButton variant="tonal">{p}</WButton>
        </WTooltip>
      ))}
    </div>
  ),
}

function DialogDemo({ glass = false }: { glass?: boolean }) {
  const [last, setLast] = useState<DialogCloseReason | null>(null)
  return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
      <WDialog
        title="Rename file"
        description="Phones get a draggable bottom sheet; larger screens get a centred dialog that grows from the button."
        glass={glass}
        onClose={setLast}
        activator={(p) => <WButton {...p}>Rename…</WButton>}
        actions={(close) => (
          <>
            <WButton variant="text" onClick={() => close()}>
              Cancel
            </WButton>
            <WButton onClick={() => close('action')}>Save</WButton>
          </>
        )}
      >
        <WTextField label="File name" defaultValue="report-final.pdf" />
      </WDialog>
      <small>Last close reason: {last ?? '—'}</small>
    </div>
  )
}

export const Dialog: StoryObj = { render: () => <DialogDemo /> }
export const GlassDialog: StoryObj = { render: () => <DialogDemo glass /> }
