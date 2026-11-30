#!/usr/bin/env node
// Neighborhood boundaries for a public city whose data names no neighborhood (b.h), so scripts/cities/city-hoods.mjs can
// place its blocks: data/hoods/<id>.geojson, one feature per neighborhood ({ name }), simplified to ~15 m and 5 decimals,
// with the source, its license and the fetch date in `_meta` (the pages credit it from there). Run it again to refresh:
//   node scripts/cities/hood-bounds.mjs los-angeles
//
// Los Angeles: the County of Los Angeles eGIS "Cities and Communities (Statistical Areas)" layer, the City's 139
// communities (Tarzana, Studio City, Koreatown...), which hold all but about 120 of its 28,150 swept blocks. License: the County
// eGIS Terms of Use (a license to copy, publish, distribute and adapt the data, for commercial use too, without suggesting
// the County endorses the use), the same terms as the LA County map's communities. Picked over the City's Neighborhood
// Councils (CC BY 4.0, but council names, overlapping, and no Pacific Palisades) and the LA Times "Mapping L.A." boundaries
// (CC BY-SA: share-alike).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { simplify } from './hub-map.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SOURCES = {
  'los-angeles': {
    name: 'Cities and Communities (Statistical Areas) (County of Los Angeles eGIS)',
    url: 'https://public.gis.lacounty.gov/public/rest/services/LACounty_Dynamic/Political_Boundaries/MapServer/23',
    page: 'https://egis-lacounty.hub.arcgis.com/datasets/lacounty::cities-and-communities-statistical-areas',
    license: 'LA County eGIS Terms of Use (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use)',
    where: "LCITY='Los Angeles'", field: 'COMMUNITY',
  },
};
const TOL = 0.00015;   // degrees, about 15 m: a block's midpoint is what gets placed, so the edges can be coarse
const round = (v) => Math.round(v * 1e5) / 1e5;
const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);

async function build(id) {
  const s = SOURCES[id];
  if (!s) throw new Error(`no boundary source for ${id}`);
  const q = new URLSearchParams({ where: s.where, outFields: s.field, outSR: '4326', returnGeometry: 'true', f: 'geojson' });
  const r = await fetch(`${s.url}/query?${q}`);
  if (!r.ok) throw new Error(`${s.url} answered ${r.status}`);
  const d = await r.json();
  if (!Array.isArray(d.features) || !d.features.length) throw new Error('no features: the layer changed shape');
  // one feature per name (San Pedro comes in four parts), every ring simplified, slivers dropped
  const by = new Map();
  for (const f of d.features) {
    const name = String(f.properties[s.field] || '').trim();
    if (!name) continue;
    for (const poly of rings(f.geometry)) {
      const out = poly.map((ring) => simplify(ring, TOL).map(([x, y]) => [round(x), round(y)])).filter((ring) => ring.length >= 4);
      if (out.length) (by.get(name) || by.set(name, []).get(name)).push(out);
    }
  }
  const features = [...by].sort(([a], [b]) => a.localeCompare(b)).map(([name, polys]) => ({ type: 'Feature', properties: { name },
    geometry: polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys } }));
  const { where, field, ...meta } = s;
  const out = { type: 'FeatureCollection', _meta: { ...meta, fetched: new Date().toISOString().slice(0, 10), query: `${field} where ${where}`,
    simplified: `Douglas-Peucker ${TOL} degrees, 5 decimals` }, features };
  fs.mkdirSync(ROOT + 'data/hoods', { recursive: true });
  fs.writeFileSync(`${ROOT}data/hoods/${id}.geojson`, JSON.stringify(out) + '\n');
  console.error(`[hood-bounds] ${id}: ${features.length} neighborhoods from ${d.features.length} features → data/hoods/${id}.geojson`);
}

for (const id of process.argv.slice(2)) await build(id);
