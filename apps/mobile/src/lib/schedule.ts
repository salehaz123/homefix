// Date helpers for maintenance. Plain functions (no React) so they are easy to test.
// Dates are whole days written as "YYYY-MM-DD".

const DAY = 86_400_000;

/** Today in the user's own time zone, as "YYYY-MM-DD". */
export function todayYmd(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

export function addDaysYmd(ymd: string, days: number): string {
  return new Date(Date.parse(ymd) + days * DAY).toISOString().slice(0, 10);
}

/** Whole days from today until the date (negative = in the past). */
export function daysUntil(isoOrYmd: string, today = todayYmd()): number {
  return Math.round((Date.parse(isoOrYmd.slice(0, 10)) - Date.parse(today)) / DAY);
}

export type DueStatus = 'overdue' | 'today' | 'soon' | 'later';

export const SOON_DAYS = 7;

/** Overdue, due today, due within a week, or later. */
export function dueStatus(nextDueAt: string | null, today = todayYmd()): { status: DueStatus; days: number } {
  if (!nextDueAt) return { status: 'later', days: Infinity };
  const days = daysUntil(nextDueAt, today);
  if (days < 0) return { status: 'overdue', days: -days };
  if (days === 0) return { status: 'today', days: 0 };
  if (days <= SOON_DAYS) return { status: 'soon', days };
  return { status: 'later', days };
}

/** The next time a yearly date (e.g. October 1st) comes around, from today. */
export function nextYearly(month: number, day: number, today = todayYmd()): string {
  const year = Number(today.slice(0, 4));
  const thisYear = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return thisYear >= today ? thisYear : `${year + 1}${thisYear.slice(4)}`;
}
