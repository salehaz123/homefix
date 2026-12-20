import { Router } from 'express';
import { z } from 'zod';

import { checkPassword, createToken, hashPassword } from '../lib/auth.js';
import { getOrCreateHome } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
  language: z.enum(['en', 'ar', 'he']).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

/** The user fields we send back to the app (never the password hash). */
const publicUser = { id: true, name: true, email: true, language: true, role: true, createdAt: true } as const;

// POST /api/auth/register — create a new account
authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const { name, email, password, language } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'EMAIL_TAKEN' });
    return;
  }

  const user = await prisma.user.create({
    data: { name, email, passwordHash: await hashPassword(password), language },
    select: publicUser,
  });
  await getOrCreateHome(user.id); // every new user starts with their own home

  res.status(201).json({ user, token: createToken(user.id) });
});

// POST /api/auth/login — sign in with email + password
authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  // Same message for "no such email" and "wrong password", so attackers can't guess emails.
  if (!user || !(await checkPassword(password, user.passwordHash))) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    return;
  }
  // Checked after the password, so a disabled account doesn't reveal itself to strangers.
  if (user.disabledAt) {
    res.status(403).json({ error: 'ACCOUNT_DISABLED' });
    return;
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
  const { id, name, email: savedEmail, language, role, createdAt } = user;
  res.json({ user: { id, name, email: savedEmail, language, role, createdAt }, token: createToken(user.id) });
});

// GET /api/auth/me — who is logged in (needs a token)
authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: publicUser });
  if (!user) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  res.json({ user });
});
