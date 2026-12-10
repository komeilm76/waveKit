<script setup lang="ts">
/**
 * WStepper — multi-step flows (checkout, onboarding, setup wizards).
 *
 *  - Horizontal on wide screens, **vertical on phones** (`orientation="auto"`), where a row of
 *    step labels would not fit; vertical steps expand their content in place.
 *  - `linear`: users may jump back to any visited step, but not skip ahead.
 *  - Each step shows its state (done ✓, current, error !, optional) visually **and** as text
 *    for screen readers; the current header has `aria-current="step"`.
 *  - Changing step moves focus to the new panel so screen-reader and keyboard users land on
 *    the new content instead of a stale "Next" button; the panel slides in the direction of
 *    travel (fades only under reduced motion).
 *  - The step headers you can go to share one tab stop (roving tabindex): Tab reaches the one
 *    nearest the current step (the previous one first), ←/→ (↑/↓ when vertical; mirrored in RTL),
 *    Home and End move between them, Enter or Space goes there. Tab then continues into the panel.
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useRovingFocus } from '../../composables/useRovingFocus.ts'
import { useWindowSizeClass } from '../../composables/useWindowSizeClass.ts'

export interface StepItem {
  title: string
  description?: string
  optional?: boolean
  /** `true` or a message: marks the step as needing attention. */
  error?: boolean | string
  disabled?: boolean
  /** Override the computed "done" state (default: steps before the current one). */
  completed?: boolean
}

defineOptions({ name: 'WStepper' })

const current = defineModel<number>({ default: 0 })
const props = withDefaults(
  defineProps<{
    steps: StepItem[]
    linear?: boolean
    orientation?: 'auto' | 'horizontal' | 'vertical'
    labels?: { optional?: string; completed?: string; error?: string; step?: (n: number, total: number) => string }
  }>(),
  { linear: true, orientation: 'auto', labels: () => ({}) },
)
defineSlots<{
  default?: (p: { step: StepItem; index: number; next: () => void; prev: () => void; isFirst: boolean; isLast: boolean }) => unknown
}>()

const uid = useId()
const sizeClass = useWindowSizeClass()
const vertical = computed(() => props.orientation === 'vertical' || (props.orientation === 'auto' && sizeClass.value === 'compact'))
const visited = ref(new Set<number>([current.value]))
const direction = ref<1 | -1>(1)
const root = ref<HTMLElement | null>(null)
const t = computed(() => ({
  optional: props.labels.optional ?? 'Optional',
  completed: props.labels.completed ?? 'Completed',
  error: props.labels.error ?? 'Needs attention',
  step: props.labels.step ?? ((n: number, total: number) => `Step ${n} of ${total}`),
}))

const isDone = (i: number) => props.steps[i]?.completed ?? i < current.value
const canGo = (i: number) =>
  i !== current.value && !props.steps[i]?.disabled && (!props.linear || i < current.value || visited.value.has(i) || (i === current.value + 1 && isDone(current.value)))

function goTo(i: number) {
  if (i < 0 || i >= props.steps.length || i === current.value) return
  current.value = i
}
const next = () => goTo(current.value + 1)
const prev = () => goTo(current.value - 1)

/* Focus the *new* panel. With the out-in transition it only mounts after the old one has
   left, so if it isn't there yet the transition's enter hook finishes the job. */
let focusPending = false
const panelFor = (i: number) => root.value?.querySelector<HTMLElement>(`.wk-stepper__panel[aria-labelledby="${uid}-h${i}"]`)
function focusPanel(el?: Element | null) {
  if (!focusPending || !el) return
  focusPending = false
  ;(el as HTMLElement).focus({ preventScroll: !vertical.value })
}
watch(current, async (n, o) => {
  direction.value = n > o ? 1 : -1
  visited.value.add(n)
  focusPending = true
  await nextTick()
  focusPanel(panelFor(n))
})
/* One tab stop for the step headers that are buttons (steps you can go to). Keys pressed inside a
   panel are ignored: only presses on a header move between headers. */
const stepList = ref<HTMLElement | null>(null)
const roving = useRovingFocus(stepList, {
  orientation: () => (vertical.value ? 'vertical' : 'horizontal'),
  items: 'button.wk-stepper__header',
  exclude: '.wk-stepper__vertical-body',
  preferred: () => {
    const headers = (i: number) => stepList.value?.querySelector<HTMLElement>(`button.wk-stepper__header[id="${uid}-h${i}"]`)
    for (let d = 1; d < props.steps.length; d++) {
      const el = headers(current.value - d) ?? headers(current.value + d)
      if (el) return el
    }
    return null
  },
})
watch([current, () => props.steps], () => nextTick(roving.sync), { deep: true })

defineExpose({ next, prev, goTo })
</script>

<template>
  <div ref="root" :class="['wk-stepper', vertical ? 'wk-stepper--vertical' : 'wk-stepper--horizontal']">
    <ol ref="stepList" class="wk-stepper__steps" @keydown="roving.onKeydown" @focusin="roving.onFocusIn">
      <li
        v-for="(step, i) in steps"
        :key="i"
        :class="[
          'wk-stepper__step',
          {
            'wk-stepper__step--current': i === current,
            'wk-stepper__step--done': isDone(i) && !step.error,
            'wk-stepper__step--error': !!step.error,
            'wk-stepper__step--disabled': step.disabled,
          },
        ]"
      >
        <component
          :is="canGo(i) ? 'button' : 'div'"
          :id="`${uid}-h${i}`"
          :type="canGo(i) ? 'button' : undefined"
          class="wk-stepper__header"
          :aria-current="i === current ? 'step' : undefined"
          @click="canGo(i) && goTo(i)"
        >
          <span class="wk-stepper__icon" aria-hidden="true">
            <svg v-if="step.error" viewBox="0 0 24 24"><path d="M10.5 5h3v9.5h-3Zm0 11.5h3v3h-3Z" fill="currentColor" /></svg>
            <svg v-else-if="isDone(i)" viewBox="0 0 24 24"><path d="m9.55 18-5.7-5.7 1.43-1.42 4.27 4.27 9.17-9.17 1.43 1.42Z" fill="currentColor" /></svg>
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span class="wk-stepper__text">
            <span class="wk-visually-hidden">{{ t.step(i + 1, steps.length) }}: </span>
            <span class="wk-stepper__title">{{ step.title }}</span>
            <span v-if="typeof step.error === 'string'" class="wk-stepper__description wk-stepper__description--error">{{ step.error }}</span>
            <span v-else-if="step.description" class="wk-stepper__description">{{ step.description }}</span>
            <span v-if="step.optional" class="wk-stepper__description">{{ t.optional }}</span>
            <span class="wk-visually-hidden">{{ step.error ? `, ${t.error}` : isDone(i) ? `, ${t.completed}` : '' }}</span>
          </span>
        </component>
        <span v-if="!vertical && i < steps.length - 1" class="wk-stepper__connector" aria-hidden="true" />
        <div v-if="vertical" class="wk-stepper__vertical-body">
          <Transition name="wk-stepper-expand" @enter="focusPanel">
            <section v-if="i === current" class="wk-stepper__panel" tabindex="-1" :aria-labelledby="`${uid}-h${i}`">
              <slot :step="step" :index="i" :next="next" :prev="prev" :is-first="i === 0" :is-last="i === steps.length - 1" />
            </section>
          </Transition>
        </div>
      </li>
    </ol>
    <div v-if="!vertical" class="wk-stepper__stage">
      <Transition :name="direction > 0 ? 'wk-stepper-forward' : 'wk-stepper-back'" mode="out-in" @enter="focusPanel">
        <section :key="current" class="wk-stepper__panel" tabindex="-1" :aria-labelledby="`${uid}-h${current}`">
          <slot
            v-if="steps[current]"
            :step="steps[current]!"
            :index="current"
            :next="next"
            :prev="prev"
            :is-first="current === 0"
            :is-last="current === steps.length - 1"
          />
        </section>
      </Transition>
    </div>
  </div>
</template>
