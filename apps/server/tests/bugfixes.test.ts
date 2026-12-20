import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { prisma } from '../src/lib/prisma.js';
import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const day = (offset: number) => new Date(Date.UTC(2026, 11, 20 + offset)).toISOString().slice(0, 10);

describe('one home per user', () => {
  it('creates a single home even when the first page asks for many things at once', async () => {
    const { token, id } = await newUser();
    const auth = bearer(token);
    await Promise.all(['/api/appliances', '/api/tasks', '/api/repairs', '/api/appliances'].map((p) => request(app).get(p).set(auth)));
    expect(await prisma.homeMember.count({ where: { userId: id } })).toBe(1);
  });
});

describe('deleting an appliance keeps its repair history', () => {
  it('archives an appliance that has repairs', async () => {
    const auth = bearer((await newUser()).token);
    const ac = (await request(app).post('/api/appliances').set(auth).send({ category: 'AIR_CONDITIONER', name: 'AC' })).body.appliance;
    await request(app).post('/api/repairs').set(auth).send({ applianceId: ac.id, title: 'Leak', status: 'FIXED', reportedAt: day(-5), fixedAt: day(-4), cost: 250 });
    const task = (await request(app).post('/api/tasks').set(auth).send({ title: 'Filter', applianceId: ac.id, intervalDays: 90, nextDueAt: day(3) })).body.task;

    expect((await request(app).delete(`/api/appliances/${ac.id}`).set(auth)).status).toBe(204);

    expect((await request(app).get('/api/appliances').set(auth)).body.appliances).toHaveLength(0);
    const repairs = (await request(app).get('/api/repairs').set(auth)).body.repairs;
    expect(repairs).toHaveLength(1);
    expect(repairs[0]).toMatchObject({ cost: '250', appliance: { name: 'AC' } });
    expect((await request(app).get(`/api/appliances/${ac.id}`).set(auth)).body.appliance.archivedAt).not.toBeNull();
    expect((await request(app).get('/api/tasks').set(auth)).body.tasks.map((t: { id: string }) => t.id)).not.toContain(task.id);
    // No new faults or edits on a deleted appliance.
    expect((await request(app).post('/api/repairs').set(auth).send({ applianceId: ac.id, title: 'x', reportedAt: day(0) })).status).toBe(404);
    expect((await request(app).put(`/api/appliances/${ac.id}`).set(auth).send({ category: 'AIR_CONDITIONER', name: 'AC 2' })).status).toBe(404);
    // The old repair can still be edited.
    expect((await request(app).put(`/api/repairs/${repairs[0].id}`).set(auth).send({ applianceId: ac.id, title: 'Leak fixed', status: 'FIXED', reportedAt: day(-5), fixedAt: day(-4), cost: 250 })).status).toBe(200);
  });

  it('really deletes an appliance with no repairs', async () => {
    const auth = bearer((await newUser()).token);
    const fr = (await request(app).post('/api/appliances').set(auth).send({ category: 'REFRIGERATOR', name: 'Fridge' })).body.appliance;
    expect((await request(app).delete(`/api/appliances/${fr.id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/api/appliances/${fr.id}`).set(auth)).status).toBe(404);
  });
});

describe('marking a task done', () => {
  async function setUp() {
    const auth = bearer((await newUser()).token);
    const task = (await request(app).post('/api/tasks').set(auth).send({ title: 'Filter', intervalDays: 90, nextDueAt: day(0) })).body.task;
    return { auth, task };
  }

  it('saves only once when the same "done" arrives twice at the same time', async () => {
    const { auth, task } = await setUp();
    await Promise.all([1, 2, 3].map(() => request(app).post(`/api/tasks/${task.id}/complete`).set(auth).send({ doneOn: day(0) })));
    const saved = (await request(app).get(`/api/tasks/${task.id}`).set(auth)).body.task;
    expect(saved.logs).toHaveLength(1);
    expect(saved.nextDueAt.slice(0, 10)).toBe(day(90));
  });

  it('a forgotten older time is added to the history without moving the schedule back', async () => {
    const { auth, task } = await setUp();
    await request(app).post(`/api/tasks/${task.id}/complete`).set(auth).send({ doneOn: day(0) });
    const res = await request(app).post(`/api/tasks/${task.id}/complete`).set(auth).send({ doneOn: day(-30) });
    expect(res.body.task.nextDueAt.slice(0, 10)).toBe(day(90));
    expect(res.body.task.lastDoneAt.slice(0, 10)).toBe(day(0));
    expect((await request(app).get(`/api/tasks/${task.id}`).set(auth)).body.task.logs).toHaveLength(2);
  });

  it('refuses a date that has not happened yet', async () => {
    const { auth, task } = await setUp();
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const res = await request(app).post(`/api/tasks/${task.id}/complete`).set(auth).send({ doneOn: future });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('DATE_IN_FUTURE');
  });
});

describe('repairs', () => {
  it('an open fault cannot have a fixed date', async () => {
    const auth = bearer((await newUser()).token);
    const ac = (await request(app).post('/api/appliances').set(auth).send({ category: 'AIR_CONDITIONER', name: 'AC' })).body.appliance;
    for (const status of ['OPEN', 'IN_PROGRESS']) {
      const res = await request(app).post('/api/repairs').set(auth).send({ applianceId: ac.id, title: 'x', status, reportedAt: day(-2), fixedAt: day(-1) });
      expect(res.status).toBe(400);
    }
  });
});

describe('night check', () => {
  it('counts a long streak in full', async () => {
    const { token, id } = await newUser();
    const all = ['FRIDGE_DOOR', 'STOVE_GAS', 'WATER_HEATER', 'IRON_HEATER', 'WASHING_MACHINE', 'FRONT_DOOR', 'WINDOWS'];
    await prisma.nightCheck.createMany({
      data: Array.from({ length: 70 }, (_, i) => ({ userId: id, date: new Date(`${day(-i)}T00:00:00Z`), items: all, required: all })),
    });
    const res = await request(app).get(`/api/night-check?today=${day(0)}`).set(bearer(token));
    expect(res.body.streak).toBe(70);
  });

  it('changing the chosen items later does not change earlier nights', async () => {
    const auth = bearer((await newUser()).token);
    const settings = (await request(app).get('/api/notifications/settings').set(auth)).body.settings;
    const chosen = ['FRIDGE_DOOR', 'STOVE_GAS'];
    await request(app).put('/api/notifications/settings').set(auth).send({ ...settings, nightItems: chosen });
    await request(app).put('/api/night-check').set(auth).send({ date: day(-1), items: chosen });

    // Later the user adds more items to the list.
    await request(app).put('/api/notifications/settings').set(auth).send({ ...settings, nightItems: [...chosen, 'FRONT_DOOR'] });
    const res = await request(app).get(`/api/night-check?today=${day(0)}`).set(auth);
    expect(res.body.history.find((h: { date: string }) => h.date === day(-1)).done).toBe(true);
    expect(res.body.streak).toBe(1);
  });
});
