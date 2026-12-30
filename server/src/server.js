import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { ensureSuperAdmin } from './services/bootstrap.service.js';
import { getSettings } from './services/settings.service.js';
import { flagMissedCheckouts } from './controllers/attendance.controller.js';

async function main() {
  await connectDB();
  await getSettings(); // creates default settings on first run
  await ensureSuperAdmin();
  await flagMissedCheckouts();
  setInterval(() => flagMissedCheckouts().catch((e) => console.error(e.message)), 10 * 60 * 1000);
  app.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}`));
}

main().catch((e) => {
  console.error('Failed to start:', e.message);
  process.exit(1);
});
