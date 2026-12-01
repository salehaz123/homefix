import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';

import { authRouter } from './routes/auth.js';

const app = express();
app.use(cors());
app.use(express.json());

// Health check — confirms the server is running.
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'homefix-server' });
});

app.use('/api/auth', authRouter);

// Unknown routes
app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND' });
});

// Unexpected errors — log them and answer with a clean message.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'SERVER_ERROR' });
});

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`HomeFix server running on http://localhost:${PORT}`);
});

export default app;