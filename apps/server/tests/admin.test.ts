import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { prisma } from '../src/lib/prisma.js';
import { app, cleanup, newUser } from './helpers.js';

let admin: { token: string; id: string; email: string };
let user: { token: string; id: string; email: string };
const as = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  admin = await newUser('Admin Person');
  user = await newUser('Normal Person');
  await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
});

afterAll(cleanup);

describe('admin access', () => {
  it('is only for admins, even if someone knows the address', async () => {
    expect((await request(app).get('/api/admin/overview')).status).toBe(401);
    expect((await request(app).get('/api/admin/overview').set(as(user.token))).status).toBe(403);
    expect((await request(app).get('/api/admin/users').set(as(user.token))).status).toBe(403);
    expect((await request(app).get('/api/admin/overview').set(as(admin.token))).status).toBe(200);
  });

  it('tells the app who is an admin', async () => {
    expect((await request(app).get('/api/auth/me').set(as(admin.token))).body.user.role).toBe('ADMIN');
    expect((await request(app).get('/api/auth/me').set(as(user.token))).body.user.role).toBe('USER');
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'password123' });
    expect(login.body.user).toMatchObject({ role: 'USER', email: user.email });
    expect(login.body.user.passwordHash).toBeUndefined();
  });
});

describe('admin dashboard', () => {
  it('counts users, appliances, repairs and reports, with 14-day charts', async () => {
    const ac = await request(app).post('/api/appliances').set(as(user.token)).send({ category: 'AIR_CONDITIONER', name: 'AC' });
    await request(app)
      .post('/api/repairs')
      .set(as(user.token))
      .send({ applianceId: ac.body.appliance.id, title: 'Dripping', status: 'OPEN', cost: 120, reportedAt: new Date().toISOString().slice(0, 10) });

    const res = await request(app).get('/api/admin/overview').set(as(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.users.total).toBeGreaterThanOrEqual(2);
    expect(res.body.users.admins).toBeGreaterThanOrEqual(1);
    expect(res.body.appliances.total).toBeGreaterThanOrEqual(1);
    expect(res.body.appliances.byCategory.some((c: { category: string }) => c.category === 'AIR_CONDITIONER')).toBe(true);
    expect(res.body.repairs.open).toBeGreaterThanOrEqual(1);
    expect(res.body.charts.signups).toHaveLength(14);
    expect(res.body.charts.signups.at(-1).count).toBeGreaterThanOrEqual(2); // both test users signed up today
    expect(res.body.ai).toMatchObject({ configured: false });
    expect(res.body.recentUsers.length).toBeGreaterThanOrEqual(2);
    expect(res.body.recentUsers[0].passwordHash).toBeUndefined();
    expect(Array.isArray(res.body.recentLog)).toBe(true);

    const system = await request(app).get('/api/admin/system').set(as(admin.token));
    expect(system.body).toMatchObject({ server: 'ok', aiConfigured: false });
    expect(typeof system.body.dbMs).toBe('number');
  });

  it('lists and searches users with their numbers, but not their private details', async () => {
    const res = await request(app).get('/api/admin/users').query({ q: user.email }).set(as(admin.token));
    expect(res.body.total).toBe(1);
    expect(res.body.users[0]).toMatchObject({ email: user.email, role: 'USER', counts: { appliances: 1, repairs: 1 } });
    expect(res.body.users[0].passwordHash).toBeUndefined();

    const admins = await request(app).get('/api/admin/users').query({ filter: 'admins' }).set(as(admin.token));
    expect(admins.body.users.every((u: { role: string }) => u.role === 'ADMIN')).toBe(true);

    const one = await request(app).get(`/api/admin/users/${user.id}`).set(as(admin.token));
    expect(one.body.user).toMatchObject({ isYou: false, counts: { appliances: 1, repairs: 1, openRepairs: 1 } });
    expect(JSON.stringify(one.body)).not.toContain('Dripping'); // what broke stays private
    expect((await request(app).get('/api/admin/users/nope').set(as(admin.token))).status).toBe(404);
  });
});

describe('export', () => {
  it('downloads every user as a CSV file that opens safely in Excel', async () => {
    await prisma.user.update({ where: { id: user.id }, data: { name: '=HYPERLINK("x")' } });
    const res = await request(app).get('/api/admin/users/export').set(as(admin.token));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('homefix-users-');
    expect(res.text).toContain('"Name","Email","Role"');
    expect(res.text).toContain(user.email);
    expect(res.text).toContain(`"'=HYPERLINK(""x"")"`); // a name can't become an Excel formula
    expect(res.text).not.toContain('passwordHash');
    await prisma.user.update({ where: { id: user.id }, data: { name: 'Normal Person' } });

    expect((await request(app).get('/api/admin/users/export').set(as(user.token))).status).toBe(403);
    const log = await request(app).get('/api/admin/log').set(as(admin.token));
    expect(log.body.log[0].action).toBe('EXPORT_USERS');
  });
});

describe('admin actions', () => {
  it('can disable and enable an account, and logs it', async () => {
    const off = await request(app).patch(`/api/admin/users/${user.id}`).set(as(admin.token)).send({ disabled: true });
    expect(off.status).toBe(200);
    expect(off.body.user.disabledAt).not.toBeNull();

    // A disabled user can't use the app or log in again.
    expect((await request(app).get('/api/appliances').set(as(user.token))).body.error).toBe('ACCOUNT_DISABLED');
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'password123' });
    expect(login.status).toBe(403);
    expect(login.body.error).toBe('ACCOUNT_DISABLED');

    await request(app).patch(`/api/admin/users/${user.id}`).set(as(admin.token)).send({ disabled: false });
    expect((await request(app).get('/api/appliances').set(as(user.token))).status).toBe(200);

    const log = await request(app).get('/api/admin/log').set(as(admin.token));
    const mine = log.body.log.filter((l: { targetUserId: string }) => l.targetUserId === user.id).map((l: { action: string }) => l.action);
    expect(mine).toEqual(expect.arrayContaining(['DISABLE', 'ENABLE']));
    expect(log.body.log[0].admin).toBe('Admin Person');
  });

  it('can make someone an admin, but an admin can never lock themselves out', async () => {
    const up = await request(app).patch(`/api/admin/users/${user.id}`).set(as(admin.token)).send({ role: 'ADMIN' });
    expect(up.body.user.role).toBe('ADMIN');
    expect((await request(app).get('/api/admin/overview').set(as(user.token))).status).toBe(200);
    await request(app).patch(`/api/admin/users/${user.id}`).set(as(admin.token)).send({ role: 'USER' });
    expect((await request(app).get('/api/admin/overview').set(as(user.token))).status).toBe(403);

    const self = await request(app).patch(`/api/admin/users/${admin.id}`).set(as(admin.token)).send({ role: 'USER' });
    expect(self.body.error).toBe('CANNOT_CHANGE_SELF');
    expect((await request(app).delete(`/api/admin/users/${admin.id}`).set(as(admin.token))).body.error).toBe('CANNOT_CHANGE_SELF');
    expect((await request(app).patch(`/api/admin/users/${user.id}`).set(as(admin.token)).send({})).status).toBe(400);
  });

  it('deletes an account together with its home', async () => {
    const gone = await newUser('Leaving Soon');
    const a = await request(app).post('/api/appliances').set(as(gone.token)).send({ category: 'OVEN', name: 'Oven' });
    const applianceId = a.body.appliance.id;

    expect((await request(app).delete(`/api/admin/users/${gone.id}`).set(as(admin.token))).status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: gone.id } })).toBeNull();
    expect(await prisma.appliance.findUnique({ where: { id: applianceId } })).toBeNull();
    expect((await request(app).get('/api/appliances').set(as(gone.token))).status).toBe(401);

    const log = await prisma.adminLog.findFirst({ where: { targetUserId: gone.id, action: 'DELETE_USER' } });
    expect(log?.targetEmail).toBe(gone.email);
  });
});

describe('reports from the app', () => {
  it('lets users report a problem and admins handle it', async () => {
    expect((await request(app).post('/api/feedback').set(as(user.token)).send({ message: 'hi' })).status).toBe(400);
    const sent = await request(app)
      .post('/api/feedback')
      .set(as(user.token))
      .send({ kind: 'BUG', message: 'The save button does nothing', page: '/appliances/new', platform: 'android' });
    expect(sent.status).toBe(201);

    const inbox = await request(app).get('/api/admin/feedback').query({ status: 'NEW' }).set(as(admin.token));
    const item = inbox.body.feedback.find((f: { id: string }) => f.id === sent.body.feedback.id);
    expect(item).toMatchObject({ kind: 'BUG', status: 'NEW', page: '/appliances/new', user: { email: user.email } });
    expect(inbox.body.counts.NEW).toBeGreaterThanOrEqual(1);

    const done = await request(app)
      .patch(`/api/admin/feedback/${item.id}`)
      .set(as(admin.token))
      .send({ status: 'DONE', adminNote: 'Fixed in the next update' });
    expect(done.body.feedback).toMatchObject({ status: 'DONE', adminNote: 'Fixed in the next update' });

    expect((await request(app).get('/api/admin/feedback').set(as(user.token))).status).toBe(403);
    expect((await request(app).post('/api/feedback').send({ message: 'no token here' })).status).toBe(401);
  });
});
