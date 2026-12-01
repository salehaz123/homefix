import type { NextFunction, Request, Response } from 'express';

import { verifyToken } from '../lib/auth.js';

// Lets routes read the logged-in user's id as req.userId
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/** Blocks the request unless it carries a valid "Authorization: Bearer <token>" header. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = token ? verifyToken(token) : null;

  if (!userId) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }

  req.userId = userId;
  next();
}
