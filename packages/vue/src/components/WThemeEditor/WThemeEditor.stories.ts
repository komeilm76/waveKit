import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import type { ThemeOptions } from '@wavekit/core'
import WThemeEditor from './WThemeEditor.vue'

const meta = {
  title: 'Foundations/Theme editor',
  component: WThemeEditor,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Build a brand theme visually: presets, seed colours (OKLCH palettes), corner roundness and motion scheme, with a live light/dark preview of real components and a WCAG 2.2 contrast audit. Export CSS variables, W3C design tokens (DTCG 2025.10), a Figma Variables API body, CLI/Nuxt snippets or a share link. `v-model` is a plain `ThemeOptions` object.',
      },
    },
  },
} satisfies Meta<typeof WThemeEditor>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: () => ({
    components: { WThemeEditor },
    setup: () => ({ theme: ref<ThemeOptions>({}) }),
    template: `<WThemeEditor v-model="theme" sync-url />`,
  }),
}

export const StartFromPreset: Story = {
  name: 'Start from a preset (dark preview)',
  render: () => ({
    components: { WThemeEditor },
    setup: () => ({ theme: ref<ThemeOptions>({ seeds: { primary: '#e11d48', secondary: '#78716c', tertiary: '#7c3aed' }, roundness: 1.5 }) }),
    template: `<WThemeEditor v-model="theme" preview-mode="dark" title="Sunset, tuned" />`,
  }),
}

export const Narrow: Story = {
  name: 'Narrow container (phone / sidebar)',
  parameters: { docs: { description: { story: 'Layout uses a container query, so the editor stacks when *its container* is narrow, even on a desktop screen.' } } },
  render: () => ({
    components: { WThemeEditor },
    setup: () => ({ theme: ref<ThemeOptions>({}) }),
    template: `<div style="max-inline-size: 420px"><WThemeEditor v-model="theme" /></div>`,
  }),
}
