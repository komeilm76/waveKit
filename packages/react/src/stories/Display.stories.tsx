import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { WAvatar, WBadge, WButton, WChip, WProgress } from '../index.ts'

const bell = (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor">
    <path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6V11a6 6 0 0 0-5-5.9V4a1 1 0 0 0-2 0v1.1A6 6 0 0 0 6 11v5l-2 2v1h16v-1Z" />
  </svg>
)

const meta = { title: 'Components/Display', parameters: { layout: 'padded' } } satisfies Meta
export default meta

export const Avatars: StoryObj<typeof WAvatar> = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((s, i) => (
        <WAvatar key={s} size={s} name={['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Katherine Johnson', 'Linus Torvalds'][i]} status={i % 2 ? 'online' : undefined} />
      ))}
      <WAvatar size="lg" shape="rounded" />
    </div>
  ),
}

function BadgesDemo() {
  const [n, setN] = useState(3)
  return (
    <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
      <WBadge content={n} label={`${n} notifications`}>{bell}</WBadge>
      <WBadge content={120} label="120 messages">{bell}</WBadge>
      <WBadge dot label="New activity">{bell}</WBadge>
      <WButton size="sm" variant="tonal" onClick={() => setN((x) => x + 1)}>+1</WButton>
      <WButton size="sm" variant="text" onClick={() => setN(0)}>Clear</WButton>
    </div>
  )
}
export const Badges: StoryObj = { render: () => <BadgesDemo /> }

function ProgressDemo() {
  const [v, setV] = useState(35)
  return (
    <div style={{ display: 'grid', gap: 20, maxInlineSize: 420 }}>
      <WProgress value={v} label="Upload" />
      <WProgress value={v} wavy label="Upload (wavy)" />
      <WProgress label="Loading" />
      <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
        <WProgress type="circular" value={v} label="Circular" />
        <WProgress type="circular" wavy indeterminate label="Circular wavy" />
      </div>
      <WButton variant="tonal" onClick={() => setV((x) => (x + 15) % 115)}>Advance</WButton>
    </div>
  )
}
export const Progress: StoryObj = { render: () => <ProgressDemo /> }

function ChipsDemo() {
  const [filters, setFilters] = useState<Record<string, boolean>>({ Vegan: true })
  const [tags, setTags] = useState(['react', 'vue', 'angular'])
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {['Vegan', 'Gluten-free', 'Spicy', 'Under 30 min'].map((f) => (
          <WChip key={f} variant="filter" label={f} selected={!!filters[f]} onSelectedChange={(s) => setFilters((o) => ({ ...o, [f]: s }))} />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {tags.map((t) => (
          <WChip key={t} variant="input" label={t} onRemove={() => setTags((x) => x.filter((y) => y !== t))} />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <WChip label="Add to calendar" />
        <WChip variant="suggestion" label="Open the docs" href="#" elevated />
      </div>
    </div>
  )
}
export const Chips: StoryObj = { render: () => <ChipsDemo /> }
