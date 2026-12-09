import { contrastRatio, createColorScheme, defaultSeeds } from '@wavekit/core'
import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = { title: 'Foundations/Color roles', parameters: { layout: 'padded' } } satisfies Meta
export default meta

const pairs = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning'].flatMap((r) => [
  [r, `on-${r}`],
  [`${r}-container`, `on-${r}-container`],
])

export const Roles: StoryObj = {
  render: () => ({
    setup() {
      const schemes = (['light', 'dark'] as const).map((mode) => {
        const s = createColorScheme(defaultSeeds, mode)
        return {
          mode,
          rows: pairs.map(([bg, fg]) => ({ bg: bg!, fg: fg!, bgHex: s[bg!]!, fgHex: s[fg!]!, ratio: contrastRatio(s[bg!]!, s[fg!]!) })),
        }
      })
      return { schemes }
    },
    template: `<div class="sb-row" style="align-items: start; gap: 32px">
      <div v-for="s in schemes" :key="s.mode" style="display: grid; grid-template-columns: repeat(2, minmax(0, 180px)); gap: 8px">
        <p class="sb-label" style="grid-column: 1 / -1">{{ s.mode }}</p>
        <div v-for="r in s.rows" :key="r.bg" :style="{ background: r.bgHex, color: r.fgHex, padding: '12px', borderRadius: '12px', font: '500 12px/1.4 var(--wk-font-sans)' }">
          {{ r.bg }}<br /><span style="opacity: .8">{{ r.bgHex }} · {{ r.ratio.toFixed(1) }}:1 {{ r.ratio >= 4.5 ? '✓ AA' : '✗' }}</span>
        </div>
      </div></div>`,
  }),
}
