import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { isNightCheckDone, NIGHT_ITEMS, wantedNotifications, warrantyStep } from '../src/lib/notifications.js';
import { streak } from '../src/routes/nightCheck.js';
import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const on = { warranty: true, maintenance: true, nightCheck: true, nightCheckTime: '22:00' };
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('notification rules', () => {
  it('warranty steps: 30 days, 7 days, the last day, then a week of grace', () => {
    expect(warrantyStep(45)).toBeNull();
    expect(warrantyStep(30)).toBe(30);
    expect(warrantyStep(8)).toBe(30);
    expect(warrantyStep(7)).toBe(7);
    expect(warrantyStep(1)).toBe(7);
    expect(warrantyStep(0)).toBe(0);
    expect(warrantyStep(-7)).toBe(0);
    expect(warrantyStep(-8)).toBeNull();
  });

  it('builds warranty, maintenance and night-check notifications', () => {
    const wanted = wantedNotifications({
      today: '2026-12-07',
      time: '22:30',
      settings: on,
      appliances: [
        { id: 'fridge', warrantyUntil: day('2026-12-12') }, // 5 days left
        { id: 'oven', warrantyUntil: day('2027-06-01') }, // far away
        { id: 'ac', warrantyUntil: null },
      ],
      tasks: [
        { id: 'filter', nextDueAt: day('2026-12-01') }, // overdue
        { id: 'descale', nextDueAt: day('2026-12-08') }, // tomorrow
        { id: 'smoke', nextDueAt: day('2027-01-10') }, // later
      ],
      nightCheckDone: false,
    });
    expect(wanted).toEqual([
      { kind: 'WARRANTY_7', key: 'warranty:fridge:2026-12-12:7', dueDate: '2026-12-05', applianceId: 'fridge' },
      { kind: 'TASK_OVERDUE', key: 'task:filter:2026-12-01:overdue', dueDate: '2026-12-01', taskId: 'filter' },
      { kind: 'TASK_DUE', key: 'task:descale:2026-12-08:due', dueDate: '2026-12-08', taskId: 'descale' },
      { kind: 'NIGHT_CHECK', key: 'night:2026-12-07', dueDate: '2026-12-07' },
    ]);
  });

  it('respects the settings and the night-check time', () => {
    const base = {
      today: '2026-12-07',
      appliances: [{ id: 'fridge', warrantyUntil: day('2026-12-12') }],
      tasks: [{ id: 'filter', nextDueAt: day('2026-12-01') }],
      nightCheckDone: false,
    };
    expect(wantedNotifications({ ...base, time: '21:59', settings: { ...on, warranty: false, maintenance: false } })).toEqual(
      [],
    );
    expect(wantedNotifications({ ...base, time: '23:00', settings: on, nightCheckDone: true }).map((w) => w.kind)).toEqual([
      'WARRANTY_7',
      'TASK_OVERDUE',
    ]);
  });

  it('night check is done only when every chosen item is checked', () => {
    expect(isNightCheckDone(['GAS'], ['STOVE_GAS'])).toBe(false);
    expect(isNightCheckDone(['STOVE_GAS', 'FRONT_DOOR'], ['STOVE_GAS'])).toBe(true);
  });

  it('counts the streak from today, or from yesterday when today is not done yet', () => {
    const done = new Set(['2026-12-04', '2026-12-05', '2026-12-06']);
    expect(streak(done, '2026-12-07')).toBe(3);
    expect(streak(new Set([...done, '2026-12-07']), '2026-12-07')).toBe(4);
    expect(streak(new Set(['2026-12-01']), '2026-12-07')).toBe(0);
  });
});

describe('notifications API', () => {
  it('lists warranty and maintenance notifications, marks read, dismisses for good', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const clock = '?today=2026-12-07&time=10:00';

    const fridge = await request(app)
      .post('/api/appliances')
      .set(auth)
      .send({ category: 'REFRIGERATOR', name: 'Fridge', warrantyUntil: '2026-12-25' }); // 18 days left
    await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Clean filter', intervalDays: 90, nextDueAt: '2026-12-01' });

    const list = await request(app).get(`/api/notifications${clock}`).set(auth);
    expect(list.status).toBe(200);
    expect(list.body.unread).toBe(2);
    const kinds = list.body.notifications.map((n: { kind: string }) => n.kind).sort();
    expect(kinds).toEqual(['TASK_OVERDUE', 'WARRANTY_30']);
    const warranty = list.body.notifications.find((n: { kind: string }) => n.kind === 'WARRANTY_30');
    expect(warranty.appliance.name).toBe('Fridge');

    // Asking again does not make copies.
    expect((await request(app).get(`/api/notifications/count${clock}`).set(auth)).body.unread).toBe(2);

    expect((await request(app).post(`/api/notifications/${warranty.id}/read`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/api/notifications/count${clock}`).set(auth)).body.unread).toBe(1);

    expect((await request(app).post(`/api/notifications/${warranty.id}/dismiss`).set(auth)).status).toBe(204);
    const after = await request(app).get(`/api/notifications${clock}`).set(auth);
    expect(after.body.notifications.map((n: { kind: string }) => n.kind)).toEqual(['TASK_OVERDUE']);

    // A week later the warranty reaches the next step, which is a new notification.
    const later = await request(app).get('/api/notifications?today=2026-12-20&time=10:00').set(auth);
    expect(later.body.notifications.map((n: { kind: string }) => n.kind).sort()).toEqual(['TASK_OVERDUE', 'WARRANTY_7']);

    // Changing the warranty date far away clears it.
    await request(app)
      .put(`/api/appliances/${fridge.body.appliance.id}`)
      .set(auth)
      .send({ category: 'REFRIGERATOR', name: 'Fridge', warrantyUntil: '2029-01-01' });
    const cleared = await request(app).get('/api/notifications?today=2026-12-20&time=10:00').set(auth);
    expect(cleared.body.notifications.map((n: { kind: string }) => n.kind)).toEqual(['TASK_OVERDUE']);

    await request(app).post('/api/notifications/read-all').set(auth);
    expect((await request(app).get('/api/notifications/count?today=2026-12-20&time=10:00').set(auth)).body.unread).toBe(0);
  });

  it('a done task clears its notification', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const task = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Test smoke detector', intervalDays: 30, nextDueAt: '2026-12-07' });
    const clock = '?today=2026-12-07&time=09:00';
    expect((await request(app).get(`/api/notifications${clock}`).set(auth)).body.notifications[0].kind).toBe('TASK_DUE');

    await request(app).post(`/api/tasks/${task.body.task.id}/complete`).set(auth).send({ doneOn: '2026-12-07' });
    expect((await request(app).get(`/api/notifications${clock}`).set(auth)).body.notifications).toHaveLength(0);
  });

  it('saves settings and rejects bad ones', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const defaults = await request(app).get('/api/notifications/settings').set(auth);
    expect(defaults.body.settings).toMatchObject({ warranty: true, nightCheckTime: '22:00' });
    expect(defaults.body.settings.nightItems).toEqual([...NIGHT_ITEMS]);

    const good = { warranty: false, maintenance: true, nightCheck: true, nightCheckTime: '23:30', nightItems: ['STOVE_GAS'] };
    const saved = await request(app).put('/api/notifications/settings').set(auth).send(good);
    expect(saved.status).toBe(200);
    expect(saved.body.settings).toMatchObject(good);

    for (const bad of [
      { ...good, nightCheckTime: '24:00' },
      { ...good, nightItems: [] },
      { ...good, nightItems: ['SPACESHIP'] },
      { ...good, warranty: 'yes' },
    ]) {
      expect((await request(app).put('/api/notifications/settings').set(auth).send(bad)).status).toBe(400);
    }
  });

  it("keeps each user's notifications private", async () => {
    const owner = await newUser();
    const stranger = await newUser();
    await request(app)
      .post('/api/tasks')
      .set({ Authorization: `Bearer ${owner.token}` })
      .send({ title: 'Clean filter', intervalDays: 90, nextDueAt: '2026-12-01' });
    const list = await request(app)
      .get('/api/notifications?today=2026-12-07&time=10:00')
      .set({ Authorization: `Bearer ${owner.token}` });
    const id = list.body.notifications[0].id;

    const strangerAuth = { Authorization: `Bearer ${stranger.token}` };
    expect((await request(app).post(`/api/notifications/${id}/dismiss`).set(strangerAuth)).status).toBe(404);
    expect((await request(app).post(`/api/notifications/${id}/read`).set(strangerAuth)).status).toBe(404);
    expect((await request(app).get('/api/notifications?today=2026-12-07').set(strangerAuth)).body.notifications).toHaveLength(
      0,
    );
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });
});

describe('night check API', () => {
  it('reminds after the chosen time until every item is checked', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    await request(app)
      .put('/api/notifications/settings')
      .set(auth)
      .send({ warranty: true, maintenance: true, nightCheck: true, nightCheckTime: '22:00', nightItems: ['STOVE_GAS', 'FRONT_DOOR'] });

    const kinds = async (time: string) =>
      (await request(app).get(`/api/notifications?today=2026-12-07&time=${time}`).set(auth)).body.notifications.map(
        (n: { kind: string }) => n.kind,
      );
    expect(await kinds('21:00')).toEqual([]);
    expect(await kinds('22:15')).toEqual(['NIGHT_CHECK']);

    const half = await request(app).put('/api/night-check').set(auth).send({ date: '2026-12-07', items: ['STOVE_GAS'] });
    expect(half.body).toMatchObject({ date: '2026-12-07', items: ['STOVE_GAS'], done: false, streak: 0 });
    expect(await kinds('22:20')).toEqual(['NIGHT_CHECK']);

    const full = await request(app)
      .put('/api/night-check')
      .set(auth)
      .send({ date: '2026-12-07', items: ['STOVE_GAS', 'FRONT_DOOR', 'FRONT_DOOR'] });
    expect(full.body).toMatchObject({ items: ['STOVE_GAS', 'FRONT_DOOR'], done: true, streak: 1 });
    expect(full.body.history).toHaveLength(14);
    expect(full.body.history[0]).toEqual({ date: '2026-12-07', done: true });
    expect(await kinds('22:30')).toEqual([]);

    // The next evening it is a new day.
    expect((await request(app).get('/api/night-check?today=2026-12-08').set(auth)).body).toMatchObject({
      done: false,
      items: [],
      streak: 1,
    });
  });

  it('rejects unknown items and bad dates', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).put('/api/night-check').set(auth).send({ date: '2026-12-07', items: ['ROCKET'] })).status).toBe(
      400,
    );
    expect((await request(app).put('/api/night-check').set(auth).send({ date: '2026-02-30', items: [] })).status).toBe(400);
  });
});
