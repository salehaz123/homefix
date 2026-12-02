import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const filterTask = {
  title: 'Clean AC filter',
  templateKey: 'AC_FILTER',
  intervalDays: 90,
  nextDueAt: '2026-12-10',
};

describe('maintenance tasks', () => {
  it('creates a task linked to an appliance and lists it', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const ac = await request(app).post('/api/appliances').set(auth).send({ category: 'AIR_CONDITIONER', name: 'AC' });

    const created = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ ...filterTask, applianceId: ac.body.appliance.id });
    expect(created.status).toBe(201);
    expect(created.body.task.appliance.name).toBe('AC');
    expect(created.body.task.nextDueAt).toBe('2026-12-10T00:00:00.000Z');

    const forAppliance = await request(app).get(`/api/tasks?applianceId=${ac.body.appliance.id}`).set(auth);
    expect(forAppliance.body.tasks).toHaveLength(1);
  });

  it('marking done saves history and moves the next due date by the interval', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const created = await request(app).post('/api/tasks').set(auth).send(filterTask);
    const id = created.body.task.id;

    const done = await request(app)
      .post(`/api/tasks/${id}/complete`)
      .set(auth)
      .send({ doneOn: '2026-12-05', notes: 'Washed both filters' });
    expect(done.status).toBe(200);
    expect(done.body.task.lastDoneAt).toBe('2026-12-05T00:00:00.000Z');
    expect(done.body.task.nextDueAt).toBe('2027-03-05T00:00:00.000Z'); // + 90 days

    const details = await request(app).get(`/api/tasks/${id}`).set(auth);
    expect(details.body.task.logs).toHaveLength(1);
    expect(details.body.task.logs[0].notes).toBe('Washed both filters');
  });

  it('rejects bad input', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).post('/api/tasks').set(auth).send({ ...filterTask, intervalDays: 0 })).status).toBe(400);
    expect((await request(app).post('/api/tasks').set(auth).send({ ...filterTask, nextDueAt: '2026-02-30' })).status).toBe(
      400,
    );
    expect((await request(app).post('/api/tasks').set(auth).send({ ...filterTask, title: '' })).status).toBe(400);
  });

  it("keeps each home's tasks private, including linking to someone else's appliance", async () => {
    const owner = await newUser();
    const stranger = await newUser();
    const ownerAuth = { Authorization: `Bearer ${owner.token}` };
    const strangerAuth = { Authorization: `Bearer ${stranger.token}` };

    const ac = await request(app).post('/api/appliances').set(ownerAuth).send({ category: 'AIR_CONDITIONER', name: 'AC' });
    const task = await request(app).post('/api/tasks').set(ownerAuth).send(filterTask);
    const id = task.body.task.id;

    expect((await request(app).get(`/api/tasks/${id}`).set(strangerAuth)).status).toBe(404);
    expect((await request(app).post(`/api/tasks/${id}/complete`).set(strangerAuth).send({})).status).toBe(404);
    expect((await request(app).delete(`/api/tasks/${id}`).set(strangerAuth)).status).toBe(404);
    expect((await request(app).get('/api/tasks').set(strangerAuth)).body.tasks).toHaveLength(0);

    const sneaky = await request(app)
      .post('/api/tasks')
      .set(strangerAuth)
      .send({ ...filterTask, applianceId: ac.body.appliance.id });
    expect(sneaky.status).toBe(404);
  });

  it('deletes a task', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const created = await request(app).post('/api/tasks').set(auth).send(filterTask);
    expect((await request(app).delete(`/api/tasks/${created.body.task.id}`).set(auth)).status).toBe(204);
    expect((await request(app).get('/api/tasks').set(auth)).body.tasks).toHaveLength(0);
  });
});
