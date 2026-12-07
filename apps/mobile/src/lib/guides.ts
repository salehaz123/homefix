import type { TFunction } from 'i18next';

import type { Category } from './appliances';

/**
 * Common faults and what to try before calling a technician.
 * The words are in the translation files under "guides.<KEY>": title, s1..s3 (steps) and callIf.
 */
export type Problem = {
  key: string;
  category: Category;
  /** true = usually needs a professional (gas, electricity, water pressure). */
  pro?: boolean;
};

export const STEPS_PER_PROBLEM = 3;

export const PROBLEMS: Problem[] = [
  { key: 'AC_NOT_COOLING', category: 'AIR_CONDITIONER' },
  { key: 'AC_DRIPPING', category: 'AIR_CONDITIONER' },
  { key: 'AC_BAD_SMELL', category: 'AIR_CONDITIONER' },
  { key: 'HEATER_NO_HOT_WATER', category: 'WATER_HEATER' },
  { key: 'HEATER_LEAK', category: 'WATER_HEATER', pro: true },
  { key: 'OVEN_NOT_HEATING', category: 'OVEN' },
  { key: 'OVEN_UNEVEN', category: 'OVEN' },
  { key: 'FRIDGE_NOT_COLD', category: 'REFRIGERATOR' },
  { key: 'FRIDGE_WATER_LEAK', category: 'REFRIGERATOR' },
  { key: 'FRIDGE_NOISY', category: 'REFRIGERATOR' },
  { key: 'WASHER_NOT_DRAINING', category: 'WASHING_MACHINE' },
  { key: 'WASHER_SHAKING', category: 'WASHING_MACHINE' },
  { key: 'WASHER_NOT_STARTING', category: 'WASHING_MACHINE' },
  { key: 'DRYER_NOT_DRYING', category: 'DRYER' },
  { key: 'DISHWASHER_NOT_CLEAN', category: 'DISHWASHER' },
  { key: 'DISHWASHER_NOT_DRAINING', category: 'DISHWASHER' },
  { key: 'SMOKE_BEEPING', category: 'SMOKE_DETECTOR' },
  { key: 'KETTLE_SWITCHES_OFF', category: 'KETTLE' },
  { key: 'DRAIN_CLOGGED', category: 'PLUMBING' },
  { key: 'TAP_DRIPPING', category: 'PLUMBING' },
  { key: 'BREAKER_TRIPS', category: 'ELECTRICAL', pro: true },
  { key: 'OUTLET_DEAD', category: 'ELECTRICAL', pro: true },
  { key: 'GENERIC_NOT_WORKING', category: 'OTHER' },
];

export function findProblem(key: string | undefined): Problem | undefined {
  return PROBLEMS.find((p) => p.key === key);
}

/** Problems for one kind of appliance. Every kind also gets the general "not turning on" guide. */
export function problemsFor(category: Category): Problem[] {
  const own = PROBLEMS.filter((p) => p.category === category);
  return category === 'OTHER' ? own : [...own, findProblem('GENERIC_NOT_WORKING')!];
}

/** Categories that have their own guides, in list order. */
export const GUIDE_CATEGORIES: Category[] = [...new Set(PROBLEMS.map((p) => p.category))];

/** Lower-case words, without punctuation, Arabic short vowels or the Arabic "the" (ال). */
export function searchWords(text: string): string[] {
  return text
    .toLocaleLowerCase()
    .replace(/[\u064B-\u0652\u0670]/g, '') // Arabic short vowels and shadda
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w));
}

/** All the words of a problem in the current language, for searching. */
function problemWords(p: Problem, t: TFunction): string[] {
  const parts = [
    t(`guides.${p.key}.title`),
    t(`guides.${p.key}.callIf`),
    t(`categories.${p.category}`),
    ...Array.from({ length: STEPS_PER_PROBLEM }, (_, i) => t(`guides.${p.key}.s${i + 1}`)),
  ];
  return searchWords(parts.join(' '));
}

/**
 * Problems where every typed word starts a word of the guide (so "drip" finds "dripping",
 * but "ac" does not match "replacement"), optionally only for one kind of appliance.
 */
export function searchProblems(query: string, t: TFunction, category?: Category): Problem[] {
  const typed = searchWords(query);
  return PROBLEMS.filter((p) => !category || p.category === category).filter((p) => {
    if (typed.length === 0) return true;
    const words = problemWords(p, t);
    return typed.every((q) => words.some((w) => w.startsWith(q)));
  });
}
