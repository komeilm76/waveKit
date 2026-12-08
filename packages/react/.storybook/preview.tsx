import type { Preview } from '@storybook/react-vite'
import { WThemeProvider } from '../src/index.ts'
import '../src/styles.css'
import './preview.css'

/** Same toolbar, viewports and a11y gate as the Vue Storybook, so both can be reviewed side by side. */
const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Colour scheme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
          { value: 'auto', title: 'System', icon: 'browser' },
        ],
        dynamicTitle: true,
      },
    },
    motion: {
      description: 'Motion personality (spring scheme)',
      toolbar: {
        title: 'Motion',
        icon: 'lightning',
        items: [
          { value: 'expressive', title: 'Expressive (bouncy)' },
          { value: 'standard', title: 'Standard (calm)' },
        ],
        dynamicTitle: true,
      },
    },
    reducedMotion: {
      description: 'Reduced-motion policy',
      toolbar: {
        title: 'Reduced motion',
        icon: 'accessibility',
        items: [
          { value: 'user', title: 'Follow OS' },
          { value: 'always', title: 'Force reduced' },
        ],
        dynamicTitle: true,
      },
    },
    dir: {
      description: 'Text direction',
      toolbar: {
        title: 'Direction',
        icon: 'transfer',
        items: [
          { value: 'ltr', title: 'LTR' },
          { value: 'rtl', title: 'RTL' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light', motion: 'expressive', reducedMotion: 'user', dir: 'ltr' },
  decorators: [
    (Story, ctx) => (
      <WThemeProvider
        className={['sb-wk-root', ctx.parameters.layout === 'fullscreen' ? 'sb-wk-root--full' : ''].join(' ').trim()}
        theme={ctx.globals.theme}
        motion={ctx.globals.motion}
        reducedMotion={ctx.globals.reducedMotion}
        dir={ctx.globals.dir}
      >
        <Story />
      </WThemeProvider>
    ),
  ],
  parameters: {
    layout: 'centered',
    controls: { expanded: true, sort: 'requiredFirst' },
    a11y: { test: 'error' },
    viewport: {
      options: {
        phone: { name: 'Phone (390×844)', styles: { width: '390px', height: '844px' }, type: 'mobile' },
        foldable: { name: 'Foldable (673×841)', styles: { width: '673px', height: '841px' }, type: 'tablet' },
        tablet: { name: 'Tablet (820×1180)', styles: { width: '820px', height: '1180px' }, type: 'tablet' },
        tabletLandscape: { name: 'Tablet landscape (1180×820)', styles: { width: '1180px', height: '820px' }, type: 'tablet' },
        laptop: { name: 'Laptop (1440×900)', styles: { width: '1440px', height: '900px' }, type: 'desktop' },
      },
    },
    options: {
      storySort: { order: ['Introduction', 'Components', 'Effects'] },
    },
  },
  tags: ['autodocs'],
}

export default preview
