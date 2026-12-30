import { SystemSettings } from '../models/index.js';

let cache = null;
let cachedAt = 0;

export async function getSettings() {
  if (cache && Date.now() - cachedAt < 15000) return cache;
  let doc = await SystemSettings.findOne({ key: 'main' }).lean();
  if (!doc) doc = (await SystemSettings.create({ key: 'main' })).toObject();
  cache = doc;
  cachedAt = Date.now();
  return doc;
}

export function clearSettingsCache() {
  cache = null;
}
