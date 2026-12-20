import type { TFunction } from 'i18next';

import { api } from './api';
import type { Category } from './appliances';
import { todayYmd } from './schedule';
import { findTemplate } from './templates';
import { changed } from './dataChanged';

export type Task = {
  id: string;
  title: string;
  description: string | null;
  templateKey: string | null;
  intervalDays: number;
  nextDueAt: string;
  lastDoneAt: string | null;
  appliance: { id: string; name: string; category: Category } | null;
};

export type TaskLog = { id: string; doneAt: string; notes: string | null; doneBy: { name: string } | null };

export type TaskInput = {
  title: string;
  description: string | null;
  templateKey: string | null;
  applianceId: string | null;
  intervalDays: number;
  nextDueAt: string; // "YYYY-MM-DD"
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
export function taskTitle(task: Pick<Task, 'title' | 'templateKey'>, t: TFunction): string {
  return findTemplate(task.templateKey) ? t(`templates.${task.templateKey}.title`) : task.title;
}

export function taskIcon(task: Pick<Task, 'templateKey'>): string {
  return findTemplate(task.templateKey)?.icon ?? '🗓️';
}
