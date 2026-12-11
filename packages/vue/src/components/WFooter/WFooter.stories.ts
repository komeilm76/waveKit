import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { ref } from 'vue'
import { iconSvg, icons } from '../../stories/icons.ts'
import WButton from '../WButton/WButton.vue'
import { demoNavItems } from '../WNavigationScaffold/nav-story-data.ts'
import WNavigationScaffold from '../WNavigationScaffold/WNavigationScaffold.vue'
import WFooter from './WFooter.vue'
import WFooterLinks from './WFooterLinks.vue'
import type { FooterLink } from './WFooterLinks.vue'

const columns: Array<{ title: string; items: FooterLink[] }> = [
  { title: 'Product', items: [{ label: 'Features', href: '#features' }, { label: 'Pricing', href: '#pricing', current: true }, { label: 'Changelog', href: '#changelog' }, { label: 'Roadmap', href: '#roadmap' }] },
  { title: 'Resources', items: [{ label: 'Documentation', href: '#docs' }, { label: 'Guides', href: '#guides' }, { label: 'GitHub', href: 'https://github.com/', external: true }] },
  { title: 'Company', items: [{ label: 'About', href: '#about' }, { label: 'Careers', href: '#careers' }, { label: 'Contact', href: '#contact' }] },
  { title: 'Legal', items: [{ label: 'Privacy', href: '#privacy' }, { label: 'Terms', href: '#terms' }, { label: 'Cookies', href: '#cookies' }] },
]
const brand = `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M2 20c4-8 8-8 12 0s8 8 12 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`

const meta = {
  title: 'Navigation/Footer',
  component: WFooter,
  args: { color: 'surface', dense: false, maxWidth: 1100, as: 'footer' },
  argTypes: {
    color: { control: 'inline-radio', options: ['surface', 'surface-container', 'inverse'] },
    as: { control: 'inline-radio', options: ['footer', 'div'] },
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      // A footer belongs at the end of a page: each story gets its own frame, so the page height and
      // the scaffold's fixed bottom bar stay inside it instead of spreading over the docs page.
      story: { inline: false, height: '600px' },
      description: {
        component:
          'The closing band of a page: brand (`start`), link columns (WFooterLinks: a heading and a list, as many columns as fit) and a bottom bar (`legal`, `end`). It is a `<footer>`, the `contentinfo` landmark at the top level; in WNavigationScaffold use its `footer` slot.',
      },
    },
  },
} satisfies Meta<typeof WFooter>
export default meta
type Story = StoryObj<typeof meta>

const site = `
  <template #start>
    <div style="display: flex; align-items: center; gap: 8px; color: var(--wk-color-primary); font: 500 var(--wk-type-title-lg-size) / 1.2 var(--wk-font-sans)"><span v-html="brand" style="display: inline-flex" />WaveKit</div>
    <p style="margin: 12px 0 0">Expressive, accessible components for Vue and React.</p>
  </template>
  <WFooterLinks v-for="c in columns" :key="c.title" :title="c.title" :items="c.items" />
  <template #legal><span>© 2026 WaveKit</span><a href="#imprint">Imprint</a><a href="#accessibility">Accessibility statement</a></template>
  <template #end>
    <WButton variant="text" color="neutral" icon aria-label="Share"><span v-html="share" /></WButton>
    <WButton variant="text" color="neutral" icon aria-label="Newsletter"><span v-html="mail" /></WButton>
  </template>`

export const Playground: Story = {
  render: (args) => ({
    components: { WFooter, WFooterLinks, WButton },
    setup: () => ({ args, columns, brand, share: iconSvg(icons.share), mail: iconSvg(icons.mail) }),
    template: `<div style="min-block-size: 100vh; display: flex; flex-direction: column">
      <div style="flex: 1; padding: 24px clamp(16px, 4vw, 48px); font-family: var(--wk-font-sans); color: var(--wk-color-on-surface-variant)">Page content…</div>
      <WFooter v-bind="args">${site}</WFooter>
    </div>`,
  }),
}

export const Inverse: Story = { ...Playground, args: { color: 'inverse' } }

/** One row: just the bottom bar. */
export const Dense: Story = {
  parameters: { docs: { story: { height: '160px' } } },
  render: () => ({
    components: { WFooter, WButton },
    template: `<div style="min-block-size: 100vh; display: flex; flex-direction: column; justify-content: flex-end">
      <WFooter dense>
        <template #legal><span>© 2026 Acme Inc.</span><a href="#privacy">Privacy</a><a href="#terms">Terms</a></template>
        <template #end><WButton variant="text" size="sm">English</WButton></template>
      </WFooter>
    </div>`,
  }),
}

/** In a compact scaffold the footer follows `<main>` and clears the bottom navigation bar. */
export const InScaffold: Story = {
  parameters: { docs: { story: { height: '640px' } } },
  render: () => ({
    components: { WNavigationScaffold, WFooter, WFooterLinks },
    setup: () => ({ items: demoNavItems, v: ref<string | number | null>('inbox'), columns: columns.slice(0, 2) }),
    template: `<WNavigationScaffold v-model="v" :items="items" title="WaveKit Mail" layout="bar" :hide-bar-on-scroll="false">
      <div style="padding: 16px"><p v-for="n in 12" :key="n">Message {{ n }}</p></div>
      <template #footer>
        <WFooter dense>
          <WFooterLinks v-for="c in columns" :key="c.title" :title="c.title" :items="c.items" />
          <template #legal><span>© 2026 WaveKit Mail</span></template>
        </WFooter>
      </template>
    </WNavigationScaffold>`,
  }),
}
