#!/usr/bin/env node
// Barcelona (Ajuntament de Barcelona, Spain) for CURB: the Àrea Blava and the Àrea Verda, the City's regulated street
// parking, side by side (research in docs/multi-city/barcelona.md). Builds data/barcelona/ from:
//
//   1. The City's regulated parking by street section (Open Data BCN, CC BY 4.0, credit "Ajuntament de Barcelona"):
//      trams (each section's two ends, its type, its hours and rate ids, its spaces and the address it faces), horaris
//      (each hours id in words), tarifes (each rate id: euros an hour, longest stay). Read through the portal's datastore
//      API (CKAN datastore_search): the portal's file downloads answer 403 to scripts.
//   2. The City's 73 neighborhoods (barris, the same portal, CC BY 4.0), for each block's `h`.
//   3. OpenStreetMap (ODbL, © OpenStreetMap contributors) for the street centerlines the sections are placed on: a block is
//      an OSM road cut at every junction with another road, its id the OSM nodes at its two ends. data/barcelona/segments.json
//      is then a derived database of OpenStreetMap, offered under the ODbL (its _meta says so).
//   4. The City's holiday calendar (ajuntament.barcelona.cat/calendarifestius): 2026 and 2027, 14 days each.
//   5. The rates by environmental label: Ordenança Fiscal 3.12 (2025, annex A: a base rate, the Eco label's, plus 0.75 €/h
//      for C, 1.00 for B and 1.25 for a car with no label), as BSM's 2026 leaflet prints them.
//
// What an ordinary car (no resident card, no loading permit) may do, as the build reads each section type:
//   AZL  Àrea Blava: pay in the posted hours, up to the longest stay; free outside them      → paid (flag 128)
//   VM   Àrea Verda: residents pay 0.20 €/day, everyone else the hourly rate, up to 1 or 2 hours → paid (flag 128)
//   VR   Àrea Verda for residents only: no parking in the exclusive hours (all day where the City says 0 to 24 or "outside
//        the loading hours")                                                            → no parking (flag 1|32), or never
//   DUM  loading for goods vehicles (with the City's app), BUS coaches                  → not for an ordinary car: not drawn
// A side takes the type of most of its listed curb (by length), then that type's most common hours and rate; a side where
// loading or coach spaces are most of the curb, or whose hours CURB can't draw, is left out (report.json says how many).
//
// Run: node scripts/cities/barcelona.mjs [--refresh]   (inputs cached in private/cache/barcelona/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/barcelona/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/barcelona/';
const log = (...a) => console.error('[barcelona]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const PORTAL = 'https://opendata-ajuntament.barcelona.cat/data/';
const DATASTORE = PORTAL + 'api/3/action/datastore_search';
const OSM_BOX = '41.335,2.085,41.47,2.24';   // the sections' extent (41.350 to 41.452, 2.103 to 2.221), a little wider
export const SOURCES = {
  trams: { resource: '26f6ecdd-b0ac-46c4-84f0-a312640913ca', page: PORTAL + 'ca/dataset/trams-aparcament-superficie', file: 'trams.json' },
  horaris: { resource: '3e8b6626-e221-428c-8bec-3238fee1fe1e', page: PORTAL + 'ca/dataset/horaris-aparcaments-superficie', file: 'horaris.json' },
  tarifes: { resource: '30c5d684-fd4a-4229-9ec4-101fde46e512', page: PORTAL + 'ca/dataset/tarifes-aparcament-superficie', file: 'tarifes.json' },
  barris: { resource: 'b21fa550-56ea-4f4c-9adc-b8009381896e', page: PORTAL + 'ca/dataset/20170706-districtes-barris', file: 'barris.json' },
  osm: { url: 'https://overpass-api.de/api/interpreter', file: 'osm-ways.json',
    query: `[out:json][timeout:240];way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian)$"](${OSM_BOX});out body geom;` },
  holidays: { url: 'https://ajuntament.barcelona.cat/calendarifestius/en/', file: 'calendarifestius-en.html' },
};
// The City's and BSM's own pages behind the rules (read 14 and 15 December 2026)
export const PAGES = {
  blava: 'https://www.areaverda.cat/ca/informacio/tipus-de-places/area-blava',
  verda: 'https://www.areaverda.cat/ca/informacio/tipus-de-places/area-verda',
  residents: 'https://www.areaverda.cat/ca/informacio/tipus-de-places/area-verda-exclusiva-residents',
  rates: 'https://areaverda.cat/sites/default/files/2026-03/Tarifes_Ambientals_Estacionament_2026.pdf',
  ordinance: 'https://www.areaverda.cat/sites/default/files/fitxer_estatic/OOFF3.12vF_2025.pdf',
  cancel: 'https://www.areaverda.cat/ca/informacio/parquimetre/utilitzacio-per-anullar-denuncies',
  holidays: 'https://ajuntament.barcelona.cat/calendarifestius/ca/',
};

// ---------- rules -------------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128 };
const MON_FRI = [1, 2, 3, 4, 5], MON_SAT = [1, 2, 3, 4, 5, 6], ALL = [0, 1, 2, 3, 4, 5, 6];
const ws = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
/**
 * Each hours id the drawn sections use (HORARIS CODI_HORARI), with the City's words, which the build checks against the
 * data so a change stops it: `paid` windows ([days, from, to]) for Àrea Blava and Àrea Verda, `residents` for a section
 * only residents may use (its exclusive hours, or 'always'), or `skip` with the reason. INCLUS_FESTIUS 1 ("inclòs festius")
 * is paid on holidays too; every other paid window stops on the City's holidays.
 */
export const HOURS = {
  H22: { text: 'de Dl a Dv de 09:00 a 20:00', paid: [[MON_FRI, 9, 20]] },
  H21: { text: 'de Dl a Ds de 09:00 a 20:00', paid: [[MON_SAT, 9, 20]] },
  H23: { text: 'de Dl a Dv de 09:00 a 20:00, Ds de 09:00 a 14:00', paid: [[MON_FRI, 9, 20], [[6], 9, 14]] },
  H29: { text: 'de Dl a Dg de 09:00 a 20:00 - inclòs festius', paid: [[ALL, 9, 20]] },
  H5: { text: 'de Dl a Dv de 08:00 a 20:00', paid: [[MON_FRI, 8, 20]] },
  H4: { text: 'de Dl a Ds de 08:00 a 20:00', paid: [[MON_SAT, 8, 20]] },
  // Residents only. BSM: these spaces are the residents' "de 8 a 20 h, de dilluns a diumenge" in Gràcia, Sarrià and Camp de
  // l'Arpa, and "les 24 hores" where the City says so; "no s'aplica cap tarifa específica per a no residents". The data's
  // "de Dl a Dv" is when residents need a ticket; a visitor may not park in the exclusive hours on any day (the stricter
  // reading: BSM names every day). Outside them, parking is free.
  H5E: { text: 'de Dl a Dv de 08:00 a 20:00. Exclusiu resident 08:00 a 20:00', residents: [[ALL, 8, 20]] },
  H5X: { text: 'de Dl a Dv de 08:00 a 20:00 exclusiu resident de 0 a 24', residents: 'always' },
  // residents outside the loading hours, loading in them: never a visitor's
  H5M: { text: 'de Dl a Dv de 13:00 a 20:00 Exclusiu resident fora horari DUM', residents: 'always' },
  H5D: { text: 'exclusiu resident fora horari DUM', residents: 'always' },
  H5G: { text: 'de Dl a Dv de 12:00 a 14:00 i de 16:00 a 20:00 excl. resident fora h DUM, 0-24', residents: 'always' },
  H28: { text: 'FUTBOL: de Dl a Dv de 09:00 a 20:00 (excepte festes Fútbol).', skip: 'free on football match days, whose dates the data doesn\'t give' },
  H99: { text: 'de Dl a Dv de 14:00 a 20:00', skip: 'parking only in the hours ("sols dins horari"): paid 2 to 8 PM and no parking the rest, a mixed side' },
};
/**
 * The beach zone's seasons (BSM, "L'estacionament regulat a la zona de platges finalitza la temporada 2026", read 15 December
 * 2026): from 1 April to 30 September its spaces are paid every day 9 to 20, holidays too (the data's H29, which it lists all
 * year); from 1 October, Avinguda d'Icària (Joan Miró to Llacuna) stays Àrea Blava Monday to Friday 9 to 20, and Carrer de
 * Salvador Espriu (Frederic Mompou to Llacuna) becomes Àrea Verda Monday to Friday 8 to 20 (rate B, the area's). Avinguda del
 * Litoral keeps its every day hours all year, as do the H29 spaces away from the beach (Montjuïc, Tibidabo, Hospital del Mar).
 */
export const SEASON = 504, OFF_SEASON = 3591;   // April to September; October to March (months, bit 0 = January)
export const BEACH = {
  "Avinguda d'Icària": { days: MON_FRI, from: 9, to: 20, rate: 'B' },
  'Carrer de Salvador Espriu': { days: MON_FRI, from: 8, to: 20, rate: 'MB2' },
};
/** A beach street's every day rules (H29) → its two seasons. */
export function beachSeasons(rules, off) {
  const daily = rules.map((r) => { const x = r.slice(); x[4] = SEASON; return x; });
  return [...daily, ...off.days.map((d) => [d, off.from, off.to, 31, OFF_SEASON, FLAG.PAID, 0, off.rate])];
}
/** A section's hours as CURB rules: paid windows flagged 128 (129 where the City says holidays too), a residents' window
 *  as no parking (flag 1|32, every day, holidays too), 'always' as seven all-day no parking rules (the never kind). */
export function rulesFor(hours, holidays = false) {
  if (hours.paid) return hours.paid.flatMap(([days, from, to]) => days.map((d) => [d, from, to, 31, 0, FLAG.PAID | (holidays ? FLAG.NOT_SUSPENDED : 0)]));
  if (hours.residents === 'always') return ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]);
  if (hours.residents) return hours.residents.flatMap(([days, from, to]) => days.map((d) => [d, from, to, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]));
  return [];
}

/**
 * The rates (TARIFES CODI_TARIFA) of the drawn sections. The data's IMPORT_FRACCIO is the ordinance's base rate, the Eco
 * label's; a car pays more by its label (annex A 2.2: C +0.75, B +1.00, none +1.25 €/h), so the card says the span. The
 * longest stay is TEMPS_MAXIM, in hours. `zone` is the card's line (index.html paidCard), the City's own name for it.
 */
export const RATES = {
  A: { type: 'AZL', base: 2.5, zone: 'Àrea Blava (visitors)' },
  B: { type: 'AZL', base: 2.25, zone: 'Àrea Blava (visitors)' },
  MA1: { type: 'VM', base: 3, zone: 'Àrea Verda (residents first)' },
  MA2: { type: 'VM', base: 3, zone: 'Àrea Verda (residents first)' },
  MB2: { type: 'VM', base: 2.75, zone: 'Àrea Verda (residents first)' },
};
export const NO_LABEL = 1.25;   // annex A 2.2: "Resta de Vehicles +1,25 €/h", the top of each span
const euro = (v) => '€' + v.toFixed(2);
/** A rate row of TARIFES → segments.json's paid entry: { rate: [from, to], max: minutes, zone }. */
export function paidEntry(row) {
  const r = RATES[row.CODI_TARIFA];
  if (!r) return null;
  const base = +row.IMPORT_FRACCIO, hours = +row.TEMPS_MAXIM;
  if (Math.abs(base - r.base) > 1e-9) throw new Error(`tarifes: ${row.CODI_TARIFA} is ${base} €/h, the ordinance says ${r.base}: check the rates`);
  if (!(hours > 0 && hours <= 4) || String(row.TIPUS_FRACCIO) !== '1') throw new Error(`tarifes: ${row.CODI_TARIFA} has an unexpected longest stay (${row.TEMPS_MAXIM}) or unit (${row.TIPUS_FRACCIO})`);
  return { rate: [euro(base), euro(base + NO_LABEL)], max: Math.round(hours * 60), zone: r.zone };
}

// ---------- names -------------------------------------------------------------------------------------

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’']/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
// Catalan and Spanish street words and articles, left out when a section's street (the City's "ROGER DE FLOR, 79, C")
// is matched to an OSM name ("Carrer de Roger de Flor")
const GENERIC = new Set(['CARRER', 'AVINGUDA', 'PASSEIG', 'PLACA', 'RAMBLA', 'PASSATGE', 'RONDA', 'TRAVESSERA', 'VIA', 'GRAN', 'CARRETERA',
  'RIERA', 'BAIXADA', 'CAMI', 'PLA', 'JARDINS', 'JARDI', 'PLACETA', 'MOLL', 'COSTA', 'TORRENT', 'PUJADA', 'ESCALES', 'PARC', 'PASSAREL',
  'DE', 'DEL', 'DELS', 'LA', 'LES', 'EL', 'ELS', 'L', 'D', 'I', 'SANT', 'SANTA', 'ST', 'STA']);
export const nameKey = (s) => plain(s).split(' ').filter((w) => w && !GENERIC.has(w)).join(' ');
/** The street a section faces, from its ADREÇA ("ROGER DE FLOR, 79, C" → street, number 79, type C). */
export function parseAddress(a) {
  const parts = String(a ?? '').split(',').map((x) => x.trim());
  const n = parseInt(parts[1], 10);
  // a loading section's street carries its own number first ("3138.- DIAGONAL, 393, AV")
  return { street: (parts[0] || '').replace(/^\d+\.-\s*/, ''), number: Number.isFinite(n) && n > 0 ? n : null, type: parts[2] || '' };
}
/** A cross street as the card's line says it: "Carrer de Pau Claris" → "Pau Claris", "Avinguda Diagonal" → "Av. Diagonal". */
export function shortName(s) {
  const t = ws(s);
  const m = /^Carrer (?:de les |de la |dels |del |de |d’|d')(.+)$/i.exec(t) || /^Carrer (.+)$/i.exec(t);
  if (m) return m[1];
  return t.replace(/^Avinguda /i, 'Av. ').replace(/^Passeig /i, 'Pg. ').replace(/^Plaça /i, 'Pl. ').replace(/^Passatge /i, 'Ptge. ')
    .replace(/^Gran Via de les Corts Catalanes$/i, 'Gran Via').replace(/^Travessera /i, 'Trav. ');
}

// ---------- geometry (metres around Plaça de Catalunya) ------------------------------------------------

const LAT0 = 41.387, LON0 = 2.17, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111050;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const lenOf = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The compass word for side L or R of a line, looking from its first point to its last. */
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
function midpointOf(c) {
  const p = c.map(xy);
  let half = lenOf(p) / 2;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]; }
    half -= d;
  }
  return c[c.length - 1];
}
// point in polygon (WKT rings from the City's barris), for a block's neighborhood
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** WKT POLYGON / MULTIPOLYGON → [[outer ring, ...holes], ...] of [lng, lat]. */
export function parseWkt(w) {
  const s = String(w || '');
  const polys = /^MULTIPOLYGON/i.test(s) ? s.replace(/^MULTIPOLYGON\s*\(\(\(|\)\)\)\s*$/gi, '').split(/\)\)\s*,\s*\(\(/) : [s.replace(/^POLYGON\s*\(\(|\)\)\s*$/gi, '')];
  return polys.map((p) => p.split(/\)\s*,\s*\(/).map((ring) => ring.split(',').map((pt) => pt.trim().split(/\s+/).map(Number))));
}

// ---------- blocks from OpenStreetMap --------------------------------------------------------------------

// roads a car parks along; motorways and unnamed service roads (driveways, parking aisles) are not blocks, and one meeting
// a street doesn't cut it in two. A named service road is a street (OSM tags some of Barcelona's, Carrer de l'Harmonia, so).
const ROAD = /^(trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian)$/;
const isRoad = (t) => !!t && (ROAD.test(t.highway) || (t.highway === 'service' && !!t.name));
/**
 * OSM ways → blocks: each way cut at every node another road shares (a junction) and at its ends. A block's id is its two
 * end nodes ("21638710-21638744"), stable while the junctions stay; `ends` its end nodes, `name` the way's name.
 */
export function blocksOf(ways) {
  const roads = ways.filter((w) => w.type === 'way' && isRoad(w.tags) && Array.isArray(w.nodes) && Array.isArray(w.geometry) && w.nodes.length === w.geometry.length && w.nodes.length > 1);
  const uses = new Map();
  for (const w of roads) for (const n of new Set(w.nodes)) uses.set(n, (uses.get(n) || 0) + 1);
  const out = [], seen = new Set();
  for (const w of roads) {
    let start = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      if (i < w.nodes.length - 1 && uses.get(w.nodes[i]) < 2) continue;
      const coords = w.geometry.slice(start, i + 1).map((g) => [g.lon, g.lat]);
      let id = w.nodes[start] + '-' + w.nodes[i];
      if (seen.has(id)) id += '-' + w.id;   // two roads between the same junctions (rare): the way's id keeps them apart
      seen.add(id);
      out.push({ id, way: w.id, name: ws(w.tags.name || ''), highway: w.tags.highway, ends: [w.nodes[start], w.nodes[i]], coords });
      start = i;
    }
  }
  return out;
}
/** The cross streets at a block's two ends: the other named roads through each end node (not the block's own street). */
export function crossNames(blocks) {
  const at = new Map();
  for (const b of blocks) for (const n of b.ends) { if (!at.has(n)) at.set(n, []); at.get(n).push(b); }
  const pick = (b, n) => {
    const names = [...new Set((at.get(n) || []).filter((o) => o !== b && o.name && nameKey(o.name) !== nameKey(b.name)).map((o) => o.name))].sort();
    return names[0] || '';
  };
  return new Map(blocks.map((b) => [b, [pick(b, b.ends[0]), pick(b, b.ends[1])]]));
}

/**
 * The street sections' pieces → blocks. The City lists a section as one or more straight pieces (rows sharing its
 * ID_TRAM). Each piece goes to the block whose line lies nearest its middle, within `maxD` m, running within ~32° of it
 * (so a piece on an Eixample corner's chamfer, at 45°, belongs to neither street: a side drawn from its chamfers alone
 * would color a curb that is often a bus or bike lane, Carrer de Casanova's in Street View),
 * preferring a block of the street the section's address names (a corner piece otherwise falls on the cross street); a
 * piece of another street only within `maxOther` m. `off` is how far its middle lies off the line, left (+) or right (-)
 * looking along the block. Returns { placed: [{ tram, block, side, off, d, along, named }], unplaced: [{ tram, why }] }.
 */
export function placeSections(trams, blocks, { maxD = 25, maxOther = 12, cosMin = 0.85 } = {}) {
  const CELL = 50, cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy); b.key = nameKey(b.name);
    for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i];
      for (let cx = cell(Math.min(x1, x2) - maxD); cx <= cell(Math.max(x1, x2) + maxD); cx++)
        for (let cy = cell(Math.min(y1, y2) - maxD); cy <= cell(Math.max(y1, y2) + maxD); cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, b]);
        }
    }
  }
  const placed = [], unplaced = [];
  for (const t of trams) {
    const a = xy(t.from), z = xy(t.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], L = Math.hypot(z[0] - a[0], z[1] - a[1]);
    const ux = L ? (z[0] - a[0]) / L : 0, uy = L ? (z[1] - a[1]) / L : 0, key = nameKey(t.street);
    let best = null, angled = false;
    for (const [x1, y1, x2, y2, b] of grid.get(cell(m[0]) + ',' + cell(m[1])) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const l = Math.sqrt(l2), cos = L >= 3 ? Math.abs((dx * ux + dy * uy) / l) : 1;
      const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
      if (cos < cosMin) { if (d <= maxOther) angled = true; continue; }
      const named = !!key && !!b.key && (b.key === key || b.key.endsWith(' ' + key) || key.endsWith(' ' + b.key) || b.key.startsWith(key + ' '));
      if (d > (named ? maxD : maxOther)) continue;
      const score = d + (named ? 0 : 100);
      if (!best || score < best.score) best = { score, d, b, named, off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d, along: L * cos };
    }
    if (!best) { unplaced.push({ tram: t, why: angled ? 'at an angle to the blocks beside it (a corner\'s chamfer, mostly)' : 'no block running its way within ' + maxD + ' m' }); continue; }
    placed.push({ tram: t, block: best.b, side: best.off > 0 ? 'L' : 'R', off: best.off, d: best.d, along: Math.max(best.along, 1), named: best.named });
  }
  return { placed, unplaced };
}

/**
 * The pieces → each section's side of each block it lies along. A section is on one curb: its side is where its pieces lie,
 * by length. In Barcelona the odd numbers run along one side of a street and the even along the other, and a section names
 * the number it faces, so a section lying within `sure` m of the centerline (a narrow street, a line drawn mid-lane) takes
 * the side its number's parity is on in that block, as the sections clearly off the line show it (75% of their length
 * agreeing). Returns [{ tram, block, side, off, along, pieces, byParity? }].
 */
export function sectionSides(placed, { sure = 2 } = {}) {
  const groups = new Map();
  for (const p of placed) {
    const k = p.tram.id + '|' + p.block.id;
    if (!groups.has(k)) groups.set(k, { tram: p.tram, block: p.block, along: 0, moment: 0, pieces: 0 });
    const g = groups.get(k); g.along += p.along; g.moment += p.off * p.along; g.pieces++;
  }
  const list = [...groups.values()].map((g) => ({ tram: g.tram, block: g.block, along: g.along, pieces: g.pieces, off: g.moment / g.along, side: g.moment > 0 ? 'L' : 'R' }));
  const votes = new Map();   // block id → { L: odd numbers on the left (and even on the right), R: odd on the right }
  for (const g of list) {
    if (!g.tram.number || Math.abs(g.off) < sure) continue;
    const odd = g.tram.number % 2 === 1, oddSide = odd ? g.side : g.side === 'L' ? 'R' : 'L';
    if (!votes.has(g.block.id)) votes.set(g.block.id, { L: 0, R: 0 });
    votes.get(g.block.id)[oddSide] += g.along;
  }
  const oddSideOf = (id) => { const v = votes.get(id); if (!v) return null; const t = v.L + v.R; return v.L >= 0.75 * t ? 'L' : v.R >= 0.75 * t ? 'R' : null; };
  for (const g of list) {
    const o = g.tram.number && Math.abs(g.off) < sure ? oddSideOf(g.block.id) : null;
    if (!o) continue;
    const want = g.tram.number % 2 === 1 ? o : o === 'L' ? 'R' : 'L';
    if (want !== g.side) { g.side = want; g.byParity = true; }
  }
  return list;
}

// ---------- each side's rule -----------------------------------------------------------------------------

const CATEGORY = { AZL: 'paid', VM: 'paid', VR: 'residents', DUM: 'other', BUS: 'other' };
export const MIN_M = 5;    // a side needs at least one car's length of curb a car may use (paid or residents only)
export const OWN_M = 20;   // ... and half as much as its loading and coach spaces, unless it has 20 m of its own (four cars)
/**
 * A side's sections → its rule: { rules, rate, type, hours } or { skip }. The side takes the category (paid, or residents
 * only) with the most curb by length, when it has at least `MIN_M` m and either half as much as the side's loading and
 * coach spaces (DUM, BUS: corners, mostly) or `OWN_M` m of its own; then the type (Àrea Blava or Verda), hours and rate with the most curb
 * among those sections. A side of loading or coach spaces, or whose hours CURB can't draw, is skipped.
 */
export function sideRule(sections, horaris, rates) {
  const by = (key, list) => { const m = new Map(); for (const s of list) m.set(key(s), (m.get(key(s)) || 0) + s.along); return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))); };
  const len = (cat) => sections.filter((s) => (CATEGORY[s.tram.type] || 'other') === cat).reduce((t, s) => t + s.along, 0);
  const cat = len('paid') >= len('residents') ? 'paid' : 'residents', mine = sections.filter((s) => CATEGORY[s.tram.type] === cat), own = len(cat);
  if (own < MIN_M || (own * 2 < len('other') && own < OWN_M)) return { skip: own < MIN_M ? 'no space a car may use' : 'loading or coach spaces are most of the curb' };
  const [type] = by((s) => s.tram.type, mine)[0];
  const ofType = mine.filter((s) => s.tram.type === type);
  const [hid] = by((s) => s.tram.hours, ofType)[0];
  const h = horaris.get(String(hid));
  if (!h || !HOURS[h.CODI_HORARI]) return { skip: `hours id ${hid} (${h ? h.CODI_HORARI : 'unknown'}) not read` };
  const hours = HOURS[h.CODI_HORARI];
  if (hours.skip) return { skip: `${h.CODI_HORARI}: ${hours.skip}` };
  // hours of the other kind say nothing sure: the one residents only section with the paid zone's H5 (Torrent d'en Vidalet 45)
  const res = cat === 'residents';
  if (res ? !hours.residents : !hours.paid) return { skip: `${h.CODI_HORARI}: ${res ? 'paid hours on a residents only' : 'residents\' hours on a paid'} section` };
  const rules = rulesFor(hours, String(h.INCLUS_FESTIUS) === '1');
  if (cat === 'residents') return { rules, type, hours: h.CODI_HORARI };
  const [rid] = by((s) => s.tram.rate, ofType)[0];
  const rate = rates.get(String(rid));
  if (!rate || !RATES[rate.CODI_TARIFA]) return { skip: `rate id ${rid} (${rate ? rate.CODI_TARIFA : 'unknown'}) not read` };
  return { rules: rules.map((r) => [...r, 0, rate.CODI_TARIFA]), type, hours: h.CODI_HORARI, rate: rate.CODI_TARIFA };
}

// ---------- holidays -------------------------------------------------------------------------------------

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The City's calendar page (English) → { "2026-01-01": "New Year's Day", ... }: under each year's heading, a date line
 *  ("24 September") then the holiday's name. */
export function holidaysFromPage(html) {
  const text = String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n')
    .replace(/&#039;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/’/g, "'");
  const lines = text.split('\n').map(ws).filter(Boolean), out = {};
  let year = null;
  for (let i = 0; i < lines.length; i++) {
    if (/^20\d\d$/.test(lines[i])) { year = +lines[i]; continue; }
    const m = new RegExp(`^(\\d{1,2}) (${MONTHS_EN.join('|')})$`).exec(lines[i]);
    if (!year || !m || !lines[i + 1]) continue;
    out[`${year}-${String(MONTHS_EN.indexOf(m[2]) + 1).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`] = lines[i + 1];
  }
  return Object.fromEntries(Object.entries(out).sort());
}

// ---------- build ----------------------------------------------------------------------------------------

async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, v);
  return v;
}
async function fetchRetry(url, opts = {}, tries = 5) {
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
// every row of a datastore table, a page of 10,000 at a time
async function datastore(resource) {
  const rows = [];
  for (let total = Infinity; rows.length < total;) {
    const j = await (await fetchRetry(`${DATASTORE}?resource_id=${resource}&limit=10000&offset=${rows.length}`)).json();
    if (!j.success) throw new Error(`datastore ${resource}: ${JSON.stringify(j.error).slice(0, 200)}`);
    total = j.result.total;
    if (!j.result.records.length) break;
    rows.push(...j.result.records);
  }
  return JSON.stringify(rows);
}
function expectFields(name, rows, fields, min) {
  if (rows.length < min) throw new Error(`${name}: ${rows.length} rows, expected at least ${min}`);
  const missing = fields.filter((k) => !(k in rows[0]));
  if (missing.length) throw new Error(`${name}: no field ${missing.join(', ')} (the table changed)`);
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});

async function main() {
  const refresh = process.argv.includes('--refresh');
  const tramRows = JSON.parse(await cached(SOURCES.trams.file, () => datastore(SOURCES.trams.resource), refresh));
  const horariRows = JSON.parse(await cached(SOURCES.horaris.file, () => datastore(SOURCES.horaris.resource), refresh));
  const tarifaRows = JSON.parse(await cached(SOURCES.tarifes.file, () => datastore(SOURCES.tarifes.resource), refresh));
  const barriRows = JSON.parse(await cached(SOURCES.barris.file, () => datastore(SOURCES.barris.resource), refresh));
  const osm = JSON.parse(await cached(SOURCES.osm.file, async () => (await fetchRetry(SOURCES.osm.url, { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: SOURCES.osm.query }) })).text(), refresh));
  const calendar = await cached(SOURCES.holidays.file, async () => (await fetchRetry(SOURCES.holidays.url)).text(), refresh);
  expectFields('trams', tramRows, ['ID_TRAM', 'LATITUD_I', 'LONGITUD_I', 'LATITUD_F', 'LONGITUD_F', 'ID_TARIFA', 'ID_HORARIO', 'TIPUS_TRAM', 'ADREÇA', 'PLACES'], 15000);
  expectFields('horaris', horariRows, ['ID_HORARI', 'CODI_HORARI', 'DESCRIPCIO', 'INCLUS_FESTIUS'], 50);
  expectFields('tarifes', tarifaRows, ['ID_TARIFA', 'CODI_TARIFA', 'IMPORT_FRACCIO', 'TEMPS_MAXIM', 'TIPUS_FRACCIO'], 10);
  expectFields('barris', barriRows, ['nom_barri', 'geometria_wgs84'], 73);
  log(`${tramRows.length} sections, ${horariRows.length} hours, ${tarifaRows.length} rates, ${barriRows.length} neighborhoods, ${osm.elements.length} OSM ways`);

  // the City's words for every hours id the build reads must be the ones HOURS was written from
  const horaris = new Map(horariRows.map((h) => [String(h.ID_HORARI), h]));
  for (const h of horariRows) {
    const k = HOURS[h.CODI_HORARI];
    if (k && ws(k.text) !== ws(h.DESCRIPCIO)) throw new Error(`horaris: ${h.CODI_HORARI} now says "${ws(h.DESCRIPCIO)}", not "${k.text}": check HOURS`);
  }
  const rates = new Map(tarifaRows.map((t) => [String(t.ID_TARIFA), t]));
  const paid = {};
  for (const t of tarifaRows) { const e = paidEntry(t); if (e) paid[t.CODI_TARIFA] = e; }
  for (const k of Object.keys(RATES)) if (!paid[k]) throw new Error(`tarifes: no rate ${k} (the table changed)`);

  // 1. the sections
  const trams = [], dropped = [];
  for (const r of tramRows) {
    const from = [+r.LONGITUD_I, +r.LATITUD_I], to = [+r.LONGITUD_F, +r.LATITUD_F];
    if (![...from, ...to].every(Number.isFinite)) { dropped.push({ id: r.ID_TRAM, why: 'no coordinates' }); continue; }
    const addr = parseAddress(r['ADREÇA']);
    trams.push({ id: String(r.ID_TRAM), type: r.TIPUS_TRAM, hours: String(r.ID_HORARIO), rate: String(r.ID_TARIFA), from, to, street: addr.street, number: addr.number });
  }

  // 2. blocks from OSM, the sections' pieces on them, and each section's side
  const blocks = blocksOf(osm.elements);
  const { placed, unplaced } = placeSections(trams, blocks);
  const sections = sectionSides(placed);
  const bySide = new Map();
  for (const s of sections) { const k = s.block.id + '|' + s.side; if (!bySide.has(k)) bySide.set(k, []); bySide.get(k).push(s); }

  // 3. each side's rule; the beach zone's in its two seasons
  const sideOut = new Map(), skipped = [], beach = [];
  for (const [k, list] of bySide) {
    const r = sideRule(list, horaris, rates);
    if (r.skip) { skipped.push({ side: k, why: r.skip, sections: list.length }); continue; }
    const b = list[0].block, off = r.hours === 'H29' && BEACH[b.name];
    if (off) { r.rules = beachSeasons(r.rules, off); beach.push(`${b.name} (${k})`); }
    sideOut.set(k, { ...r, list });
  }

  // 4. blocks out: names, cross streets, house numbers and the odd side from the sections' addresses, neighborhoods
  const cross = crossNames(blocks);
  const barris = barriRows.map((b) => ({ name: b.nom_barri, polys: parseWkt(b.geometria_wgs84) }));
  const hoodOf = (pt) => (barris.find((b) => b.polys.some(([outer, ...holes]) => inRing(pt, outer) && !holes.some((h) => inRing(pt, h)))) || {}).name || '';
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const out = [], counts = { paid: 0, residents: 0, never: 0 }, byType = {}, byRate = {}, parityConflicts = [];
  let noName = 0, noParity = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id);
    const name = b.name || (sides[0][1].list.find((s) => s.tram.street) || {}).tram?.street || '';
    if (!b.name) noName++;
    // the odd side: the side whose sections' numbers are odd (a side's numbers agree at least 80%)
    const parity = {};
    for (const [lr, v] of sides) {
      const nums = v.list.map((s) => s.tram.number).filter(Boolean), odd = nums.filter((n) => n % 2).length;
      if (nums.length) parity[lr] = odd >= 0.8 * nums.length ? 'odd' : nums.length - odd >= 0.8 * nums.length ? 'even' : 'mixed';
    }
    const lrs = Object.keys(parity).filter((lr) => parity[lr] !== 'mixed');
    let o = null;
    if (lrs.length === 2 && parity.L !== parity.R) o = parity.L === 'odd' ? 'L' : 'R';
    else if (lrs.length === 1 && Object.keys(parity).length === 1) o = parity[lrs[0]] === 'odd' ? lrs[0] : lrs[0] === 'L' ? 'R' : 'L';
    if (lrs.length === 2 && parity.L === parity.R) parityConflicts.push(`${name} (${id})`);
    if (!o) noParity++;
    const nums = sides.flatMap(([, v]) => v.list.map((s) => s.tram.number)).filter(Boolean);
    const [a, z] = cross.get(b);
    const label = (lr) => (o ? (lr === o ? 'Odd side' : 'Even side') : compass(b.coords, lr) + ' side');
    const hood = hoodOf(midpointOf(b.coords));
    out.push({ c: id, s: name, l: [a, z].filter(Boolean).map(shortName).join(' - '), ...(hood ? { h: hood } : {}),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: sides.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, v]) => {
        const kind = v.rate ? 'paid' : v.rules.length === 7 && v.rules.every((r) => r[1] === 0 && r[2] === 24) ? 'never' : 'residents';
        counts[kind]++; byType[v.type] = (byType[v.type] || 0) + 1; if (v.rate) byRate[v.rate] = (byRate[v.rate] || 0) + 1;
        return [lr, label(lr), v.rules];
      }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  const holidays = holidaysFromPage(calendar);
  const years = tally(Object.keys(holidays), (d) => d.slice(0, 4));
  if (years['2026'] !== 14 || years['2027'] !== 14) throw new Error(`holidays: ${JSON.stringify(years)}, the City lists 14 a year for 2026 and 2027 (the page changed)`);
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, x) => s + x.d.length, 0);
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides (flag 128, the rate named by rule[7] in `paid`) and residents-only sides (no parking, flag 1|32); a side not listed is unknown',
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright), the blocks and their lines; the parking rules are the Ajuntament de Barcelona\'s (Open Data BCN, CC BY 4.0)',
      sources: [SOURCES.trams.page, SOURCES.horaris.page, SOURCES.tarifes.page, SOURCES.barris.page, 'https://www.openstreetmap.org/copyright'] },
    paid,
    b: out,
  };
  const city = {
    id: 'barcelona', name: 'Barcelona', region: 'Spain', tz: 'Europe/Madrid',
    center: [41.3917, 2.1649], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    tow: 'sometimes', fineSource: PAGES.cancel,
    fineNote: 'A ticket for staying past the time on your ticket can be cancelled at the meter for €9 the same day. One for no ticket at all, or for a residents\' space, can\'t',
    agency: 'Ajuntament de Barcelona, with Barcelona de Serveis Municipals (BSM)',
    scheduleUrl: PAGES.verda,
    portal: 'https://opendata-ajuntament.barcelona.cat/', currency: 'EUR',
    kinds: true,   // paid sides and residents-only sides (lib/city.js, index.html KIND)
    languages: ['es-ES', 'en'],
    sources: [
      { name: 'Trams de les zones d\'aparcament regulat (Àrea Blava, Àrea Verda), Open Data BCN', url: SOURCES.trams.page, license: 'CC BY 4.0, Ajuntament de Barcelona', fetched: fetched(SOURCES.trams.file) },
      { name: 'Horaris de les zones d\'aparcament regulat, Open Data BCN', url: SOURCES.horaris.page, license: 'CC BY 4.0, Ajuntament de Barcelona', fetched: fetched(SOURCES.horaris.file) },
      { name: 'Tarifes de les zones d\'aparcament regulat, Open Data BCN', url: SOURCES.tarifes.page, license: 'CC BY 4.0, Ajuntament de Barcelona', fetched: fetched(SOURCES.tarifes.file) },
      { name: 'Barris de Barcelona, Open Data BCN', url: SOURCES.barris.page, license: 'CC BY 4.0, Ajuntament de Barcelona', fetched: fetched(SOURCES.barris.file) },
      { name: 'OpenStreetMap streets (the blocks the sections are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors; data/barcelona/segments.json is offered under the ODbL', fetched: fetched(SOURCES.osm.file) },
      { name: 'Calendari de festius 2026 i 2027 (Ajuntament de Barcelona)', url: PAGES.holidays, license: 'City page', fetched: fetched(SOURCES.holidays.file) },
      { name: 'Ordenança Fiscal 3.12 (2025): rates by environmental label', url: PAGES.ordinance, license: 'City regulation', fetched: '2026-12-15' },
    ],
    credit: 'Data: Ajuntament de Barcelona, Open Data BCN (CC BY 4.0). Streets: © OpenStreetMap contributors (ODbL)',
    creditUrl: 'https://opendata-ajuntament.barcelona.cat/',
    // the paid card (index.html): the line under its rate, hours and zone, and the one under the facts
    paidNote: 'Pay at the meter or in the smou app · the rate goes by your car\'s environmental label',
    paidAfterpass: 'The sign and the meter win.',
    words: {
      what: 'parking rules', tagline: 'the Àrea Blava and Àrea Verda curbs',
      rule: 'Most of Barcelona\'s curbs are the Àrea Verda, where residents of the zone park for 0.20 € a day and everyone else pays by the hour, 1 or 2 hours at most, usually Monday to Friday 8 AM to 8 PM; the Àrea Blava, in busy areas, is for everyone, 1 or 2 hours, usually 9 AM to 8 PM. Outside those hours and on the City\'s holidays, parking is free. Some streets of the old town, Gràcia and Sarrià are for residents only.',
      afterpass: 'Àrea Verda for residents only: other cars can\'t park in its hours.',
      dataNotes: 'The curbs come from the City\'s regulated parking sections (Open Data BCN), each placed on the side of the OpenStreetMap street it lies along; a side shows the rule of most of its curb. Loading and coach spaces are left out, and a street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Barcelona time. They come before a residents-only side\'s hours start. Paid sides have none.',
      holidays: 'The Àrea Blava and the Àrea Verda are free on the City\'s 14 holidays a year, except the beach area\'s Àrea Blava, which charges every day. Residents-only spaces stay residents only.',
      faq: [
        ['Where and when do you pay?', 'In the Àrea Blava and the Àrea Verda, in the hours on the sign: usually Monday to Friday, 9 AM to 8 PM in the Àrea Blava and 8 AM to 8 PM in the Àrea Verda, and Saturdays too in the center. Pay at the meter or in the City\'s smou app; the ticket names your plate.'],
        ['How much is it?', 'The rate goes by your car\'s environmental label: in the Àrea Blava €2.50 an hour (Eco) to €3.75 (no label) in the busiest areas, €2.25 to €3.50 elsewhere; in the Àrea Verda €3.00 to €4.25, or €2.75 to €4.00. Zero emission cars pay half the B label\'s rate. Residents of the zone pay €0.20 a day in its Àrea Verda.'],
        ['How long can you stay?', 'One or two hours, as the sign and the meter say; the meter won\'t sell more. Overstaying is a ticket, which you can cancel at the meter for €9 the same day.'],
      ],
    },
    og: { h1: 'Sabe dónde<br>aparcar en<br>Barcelona', h1Size: 62, sub: 'La zona azul y la zona verde de cada calle, con su horario y su precio.',
      from: 'con datos del Ayuntamiento', no: 'ÀREA<br>VERDA', days: 'LUNES A VIERNES', time: '8 <span class="to">a</span> 20 <small>H</small>', tow: '',
      plate: 'De pago <em>hasta 20 h</em>' },
    words_es: {
      rule: 'La mayoría de las calles de Barcelona son Àrea Verda: los residentes de la zona aparcan por 0,20 € al día y el resto paga por horas, 1 o 2 horas como máximo, normalmente de lunes a viernes de 8 a 20 h; el Àrea Blava, en las zonas con más actividad, es para todos, 1 o 2 horas, normalmente de 9 a 20 h. Fuera de ese horario y en los festivos de la ciudad, aparcar es gratis. Algunas calles del casco antiguo, Gràcia y Sarrià son solo para residentes.',
      afterpass: 'Àrea Verda solo para residentes: el resto de coches no puede aparcar en su horario.',
      paidAfterpass: 'La señal y el parquímetro mandan.',
      paidNote: 'Paga en el parquímetro o con la app smou · el precio depende de la etiqueta ambiental del coche',
      dataNotes: 'Las calles salen de los tramos de aparcamiento regulado del Ayuntamiento (Open Data BCN), cada uno en la acera de la calle de OpenStreetMap junto a la que está; cada acera muestra la regla de la mayor parte de su bordillo. Las plazas de carga y descarga y de autocares no se incluyen, y una calle que el mapa deja en blanco no está en los datos, no es gratis.',
      zones: { 'Àrea Blava (visitors)': 'Àrea Blava (visitantes)', 'Àrea Verda (residents first)': 'Àrea Verda (prioridad para residentes)' },
      tagline: 'el Àrea Blava y el Àrea Verda',
      alerts: 'Las alertas y los recordatorios del calendario usan la hora de Barcelona. Llegan antes de que empiece el horario de una acera solo para residentes. Las aceras de pago no tienen.',
      credit: 'Datos: Ajuntament de Barcelona, Open Data BCN (CC BY 4.0). Calles: © colaboradores de OpenStreetMap (ODbL)',
    },
  };
  const placedByType = tally(placed, (p) => p.tram.type), named = placed.filter((p) => p.named).length;
  const dist = placed.map((p) => p.d).sort((x, y) => x - y), q = (f) => Math.round(dist[Math.floor(f * (dist.length - 1))] * 10) / 10;
  const report = {
    generated,
    in: { sections: tramRows.length, byType: tally(tramRows, (r) => r.TIPUS_TRAM), hours: horariRows.length, rates: tarifaRows.length, osmWays: osm.elements.length, blocks: blocks.length },
    placement: { pieces: trams.length, sections: new Set(trams.map((t) => t.id)).size, sectionSidesOnBlocks: sections.length,
      sidedByTheirNumber: sections.filter((s) => s.byParity).length,
      placed: placed.length, byType: placedByType, onTheirOwnStreet: named, onAnotherStreet: placed.length - named, unplaced: unplaced.length,
      unplacedByType: tally(unplaced, (u) => u.tram.type), unplacedWhy: tally(unplaced, (u) => u.why), unplacedExamples: unplaced.slice(0, 12).map((u) => `${u.tram.id} ${u.tram.street} ${u.tram.number || ''} (${u.tram.type}): ${u.why}`),
      distanceFromCenterline: { p10: q(0.1), median: q(0.5), p90: q(0.9) }, droppedNoCoordinates: dropped.length },
    sides: { withSections: bySide.size, drawn: sideOut.size, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why), skippedExamples: skipped.slice(0, 12),
      byKind: counts, byType, byRate, hours: tally([...sideOut.values()], (v) => v.hours),
      beachSeasons: { sides: beach.length, note: 'H29 on Avinguda d\'Icària and Carrer de Salvador Espriu: every day 9 to 20 April to September, the off-season hours October to March (BSM)', examples: beach.slice(0, 6) } },
    out: { blocks: out.length, sides, bothSides: out.filter((x) => x.d.length === 2).length, noStreetName: noName, noParity, parityConflicts: parityConflicts.length, parityConflictExamples: parityConflicts.slice(0, 8),
      noNeighborhood: out.filter((x) => !x.h).length },
    rates: Object.fromEntries(Object.entries(paid).map(([k, v]) => [k, `${v.rate.join(' to ')} an hour (Eco to no label), ${v.max / 60} h at most`])),
    holidays: { count: Object.keys(holidays).length, source: PAGES.holidays },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), ${placed.length} of ${trams.length} sections placed,`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
