import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { WAspectRatio, WButton, WCard, WDivider, WGlass, WSpinner, WTransition, transitionPresets, type TransitionPreset } from '../index.ts'

const icon = (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="currentColor">
    <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
  </svg>
)

const meta = {
  title: 'Components/Button',
  component: WButton,
  args: { children: 'Save changes', variant: 'filled', color: 'primary', size: 'md', shape: 'round' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['filled', 'tonal', 'outlined', 'text', 'elevated', 'glass'] },
    color: { control: 'select', options: ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'neutral'] },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    shape: { control: 'inline-radio', options: ['round', 'square'] },
  },
} satisfies Meta<typeof WButton>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Variants: Story = {
  render: (args) => (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {(['filled', 'tonal', 'outlined', 'text', 'elevated', 'glass'] as const).map((v) => (
        <WButton key={v} {...args} variant={v}>
          {v}
        </WButton>
      ))}
    </div>
  ),
}

export const WithIcons: Story = {
  render: (args) => (
    <div style={{ display: 'flex', gap: 12 }}>
      <WButton {...args} leading={icon}>
        Add item
      </WButton>
      <WButton {...args} icon aria-label="Add" leading={icon} />
      <WButton {...args} loading loadingLabel="Saving">
        Save
      </WButton>
    </div>
  ),
}

export const Spinner: StoryObj<typeof WSpinner> = {
  render: () => (
    <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
      <WSpinner />
      <WSpinner size="2.5rem" thickness={3} label="Loading results" />
    </div>
  ),
}

export const CardsWithTilt: StoryObj<typeof WCard> = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, width: 'min(760px, 90vw)' }}>
      {(['elevated', 'filled', 'outlined', 'glass'] as const).map((v) => (
        <WCard
          key={v}
          variant={v}
          tilt
          interactive
          mediaRatio="16:9"
          media={<div style={{ background: 'linear-gradient(135deg, var(--wk-color-primary), var(--wk-color-tertiary))', inlineSize: '100%', blockSize: '100%' }} />}
          header={<strong style={{ textTransform: 'capitalize' }}>{v}</strong>}
          actions={<WButton variant="text">Open</WButton>}
        >
          Hover with a mouse to tilt; tap on touch for the pressed state.
        </WCard>
      ))}
    </div>
  ),
}

export const AspectRatio: StoryObj<typeof WAspectRatio> = {
  render: () => (
    <div style={{ display: 'flex', gap: 16, alignItems: 'start' }}>
      {['1:1', '4:3', '16:9'].map((r) => (
        <div key={r} style={{ inlineSize: 160 }}>
          <WAspectRatio ratio={r} style={{ background: 'var(--wk-color-surface-container-high)', borderRadius: 12, display: 'grid', placeItems: 'center' }}>
            <span>{r}</span>
          </WAspectRatio>
        </div>
      ))}
    </div>
  ),
}

export const Glass: StoryObj<typeof WGlass> = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div style={{ minBlockSize: 420, display: 'grid', placeItems: 'center', background: 'conic-gradient(from 200deg, #4f46e5, #0ea5e9, #e11d48, #f59e0b, #4f46e5)' }}>
      <WGlass radius={32} style={{ padding: 32, inlineSize: 'min(420px, 85vw)' }}>
        <h3 style={{ margin: 0 }}>Liquid glass</h3>
        <p>Real refraction via SVG displacement in Chromium; a frosted fallback elsewhere.</p>
      </WGlass>
    </div>
  ),
}

function TransitionsDemo() {
  const [show, setShow] = useState(true)
  const [name, setName] = useState<TransitionPreset>('fade-up')
  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'center' }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', maxInlineSize: 560 }}>
        {transitionPresets.map((p) => (
          <WButton key={p} size="sm" variant={p === name ? 'filled' : 'tonal'} onClick={() => setName(p)}>
            {p}
          </WButton>
        ))}
      </div>
      <WButton variant="outlined" onClick={() => setShow((s) => !s)}>
        {show ? 'Hide' : 'Show'}
      </WButton>
      <div style={{ blockSize: 140, display: 'grid', placeItems: 'center', perspective: 800 }}>
        <WTransition show={show} name={name}>
          <WCard variant="filled" style={{ inlineSize: 220 }}>
            {name}
          </WCard>
        </WTransition>
      </div>
      <WDivider label="spring-timed" />
    </div>
  )
}

export const Transitions: StoryObj = { render: () => <TransitionsDemo /> }
