import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { seedDatabaseIfEmpty } from './scripts/seedData.js';
import { evaluateEscalations } from './services/escalationService.js';

async function start() {
  try {
    await connectDB();
    console.log('[Server] Connected to MongoDB.');

    if (env.useInMemoryDb) {
      await seedDatabaseIfEmpty();
      console.log('[Server] In-memory DB seeded with fictional demo data.');
    }

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`[Server] Complaint Management API running on http://localhost:${env.port}`);
    });

    // Periodic escalation check every 5 minutes in non-test environments
    const interval = setInterval(() => {
      evaluateEscalations().catch((err) => {
        console.error('[EscalationJob] Failed:', err.message);
      });
    }, 5 * 60 * 1000);
    interval.unref();
  } catch (err) {
    console.error('[Server] Startup error:', err);
    process.exit(1);
  }
}

start();
