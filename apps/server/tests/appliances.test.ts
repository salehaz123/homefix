import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const ac = {
  category: 'AIR_CONDITIONER',
  name: 'Living room AC',
  brand: 'Tadiran',
  room: 'Living room',
  purchaseDate: '2025-06-01',
  warrantyUntil: '2028-06-01',
};

describe('appliances', () => {
  it('creates, lists, updates and deletes an appliance', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app).post('/api/appliances').set(auth).send(ac);
    expect(created.status).toBe(201);
    const id = created.body.appliance.id;
    expect(created.body.appliance.warrantyUntil).toBe('2028-06-01T00:00:00.000Z');

    const list = await request(app).get('/api/appliances').set(auth);
    expect(list.body.appliances).toHaveLength(1);

    const updated = await request(app)
      .put(`/api/appliances/${id}`)
      .set(auth)
      .send({ ...ac, brand: 'Electra', warrantyUntil: null });
    expect(updated.status).toBe(200);
    expect(updated.body.appliance.brand).toBe('Electra');
    expect(updated.body.appliance.warrantyUntil).toBeNull();

    expect((await request(app).delete(`/api/appliances/${id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/api/appliances/${id}`).set(auth)).status).toBe(404);
  });

  it('rejects impossible dates and a warranty that ends before purchase', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };

    const feb30 = await request(app).post('/api/appliances').set(auth).send({ ...ac, purchaseDate: '2025-02-30' });
    expect(feb30.status).toBe(400);

    const backwards = await request(app)
      .post('/api/appliances')
      .set(auth)
      .send({ ...ac, purchaseDate: '2025-06-01', warrantyUntil: '2024-01-01' });
    expect(backwards.status).toBe(400);
  });

  it("does not let one user see or change another user's appliance", async () => {
    const owner = await newUser('Owner');
    const stranger = await newUser('Stranger');
    const created = await request(app)
      .post('/api/appliances')
      .set('Authorization', `Bearer ${owner.token}`)
      .send(ac);
    const id = created.body.appliance.id;
    const asStranger = { Authorization: `Bearer ${stranger.token}` };

    expect((await request(app).get(`/api/appliances/${id}`).set(asStranger)).status).toBe(404);
    expect((await request(app).put(`/api/appliances/${id}`).set(asStranger).send(ac)).status).toBe(404);
    expect((await request(app).delete(`/api/appliances/${id}`).set(asStranger)).status).toBe(404);
    expect((await request(app).get('/api/appliances').set(asStranger)).body.appliances).toHaveLength(0);
  });
});
