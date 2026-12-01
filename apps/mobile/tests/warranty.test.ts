import { describe, expect, it } from 'vitest';

import { isRealDate, toDateInput, warrantySortKey, warrantyStatus } from '../src/lib/warranty';

const today = new Date(2026, 11, 1); // 1 Dec 2026

describe('warrantyStatus', () => {
  it('is "none" when there is no warranty date', () => {
    expect(warrantyStatus(null, today).status).toBe('none');
  });

  it('is "active" when more than 30 days are left', () => {
    expect(warrantyStatus('2027-06-01T00:00:00.000Z', today).status).toBe('active');
  });

  it('is "expiring" within 30 days and counts the days', () => {
    expect(warrantyStatus('2026-12-13T00:00:00.000Z', today)).toEqual({ status: 'expiring', daysLeft: 12 });
    expect(warrantyStatus('2026-12-01T00:00:00.000Z', today)).toEqual({ status: 'expiring', daysLeft: 0 });
  });

  it('is "expired" after the end date', () => {
    expect(warrantyStatus('2026-11-30T00:00:00.000Z', today).status).toBe('expired');
  });
});

describe('warrantySortKey', () => {
  it('puts ending-soon first, then valid, then expired, then no info', () => {
    const items = [null, '2020-01-01', '2030-01-01', '2026-12-10'];
    const sorted = [...items].sort((a, b) => warrantySortKey(a, today) - warrantySortKey(b, today));
    expect(sorted).toEqual(['2026-12-10', '2030-01-01', '2020-01-01', null]);
  });
});

describe('dates', () => {
  it('accepts real dates only', () => {
    expect(isRealDate('2026-02-28')).toBe(true);
    expect(isRealDate('2026-02-30')).toBe(false);
    expect(isRealDate('31/12/2026')).toBe(false);
  });

  it('turns server dates into form dates', () => {
    expect(toDateInput('2027-06-01T00:00:00.000Z')).toBe('2027-06-01');
    expect(toDateInput(null)).toBe('');
  });
});
