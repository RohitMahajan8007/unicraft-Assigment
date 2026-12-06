import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './src/app.js';
import { connectDb } from './src/db/connectDb.js';
import { restoreSchedules } from './src/controllers/scheduleController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT) || 5000;

async function bootstrap() {
  const dbStatus = await connectDb();
  const scheduleCount = await restoreSchedules();

  const server = app.listen(PORT, () => {
    console.log(`[Server] API listening on http://localhost:${PORT}`);
    console.log(`[Server] Storage mode: ${dbStatus.mode}`);
    console.log(`[Server] Restored ${scheduleCount} scheduled job(s).`);
  });

  const shutdown = () => {
    console.log('[Server] Shutting down gracefully...');
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
