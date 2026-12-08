#!/usr/bin/env node
// Sherbrooke, Quebec for CURB (built 2026-12-08, by docs/multi-city/city-build.md). Writes data/sherbrooke/ from the Ville de
// Sherbrooke's open data (donneesouvertes-sherbrooke.opendata.arcgis.com, ArcGIS feature services, all CC BY 4.0):
//
//   1. Segments de rue (SegmentRue): every street segment with its id (the block id), name, type, class and house numbers on
//      each side ("selon le sens de numérisation": left and right of the way it was drawn).
//   2. Priorités de déneigement des rues (PrioriteDeneigement): the snow clearing network by priority (1, 2, 3, or MTQ), for the
//      cross check in report.json.
//   3. Adresses (Adresse): address points (house number, street, point; no names of people), to check the sides' numbers.
//   4. Arrondissements (Arrondissement): a block's borough.
//
// The rule (Règlement no 1300, articles 5.2.25, 5.2.26 and 5.2.244): from November 15 to March 31, no parking on a public
// street from midnight to 7 AM, every night, except on the nights the City lifts the ban ("levée d'interdiction"), each by a
// notice on its site published by 4 PM. The City reads its own state as JSON (STATE_API: lifted, in effect, or pending until
// about 4 PM). It follows CURB's switch (data/sherbrooke/winter.json, scripts/cities/winter.mjs): city.json `winter.declared`,
// both sides. The City's default is the ban, so the switch reads it the other way round from Calgary's: see
// docs/multi-city/sherbrooke.md.
//
// Run: node scripts/cities/sherbrooke.mjs [--refresh]   (Node 18+; inputs cached in private/cache/sherbrooke/, about 30 MB)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readState } from '../../lib/winter-sources.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/sherbrooke/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/sherbrooke/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[sherbrooke]', ...a);

export const LICENCE = 'CC BY 4.0';
const HUB = 'https://donneesouvertes-sherbrooke.opendata.arcgis.com/datasets/';
const FS = 'https://services3.arcgis.com/qsNXG7LzoUbR4c1C/arcgis/rest/services/';
const RANGE = ['NUMEROCIVIQUEORIGINEGAUCHE', 'NUMEROCIVIQUEDESTINATIONGAUCHE', 'NUMEROCIVIQUEORIGINEDROITE', 'NUMEROCIVIQUEDESTINATIONDROITE'];
export const INPUTS = {
  segments: { service: 'SegmentRue', file: 'segments.json', what: 'Segments de rue', page: HUB + '180087a8154f410c9ce53491f6b550c1',
    fields: ['ID', 'TOPONYMIE', 'TYPERUE', 'TYPESEGMENTRUE', 'TYPESENSUNIQUE', ...RANGE] },
  priorities: { service: 'PrioriteDeneigement', file: 'priorites.json', what: 'Priorités de déneigement des rues', page: HUB + 'e9c27b258daa46818b2c532bc668ed9f',
    fields: ['ID', 'PRIORITE'] },
  addresses: { service: 'Adresse', file: 'adresses.json', what: 'Adresses', page: HUB + 'd03eeb91762a41259eb8b959635c7437', fields: ['NO_CIVIQUE', 'RUE'] },
  boroughs: { service: 'Arrondissement', file: 'arrondissements.json', what: 'Arrondissements', page: HUB + 'b9dead8be4ea41f695ce5f82f0d5e93e', fields: ['NOM'] },
};
export const PAGE = 'https://www.sherbrooke.ca/fr/services-a-la-population/stationnement/stationnement-hivernal-de-nuit';
export const HISTORY = PAGE + '/historique-stationnement-hivernal-de-nuit';
// The state the City's own page widget reads (its "night-parking-widget"): {"success":true,"response":{"date":"2026-12-09T05:00:00Z",
// "state":2}}, `date` the morning (midnight local) the night ends on, `state` 0 lifted, 1 in effect, 2 pending.
export const STATE_API = 'https://www.sherbrooke.ca/api/content/get-night-parking-state';
export const BYLAW = 'https://contenu.maruche.ca/Fichiers/3337a882-4a53-e611-80ea-00155d09650f/Sites/333dd3d3-915d-e611-80ea-00155d09650f/Documents/Reglements%20municipaux/reglement-1300-texte.pdf';

// ---------- facts (checked 2026-12-08; sources in city.json and docs/multi-city/sherbrooke.md) ----------------------------

// Article 5.2.25: "Il est défendu de stationner un véhicule sur un chemin public de la Ville pendant la période de neige, soit du
// 15 novembre au 31 mars, de 0 h à 7 h". The nights are listed by their morning's date (the City's own history: "La date du
// 15 novembre fait référence à la nuit du 14 novembre au 15 novembre"), in two lists of under 96.
export const WINTER = { from: '2026-11-15', to: '2027-03-31', start: 0, end: 7, declared: true };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays (no holiday exception), 2 = towable (article 5.2.16; "Votre voiture
// est remorquée?"), 4 = applies only while the switch is on, 8 = closes both sides.
export const FLAGS = 15;
export const STATES = { 0: 'lifted', 1: 'in effect', 2: 'pending' };
// What the bylaw's "chemin public" leaves out of the map: highways and their ramps, private roads, entrances, lanes, unnamed
// pieces.
export const NOT_CURB_CLASS = new Set(['Autoroute', 'Chemin privé']);
export const NOT_CURB_TYPE = new Set(['Autoroute', 'Entrée', 'Sortie', 'Bretelle', 'Échangeur', 'Jonction', 'Traverse', 'Ruelle']);
// Article 5.2.25's own list: the streets where parking stays allowed at night (unless temporary signs say otherwise), and on the
// streets of article 5.2.98 (Aberdeen, Ball, Brooks, Gillespie, Gordon, Laurier, Sanborn) for "Q" permit holders only. Kept on
// the map with the rule (the safe reading); the blocks they match are listed in report.json.
export const EXEMPT = [
  ['Aberdeen', 'both', 'Gillespie', 'Laurier'], ['Adélard-Collette', 'both', 'Short', 'Gérin-Lajoie'], ['Ball', 'north', 'Laurier', 'Gillespie'],
  ['Ball', 'south', 'Alexandre', 'Gillespie'], ['Ball', 'south', 'Laurier', '40 m east'], ['Brooks', 'west', 'Ball', 'Aberdeen'],
  ['Brooks', 'east', 'Ball', 'King Ouest'], ['Brooks', 'east', 'Aberdeen', 'to its end, south'], ["de l'Esplanade", 'both', 'King Ouest', 'de la Glacière'],
  ['Gillespie', 'east', 'Ball', 'King Ouest'], ['Gordon', 'both'], ['High', 'west'], ['Island', 'east'], ['LaRocque', 'both', 'Short', 'de Mère-Teresa'],
  ['Laurier', 'both', 'Aberdeen', 'Galt Ouest'], ['Laurier', 'west', 'Ball', '30 m south'], ['Laurier', 'west', 'facing 189 Laurier', 'Aberdeen'],
  ['de la Magog', 'west', 'George', 'du Général-De Montcalm'], ['Olivier', 'south'], ['Sanborn', 'both'], ['Winter', 'east'],
];

export const CITY = { id: 'sherbrooke', name: 'Sherbrooke', region: 'Quebec', tz: 'America/Toronto',
  center: [45.4010, -71.8924], zoom: 15 };   // downtown: rue King Ouest, rue Wellington and the blocks around them
// Quebec's statutory holidays (CNESST, the list data/montreal/city.json carries). The ban has no holiday exception (flag 1);
// listed for the time core.
export const HOLIDAYS_URL = 'https://www.cnesst.gouv.qc.ca/fr/conditions-travail/conges/jours-feries-chomes-payes';
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-04-03': 'Good Friday', '2026-04-06': 'Easter Monday', '2026-05-18': "National Patriots' Day",
  '2026-06-24': 'Fête nationale du Québec', '2026-07-01': 'Canada Day', '2026-09-07': 'Labour Day', '2026-10-12': 'Thanksgiving',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-03-26': 'Good Friday', '2027-03-29': 'Easter Monday', '2027-05-24': "National Patriots' Day",
  '2027-06-24': 'Fête nationale du Québec', '2027-07-01': 'Canada Day', '2027-09-06': 'Labour Day', '2027-10-11': 'Thanksgiving',
  '2027-12-25': 'Christmas Day',
};

// ---------- the data's words ------------------------------------------------------------------------------------------------

const GENERIC = /^(Rue|Ruelle|Boulevard|Avenue|Chemin|Place|Côte|Croissant|Terrasse|Route|Montée|Impasse|Promenade|Allée|Carré|Rang)\b/;
/** A street as people write it in French, the generic in lower case: "Rue King Ouest" → "rue King Ouest". '' when unnamed. */
export const streetName = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(GENERIC, (g) => g.toLowerCase());
// The address points spell streets in capitals, without accents or hyphens, with short directions ("RUE KING O", "CHEMIN SAINT
// ROCH N"); the segments in full ("Rue King Ouest", "Chemin Saint-Roch Nord"). One key for both.
const DIRS = { OUEST: 'O', EST: 'E', NORD: 'N', SUD: 'S' };
/** The key a street is matched on: "Rue King Ouest" and "RUE KING O" → "RUE KING O". */
export const nameKey = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[-'’.]/g, ' ')
  .replace(/\s+/g, ' ').trim().split(' ').map((w) => DIRS[w] || w).join(' ');

/** Why a segment is not a curb the ban covers, or null when it is. */
export function leftOutWhy(p) {
  if (!streetName(p.TOPONYMIE)) return 'unnamed';
  if (p.TYPESEGMENTRUE === 'Chemin privé') return 'private';
  if (NOT_CURB_CLASS.has(p.TYPESEGMENTRUE) || NOT_CURB_TYPE.has(p.TYPERUE)) return p.TYPERUE === 'Ruelle' ? 'lane' : p.TYPERUE === 'Entrée' ? 'entrance' : 'highway or ramp';
  return null;
}

// The City's state for a night (STATE_API's answer): the reader the night parking refresh uses too (lib/winter-sources.js)
export { readState };

// The page's HTML writes accents as entities ("Lev&eacute;e", "d&eacute;cembre")
const ENT = { nbsp: ' ', amp: '&', rsquo: '’', lsquo: '‘', quot: '"', apos: "'", laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', ecirc: 'ê',
  Eacute: 'É', agrave: 'à', acirc: 'â', ccedil: 'ç', icirc: 'î', iuml: 'ï', ocirc: 'ô', ucirc: 'û', ugrave: 'ù' };
export const entities = (s) => String(s).replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] != null ? ENT[e] : m));
const MOIS = { janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12, decembre: 12 };
/** The City's history of past nights (HISTORY: "8 décembre 2026 Levée", "27 novembre 2026 En vigueur"), from the page's
 *  content: { "2026-12-08": 'lifted', ... }. */
export function readHistory(text) {
  const t = entities(String(text).replace(/<[^>]+>/g, ' ')).replace(/ /g, ' ').replace(/\s+/g, ' ');
  const out = {};
  const re = /\b(\d{1,2})\s?(?:er)? (janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre) (\d{4}) (Levée|En vigueur)\b/gi;
  let m;
  while ((m = re.exec(t))) {
    const iso = `${m[3]}-${String(MOIS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    // a date that doesn't exist (the 2025-26 table lists "29 février 2026") is left out
    if (new Date(iso + 'T12:00:00Z').toISOString().slice(0, 10) !== iso) continue;
    if (!(iso in out)) out[iso] = /^lev/i.test(m[4]) ? 'lifted' : 'in effect';
  }
  return out;
}
/** A page's content from its embedded cache (sherbrooke.ca is an Angular app: window['TRANSFER_CACHE'] = {...}). */
export function pageContent(html, lang = 'fr') {
  const s = String(html), i = s.indexOf("window['TRANSFER_CACHE']");
  if (i < 0) return null;
  const j = s.indexOf('=', i) + 1;
  try {
    let depth = 0, k = s.indexOf('{', j);
    const start = k;
    for (; k < s.length; k++) { const ch = s[k]; if (ch === '"') { for (k++; k < s.length && s[k] !== '"'; k++) if (s[k] === '\\') k++; } else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) break; }
    const d = JSON.parse(s.slice(start, k + 1)), sel = d.value && d.value.selected;
    return sel && sel.content ? sel.content[lang] || null : null;
  } catch { return null; }
}

// ---------- geometry (metres around Sherbrooke) -----------------------------------------------------------------------------

const LAT0 = 45.4, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lo, la]) => [lo * KX, la * KY];
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
export const lineLength = (c) => { let l = 0; for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]); return l; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The side of a street looking from its first point to its last: its compass name ("North", "Southeast"). */
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/** Which side of a line (first point to last) a point is on, by the nearest piece: { side: 'L'|'R', d } or null when it is
 *  farther than `max` metres or past either end by more than `slack`. */
export function sideOf(c, p, max = 50, slack = 5) {
  const q = xy(p);
  let best = null;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const l = Math.sqrt(l2), t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2, tc = Math.max(0, Math.min(1, t));
    const d = Math.hypot(q[0] - a[0] - tc * dx, q[1] - a[1] - tc * dy);
    const past = (i === 1 && t < 0 ? -t * l : 0) + (i === c.length - 1 && t > 1 ? (t - 1) * l : 0);
    if (!best || d < best.d) best = { d, cross: dx * (q[1] - a[1]) - dy * (q[0] - a[0]), past };
  }
  if (!best || best.d > max || best.past > slack || !best.cross) return null;
  return { side: best.cross > 0 ? 'L' : 'R', d: best.d };
}
export function inRing(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function midpoint(c) {
  let half = lineLength(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const d = dist(c[i - 1], c[i]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t]; }
    half -= d;
  }
  return c[c.length - 1];
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r6p = ([lo, la]) => [r6(lo), r6(la)];
export function simplify(c, tol = 0.25) {
  if (c.length <= 2) return c.map(r6p);
  const keep = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const a = xy(keep[keep.length - 1]), b = xy(c[i]), z = xy(c[i + 1]), dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy);
    if (!l || Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l > tol) keep.push(c[i]);
  }
  keep.push(c[c.length - 1]);
  return keep.map(r6p);
}
/** A segment's line: a LineString, or a MultiLineString's parts joined end to end in their order (the City splits a line at
 *  some vertices); null when the parts don't meet (reported). */
export function oneLine(g) {
  if (!g) return null;
  if (g.type === 'LineString') return g.coordinates.length >= 2 ? g.coordinates : null;
  if (g.type !== 'MultiLineString') return null;
  const parts = g.coordinates.filter((p) => p.length >= 2);
  if (!parts.length) return null;
  let line = parts[0].slice();
  for (const p of parts.slice(1)) {
    if (dist(p[0], line[line.length - 1]) < 0.5) line = line.concat(p.slice(1));
    else if (dist(p[p.length - 1], line[line.length - 1]) < 0.5) line = line.concat(p.slice().reverse().slice(1));
    else return null;
  }
  return line;
}

// ---------- blocks ----------------------------------------------------------------------------------------------------------

const nodeKey = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
/** One block between intersections: segments of the same street joined where only the two of them meet. Each piece keeps
 *  whether it runs against the block (`rev`), for its house numbers' sides. The block keeps its first segment's id and, when
 *  it is one segment, its direction. */
export function joinBlocks(kept, all) {
  const at = new Map();
  for (const s of all) for (const p of [s.c[0], s.c[s.c.length - 1]]) { const k = nodeKey(p); let l = at.get(k); if (!l) at.set(k, l = []); l.push(s.id); }
  const byId = new Map(kept.map((s) => [s.id, s]));
  const next = (s, k) => {
    const here = (at.get(k) || []).filter((id) => id !== s.id);
    if (here.length !== 1) return null;
    const x = byId.get(here[0]);
    return x && x.name === s.name && nodeKey(x.c[0]) !== nodeKey(x.c[x.c.length - 1]) ? x : null;
  };
  const used = new Set(), out = [];
  for (const s of kept) {
    if (used.has(s.id)) continue;
    let first = s, k = nodeKey(s.c[0]);
    for (let p = next(first, k), guard = 0; p && !used.has(p.id) && p !== s && guard < 200; p = next(first, k), guard++) {
      k = nodeKey(p.c[0]) === k ? nodeKey(p.c[p.c.length - 1]) : nodeKey(p.c[0]);
      first = p;
    }
    const firstRev = nodeKey(first.c[0]) !== k;
    let line = firstRev ? first.c.slice().reverse() : first.c.slice();
    const pieces = [{ s: first, rev: firstRev }];
    used.add(first.id);
    let cur = first;
    for (let n = next(cur, nodeKey(line[line.length - 1])); n && !used.has(n.id); n = next(cur, nodeKey(line[line.length - 1]))) {
      const end = nodeKey(line[line.length - 1]), rev = nodeKey(n.c[0]) !== end;
      line = line.concat((rev ? n.c.slice().reverse() : n.c).slice(1));
      pieces.push({ s: n, rev }); used.add(n.id); cur = n;
    }
    // a single segment keeps the City's direction (its left and right are the data's gauche and droite)
    if (pieces.length === 1) { line = first.c; pieces[0].rev = false; }
    out.push({ ...first, ids: pieces.map((p) => p.s.id), pieces, c: line });
  }
  return out;
}

/** A block's house numbers from the City's ranges, by side: { n: [lo, hi], o: 'L'|'R' (odd side), clean }. The ranges are
 *  "selon le sens de numérisation": gauche is the segment's left, so a piece drawn against the block swaps them. */
export function blockNumbers(pieces) {
  const side = { L: [], R: [] };
  for (const { s, rev } of pieces) {
    const g = [s.p.NUMEROCIVIQUEORIGINEGAUCHE, s.p.NUMEROCIVIQUEDESTINATIONGAUCHE].filter((x) => x > 0);
    const d = [s.p.NUMEROCIVIQUEORIGINEDROITE, s.p.NUMEROCIVIQUEDESTINATIONDROITE].filter((x) => x > 0);
    side[rev ? 'R' : 'L'].push(...g); side[rev ? 'L' : 'R'].push(...d);
  }
  const all = [...side.L, ...side.R];
  if (!all.length) return null;
  const odd = (l) => (l.length ? l.filter((x) => x % 2).length / l.length : null);
  const oL = odd(side.L), oR = odd(side.R);
  let o = null;
  if (oL === 1 && (oR === null || oR === 0)) o = 'L';
  else if (oR === 1 && (oL === null || oL === 0)) o = 'R';
  else if (oL === 0 && oR === null) o = 'R';
  else if (oR === 0 && oL === null) o = 'L';
  return { n: [Math.min(...all), Math.max(...all)], ...(o ? { o } : {}), clean: o != null };
}

const RANK = { Autoroute: 4, 'Artère': 3, Collectrice: 2, Locale: 1 };
/** Cross streets: at each end of a block, the other named street meeting there (following the block's own street through
 *  its own pieces, breadth first, up to six segments out). */
export function crossNames(segs) {
  const nodes = new Map();
  for (const s of segs) for (const p of [s.c[0], s.c[s.c.length - 1]]) { const k = nodeKey(p); let l = nodes.get(k); if (!l) nodes.set(k, l = []); l.push(s); }
  return function crossAt(b, end) {
    // breadth first along the block's own street (its pieces at a fork or a roundabout), up to six segments out
    const mine = new Set(b.ids || [b.id]), key = nameKey(b.name), seen = new Set(mine);
    let frontier = [{ seg: b, at: end ? b.c[b.c.length - 1] : b.c[0] }];
    for (let hop = 0; hop < 6 && frontier.length; hop++) {
      const found = [], next = [];
      for (const { seg, at } of frontier) {
        const here = (nodes.get(nodeKey(at)) || []).filter((x) => x !== seg && !mine.has(x.id));
        found.push(...here.filter((x) => x.name && nameKey(x.name) !== key));
        for (const x of here) if (nameKey(x.name) === key && !seen.has(x.id)) {
          seen.add(x.id);
          next.push({ seg: x, at: nodeKey(x.c[0]) === nodeKey(at) ? x.c[x.c.length - 1] : x.c[0] });
        }
      }
      if (found.length) return found.sort((x, y) => (RANK[y.cls] || 0) - (RANK[x.cls] || 0) || x.name.localeCompare(y.name, 'fr'))[0].name;
      frontier = next;
    }
    return null;
  };
}

/** How much of each block lies along the City's snow clearing priority lines (within 8 m, running the same way), and the
 *  priority it lies along most: Map(block id → { frac, priority }). */
export function priorityOf(blocks, lines) {
  const CELL = 30, TOL = 8, COS = Math.cos(30 * Math.PI / 180), grid = new Map();
  for (const ln of lines) {
    const p = ln.c.map(xy);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!len) continue;
      const piece = { a, len, ux: (b[0] - a[0]) / len, uy: (b[1] - a[1]) / len, pr: ln.pr };
      for (let x = Math.floor((Math.min(a[0], b[0]) - TOL) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + TOL) / CELL); x++)
        for (let y = Math.floor((Math.min(a[1], b[1]) - TOL) / CELL); y <= Math.floor((Math.max(a[1], b[1]) + TOL) / CELL); y++) {
          const k = x + ',' + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(piece);
        }
    }
  }
  const out = new Map();
  for (const b of blocks) {
    const p = b.c.map(xy), by = {};
    let len = 0, near = 0;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], e = p[i], l = Math.hypot(e[0] - a[0], e[1] - a[1]);
      if (!l) continue;
      const ux = (e[0] - a[0]) / l, uy = (e[1] - a[1]) / l, n = Math.max(1, Math.ceil(l / 5)), w = l / n;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * w, q = [a[0] + ux * t, a[1] + uy * t];
        let best = null, bd = TOL;
        for (const s of grid.get(Math.floor(q[0] / CELL) + ',' + Math.floor(q[1] / CELL)) || []) {
          if (Math.abs(s.ux * ux + s.uy * uy) < COS) continue;
          const tt = Math.max(0, Math.min(s.len, (q[0] - s.a[0]) * s.ux + (q[1] - s.a[1]) * s.uy)), d = Math.hypot(q[0] - s.a[0] - tt * s.ux, q[1] - s.a[1] - tt * s.uy);
          if (d <= bd) { bd = d; best = s; }
        }
        if (best) { near += w; by[best.pr] = (by[best.pr] || 0) + w; }
      }
      len += l;
    }
    const top = Object.entries(by).sort((x, y) => y[1] - x[1])[0];
    out.set(b.id, { frac: len ? near / len : 0, priority: top ? top[0] : null });
  }
  return out;
}

/** The blocks article 5.2.25's list names: [{ entry, c, sides }], each entry's street with its limits (both cross streets at the
 *  block's ends on the path between them), or the whole street. For the report only. */
export function exemptBlocks(out) {
  const found = [];
  const k = (s) => nameKey(s).replace(/^(RUE|CHEMIN|BOULEVARD|AVENUE) /, '');
  const meets = (b, x) => b.l.split(' - ').some((y) => k(y) === k(x));
  const ends = (b) => [b.g[0], b.g[b.g.length - 1]].map(nodeKey);
  const touch = (a, b) => { const ea = ends(a); return ends(b).some((x) => ea.includes(x)); };
  for (const e of EXEMPT) {
    const [street, side, from, to] = e, mine = out.filter((b) => k(b.s) === k(street));
    let hit = mine;
    if (from) {
      const fromOk = !/ m |facing/.test(from), toOk = !!to && !/ m |end|facing/.test(to);
      const starts = mine.filter((b) => (fromOk ? meets(b, from) : toOk && meets(b, to)));
      hit = starts;   // a limit in metres or "to its end": the block at the named cross street
      if (fromOk && toOk) {
        // the shortest run of the street's blocks from one meeting `from` to one meeting `to`
        let best = null;
        for (const s0 of starts) {
          const prev = new Map([[s0, null]]), queue = [s0];
          while (queue.length) {
            const cur = queue.shift();
            if (meets(cur, to)) { const path = []; for (let x = cur; x; x = prev.get(x)) path.unshift(x); if (!best || path.length < best.length) best = path; break; }
            for (const b of mine) if (!prev.has(b) && touch(cur, b)) { prev.set(b, cur); queue.push(b); }
          }
        }
        hit = best || [];
      }
    }
    const want = side === 'both' ? null : side.toLowerCase();
    const named = (label) => !want || label.toLowerCase() === want || label.toLowerCase().startsWith(want) || label.toLowerCase().endsWith(want);
    for (const b of hit) found.push({ entry: e.filter(Boolean).join(', '), c: b.c, s: b.s, l: b.l,
      sides: b.d.filter(([, label]) => named(label)).map(([sd, label]) => `${sd} ${label}`) });
  }
  return found;
}

/** The season's nights by their morning's date, in two lists of under 96: { nuits1, nuits2 }. */
export function nightDates(from = WINTER.from, to = WINTER.to) {
  const all = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
  const n = Math.ceil(all.length / 95), size = Math.ceil(all.length / n), out = {};
  for (let i = 0; i < n; i++) out['nuits' + (i + 1)] = all.slice(i * size, (i + 1) * size);
  return out;
}
export const nightRules = (lists = Object.keys(nightDates())) => lists.map((k) => [-1, WINTER.start, WINTER.end, 0, 0, FLAGS, k]);

// city.json winter.nightly (docs/multi-city/city-build.md): the ban on by default (article 5.2.25), lifted night by night by a
// notice by 4 PM (article 5.2.26); the plate's words from the City's English page ("the overnight street parking ban is
// maintained", "As early as 4 p.m., every day")
export const NIGHTLY = { default: 'on', decides: 16,
  call: 'As early as 4 PM every day, the City posts whether the ban is lifted for the coming night.',
  why: 'The overnight street parking ban is maintained tonight.',
  lifted: 'The City lifted the ban for tonight. A lifted ban does not apply where signs forbid parking.' };
export const NIGHTLY_FR = {
  call: 'Dès 16 h, chaque jour, la Ville indique si une levée de l\'interdiction est en vigueur pour la nuit à venir.',
  why: 'L\'interdiction de stationner de nuit est maintenue cette nuit.',
  lifted: 'La Ville a levé l\'interdiction pour cette nuit. Les levées d\'interdiction ne s\'appliquent pas aux endroits où le stationnement est interdit par la signalisation.' };

// city.json's words, written from the City's own French (words_fr) first
export const WORDS_FR = {
  what: 'stationnement de nuit',
  tagline: 'l\'interdiction de stationner de nuit dans chaque rue',
  alerts: 'Les alertes suivent l\'heure de Sherbrooke : une rue reçoit une alerte chaque nuit où la Ville maintient l\'interdiction de stationner de nuit, après son avis de 16 h.',
  rule: 'Du 15 novembre au 31 mars, le stationnement de nuit dans les rues est interdit de minuit à 7 h. La Ville peut lever l\'interdiction pour une nuit : l\'avis est publié sur son site au plus tard à 16 h.',
  afterpass: 'Un constat d\'au moins 130 $, et le véhicule peut être remorqué. Sans avis de levée, ne vous stationnez pas dans la rue la nuit. La levée ne vaut pas là où la signalisation interdit le stationnement.',
  dataNotes: 'Les rues viennent des données ouvertes Segments de rue de la Ville (CC BY 4.0) : les deux côtés de chaque chemin public, sans les autoroutes, les bretelles, les entrées et les chemins privés. Quelques rues du centre-ville où le règlement permet le stationnement de nuit sont montrées avec l\'interdiction. La signalisation sur place a toujours raison.',
  winter: { name: 'Interdiction de stationner de nuit', ends: 'l\'interdiction', while: 'l\'interdiction de stationner de nuit est en vigueur', nightly: NIGHTLY_FR },
};
export const WORDS = {
  what: 'overnight parking',
  tagline: 'the overnight parking ban on every street',
  alerts: 'Alerts run on Sherbrooke time: a street gets one alert each night the City keeps the overnight parking ban, after its 4 PM notice.',
  rule: 'From November 15 to March 31, no overnight parking on the street from midnight to 7 AM. The City can lift the ban for a night: it posts the notice on its site by 4 PM.',
  afterpass: 'A ticket of at least $130, and the car can be towed. Without a notice lifting the ban, don\'t park on the street overnight. A lifted ban doesn\'t apply where signs forbid parking.',
  dataNotes: 'Streets come from the City\'s Segments de rue open data (CC BY 4.0): both sides of every public street, leaving out highways, ramps, entrances and private roads. A few downtown streets where the bylaw allows overnight parking are shown with the ban. The posted sign always wins.',
};

// ---------- inputs ----------------------------------------------------------------------------------------------------------

async function getText(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (CURB city build; curb.guide)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
/** Every feature of a layer, as GeoJSON features (the fields asked for), in pages of 2,000. */
async function layer(inp) {
  const out = [];
  for (let off = 0; ; ) {
    const q = new URLSearchParams({ where: '1=1', outFields: inp.fields.join(','), outSR: '4326', orderByFields: 'OBJECTID',
      resultOffset: String(off), resultRecordCount: '2000', f: 'geojson' });
    const j = JSON.parse(await getText(`${FS}${inp.service}/FeatureServer/0/query?${q}`));
    const page = j.features || [];
    out.push(...page);
    log(`  ${inp.service}: ${out.length}`);
    if (!page.length || (page.length < 2000 && !(j.properties && j.properties.exceededTransferLimit))) break;
    off += page.length;
  }
  if (!out.length) throw new Error(`${inp.what}: no features: the City's data changed shape`);
  for (const f of inp.fields) if (!(f in (out[0].properties || {}))) throw new Error(`${inp.what}: no ${f} field: the City's data changed shape`);
  return out;
}
async function cached(name, fetcher) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
async function cachedText(name, url) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const v = await getText(url);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, v);
  return v;
}
const fetchedOn = (name) => new Date(fs.statSync(CACHE + name).mtimeMs).toISOString().slice(0, 10);
/** The layers serve every feature twice (2026-12-08: 15,546 rows, 7,773 ids): once each, by `key`; a repeat that differs
 *  stops the build. */
export function once(features, key) {
  const seen = new Map();
  let repeats = 0;
  for (const f of features) {
    const k = key(f), had = seen.get(k);
    if (had === undefined) { seen.set(k, f); continue; }
    repeats++;
    const strip = (x) => JSON.stringify({ g: x.geometry, p: { ...x.properties, OBJECTID: 0 } });
    if (strip(had) !== strip(f)) throw new Error(`a repeated feature ${k} differs: the City's data changed shape`);
  }
  return { list: [...seen.values()], repeats };
}

// ---------- the build -------------------------------------------------------------------------------------------------------

export async function run() {
  const today = new Date().toISOString().slice(0, 10);
  log('inputs (cached in private/cache/sherbrooke/; --refresh fetches again)');
  const segF = await cached(INPUTS.segments.file, () => layer(INPUTS.segments));
  const priF = await cached(INPUTS.priorities.file, () => layer(INPUTS.priorities));
  const adrF = await cached(INPUTS.addresses.file, () => layer(INPUTS.addresses));
  const borF = await cached(INPUTS.boroughs.file, () => layer(INPUTS.boroughs));
  const pageHtml = await cachedText('stationnement-hivernal-de-nuit.html', PAGE);
  const historyHtml = await cachedText('historique.html', HISTORY);
  const stateJson = await cachedText('night-parking-state.json', STATE_API);

  // ---- the segments: once each, what the ban covers ----
  const segs = once(segF, (f) => String(f.properties.ID));
  const all = [], kept = [], skipped = { unnamed: 0, private: 0, entrance: 0, lane: 0, 'highway or ramp': 0, noLine: 0 };
  for (const f of segs.list) {
    const p = f.properties, c = oneLine(f.geometry);
    if (!c) { skipped.noLine++; continue; }
    const s = { id: String(p.ID), name: streetName(p.TOPONYMIE), cls: p.TYPESEGMENTRUE || '', type: p.TYPERUE || '', p, c };
    const why = leftOutWhy(p);
    if (!['unnamed', 'entrance', 'lane'].includes(why)) all.push(s);   // the streets a cross street can be
    if (why) { skipped[why]++; continue; }
    kept.push(s);
  }
  log(`segments: ${segF.length} rows, ${segs.list.length} once each, ${kept.length} on the map`);
  const blocks = joinBlocks(kept, segs.list.map((f) => ({ id: String(f.properties.ID), c: oneLine(f.geometry) })).filter((s) => s.c));

  // ---- boroughs, cross streets, house numbers ----
  const bor = once(borF, (f) => String(f.properties.NOM));
  const rings = bor.list.flatMap((f) => { const g = f.geometry; const polys = !g ? [] : g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
    return polys.map((poly) => ({ name: String(f.properties.NOM).replace(/^Arrondissement (de |des |du )/, (m, w) => (w === 'des ' ? 'Les ' : '')).trim(), ring: poly[0] })); });
  const hoodOf = (c) => { const m = midpoint(c); const h = rings.find((x) => inRing(x.ring, m)); return h ? h.name : null; };
  const crossAt = crossNames(all);
  const lists = Object.keys(nightDates());
  const nums = new Map(blocks.map((b) => [b.id, blockNumbers(b.pieces)]));
  const out = blocks.map((b) => {
    const h = hoodOf(b.c), cross = [crossAt(b, 0), crossAt(b, 1)].filter(Boolean), n = nums.get(b.id);
    return { c: b.id, s: b.name, l: [...new Set(cross)].join(' - '), ...(h ? { h } : {}), ...(n ? { n: n.n } : {}), ...(n && n.o ? { o: n.o } : {}),
      g: simplify(b.c), d: ['L', 'R'].map((sd) => [sd, compass(b.c, sd), nightRules(lists)]) };
  });
  out.sort((x, y) => x.s.localeCompare(y.s, 'fr', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c, 'en', { numeric: true }));

  // ---- the checks ----
  // 1. the sides' numbers against the address points: each point of the block's street within 50 m, beside it
  const byKey = new Map();
  for (const b of blocks) { const k = nameKey(b.name); let l = byKey.get(k); if (!l) byKey.set(k, l = []); l.push(b); }
  const G = 200, grid = new Map();
  for (const b of blocks) {
    const p = b.c.map(xy), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (let x = Math.floor((Math.min(...xs) - 50) / G); x <= Math.floor((Math.max(...xs) + 50) / G); x++)
      for (let y = Math.floor((Math.min(...ys) - 50) / G); y <= Math.floor((Math.max(...ys) + 50) / G); y++) { const k = x + ',' + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); }
  }
  const parity = { points: adrF.length, placed: 0, onOddSideKnown: 0, agrees: 0, inRange: 0 };
  for (const f of adrF) {
    const num = parseInt(String(f.properties.NO_CIVIQUE || ''), 10), pt = f.geometry && f.geometry.coordinates, key = nameKey(f.properties.RUE);
    if (!(num > 0) || !pt || !byKey.has(key)) continue;
    const q = xy(pt);
    let best = null;
    for (const b of grid.get(Math.floor(q[0] / G) + ',' + Math.floor(q[1] / G)) || []) {
      if (nameKey(b.name) !== key) continue;
      const hit = sideOf(b.c, pt);
      if (hit && (!best || hit.d < best.hit.d)) best = { b, hit };
    }
    if (!best) continue;
    parity.placed++;
    const n = nums.get(best.b.id);
    if (n && n.n && num >= n.n[0] && num <= n.n[1]) parity.inRange++;
    if (n && n.o) { parity.onOddSideKnown++; if ((num % 2 === 1) === (best.hit.side === n.o)) parity.agrees++; }
  }
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  parity.agreesPct = pct(parity.agrees, parity.onOddSideKnown);
  parity.inRangePct = pct(parity.inRange, parity.placed);
  // 2. the City's snow clearing network: how much of each mapped block it covers, and with which priority
  const pri = once(priF, (f) => String(f.properties.ID) + '|' + JSON.stringify(f.geometry));
  const priLines = pri.list.flatMap((f) => { const c = oneLine(f.geometry); return c ? [{ c, pr: String(f.properties.PRIORITE) }] : []; });
  const pr = priorityOf(blocks, priLines), byPr = {};
  let covered = 0;
  for (const b of blocks) { const x = pr.get(b.id); const k = x.frac >= 0.5 ? x.priority : 'none'; byPr[k] = (byPr[k] || 0) + 1; if (x.frac >= 0.5) covered++; }
  const uncovered = blocks.filter((b) => pr.get(b.id).frac < 0.5);
  // 3. the City's own record of the nights, and its state now
  const history = readHistory(pageContent(historyHtml) || historyHtml);
  const season = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 7 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`; };
  const nights = {};
  for (const [iso, st] of Object.entries(history)) { const s = (nights[season(iso)] = nights[season(iso)] || { nights: 0, inEffect: 0, lifted: 0, inEffectDates: [] }); s.nights++; if (st === 'in effect') { s.inEffect++; s.inEffectDates.push(iso); } else s.lifted++; }
  for (const s of Object.values(nights)) s.inEffectDates.sort();
  let state = null;
  try { state = readState(JSON.parse(stateJson)); } catch (e) { state = { error: e.message }; }
  const exempt = exemptBlocks(out);

  // ---- report ----
  const sideCount = out.reduce((n, b) => n + b.d.length, 0);
  const dates = nightDates();
  const sources = [
    { name: INPUTS.segments.what + ' (the block lines and house numbers)', url: INPUTS.segments.page, license: LICENCE, fetched: fetchedOn(INPUTS.segments.file) },
    { name: INPUTS.boroughs.what, url: INPUTS.boroughs.page, license: LICENCE, fetched: fetchedOn(INPUTS.boroughs.file) },
    { name: INPUTS.addresses.what + ' (the house number check in report.json)', url: INPUTS.addresses.page, license: LICENCE, fetched: fetchedOn(INPUTS.addresses.file) },
    { name: INPUTS.priorities.what + ' (the cross check in report.json)', url: INPUTS.priorities.page, license: LICENCE, fetched: fetchedOn(INPUTS.priorities.file) },
    { name: 'Stationnement hivernal de nuit (the rule, the nightly notice)', url: PAGE, license: 'City page', fetched: fetchedOn('stationnement-hivernal-de-nuit.html') },
    { name: 'Historique du stationnement hivernal de nuit (each night, lifted or in effect)', url: HISTORY, license: 'City page', fetched: fetchedOn('historique.html') },
    { name: 'Règlement no 1300, articles 5.2.16, 5.2.25, 5.2.26, 5.2.97 and 5.2.244 (the rule, the lifts, the tow, the fine)', url: BYLAW, license: 'City bylaw', fetched: today },
  ];
  const report = {
    generated: new Date().toISOString(),
    rule: {
      text: 'Article 5.2.25: no parking on a public street of the City from November 15 to March 31, midnight to 7 AM, except the streets its list names (unless temporary signs forbid it). Article 5.2.26: the ban is lifted for a night when a notice is published on the City\'s site, one notice per night, by 4 PM before that night, and only when no more than 5 cm of snow is forecast and no winter maintenance is under way or planned that night; a lift does not allow parking where signs forbid it. Article 5.2.244: a fine of $130 to $1,000. Article 5.2.16: the police may tow at the owner\'s cost. Street parking permit holders too (5.2.97), except Q, X and Y permits where they are valid. Switch: data/sherbrooke/winter.json.',
      season: `${WINTER.from} to ${WINTER.to} (the mornings of the nights; ${lists.length} lists, ${lists.map((k) => dates[k].length).join(' and ')} dates)`,
      rules: nightRules(lists),
      default: 'The ban is the City\'s default: on every night unless lifted. CURB\'s declared switch turns a rule on; for Sherbrooke, "on" is the ban in effect and a lifted night is the exception (see docs/multi-city/sherbrooke.md).',
    },
    state: { api: STATE_API, fetched: fetchedOn('night-parking-state.json'), raw: stateJson.trim().slice(0, 200), ...state },
    nights: { source: HISTORY, bySeason: nights, note: 'From the City\'s history table: each date is the morning the night ends on. Weekend nights are added on Mondays. The table lists "29 février 2026", a date that does not exist (left out).' },
    houseNumbers: { ...parity, blocksWithNumbers: out.filter((b) => b.n).length, oddSideKnown: out.filter((b) => b.o).length,
      note: 'n and o from the City\'s ranges (gauche and droite along the way each segment was drawn). Checked with the address points: each placed beside the nearest block of its street within 50 m; agreesPct = the point\'s parity matches the side the ranges call odd.' },
    snowClearing: { blocksCovered: covered, blocksCoveredPct: pct(covered, blocks.length), byPriority: byPr, repeatsInLayer: pri.repeats,
      notCoveredExamples: uncovered.slice(0, 20).map((b) => ({ c: b.id, s: b.name })),
      note: 'Each mapped block against the City\'s snow clearing priorities layer (its own ids, so by geometry: within 8 m, running the same way, half the block\'s length or more). Priority 1, 2, 3 or MTQ (provincial roads). A block outside it is still a public street the ban covers.' },
    exemptStreets: { found: exempt, entries: EXEMPT.length,
      note: 'Article 5.2.25\'s list of streets where parking stays allowed at night (on the article 5.2.98 streets, for Q permit holders only). Kept on the map with the ban (the safe reading); the blocks matched here, with the side the bylaw names, could carry no rule instead. Limits in metres ("40 m east") and "facing 189 Laurier" are matched to the whole block.' },
    crossCheck: 'Sherbrooke publishes no parking tickets. The checks: the City\'s snow clearing network (snowClearing), the house numbers against the address points (houseNumbers) and the City\'s night by night history (nights).',
    leftOut: skipped,
    layers: { segmentRows: segF.length, segments: segs.list.length, repeats: segs.repeats, onTheMap: kept.length, blocks: blocks.length, joined: blocks.filter((b) => b.ids.length > 1).length },
    output: { blocks: out.length, blockSides: sideCount },
  };

  // ---- write ----
  const body = JSON.stringify({
    _meta: { city: CITY.id, time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: Segments de rue ID (the first segment along the block, which joins segments of the same street where nothing else meets them), s: street, l: cross streets, h: borough, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: block line [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rule = [-1, ${WINTER.start}, ${WINTER.end}, 0, 0, ${FLAGS}, "nuits1"|"nuits2"] (midnight to 7 AM on the mornings of that list in \`dates\`, applied only while data/sherbrooke/winter.json says the ban is in effect); `
        + 'flags 1 = holidays too, 2 = towable, 4 = applies only while the switch is on, 8 = both sides close' },
    dates,
    b: out });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', body);
  report.output.bytes = body.length;
  report.output.gzipBytes = zlib.gzipSync(body).length;
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  let w = 180, so = 90, e = -180, n = -90;
  for (const b of blocks) for (const [lo, la] of b.c) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS,
    holidaysSource: HOLIDAYS_URL, holidayRule: 'all',
    // article 5.2.244: "une amende minimale de 130,00 $ et d'au plus 1 000,00 $"; article 5.2.16: towing at the owner's cost
    fine: '$130', tow: 'sometimes', fineSource: BYLAW,
    agency: 'Ville de Sherbrooke', scheduleUrl: PAGE, portal: 'https://donneesouvertes-sherbrooke.opendata.arcgis.com/',
    // the declared view's words (lib/winter-ui.js DNAME / DEND / DWHILE)
    winter: { from: WINTER.from, to: WINTER.to, start: WINTER.start, end: WINTER.end, declared: true,
      name: 'Night Parking Ban', ends: 'the night parking ban', while: 'the night parking ban is in effect',
      // per night (lib/city.js nightApplies): the ban stands every night unless the City lifts it, read from STATE_API every
      // 15 minutes (api/winter-refresh.js)
      nightly: NIGHTLY },
    words: WORDS, languages: ['fr', 'en'], words_fr: WORDS_FR, sources }, null, 1) + '\n');
  // The City's calls by night (data/sherbrooke/winter.json): written once, then only by scripts/cities/winter.mjs (by hand)
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ nights: {} }, null, 1) + '\n');
  log(`left out: ${JSON.stringify(skipped)}; repeats in the layer: ${segs.repeats}`);
  log(`house numbers on ${report.houseNumbers.blocksWithNumbers} blocks (odd side on ${report.houseNumbers.oddSideKnown}); points agree ${parity.agreesPct}% (${parity.onOddSideKnown})`);
  log(`snow clearing network covers ${report.snowClearing.blocksCoveredPct}% of blocks ${JSON.stringify(byPr)}; exempt list matched ${exempt.length} blocks`);
  log(`state now: ${JSON.stringify(state)}; nights: ${JSON.stringify(Object.fromEntries(Object.entries(nights).map(([k, v]) => [k, `${v.inEffect} in effect of ${v.nights}`])))}`);
  log(`wrote ${out.length} blocks, ${sideCount} sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(report.output.gzipBytes / 1024)} KB gzip)`);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
