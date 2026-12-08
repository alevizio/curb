// GET /api/winter?city=<id>: a per night city's nights (city.json `winter.nightly`) for its page, the City's latest calls (the
// 15 minute refresh's, in the store) over the deployed data/<id>/winter.json, a night set by hand winning (lib/winter-sources.js
// mergeNights). With no store, or one that doesn't answer in 2 seconds, the file alone (`fallback: true`); the page falls back to
// the file too when this fails. Public data only, cached a minute at the edge so page views never reach the store.
import { CITIES } from '../lib/cities.js';
import { stateFor } from './_winter.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'GET only' }); return; }
  const id = String((req.query && req.query.city) || '');
  const c = Object.prototype.hasOwnProperty.call(CITIES, id) ? CITIES[id] : null;
  if (!c || !c.place || !c.place.nightly) { res.status(404).json({ error: 'not a city with per night winter rules' }); return; }
  const state = await stateFor(id);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json(state);
}
