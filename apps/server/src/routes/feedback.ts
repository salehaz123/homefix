import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const feedbackRouter = Router();

/** No flooding the admins: at most this many reports per user per day. */
export const FEEDBACK_PER_DAY = 10;

const feedbackSchema = z.object({
  kind: z.enum(['BUG', 'IDEA', 'OTHER']).default('BUG'),
  message: z.string().trim().min(5).max(2000),
  page: z.string().trim().max(200).optional(),
  platform: z.enum(['web', 'ios', 'android']).optional(),
});

// POST /api/feedback — "report a problem with the app" (any logged-in user)
feedbackRouter.post('/', requireAuth, async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const userId = req.userId!;
  const today = await prisma.feedback.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= FEEDBACK_PER_DAY) {
    res.status(429).json({ error: 'TOO_MANY_REPORTS' });
    return;
  }
  const item = await prisma.feedback.create({ data: { ...parsed.data, userId }, select: { id: true, createdAt: true } });
  res.status(201).json({ feedback: item });
});
