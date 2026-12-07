import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

const pdf = Buffer.from('%PDF-1.4\n% HomeFix test manual\n');

describe('troubleshooting & manuals', () => {
  it('lists manuals across the home and finds them by brand, model or name', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const ac = await request(app)
      .post('/api/appliances')
      .set(auth)
      .send({ category: 'AIR_CONDITIONER', name: 'Living room AC', brand: 'Tadiran', model: 'Alpha Pro' });
    const washer = await request(app)
      .post('/api/appliances')
      .set(auth)
      .send({ category: 'WASHING_MACHINE', name: 'Washer', brand: 'Bosch', model: 'Serie 6' });

    const upload = (id: string, type: string, name: string) =>
      request(app)
        .post(`/api/appliances/${id}/documents`)
        .set(auth)
        .field('type', type)
        .attach('file', pdf, { filename: name, contentType: 'application/pdf' });
    expect((await upload(ac.body.appliance.id, 'MANUAL', 'alpha-pro-manual.pdf')).status).toBe(201);
    expect((await upload(washer.body.appliance.id, 'MANUAL', 'serie6.pdf')).status).toBe(201);
    expect((await upload(washer.body.appliance.id, 'WARRANTY', 'warranty.pdf')).status).toBe(201);

    const all = await request(app).get('/api/knowledge/manuals').set(auth);
    expect(all.status).toBe(200);
    expect(all.body.manuals).toHaveLength(2); // the warranty is not a manual
    expect(all.body.manuals[0].fileUrl).toContain('/file?sig=');

    const byBrand = await request(app).get('/api/knowledge/manuals?q=tadir').set(auth);
    expect(byBrand.body.manuals.map((m: { appliance: { name: string } }) => m.appliance.name)).toEqual(['Living room AC']);
    expect((await request(app).get('/api/knowledge/manuals?q=SERIE').set(auth)).body.manuals).toHaveLength(1);
    expect(
      (await request(app).get(`/api/knowledge/manuals?applianceId=${washer.body.appliance.id}`).set(auth)).body.manuals,
    ).toHaveLength(1);

    // Another user sees none of them.
    const stranger = await newUser();
    expect(
      (await request(app).get('/api/knowledge/manuals').set({ Authorization: `Bearer ${stranger.token}` })).body.manuals,
    ).toHaveLength(0);
  });

  it('shows what fixed this appliance or the same model before', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const make = (name: string, brand: string, model: string) =>
      request(app).post('/api/appliances').set(auth).send({ category: 'AIR_CONDITIONER', name, brand, model });
    const bedroom = (await make('Bedroom AC', 'Tadiran', 'Alpha Pro')).body.appliance;
    const living = (await make('Living room AC', 'TADIRAN', 'alpha pro')).body.appliance; // same model, other spelling
    const office = (await make('Office AC', 'Electra', 'X1')).body.appliance;

    const repair = (applianceId: string, title: string, status: string) =>
      request(app)
        .post('/api/repairs')
        .set(auth)
        .send({ applianceId, title, status, reportedAt: '2026-06-01', fixedAt: status === 'FIXED' ? '2026-06-03' : null, cost: 250 });
    await repair(bedroom.id, 'Dripping water — cleaned the drain pipe', 'FIXED');
    await repair(office.id, 'Remote not working', 'FIXED');
    await repair(living.id, 'Strange noise', 'OPEN'); // not fixed yet, so not a "fix"

    const fixes = await request(app).get(`/api/knowledge/fixes?applianceId=${living.id}`).set(auth);
    expect(fixes.status).toBe(200);
    expect(fixes.body.fixes.map((f: { title: string }) => f.title)).toEqual(['Dripping water — cleaned the drain pipe']);
    expect(fixes.body.fixes[0].appliance.name).toBe('Bedroom AC');

    const stranger = await newUser();
    expect(
      (await request(app).get(`/api/knowledge/fixes?applianceId=${living.id}`).set({ Authorization: `Bearer ${stranger.token}` }))
        .status,
    ).toBe(404);
  });
});
