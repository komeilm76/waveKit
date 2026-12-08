import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { WButton, WCheckbox, WRadio, WRadioGroup, WSlider, WSwitch, WTextField } from '../index.ts'

const meta = { title: 'Components/Forms', parameters: { layout: 'padded' } } satisfies Meta
export default meta

export const TextField: StoryObj<typeof WTextField> = {
  args: { label: 'Full name', helper: 'As it appears on your ID', variant: 'filled', clearable: true },
  argTypes: { variant: { control: 'inline-radio', options: ['filled', 'outlined'] } },
  render: (args) => (
    <div style={{ display: 'grid', gap: 16, maxInlineSize: 360 }}>
      <WTextField {...args} />
      <WTextField label="Email" type="email" error="Enter a valid email" defaultValue="ada@" variant={args.variant} />
      <WTextField label="Password" type="password" defaultValue="hunter2" variant={args.variant} />
      <WTextField label="Bio" multiline rows={3} counter maxLength={160} variant={args.variant} />
      <WTextField label="Price" prefix="$" suffix="USD" inputMode="decimal" variant={args.variant} />
    </div>
  ),
}

function Controls() {
  const [wifi, setWifi] = useState(true)
  const [toppings, setToppings] = useState<string[]>(['cheese'])
  const [size, setSize] = useState('m')
  const [volume, setVolume] = useState(40)
  const all = ['cheese', 'olives', 'basil']
  const allState = toppings.length === all.length ? true : toppings.length ? 'mixed' : false
  return (
    <div style={{ display: 'grid', gap: 24, maxInlineSize: 420 }}>
      <WSwitch label="Wi-Fi" icons checked={wifi} onCheckedChange={setWifi} />
      <fieldset style={{ border: 0, padding: 0, display: 'grid', gap: 4 }}>
        <WCheckbox label="All toppings" checked={allState === true} indeterminate={allState === 'mixed'} onCheckedChange={(on) => setToppings(on ? all : [])} />
        {all.map((t) => (
          <WCheckbox key={t} label={t} value={t} checked={toppings} onCheckedChange={(v) => setToppings(v as string[])} style={{ paddingInlineStart: 24 }} />
        ))}
      </fieldset>
      <WRadioGroup label="Size" value={size} onValueChange={(v) => setSize(String(v))} orientation="horizontal" helper={`Selected: ${size}`}>
        <WRadio value="s" label="Small" />
        <WRadio value="m" label="Medium" />
        <WRadio value="l" label="Large" />
      </WRadioGroup>
      <WSlider label="Volume" value={volume} onValueChange={setVolume} format={(v) => `${v}%`} />
      <WSlider label="Steps" defaultValue={3} min={0} max={10} step={1} ticks />
      <WButton disabled={!wifi}>Submit</WButton>
    </div>
  )
}

export const SelectionControls: StoryObj = { render: () => <Controls /> }
