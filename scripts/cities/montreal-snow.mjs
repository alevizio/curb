#!/usr/bin/env node
// Montréal snow loading (Info-Neige), the street sides (2026-12-10, owner pick "Preview map + alerts"; a preview behind
// /montreal?neige=1 until the owner looks at it). Builds data/montreal/snow.json from the Ville de Montréal's static extract
// of the Géobase double for the season, the street side ids the Info-Neige API answers with (CC BY 4.0, "Ville de Montréal"):
//
//   https://donnees.montreal.ca/dataset/geobase-double-statique  (Géobase double 2026-2027, GeoJSON)
//
// The API's own documentation says to use this static extract, never the live "Côtés de rue" layer (it changes during the
// season). One line per street side: COTE_RUE_ID = ID_TRC × 10 + 1 (Droite) or 2 (Gauche), drawn a few meters out from the
// centerline, so a side's line already sits on its side of the street. Only the City of Montréal's sides (NOM_VILLE "MTL"):
// the other cities on the island plan their own snow removal.
//
// Run: node scripts/cities/montreal-snow.mjs [--refresh]   (the download is cached in private/cache/montreal/)
// Tests: npx vitest run scripts/cities/montreal-snow.test.mjs

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/montreal/snow.json';
const CACHE = (process.env.CURB_CACHE_DIR || ROOT + 'private/cache/montreal/') + 'gbdouble-static-2026-2027.json';
const SOURCE = {
  name: 'Géobase double: côtés de rue du réseau routier (statique, 2026-2027), Ville de Montréal',
  url: 'https://donnees.montreal.ca/dataset/geobase-double-statique',
  download: 'https://donnees.montreal.ca/dataset/224948ab-167c-4727-a663-25d2495a40a0/resource/0d2582fb-8bb8-44c6-a55f-bf4ffb3ae53e/download/gbdouble.json',
  license: 'CC BY 4.0',
};
export const Q = 1e5;     // coordinates kept to 1e-5 degree (about a meter)
const TOLERANCE_M = 1.5;  // a side line is simplified to within 1.5 m of the City's line
const log = (...a) => console.error('[montreal-snow]', ...a);

/** A side's id from its centerline and side, as the API and the Géobase double write it. */
export const sideId = (trc, cote) => Number(trc) * 10 + (cote === 'Droite' ? 1 : cote === 'Gauche' ? 2 : NaN);

/** Douglas-Peucker on [lng, lat] points, in meters around the line's first point. */
export function simplify(pts, tol = TOLERANCE_M) {
  if (pts.length < 3) return pts.slice();
  const k = 111320 * Math.cos((pts[0][1] * Math.PI) / 180);
  const xy = pts.map(([x, y]) => [x * k, y * 110540]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = xy[a], [bx, by] = xy[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    let far = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * xy[i][0] - dx * xy[i][1] + bx * ay - by * ax) / L;
      if (d > far) { far = d; at = i; }
    }
    if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** A line as integers: the first point at 1e-5 degree, then each step from the one before. Repeated points drop out. */
export function encodeLine(pts) {
  const out = [];
  let px = 0, py = 0;
  for (const [x, y] of pts) {
    const qx = Math.round(x * Q), qy = Math.round(y * Q);
    if (out.length && qx === px && qy === py) continue;
    out.push(qx - px, qy - py);
    px = qx; py = qy;
  }
  return out;
}
/** The page's reverse of encodeLine: [[lat, lng], …] for Leaflet. */
export function decodeLine(ints, from = 0) {
  const ll = [];
  let x = 0, y = 0;
  for (let i = from; i + 1 < ints.length; i += 2) { x += ints[i]; y += ints[i + 1]; ll.push([y / Q, x / Q]); }
  return ll;
}

/** The Géobase double's features → { n: street names, s: [[id, name index, lowest, highest house number, …line]], counts }.
 *  One entry per line part (a few sides are drawn in two parts: same id twice). Throws when the City's file changes shape. */
export function buildSides(features) {
  if (!Array.isArray(features) || !features.length) throw new Error('géobase double: no features');
  const need = ['COTE_RUE_ID', 'ID_TRC', 'COTE', 'NOM_VILLE', 'NOM_VOIE'];
  for (const k of need) if (!(k in features[0].properties)) throw new Error(`géobase double: no ${k} (the file changed shape)`);
  const names = [], nameAt = new Map(), s = [];
  const counts = { features: features.length, kept: 0, otherCities: 0, noGeometry: 0, parts: 0, points: 0, idMismatch: 0 };
  for (const f of features) {
    const p = f.properties;
    if (p.NOM_VILLE !== 'MTL') { counts.otherCities++; continue; }
    const id = Number(p.COTE_RUE_ID);
    if (id !== sideId(p.ID_TRC, p.COTE)) counts.idMismatch++;
    const g = f.geometry;
    const parts = !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    const lines = parts.filter((l) => Array.isArray(l) && l.length >= 2);
    if (!lines.length) { counts.noGeometry++; continue; }
    const street = [p.TYPE_F, p.NOM_VOIE].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!nameAt.has(street)) { nameAt.set(street, names.length); names.push(street); }
    const lo = Number(p.DEBUT_ADRESSE) || 0, hi = Number(p.FIN_ADRESSE) || 0;
    for (const l of lines) {
      const line = encodeLine(simplify(l));
      if (line.length < 4) continue;
      s.push([id, nameAt.get(street), Math.min(lo, hi), Math.max(lo, hi), ...line]);
      counts.parts++; counts.points += line.length / 2;
    }
    counts.kept++;
  }
  if (counts.idMismatch) throw new Error(`géobase double: ${counts.idMismatch} sides whose COTE_RUE_ID isn't ID_TRC × 10 + side`);
  s.sort((a, b) => a[0] - b[0]);
  return { n: names, s, counts };
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  if (refresh || !fs.existsSync(CACHE)) {
    log('downloading', SOURCE.download);
    const r = await fetch(SOURCE.download, { headers: { 'user-agent': 'CURB data build (+https://curb.guide)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status} for the Géobase double`);
    fs.mkdirSync(CACHE.replace(/[^/]+$/, ''), { recursive: true });
    fs.writeFileSync(CACHE, Buffer.from(await r.arrayBuffer()));
  }
  const fc = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
  const { n, s, counts } = buildSides(fc.features);
  const out = {
    _meta: {
      city: 'montreal', generated: new Date().toISOString(), sources: [{ ...SOURCE, fetched: fs.statSync(CACHE).mtime.toISOString().slice(0, 10) }],
      sides: counts.kept, counts,
      format: 'n[] = street names; s[] = [side id (COTE_RUE_ID = ID_TRC × 10 + 1 Droite | 2 Gauche), name index, lowest house number, highest, x0, y0, dx, dy, …] with x = lng × 1e5 and y = lat × 1e5, each point after the first as the step from the one before; a side drawn in two parts has two entries',
    },
    n, s,
  };
  const text = JSON.stringify(out);
  fs.writeFileSync(OUT, text + '\n');
  log(`wrote ${OUT.replace(ROOT, '')}: ${counts.kept} sides, ${counts.parts} lines, ${counts.points} points, ${(text.length / 1048576).toFixed(2)} MB`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) main().catch((e) => { console.error(e); process.exit(1); });
