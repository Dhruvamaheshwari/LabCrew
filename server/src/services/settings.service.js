import { SystemSettings } from '../models/index.js';

let cache = null;
let cachedAt = 0;

export async function getSettings() {
  if (cache && Date.now() - cachedAt < 15000) return cache;
  const doc = await SystemSettings.findOneAndUpdate(
    { key: 'main' },
    { $setOnInsert: { key: 'main' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
  cache = doc;
  cachedAt = Date.now();
  return doc;
}

export function clearSettingsCache() {
  cache = null;
}
