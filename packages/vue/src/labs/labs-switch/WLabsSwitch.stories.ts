/**
 * LABS — stories for the liquid-glass switch studies. Everything here is experimental; the
 * comparison story exists to judge the two reference behaviours against the stable WSwitch's
 * glass mode side by side, over the same refraction-rich backdrop.
 */
import type { StoryObj } from '@storybook/vue3'
import { ref } from 'vue'

type LabArgs = { modelValue: boolean; disabled: boolean; label?: string }
import WSwitch from '../../components/WSwitch/WSwitch.vue'
import WLabsSwitch from './WLabsSwitch.vue'

export default {
  title: 'Labs/Switch',
  component: WLabsSwitch,
  parameters: {
    docs: { description: { component: 'Experimental liquid-glass switch studies (Glisse + ui-layouts). Not part of the stable API — see docs/Knowledge/labs.md for the lab notebook.' } },
  },
}

const backdrop = (inner: string) => `<div class="sb-backdrop" style="min-block-size:280px">${inner}</div>`

export const Lens: StoryObj<LabArgs> = {
  name: 'Lens (Glisse study)',
  args: { modelValue: false, disabled: false, label: 'Lens study' },
  render: (args) => ({
    components: { WLabsSwitch },
    setup: () => ({ args, on: ref(args.modelValue) }),
    template: backdrop(`
      <div class="sb-col" style="align-items:center; gap: 12px">
        <WLabsSwitch v-model="on" mode="lens" :disabled="args.disabled" :label="args.label" />
        <p class="sb-label" style="margin:0">Drag the thumb — it commits past halfway; the fill flips at the midpoint. Tap toggles. {{ on ? 'ON' : 'OFF' }}</p>
      </div>`),
  }),
}

export const Expand: StoryObj<LabArgs> = {
  name: 'Expand (ui-layouts study)',
  args: { modelValue: false, disabled: false, label: 'Expand study' },
  render: (args) => ({
    components: { WLabsSwitch },
    setup: () => ({ args, on: ref(args.modelValue) }),
    template: backdrop(`
      <div class="sb-col" style="align-items:center; gap: 12px">
        <WLabsSwitch v-model="on" mode="expand" :disabled="args.disabled" :label="args.label" />
        <p class="sb-label" style="margin:0">The compact thumb expands into glass while pressed or traveling; the track turns green when enabled. {{ on ? 'ON' : 'OFF' }}</p>
      </div>`),
  }),
}

export const Comparison: StoryObj = {
  name: 'Against the stable WSwitch (glass)',
  render: () => ({
    components: { WLabsSwitch, WSwitch },
    setup: () => {
      const a = ref(false)
      const b = ref(false)
      const c = ref(false)
      return { a, b, c }
    },
    template: backdrop(`
      <div class="sb-col" style="align-items:center; gap: 20px">
        <div class="sb-row" style="align-items:center; gap: 24px">
          <div class="sb-col" style="align-items:center; gap: 8px">
            <WSwitch v-model="a" glass label="Stable" />
            <p class="sb-label" style="margin:0">stable WSwitch (glass)</p>
          </div>
          <div class="sb-col" style="align-items:center; gap: 8px">
            <WLabsSwitch v-model="b" mode="lens" label="Lens study" />
            <p class="sb-label" style="margin:0">labs · lens (Glisse)</p>
          </div>
          <div class="sb-col" style="align-items:center; gap: 8px">
            <WLabsSwitch v-model="c" mode="expand" label="Expand study" />
            <p class="sb-label" style="margin:0">labs · expand (ui-layouts)</p>
          </div>
        </div>
        <p class="sb-label" style="margin:0; max-width: 60ch">Same backdrop, three behaviours: the stable switch taps with a pressed bubble; the lens study drags a clear thumb-lens and commits past halfway; the expand study grows its thumb into glass and greens the track.</p>
      </div>`),
  }),
}
