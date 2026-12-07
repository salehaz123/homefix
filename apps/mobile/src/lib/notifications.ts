import type { Href } from 'expo-router';
import type { TFunction } from 'i18next';

import { api } from './api';
import type { Category } from './appliances';
import { daysUntil, todayYmd } from './schedule';
import { taskTitle } from './tasks';

export type NotificationKind =
  | 'WARRANTY_30'
  | 'WARRANTY_7'
  | 'WARRANTY_TODAY'
  | 'TASK_DUE'
  | 'TASK_OVERDUE'
  | 'NIGHT_CHECK';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  dueDate: string;
  createdAt: string;
  readAt: string | null;
  appliance: { id: string; name: string; category: Category; warrantyUntil: string | null } | null;
  task: {
    id: string;
    title: string;
    templateKey: string | null;
    nextDueAt: string | null;
    appliance: { name: string } | null;
  } | null;
};

export const NIGHT_ITEMS = [
  'FRIDGE_DOOR',
  'STOVE_GAS',
  'WATER_HEATER',
  'IRON_HEATER',
  'WASHING_MACHINE',
  'FRONT_DOOR',
  'WINDOWS',
] as const;

export type NightItem = (typeof NIGHT_ITEMS)[number];

export const NIGHT_ICONS: Record<NightItem, string> = {
  FRIDGE_DOOR: '🧊',
  STOVE_GAS: '🔥',
  WATER_HEATER: '🚿',
  IRON_HEATER: '🔌',
  WASHING_MACHINE: '🧺',
  FRONT_DOOR: '🚪',
  WINDOWS: '🪟',
};

export type NotificationSettings = {
  warranty: boolean;
  maintenance: boolean;
  nightCheck: boolean;
  nightCheckTime: string; // "HH:MM"
  nightItems: NightItem[];
};

export const NIGHT_TIMES = ['20:00', '21:00', '22:00', '22:30', '23:00', '23:30'];

/** The current time as "HH:MM". */
export function nowHm(now = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** The server needs the user's own date and time to know if it is "tonight" yet. */
export function clockQuery(now = new Date()): string {
  return `?today=${todayYmd(now)}&time=${encodeURIComponent(nowHm(now))}`;
}

export const listNotifications = (token: string) =>
  api<{ notifications: AppNotification[]; unread: number }>(`/notifications${clockQuery()}`, { token });

export const unreadCount = (token: string) =>
  api<{ unread: number }>(`/notifications/count${clockQuery()}`, { token }).then((r) => r.unread);

export const markRead = (token: string, id: string) => api<void>(`/notifications/${id}/read`, { method: 'POST', token });

export const dismissNotification = (token: string, id: string) =>
  api<void>(`/notifications/${id}/dismiss`, { method: 'POST', token });

export const markAllRead = (token: string) => api<void>('/notifications/read-all', { method: 'POST', token });

export const getSettings = (token: string) =>
  api<{ settings: NotificationSettings }>('/notifications/settings', { token }).then((r) => r.settings);

export const saveSettings = (token: string, settings: NotificationSettings) =>
  api<{ settings: NotificationSettings }>('/notifications/settings', {
    method: 'PUT',
    body: {
      warranty: settings.warranty,
      maintenance: settings.maintenance,
      nightCheck: settings.nightCheck,
      nightCheckTime: settings.nightCheckTime,
      nightItems: settings.nightItems,
    },
    token,
  }).then((r) => r.settings);

/** "Today", "Yesterday", "Tomorrow" or the date. */
export function dayLabel(ymd: string, t: TFunction, today = todayYmd()): string {
  const days = daysUntil(ymd, today);
  if (days === 0) return t('notifications.today');
  if (days === -1) return t('notifications.yesterday');
  if (days === 1) return t('notifications.tomorrow');
  return ymd.slice(0, 10);
}

/** Icon, words and the page to open, in the user's language. */
export function describeNotification(
  n: AppNotification,
  t: TFunction,
  today = todayYmd(),
): { icon: string; title: string; body: string; href: Href } {
  switch (n.kind) {
    case 'WARRANTY_30':
    case 'WARRANTY_7':
    case 'WARRANTY_TODAY': {
      const name = n.appliance?.name ?? '';
      const end = n.appliance?.warrantyUntil?.slice(0, 10) ?? n.dueDate.slice(0, 10);
      const days = daysUntil(end, today);
      const href: Href = n.appliance ? `/appliances/${n.appliance.id}` : '/appliances';
      if (days > 0) {
        return {
          icon: '🛡️',
          title: t('notifications.warrantySoonTitle'),
          body: t(days === 1 ? 'notifications.warrantyTomorrowBody' : 'notifications.warrantySoonBody', {
            name,
            days,
            date: end,
          }),
          href,
        };
      }
      return {
        icon: '🛡️',
        title: t(days === 0 ? 'notifications.warrantyTodayTitle' : 'notifications.warrantyEndedTitle'),
        body: t(days === 0 ? 'notifications.warrantyTodayBody' : 'notifications.warrantyEndedBody', { name, date: end }),
        href,
      };
    }
    case 'TASK_DUE':
    case 'TASK_OVERDUE': {
      const title = n.task ? taskTitle(n.task, t) : '';
      const where = n.task?.appliance?.name ? ` · ${n.task.appliance.name}` : '';
      const due = n.task?.nextDueAt?.slice(0, 10) ?? n.dueDate.slice(0, 10);
      const days = daysUntil(due, today);
      const href: Href = n.task ? `/maintenance/${n.task.id}` : '/maintenance';
      if (days < 0) {
        return {
          icon: '🔧',
          title: t('notifications.taskOverdueTitle'),
          body:
            t(days === -1 ? 'notifications.taskOverdueOneBody' : 'notifications.taskOverdueBody', { title, days: -days }) +
            where,
          href,
        };
      }
      return {
        icon: '🔧',
        title: t('notifications.taskDueTitle'),
        body: t(days === 0 ? 'notifications.taskTodayBody' : 'notifications.taskTomorrowBody', { title }) + where,
        href,
      };
    }
    case 'NIGHT_CHECK':
      return { icon: '🌙', title: t('notifications.nightTitle'), body: t('notifications.nightBody'), href: '/night-check' };
  }
}
