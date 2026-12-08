#!/usr/bin/env node
// Trois-Rivières, Quebec for CURB (built 2026-12-08, by docs/multi-city/city-build.md). Writes data/trois-rivieres/ from the
// Ville de Trois-Rivières's open data on Données Québec (all CC BY 4.0):
//
//   1. Stationnement de nuit: the three snow removal zones, A, B and C, as polygons (zone C is the rest of the city).
//   2. Réseau routier: the City's road network, one segment per row with its name (TOPONYMIE), class, owner and line.
//   3. Quartier (nom populaire): a block's neighbourhood.
//
// The rule (Règlement sur la circulation et le stationnement, 2022, c. 100, articles 65 to 70): from November 15 to April
// 15, no parking at the curb of a public street from 1 to 7 AM when the City decrees snow removal or de-icing in the zone.
// The City announces each zone's closure by 5 PM; parking reopens at 7 AM. It follows CURB's switch (data/trois-rivieres/
// winter.json, scripts/cities/winter.mjs), like Calgary's and Winnipeg's: city.json `winter.declared`, both sides. The City
// decides zone by zone; CURB's switch is one per city, so each block carries its zone (`z`) for the per zone switch it
// needs (see docs/multi-city/trois-rivieres.md, the gaps).
//
// Run: node scripts/cities/trois-rivieres.mjs [--refresh]   (Node 18+; inputs cached in private/cache/trois-rivieres/, 6 MB)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { statusPage } from '../../lib/winter-sources.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/trois-rivieres/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/trois-rivieres/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[trois-rivieres]', ...a);

export const LICENCE = 'CC BY 4.0';
export const LICENCE_URL = 'https://www.donneesquebec.ca/licence/#cc-by';
const DQ = 'https://www.donneesquebec.ca/recherche/dataset/';
export const INPUTS = {
  zones: { file: 'stationnement-nuit.json', what: 'Stationnement de nuit', page: DQ + 'stationnement-de-nuit',
    url: DQ + '63037f5c-f592-4538-89b2-8a850e758b97/resource/2fcc9586-1ac7-4501-a310-ad2e7c2bf5c4/download/stationnement-nuit-v3r.json' },
  roads: { file: 'reseau-routier.json', what: 'Réseau routier', page: DQ + 'reseau-routier-v3r',
    url: DQ + '17e9938c-c744-4171-b7bc-53abd7a6d8bc/resource/2365b55b-2d1b-4a53-979e-34b29c701b1b/download/reseau-routier-v3r.json' },
  hoods: { file: 'quartiers.json', what: 'Quartier (nom populaire)', page: DQ + 'quartier-nom-populaire-v3r',
    url: DQ + 'a7383b8a-4ebf-4e2d-ac31-2c9fa3050f06/resource/7a144527-1c93-4e01-949b-4b78fe4d4288/download/quartier-nom-populaire-v3r.json' },
};
export const PAGE = 'https://www.v3r.net/stationnementdenuit';
export const BYLAW = 'https://www.v3r.net/wp-content/uploads/2024/11/2022-ch-100-Reglement-sur-la-circulation-et-le-stationnement-2026-05-21.pdf';
// The zone status map the City's page embeds (an ArcGIS dashboard): a Check Point firewall page (HTTP 403) from here on
// 2026-11-30 and 2026-12-08, so it was not read.
export const DASHBOARD = 'https://geo.v3r.net/portal/apps/dashboards/ab6112f83e2f470295702dc1bd7d28b7';
export const ALERTS = 'https://alerte.v3r.net/';

// ---------- facts (checked 2026-12-08; sources in city.json and docs/multi-city/trois-rivieres.md) -------------------------

// Article 65: "interdit du 15 novembre au 15 avril, de 1 h à 7 h inclusivement, sauf lorsque des travaux de déneigement ou
// de déglaçage n'ont pas été décrétés ... dans la zone concernée". The nights are listed by their morning's date, November 15
// to April 15, in two lists of under 96 dates (a saved alert keeps 96 dates a rule: api/_spot.js).
export const WINTER = { from: '2026-11-15', to: '2027-04-15', start: 1, end: 7, declared: true };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays (no holiday exception), 2 = towable ("pourront être déplacés ou
// remorqués"), 4 = applies only while the switch is on (a zone closed for the night), 8 = closes both sides.
export const FLAGS = 15;
export const ZONES = ['A', 'B', 'C'];
// What the bylaw's "bordure d'une voie publique" leaves out of the map: lanes, highways and their structures, private roads,
// unnamed pieces.
export const NOT_CURB_CLASS = new Set(['Autoroute', 'Ruelle']);
export const NOT_CURB_TYPE = new Set(['Autoroute', 'Ruelle', 'Tunnel', 'Viaduc', 'Pont']);
// Article 65, 3°: parking stays allowed on the part of rues Houssart and du Charretier the bylaw's annex XIV draws (41.5 m of
// rue Houssart and 63 m of rue du Charretier at their corner). Too short to place from a drawing: kept on the map, listed in
// the report.
export const EXEMPT_STREETS = ['rue Houssart', 'rue du Charretier'];

export const CITY = { id: 'trois-rivieres', name: 'Trois-Rivières', region: 'Quebec', tz: 'America/Toronto',
  center: [46.3445, -72.5440], zoom: 15 };   // the centre-ville, rue des Forges and the blocks around it (zone A)
// Quebec's statutory holidays (CNESST, the list data/montreal/city.json carries). The rule has no holiday exception (flag
// 1); listed for the time core.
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

/** A zone polygon's name, "Zone A" → "A". Throws on anything else: the City's data changed shape. */
export function zoneLetter(s) {
  const m = /^\s*Zone\s+([A-Z])\s*$/i.exec(String(s || ''));
  if (!m || !ZONES.includes(m[1].toUpperCase())) throw new Error(`zones: unknown zone "${s}": the City's data changed shape`);
  return m[1].toUpperCase();
}
// The street's generic in lower case, as the City writes most of them ("rue de Châteaudun"); a few rows say "Rue" or "Ruelle"
const GENERIC = /^(Rue|Ruelle|Boulevard|Avenue|Chemin|Place|Côte|Rang|Carré|Terrasse|Route|Montée|Voie|Promenade|Allée|Rond-point|Impasse)\b/;
/** A street as the City writes it: "rue de Châteaudun", "boulevard des Forges". '' when unnamed. */
export const streetName = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(GENERIC, (g) => g.toLowerCase());
/** The key a street is matched on: no accents, capitals, no punctuation. */
export const nameKey = (s) => streetName(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[-'’.]/g, ' ').replace(/\s+/g, ' ').trim();

/** Why a road segment is not a curb the rule covers, or null when it is. */
export function leftOutWhy(p) {
  if (!streetName(p.TOPONYMIE)) return 'unnamed';
  if (p.PROPRIETAIRE === 'Privé') return 'private';
  // a lane by its class, its type or its name (one "ruelle" is classed as a local street)
  if (p.CLASSEURBANISME === 'Ruelle' || p.TYPERUE === 'Ruelle' || /^ruelle\b/i.test(streetName(p.TOPONYMIE))) return 'lane';
  if (NOT_CURB_CLASS.has(p.CLASSEURBANISME) || NOT_CURB_TYPE.has(p.TYPERUE)) return 'highway, tunnel or bridge';
  return null;
}

// The "Dernières fermetures" box on the City's page: the reader the night parking refresh uses too (lib/winter-sources.js)
export { statusPage };

// ---------- geometry (metres around Trois-Rivières) -------------------------------------------------------------------------

const LAT0 = 46.35, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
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
export function inRing(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Metres from a point to a zone's nearest edge (its ring in metres, `m`, worked out once). */
function toRing(zone, p) {
  const q = xy(p), ring = zone.m || (zone.m = zone.ring.map(xy));
  let best = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
    const d = Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
    if (d < best) best = d;
  }
  return best;
}
/** Points every `step` metres along a line (the middle of each step). */
export function samples(c, step = 10) {
  const out = [];
  for (let i = 1; i < c.length; i++) {
    const l = dist(c[i - 1], c[i]), n = Math.max(1, Math.ceil(l / step));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; out.push([c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t]); }
  }
  return out;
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
// Drop points within 0.25 m of the straight line between their neighbours (invisible at any zoom), 6 decimals.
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

/** A line's zone, from points every 10 m: `z` the letters of every zone it belongs to, the zone holding most of it first.
 *  A point within NEAR metres of a zone's edge counts for the zone across that edge too: the bylaw draws the zones along
 *  streets, so a street on a zone line is read as in both zones (the safe reading: it closes with either). `share` is the
 *  part of the line inside its first zone, `edge` the part within NEAR of another zone. */
export const NEAR = 15, OUTSIDE = 300;
export function zoneOf(c, zones) {
  const pts = samples(c), inside = {}, edge = {};
  let none = 0;
  for (const p of pts) {
    const hit = zones.find((z) => inRing(z.ring, p));
    if (hit) inside[hit.z] = (inside[hit.z] || 0) + 1; else none++;
    for (const z of zones) if (z !== hit && toRing(z, p) <= NEAR) edge[z.z] = (edge[z.z] || 0) + 1;
  }
  const order = Object.entries(inside).sort((a, b) => b[1] - a[1]);
  if (!order.length) {
    // wholly outside the three polygons (a few streets at the city's edge): the nearest zone within OUTSIDE metres
    const m = midpoint(c), near = zones.map((z) => ({ z: z.z, d: toRing(z, m) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d <= OUTSIDE ? { z: near.z, share: 0, edge: 0, outside: 1, nearest: Math.round(near.d) } : { z: '', share: 0, edge: 0, outside: 1 };
  }
  const first = order[0][0];
  // the other zones: one the line runs inside for a fifth of its length, or along whose edge it runs for half its length
  const others = ZONES.filter((z) => z !== first && ((inside[z] || 0) >= 0.2 * pts.length || (edge[z] || 0) >= 0.5 * pts.length));
  return { z: first + others.join(''), share: order[0][1] / pts.length, edge: Math.max(0, ...ZONES.filter((z) => z !== first).map((z) => edge[z] || 0)) / pts.length,
    outside: none / pts.length };
}

// ---------- blocks ----------------------------------------------------------------------------------------------------------

const nodeKey = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
/** One block between intersections: segments of the same street and zone joined where only the two of them meet (the
 *  network breaks a street where its class or speed changes too). `all` is every segment (to see what meets a node); `kept`
 *  the ones on the map ({ id, name, z, c }). The block keeps its first segment's id and, when it is one segment, its
 *  direction. */
export function joinBlocks(kept, all) {
  const at = new Map();
  for (const s of all) for (const p of [s.c[0], s.c[s.c.length - 1]]) { const k = nodeKey(p); let l = at.get(k); if (!l) at.set(k, l = []); l.push(s.id); }
  const byId = new Map(kept.map((s) => [s.id, s]));
  const next = (s, k) => {
    const here = (at.get(k) || []).filter((id) => id !== s.id);
    if (here.length !== 1) return null;
    const x = byId.get(here[0]);
    return x && x.name === s.name && x.z === s.z && nodeKey(x.c[0]) !== nodeKey(x.c[x.c.length - 1]) ? x : null;
  };
  const used = new Set(), out = [];
  for (const s of kept) {
    if (used.has(s.id)) continue;
    let first = s, k = nodeKey(s.c[0]);
    for (let p = next(first, k), guard = 0; p && !used.has(p.id) && p !== s && guard < 200; p = next(first, k), guard++) {
      k = nodeKey(p.c[0]) === k ? nodeKey(p.c[p.c.length - 1]) : nodeKey(p.c[0]);
      first = p;
    }
    let line = nodeKey(first.c[0]) === k ? first.c.slice() : first.c.slice().reverse();
    const ids = [first.id];
    used.add(first.id);
    let cur = first;
    for (let n = next(cur, nodeKey(line[line.length - 1])); n && !used.has(n.id); n = next(cur, nodeKey(line[line.length - 1]))) {
      const end = nodeKey(line[line.length - 1]);
      line = line.concat((nodeKey(n.c[0]) === end ? n.c : n.c.slice().reverse()).slice(1));
      ids.push(n.id); used.add(n.id); cur = n;
    }
    out.push({ ...first, ids, c: ids.length === 1 ? first.c : line });
  }
  return out;
}

// The City's classes, the busiest first: a block's cross street is the busiest street meeting it
const RANK = { 'Artère principale': 6, 'Artère secondaire': 5, 'Collectrice principale': 4, 'Collectrice secondaire': 3, 'Locale principale': 2, 'Locale secondaire': 1 };
/** Cross streets: at each end of a block, the other named street meeting there (following the block's own street through
 *  its own pieces, breadth first, up to six segments out). `segs` every named segment ({ id, name, cls, c }). */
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

/** The season's nights by their morning's date, in two lists of under 96: { nuits1, nuits2 }. */
export function nightDates(from = WINTER.from, to = WINTER.to) {
  const all = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
  const n = Math.ceil(all.length / 95), size = Math.ceil(all.length / n), out = {};
  for (let i = 0; i < n; i++) out['nuits' + (i + 1)] = all.slice(i * size, (i + 1) * size);
  return out;
}
export const nightRules = (lists = Object.keys(nightDates())) => lists.map((k) => [-1, WINTER.start, WINTER.end, 0, 0, FLAGS, k]);

// city.json winter.nightly (docs/multi-city/city-build.md): no closure unless the City calls one, by zone; the plate's words
// from the City's page ("La Ville a jusqu'à 17 h chaque jour pour annoncer la fermeture des zones", "Aucune mise à jour n'est
// faite les fins de semaine et les jours fériés", "Aucune fermeture")
export const NIGHTLY = { default: 'off', decides: 17, zones: ZONES,
  call: 'The City has until 5 PM every day to announce zone closures.',
  none: 'No closure posted for tonight.',
  offDays: 'The City\'s page is not updated on weekends and holidays: from 5 PM, 819 377-5308 has the zones\' status.' };
export const NIGHTLY_FR = {
  call: 'La Ville a jusqu\'à 17 h chaque jour pour annoncer la fermeture des zones.',
  none: 'Aucune fermeture affichée pour cette nuit.',
  offDays: 'Aucune mise à jour n\'est faite les fins de semaine et les jours fériés : dès 17 h, l\'état des zones est au 819 377-5308.' };

// city.json's words, written from the City's own French (words_fr) first: what a resident reads on the page (the welcome card,
// the line under a sheet's schedule, the data notes) and the declared view's words (city.json winter.name / ends / while).
export const WORDS_FR = {
  what: 'stationnement de nuit',
  tagline: 'les zones A, B et C et leurs fermetures de nuit',
  alerts: 'Les alertes suivent l\'heure de Trois-Rivières : une rue reçoit une alerte quand la Ville ferme sa zone pour la nuit.',
  rule: 'Du 15 novembre au 15 avril, le stationnement en bordure de rue est interdit de 1 h à 7 h les nuits où la Ville ferme votre zone (A, B ou C) pour le déneigement ou le déglaçage. La Ville annonce la fermeture des zones au plus tard à 17 h, et la réouverture se fait à 7 h le lendemain.',
  afterpass: 'Un constat de 60 $, ou 355 $ si le véhicule est déplacé ou remorqué. L\'état des zones est sur le site de la Ville dès 17 h, par les alertes al3Rte ou au 819 377-5308.',
  dataNotes: 'Les zones A, B et C viennent des données ouvertes Stationnement de nuit de la Ville, placées sur son réseau routier (les deux sur Données Québec, CC BY 4.0). Les deux côtés de chaque rue publique d\'une zone fermée sont interdits; les ruelles, les autoroutes et les chemins privés sont omis. Une rue qui longe la limite de deux zones est montrée dans les deux. Une partie des rues Houssart et du Charretier est permise toute la nuit.',
  winter: { name: 'Fermeture de zone', ends: 'la fermeture', while: 'la Ville ferme la zone pour le déneigement', nightly: NIGHTLY_FR },
};
export const WORDS = {
  what: 'night parking',
  tagline: 'snow removal zones A, B and C and their night closures',
  alerts: 'Alerts run on Trois-Rivières time: a street gets one alert when the City closes its zone for the night.',
  rule: 'From November 15 to April 15, no parking at the curb from 1 to 7 AM on the nights the City closes your zone (A, B or C) for snow removal or de-icing. The City announces zone closures by 5 PM, and parking reopens at 7 AM the next morning.',
  afterpass: 'A $60 ticket, or $355 if the car is moved or towed. Zone status is on the City\'s site from 5 PM, by al3Rte alerts or at 819 377-5308.',
  dataNotes: 'Zones A, B and C come from the City\'s Stationnement de nuit open data, placed on its road network (both on Données Québec, CC BY 4.0). Both sides of every public street in a closed zone close; lanes, highways and private roads are left out. A street along the line between two zones is shown in both. Part of rues Houssart and du Charretier stays open all night.',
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
async function cachedText(name, url) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const v = await getText(url);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, v);
  return v;
}
const fetchedOn = (name) => new Date(fs.statSync(CACHE + name).mtimeMs).toISOString().slice(0, 10);
const features = (txt, what, fields) => {
  const d = JSON.parse(txt), f = d && Array.isArray(d.features) ? d.features : null;
  if (!f || !f.length) throw new Error(`${what}: no features: the City's data changed shape`);
  for (const k of fields) if (!(k in (f[0].properties || {}))) throw new Error(`${what}: no ${k} field: the City's data changed shape`);
  return f;
};

// ---------- the build -------------------------------------------------------------------------------------------------------

export async function run() {
  const today = new Date().toISOString().slice(0, 10);
  log('inputs (cached in private/cache/trois-rivieres/; --refresh fetches again)');
  const zoneF = features(await cachedText(INPUTS.zones.file, INPUTS.zones.url), INPUTS.zones.what, ['V_DetailZone']);
  const roadF = features(await cachedText(INPUTS.roads.file, INPUTS.roads.url), INPUTS.roads.what, ['OBJECTID', 'TOPONYMIE', 'CLASSEURBANISME', 'PROPRIETAIRE', 'TYPERUE']);
  const hoodF = features(await cachedText(INPUTS.hoods.file, INPUTS.hoods.url), INPUTS.hoods.what, ['NOM']);
  const pageHtml = await cachedText('stationnementdenuit.html', PAGE);

  // ---- the zones ----
  const zones = zoneF.map((f) => {
    const g = f.geometry, ring = g && g.type === 'Polygon' ? g.coordinates[0] : g && g.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
    if (!ring) throw new Error('zones: a zone without a polygon: the City\'s data changed shape');
    return { z: zoneLetter(f.properties.V_DetailZone), ring };
  });
  if (zones.map((z) => z.z).sort().join() !== 'A,B,C') throw new Error(`zones: expected A, B and C, got ${zones.map((z) => z.z)}`);

  // ---- the road segments: what the rule covers, each with its zone ----
  const all = [], kept = [], skipped = { unnamed: 0, private: 0, lane: 0, 'highway, tunnel or bridge': 0, noLine: 0, outsideZones: 0 };
  const outsideEx = [], nearestZone = [];
  for (const f of roadF) {
    const p = f.properties, g = f.geometry;
    const c = g && g.type === 'LineString' ? g.coordinates : g && g.type === 'MultiLineString' && g.coordinates.length === 1 ? g.coordinates[0] : null;
    if (!c || c.length < 2) { skipped.noLine++; continue; }
    const s = { id: String(p.OBJECTID), name: streetName(p.TOPONYMIE), cls: p.CLASSEURBANISME || '', type: p.TYPERUE || '', c };
    all.push(s);
    const why = leftOutWhy(p);
    if (why) { skipped[why]++; continue; }
    const z = zoneOf(c, zones);
    if (!z.z) { skipped.outsideZones++; if (outsideEx.length < 10) outsideEx.push({ id: s.id, name: s.name, at: r6p(midpoint(c)) }); continue; }
    if (z.nearest != null) nearestZone.push({ id: s.id, name: s.name, z: z.z, metres: z.nearest });
    kept.push({ ...s, z: z.z, share: z.share, edge: z.edge });
  }
  log(`network: ${roadF.length} segments, ${kept.length} on the map`);
  const blocks = joinBlocks(kept, all);

  // ---- neighbourhoods, cross streets ----
  const rings = hoodF.flatMap((f) => { const g = f.geometry; const polys = !g ? [] : g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]; return polys.map((poly) => ({ name: String(f.properties.NOM).trim(), ring: poly[0] })); });
  const hoodOf = (c) => { const m = midpoint(c); const h = rings.find((x) => inRing(x.ring, m)); return h ? h.name : null; };
  const crossAt = crossNames(all.filter((s) => s.name && s.cls !== 'Ruelle'));
  const lists = Object.keys(nightDates());
  const out = blocks.map((b) => {
    const h = hoodOf(b.c), cross = [crossAt(b, 0), crossAt(b, 1)].filter(Boolean);
    return { c: b.id, s: b.name, l: [...new Set(cross)].join(' - '), ...(h ? { h } : {}), z: b.z, g: simplify(b.c),
      d: ['L', 'R'].map((sd) => [sd, compass(b.c, sd), nightRules(lists)]) };
  });
  out.sort((x, y) => x.s.localeCompare(y.s, 'fr', { numeric: true }) || x.c.localeCompare(y.c, 'en', { numeric: true }));

  // ---- the checks ----
  const byZone = {}, kmByZone = {};
  for (const b of blocks) for (const z of b.z) { byZone[z] = (byZone[z] || 0) + 1; kmByZone[z] = (kmByZone[z] || 0) + lineLength(b.c) / 1000; }
  const twoZones = blocks.filter((b) => b.z.length > 1);
  const exempt = out.filter((b) => EXEMPT_STREETS.some((s) => nameKey(s) === nameKey(b.s)));
  const status = statusPage(pageHtml);
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  const sideCount = out.reduce((n, b) => n + b.d.length, 0);
  const dates = nightDates();
  const sources = [
    { name: INPUTS.zones.what + ' (zones A, B and C)', url: INPUTS.zones.page, license: LICENCE, fetched: fetchedOn(INPUTS.zones.file) },
    { name: INPUTS.roads.what + ' (the block lines)', url: INPUTS.roads.page, license: LICENCE, fetched: fetchedOn(INPUTS.roads.file) },
    { name: INPUTS.hoods.what, url: INPUTS.hoods.page, license: LICENCE, fetched: fetchedOn(INPUTS.hoods.file) },
    { name: 'Stationnement de nuit (the rule, zone status, last closures)', url: PAGE, license: 'City page', fetched: fetchedOn('stationnementdenuit.html') },
    { name: 'Règlement sur la circulation et le stationnement, 2022, c. 100, articles 65 to 70 (the rule, the fine, the zones)', url: BYLAW, license: 'City bylaw', fetched: today },
  ];
  const report = {
    generated: new Date().toISOString(),
    rule: {
      text: 'Article 65: no parking at the curb of a public street from November 15 to April 15, 1 to 7 AM, except when snow removal or de-icing has not been decreed in the zone (A, B or C, article 67). The decision is published at least 8 hours ahead (article 68); the City\'s page: closures announced by 5 PM, parking reopens at 7 AM. $60, $355 when the car is moved or towed. Exempt: City, Hydro-Québec and Énergir service vehicles, and part of rues Houssart and du Charretier (annex XIV). Switch: data/trois-rivieres/winter.json.',
      season: `${WINTER.from} to ${WINTER.to} (the mornings of the nights; ${lists.length} lists, ${lists.map((k) => dates[k].length).join(' and ')} dates)`,
      rules: nightRules(lists),
    },
    zones: {
      blocks: byZone, km: Object.fromEntries(Object.entries(kmByZone).map(([k, v]) => [k, Math.round(v * 10) / 10])),
      outsideThePolygons: { segments: nearestZone, note: `Segments wholly outside the three polygons, given the nearest zone within ${OUTSIDE} m (farther ones are left out: leftOut.outsideZones).` },
      blocksInTwoZones: twoZones.length,
      blocksInTwoZonesByPair: twoZones.reduce((o, b) => ({ ...o, [b.z]: (o[b.z] || 0) + 1 }), {}),
      examplesInTwoZones: twoZones.slice(0, 15).map((b) => ({ c: b.id, s: b.name, z: b.z, insideFirst: Math.round(b.share * 100) / 100 })),
      note: `A block's zone from points every 10 m along it: the zone holding most of it first; a second letter when it runs inside another zone for a fifth of its length or along another zone's edge (within ${NEAR} m) for half of it. The bylaw draws each zone as the streets inside a bold line, so a street on that line is read as in both zones (it closes with either: the safe reading).`,
    },
    exemptions: { streets: EXEMPT_STREETS, blocksOnThoseStreets: exempt.map((b) => ({ c: b.c, s: b.s, l: b.l })),
      note: 'Article 65, 3°: parking is allowed on the part of rues Houssart and du Charretier the bylaw\'s annex XIV draws (41.5 m and 63 m at their corner). Kept on the map with the rule: too short to place from the drawing.' },
    houseNumbers: 'The City\'s road network has no house numbers, so blocks have no n or o (the address search finds the street). Adresses Québec (AQréseau) has ranges per side, under CC BY 4.0, if they are wanted later.',
    status: { page: PAGE, fetched: fetchedOn('stationnementdenuit.html'), ...status, dashboard: DASHBOARD, alerts: ALERTS,
      dashboardNote: 'The zone status map on the City\'s page (an ArcGIS dashboard on geo.v3r.net) answers with a Check Point firewall page (HTTP 403) from here; not read.' },
    crossCheck: 'Trois-Rivières publishes no parking tickets, and its zone status map could not be read from here. The zones are the City\'s own polygons and every mapped block falls in one: see zones.',
    leftOut: { ...skipped, outsideExamples: outsideEx },
    network: { segments: roadF.length, onTheMap: kept.length, blocks: blocks.length, joined: blocks.filter((b) => b.ids.length > 1).length },
    output: { blocks: out.length, blockSides: sideCount },
  };

  // ---- write ----
  const body = JSON.stringify({
    _meta: { city: CITY.id, time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: Réseau routier OBJECTID (the first segment along the block, which joins segments of the same street and zone where nothing else meets them), s: street, l: cross streets, h: neighbourhood (Quartier, nom populaire), z: snow removal zone letters (A, B or C; two letters for a street along the line between two zones, the zone holding most of it first), g: block line [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rule = [-1, ${WINTER.start}, ${WINTER.end}, 0, 0, ${FLAGS}, "nuits1"|"nuits2"] (1 to 7 AM on the mornings of that list in \`dates\`, applied only while data/trois-rivieres/winter.json says the City has closed the zone); `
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
    // article 65: "une amende de 60 $, lorsque le véhicule est déplacé ou remorqué, l'amende est de 355 $"
    fine: '$60', tow: 'sometimes', fineSource: BYLAW,
    agency: 'Ville de Trois-Rivières, Travaux publics', scheduleUrl: PAGE, portal: 'https://www.donneesquebec.ca/recherche/organization/ville-de-trois-rivieres',
    // the declared view's words (lib/winter-ui.js DNAME / DEND / DWHILE)
    winter: { from: WINTER.from, to: WINTER.to, start: WINTER.start, end: WINTER.end, declared: true,
      name: 'Night Parking Closure', ends: 'the closure', while: 'the City closes your zone for snow removal',
      // per night and per zone (lib/city.js nightApplies, a block's `z`): only on the nights the City closes the zone, read
      // from the page's "Dernières fermetures" every 15 minutes (api/winter-refresh.js)
      nightly: NIGHTLY },
    words: WORDS, languages: ['fr', 'en'], words_fr: WORDS_FR, sources }, null, 1) + '\n');
  // The City's calls by night (data/trois-rivieres/winter.json): written once, then only by scripts/cities/winter.mjs (by hand)
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ nights: {} }, null, 1) + '\n');
  log(`zones: ${JSON.stringify(byZone)} blocks, ${twoZones.length} along a zone line (in two); left out: ${JSON.stringify(skipped)}`);
  log(`status page: ${status.months.map((m) => `${m.month}: ${m.lines.join(', ')}`).join('; ')} (updated ${status.updated})`);
  log(`wrote ${out.length} blocks, ${sideCount} sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(report.output.gzipBytes / 1024)} KB gzip)`);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
