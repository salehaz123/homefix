import { Router } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';

import { Prisma } from '../generated/prisma/client.js';
import {
  aiEnabled,
  askAssistant,
  buildHomeContext,
  HISTORY_MESSAGES,
  type AppLanguage,
} from '../lib/assistant.js';
import { prisma } from '../lib/prisma.js';
import { deleteStoredFile, MAX_FILE_SIZE, readStoredFile, saveFile } from '../lib/storage.js';
import { dateString } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';

/** The AI home assistant chat. */
export const assistantRouter = Router();

/** Limits per user, so a mistake or misuse can't run up the AI bill. */
export const LIMITS = { perHour: 30, perDay: 150 };
const SHOWN_MESSAGES = 50;
const IMAGE_LINK_MINUTES = 60;
/** Photos are made smaller before they go to the AI (faster, cheaper, same answer). */
const IMAGE_MAX_SIDE = 1568;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) =>
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error('UNSUPPORTED_FILE_TYPE')),
});

const messageSchema = z.object({
  text: z.string().trim().max(2000).default(''),
  language: z.enum(['en', 'ar', 'he']).default('en'),
  today: dateString.optional(),
});

type StoredMessage = Prisma.ChatMessageGetPayload<object>;

function imageUrl(messageId: string): string {
  const sig = jwt.sign({ msg: messageId }, process.env.JWT_SECRET as string, {
    expiresIn: `${IMAGE_LINK_MINUTES}m`,
    audience: 'chat-image',
  });
  return `/api/assistant/images/${messageId}?sig=${sig}`;
}

function toPublic(m: StoredMessage) {
  return {
    id: m.id,
    role: m.role,
    text: m.text,
    imageUrl: m.imageKey ? imageUrl(m.id) : null,
    level: m.level,
    actions: m.actions ?? [],
    createdAt: m.createdAt,
  };
}

// GET /api/assistant — is it switched on, and the latest messages
assistantRouter.get('/', requireAuth, async (req, res) => {
  const latest = await prisma.chatMessage.findMany({
    where: { userId: req.userId! },
    orderBy: { createdAt: 'desc' },
    take: SHOWN_MESSAGES,
  });
  res.json({ enabled: aiEnabled(), messages: latest.reverse().map(toPublic) });
});

// POST /api/assistant/messages — send a question (text and/or one photo), get the answer
assistantRouter.post('/messages', requireAuth, upload.single('image'), async (req, res) => {
  if (!aiEnabled()) {
    res.status(503).json({ error: 'AI_NOT_CONFIGURED' });
    return;
  }
  const parsed = messageSchema.safeParse(req.body ?? {});
  if (!parsed.success || (!parsed.data.text && !req.file)) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const userId = req.userId!;
  const { text, language } = parsed.data;
  const today = (parsed.data.today ?? new Date()).toISOString().slice(0, 10);

  // Too many questions lately?
  const now = Date.now();
  const [lastHour, lastDay] = await Promise.all([
    prisma.chatMessage.count({ where: { userId, role: 'USER', createdAt: { gte: new Date(now - 3_600_000) } } }),
    prisma.chatMessage.count({ where: { userId, role: 'USER', createdAt: { gte: new Date(now - 86_400_000) } } }),
  ]);
  if (lastHour >= LIMITS.perHour || lastDay >= LIMITS.perDay) {
    res.status(429).json({ error: 'TOO_MANY_MESSAGES' });
    return;
  }

  // A photo: turn it the right way up and make it smaller.
  let image: { data: Buffer; mediaType: 'image/jpeg' } | undefined;
  if (req.file) {
    try {
      const data = await sharp(req.file.buffer)
        .rotate()
        .resize(IMAGE_MAX_SIDE, IMAGE_MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
      image = { data, mediaType: 'image/jpeg' };
    } catch {
      res.status(400).json({ error: 'UNSUPPORTED_FILE_TYPE' });
      return;
    }
  }

  const [home, earlier] = await Promise.all([
    buildHomeContext(userId, today),
    prisma.chatMessage.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: HISTORY_MESSAGES }),
  ]);

  let reply;
  try {
    reply = await askAssistant({
      language: language as AppLanguage,
      today,
      home,
      history: earlier.reverse().map((m) => ({ role: m.role, text: m.text, hadImage: Boolean(m.imageKey) })),
      question: text || 'What do you see in this photo? Is something wrong, and what should I do?',
      image,
    });
  } catch (err) {
    console.error('AI request failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'AI_ERROR' });
    return;
  }
  // Kept for the admin dashboard (how much the AI is used), even if the user later clears the chat.
  await prisma.aiUsage.create({
    data: { userId, model: reply.usage.model, inputTokens: reply.usage.inputTokens, outputTokens: reply.usage.outputTokens, withImage: Boolean(image) },
  });
  if (!reply.text) {
    res.status(502).json({ error: 'AI_ERROR' });
    return;
  }

  // Save both sides only when the answer came back, so the chat never has a question without an answer.
  const imageKey = image ? await saveFile(image.data, 'image/jpeg') : null;
  const sent = new Date();
  const [question, answer] = await prisma.$transaction([
    prisma.chatMessage.create({ data: { userId, role: 'USER', text, imageKey, createdAt: sent } }),
    prisma.chatMessage.create({
      data: {
        userId,
        role: 'ASSISTANT',
        text: reply.text,
        level: reply.level,
        actions: reply.actions as Prisma.InputJsonValue,
        createdAt: new Date(sent.getTime() + 1),
      },
    }),
  ]);
  res.status(201).json({ messages: [toPublic(question), toPublic(answer)] });
});

// DELETE /api/assistant/messages — start a new chat
assistantRouter.delete('/messages', requireAuth, async (req, res) => {
  const userId = req.userId!;
  const withImages = await prisma.chatMessage.findMany({ where: { userId, imageKey: { not: null } } });
  await prisma.chatMessage.deleteMany({ where: { userId } });
  await Promise.all(withImages.map((m) => deleteStoredFile(m.imageKey!)));
  res.status(204).end();
});

// GET /api/assistant/images/:id?sig=... — a photo from the chat (signed link, like documents)
assistantRouter.get('/images/:id', async (req, res) => {
  const id = req.params.id as string;
  try {
    const payload = jwt.verify(String(req.query.sig ?? ''), process.env.JWT_SECRET as string, { audience: 'chat-image' });
    if (typeof payload !== 'object' || payload.msg !== id) throw new Error('wrong message');
  } catch {
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }
  const message = await prisma.chatMessage.findUnique({ where: { id } });
  if (!message?.imageKey) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(await readStoredFile(message.imageKey));
});
