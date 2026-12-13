import { setup, type Preview } from '@storybook/vue3-vite'
import { h, onMounted, onUpdated, ref } from 'vue'
import WThemeProvider from '../src/components/WThemeProvider/WThemeProvider.vue'
import '../src/styles/index.css'
import './preview.css'
import { wallpaperOptions, wallpaperStyle } from './wallpapers'

// Every story is its own Vue app, and `useId()` counts from `v-0` in each: on a Docs page (all stories
// at once) ids repeated, so `label for`, `aria-describedby` and `aria-controls` reached another story.
// A prefix per app keeps them unique, as `app.config.idPrefix` is meant for with several apps a page.
let appCount = 0
setup((app) => {
  app.config.idPrefix = `s${++appCount}`
})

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
    wallpaper: {
      description: 'Showcase background behind the demo board (photo wallpapers for the glass)',
      toolbar: {
        title: 'Wallpaper',
        icon: 'photo',
        items: wallpaperOptions.map((id) => ({ value: id, title: id === 'stripes' ? 'Demo stripes' : id[0]!.toUpperCase() + id.slice(1) })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light', motion: 'expressive', reducedMotion: 'user', dir: 'ltr', wallpaper: 'stripes' },
  decorators: [
    (story, ctx) => ({
      setup: () => {
        // The wallpaper paints the story's own demo backdrop (`sb-backdrop--themed`), so every
        // showcase story switches backgrounds from the toolbar. Applied after mount (the backdrop
        // is the story's inner element) and again on updates (globals change re-renders this).
        const root = ref<{ $el?: HTMLElement } | null>(null)
        const apply = () => {
          const host = root.value?.$el
          const bg = wallpaperStyle(ctx.globals.wallpaper as string | undefined)
          host?.querySelectorAll<HTMLElement>('.sb-backdrop--themed').forEach((el) => {
            if (bg) el.style.background = bg.background
            else el.style.removeProperty('background')
          })
        }
        onMounted(apply)
        onUpdated(apply)
        return () =>
          h(
            WThemeProvider,
            {
              ref: root,
              class: ['sb-wk-root', ctx.parameters.layout === 'fullscreen' && 'sb-wk-root--full'],
              theme: ctx.globals.theme,
              motion: ctx.globals.motion,
              reducedMotion: ctx.globals.reducedMotion,
              dir: ctx.globals.dir,
            },
            () => h(story()),
          )
      },
    }),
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
      storySort: { order: ['Introduction', 'Foundations', 'Components', 'Effects', 'Patterns'] },
    },
  },
  tags: ['autodocs'],
}

export default preview
