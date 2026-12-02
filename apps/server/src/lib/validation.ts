import { z } from 'zod';

// Small building blocks for checking what the app sends.

/** "YYYY-MM-DD" that is a real calendar day (rejects e.g. Feb 30), turned into a Date at midnight UTC. */
export const dateString = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s))
  .transform((s) => new Date(`${s}T00:00:00.000Z`));

export const optionalDate = dateString.nullable().optional();

/** Optional text; empty text becomes null so we don't store "" in the database. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === '' ? null : s))
    .nullable()
    .optional();

/** Today at midnight UTC — maintenance dates are whole days. */
export function startOfToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}
