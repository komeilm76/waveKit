<script setup lang="ts" generic="T extends TreeNode">
/**
 * WTreeView — a hierarchy that expands and collapses (file trees, nested settings, org charts).
 *
 * Follows the WAI-ARIA tree pattern:
 *  - `role="tree"`; each row is a `treeitem` with `aria-level`, `aria-setsize`, `aria-posinset`
 *    and `aria-expanded` (parents only). One row is in the Tab order (roving tabindex).
 *  - Keys: ↑/↓ move, → opens or moves to the first child, ← closes or moves to the parent
 *    (mirrored in RTL), Home/End, `*` opens all siblings, Enter/Space activate or select, and
 *    typing jumps to the next row starting with those letters.
 *  - Selection: `selectable="single" | "multiple"` with `v-model:selected` (ids) and
 *    `aria-selected`. In multiple mode each row has a checkbox, and Space toggles it.
 *  - Open rows: `v-model:opened` (ids). Clicking a parent row toggles it (`openOnClick`, default
 *    true); the chevron always toggles.
 *  - Lazy children: a node with `children: []` and the `load` prop shows a spinner while `load(node)`
 *    resolves.
 *  - Slots: `title`, `prepend`, `append`, each with `{ item, level, open, selected }`.
 *  - `activate` fires on click and Enter.
 */
import { computed, nextTick, reactive, ref, watch } from 'vue'

export interface TreeNode {
  id: string | number
  title: string
  children?: TreeNode[]
  disabled?: boolean
}
type Id = string | number

defineOptions({ name: 'WTreeView' })

const props = withDefaults(
  defineProps<{
    items: T[]
    selectable?: false | 'single' | 'multiple'
    openOnClick?: boolean
    /** Loads the children of a node whose `children` is an empty array. */
    load?: (node: T) => Promise<void>
    label?: string
    dense?: boolean
  }>(),
  { selectable: false, openOnClick: true, load: undefined, label: undefined },
)
const opened = defineModel<Id[]>('opened', { default: () => [] })
const selected = defineModel<Id[]>('selected', { default: () => [] })
const emit = defineEmits<{ activate: [item: T] }>()
type SlotProps = { item: T; level: number; open: boolean; selected: boolean }
defineSlots<{ title?: (p: SlotProps) => unknown; prepend?: (p: SlotProps) => unknown; append?: (p: SlotProps) => unknown }>()

interface Row {
  item: T
  level: number
  setsize: number
  posinset: number
  parent: Id | null
  parentRow: Row | null
}
const loading = reactive(new Set<Id>())
const openSet = computed(() => new Set(opened.value))
const selectedSet = computed(() => new Set(selected.value))
const isParent = (n: TreeNode) => Array.isArray(n.children)
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const walk = (nodes: TreeNode[], level: number, parentRow: Row | null) => {
    nodes.forEach((n, i) => {
      const row: Row = { item: n as T, level, setsize: nodes.length, posinset: i + 1, parent: parentRow?.item.id ?? null, parentRow }
      out.push(row)
      if (n.children && openSet.value.has(n.id)) walk(n.children, level + 1, row)
    })
  }
  walk(props.items, 1, null)
  return out
})

const tree = ref<HTMLElement | null>(null)
const focusId = ref<Id | null>(null)
// The roving tab stop: the focused row, else the first selected, else the first row.
const tabId = computed(() => {
  const ids = new Set(rows.value.map((r) => r.item.id))
  if (focusId.value !== null && ids.has(focusId.value)) return focusId.value
  return rows.value.find((r) => selectedSet.value.has(r.item.id))?.item.id ?? rows.value[0]?.item.id ?? null
})
const domId = (id: Id) => `wk-tree-${String(id).replace(/[^\w-]/g, '_')}`
function focusRow(id: Id | undefined) {
  if (id === undefined) return
  focusId.value = id
  void nextTick(() => tree.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(String(id))}"]`)?.focus())
}

async function setOpen(row: Row, open: boolean) {
  const id = row.item.id
  if (open === openSet.value.has(id) || !isParent(row.item)) return
  opened.value = open ? [...opened.value, id] : opened.value.filter((x) => x !== id)
  if (open && row.item.children?.length === 0 && props.load && !loading.has(id)) {
    loading.add(id)
    try {
      await props.load(row.item)
    } finally {
      loading.delete(id)
    }
  }
}
function toggleSelect(row: Row) {
  if (!props.selectable || row.item.disabled) return
  const id = row.item.id
  if (props.selectable === 'single') selected.value = selectedSet.value.has(id) ? [] : [id]
  else selected.value = selectedSet.value.has(id) ? selected.value.filter((x) => x !== id) : [...selected.value, id]
}
function activate(row: Row) {
  if (row.item.disabled) return
  focusId.value = row.item.id
  if (props.selectable) toggleSelect(row)
  if (isParent(row.item) && props.openOnClick) void setOpen(row, !openSet.value.has(row.item.id))
  emit('activate', row.item)
}

let typed = ''
let typedAt = 0
function onKeydown(e: KeyboardEvent, row: Row, index: number) {
  const list = rows.value
  const rtl = getComputedStyle(e.currentTarget as Element).direction === 'rtl'
  const key = rtl && e.key === 'ArrowRight' ? 'ArrowLeft' : rtl && e.key === 'ArrowLeft' ? 'ArrowRight' : e.key
  const open = openSet.value.has(row.item.id)
  const handled = () => {
    e.preventDefault()
    e.stopPropagation()
  }
  switch (key) {
    case 'ArrowDown':
      handled()
      return focusRow(list[index + 1]?.item.id)
    case 'ArrowUp':
      handled()
      return focusRow(list[index - 1]?.item.id)
    case 'Home':
      handled()
      return focusRow(list[0]?.item.id)
    case 'End':
      handled()
      return focusRow(list[list.length - 1]?.item.id)
    case 'ArrowRight':
      handled()
      if (!isParent(row.item)) return
      if (!open) return void setOpen(row, true)
      return focusRow(list[index + 1]?.parent === row.item.id ? list[index + 1]!.item.id : undefined)
    case 'ArrowLeft':
      handled()
      if (isParent(row.item) && open) return void setOpen(row, false)
      return focusRow(row.parent ?? undefined)
    case '*': {
      handled()
      const siblings = list.filter((r) => r.parent === row.parent && isParent(r.item) && !openSet.value.has(r.item.id))
      opened.value = [...opened.value, ...siblings.map((r) => r.item.id)]
      return
    }
    case 'Enter':
      handled()
      return activate(row)
    case ' ':
      handled()
      return props.selectable ? toggleSelect(row) : activate(row)
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const now = Date.now()
    typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase()
    typedAt = now
    const order = [...list.slice(index + (typed.length === 1 ? 1 : 0)), ...list.slice(0, index + (typed.length === 1 ? 1 : 0))]
    const hit = order.find((r) => r.item.title.toLowerCase().startsWith(typed))
    if (hit) {
      handled()
      focusRow(hit.item.id)
    }
  }
}
// Keep the tab stop on a visible row when its parent closes.
watch(opened, () => {
  if (focusId.value !== null && !rows.value.some((r) => r.item.id === focusId.value)) focusId.value = null
})
const slotProps = (row: Row): SlotProps => ({ item: row.item, level: row.level, open: openSet.value.has(row.item.id), selected: selectedSet.value.has(row.item.id) })
defineExpose({ focus: () => focusRow(tabId.value ?? undefined), openAll: () => (opened.value = collectParents(props.items)), closeAll: () => (opened.value = []) })
function collectParents(nodes: TreeNode[]): Id[] {
  return nodes.flatMap((n) => (n.children?.length ? [n.id, ...collectParents(n.children)] : []))
}
</script>

<template>
  <ul ref="tree" :class="['wk-tree', { 'wk-tree--dense': dense }]" role="tree" :aria-label="label" :aria-multiselectable="selectable === 'multiple' ? 'true' : undefined">
    <li
      v-for="(row, index) in rows"
      :id="domId(row.item.id)"
      :key="row.item.id"
      :data-id="row.item.id"
      :class="['wk-tree__item', { 'wk-tree__item--selected': selectedSet.has(row.item.id), 'wk-tree__item--disabled': row.item.disabled }]"
      role="treeitem"
      :style="{ '--wk-tree-level': row.level - 1 }"
      :tabindex="row.item.id === tabId ? 0 : -1"
      :aria-level="row.level"
      :aria-setsize="row.setsize"
      :aria-posinset="row.posinset"
      :aria-expanded="isParent(row.item) ? (openSet.has(row.item.id) ? 'true' : 'false') : undefined"
      :aria-selected="selectable ? (selectedSet.has(row.item.id) ? 'true' : 'false') : undefined"
      :aria-disabled="row.item.disabled ? 'true' : undefined"
      :aria-busy="loading.has(row.item.id) ? 'true' : undefined"
      @click="activate(row)"
      @focus="focusId = row.item.id"
      @keydown="onKeydown($event, row, index)"
    >
      <span
        :class="['wk-tree__toggle', { 'wk-tree__toggle--open': openSet.has(row.item.id), 'wk-tree__toggle--leaf': !isParent(row.item) }]"
        aria-hidden="true"
        @click.stop="!row.item.disabled && setOpen(row, !openSet.has(row.item.id))"
      >
        <span v-if="loading.has(row.item.id)" class="wk-tree__spinner" />
        <svg v-else-if="isParent(row.item)" viewBox="0 0 24 24" focusable="false"><path d="M9.4 18 8 16.6l4.6-4.6L8 7.4 9.4 6l6 6Z" /></svg>
      </span>
      <span v-if="selectable === 'multiple'" :class="['wk-tree__check', { 'wk-tree__check--on': selectedSet.has(row.item.id) }]" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false"><path d="m9.55 18-5.7-5.7 1.43-1.42 4.27 4.27 9.17-9.17 1.43 1.42Z" /></svg>
      </span>
      <span v-if="$slots.prepend" class="wk-tree__prepend"><slot name="prepend" v-bind="slotProps(row)" /></span>
      <span class="wk-tree__title"><slot name="title" v-bind="slotProps(row)">{{ row.item.title }}</slot></span>
      <span v-if="$slots.append" class="wk-tree__append"><slot name="append" v-bind="slotProps(row)" /></span>
    </li>
  </ul>
</template>
