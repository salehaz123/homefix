import { describe, expect, it } from 'vitest';

import en from '../src/i18n/locales/en.json';
import { actionHref, EMERGENCY_NUMBERS, LEVEL_STYLE, STARTERS } from '../src/lib/assistant';

describe('assistant buttons', () => {
  it('a fault report opens the filled-in form', () => {
    expect(actionHref({ type: 'REPORT_FAULT', applianceId: 'ac1', title: 'AC dripping', details: 'Since yesterday' })).toEqual({
      pathname: '/repairs/new',
      params: { title: 'AC dripping', applianceId: 'ac1', details: 'Since yesterday' },
    });
    expect(actionHref({ type: 'REPORT_FAULT', applianceId: null, title: 'Leak', details: null })).toEqual({
      pathname: '/repairs/new',
      params: { title: 'Leak' },
    });
  });

  it('links open the right page', () => {
    expect(actionHref({ type: 'OPEN', page: 'APPLIANCE', id: 'a1' })).toEqual({ pathname: '/appliances/[id]', params: { id: 'a1' } });
    expect(actionHref({ type: 'OPEN', page: 'TASK', id: null })).toBe('/maintenance');
    expect(actionHref({ type: 'OPEN', page: 'NIGHT_CHECK', id: null })).toBe('/night-check');
    expect(actionHref({ type: 'OPEN', page: 'TROUBLESHOOTING', id: null })).toBe('/knowledge');
  });

  it('a reminder is added in place, not by opening a page', () => {
    expect(
      actionHref({ type: 'ADD_REMINDER', applianceId: null, title: 'Clean filter', intervalDays: 90, firstDate: '2026-12-20' }),
    ).toBeNull();
  });

  it('every level, emergency number and starter question has words', () => {
    const a = en.assistant as unknown as {
      levels: Record<string, string>;
      emergency: Record<string, string>;
      starters: Record<string, string>;
    };
    for (const level of Object.keys(LEVEL_STYLE)) expect(a.levels[level]).toBeTruthy();
    for (const e of EMERGENCY_NUMBERS) expect(a.emergency[e.key]).toBeTruthy();
    for (const s of STARTERS) expect(a.starters[s]).toBeTruthy();
    expect(EMERGENCY_NUMBERS.map((e) => e.number)).toEqual(['102', '101', '103']);
  });
});
