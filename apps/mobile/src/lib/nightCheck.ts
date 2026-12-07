import { api } from './api';
import type { NightItem } from './notifications';
import { todayYmd } from './schedule';

export type NightCheck = {
  date: string; // "YYYY-MM-DD"
  items: NightItem[]; // checked tonight
  chosen: NightItem[]; // what the user wants to check every night
  done: boolean;
  streak: number; // nights in a row
  history: { date: string; done: boolean }[]; // newest first
};

export const getNightCheck = (token: string, today = todayYmd()) =>
  api<NightCheck>(`/night-check?today=${today}`, { token });

export const saveNightCheck = (token: string, date: string, items: NightItem[]) =>
  api<NightCheck>('/night-check', { method: 'PUT', body: { date, items }, token });

/** Checks or unchecks one item. */
export function toggleItem(items: NightItem[], item: NightItem): NightItem[] {
  return items.includes(item) ? items.filter((i) => i !== item) : [...items, item];
}

/** How many of the chosen items are checked. */
export function progress(items: NightItem[], chosen: NightItem[]): { checked: number; total: number } {
  return { checked: chosen.filter((i) => items.includes(i)).length, total: chosen.length };
}
