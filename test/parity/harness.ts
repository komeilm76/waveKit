/**
 * Shared component contracts: one list of cases, rendered by every adapter. A case describes
 * framework-neutral inputs (props, slot content, an optional interaction); each adapter maps them
 * to its idioms (Vue: props + slots + v-model; React: props + children + controlled props).
 */
import { act, render as renderReact } from '@testing-library/react'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { createApp, h, nextTick, type Component } from 'vue'
import { normalize } from './normalize.ts'

/** A component available in both adapters. */
export interface Pair {
  vue: Component
  react: ComponentType<any>
}
/** Minimal element description usable by both renderers: `['svg', { viewBox: '0 0 24 24' }, [...]]`. */
export type El = [tag: string | Pair, attrs?: Record<string, unknown>, children?: Array<El | string>]
export type SlotContent = string | El

export interface ContractCase {
  name: string
  /** Props with identical names in both adapters. */
  props?: Record<string, unknown>
  /** The bound value (`v-model` in Vue, the controlled prop in React). */
  model?: unknown
  /** Adapter-specific extras (e.g. a React-only `defaultChecked`). */
  vue?: Record<string, unknown>
  react?: Record<string, unknown>
  /** Vue slot name → content. `default` becomes React `children`; other names become props. */
  slots?: Record<string, SlotContent>
  /** Vue-only slots whose React equivalent is a prop (e.g. `panel-a` ↔ `panels`). */
  vueSlots?: Record<string, SlotContent>
  /** CSS selector (in `document.body`) of the part to compare, for portalled surfaces. */
  root?: string
  /** Interaction run against the rendered DOM before comparing. */
  act?: (container: HTMLElement) => void | Promise<void>
}

export interface Contract {
  name: string
  vue: Component
  react: ComponentType<any>
  /** Prop name of the bound value: Vue (`modelValue`, `open`…) and React (`value`, `checked`, `open`…). */
  model?: { vue: string; react: string }
  cases: ContractCase[]
}

const toVue = (c: SlotContent): ReturnType<typeof h> | string => {
  if (typeof c === 'string') return c
  const [tag, attrs = {}, kids] = c
  if (typeof tag !== 'string') return h(tag.vue, attrs, kids ? { default: () => kids.map(toVue) } : undefined)
  return h(tag, attrs, kids?.map(toVue))
}

const reactAttrs = (attrs: Record<string, unknown> = {}) =>
  Object.fromEntries(
    Object.entries(attrs).map(([k, v]) => [
      k === 'class' ? 'className' : k.includes('-') && !k.startsWith('aria-') && !k.startsWith('data-') ? k.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) : k,
      v,
    ]),
  )
const toReact = (c: SlotContent): ReactNode => {
  if (typeof c === 'string') return c
  const [tag, attrs, kids] = c
  const children = kids?.map(toReact) ?? []
  // Components get their props verbatim (camelCase in both adapters); DOM tags get React names.
  if (typeof tag !== 'string') return createElement(tag.react, attrs ?? {}, ...children)
  return createElement(tag, reactAttrs(attrs), ...children)
}

const settle = () => new Promise((r) => setTimeout(r, 40))

function snapshot(container: HTMLElement, root?: string): string {
  return root ? normalize(document.body.querySelector(root)) : normalize(container)
}

export async function renderVue(contract: Contract, c: ContractCase): Promise<string> {
  const container = document.body.appendChild(document.createElement('div'))
  const props: Record<string, unknown> = { ...c.props, ...c.vue }
  if (contract.model && 'model' in c) props[contract.model.vue] = c.model
  const slots = Object.fromEntries(Object.entries({ ...c.slots, ...c.vueSlots }).map(([k, v]) => [k, () => toVue(v)]))
  // Plain createApp (not test-utils): no wrapper element, no auto-stubbed transitions.
  const app = createApp({ render: () => h(contract.vue, props, slots) })
  app.mount(container)
  await nextTick()
  await settle()
  if (c.act) {
    await c.act(container)
    await nextTick()
    await settle()
  }
  const out = snapshot(container, c.root)
  app.unmount()
  container.remove()
  return out
}

export async function renderReactCase(contract: Contract, c: ContractCase): Promise<string> {
  const container = document.body.appendChild(document.createElement('div'))
  const props: Record<string, unknown> = { ...c.props, ...c.react }
  // `class` is the one fallthrough attribute whose React name differs.
  if ('class' in props) {
    props.className = props.class
    delete props.class
  }
  if (contract.model && 'model' in c) props[contract.model.react] = c.model
  for (const [k, v] of Object.entries(c.slots ?? {})) props[k === 'default' ? 'children' : k] = toReact(v)
  const view = renderReact(createElement(contract.react, props), { container })
  await act(settle)
  if (c.act) {
    await act(async () => {
      await c.act!(container)
    })
    await act(settle)
  }
  const out = snapshot(container, c.root)
  view.unmount()
  container.remove()
  return out
}
