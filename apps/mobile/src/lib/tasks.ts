import type { TFunction } from 'i18next';

import { api } from './api';
import type { Category } from './appliances';
import { todayYmd } from './schedule';
import { findTemplate } from './templates';
import { changed } from './dataChanged';

export type UsageUnit = 'CYCLES' | 'HOURS' | 'USES';
export const USAGE_UNITS: UsageUnit[] = ['CYCLES', 'HOURS', 'USES'];

export type Task = {
  id: string;
  title: string;
  description: string | null;
  templateKey: string | null;
  /** TIME: every N days. USAGE: every N uses (washes, hours...), counted by the user. */
  triggerType: 'TIME' | 'USAGE';
  intervalDays: number | null;
  /** When it is due. A by-use task has one only once its count is reached. */
  nextDueAt: string | null;
  lastDoneAt: string | null;
  usageUnit: UsageUnit | null;
  usageInterval: number | null;
  currentUsage: number;
  appliance: { id: string; name: string; category: Category } | null;
  assignee: { id: string; name: string } | null;
};

export type TaskLog = { id: string; doneAt: string; notes: string | null; doneBy: { name: string } | null };

export type TaskInput = {
  title: string;
  description: string | null;
  templateKey: string | null;
  applianceId: string | null;
  assigneeId?: string | null;
  triggerType?: 'TIME' | 'USAGE';
  intervalDays?: number | null;
  nextDueAt?: string | null; // "YYYY-MM-DD"
  usageUnit?: UsageUnit | null;
  usageInterval?: number | null;
  currentUsage?: number;
  today?: string;
};

export const listTasks = (token: string, applianceId?: string) =>
  api<{ tasks: Task[] }>(`/tasks${applianceId ? `?applianceId=${applianceId}` : ''}`, { token }).then((r) => r.tasks);

export const getTask = (token: string, id: string) =>
  api<{ task: Task & { logs: TaskLog[] } }>(`/tasks/${id}`, { token }).then((r) => r.task);

export const createTask = (token: string, data: TaskInput) =>
  changed(api<{ task: Task }>('/tasks', { method: 'POST', body: data, token }).then((r) => r.task));

export const updateTask = (token: string, id: string, data: TaskInput) =>
  changed(api<{ task: Task }>(`/tasks/${id}`, { method: 'PUT', body: data, token }).then((r) => r.task));

export const deleteTask = (token: string, id: string) => changed(api<void>(`/tasks/${id}`, { method: 'DELETE', token }));

/** "I did it" — the server saves it to history and moves the next due date. */
export const completeTask = (token: string, id: string, doneOn = todayYmd(), notes?: string) =>
  changed(api<{ task: Task }>(`/tasks/${id}/complete`, { method: 'POST', body: { doneOn, notes }, token }).then((r) => r.task));

/** Recommended tasks show in the current language; custom tasks show what the user wrote. */
/** Count uses of a by-use task: +1 after each wash, or the number the machine shows. */
export const countUsage = (token: string, id: string, change: { add: number } | { set: number }) =>
  changed(
    api<{ task: Task }>(`/tasks/${id}/usage`, { method: 'POST', body: { ...change, today: todayYmd() }, token }).then((r) => r.task),
  );

/** How far a by-use task is: 0 to 1 (1 = due). */
export function usageProgress(task: Pick<Task, 'currentUsage' | 'usageInterval'>): number {
  if (!task.usageInterval) return 0;
  return Math.min(1, task.currentUsage / task.usageInterval);
}

/** Soonest first; tasks with no date yet (by use, not reached) last. */
export function byDue(a: Pick<Task, 'nextDueAt'>, b: Pick<Task, 'nextDueAt'>): number {
  if (!a.nextDueAt) return b.nextDueAt ? 1 : 0;
  if (!b.nextDueAt) return -1;
  return a.nextDueAt.localeCompare(b.nextDueAt);
}

/** "Every 90 days" or "Every 30 runs". */
export function taskEvery(task: Pick<Task, 'triggerType' | 'intervalDays' | 'usageInterval' | 'usageUnit'>, t: TFunction): string {
  return task.triggerType === 'USAGE'
    ? t('maintenance.everyUsage', { count: task.usageInterval ?? 0, unit: t(`maintenance.unit.${task.usageUnit ?? 'USES'}`) })
    : t('maintenance.every', { days: task.intervalDays ?? 0 });
}

export function taskTitle(task: Pick<Task, 'title' | 'templateKey'>, t: TFunction): string {
  return findTemplate(task.templateKey) ? t(`templates.${task.templateKey}.title`) : task.title;
}

export function taskIcon(task: Pick<Task, 'templateKey'>): string {
  return findTemplate(task.templateKey)?.icon ?? '🗓️';
}
