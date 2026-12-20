import type { Href } from 'expo-router';

import type { IconName } from '../components/Icon';

// The app's main sections: the bottom bar on phones, the side menu on wide screens.

export type NavItem = { key: string; href: Href; icon: IconName; iconActive: IconName; match: (path: string) => boolean };

const starts = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);

export const NAV: Record<string, NavItem> = {
  home: { key: 'home', href: '/', icon: 'home-outline', iconActive: 'home', match: (p) => p === '/' || starts('/rooms')(p) },
  appliances: { key: 'appliances', href: '/appliances', icon: 'tv-outline', iconActive: 'tv', match: starts('/appliances') },
  maintenance: { key: 'maintenance', href: '/maintenance', icon: 'calendar-outline', iconActive: 'calendar', match: starts('/maintenance') },
  repairs: { key: 'repairs', href: '/repairs', icon: 'construct-outline', iconActive: 'construct', match: starts('/repairs') },
  nightCheck: { key: 'nightCheck', href: '/night-check', icon: 'moon-outline', iconActive: 'moon', match: starts('/night-check') },
  knowledge: { key: 'knowledge', href: '/knowledge', icon: 'book-outline', iconActive: 'book', match: starts('/knowledge') },
  assistant: {
    key: 'assistant',
    href: '/assistant',
    icon: 'chatbubble-ellipses-outline',
    iconActive: 'chatbubble-ellipses',
    match: starts('/assistant'),
  },
  household: { key: 'household', href: '/household', icon: 'people-outline', iconActive: 'people', match: starts('/household') },
  report: { key: 'report', href: '/report', icon: 'document-text-outline', iconActive: 'document-text', match: starts('/report') },
  notifications: {
    key: 'notifications',
    href: '/notifications',
    icon: 'notifications-outline',
    iconActive: 'notifications',
    match: starts('/notifications'),
  },
};

/** The admin's own menu: admins manage the app, they don't have a home in it. */
export const ADMIN_ITEMS: NavItem[] = [
  { key: 'adminDashboard', href: '/admin', icon: 'speedometer-outline', iconActive: 'speedometer', match: (p) => p === '/admin' },
  { key: 'adminUsers', href: '/admin/users', icon: 'people-outline', iconActive: 'people', match: starts('/admin/users') },
  {
    key: 'adminFeedback',
    href: '/admin/feedback',
    icon: 'chatbox-ellipses-outline',
    iconActive: 'chatbox-ellipses',
    match: starts('/admin/feedback'),
  },
  { key: 'adminLog', href: '/admin/log', icon: 'list-outline', iconActive: 'list', match: starts('/admin/log') },
];

/** Phone bottom bar: two on each side of the + button. */
export const TAB_ITEMS = [NAV.home, NAV.appliances, NAV.maintenance, NAV.repairs];

/** Side menu on wide screens: every section. */
export const SIDE_ITEMS = [
  NAV.home,
  NAV.appliances,
  NAV.maintenance,
  NAV.repairs,
  NAV.nightCheck,
  NAV.knowledge,
  NAV.assistant,
  NAV.notifications,
  NAV.household,
  NAV.report,
];

/** Pages that need the whole screen (typing a message, filling a form): no bottom bar there. */
export function hidesTabBar(path: string): boolean {
  return path.startsWith('/assistant') || /\/(new|edit)$/.test(path) || path === '/login';
}
