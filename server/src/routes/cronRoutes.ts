import { Router } from 'express';
import { env } from '../config/env';
import { runMaintenanceJobs } from '../jobs/scheduler';
import { AppError } from '../utils/errors';

const router = Router();

/**
 * Endpoint callable by Vercel Cron or external schedulers to run hold expiry
 * and 24h/1h reminder sweeps in serverless deployments.
 */
async function handleCron(req: any, res: any, next: any) {
  try {
    const authHeader = req.headers.authorization;
    const headerSecret = req.headers['x-cron-secret'];
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : headerSecret;

    if (env.nodeEnv === 'production' && token !== env.cronSecret) {
      throw new AppError('Invalid cron secret.', 401, 'UNAUTHORIZED');
    }

    const result = await runMaintenanceJobs();
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

router.get('/run', handleCron);
router.post('/run', handleCron);

export default router;
