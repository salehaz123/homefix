import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';

import { adminRouter } from './routes/admin.js';
import { appliancesRouter } from './routes/appliances.js';
import { authRouter } from './routes/auth.js';
import { assistantRouter } from './routes/assistant.js';
import { documentsRouter } from './routes/documents.js';
import { exportRouter } from './routes/export.js';
import { feedbackRouter } from './routes/feedback.js';
import { homeRouter } from './routes/home.js';
import { knowledgeRouter } from './routes/knowledge.js';
import { nightCheckRouter } from './routes/nightCheck.js';
import { notificationsRouter } from './routes/notifications.js';
import { repairsRouter } from './routes/repairs.js';
import { tasksRouter } from './routes/tasks.js';

/** Builds the Express app (kept separate from listen() so tests can use it). */
export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' })); // a home backup can be a few hundred KB

  // Health check — confirms the server is running.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'homefix-server' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/appliances', appliancesRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/repairs', repairsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/night-check', nightCheckRouter);
  app.use('/api/knowledge', knowledgeRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/home', homeRouter);
  app.use('/api/export', exportRouter);
  app.use('/api', documentsRouter);

  // Unknown routes
  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND' });
  });

  // Errors — known upload errors get a clear code, everything else is logged.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'INVALID_FILE' });
      return;
    }
    if (err instanceof Error && err.message === 'UNSUPPORTED_FILE_TYPE') {
      res.status(400).json({ error: 'UNSUPPORTED_FILE_TYPE' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'SERVER_ERROR' });
  });

  return app;
}
