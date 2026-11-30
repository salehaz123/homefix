import 'dotenv/config';
import cors from 'cors';
import express from 'express';

const app = express();
app.use(cors());
app.use(express.json());

// Health check — confirms the server is running.
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'homefix-server' });
});

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`HomeFix server running on http://localhost:${PORT}`);
});

export default app;
