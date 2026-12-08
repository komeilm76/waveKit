<script setup lang="ts">
/**
 * WFileUpload — pick files by drag-and-drop, the file browser, paste (Ctrl/⌘+V), or the
 * **camera** on phones (a "Take photo" action appears on touch devices when images are
 * accepted).
 *
 *  - `accept`, `maxSize`, `maxFiles` are enforced for every path, including drops and pastes
 *    (which bypass the browser picker's filter). Rejected files are explained, per file, in a
 *    live region.
 *  - Drag-over highlight uses an enter/leave counter, so it doesn't flicker over child elements.
 *  - Image thumbnails use object URLs that are revoked when files are removed or on unmount.
 *  - Per-file progress and errors come from the app (`progress`, `fileError`), since uploading
 *    is the app's job; the component only manages selection.
 */
import { acceptsImages, formatBytes, validateFiles, type FileRejection } from '@wavekit/core'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { usePointerModality } from '../../composables/usePointerModality.ts'
import WProgress from '../WProgress/WProgress.vue'

defineOptions({ name: 'WFileUpload' })

const files = defineModel<File[]>({ default: () => [] })
const props = withDefaults(
  defineProps<{
    accept?: string
    multiple?: boolean
    /** Bytes. */
    maxSize?: number
    maxFiles?: number
    disabled?: boolean
    /** Camera for the "Take photo" action. */
    capture?: 'user' | 'environment'
    /** 0–100 for a file being uploaded, null/undefined otherwise. */
    progress?: (file: File) => number | null | undefined
    fileError?: (file: File) => string | null | undefined
    name?: string
    locale?: string
    labels?: {
      drop?: string
      browse?: string
      camera?: string
      hint?: string
      remove?: (name: string) => string
      rejected?: Partial<Record<FileRejection, (name: string) => string>>
    }
  }>(),
  {
    accept: undefined, multiple: true, maxSize: undefined, maxFiles: undefined, disabled: false, capture: 'environment',
    progress: undefined, fileError: undefined, name: undefined, locale: undefined, labels: () => ({}),
  },
)
const emit = defineEmits<{ add: [files: File[]]; reject: [rejections: Array<{ file: File; reason: FileRejection }>]; remove: [file: File] }>()

const pointer = usePointerModality()
const t = computed(() => ({
  drop: props.labels.drop ?? (props.multiple ? 'Drag files here' : 'Drag a file here'),
  browse: props.labels.browse ?? 'Browse files',
  camera: props.labels.camera ?? 'Take photo',
  hint:
    props.labels.hint ??
    [props.accept && props.accept.replace(/,/g, ', '), props.maxSize !== undefined && `up to ${formatBytes(props.maxSize, props.locale)}`].filter(Boolean).join(' · '),
  remove: props.labels.remove ?? ((n: string) => `Remove ${n}`),
  rejected: {
    type: props.labels.rejected?.type ?? ((n: string) => `${n}: this file type isn't allowed`),
    size: props.labels.rejected?.size ?? ((n: string) => `${n}: larger than ${props.maxSize !== undefined ? formatBytes(props.maxSize, props.locale) : 'the limit'}`),
    count: props.labels.rejected?.count ?? ((n: string) => `${n}: you can add at most ${props.maxFiles ?? 1} files`),
  },
}))

const browseInput = ref<HTMLInputElement | null>(null)
const cameraInput = ref<HTMLInputElement | null>(null)
const coarse = typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches
const showCamera = computed(() => !props.disabled && (coarse || pointer.value === 'touch') && acceptsImages(props.accept))
const dragDepth = ref(0)
const messages = ref<string[]>([])

function add(list: FileList | File[] | null | undefined) {
  if (!list || props.disabled) return
  const incoming = [...list]
  if (!incoming.length) return
  const existing = props.multiple ? files.value.length : 0
  const { accepted, rejected } = validateFiles(incoming, { accept: props.accept, maxSize: props.maxSize, maxFiles: props.multiple ? props.maxFiles : 1, existing })
  messages.value = rejected.map((r) => t.value.rejected[r.reason](r.file.name))
  if (rejected.length) emit('reject', rejected)
  if (!accepted.length) return
  files.value = props.multiple ? [...files.value, ...accepted] : accepted.slice(0, 1)
  emit('add', accepted)
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  add(input.files)
  input.value = '' // allow picking the same file again
}
function remove(file: File) {
  files.value = files.value.filter((f) => f !== file)
  emit('remove', file)
}
function onDragEnter(e: DragEvent) {
  if (props.disabled || !e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  dragDepth.value++
}
function onDragOver(e: DragEvent) {
  if (props.disabled || !e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
}
function onDragLeave() {
  dragDepth.value = Math.max(0, dragDepth.value - 1)
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  dragDepth.value = 0
  add(e.dataTransfer?.files)
}
function onPaste(e: ClipboardEvent) {
  const pasted = [...(e.clipboardData?.files ?? [])]
  if (pasted.length) {
    e.preventDefault()
    add(pasted)
  }
}

/* thumbnails */
const urls = new Map<File, string>()
const thumb = (f: File) => {
  if (!f.type.startsWith('image/') || typeof URL.createObjectURL !== 'function') return null
  if (!urls.has(f)) urls.set(f, URL.createObjectURL(f))
  return urls.get(f)!
}
watch(files, (list) => {
  for (const [f, url] of urls) {
    if (!list.includes(f)) {
      URL.revokeObjectURL(url)
      urls.delete(f)
    }
  }
})
onBeforeUnmount(() => urls.forEach((u) => URL.revokeObjectURL(u)))
const extension = (n: string) => (n.includes('.') ? n.split('.').pop()!.slice(0, 4).toUpperCase() : 'FILE')
defineExpose({ add, browse: () => browseInput.value?.click() })
</script>

<template>
  <div :class="['wk-file-upload', { 'wk-file-upload--disabled': disabled }]" @paste="onPaste">
    <div
      :class="['wk-file-upload__zone', { 'wk-file-upload__zone--over': dragDepth > 0 }]"
      @dragenter="onDragEnter"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <svg class="wk-file-upload__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M11 16V7.85l-2.6 2.6L7 9l5-5 5 5-1.4 1.45-2.6-2.6V16Zm-5 4q-.82 0-1.41-.59T4 18v-3h2v3h12v-3h2v3q0 .82-.59 1.41T18 20Z" fill="currentColor" />
      </svg>
      <p class="wk-file-upload__title">{{ t.drop }}</p>
      <p v-if="t.hint" class="wk-file-upload__hint">{{ t.hint }}</p>
      <div class="wk-file-upload__actions">
        <button type="button" class="wk-file-upload__button" :disabled="disabled" @click="browseInput?.click()">{{ t.browse }}</button>
        <button v-if="showCamera" type="button" class="wk-file-upload__button wk-file-upload__button--tonal" @click="cameraInput?.click()">
          {{ t.camera }}
        </button>
      </div>
      <input ref="browseInput" class="wk-visually-hidden" type="file" tabindex="-1" aria-hidden="true" :accept="accept" :multiple="multiple" :disabled="disabled" @change="onPick" />
      <input
        v-if="showCamera"
        ref="cameraInput"
        class="wk-visually-hidden"
        type="file"
        tabindex="-1"
        aria-hidden="true"
        accept="image/*"
        :capture="capture"
        @change="onPick"
      />
    </div>

    <div class="wk-file-upload__messages" role="status" aria-live="polite">
      <p v-for="(m, i) in messages" :key="i" class="wk-file-upload__message">{{ m }}</p>
    </div>

    <TransitionGroup v-if="files.length" tag="ul" name="wk-file-upload-item" class="wk-file-upload__list">
      <li v-for="file in files" :key="`${file.name}-${file.size}-${file.lastModified}`" :class="['wk-file-upload__item', { 'wk-file-upload__item--error': !!fileError?.(file) }]">
        <img v-if="thumb(file)" class="wk-file-upload__thumb" :src="thumb(file)!" alt="" />
        <span v-else class="wk-file-upload__thumb wk-file-upload__thumb--ext" aria-hidden="true">{{ extension(file.name) }}</span>
        <span class="wk-file-upload__meta">
          <span class="wk-file-upload__name">{{ file.name }}</span>
          <span class="wk-file-upload__size">{{ fileError?.(file) || formatBytes(file.size, locale) }}</span>
          <WProgress v-if="progress?.(file) != null" class="wk-file-upload__progress" :value="progress!(file)!" :label="`${file.name}`" hide-stop />
        </span>
        <button type="button" class="wk-file-upload__remove" :aria-label="t.remove(file.name)" :disabled="disabled" @click="remove(file)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" fill="currentColor" /></svg>
        </button>
      </li>
    </TransitionGroup>
  </div>
</template>
