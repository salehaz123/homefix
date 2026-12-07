import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';

import { progress, toggleItem } from '../src/lib/nightCheck';
import { clockQuery, dayLabel, describeNotification, nowHm, type AppNotification } from '../src/lib/notifications';
import { MAX_ALERTS, planDeviceAlerts } from '../src/lib/reminderPlan';
import { warrantyChecklist } from '../src/lib/warrantyCheck';

// A pretend translator: returns the key and its values, so tests can see what was chosen.
const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key) as unknown as TFunction;

const settings = {
  warranty: true,
  maintenance: true,
  nightCheck: true,
  nightCheckTime: '22:00',
  nightItems: ['STOVE_GAS' as const],
};

describe('notification words', () => {
  const base: AppNotification = {
    id: 'n1',
    kind: 'WARRANTY_7',
    dueDate: '2026-12-05T00:00:00.000Z',
    createdAt: '2026-12-07T08:00:00.000Z',
    readAt: null,
    appliance: { id: 'a1', name: 'Fridge', category: 'REFRIGERATOR', warrantyUntil: '2026-12-12T00:00:00.000Z' },
    task: null,
  };

  it('counts warranty days live and opens the appliance', () => {
    const d = describeNotification(base, t, '2026-12-07');
    expect(d.icon).toBe('🛡️');
    expect(d.body).toContain('"days":5');
    expect(d.href).toBe('/appliances/a1');
    expect(describeNotification(base, t, '2026-12-11').body).toContain('warrantyTomorrowBody'); // not "1 days"
    expect(describeNotification({ ...base, kind: 'WARRANTY_TODAY' }, t, '2026-12-12').title).toBe(
      'notifications.warrantyTodayTitle',
    );
    expect(describeNotification({ ...base, kind: 'WARRANTY_TODAY' }, t, '2026-12-14').title).toBe(
      'notifications.warrantyEndedTitle',
    );
  });

  it('describes maintenance due, tomorrow and late', () => {
    const task: AppNotification = {
      ...base,
      kind: 'TASK_DUE',
      appliance: null,
      task: { id: 't1', title: 'Clean filter', templateKey: null, nextDueAt: '2026-12-08', appliance: { name: 'AC' } },
    };
    expect(describeNotification(task, t, '2026-12-07').body).toBe('notifications.taskTomorrowBody {"title":"Clean filter"} · AC');
    expect(describeNotification(task, t, '2026-12-08').body).toContain('taskTodayBody');
    const late = describeNotification({ ...task, kind: 'TASK_OVERDUE' }, t, '2026-12-11');
    expect(late.body).toContain('"days":3');
    expect(late.href).toBe('/maintenance/t1');
    expect(describeNotification({ ...task, kind: 'TASK_OVERDUE' }, t, '2026-12-09').body).toContain('taskOverdueOneBody');
  });

  it('night check opens its page', () => {
    expect(describeNotification({ ...base, kind: 'NIGHT_CHECK', appliance: null }, t).href).toBe('/night-check');
  });

  it('day labels and the clock sent to the server', () => {
    expect(dayLabel('2026-12-07', t, '2026-12-07')).toBe('notifications.today');
    expect(dayLabel('2026-12-06', t, '2026-12-07')).toBe('notifications.yesterday');
    expect(dayLabel('2026-12-01', t, '2026-12-07')).toBe('2026-12-01');
    const evening = new Date(2026, 11, 7, 21, 5);
    expect(nowHm(evening)).toBe('21:05');
    expect(clockQuery(evening)).toBe('?today=2026-12-07&time=21%3A05');
  });
});

describe('alerts planned on the phone', () => {
  it('plans warranty steps, maintenance mornings and the coming nights, soonest first', () => {
    const plan = planDeviceAlerts({
      today: '2026-12-07',
      now: '21:00',
      settings,
      appliances: [{ id: 'a1', name: 'Fridge', warrantyUntil: '2026-12-20T00:00:00.000Z' }],
      tasks: [{ id: 't1', name: 'Clean filter', nextDueAt: '2026-12-09T00:00:00.000Z' }],
      nightDoneToday: false,
      t,
    });
    const ids = plan.map((a) => `${a.id}@${a.date} ${a.time}`);
    // The 30-day step (Nov 20) is already past, so only the 7-day step and the last day remain.
    expect(ids).toContain('warranty-a1-7@2026-12-13 09:00');
    expect(ids).toContain('warranty-a1-0@2026-12-20 09:00');
    expect(ids).not.toContain('warranty-a1-30@2026-11-20 09:00');
    expect(ids).toContain('task-t1@2026-12-09 09:00');
    expect(ids[0]).toBe('night-0@2026-12-07 22:00'); // tonight comes first
    expect(plan.filter((a) => a.id.startsWith('night'))).toHaveLength(7);
    const keys = plan.map((a) => a.date + a.time);
    expect([...keys].sort()).toEqual(keys);
  });

  it('skips tonight once the check is done, and follows the settings', () => {
    const plan = planDeviceAlerts({
      today: '2026-12-07',
      now: '21:00',
      settings: { ...settings, warranty: false, maintenance: false },
      appliances: [{ id: 'a1', name: 'Fridge', warrantyUntil: '2026-12-20' }],
      tasks: [{ id: 't1', name: 'Clean filter', nextDueAt: '2026-12-09' }],
      nightDoneToday: true,
      t,
    });
    expect(plan.map((a) => a.id)).toEqual(['night-1', 'night-2', 'night-3', 'night-4', 'night-5', 'night-6']);
  });

  it('keeps no more than the phone allows', () => {
    const appliances = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, name: 'X', warrantyUntil: '2027-06-01' }));
    const plan = planDeviceAlerts({ today: '2026-12-07', now: '10:00', settings, appliances, tasks: [], nightDoneToday: false, t });
    expect(plan).toHaveLength(MAX_ALERTS);
  });
});

describe('checklists', () => {
  it('night check: toggle and progress', () => {
    expect(toggleItem(['STOVE_GAS'], 'FRONT_DOOR')).toEqual(['STOVE_GAS', 'FRONT_DOOR']);
    expect(toggleItem(['STOVE_GAS', 'FRONT_DOOR'], 'STOVE_GAS')).toEqual(['FRONT_DOOR']);
    expect(progress(['STOVE_GAS', 'WINDOWS'], ['STOVE_GAS', 'FRONT_DOOR'])).toEqual({ checked: 1, total: 2 });
  });

  it('warranty checklist adds a check for the kind of appliance', () => {
    expect(warrantyChecklist('REFRIGERATOR')[0]).toBe('FRIDGE_COLD');
    expect(warrantyChecklist('KETTLE')).toEqual(['FULL_RUN', 'LEAKS', 'CONTROLS', 'PHOTOS', 'PAPERS']);
  });
});
