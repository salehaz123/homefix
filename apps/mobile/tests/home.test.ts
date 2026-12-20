import { describe, expect, it } from 'vitest';

import type { Appliance } from '../src/lib/appliances';
import { homeHealth, todayItems } from '../src/lib/health';
import { hidesTabBar, NAV } from '../src/lib/navigation';
import type { Repair } from '../src/lib/repairs';
import { applianceStatus, groupRooms, roomIcon, roomKey } from '../src/lib/rooms';
import type { Task } from '../src/lib/tasks';

const TODAY = '2026-12-18';

const appliance = (id: string, room: string | null, warrantyUntil: string | null = null): Appliance => ({
  id,
  category: 'AIR_CONDITIONER',
  name: id,
  brand: null,
  model: null,
  serialNumber: null,
  room,
  purchaseDate: null,
  warrantyUntil,
  notes: null,
});
const task = (id: string, nextDueAt: string, applianceId?: string): Task => ({
  id,
  title: id,
  description: null,
  templateKey: null,
  triggerType: 'TIME',
  usageUnit: null,
  usageInterval: null,
  currentUsage: 0,
  assignee: null,
  intervalDays: 90,
  nextDueAt,
  lastDoneAt: null,
  appliance: applianceId ? { id: applianceId, name: applianceId, category: 'AIR_CONDITIONER' } : null,
});
const repair = (id: string, applianceId: string, status: Repair['status']): Repair => ({
  id,
  title: id,
  description: null,
  status,
  reportedAt: '2026-12-01',
  fixedAt: null,
  cost: null,
  technicianName: null,
  technicianPhone: null,
  company: null,
  appliance: { id: applianceId, name: applianceId, category: 'AIR_CONDITIONER' },
});

describe('home health score', () => {
  it('is 100 when nothing is waiting', () => {
    expect(homeHealth({ appliances: [appliance('ac', 'Salon', '2028-01-01')], tasks: [task('t', '2027-03-01')], repairs: [] }, TODAY)).toEqual({
      score: 100,
      level: 'excellent',
      overdue: 0,
      openRepairs: 0,
      expiring: 0,
    });
  });

  it('takes points for late maintenance, open faults and warranties ending, each with a limit', () => {
    const h = homeHealth(
      {
        appliances: [appliance('a', null, '2026-12-28')], // ends in 10 days
        tasks: [task('late', '2026-12-10'), task('soon', '2026-12-20')],
        repairs: [repair('r1', 'a', 'OPEN'), repair('r2', 'a', 'FIXED')],
      },
      TODAY,
    );
    expect(h).toMatchObject({ score: 100 - 10 - 8 - 4, level: 'good', overdue: 1, openRepairs: 1, expiring: 1 });

    const many = homeHealth(
      { appliances: [], tasks: Array.from({ length: 9 }, (_, i) => task(`t${i}`, '2026-11-01')), repairs: [] },
      TODAY,
    );
    expect(many.score).toBe(60); // late maintenance can take at most 40 points
    expect(many.level).toBe('attention');
  });
});

describe('today list', () => {
  it('puts late maintenance first, then open faults, then due tasks, then warranties', () => {
    const items = todayItems(
      {
        appliances: [appliance('a', null, '2026-12-25'), appliance('b', null, '2029-01-01')],
        tasks: [task('later', '2027-05-01'), task('tomorrow', '2026-12-19'), task('late', '2026-12-15')],
        repairs: [repair('open', 'b', 'IN_PROGRESS'), repair('fixed', 'b', 'FIXED')],
      },
      TODAY,
      10,
    );
    expect(items.map((i) => `${i.kind}:${i.id}`)).toEqual(['task:late', 'repair:open', 'task:tomorrow', 'warranty:a']);
    expect(items[0]).toMatchObject({ urgency: 'overdue', days: 3 }); // 3 days late
  });

  it('shows only as many as asked', () => {
    const tasks = Array.from({ length: 8 }, (_, i) => task(`t${i}`, '2026-12-01'));
    expect(todayItems({ appliances: [], tasks, repairs: [] }, TODAY, 4)).toHaveLength(4);
  });
});

describe('rooms', () => {
  it('groups by room name (spaces and capitals ignored), problems first, no-room last', () => {
    const appliances = [
      appliance('tv', 'Living  Room'),
      appliance('ac', 'living room'),
      appliance('fridge', 'Kitchen'),
      appliance('heater', null),
      appliance('washer', 'Bathroom', '2026-12-30'),
    ];
    const rooms = groupRooms(appliances, [task('filter', '2026-12-10', 'ac')], [], TODAY);
    expect(rooms.map((r) => [r.name || '-', r.status, r.appliances.length])).toEqual([
      ['Living  Room', 'alert', 2],
      ['Bathroom', 'warn', 1],
      ['Kitchen', 'ok', 1],
      ['-', 'ok', 1],
    ]);
    expect(roomKey('  Living   Room ')).toBe('living room');
  });

  it('an open fault makes an appliance need attention; a fixed one does not', () => {
    const ac = appliance('ac', 'Salon');
    expect(applianceStatus(ac, [], [repair('r', 'ac', 'OPEN')], TODAY)).toBe('alert');
    expect(applianceStatus(ac, [], [repair('r', 'ac', 'FIXED')], TODAY)).toBe('ok');
    expect(applianceStatus(ac, [task('t', '2026-12-20', 'ac')], [], TODAY)).toBe('warn');
  });

  it('guesses the room icon in English, Arabic and Hebrew', () => {
    expect(roomIcon('Kitchen')).toBe('silverware-fork-knife');
    expect(roomIcon('المطبخ')).toBe('silverware-fork-knife');
    expect(roomIcon('סלון')).toBe('sofa-outline');
    expect(roomIcon('الصالون')).toBe('sofa-outline');
    expect(roomIcon('חדר שינה')).toBe('bed-outline');
    expect(roomIcon('ממ"ד')).toBe('shield-home-outline');
    expect(roomIcon('storage')).toBe('door');
  });
});

describe('navigation', () => {
  it('knows which section a page belongs to', () => {
    expect(NAV.home.match('/')).toBe(true);
    expect(NAV.home.match('/rooms/kitchen')).toBe(true);
    expect(NAV.appliances.match('/appliances/abc/edit')).toBe(true);
    expect(NAV.appliances.match('/')).toBe(false);
    expect(NAV.repairs.match('/repairs')).toBe(true);
  });

  it('hides the bottom bar where the keyboard needs the room', () => {
    expect(hidesTabBar('/assistant')).toBe(true);
    expect(hidesTabBar('/appliances/new')).toBe(true);
    expect(hidesTabBar('/repairs/abc/edit')).toBe(true);
    expect(hidesTabBar('/appliances')).toBe(false);
    expect(hidesTabBar('/')).toBe(false);
  });
});
