import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { startBackgroundScheduler } from './jobs/scheduler';

async function bootstrap() {
  await connectDatabase(env.mongodbUri);
  console.log('[Server] Connected to MongoDB');

  const app = createApp();
  startBackgroundScheduler();
  console.log('[Server] Background job scheduler started (1m interval)');

  app.listen(env.port, () => {
    console.log(`[Server] Running on http://localhost:${env.port}`);
    console.log(`[Server] Swagger docs available at http://localhost:${env.port}/api/docs`);
  });
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
