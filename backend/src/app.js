import express from 'express';
import cors from 'cors';
import scrapeRouter from './routers/scrapeRouter.js';
import scheduleRouter from './routers/scheduleRouter.js';
import { isMongoConnected } from './db/connectDb.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'unicraft-company-scraper-api',
    dbMode: isMongoConnected() ? 'mongodb' : 'local-json',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', scrapeRouter);
app.use('/api', scheduleRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  const status = err.statusCode || err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal Server Error',
  });
});

export default app;
