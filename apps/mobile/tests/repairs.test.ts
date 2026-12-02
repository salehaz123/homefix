import { describe, expect, it } from 'vitest';

import { costInYear, formatShekel, totalCost } from '../src/lib/repairs';

const repairs = [
  { cost: '0.1', reportedAt: '2026-03-01T00:00:00.000Z' },
  { cost: '0.2', reportedAt: '2026-05-01T00:00:00.000Z' },
  { cost: '1200', reportedAt: '2025-11-01T00:00:00.000Z' },
  { cost: null, reportedAt: '2026-06-01T00:00:00.000Z' },
];

describe('repair costs', () => {
  it('adds money exactly (no 0.30000000000000004)', () => {
    expect(totalCost(repairs)).toBe(1200.3);
  });

  it('counts only the chosen year', () => {
    expect(costInYear(repairs, 2026)).toBe(0.3);
    expect(costInYear(repairs, 2025)).toBe(1200);
  });

  it('formats shekels with thousands separators', () => {
    expect(formatShekel(1234.5)).toBe('₪1,234.50');
    expect(formatShekel(0)).toBe('₪0.00');
  });
});
