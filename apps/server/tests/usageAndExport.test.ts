import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('reminders by use', () => {
  it('counts uses and becomes due when the count is reached; done starts again from zero', async () => {
    const auth = bearer((await newUser()).token);
    const washer = (await request(app).post('/api/appliances').set(auth).send({ category: 'WASHING_MACHINE', name: 'Washer' })).body.appliance;
    const created = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Clean the drum', applianceId: washer.id, triggerType: 'USAGE', usageUnit: 'CYCLES', usageInterval: 3 });
    expect(created.status).toBe(201);
    const task = created.body.task;
    expect(task).toMatchObject({ triggerType: 'USAGE', currentUsage: 0, nextDueAt: null, intervalDays: null });

    const one = await request(app).post(`/api/tasks/${task.id}/usage`).set(auth).send({ add: 1, today: day(-2) });
    expect(one.body.task).toMatchObject({ currentUsage: 1, nextDueAt: null });
    const three = await request(app).post(`/api/tasks/${task.id}/usage`).set(auth).send({ add: 2, today: day(-1) });
    expect(three.body.task.currentUsage).toBe(3);
    expect(three.body.task.nextDueAt.slice(0, 10)).toBe(day(-1)); // due from the day it was reached

    // It shows as due in the notifications.
    const notes = await request(app).get(`/api/notifications?today=${day(0)}&time=10:00`).set(auth);
    expect(notes.body.notifications.some((n: { task?: { id: string } }) => n.task?.id === task.id)).toBe(true);

    const done = await request(app).post(`/api/tasks/${task.id}/complete`).set(auth).send({ doneOn: day(0) });
    expect(done.body.task).toMatchObject({ currentUsage: 0, nextDueAt: null });
    expect(done.body.task.lastDoneAt.slice(0, 10)).toBe(day(0));

    // Setting the counter directly works too.
    expect((await request(app).post(`/api/tasks/${task.id}/usage`).set(auth).send({ set: 2 })).body.task.currentUsage).toBe(2);
  });

  it('rejects a by-use task without a unit or count, and counting a by-time task', async () => {
    const auth = bearer((await newUser()).token);
    expect((await request(app).post('/api/tasks').set(auth).send({ title: 'x', triggerType: 'USAGE', usageUnit: 'CYCLES' })).status).toBe(400);
    expect((await request(app).post('/api/tasks').set(auth).send({ title: 'x', triggerType: 'TIME', intervalDays: 30 })).status).toBe(400);
    const byTime = (await request(app).post('/api/tasks').set(auth).send({ title: 'x', intervalDays: 30, nextDueAt: '2026-12-20' })).body.task;
    expect((await request(app).post(`/api/tasks/${byTime.id}/usage`).set(auth).send({ add: 1 })).status).toBe(404);
  });
});

describe('report, CSV and backup', () => {
  async function homeWithHistory(name = 'Saleh') {
    const user = await newUser(name);
    const auth = bearer(user.token);
    const ac = (await request(app).post('/api/appliances').set(auth).send({ category: 'AIR_CONDITIONER', name: 'מזגן סלון', brand: 'Tadiran', room: 'סלון' })).body.appliance;
    const task = (await request(app).post('/api/tasks').set(auth).send({ title: 'AC filter', templateKey: 'AC_FILTER', applianceId: ac.id, intervalDays: 90, nextDueAt: '2026-12-20' })).body.task;
    await request(app).post(`/api/tasks/${task.id}/complete`).set(auth).send({ doneOn: '2026-12-20', notes: 'Both filters' });
    await request(app).post('/api/repairs').set(auth).send({ applianceId: ac.id, title: '=Dripping', status: 'FIXED', reportedAt: '2026-11-01', fixedAt: '2026-11-02', cost: 250, technicianName: 'Yossi' });
    return { auth, ac };
  }

  async function link(auth: Record<string, string>, kind: string, language = 'he') {
    const res = await request(app).post('/api/export/link').set(auth).send({ kind, language });
    expect(res.status).toBe(200);
    return res.body.url as string;
  }

  it('makes a printable report in the chosen language, only by signed link', async () => {
    const { auth } = await homeWithHistory();
    const url = await link(auth, 'report', 'he');
    const page = await request(app).get(url);
    expect(page.status).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.text).toContain('dir="rtl"');
    expect(page.text).toContain('דוח תחזוקת הבית');
    expect(page.text).toContain('ניקוי פילטרים במזגן'.slice(0, 5)); // the ready-made task, in Hebrew
    expect(page.text).toContain('Both filters');
    expect(page.text).toContain('₪250');
    // Without a valid link: nothing.
    expect((await request(app).get('/api/export/report?sig=nope')).status).toBe(403);
    // A link for one kind doesn't open another.
    expect((await request(app).get(url.replace('/report?', '/backup?'))).status).toBe(403);
  });

  it('exports a CSV that opens safely in Excel', async () => {
    const { auth } = await homeWithHistory();
    const res = await request(app).get(await link(auth, 'csv', 'en'));
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text.startsWith('\uFEFF')).toBe(true);
    expect(res.text).toContain("'=Dripping"); // a formula from user text is made harmless
    expect(res.text).toContain('Yossi');
  });

  it('backs up a home and restores it into another account', async () => {
    const { auth } = await homeWithHistory();
    const file = await request(app).get(await link(auth, 'backup'));
    expect(file.headers['content-disposition']).toContain('attachment');
    const backup = JSON.parse(file.text);
    expect(backup).toMatchObject({ app: 'HomeFix', version: 1 });

    const other = bearer((await newUser()).token);
    const restored = await request(app).post('/api/export/restore').set(other).send(backup);
    expect(restored.status).toBe(200);
    expect(restored.body.restored).toEqual({ appliances: 1, tasks: 1, logs: 1, repairs: 1 });
    const repairs = (await request(app).get('/api/repairs').set(other)).body.repairs;
    expect(repairs[0]).toMatchObject({ title: '=Dripping', cost: '250', appliance: { name: 'מזגן סלון' } });
    const tasks = (await request(app).get('/api/tasks').set(other)).body.tasks;
    expect(tasks[0].lastDoneAt.slice(0, 10)).toBe('2026-12-20');

    expect((await request(app).post('/api/export/restore').set(other).send({ app: 'Other' })).status).toBe(400);
  });
});
