import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { prisma } from '../src/lib/prisma.js';
import { normalizeCode } from '../src/routes/home.js';
import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function invite(ownerToken: string, role: 'OWNER' | 'MEMBER' | 'VIEWER') {
  const res = await request(app).post('/api/home/invites').set(bearer(ownerToken)).send({ role });
  expect(res.status).toBe(201);
  return res.body.invite.code as string;
}

describe('sharing a home', () => {
  it('a family member joins with a code and sees the same home', async () => {
    const dad = await newUser('Saleh');
    const mom = await newUser('Reem');
    await request(app).post('/api/appliances').set(bearer(dad.token)).send({ category: 'AIR_CONDITIONER', name: 'Living room AC' });

    const code = await invite(dad.token, 'MEMBER');
    expect(code).toMatch(/^HF-[A-Z2-9]{6}$/);
    // People type codes in small letters, with spaces…
    const join = await request(app).post('/api/home/join').set(bearer(mom.token)).send({ code: code.toLowerCase().replace('-', ' ') });
    expect(join.status).toBe(200);

    const momSees = await request(app).get('/api/appliances').set(bearer(mom.token));
    expect(momSees.body.appliances.map((a: { name: string }) => a.name)).toEqual(['Living room AC']);
    // Her empty sign-up home is gone, so she has one home.
    expect(await prisma.homeMember.count({ where: { userId: mom.id } })).toBe(1);

    const home = (await request(app).get('/api/home').set(bearer(dad.token))).body;
    expect(home.myRole).toBe('OWNER');
    expect(home.members.map((m: { name: string; role: string }) => `${m.name}:${m.role}`)).toEqual(['Saleh:OWNER', 'Reem:MEMBER']);

    // A code works once.
    const other = await newUser();
    expect((await request(app).post('/api/home/join').set(bearer(other.token)).send({ code })).status).toBe(404);
  });

  it('shows who did what', async () => {
    const dad = await newUser('Saleh');
    const son = await newUser('Ahmad');
    await request(app).post('/api/home/join').set(bearer(son.token)).send({ code: await invite(dad.token, 'MEMBER') });
    const task = (await request(app).post('/api/tasks').set(bearer(dad.token)).send({ title: 'Smoke test', intervalDays: 30, nextDueAt: '2026-12-20', assigneeId: son.id })).body.task;
    expect(task.assignee).toMatchObject({ name: 'Ahmad' });
    await request(app).post(`/api/tasks/${task.id}/complete`).set(bearer(son.token)).send({ doneOn: '2026-12-20' });
    const ac = (await request(app).post('/api/appliances').set(bearer(dad.token)).send({ category: 'WASHING_MACHINE', name: 'Washer' })).body.appliance;
    const repair = (await request(app).post('/api/repairs').set(bearer(son.token)).send({ applianceId: ac.id, title: 'Not draining', reportedAt: '2026-12-19' })).body.repair;
    expect(repair.reportedBy).toMatchObject({ name: 'Ahmad' });

    const home = (await request(app).get('/api/home').set(bearer(dad.token))).body;
    expect(home.activity.map((a: { kind: string; by: { name: string } }) => `${a.kind}:${a.by.name}`)).toEqual(
      expect.arrayContaining(['TASK_DONE:Ahmad', 'REPAIR_REPORTED:Ahmad']),
    );
    expect(home.members.find((m: { name: string }) => m.name === 'Ahmad').lastActivityAt).not.toBeNull();
    // A task can't be given to someone outside the home.
    const stranger = await newUser();
    expect(
      (await request(app).post('/api/tasks').set(bearer(dad.token)).send({ title: 'x', intervalDays: 30, nextDueAt: '2026-12-20', assigneeId: stranger.id }))
        .status,
    ).toBe(404);
  });

  it('a viewer can look but not change anything', async () => {
    const dad = await newUser();
    const kid = await newUser();
    const ac = (await request(app).post('/api/appliances').set(bearer(dad.token)).send({ category: 'AIR_CONDITIONER', name: 'AC' })).body.appliance;
    const task = (await request(app).post('/api/tasks').set(bearer(dad.token)).send({ title: 'Filter', intervalDays: 90, nextDueAt: '2026-12-20' })).body.task;
    await request(app).post('/api/home/join').set(bearer(kid.token)).send({ code: await invite(dad.token, 'VIEWER') });
    const k = bearer(kid.token);

    expect((await request(app).get('/api/appliances').set(k)).body.appliances).toHaveLength(1);
    for (const res of [
      await request(app).post('/api/appliances').set(k).send({ category: 'OVEN', name: 'Oven' }),
      await request(app).put(`/api/appliances/${ac.id}`).set(k).send({ category: 'AIR_CONDITIONER', name: 'Hacked' }),
      await request(app).delete(`/api/appliances/${ac.id}`).set(k),
      await request(app).post(`/api/tasks/${task.id}/complete`).set(k).send({ doneOn: '2026-12-20' }),
      await request(app).post('/api/repairs').set(k).send({ applianceId: ac.id, title: 'x', reportedAt: '2026-12-20' }),
      await request(app).post('/api/home/invites').set(k).send({ role: 'MEMBER' }),
    ]) {
      expect([403]).toContain(res.status);
    }
    expect((await request(app).get(`/api/appliances/${ac.id}`).set(k)).body.appliance.name).toBe('AC');
  });

  it('owners manage roles; a home always keeps an owner; people can leave', async () => {
    const dad = await newUser();
    const mom = await newUser();
    await request(app).post('/api/home/join').set(bearer(mom.token)).send({ code: await invite(dad.token, 'MEMBER') });

    // A member can't change roles or remove people.
    expect((await request(app).patch(`/api/home/members/${dad.id}`).set(bearer(mom.token)).send({ role: 'VIEWER' })).status).toBe(403);
    expect((await request(app).delete(`/api/home/members/${dad.id}`).set(bearer(mom.token))).status).toBe(403);
    // The only owner can't step down or leave.
    expect((await request(app).patch(`/api/home/members/${dad.id}`).set(bearer(dad.token)).send({ role: 'MEMBER' })).status).toBe(409);
    expect((await request(app).delete(`/api/home/members/${dad.id}`).set(bearer(dad.token))).status).toBe(409);

    // Make mom an owner too; then dad may step down.
    expect((await request(app).patch(`/api/home/members/${mom.id}`).set(bearer(dad.token)).send({ role: 'OWNER' })).status).toBe(204);
    expect((await request(app).patch(`/api/home/members/${dad.id}`).set(bearer(dad.token)).send({ role: 'MEMBER' })).status).toBe(204);

    // Mom removes dad; he gets his own new home next time.
    expect((await request(app).delete(`/api/home/members/${dad.id}`).set(bearer(mom.token))).status).toBe(204);
    const dadHome = (await request(app).get('/api/home').set(bearer(dad.token))).body;
    expect(dadHome.members).toHaveLength(1);
    expect(dadHome.myRole).toBe('OWNER');
  });

  it('someone with their own appliances keeps their home and can switch between the two', async () => {
    const dad = await newUser();
    const tenant = await newUser();
    await request(app).post('/api/appliances').set(bearer(tenant.token)).send({ category: 'KETTLE', name: 'My kettle' });
    await request(app).post('/api/home/join').set(bearer(tenant.token)).send({ code: await invite(dad.token, 'MEMBER') });

    const t = bearer(tenant.token);
    const info = (await request(app).get('/api/home').set(t)).body;
    expect(info.homes).toHaveLength(2);
    expect((await request(app).get('/api/appliances').set(t)).body.appliances).toHaveLength(0); // now looking at the shared home
    const own = info.homes.find((h: { active: boolean }) => !h.active);
    expect((await request(app).post('/api/home/switch').set(t).send({ homeId: own.id })).status).toBe(204);
    expect((await request(app).get('/api/appliances').set(t)).body.appliances[0].name).toBe('My kettle');
    // Can't switch to a home you're not in.
    const stranger = await newUser();
    const strangerHome = (await request(app).get('/api/home').set(bearer(stranger.token))).body.home.id;
    expect((await request(app).post('/api/home/switch').set(t).send({ homeId: strangerHome })).status).toBe(404);
  });

  it('rejects wrong, used and expired codes, and joining twice', async () => {
    const dad = await newUser();
    const mom = await newUser();
    expect((await request(app).post('/api/home/join').set(bearer(mom.token)).send({ code: 'HF-NOPE99' })).status).toBe(404);
    const code = await invite(dad.token, 'MEMBER');
    await prisma.homeInvite.update({ where: { code }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).post('/api/home/join').set(bearer(mom.token)).send({ code })).status).toBe(404);
    const fresh = await invite(dad.token, 'MEMBER');
    expect((await request(app).post('/api/home/join').set(bearer(dad.token)).send({ code: fresh })).status).toBe(409);
    expect(normalizeCode(' hf-ab 12cd ')).toBe('HF-AB12CD');
  });
});
