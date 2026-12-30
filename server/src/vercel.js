import app from './app.js';
import { connectDB } from './config/db.js';
import { ensureSuperAdmin } from './services/bootstrap.service.js';
import { getSettings } from './services/settings.service.js';
import { flagMissedCheckouts } from './controllers/attendance.controller.js';

let initialization;

async function initialize() {
  if (!initialization) {
    initialization = (async () => {
      await connectDB();
      await getSettings();
      await ensureSuperAdmin();
      await flagMissedCheckouts();
    })();
  }

  try {
    await initialization;
  } catch (error) {
    initialization = undefined;
    throw error;
  }
}

export default async function handler(req, res) {
  try {
    await initialize();
    return app(req, res);
  } catch (error) {
    console.error('API initialization failed:', error.message);
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ message: 'Service temporarily unavailable' }));
  }
}
