import type { Meta, StoryObj } from '@storybook/vue3-vite'
import WButton from '../components/WButton/WButton.vue'
import WChip from '../components/WChip/WChip.vue'
import WSwitch from '../components/WSwitch/WSwitch.vue'
import WTextField from '../components/WTextField/WTextField.vue'
import WThemeProvider from '../components/WThemeProvider/WThemeProvider.vue'

const meta = { title: 'Foundations/Modes', parameters: { layout: 'padded' } } satisfies Meta
export default meta

/**
 * **The mode matrix — colour mode × glass × density in one view.**
 *
 * Every cell is a nested `WThemeProvider` (theme `light` / `dark`, glass on/off) over the striped
 * wallpaper, holding the same control stack at `default` and `compact` density: a filled, a tonal
 * and a text button, a selected filter chip, a glass field, a switch. What to look for, per cell:
 *
 * - **Contrast survives the mode**: dark glass keeps white text over photos (the `'dark'` tint's
 *   contract); light glass keeps the theme's ink over its clear wash.
 * - **Glass reaches every family** through the provider's site-wide setting — no component sets
 *   `glass` here — and `prefers-reduced-transparency` still opts the whole stack out.
 * - **The states keep their layers in both modes**: hover/focus/pressed reads on filled, tonal
 *   and text alike; the disabled button dims; the selected chip is the container colour.
 * - **Density composes identically in both modes** — the ladder is geometry, not colour.
 */
export const Matrix: StoryObj = {
  render: () => ({
    components: { WButton, WChip, WSwitch, WTextField, WThemeProvider },
    setup() {
      const cells = [
        { mode: 'light', glass: false, title: 'Light · plain' },
        { mode: 'light', glass: true, title: 'Light · glass' },
        { mode: 'dark', glass: false, title: 'Dark · plain' },
        { mode: 'dark', glass: true, title: 'Dark · glass' },
      ] as const
      return { cells }
    },
    template: `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 24px">
      <section v-for="c in cells" :key="c.title" style="display: grid; gap: 12px; align-content: start">
        <p class="sb-label" style="margin: 0">{{ c.title }}</p>
        <WThemeProvider :theme="c.mode" :glass="c.glass" :app="false" style="display: grid; gap: 12px; padding: 20px; border-radius: 20px; background: var(--wk-color-surface)">
          <div>
            <div class="sb-row">
              <WButton>Filled</WButton>
              <WButton variant="tonal">Tonal</WButton>
              <WButton variant="text">Text</WButton>
              <WButton disabled>Disabled</WButton>
            </div>
            <div class="sb-row" style="margin-block-start: 12px">
              <WChip variant="filter" label="Selected" :selected="true" />
              <WChip label="Assist" />
              <WChip label="Colored" color="success" />
            </div>
          </div>
          <div data-density="compact">
            <p class="sb-label" style="margin: 0 0 8px">compact</p>
            <div class="sb-row">
              <WButton>Filled</WButton>
              <WButton variant="tonal">Tonal</WButton>
              <WButton variant="text">Text</WButton>
            </div>
            <div class="sb-row" style="margin-block-start: 12px">
              <WChip variant="filter" label="Selected" :selected="true" />
              <WChip label="Assist" />
            </div>
          </div>
          <div class="sb-row" style="align-items: start">
            <WTextField label="Email" helper="Glass field" style="max-inline-size: 220px" />
            <WSwitch label="Notifications" :model-value="true" />
          </div>
        </WThemeProvider>
      </section>
    </div>`,
  }),
}
