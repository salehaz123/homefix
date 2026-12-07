// Which alerts to put on the phone, so they arrive even when the app is closed.
// Plain function (no React, no phone APIs) so it is easy to test.

import type { TFunction } from 'i18next';

import type { NotificationSettings } from './notifications';
import { addDaysYmd } from './schedule';

export type PlannedAlert = {
  id: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM"
  title: string;
  body: string;
  href: string; // page to open when tapped
};

type PlanInput = {
  today: string;
  now: string; // "HH:MM"
  settings: NotificationSettings;
  appliances: { id: string; name: string; warrantyUntil: string | null }[];
  tasks: { id: string; name: string; nextDueAt: string | null }[];
  nightDoneToday: boolean;
  t: TFunction;
};

/** Morning alerts come at 09:00. */
export const MORNING = '09:00';
/** Phones keep a limited number of planned alerts (iPhone: 64), so we keep the soonest. */
export const MAX_ALERTS = 60;
export const NIGHTS_AHEAD = 7;

export function planDeviceAlerts(input: PlanInput): PlannedAlert[] {
  const { today, now, settings, t } = input;
  const alerts: PlannedAlert[] = [];

  if (settings.warranty) {
    for (const a of input.appliances) {
      if (!a.warrantyUntil) continue;
      const end = a.warrantyUntil.slice(0, 10);
      for (const before of [30, 7, 0]) {
        alerts.push({
          id: `warranty-${a.id}-${before}`,
          date: addDaysYmd(end, -before),
          time: MORNING,
          title: t(before === 0 ? 'notifications.warrantyTodayTitle' : 'notifications.warrantySoonTitle'),
          body:
            before === 0
              ? t('notifications.warrantyTodayBody', { name: a.name, date: end })
              : t('notifications.warrantySoonBody', { name: a.name, days: before, date: end }),
          href: `/appliances/${a.id}`,
        });
      }
    }
  }

  if (settings.maintenance) {
    for (const task of input.tasks) {
      if (!task.nextDueAt) continue;
      alerts.push({
        id: `task-${task.id}`,
        date: task.nextDueAt.slice(0, 10),
        time: MORNING,
        title: t('notifications.taskDueTitle'),
        body: t('notifications.taskTodayBody', { title: task.name }),
        href: `/maintenance/${task.id}`,
      });
    }
  }

  if (settings.nightCheck) {
    for (let i = input.nightDoneToday ? 1 : 0; i < NIGHTS_AHEAD; i++) {
      alerts.push({
        id: `night-${i}`,
        date: addDaysYmd(today, i),
        time: settings.nightCheckTime,
        title: t('notifications.nightTitle'),
        body: t('notifications.nightBody'),
        href: '/night-check',
      });
    }
  }

  // Only what is still ahead of us, soonest first.
  return alerts
    .filter((a) => a.date > today || (a.date === today && a.time > now))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .slice(0, MAX_ALERTS);
}
