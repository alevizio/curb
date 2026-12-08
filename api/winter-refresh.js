// The night parking refresh: Vercel Cron (vercel.json, every 15 minutes, November to April) GETs this with
// `Authorization: Bearer CRON_SECRET`. For each per night city in season it reads the City's own source once and keeps its
// nights in the store (api/_winter.js refreshAll), so the page (api/winter.js) and the alert sender follow the City's call
// within 15 minutes, without a deploy. A source that can't be read keeps its last good nights and is recorded with its failures
// in a row (curb:cron `winter`, in /api/send-notifications?status=1). It never sends a push: the alert sender reads the nights.
import { refreshAll } from './_winter.js';
import { storeReady } from './_store.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) { res.status(503).json({ error: 'CRON_SECRET not set: refusing to run unauthenticated' }); return; }
  if ((req.headers.authorization || '') !== `Bearer ${secret}`) { res.status(401).json({ error: 'unauthorized' }); return; }
  if (!storeReady()) { res.status(500).json({ error: 'store not configured (set KV_REST_API_URL / KV_REST_API_TOKEN)' }); return; }
  try {
    const status = await refreshAll();
    // a city's source failing is recorded, not an error of this run (the others still refreshed)
    res.status(200).json({ ok: true, ...status });
  } catch (e) {
    console.error('winter refresh failed:', e);
    res.status(500).json({ error: 'internal error' });
  }
}
