// GET /api/snow?city=montreal: Montréal's snow loading sides for its map's preview (lib/snow-ui.js, /montreal?neige=1), as the
// refresh keeps them (api/_snow.js: { at, since, g }, lib/snow-core.js decodeGroups). The Ville de Montréal's data (Info-Neige,
// CC BY 4.0). Public data only, cached a minute at the edge so page views never reach the store; { fallback: true } when the
// store can't be read.
import { snowForPage, SNOW_CITY } from './_snow.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'GET only' }); return; }
  if (String((req.query && req.query.city) || '') !== SNOW_CITY) { res.status(404).json({ error: 'no snow loading data for this city' }); return; }
  const state = await snowForPage();
  res.setHeader('Cache-Control', state.fallback ? 'no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json(state);
}
