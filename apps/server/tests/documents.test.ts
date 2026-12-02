import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

// A tiny valid PDF, enough for an upload test.
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

async function applianceFor(token: string) {
  const res = await request(app)
    .post('/api/appliances')
    .set('Authorization', `Bearer ${token}`)
    .send({ category: 'OVEN', name: 'Kitchen oven' });
  return res.body.appliance.id as string;
}

describe('documents', () => {
  it('uploads a warranty file, serves it by signed link, and deletes it', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const applianceId = await applianceFor(token);

    const up = await request(app)
      .post(`/api/appliances/${applianceId}/documents`)
      .set(auth)
      .field('type', 'WARRANTY')
      .attach('file', PDF, { filename: 'warranty.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);
    expect(up.body.document.type).toBe('WARRANTY');
    expect(up.body.document.fileName).toBe('warranty.pdf');

    const file = await request(app).get(up.body.document.fileUrl);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('application/pdf');

    // A link without a valid signature is refused.
    const docId = up.body.document.id;
    expect((await request(app).get(`/api/documents/${docId}/file?sig=wrong`)).status).toBe(403);

    expect((await request(app).delete(`/api/documents/${docId}`).set(auth)).status).toBe(204);
    const list = await request(app).get(`/api/appliances/${applianceId}/documents`).set(auth);
    expect(list.body.documents).toHaveLength(0);
  });

  it('keeps Hebrew and Arabic file names readable', async () => {
    const { token } = await newUser();
    const applianceId = await applianceFor(token);
    for (const filename of ['תעודת אחריות.pdf', 'كفالة المكيف.pdf']) {
      const res = await request(app)
        .post(`/api/appliances/${applianceId}/documents`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', PDF, { filename, contentType: 'application/pdf' });
      expect(res.status).toBe(201);
      expect(res.body.document.fileName).toBe(filename);
    }
  });

  it('refuses file types that are not images or PDFs', async () => {
    const { token } = await newUser();
    const applianceId = await applianceFor(token);
    const res = await request(app)
      .post(`/api/appliances/${applianceId}/documents`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('MZ fake program'), { filename: 'virus.exe', contentType: 'application/x-msdownload' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it("does not let another user upload to or delete someone else's files", async () => {
    const owner = await newUser();
    const stranger = await newUser();
    const applianceId = await applianceFor(owner.token);

    const up = await request(app)
      .post(`/api/appliances/${applianceId}/documents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .attach('file', PDF, { filename: 'receipt.pdf', contentType: 'application/pdf' });

    const asStranger = { Authorization: `Bearer ${stranger.token}` };
    const strangerUpload = await request(app)
      .post(`/api/appliances/${applianceId}/documents`)
      .set(asStranger)
      .attach('file', PDF, { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(strangerUpload.status).toBe(404);
    expect((await request(app).delete(`/api/documents/${up.body.document.id}`).set(asStranger)).status).toBe(404);
  });
});
