import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';

import { compact, formatBytes, timeAgo } from '../src/lib/admin';

// A pretend translator: shows the key and the numbers, so we can check which text was picked.
const t = ((key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key)) as unknown as TFunction;

describe('admin helpers', () => {
  it('says how long ago something happened', () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(timeAgo(null, t, now)).toBe('admin.never');
    expect(timeAgo('2026-12-18T11:59:40Z', t, now)).toBe('admin.ago.now');
    expect(timeAgo('2026-12-18T11:15:00Z', t, now)).toBe('admin.ago.minutes:{"count":45}');
    expect(timeAgo('2026-12-18T07:00:00Z', t, now)).toBe('admin.ago.hours:{"count":5}');
    expect(timeAgo('2026-12-15T12:00:00Z', t, now)).toBe('admin.ago.days:{"count":3}');
    expect(timeAgo('2026-09-01T12:00:00Z', t, now)).toBe('2026-09-01');
  });

  it('writes sizes and big numbers short', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(compact(950)).toBe('950');
    expect(compact(1234)).toBe('1.2K');
    expect(compact(45_600)).toBe('46K');
    expect(compact(2_500_000)).toBe('2.5M');
  });
});
