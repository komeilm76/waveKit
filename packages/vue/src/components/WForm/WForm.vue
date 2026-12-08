<script setup lang="ts">
/**
 * WForm — a `<form>` wired to `useForm()`: native semantics (Enter submits, `novalidate`
 * so WaveKit's messages replace the browser's bubbles), first-invalid-field focus on submit,
 * `aria-busy` while submitting, and an optional **error summary** at the top for long forms
 * (each item links to its field; GOV.UK pattern).
 */
import { computed, ref, nextTick } from 'vue'
import { provideForm, type FormApi } from '../../composables/useForm.ts'

defineOptions({ name: 'WForm' })

const props = withDefaults(
  defineProps<{
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    form: FormApi<any>
    /** Show a linked list of errors above the fields after a failed submit. */
    summary?: boolean
    /** Field labels for the summary (`{ email: 'Email' }`). */
    fieldLabels?: Record<string, string>
    labels?: { summaryTitle?: (n: number) => string }
  }>(),
  { summary: false, fieldLabels: () => ({}), labels: () => ({}) },
)
const emit = defineEmits<{ submitted: [ok: boolean] }>()
defineSlots<{ default?: (p: { form: FormApi<Record<string, unknown>> }) => unknown }>()

provideForm(props.form)
const el = ref<HTMLFormElement | null>(null)
const summaryEl = ref<HTMLElement | null>(null)
const entries = computed(() => Object.entries(props.form.errors.value as Record<string, string>).filter(([, m]) => !!m))
const title = computed(() => props.labels.summaryTitle?.(entries.value.length) ?? `There ${entries.value.length === 1 ? 'is 1 problem' : `are ${entries.value.length} problems`}`)

async function onSubmit(e: Event) {
  if (!props.summary) {
    emit('submitted', await props.form.handleSubmit(e))
    return
  }
  e.preventDefault()
  const ok = await props.form.handleSubmit()
  if (!ok) {
    await nextTick()
    summaryEl.value?.focus()
  }
  emit('submitted', ok)
}
function goTo(name: string) {
  const target = el.value?.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"]`)
  target?.focus()
  target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
}
</script>

<template>
  <form ref="el" class="wk-form" novalidate :aria-busy="form.isSubmitting.value || undefined" @submit="onSubmit" @reset.prevent="form.reset()">
    <div v-if="summary && form.submitted.value && entries.length" ref="summaryEl" class="wk-form__summary" role="alert" tabindex="-1">
      <h2 class="wk-form__summary-title">{{ title }}</h2>
      <ul>
        <li v-for="[name, message] in entries" :key="name">
          <a :href="`#${name}`" @click.prevent="goTo(name)">{{ fieldLabels[name] ? `${fieldLabels[name]}: ` : '' }}{{ message }}</a>
        </li>
      </ul>
    </div>
    <slot :form="form" />
  </form>
</template>
