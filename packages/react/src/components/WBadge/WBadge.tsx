/**
 * WBadge — small status dot or count anchored to the top-end corner of its content.
 *
 *  - `max` caps the number ("99+"); 0 hides the badge unless `showZero`.
 *  - Count changes pop with a fast spatial spring (re-keyed span); appearing/disappearing scales
 *    from the corner. Logical inset → correct corner in RTL.
 *  - The visual badge is aria-hidden when `label` is set ("3 unread messages"), and that text is
 *    exposed to assistive tech instead of a bare "3".
 */
import type { HTMLAttributes } from 'react'
import type { ReactNode } from 'react'
import { CssTransition } from '../../internal/CssTransition.tsx'
import { cx } from '../../internal/cx.ts'

export interface WBadgeProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className' | 'color' | 'content' | 'dot' | 'hidden' | 'inline' | 'label' | 'max' | 'showZero'> {
  content?: number | string
  max?: number
  dot?: boolean
  showZero?: boolean
  hidden?: boolean
  label?: string
  color?: 'error' | 'primary' | 'secondary' | 'tertiary'
  /** Badge on an inline element (text) instead of an icon / avatar. */
  inline?: boolean
  className?: string
  children?: ReactNode
}

export function WBadge({ content, max = 99, dot = false, showZero = false, hidden = false, label, color = 'error', inline = false, className, children, ...rest }: WBadgeProps) {
  const text = dot ? '' : typeof content === 'number' ? (content > max ? `${max}+` : String(content)) : (content ?? '')
  const visible = !hidden && (dot || (text !== '' && (showZero || text !== '0')))
  return (
    <span {...rest} className={cx('wk-badge', { 'wk-badge--inline': inline }, className)}>
      {children}
      <CssTransition name="wk-badge" show={visible}>
        <span className={cx('wk-badge__badge', `wk-badge__badge--${color}`, { 'wk-badge__badge--dot': dot })} aria-hidden={label || dot ? 'true' : undefined}>
          {!dot && (
            <span key={text} className="wk-badge__text">
              {text}
            </span>
          )}
        </span>
      </CssTransition>
      {visible && label && <span className="wk-visually-hidden">{label}</span>}
    </span>
  )
}
