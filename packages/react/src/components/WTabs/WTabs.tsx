/**
 * WTabs — WAI-ARIA tabs with an *elastic* sliding indicator.
 *
 * - Indicator edges move on different springs (the leading edge is faster than the trailing edge),
 *   so it stretches toward the destination and contracts on arrival.
 * - Keyboard: ←/→ (RTL-aware), Home/End; roving tabindex. `activation="manual"` requires
 *   Enter/Space to select (for panels that are expensive to render).
 * - Overflowing tab bars scroll horizontally with snap; the active tab is kept in view.
 * - `swipeable`: horizontal swipe on the panel switches tabs on touch devices, while vertical
 *   scrolling stays native (`touch-action: pan-y`).
 * - Direction-aware panel transitions (content slides in from the side you navigated to).
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type HTMLAttributes } from 'react'
import { SwitchTransition } from '../../internal/CssTransition.tsx'
import { cx } from '../../internal/cx.ts'
import { useIsoLayoutEffect } from '../../internal/env.ts'
import { useControllable } from '../../internal/useControllable.ts'
import type { TabItem } from './types.ts'

export interface WTabsProps extends Omit<HTMLAttributes<HTMLElement>, 'activation' | 'align' | 'children' | 'className' | 'defaultValue' | 'items' | 'label' | 'onValueChange' | 'panels' | 'renderTab' | 'swipeable' | 'value' | 'variant'> {
  items: TabItem[]
  value?: string | number
  defaultValue?: string | number
  onValueChange?: (value: string | number) => void
  variant?: 'primary' | 'secondary'
  align?: 'start' | 'center' | 'stretch'
  activation?: 'auto' | 'manual'
  swipeable?: boolean
  label?: string
  /** Custom tab content (Vue's `tab` slot). */
  renderTab?: (item: TabItem, selected: boolean) => ReactNode
  /** Panel content per tab value (Vue's `panel-<value>` slots). */
  panels?: Record<string | number, ReactNode>
  /** Panel content for every tab, or a function of the selected item (Vue's default slot). */
  children?: ReactNode | ((item: TabItem) => ReactNode)
  className?: string
}

export function WTabs({
  items,
  value,
  defaultValue,
  onValueChange,
  variant = 'primary',
  align = 'start',
  activation = 'auto',
  swipeable = true,
  /** The tablist's accessible name (the pagination's convention: the landmark is named). Kept identical to the Vue default for DOM parity. */
  label = 'Tabs',
  renderTab,
  panels,
  children,
  className,
  ...rest
}: WTabsProps) {
  const firstEnabled = items.find((i) => !i.disabled)?.value
  const [model, setModel] = useControllable<string | number | undefined>(value, defaultValue ?? firstEnabled, onValueChange as (v: string | number | undefined) => void)
  const uid = useId()
  const list = useRef<HTMLDivElement>(null)
  const tabEls = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = Math.max(0, items.findIndex((i) => i.value === model))
  const selectedItem = items[selectedIndex]
  const [focusIndex, setFocusIndex] = useState(selectedIndex)
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward')
  const [indicator, setIndicator] = useState({ left: 0, right: 0, moving: 'none' as 'forward' | 'backward' | 'none' })
  const tabId = (i: number) => `wk-tab-${uid}-${i}`
  const panelId = `wk-tabpanel-${uid}`
  const isRtl = () => (list.current ? getComputedStyle(list.current).direction === 'rtl' : false)

  const select = (index: number, focus = true) => {
    const item = items[index]
    if (!item || item.disabled) return
    setDirection(index >= selectedIndex ? 'forward' : 'backward')
    setFocusIndex(index)
    setModel(item.value)
    if (focus) tabEls.current[index]?.focus()
  }
  const nextEnabled = (from: number, step: 1 | -1) => {
    const n = items.length
    for (let k = 1; k <= n; k++) {
      const i = (from + step * k + n) % n
      if (!items[i]?.disabled) return i
    }
    return from
  }
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = isRtl()
    let target: number | null = null
    if (e.key === 'ArrowRight') target = nextEnabled(index, rtl ? -1 : 1)
    else if (e.key === 'ArrowLeft') target = nextEnabled(index, rtl ? 1 : -1)
    else if (e.key === 'Home') target = nextEnabled(-1, 1)
    else if (e.key === 'End') target = nextEnabled(items.length, -1)
    else if ((e.key === 'Enter' || e.key === ' ') && activation === 'manual') {
      e.preventDefault()
      select(index)
      return
    }
    if (target === null) return
    e.preventDefault()
    setFocusIndex(target)
    if (activation === 'auto') select(target)
    else tabEls.current[target]?.focus()
  }

  const measure = () => {
    const el = tabEls.current[selectedIndex]
    const host = list.current
    if (!el || !host) return
    let left = el.offsetLeft
    let width = el.offsetWidth
    if (variant === 'primary') {
      const labelEl = el.querySelector<HTMLElement>('.wk-tabs__label')
      if (labelEl) {
        const inset = Math.max(0, (width - labelEl.offsetWidth) / 2 - 2)
        left += inset
        width -= inset * 2
      }
    }
    const right = host.scrollWidth - (left + width)
    setIndicator((prev) => {
      const moving = left > prev.left ? 'forward' : left < prev.left ? 'backward' : 'none'
      return prev.left === left && prev.right === right && prev.moving === moving ? prev : { left, right, moving }
    })
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }
  const measureRef = useRef(measure)
  measureRef.current = measure

  useIsoLayoutEffect(() => {
    setFocusIndex(selectedIndex)
    measure()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, items, variant])
  useEffect(() => {
    if (!list.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measureRef.current())
    ro.observe(list.current)
    return () => ro.disconnect()
  }, [])

  /* swipe between panels */
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null)
  const onPanelDown = (e: PointerEvent) => {
    if (!swipeable || e.pointerType === 'mouse') return
    swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() }
  }
  const onPanelUp = (e: PointerEvent) => {
    const s = swipe.current
    if (!s) return
    swipe.current = null
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5 || performance.now() - s.t > 600) return
    const forward = dx < 0 !== isRtl()
    const target = nextEnabled(selectedIndex, forward ? 1 : -1)
    if ((forward && target > selectedIndex) || (!forward && target < selectedIndex)) select(target, false)
  }

  const panelContent = selectedItem ? (panels?.[selectedItem.value] ?? (typeof children === 'function' ? children(selectedItem) : children)) : undefined

  return (
    <div {...rest} className={cx('wk-tabs', `wk-tabs--${variant}`, `wk-tabs--align-${align}`, className)}>
      <div
        ref={list}
        className="wk-tabs__list"
        role="tablist"
        aria-label={label}
        data-moving={indicator.moving}
        style={{ '--_l': `${indicator.left}px`, '--_r': `${indicator.right}px` } as CSSProperties}
      >
        {items.map((item, i) => (
          <button
            key={item.value}
            id={tabId(i)}
            ref={(el) => {
              tabEls.current[i] = el
            }}
            type="button"
            role="tab"
            className="wk-tabs__tab"
            aria-selected={i === selectedIndex ? 'true' : 'false'}
            aria-controls={panelContent != null ? panelId : undefined}
            aria-disabled={item.disabled ? 'true' : undefined}
            tabIndex={i === focusIndex ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {renderTab ? (
              renderTab(item, i === selectedIndex)
            ) : (
              <span className="wk-tabs__label">
                {item.label}
                {item.badge !== undefined && <span className="wk-tabs__badge">{item.badge}</span>}
              </span>
            )}
          </button>
        ))}
        <span className="wk-tabs__indicator" aria-hidden="true" />
      </div>
      {selectedItem && panelContent != null && (
        <div
          id={panelId}
          className="wk-tabs__panels"
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={tabId(selectedIndex)}
          onPointerDown={onPanelDown}
          onPointerUp={onPanelUp}
          onPointerCancel={() => (swipe.current = null)}
        >
          <SwitchTransition name={`wk-tabs-${direction}`}>
            <div key={selectedItem.value} className="wk-tabs__panel">
              {panelContent}
            </div>
          </SwitchTransition>
        </div>
      )}
    </div>
  )
}
