import type Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { setAiForTests } from '../src/lib/assistant.js';
import { prisma } from '../src/lib/prisma.js';
import { app, cleanup, newUser } from './helpers.js';

let token: string;
let userId: string;
let photo: Buffer;
let sent: Anthropic.MessageCreateParamsNonStreaming | null = null;

/** A pretend AI that "reads" the label and answers with these values. */
function fakeAi(input: Record<string, unknown>) {
  setAiForTests(async (params) => {
    sent = params;
    return {
      id: 'x',
      type: 'message',
      role: 'assistant',
      model: 't',
      stop_reason: 'tool_use',
      stop_sequence: null,
      usage: { input_tokens: 1500, output_tokens: 60 },
      content: [{ type: 'tool_use', id: 't1', name: 'fill_appliance', input }],
    } as unknown as Anthropic.Message;
  });
}

beforeAll(async () => {
  ({ token, id: userId } = await newUser());
  photo = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#dddddd' } }).jpeg().toBuffer();
});
afterEach(() => setAiForTests(null));
afterAll(cleanup);

const scan = () =>
  request(app).post('/api/appliances/scan-label').set({ Authorization: `Bearer ${token}` }).field('language', 'ar').attach('image', photo, 'label.jpg');

describe('photograph the label', () => {
  it('reads brand, model, serial number and type from the photo', async () => {
    fakeAi({ found: true, category: 'WASHING_MACHINE', brand: ' Bosch ', model: 'WAX32M40BY', serialNumber: 'FD 9811 200345', name: 'غسالة Bosch' });
    const res = await scan();
    expect(res.status).toBe(200);
    expect(res.body.label).toEqual({
      found: true,
      category: 'WASHING_MACHINE',
      brand: 'Bosch',
      model: 'WAX32M40BY',
      serialNumber: 'FD 9811 200345',
      name: 'غسالة Bosch',
    });

    // The AI got a smaller photo, was asked for the form, and answered in Arabic.
    expect(sent!.tool_choice).toEqual({ type: 'tool', name: 'fill_appliance' });
    expect(String(sent!.system)).toContain('Arabic');
    const usage = await prisma.aiUsage.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
    expect(usage).toMatchObject({ withImage: true, inputTokens: 1500, outputTokens: 60 });
  });

  it('says so when the photo is not a readable label, and never trusts odd values', async () => {
    fakeAi({ found: true, category: 'SPACESHIP', brand: '', model: '', serialNumber: '', name: '' });
    const res = await scan();
    expect(res.body.label).toMatchObject({ found: false, category: 'OTHER' });
  });

  it('needs a photo, an AI key and a login', async () => {
    expect((await request(app).post('/api/appliances/scan-label').set({ Authorization: `Bearer ${token}` })).status).toBe(503);
    fakeAi({ found: false });
    expect((await request(app).post('/api/appliances/scan-label').set({ Authorization: `Bearer ${token}` })).status).toBe(400);
    expect((await request(app).post('/api/appliances/scan-label').attach('image', photo, 'label.jpg')).status).toBe(401);
    const pdf = await request(app)
      .post('/api/appliances/scan-label')
      .set({ Authorization: `Bearer ${token}` })
      .attach('image', Buffer.from('%PDF-1.4'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(pdf.body.error).toBe('UNSUPPORTED_FILE_TYPE');
  });
});
