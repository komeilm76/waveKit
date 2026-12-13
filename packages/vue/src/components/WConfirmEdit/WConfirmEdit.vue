<script setup lang="ts" generic="T">
/**
 * WConfirmEdit — edit a copy, then save or cancel (Vuetify's `v-confirm-edit`).
 *
 * ```vue
 * <WConfirmEdit v-model="settings" v-slot="{ model: draft }">
 *   <WTextField v-model="draft.value.name" label="Name" />
 * </WConfirmEdit>
 * ```
 *
 *  - The slot edits `model` — a ref holding a deep copy of `v-model` (Dates, Maps, Files survive;
 *    Vue proxies are unwrapped first). The bound value is untouched until **OK** (`save`), which
 *    writes the copy back and emits `save`; **Cancel** throws the edits away and emits `cancel`.
 *  - A new value from outside replaces the copy (and any unsaved edits) — the outside wins.
 *  - `isPristine`: the copy still equals the value (deep). While pristine both actions are
 *    disabled, unless `disabled` decides: `true` / `false` for both, or a list
 *    (`['save']`) of the ones to disable.
 *  - The default actions (Cancel, OK) follow the slot. Place them yourself by rendering the slot's
 *    `actions` (a VNode: `<component :is="actions" />`) — anywhere, also inside another component's
 *    slot (a card footer): while it is mounted the fallback row is not rendered. Or drop them with
 *    `hideActions` and call `save` / `cancel` (also exposed).
 *  - It renders no wrapper element of its own.
 *  - `glass`: Liquid Glass for its two buttons (they also follow the site-wide setting, as any
 *    WButton; liquid-glass.md §19). `false` keeps them plain on a glass site.
 */
import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type Ref, type VNode } from 'vue'
import { cloneValue, deepEqual } from '../../utils/clone.ts'
import type { GlassPreference } from '../../context.ts'
import type { ButtonColor } from '../WButton/types.ts'
import WButton from '../WButton/WButton.vue'

defineOptions({ name: 'WConfirmEdit', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** Colour of the action buttons. */
    color?: ButtonColor
    cancelText?: string
    okText?: string
    /** `true` / `false`: both actions; a list: those. Default: disabled while nothing changed. */
    disabled?: boolean | Array<'save' | 'cancel'>
    /** Don't render the default actions (use `save` / `cancel` from the slot). */
    hideActions?: boolean
    /** Liquid Glass for the action buttons (`true`, `'dark'`); `false` opts them out of the site-wide setting. */
    glass?: GlassPreference
  }>(),
  { color: 'primary', cancelText: 'Cancel', okText: 'OK', disabled: undefined, glass: undefined },
)
const model = defineModel<T>({ required: true })
const emit = defineEmits<{
  /** OK: the edited copy was written to `v-model`. */
  save: [value: T]
  /** Cancel: the edits were thrown away. */
  cancel: []
}>()
const slots = defineSlots<{
  default?: (p: { model: Ref<T>; save: () => void; cancel: () => void; isPristine: boolean; readonly actions: VNode }) => unknown
}>()

const draft = ref(cloneValue(model.value)) as Ref<T>
watch(model, (v) => (draft.value = cloneValue(v)), { deep: true })

const isPristine = computed(() => deepEqual(draft.value, model.value))
function isDisabled(action: 'save' | 'cancel') {
  if (typeof props.disabled === 'boolean') return props.disabled
  if (Array.isArray(props.disabled)) return props.disabled.includes(action)
  return isPristine.value
}

function save() {
  const value = draft.value
  model.value = value
  emit('save', value)
  // The bound value now holds this object: edit a fresh copy, so further edits stay drafts.
  draft.value = cloneValue(value)
}
function cancel() {
  draft.value = cloneValue(model.value)
  emit('cancel')
}

const actions = () =>
  h('div', { class: 'wk-confirm-edit__actions' }, [
    h(WButton, { variant: 'text', color: props.color, glass: props.glass, disabled: isDisabled('cancel'), onClick: cancel }, () => props.cancelText),
    h(WButton, { variant: 'text', color: props.color, glass: props.glass, disabled: isDisabled('save'), onClick: save }, () => props.okText),
  ])

/**
 * The actions the slot placed itself. A component (not a bare element), so it can report that it is
 * mounted: a slot can hand `actions` to another component's slot (a card footer), which renders
 * *after* this component — reading the getter alone can't see that in time.
 */
const placedCount = ref(0)
const PlacedActions = defineComponent({
  name: 'WConfirmEditActions',
  setup() {
    onMounted(() => placedCount.value++)
    onBeforeUnmount(() => placedCount.value--)
    return actions
  },
})

/** The slot decides where the actions go: rendered by the slot (directly or nested) → no fallback row. */
const Body = () => {
  let placed = false
  const content = slots.default?.({
    model: draft,
    save,
    cancel,
    isPristine: isPristine.value,
    get actions() {
      placed = true
      return h(PlacedActions)
    },
  })
  return [content, !props.hideActions && !placed && placedCount.value === 0 ? actions() : null]
}

defineExpose({ save, cancel, isPristine })
</script>

<template>
  <Body />
</template>
