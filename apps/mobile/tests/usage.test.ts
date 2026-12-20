import { describe, expect, it } from 'vitest';

import { byDue, taskEvery, usageProgress } from '../src/lib/tasks';
import { inviteMessage, whatsappLink } from '../src/lib/home';

const t = ((key: string, opts?: Record<string, unknown>) =>
  key === 'maintenance.every'
    ? `every ${opts?.days} days`
    : key === 'maintenance.everyUsage'
      ? `every ${opts?.count} ${opts?.unit}`
      : key.split('.').pop()) as never;

describe('by-use tasks', () => {
  it('shows how far the count is, capped at full', () => {
    expect(usageProgress({ currentUsage: 15, usageInterval: 30 })).toBe(0.5);
    expect(usageProgress({ currentUsage: 45, usageInterval: 30 })).toBe(1);
    expect(usageProgress({ currentUsage: 3, usageInterval: null })).toBe(0);
  });

  it('describes how often a task repeats', () => {
    expect(taskEvery({ triggerType: 'TIME', intervalDays: 90, usageInterval: null, usageUnit: null }, t)).toBe('every 90 days');
    expect(taskEvery({ triggerType: 'USAGE', intervalDays: null, usageInterval: 30, usageUnit: 'CYCLES' }, t)).toBe('every 30 CYCLES');
  });

  it('sorts dated tasks first, soonest first, and undated by-use tasks last', () => {
    const list = [{ nextDueAt: null }, { nextDueAt: '2026-12-25' }, { nextDueAt: '2026-12-01' }, { nextDueAt: null }];
    expect(list.sort(byDue).map((x) => x.nextDueAt)).toEqual(['2026-12-01', '2026-12-25', null, null]);
  });
});

describe('invites', () => {
  it('builds the WhatsApp message with the code', () => {
    const message = inviteMessage('Join our home:', 'HF-7K2Q9P');
    expect(message).toBe('Join our home:\nHF-7K2Q9P');
    expect(whatsappLink(message)).toBe('https://wa.me/?text=Join%20our%20home%3A%0AHF-7K2Q9P');
  });
});
