import type Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import { historyForAi, setAiForTests, systemPrompt, toAction, type HomeContext } from '../src/lib/assistant.js';
import { LIMITS } from '../src/routes/assistant.js';
import { prisma } from '../src/lib/prisma.js';
import { app, cleanup, newUser } from './helpers.js';

afterEach(() => setAiForTests(null));
afterAll(cleanup);

/** A pretend AI answer: some text, then optional tool calls. */
function reply(text: string, tools: { name: string; input: unknown }[] = [], stop: 'end_turn' | 'tool_use' = 'end_turn') {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'test',
    stop_reason: stop,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
    content: [
      ...(text ? [{ type: 'text', text, citations: null }] : []),
      ...tools.map((t, i) => ({ type: 'tool_use', id: `tool_${i}`, name: t.name, input: t.input })),
    ],
  } as unknown as Anthropic.Message;
}

const home = (ids: Partial<Record<'applianceIds' | 'repairIds' | 'taskIds', string[]>> = {}): HomeContext => ({
  text: '',
  applianceIds: new Set(ids.applianceIds ?? []),
  repairIds: new Set(ids.repairIds ?? []),
  taskIds: new Set(ids.taskIds ?? []),
});

describe('assistant rules', () => {
  it('turns tool calls into buttons, and drops ones with unknown ids or bad values', () => {
    const h = home({ applianceIds: ['ac1'], taskIds: ['t1'] });
    const today = '2026-12-14';
    expect(toAction('set_level', { level: 'PRO' }, h, today)).toBe('PRO');
    expect(toAction('set_level', { level: 'MAYBE' }, h, today)).toBeNull();
    expect(toAction('suggest_report_fault', { applianceId: 'ac1', title: 'Dripping' }, h, today)).toEqual({
      type: 'REPORT_FAULT',
      applianceId: 'ac1',
      title: 'Dripping',
      details: null,
    });
    // Someone else's appliance id is never kept.
    expect(toAction('suggest_report_fault', { applianceId: 'not-mine', title: 'X' }, h, today)).toMatchObject({
      applianceId: null,
    });
    expect(
      toAction('suggest_reminder', { title: 'Clean filter', intervalDays: 90, firstDate: '2026-01-01' }, h, today),
    ).toMatchObject({ type: 'ADD_REMINDER', firstDate: today }); // never in the past
    expect(toAction('suggest_reminder', { title: 'X', intervalDays: 0, firstDate: today }, h, today)).toBeNull();
    expect(toAction('suggest_open', { page: 'TASK', id: 't1' }, h, today)).toEqual({ type: 'OPEN', page: 'TASK', id: 't1' });
    expect(toAction('suggest_open', { page: 'REPAIR', id: 'r9' }, h, today)).toBeNull();
    expect(toAction('suggest_open', { page: 'NIGHT_CHECK' }, h, today)).toEqual({ type: 'OPEN', page: 'NIGHT_CHECK', id: null });
    expect(toAction('delete_everything', {}, h, today)).toBeNull();
  });

  it('sends earlier messages starting with the user, alternating, ending with an answer', () => {
    expect(
      historyForAi([
        { role: 'ASSISTANT', text: 'hello', hadImage: false },
        { role: 'USER', text: 'AC drips', hadImage: true },
        { role: 'ASSISTANT', text: 'Clean the filter', hadImage: false },
        { role: 'USER', text: 'unanswered', hadImage: false },
      ]),
    ).toEqual([
      { role: 'user', content: '[The user sent a photo here.]\nAC drips' },
      { role: 'assistant', content: 'Clean the filter' },
    ]);
  });

  it('has the safety rules and the home data in its instructions', () => {
    const prompt = systemPrompt('ar', '2026-12-14', 'APPLIANCES (1): ...');
    expect(prompt).toContain('Arabic');
    expect(prompt).toContain('102');
    expect(prompt).toContain('UNDER WARRANTY');
    expect(prompt).toContain('APPLIANCES (1): ...');
  });
});

describe('assistant API', () => {
  it('says it is off when the server has no AI key', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const state = await request(app).get('/api/assistant').set(auth);
    expect(state.body).toEqual({ enabled: false, messages: [] });
    expect((await request(app).post('/api/assistant/messages').set(auth).field('text', 'hi')).status).toBe(503);
    expect((await request(app).get('/api/assistant')).status).toBe(401);
  });

  it('answers using the home data, with a level and buttons, and keeps the chat', async () => {
    const { token, id: userId } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    const ac = await request(app)
      .post('/api/appliances')
      .set(auth)
      .send({ category: 'AIR_CONDITIONER', name: 'Living room AC', brand: 'Tadiran', warrantyUntil: '2027-03-01' });
    const acId = ac.body.appliance.id;

    const seen: Anthropic.MessageCreateParamsNonStreaming[] = [];
    let call = 0;
    setAiForTests(async (params) => {
      seen.push(structuredClone(params));
      call++;
      // First the AI uses its tools, then it writes the answer.
      return call === 1
        ? reply('', [
            { name: 'set_level', input: { level: 'CAREFUL' } },
            { name: 'suggest_report_fault', input: { applianceId: acId, title: 'AC dripping' } },
            { name: 'suggest_open', input: { page: 'APPLIANCE', id: 'someone-else' } },
          ], 'tool_use')
        : reply('Your **Living room AC** is under warranty. 1. Clean the filters.');
    });

    const res = await request(app)
      .post('/api/assistant/messages')
      .set(auth)
      .field('text', 'My AC is dripping')
      .field('language', 'ar')
      .field('today', '2026-12-14');
    expect(res.status).toBe(201);
    const [question, answer] = res.body.messages;
    expect(question).toMatchObject({ role: 'USER', text: 'My AC is dripping', imageUrl: null });
    expect(answer).toMatchObject({
      role: 'ASSISTANT',
      text: 'Your Living room AC is under warranty. 1. Clean the filters.', // no markdown
      level: 'CAREFUL',
      actions: [{ type: 'REPORT_FAULT', applianceId: acId, title: 'AC dripping', details: null }], // bad link dropped
    });

    // The AI got the home data, the language and the date.
    expect(seen[0].system).toContain('Living room AC');
    expect(seen[0].system).toContain('UNDER WARRANTY until 2027-03-01');
    expect(seen[0].system).toContain('Arabic');
    // The second call gave back the tool results.
    expect(JSON.stringify(seen[1].messages)).toContain('tool_result');

    // Next question: the AI sees the earlier conversation.
    setAiForTests(async (params) => {
      seen.push(structuredClone(params));
      return reply('Every 90 days.', [
        { name: 'suggest_reminder', input: { applianceId: acId, title: 'Clean AC filter', intervalDays: 90, firstDate: '2026-12-20' } },
      ]);
    });
    await request(app).post('/api/assistant/messages').set(auth).field('text', 'How often?').field('today', '2026-12-14');
    expect(seen[2].messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);

    const state = await request(app).get('/api/assistant').set(auth);
    expect(state.body.enabled).toBe(true);
    expect(state.body.messages.map((m: { role: string }) => m.role)).toEqual(['USER', 'ASSISTANT', 'USER', 'ASSISTANT']);
    expect(state.body.messages[3].actions[0]).toMatchObject({ type: 'ADD_REMINDER', intervalDays: 90 });

    // A new chat clears it.
    expect((await request(app).delete('/api/assistant/messages').set(auth)).status).toBe(204);
    expect((await request(app).get('/api/assistant').set(auth)).body.messages).toEqual([]);

    // How much the AI was used is still counted for the admin dashboard (2 questions; 3 AI calls of 1+1 tokens).
    const usage = await prisma.aiUsage.findMany({ where: { userId } });
    expect(usage).toHaveLength(2);
    expect(usage.reduce((sum, u) => sum + u.inputTokens + u.outputTokens, 0)).toBe(6);
  });

  it('accepts a photo, makes it smaller, and serves it back only by signed link', async () => {
    const { token } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    let sentImage: { media_type: string; data: string } | undefined;
    setAiForTests(async (params) => {
      const content = params.messages[params.messages.length - 1].content as Anthropic.ContentBlockParam[];
      const img = content.find((b) => b.type === 'image') as Anthropic.ImageBlockParam | undefined;
      sentImage = img?.source as { media_type: string; data: string };
      return reply('I see water under the unit.', [{ name: 'set_level', input: { level: 'DIY' } }]);
    });
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#88aacc' } }).png().toBuffer();

    const res = await request(app)
      .post('/api/assistant/messages')
      .set(auth)
      .attach('image', big, { filename: 'leak.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(sentImage?.media_type).toBe('image/jpeg');
    const meta = await sharp(Buffer.from(sentImage!.data, 'base64')).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(1568);

    const url = res.body.messages[0].imageUrl as string;
    const file = await request(app).get(url);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/jpeg');
    expect((await request(app).get(url.replace(/sig=.*/, 'sig=nope'))).status).toBe(403);

    // PDFs and other files are refused.
    const pdf = await request(app)
      .post('/api/assistant/messages')
      .set(auth)
      .attach('image', Buffer.from('%PDF-1.4'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(pdf.status).toBe(400);
  });

  it('refuses empty questions, stops after the hourly limit, and survives AI errors', async () => {
    const { token, id: userId } = await newUser();
    const auth = { Authorization: `Bearer ${token}` };
    setAiForTests(async () => {
      throw new Error('service down');
    });
    expect((await request(app).post('/api/assistant/messages').set(auth).field('text', '   ')).status).toBe(400);
    expect((await request(app).post('/api/assistant/messages').set(auth).field('text', 'hello')).status).toBe(502);
    expect((await request(app).get('/api/assistant').set(auth)).body.messages).toEqual([]); // nothing half-saved

    await prisma.chatMessage.createMany({
      data: Array.from({ length: LIMITS.perHour }, () => ({ userId, role: 'USER' as const, text: 'q' })),
    });
    setAiForTests(async () => reply('ok'));
    expect((await request(app).post('/api/assistant/messages').set(auth).field('text', 'one more')).status).toBe(429);
  });
});
