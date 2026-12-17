// GET /api/qld-events?city=brisbane (or gold-coast): QLDTraffic's special events, closures and parking notices on that map, for
// its street cards (lib/qld-events.js, SF's temporary no parking line's place). Read with CURB's key (QLDTRAFFIC_API_KEY, Vercel
// env) by api/_qld-events.js, kept 10 minutes and cached at the edge as long. No key or a failing feed: an empty list
// (`fallback`), never an error page. Public data only: QLDTraffic data © State of Queensland (Department of Transport and Main
// Roads), CC BY 4.0.
import { QLD_CITIES, eventsFor, cacheFor } from './_qld-events.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'GET only' }); return; }
  const city = String((req.query && req.query.city) || '');
  if (!Object.prototype.hasOwnProperty.call(QLD_CITIES, city)) { res.status(404).json({ error: 'no Queensland event notices for this city' }); return; }
  const state = await eventsFor(city);
  res.setHeader('Cache-Control', cacheFor(state));
  res.status(200).json(state);
}
