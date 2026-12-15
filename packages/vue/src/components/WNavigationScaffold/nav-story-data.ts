import { iconSvg, icons } from '../../stories/icons.ts'
import type { NavItem } from '../WNavigation/types.ts'

/** Shared demo destinations for the navigation stories. */
export const demoNavItems: NavItem[] = [
  { value: 'home', label: 'Home', icon: iconSvg(icons.home), activeIcon: iconSvg(icons.homeFilled) },
  { value: 'inbox', label: 'Inbox', icon: iconSvg(icons.mail), badge: 3, badgeLabel: '3 unread messages' },
  { value: 'explore', label: 'Explore', icon: iconSvg(icons.explore), badge: true, badgeLabel: 'New content' },
  { value: 'profile', label: 'Profile', icon: iconSvg(icons.person) },
]
