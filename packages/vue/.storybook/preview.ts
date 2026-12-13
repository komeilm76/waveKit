import { setup, type Preview } from '@storybook/vue3-vite'
import { h, onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'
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
        // The wallpaper paints every story's demo board (`sb-backdrop`, `--themed` or not — a story
        // whose board is the dark board, like the glass gallery's full-bleed pages, gets it too), so
        // switching backgrounds from the toolbar affects every page with glass. A story with no
        // board paints the page itself. Applied after mount, on updates (globals change re-render
        // this) and whenever a board appears later (a Docs page assembling its stories).
        const root = ref<{ $el?: HTMLElement } | null>(null)
        let observer: MutationObserver | undefined
        const paint = (els: ArrayLike<HTMLElement> | undefined, bg: { background: string } | undefined) => {
          for (let i = 0; els && i < els.length; i++) {
            const el = els[i] as HTMLElement
            if (bg) el.style.background = bg.background
            else el.style.removeProperty('background')
          }
        }
        const apply = () => {
          const host = root.value?.$el
          if (!host) return
          const bg = wallpaperStyle(ctx.globals.wallpaper as string | undefined)
          const boards = host.querySelectorAll<HTMLElement>('.sb-backdrop')
          if (boards.length) paint(boards, bg)
          // No board: the wallpaper is the page itself, but only where glass actually shows.
          else if (host.querySelector('.wk-glass')) paint([host as HTMLElement], bg)
          else if (!bg) paint([host as HTMLElement], undefined)
          if (!observer && typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(() => apply())
            observer.observe(host, { childList: true, subtree: true })
          }
        }
        onMounted(apply)
        onUpdated(apply)
        onBeforeUnmount(() => observer?.disconnect())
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
