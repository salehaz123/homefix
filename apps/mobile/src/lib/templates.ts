import type { Category } from './appliances';
import { addDaysYmd, nextYearly, todayYmd } from './schedule';

/**
 * Recommended maintenance tasks. Titles and tips are translated in the app
 * (see "templates" in the language files), so the same task shows in English, Arabic or Hebrew.
 */
export type TaskTemplate = {
  key: string;
  icon: string;
  intervalDays: number;
  /** Appliance types this task is for. Empty = for the whole home. */
  categories: Category[];
  /** For yearly seasonal tasks: the month and day it should happen. */
  season?: { month: number; day: number };
};

export const TEMPLATES: TaskTemplate[] = [
  { key: 'AC_FILTER', icon: '🧽', intervalDays: 90, categories: ['AIR_CONDITIONER'] },
  { key: 'AC_PRE_SUMMER', icon: '☀️', intervalDays: 365, categories: ['AIR_CONDITIONER'], season: { month: 5, day: 1 } },
  { key: 'BOILER_TIMER', icon: '⏲️', intervalDays: 30, categories: ['WATER_HEATER'] },
  { key: 'BOILER_INSPECTION', icon: '🔍', intervalDays: 365, categories: ['WATER_HEATER'] },
  { key: 'OVEN_CLEAN', icon: '🧼', intervalDays: 90, categories: ['OVEN'] },
  { key: 'FRIDGE_COILS', icon: '🌬️', intervalDays: 180, categories: ['REFRIGERATOR'] },
  { key: 'FRIDGE_SEAL', icon: '🚪', intervalDays: 180, categories: ['REFRIGERATOR'] },
  { key: 'WASHER_DRUM', icon: '🌀', intervalDays: 30, categories: ['WASHING_MACHINE'] },
  { key: 'WASHER_FILTER', icon: '🪣', intervalDays: 90, categories: ['WASHING_MACHINE'] },
  { key: 'DRYER_LINT', icon: '🧹', intervalDays: 90, categories: ['DRYER'] },
  { key: 'DISHWASHER_FILTER', icon: '🍽️', intervalDays: 30, categories: ['DISHWASHER'] },
  { key: 'SMOKE_TEST', icon: '🚨', intervalDays: 30, categories: ['SMOKE_DETECTOR'] },
  { key: 'SMOKE_BATTERY', icon: '🔋', intervalDays: 365, categories: ['SMOKE_DETECTOR'] },
  { key: 'KETTLE_DESCALE', icon: '☕', intervalDays: 60, categories: ['KETTLE'] },
  { key: 'PLUMBING_LEAKS', icon: '💧', intervalDays: 180, categories: ['PLUMBING'] },
  { key: 'ELECTRICAL_RCD', icon: '⚡', intervalDays: 180, categories: ['ELECTRICAL'] },
  // Whole home
  { key: 'HOME_RAIN_PREP', icon: '🌧️', intervalDays: 365, categories: [], season: { month: 10, day: 1 } },
  { key: 'HOME_SEALING', icon: '🏠', intervalDays: 180, categories: [] },
  { key: 'MAMAD_CHECK', icon: '🛡️', intervalDays: 180, categories: [] },
];

export const templatesFor = (category: Category | null) =>
  TEMPLATES.filter((tpl) => (category ? tpl.categories.includes(category) : tpl.categories.length === 0));

export const findTemplate = (key: string | null | undefined) => TEMPLATES.find((tpl) => tpl.key === key);

/** First due date for a new task: the season date, or one interval from today. */
export function firstDueDate(tpl: TaskTemplate, today = todayYmd()): string {
  return tpl.season ? nextYearly(tpl.season.month, tpl.season.day, today) : addDaysYmd(today, tpl.intervalDays);
}
