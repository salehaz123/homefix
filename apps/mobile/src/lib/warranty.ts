// Date and warranty helpers. Plain functions (no React) so they are easy to test.

export type WarrantyStatus = 'none' | 'active' | 'expiring' | 'expired';

export const EXPIRING_SOON_DAYS = 30;

/** Is the warranty still valid, ending soon (within 30 days), or over? */
export function warrantyStatus(
  warrantyUntil: string | null,
  today = new Date(),
): { status: WarrantyStatus; daysLeft: number } {
  if (!warrantyUntil) return { status: 'none', daysLeft: 0 };
  const startOfToday = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const daysLeft = Math.round((Date.parse(warrantyUntil.slice(0, 10)) - startOfToday) / 86_400_000);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft <= EXPIRING_SOON_DAYS) return { status: 'expiring', daysLeft };
  return { status: 'active', daysLeft };
}

/** Order for lists: ending soon first, then valid, then expired, then no info. */
export function warrantySortKey(warrantyUntil: string | null, today = new Date()): number {
  const { status, daysLeft } = warrantyStatus(warrantyUntil, today);
  const rank = { expiring: 0, active: 1, expired: 2, none: 3 }[status];
  return rank * 1_000_000 + Math.abs(daysLeft);
}

/** "2027-06-01T00:00:00.000Z" -> "2027-06-01" */
export function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '';
}

/** true for real calendar dates like "2026-02-28", false for "2026-02-30" or "hello". */
export function isRealDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
}
