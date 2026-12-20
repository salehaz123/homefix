// The home's health score and the "today" list. Plain functions (no React) so they are easy to test.

import type { Appliance } from './appliances';
import type { Repair } from './repairs';
import { daysUntil, dueStatus, todayYmd } from './schedule';
import type { Task } from './tasks';
import { warrantyStatus } from './warranty';

export type HealthLevel = 'excellent' | 'good' | 'attention' | 'poor';

export type Health = {
  score: number; // 0–100
  level: HealthLevel;
  overdue: number;
  openRepairs: number;
  expiring: number;
};

/** What each problem costs, and the most it can cost together, so one area can't hide the others. */
export const PENALTY = {
  overdueTask: { each: 10, max: 40 },
  openRepair: { each: 8, max: 24 },
  expiringWarranty: { each: 4, max: 12 },
} as const;

const capped = (count: number, p: { each: number; max: number }) => Math.min(count * p.each, p.max);

/**
 * 100 = nothing waiting. Late maintenance costs the most (it is what causes breakdowns),
 * then faults not fixed yet, then warranties about to end without a check.
 */
export function homeHealth(
  data: { appliances: Pick<Appliance, 'warrantyUntil'>[]; tasks: Pick<Task, 'nextDueAt'>[]; repairs: Pick<Repair, 'status'>[] },
  today = todayYmd(),
): Health {
  const now = new Date(`${today}T12:00:00`);
  const overdue = data.tasks.filter((t) => dueStatus(t.nextDueAt, today).status === 'overdue').length;
  const openRepairs = data.repairs.filter((r) => r.status !== 'FIXED').length;
  const expiring = data.appliances.filter((a) => warrantyStatus(a.warrantyUntil, now).status === 'expiring').length;
  const score = Math.max(
    0,
    100 -
      capped(overdue, PENALTY.overdueTask) -
      capped(openRepairs, PENALTY.openRepair) -
      capped(expiring, PENALTY.expiringWarranty),
  );
  const level: HealthLevel = score >= 85 ? 'excellent' : score >= 65 ? 'good' : score >= 40 ? 'attention' : 'poor';
  return { score, level, overdue, openRepairs, expiring };
}

export type TodayItem =
  /** days = how late (overdue) or how soon (today/soon). */
  | { kind: 'task'; id: string; task: Task; urgency: 'overdue' | 'today' | 'soon'; days: number }
  | { kind: 'repair'; id: string; repair: Repair }
  | { kind: 'warranty'; id: string; appliance: Appliance; days: number };

/** What needs doing now, most urgent first: late maintenance, open faults, due maintenance, warranties ending. */
export function todayItems(
  data: { appliances: Appliance[]; tasks: Task[]; repairs: Repair[] },
  today = todayYmd(),
  limit = 5,
): TodayItem[] {
  const now = new Date(`${today}T12:00:00`);
  const tasks = data.tasks
    .map((task) => ({ task, due: dueStatus(task.nextDueAt, today) }))
    .filter(({ due }) => due.status !== 'later')
    .sort((a, b) => daysUntil(a.task.nextDueAt!, today) - daysUntil(b.task.nextDueAt!, today)); // latest first (only tasks with a date get here)
  const items: TodayItem[] = [
    ...tasks
      .filter(({ due }) => due.status === 'overdue')
      .map(({ task, due }) => ({ kind: 'task' as const, id: task.id, task, urgency: 'overdue' as const, days: due.days })),
    ...data.repairs.filter((r) => r.status !== 'FIXED').map((repair) => ({ kind: 'repair' as const, id: repair.id, repair })),
    ...tasks
      .filter(({ due }) => due.status !== 'overdue')
      .map(({ task, due }) => ({
        kind: 'task' as const,
        id: task.id,
        task,
        urgency: due.status as 'today' | 'soon',
        days: due.days,
      })),
    ...data.appliances
      .map((appliance) => ({ appliance, w: warrantyStatus(appliance.warrantyUntil, now) }))
      .filter(({ w }) => w.status === 'expiring')
      .sort((a, b) => a.w.daysLeft - b.w.daysLeft)
      .map(({ appliance, w }) => ({ kind: 'warranty' as const, id: appliance.id, appliance, days: w.daysLeft })),
  ];
  return items.slice(0, limit);
}
