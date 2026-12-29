// What the cities in France share in their builds (scripts/cities/strasbourg.mjs, rennes.mjs, paris.mjs): France's public
// holidays, French street names, OpenStreetMap streets cut into blocks, the City's curb pieces placed on them, and the paid
// card's rate span from a City's tariff grid. See docs/multi-city/city-build.md and the cities' docs.
import fs from 'node:fs';
import { blocksOf } from './barcelona.mjs';

export { blocksOf };
export const FLAG = { NOT_SUSPENDED: 1, TOW: 2, NO_PARKING: 32, PAID: 128 };
export const UA = 'curb-city-build (+https://curb.guide)';
export const ws = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const r6 = (v) => Math.round(v * 1e6) / 1e6;
export const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});

// ---------- France's public holidays (Code du travail L3133-1; Alsace-Moselle L3134-13) ----------------------------------

/** Easter Sunday of a year (Gregorian, anonymous algorithm) as [month, day]. */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}
const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const shift = (y, mo, d, n) => { const t = new Date(Date.UTC(y, mo - 1, d + n)); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
/**
 * France's 11 jours fériés for each year, by their French names, and in Alsace-Moselle (`alsace`, Strasbourg) Good Friday and
 * 26 December too. → { "2026-01-01": "Jour de l’An", ... } in date order.
 */
export function frenchHolidays(years, { alsace = false } = {}) {
  const out = {};
  for (const y of years) {
    const [em, ed] = easter(y);
    const days = [[iso(y, 1, 1), 'Jour de l’An'], [shift(y, em, ed, 1), 'Lundi de Pâques'], [iso(y, 5, 1), 'Fête du Travail'],
      [iso(y, 5, 8), 'Victoire 1945'], [shift(y, em, ed, 39), 'Ascension'], [shift(y, em, ed, 50), 'Lundi de Pentecôte'],
      [iso(y, 7, 14), 'Fête nationale'], [iso(y, 8, 15), 'Assomption'], [iso(y, 11, 1), 'Toussaint'], [iso(y, 11, 11), 'Armistice 1918'],
      [iso(y, 12, 25), 'Noël']];
    if (alsace) days.push([shift(y, em, ed, -2), 'Vendredi saint'], [iso(y, 12, 26), 'Saint-Étienne']);
    for (const [d, n] of days) out[d] = n;
  }
  return Object.fromEntries(Object.entries(out).sort());
}

// ---------- street names ----------------------------------------------------------------------------------------------------

export const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’']/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
// French street words and articles, left out when a City's street name ("RUE DE LA REPUBLIQUE", "BD DE CHARONNE") is matched to
// an OSM name ("Rue de la République", "Boulevard de Charonne")
const GENERIC = new Set(['RUE', 'AVENUE', 'AV', 'BOULEVARD', 'BD', 'PLACE', 'PL', 'QUAI', 'QU', 'IMPASSE', 'IMP', 'ALLEE', 'ALL', 'CHEMIN', 'CHE',
  'ROUTE', 'RTE', 'COURS', 'CRS', 'PASSAGE', 'PAS', 'SQUARE', 'SQ', 'VILLA', 'VLA', 'CITE', 'CITÉ', 'COUR', 'PORT', 'PONT', 'ROND', 'POINT', 'PARVIS',
  'PROMENADE', 'PROM', 'SENTIER', 'SEN', 'VOIE', 'HAMEAU', 'HAM', 'CARREFOUR', 'CAR', 'RUELLE', 'RLE', 'ESPLANADE', 'ESP', 'GALERIE', 'GAL',
  'PORTE', 'FAUBOURG', 'FG', 'MAIL', 'PLACETTE', 'TERRASSE', 'DE', 'DU', 'DES', 'LA', 'LE', 'LES', 'L', 'D', 'ET', 'AU', 'AUX', 'SAINT', 'SAINTE', 'ST', 'STE']);
export const nameKey = (s) => plain(s).split(' ').filter((w) => w && !GENERIC.has(w)).join(' ');
/** Whether two name keys are one street ("PAIX" and "PAIX", "GENERAL LECLERC" and "LECLERC"). */
export const sameStreet = (a, b) => !!a && !!b && (a === b || a.endsWith(' ' + b) || b.endsWith(' ' + a) || a.startsWith(b + ' ') || b.startsWith(a + ' '));

// ---------- geometry: metres around a city's centre ---------------------------------------------------------------------------

export function projector(lat0, lon0) {
  const KX = Math.cos(lat0 * Math.PI / 180) * 111320, KY = 111050;
  return ([lon, lat]) => [(lon - lon0) * KX, (lat - lat0) * KY];
}
export const lenOf = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The compass word for side L or R of a line, looking from its first point to its last. */
export function compass(xy, c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/** A line ([lng, lat] points) cut into pieces of about `step` m: [{ from, to, len }] in metres, the ends as [lng, lat]. */
export function piecesOf(xy, coords, step = 10) {
  const out = [];
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i], [ax, ay] = xy(a), [bx, by] = xy(b), d = Math.hypot(bx - ax, by - ay);
    if (!d) continue;
    const n = Math.max(1, Math.round(d / step));
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, at = (t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      out.push({ from: at(t0), to: at(t1), len: d / n });
    }
  }
  return out;
}
// point in polygon ([lng, lat] rings)
export function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** A GeoJSON Polygon or MultiPolygon → [[outer, ...holes], ...]. */
export const polysOf = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
export const inPolys = (pt, polys) => polys.some(([outer, ...holes]) => inRing(pt, outer) && !holes.some((h) => inRing(pt, h)));

// ---------- blocks and pieces -------------------------------------------------------------------------------------------------

/** The cross streets at a block's two ends: the other named roads through each end node (not the block's own street). */
export function crossNames(blocks) {
  const at = new Map();
  for (const b of blocks) for (const n of b.ends) { if (!at.has(n)) at.set(n, []); at.get(n).push(b); }
  const pick = (b, n) => [...new Set((at.get(n) || []).filter((o) => o !== b && o.name && nameKey(o.name) !== nameKey(b.name)).map((o) => o.name))].sort()[0] || '';
  return new Map(blocks.map((b) => [b, [pick(b, b.ends[0]), pick(b, b.ends[1])]]));
}
/**
 * A grid of the blocks' segments for nearest-line lookups, and `near(m, dir, key, opts)`: the block whose line lies nearest the
 * point `m` (metres), within `maxD` m for one of the street `key` (or any street when `key` is empty), `maxOther` m for another
 * street, and, when `dir` (a unit vector) is given, running within acos(cosMin) of it. → { b, d, off (+ left, - right looking
 * along the block), along (0 to 1 where it meets the line), named } or null.
 */
export function blockIndex(xy, blocks, CELL = 50) {
  const cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy); b.key = nameKey(b.name); b.len = lenOf(p);
    let run = 0;
    for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i], seg = Math.hypot(x2 - x1, y2 - y1);
      for (let cx = cell(Math.min(x1, x2)) - 1; cx <= cell(Math.max(x1, x2)) + 1; cx++)
        for (let cy = cell(Math.min(y1, y2)) - 1; cy <= cell(Math.max(y1, y2)) + 1; cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, b, run, seg]);
        }
      run += seg;
    }
  }
  function near(m, dir, key, { maxD = 25, maxOther = 10, cosMin = 0.85 } = {}) {
    let best = null;
    for (const [x1, y1, x2, y2, b, run, seg] of grid.get(cell(m[0]) + ',' + cell(m[1])) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      if (dir && Math.abs((dx * dir[0] + dy * dir[1]) / Math.sqrt(l2)) < cosMin) continue;
      const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
      const named = !key || sameStreet(b.key, key);
      if (d > (named ? maxD : maxOther)) continue;
      const score = d + (named ? 0 : 100);
      if (!best || score < best.score) best = { score, b, d, named, off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d, along: b.len ? (run + s * seg) / b.len : 0 };
    }
    return best;
  }
  return { near };
}

// ---------- the paid card's rate ----------------------------------------------------------------------------------------------

const euro = (v) => '€' + v.toFixed(2);
/**
 * A City's tariff grid by duration, [[minutes, total euros], ...] (Strasbourg's "1h = 3.5€ / 2h = 8€ / … / 3h = 17€"), → the
 * paid card's entry: the rate an hour as a span, from the first hour's price to the dearest hour's (each whole hour's price is
 * the grid's total at its end less the total at its start; a grid that ends on part of an hour, Strasbourg's 1h30, adds that part's
 * rate), and the longest stay. A grid that varies by the hour can't be one rate: the card says where it starts and how high an hour
 * goes.
 */
export function gridEntry(grid, zone) {
  const at = new Map(grid.map(([m, e]) => [m, e]));
  const max = Math.max(...grid.map(([m]) => m)), hours = [], rest = max % 60;
  for (let h = 60, prev = 0; h <= max; h += 60) {
    if (!at.has(h)) throw new Error(`tariff grid: no price for ${h / 60} h (${JSON.stringify(grid)})`);
    hours.push(at.get(h) - prev); prev = at.get(h);
  }
  if (rest && hours.length) hours.push((at.get(max) - at.get(max - rest)) * 60 / rest);
  const top = Math.max(...hours);
  return { rate: top > hours[0] + 1e-9 ? [euro(hours[0]), euro(top)] : euro(hours[0]), max, zone };
}
/** A rate by the slice (Rennes's "0,20 € par tranche de 5 minutes"), as euros an hour. */
export const perHour = (euros, minutes) => Math.round((euros * 60 / minutes) * 100) / 100;

// ---------- fetching ----------------------------------------------------------------------------------------------------------

export function cacheIn(dir, log) {
  return async function cached(name, fetcher, refresh) {
    const f = dir + name;
    if (!refresh && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
    log('fetching', name, '…');
    const v = await fetcher();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(f, v);
    return v;
  };
}
export async function fetchRetry(url, opts = {}, { tries = 5, log = () => {} } = {}) {
  for (let i = 0, wait = 5e3; ; i++, wait *= 2) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (r.ok) return r;
      if (i >= tries - 1) throw new Error(`${url}: HTTP ${r.status}`);
      log(`HTTP ${r.status}, again in ${wait / 1000} s`);
    } catch (e) { if (i >= tries - 1) throw e; log(`${e.message}, again in ${wait / 1000} s`); }
    await new Promise((res) => setTimeout(res, wait));
  }
}
// public Overpass instances, tried in turn (overpass-api.de refuses some addresses: camden.md)
export const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'];
const ROADS = 'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian';
export const roadsQuery = (box) => `[out:json][timeout:240];way["highway"~"^(${ROADS})$"](${box});out body geom;`;
/** The roads in a box (south,west,north,east) from the first Overpass instance that answers with ways. */
export async function overpass(box, log) {
  for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: roadsQuery(box) }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no ways`);
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  throw new Error('no Overpass instance answered');
}
