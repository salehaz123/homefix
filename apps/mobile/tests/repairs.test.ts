import { describe, expect, it } from 'vitest';

import { costInYear, formatShekel, knownTechnicians, recentFix, totalCost, type Repair } from '../src/lib/repairs';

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

function rep(over: Partial<Repair>): Repair {
  return {
    id: Math.random().toString(36),
    title: 'x',
    description: null,
    status: 'FIXED',
    reportedAt: '2026-12-01T00:00:00.000Z',
    fixedAt: null,
    cost: null,
    technicianName: null,
    technicianPhone: null,
    company: null,
    appliance: { id: 'ac', name: 'AC', category: 'AIR_CONDITIONER' },
    ...over,
  };
}

describe('recentFix', () => {
  it('finds the latest fix of the same appliance within 90 days', () => {
    const list = [
      rep({ id: 'old', fixedAt: '2026-06-01T00:00:00.000Z' }),
      rep({ id: 'a', fixedAt: '2026-11-20T00:00:00.000Z' }),
      rep({ id: 'b', fixedAt: '2026-12-02T00:00:00.000Z' }),
      rep({ id: 'open', status: 'OPEN', reportedAt: '2026-12-18T00:00:00.000Z' }),
      rep({ id: 'other', fixedAt: '2026-12-18T00:00:00.000Z', appliance: { id: 'fr', name: 'F', category: 'REFRIGERATOR' } }),
    ];
    expect(recentFix(list, 'ac', '2026-12-19')).toMatchObject({ repair: { id: 'b' }, daysAgo: 17 });
    expect(recentFix(list, 'ac', '2026-12-19', 'b')?.repair.id).toBe('a');
    expect(recentFix(list, 'ac', '2027-06-01')).toBeNull();
  });
});

describe('knownTechnicians', () => {
  it('lists each technician once, newest first', () => {
    const list = [
      rep({ reportedAt: '2026-01-01T00:00:00.000Z', technicianName: 'Yossi', technicianPhone: '050-1234567' }),
      rep({ reportedAt: '2026-05-01T00:00:00.000Z', technicianName: 'Ahmad', company: 'Cool Ltd' }),
      rep({ reportedAt: '2026-03-01T00:00:00.000Z', technicianName: ' yossi ', technicianPhone: '0501234567' }),
      rep({ reportedAt: '2026-04-01T00:00:00.000Z', technicianName: '  ' }),
    ];
    expect(knownTechnicians(list)).toEqual([
      { name: 'Ahmad', phone: null, company: 'Cool Ltd' },
      { name: 'yossi', phone: '0501234567', company: null },
    ]);
  });
});
