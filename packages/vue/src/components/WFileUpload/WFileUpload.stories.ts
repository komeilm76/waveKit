import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { onBeforeUnmount, reactive, ref } from 'vue'
import WFileUpload from './WFileUpload.vue'

const meta = {
  title: 'Data/File Upload',
  component: WFileUpload,
  args: { accept: 'image/*,.pdf', multiple: true, maxSize: 5_000_000, maxFiles: 5, disabled: false },
  parameters: {
    docs: {
      description: {
        component:
          'Drop zone + file browser + **paste** + **camera** (on touch devices when images are accepted). `accept`, `maxSize` and `maxFiles` are re-checked for drops and pastes, which bypass the browser filter, and every rejection is explained per file in a live region. The app does the uploading and reports `progress`/`fileError` per file.',
      },
    },
  },
} satisfies Meta<typeof WFileUpload>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {
  render: (args) => ({
    components: { WFileUpload },
    setup: () => ({ args, files: ref<File[]>([]) }),
    template: `<div style="max-inline-size: 480px"><WFileUpload v-bind="args" v-model="files" /></div>`,
  }),
}

export const SimulatedUpload: Story = {
  render: () => ({
    components: { WFileUpload },
    setup: () => {
      const files = ref<File[]>([])
      const progress = reactive(new Map<File, number>())
      const timers: number[] = []
      const start = (added: File[]) =>
        added.forEach((f) => {
          progress.set(f, 0)
          const id = window.setInterval(() => {
            const p = Math.min(100, (progress.get(f) ?? 0) + 7 + Math.random() * 10)
            progress.set(f, p)
            if (p >= 100) window.clearInterval(id)
          }, 200)
          timers.push(id)
        })
      onBeforeUnmount(() => timers.forEach((t) => window.clearInterval(t)))
      const fileProgress = (f: File) => {
        const p = progress.get(f)
        return p === undefined || p >= 100 ? null : p
      }
      const fileError = (f: File) => (f.name.toLowerCase().includes('fail') ? 'Upload failed — try again' : null)
      return { files, start, fileProgress, fileError }
    },
    template: `<div style="max-inline-size: 480px"><WFileUpload v-model="files" accept="image/*" :max-size="10000000" :progress="fileProgress" :file-error="fileError" @add="start" /></div>`,
  }),
}

/**
 * **Liquid Glass** (`glass`, or the site-wide setting): the drop zone is a pane of glass edged by a
 * dashed light. A light follows the pointer; press the pane and it gives; drag a file over and it
 * swells and lights in the accent. The buttons are glass beads; files sit on frosted glass rows.
 */
export const Glass: Story = {
  args: { glass: true },
  argTypes: { glass: { control: 'inline-radio', options: [false, true, 'dark'] } },
  render: (args) => ({
    components: { WFileUpload },
    setup: () => ({
      args,
      files: ref([new File(['x'.repeat(48000)], 'boarding-pass.pdf', { type: 'application/pdf' }), new File(['y'.repeat(2400000)], 'holiday.mov', { type: 'video/quicktime' })]),
      tooBig: (f: File) => (f.size > 1000000 ? 'Larger than 1 MB' : undefined),
      empty: ref([] as File[]),
    }),
    template: `<section aria-label="Glass file upload" :class="['sb-backdrop', args.glass === 'dark' ? '' : 'sb-backdrop--themed']"><div style="inline-size: min(520px, var(--sb-avail, 100vw)); display: grid; gap: 16px">
      <WFileUpload :glass="args.glass" v-model="files" :file-error="tooBig" />
      <WFileUpload :glass="args.glass" v-model="empty" disabled />
    </div></section>`,
  }),
}
export const GlassDark: Story = { ...Glass, name: 'Glass (dark)', args: { glass: 'dark' } }
