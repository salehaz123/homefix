// Decides which notifications a user should see right now.
// Plain functions (no database) so the rules are easy to read and to test.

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

export type NotificationKind =
  | 'WARRANTY_30'
  | 'WARRANTY_7'
  | 'WARRANTY_TODAY'
  | 'TASK_DUE'
  | 'TASK_OVERDUE'
  | 'NIGHT_CHECK';

export type WantedNotification = {
  kind: NotificationKind;
  key: string;
  dueDate: string; // "YYYY-MM-DD"
  applianceId?: string;
  taskId?: string;
};

export type Settings = { warranty: boolean; maintenance: boolean; nightCheck: boolean; nightCheckTime: string };

export type EngineInput = {
  today: string; // "YYYY-MM-DD" in the user's own calendar
  time: string; // "HH:MM" in the user's own time
  settings: Settings;
  appliances: { id: string; warrantyUntil: Date | null }[];
  tasks: { id: string; nextDueAt: Date | null }[];
  nightCheckDone: boolean;
};

/** A warranty that ended more than this many days ago no longer shows. */
export const WARRANTY_GRACE_DAYS = 7;

const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const addDays = (day: string, n: number) => ymd(new Date(Date.parse(day) + n * DAY));

/**
 * Warranty step for "days left": 30 → within a month, 7 → within a week, 0 → today or just ended.
 * null when the end is far away or long gone.
 */
export function warrantyStep(daysLeft: number): 30 | 7 | 0 | null {
  if (daysLeft < -WARRANTY_GRACE_DAYS || daysLeft > 30) return null;
  if (daysLeft <= 0) return 0;
  if (daysLeft <= 7) return 7;
  return 30;
}

const WARRANTY_KIND = { 30: 'WARRANTY_30', 7: 'WARRANTY_7', 0: 'WARRANTY_TODAY' } as const;

/**
 * Every notification that should exist now. Each one has a key that names the event,
 * so the same event never shows twice, and a new step (30 days → 7 days) replaces the old one.
 */
export function wantedNotifications(input: EngineInput): WantedNotification[] {
  const { today, time, settings } = input;
  const out: WantedNotification[] = [];

  if (settings.warranty) {
    for (const a of input.appliances) {
      if (!a.warrantyUntil) continue;
      const end = ymd(a.warrantyUntil);
      const step = warrantyStep(daysBetween(today, end));
      if (step === null) continue;
      out.push({
        kind: WARRANTY_KIND[step],
        key: `warranty:${a.id}:${end}:${step}`,
        dueDate: step === 0 ? end : addDays(end, -step),
        applianceId: a.id,
      });
    }
  }

  if (settings.maintenance) {
    for (const task of input.tasks) {
      if (!task.nextDueAt) continue;
      const due = ymd(task.nextDueAt);
      const days = daysBetween(today, due);
      if (days < 0) {
        out.push({ kind: 'TASK_OVERDUE', key: `task:${task.id}:${due}:overdue`, dueDate: due, taskId: task.id });
      } else if (days <= 1) {
        out.push({ kind: 'TASK_DUE', key: `task:${task.id}:${due}:due`, dueDate: due, taskId: task.id });
      }
    }
  }

  if (settings.nightCheck && !input.nightCheckDone && time >= settings.nightCheckTime) {
    out.push({ kind: 'NIGHT_CHECK', key: `night:${today}`, dueDate: today });
  }

  return out;
}

/** The night check counts as done when every chosen item was checked. */
export function isNightCheckDone(checked: string[], chosen: string[]): boolean {
  return chosen.every((item) => checked.includes(item));
}
