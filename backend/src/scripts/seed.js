import { connectDB, disconnectDB } from '../config/db.js';
import { seedDatabaseIfEmpty } from './seedData.js';

async function run() {
  try {
    await connectDB();
    const res = await seedDatabaseIfEmpty();
    if (res.skipped) {
      console.log('[Seed] Database already contains users; skipping seed.');
    } else {
      console.log('[Seed] Fictional test data seeded successfully.');
    }
  } catch (err) {
    console.error('[Seed] Error:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

run();
