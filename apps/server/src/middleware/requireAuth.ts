import type { NextFunction, Request, Response } from 'express';

import { verifyToken } from '../lib/auth.js';
import { prisma } from '../lib/prisma.js';

// Lets routes read the logged-in user's id (and role) as req.userId / req.userRole
declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: 'USER' | 'ADMIN';
    }
  }
}

/** "Last active" is saved at most this often, so every request doesn't write to the database. */
const ACTIVE_EVERY_MS = 5 * 60_000;

/**
 * Blocks the request unless it carries a valid "Authorization: Bearer <token>" header
 * of an account that still exists and wasn't disabled by an admin.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = token ? verifyToken(token) : null;
  if (!userId) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, disabledAt: true, lastActiveAt: true },
  });
  if (!user) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  if (user.disabledAt) {
    res.status(403).json({ error: 'ACCOUNT_DISABLED' });
    return;
  }

  req.userId = userId;
  req.userRole = user.role;
  if (!user.lastActiveAt || Date.now() - user.lastActiveAt.getTime() > ACTIVE_EVERY_MS) {
    prisma.user.update({ where: { id: userId }, data: { lastActiveAt: new Date() } }).catch(() => {});
  }
  next();
}

/** Only for admins (use after requireAuth). Everyone else gets 403, even if they know the address. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.userRole !== 'ADMIN') {
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }
  next();
}
