import { describe, expect, it } from 'vitest';

import { addDaysYmd, daysUntil, dueStatus, nextYearly } from '../src/lib/schedule';
import { firstDueDate, findTemplate, templatesFor } from '../src/lib/templates';

const today = '2026-12-02';

describe('dueStatus', () => {
  it('knows overdue, today, this week and later', () => {
    expect(dueStatus('2026-11-29T00:00:00.000Z', today)).toEqual({ status: 'overdue', days: 3 });
    expect(dueStatus('2026-12-02', today)).toEqual({ status: 'today', days: 0 });
    expect(dueStatus('2026-12-09', today)).toEqual({ status: 'soon', days: 7 });
    expect(dueStatus('2026-12-10', today).status).toBe('later');
  });
});

describe('date math', () => {
  it('adds days across months and years', () => {
    expect(addDaysYmd('2026-12-05', 90)).toBe('2027-03-05');
    expect(daysUntil('2027-01-01', today)).toBe(30);
  });

  it('finds the next yearly date', () => {
    expect(nextYearly(10, 1, today)).toBe('2027-10-01'); // October already passed this year
    expect(nextYearly(12, 25, today)).toBe('2026-12-25');
  });
});

describe('recommended tasks', () => {
  it('suggests tasks that match the appliance type', () => {
    const keys = templatesFor('AIR_CONDITIONER').map((t) => t.key);
    expect(keys).toContain('AC_FILTER');
    expect(keys).not.toContain('SMOKE_TEST');
  });

  it('suggests whole-home tasks (rain season, safe room) when no appliance is chosen', () => {
    const keys = templatesFor(null).map((t) => t.key);
    expect(keys).toEqual(expect.arrayContaining(['HOME_RAIN_PREP', 'MAMAD_CHECK']));
  });

  it('schedules seasonal tasks on their date and others one interval from today', () => {
    expect(firstDueDate(findTemplate('HOME_RAIN_PREP')!, today)).toBe('2027-10-01');
    expect(firstDueDate(findTemplate('AC_FILTER')!, today)).toBe('2027-03-02');
  });
});
