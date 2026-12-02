import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

async function userWithAppliance() {
  const user = await newUser();
  const auth = { Authorization: `Bearer ${user.token}` };
  const res = await request(app).post('/api/appliances').set(auth).send({ category: 'WASHING_MACHINE', name: 'Washer' });
  return { auth, applianceId: res.body.appliance.id as string };
}

const fault = (applianceId: string) => ({
  applianceId,
  title: 'Does not drain',
  description: 'Water stays in the drum',
  status: 'FIXED',
  reportedAt: '2026-11-20',
  fixedAt: '2026-11-22',
  cost: 349.9,
  technicianName: 'Yossi',
  technicianPhone: '050-123-4567',
  company: 'Fix It Ltd',
});

describe('repairs', () => {
  it('logs a repair with cost and technician, then updates and deletes it', async () => {
    const { auth, applianceId } = await userWithAppliance();

    const created = await request(app).post('/api/repairs').set(auth).send(fault(applianceId));
    expect(created.status).toBe(201);
    expect(Number(created.body.repair.cost)).toBe(349.9);
    expect(created.body.repair.technicianPhone).toBe('050-123-4567');
    expect(created.body.repair.appliance.name).toBe('Washer');
    const id = created.body.repair.id;

    const list = await request(app).get(`/api/repairs?applianceId=${applianceId}`).set(auth);
    expect(list.body.repairs).toHaveLength(1);

    const updated = await request(app)
      .put(`/api/repairs/${id}`)
      .set(auth)
      .send({ ...fault(applianceId), status: 'OPEN', fixedAt: null, cost: null });
    expect(updated.body.repair.status).toBe('OPEN');
    expect(updated.body.repair.cost).toBeNull();

    expect((await request(app).delete(`/api/repairs/${id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/api/repairs/${id}`).set(auth)).status).toBe(404);
  });

  it('rejects negative cost, bad phone, and a fix date before the report date', async () => {
    const { auth, applianceId } = await userWithAppliance();
    const send = (extra: object) => request(app).post('/api/repairs').set(auth).send({ ...fault(applianceId), ...extra });

    expect((await send({ cost: -5 })).status).toBe(400);
    expect((await send({ cost: 10.555 })).status).toBe(400);
    expect((await send({ technicianPhone: 'call me' })).status).toBe(400);
    expect((await send({ fixedAt: '2026-11-01' })).status).toBe(400);
  });

  it("keeps repairs private and blocks logging a repair on someone else's appliance", async () => {
    const owner = await userWithAppliance();
    const stranger = await newUser();
    const asStranger = { Authorization: `Bearer ${stranger.token}` };

    const created = await request(app).post('/api/repairs').set(owner.auth).send(fault(owner.applianceId));
    const id = created.body.repair.id;

    expect((await request(app).get(`/api/repairs/${id}`).set(asStranger)).status).toBe(404);
    expect((await request(app).put(`/api/repairs/${id}`).set(asStranger).send(fault(owner.applianceId))).status).toBe(404);
    expect((await request(app).delete(`/api/repairs/${id}`).set(asStranger)).status).toBe(404);
    expect((await request(app).post('/api/repairs').set(asStranger).send(fault(owner.applianceId))).status).toBe(404);
    expect((await request(app).get('/api/repairs').set(asStranger)).body.repairs).toHaveLength(0);
  });

  it('stores an invoice on the repair, separate from the appliance documents', async () => {
    const { auth, applianceId } = await userWithAppliance();
    const created = await request(app).post('/api/repairs').set(auth).send(fault(applianceId));
    const id = created.body.repair.id;

    const up = await request(app)
      .post(`/api/repairs/${id}/documents`)
      .set(auth)
      .field('type', 'INVOICE')
      .attach('file', PDF, { filename: 'invoice.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);

    expect((await request(app).get(`/api/repairs/${id}/documents`).set(auth)).body.documents).toHaveLength(1);
    expect((await request(app).get(`/api/appliances/${applianceId}/documents`).set(auth)).body.documents).toHaveLength(0);
  });
});
