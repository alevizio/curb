#!/usr/bin/env node
// Madrid (Ayuntamiento de Madrid, Spain) for CURB: the SER (Servicio de Estacionamiento Regulado), the City's paid street
// parking, side by side (research in docs/multi-city/madrid.md). Builds data/madrid/ from:
//
//   1. "SER. Calles y número de plazas" (datos.madrid.es, CC BY 4.0, credit "Ayuntamiento de Madrid"): one point per building
//      number with its street, number, the colour of its spaces (blue, green, high rotation, long stay, hospital), line or
//      angle parking and how many spaces; ETRS89 UTM 30N, "approximately the middle of the stretch the meter serves".
//   2. "Zonas del SER" (the same portal, CC BY 4.0): each street's odd and even number ranges and the SER zone (its barrio) of
//      each, which the build checks the points against.
//   3. "Multas de circulación: detalle" (the same portal, CC BY 4.0): every fine of a month with its hour and address; the SER's
//      own fines for no ticket or overstaying check the hours and the sides (report.json).
//   4. OpenStreetMap (ODbL, © OpenStreetMap contributors) for the street centerlines: a block is an OSM road cut at every junction
//      with another road (scripts/cities/barcelona.mjs blocksOf), its id the OSM nodes at its two ends. data/madrid/segments.json
//      is then a derived database of OpenStreetMap, offered under the ODbL.
//   5. Holidays: Spain's and the Comunidad de Madrid's from the BOE's yearly list (scripts/cities/valencia.mjs boeHolidays), and
//      the City's two local days.
//   6. Hours, maximum stays and rates: the City's SER pages (madrid.es) and the Ordenanza Fiscal Reguladora de la Tasa por
//      Estacionamiento de Vehículos en Determinadas Zonas de la Capital (its 2026 text, art. 6).
//
// What an ordinary car (no resident permit) may do, by the colour of the space (madrid.es):
//   Azul (blue)      anyone pays, 4 hours at most                                                    → paid (flag 128)
//   Verde (green)    residents of the barrio first; anyone else pays more, 2 hours at most             → paid (flag 128)
//   Naranja          the long stay areas (Ámbito Diferenciado Disuasorio): 0.50 € an hour, the whole day  → paid (flag 128)
//   Rojo             the hospital area (Ámbito Diferenciado Hospitalario, La Paz): 4 hours at most     → paid (flag 128)
//   Alta Rotación    45 minutes at most, priced by the 45 minutes: no "an hour" for the card             → left out
// Hours, for every colour: Monday to Friday 9 to 21, Saturday 9 to 15; in August Monday to Saturday 9 to 15; on 24 and 31
// December 9 to 15; free on Sundays and holidays. The price goes by the car's environmental label.
//
// Run: node scripts/cities/madrid.mjs [--refresh]   (inputs cached in private/cache/madrid/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blocksOf } from './barcelona.mjs';
import { boeHolidays, englishHolidays, fetchRetry, overpass } from './valencia.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/madrid/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/madrid/';
const log = (...a) => console.error('[madrid]', ...a);

const DATOS = 'https://datos.madrid.es/dataset/';
export const SOURCES = {
  ser: { url: DATOS + '218228-0-ser-calles/resource/218228-1-ser-calles-csv/download/calles-ser-2026-11-30.csv', page: DATOS + '218228-0-ser-calles', file: 'calles-ser.csv' },
  zones: { url: DATOS + '200077-0-zona-ser/resource/200077-0-zona-ser-csv/download/200077-0-zona-ser-csv.csv', page: DATOS + '200077-0-zona-ser', file: 'zona-ser.csv' },
  // two months of fines (the newest the City has published, May and June 2026) and August 2025, the month of short hours
  fines: { page: DATOS + '210104-0-multas-circulacion-detalle', months: {
    '2026-05': DATOS + '210104-0-multas-circulacion-detalle/resource/210104-385-multas-circulacion-detalle/download/202605detalle.csv',
    '2026-06': DATOS + '210104-0-multas-circulacion-detalle/resource/210104-387-multas-circulacion-detalle/download/202606detalle.csv',
    '2025-08': DATOS + '210104-0-multas-circulacion-detalle/resource/210104-2-multas-circulacion-detalle-csv/download/210104-2-multas-circulacion-detalle-csv.csv' } },
  osm: { file: 'osm-ways.json',
    query: '[out:json][timeout:300];way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian)$"](40.372,-3.75,40.495,-3.634);out body geom;' },
  boe2026: { url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-21667', file: 'boe-2026.html' },
  boe2027: { url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-21254', file: 'boe-2027.html' },
};
// The City's own pages behind the rules (read 15 December 2026; madrid.es answers 403 to scripts, so they were read in a browser)
export const PAGES = {
  hours: 'https://www.madrid.es/portales/munimadrid/es/Inicio/Movilidad-y-transportes/Servicio-de-Estacionamiento-Regulado-SER-Horario-delimitacion-territorial-y-ambitos-diferenciados-/?vgnextfmt=default&vgnextoid=6f18e4ce78dd6410VgnVCM1000000b205a0aRCRD&vgnextchannel=220e31d3b28fe410VgnVCM1000000b205a0aRCRD',
  ordinance: 'https://sede.madrid.es/eli/es-md-01860896/odnz/1998/12/18/(22)/con/20251010/spa/html',
  local2027: 'https://diario.madrid.es/blog/2026/10/10/calendario-laboral-2027-todos-los-dias-festivos-en-la-ciudad-de-madrid/',
};

// ---------- the rules ----------------------------------------------------------------------------------------

export const FLAG = { PAID: 128, CITY_DAYS: 16 };
const MON_FRI = [1, 2, 3, 4, 5];
export const AUGUST = 128, NOT_AUGUST = 4095 - 128;   // months, bit 0 = January
// 24 and 31 December, 9 to 15 (madrid.es: "Los días 24 y 31 de diciembre: de 9 a 15 horas"), on the weekdays they fall on; the
// weekday rule stops those days (flag 16, city.json cityHolidays) and a rule on the listed dates takes over
export const SHORT_DAYS = ['2026-12-24', '2026-12-31', '2027-12-24', '2027-12-31'];
export const CITY_DAYS = { '2026-12-24': 'Christmas Eve (the SER until 3 PM)', '2026-12-31': 'New Year\'s Eve (the SER until 3 PM)',
  '2027-12-24': 'Christmas Eve (the SER until 3 PM)', '2027-12-31': 'New Year\'s Eve (the SER until 3 PM)' };
/** A paid side's rules (the same hours for every colour, the rate named at rule[7]): Monday to Friday 9 to 21 except in August
 *  (stopped on 24 and 31 December), Monday to Friday 9 to 15 in August, Saturday 9 to 15, and 9 to 15 on those two days. */
export function serRules(rate) {
  return [...MON_FRI.map((d) => [d, 9, 21, 31, NOT_AUGUST, FLAG.PAID | FLAG.CITY_DAYS, 0, rate]),
    ...MON_FRI.map((d) => [d, 9, 15, 31, AUGUST, FLAG.PAID, 0, rate]),
    [6, 9, 15, 31, 0, FLAG.PAID, 0, rate],
    [-1, 9, 15, 0, 0, FLAG.PAID, 'short', rate]];
}
/** Each colour's base rate for its first hour and its longest stay (Ordenanza Fiscal art. 6.1; madrid.es), and the card's zone. */
export const RATES = {
  Azul: { key: 'azul', base: 1.10, max: 240, zone: 'Plaza azul (visitors)' },
  Verde: { key: 'verde', base: 2.05, max: 120, zone: 'Plaza verde (residents first)' },
  Naranja: { key: 'disuasorio', base: 0.50, max: 720, zone: 'Long stay area' },
  Rojo: { key: 'hospital', base: 0.60, max: 240, zone: 'Hospital area' },
};
// art. 6.6: by environmental label, ECO 75% less, C 10% less (until 31 December 2026), B 20% more; 0 Emisiones don't pay (not
// subject to the SER). The card's span: ECO to B, which the C label's change in 2027 leaves as it is.
export const LABELS = { ECO: -0.75, B: 0.20 };
/** art. 6.7.c: the euro's own rounding to cents, then to the nearest five cents. */
export function labelRate(base, pct) {
  const cents = Math.round(base * (1 + pct) * 100);
  return Math.round(cents / 5) * 5 / 100;
}
const euro = (v) => '€' + v.toFixed(2);
export const paidEntry = (r) => ({ rate: [euro(labelRate(r.base, LABELS.ECO)), euro(labelRate(r.base, LABELS.B))], max: r.max, zone: r.zone });

// ---------- the City's coordinates and names --------------------------------------------------------------------

/** ETRS89 UTM zone 30N → [lon, lat] (GRS80; ETRS89 and WGS84 agree to well under a metre here). */
export function utmToLonLat(E, N, zone = 30) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const x = E - 500000, mu = N / k0 / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1), N1 = a / Math.sqrt(1 - e2 * s * s), T1 = t * t, C1 = ep2 * c * c;
  const R1 = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = ((zone - 1) * 6 - 177) * Math.PI / 180 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
  return [lon * 180 / Math.PI, lat * 180 / Math.PI];
}
const ws = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’'·.]/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
const GENERIC = new Set(['CALLE', 'AVENIDA', 'PLAZA', 'PASEO', 'GLORIETA', 'RONDA', 'TRAVESIA', 'CAMINO', 'CARRERA', 'COSTANILLA', 'CUESTA', 'PASAJE',
  'CALLEJON', 'CARRETERA', 'BULEVAR', 'PLAZUELA', 'VIA', 'AUTOVIA', 'GRAN', 'PARQUE', 'ESCALINATA', 'ACCESO', 'SENDA', 'PUENTE', 'ARROYO', 'CANAL',
  'GALERIA', 'PASADIZO', 'PLAZOLETA', 'DE', 'DEL', 'LA', 'LAS', 'LOS', 'EL', 'Y', 'SAN', 'SANTA', 'SANTO']);
export const nameKey = (s) => plain(s).split(' ').filter((w) => w && !GENERIC.has(w)).join(' ');
/** The City's street ("BRAVO MURILLO, CALLE, DE") → its name part, which nameKey matches to OSM's "Calle de Bravo Murillo". */
export const streetName = (calle) => ws(String(calle).split(',')[0]);
/** A building number's numeric part ("22 B" → 22; "Sin asignar" → null). */
export function numberOf(s) { const m = /^\s*(\d+)/.exec(String(s ?? '')); return m && +m[1] > 0 ? +m[1] : null; }
/** A cross street as the card's line says it: "Calle de Alcalá" → "Alcalá", "Avenida de América" → "Av. de América". */
export function shortName(s) {
  const t = ws(s);
  const m = /^Calle (?:de los |de las |de la |del |de )(.+)$/i.exec(t) || /^Calle (.+)$/i.exec(t);
  if (m) return m[1];
  return t.replace(/^Avenida /i, 'Av. ').replace(/^Paseo /i, 'P.º ').replace(/^Plaza /i, 'Pl. ').replace(/^Glorieta /i, 'Gta. ').replace(/^Travesía /i, 'Trav. ');
}
/** A fine's address ("CL AVIADOR ZORITA 8", "PO CASTELLANA 141", "CL JULIAN BESTEIRO 19 F") → { key, number } or null. */
export function fineAddress(lugar) {
  const m = /^(?:(?:CL|PO|AV|PZ|RO|TR|CU|PJ|GT|GV|CM|CS|CR|CTRA|PQ|CJ) )?(.+?) F?(\d+)(?:\s*[A-Z]{1,3})?$/.exec(ws(lugar));
  return m ? { key: nameKey(m[1].replace(/\bGEN\b\.?/, 'GENERAL')), number: +m[2] } : null;
}

// ---------- geometry (metres around the Puerta del Sol) --------------------------------------------------------

const LAT0 = 40.4168, LON0 = -3.7038, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111050;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/**
 * The points → blocks of their own street: each goes to the nearest block whose names match its street within `maxD` m;
 * `off` is how far it lies off the line, left (+) or right (-) looking along the block. A point no block of its street is near
 * (a street OpenStreetMap names otherwise, a motorway's lane) is left unplaced.
 */
export function placePoints(points, blocks, { maxD = 40 } = {}) {
  const CELL = 50, cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy);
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
  for (const pt of points) {
    const m = xy(pt.ll);
    let best = null;
    for (const [x1, y1, x2, y2, b] of grid.get(cell(m[0]) + ',' + cell(m[1])) || []) {
      if (!pt.key || !b.keys.includes(pt.key)) continue;
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const u = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - u * dx, m[1] - y1 - u * dy);
      if (d <= maxD && (!best || d < best.d)) best = { d, b, off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d };
    }
    if (best) placed.push({ pt, block: best.b, off: best.off, d: best.d });
    else unplaced.push(pt);
  }
  return { placed, unplaced };
}
/**
 * Each point's side. Madrid numbers one side of a street odd and the other even, and a point lies on the stretch of curb its
 * meter serves: a point `sure` m or more off the centerline is on that side; one closer (a narrow street, a line drawn off the
 * middle) takes the side its number's parity is on in that block, as the points clearly off the line show it (80% of their
 * spaces agreeing), else the side it lies on. Returns the points with `side`, `byParity`, and the blocks' fit:
 * { blocks, agree, spaces, spacesAgree } over the points clearly off the line.
 */
export function pointSides(placed, { sure = 2 } = {}) {
  const votes = new Map();
  for (const p of placed) {
    if (!p.pt.number || Math.abs(p.off) < sure) continue;
    const side = p.off > 0 ? 'L' : 'R', oddSide = p.pt.number % 2 ? side : side === 'L' ? 'R' : 'L';
    if (!votes.has(p.block.id)) votes.set(p.block.id, { L: 0, R: 0 });
    votes.get(p.block.id)[oddSide] += p.pt.spaces || 1;
  }
  const oddOf = (id) => { const v = votes.get(id); if (!v) return null; const t = v.L + v.R; return v.L >= 0.8 * t ? 'L' : v.R >= 0.8 * t ? 'R' : null; };
  const out = placed.map((p) => {
    const geo = p.off > 0 ? 'L' : 'R', odd = Math.abs(p.off) < sure && p.pt.number ? oddOf(p.block.id) : null;
    const side = odd ? (p.pt.number % 2 ? odd : odd === 'L' ? 'R' : 'L') : geo;
    return { ...p, side, byParity: side !== geo };
  });
  let agree = 0, spaces = 0, spacesAgree = 0;
  for (const v of votes.values()) { const t = v.L + v.R, mx = Math.max(v.L, v.R); spaces += t; spacesAgree += mx; if (mx >= 0.8 * t) agree++; }
  return { points: out, fit: { blocks: votes.size, agree, spaces, spacesAgree } };
}

// ---------- each side's rule -----------------------------------------------------------------------------------

export const COLOURS = { '043000255 Azul': 'Azul', '077214010 Verde': 'Verde', '255140000 Naranja': 'Naranja', '255000000 Rojo': 'Rojo', '081209246 Alta Rotación': 'Alta' };
export const MIN_SPACES = 2;   // a side needs two spaces of a colour (a lone space at a corner is often the cross street's)
/** A side's points → { colour, spaces, mixed } of the colour with most of its spaces, or { skip }. */
export function sideColour(points) {
  const by = {};
  for (const p of points) by[p.pt.colour] = (by[p.pt.colour] || 0) + (p.pt.spaces || 1);
  const cs = Object.keys(by).sort((a, b) => by[b] - by[a] || a.localeCompare(b));
  if (!cs.length || by[cs[0]] < MIN_SPACES) return { skip: 'fewer than two spaces' };
  if (cs[0] === 'Alta') return { skip: 'high rotation spaces (45 minutes at most, priced by the 45 minutes)' };
  if (!RATES[cs[0]]) return { skip: `colour ${cs[0]} not read` };
  const total = cs.reduce((t, c) => t + by[c], 0);
  return { colour: cs[0], spaces: by[cs[0]], mixed: by[cs[0]] < 0.75 * total };
}

// ---------- the City's fines, against the map ----------------------------------------------------------------------

/** One month's fines file (latin1, ';', NUL bytes in some rows) → the SER's fines for no ticket (90 €) and for overstaying (30 €). */
export function serFines(text) {
  const out = [];
  for (const line of String(text).replace(/\0/g, '').split(/\r?\n/).slice(1)) {
    const r = line.split(';');
    if (r.length < 14 || ws(r[8]) !== 'SER') continue;
    const what = /SIN LA CORRESPONDIENTE AUTORIZACI/.test(r[9]) ? 'noTicket' : /REBASA/.test(r[9]) ? 'overstay' : null;
    if (!what) continue;
    const h = /^(\d{1,2})\.(\d{2})$/.exec(ws(r[4]));
    out.push({ what, hour: h ? +h[1] + +h[2] / 60 : null, amount: +ws(r[5]), address: fineAddress(r[1]) });
  }
  return out;
}

// ---------- build ----------------------------------------------------------------------------------------------

async function cached(name, fetcher, refresh, enc = 'utf8') {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return fs.readFileSync(f, enc);
  log('fetching', name, '…');
  const v = Buffer.from(await fetcher());
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, v);
  return v.toString(enc);
}
const bytes = async (url) => (await fetchRetry(url)).arrayBuffer();
const csvRows = (t) => String(t).split(/\r?\n/).filter(Boolean).map((l) => l.split(';').map((c) => c.replace(/^"|"$/g, '').trim()));
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const LOCAL = { '2026-05-15': 'San Isidro', '2026-11-09': 'Our Lady of La Almudena', '2027-05-15': 'San Isidro', '2027-11-09': 'Our Lady of La Almudena' };

async function main() {
  const refresh = process.argv.includes('--refresh');
  const serText = await cached(SOURCES.ser.file, () => bytes(SOURCES.ser.url), refresh, 'latin1');
  const zoneText = await cached(SOURCES.zones.file, () => bytes(SOURCES.zones.url), refresh, 'latin1');
  const osm = JSON.parse(await cached(SOURCES.osm.file, async () => new TextEncoder().encode(await overpass(SOURCES.osm.query)), refresh));
  const boe = { 2026: await cached(SOURCES.boe2026.file, () => bytes(SOURCES.boe2026.url), refresh), 2027: await cached(SOURCES.boe2027.file, () => bytes(SOURCES.boe2027.url), refresh) };
  const fines = {};
  for (const [m, url] of Object.entries(SOURCES.fines.months)) fines[m] = serFines(await cached(`multas-${m}.csv`, () => bytes(url), refresh, 'latin1'));

  // 1. the points
  const [head, ...rows] = csvRows(serText);
  const need = ['gis_x', 'gis_y', 'barrio', 'calle', 'numero_finca', 'color', 'bateria_linea', 'numero_plazas'];
  const missing = need.filter((k) => !head.includes(k));
  if (missing.length || rows.length < 30000) throw new Error(`SER calles: ${rows.length} rows, missing ${missing.join(', ') || 'nothing'} (the file changed)`);
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  const points = rows.map((r) => {
    const colour = COLOURS[r[col.color]];
    if (!colour) throw new Error(`SER calles: colour "${r[col.color]}" not read`);
    return { ll: utmToLonLat(+r[col.gis_x], +r[col.gis_y]), street: streetName(r[col.calle]), key: nameKey(streetName(r[col.calle])), number: numberOf(r[col.numero_finca]),
      colour, spaces: +r[col.numero_plazas] || 0, barrio: r[col.barrio], codBarrio: r[col.cod_barrio] };
  });
  log(`${points.length} SER points (${Object.entries(tally(points, (p) => p.colour)).map(([k, v]) => `${k} ${v}`).join(', ')}), ${osm.elements.length} OSM ways`);

  // 2. the blocks and each point's side
  const blocks = blocksOf(osm.elements);
  const tags = new Map(osm.elements.map((w) => [w.id, w.tags || {}]));
  for (const b of blocks) { const t = tags.get(b.way) || {}; b.keys = [...new Set([t.name, t['name:es'], t.alt_name, t.old_name, t.official_name].filter(Boolean).map(nameKey).filter(Boolean))]; }
  const { placed, unplaced } = placePoints(points, blocks);
  const { points: sided, fit } = pointSides(placed);
  const bySide = new Map();
  for (const p of sided) { const k = p.block.id + '|' + p.side; if (!bySide.has(k)) bySide.set(k, []); bySide.get(k).push(p); }

  // 3. each side's colour and rules
  const sideOut = new Map(), skipped = [], mixed = [];
  for (const [k, list] of bySide) {
    const c = sideColour(list);
    if (c.skip) { skipped.push({ side: k, why: c.skip, spaces: list.reduce((t, p) => t + p.pt.spaces, 0) }); continue; }
    if (c.mixed) mixed.push(`${list[0].pt.street} (${k})`);
    sideOut.set(k, { colour: c.colour, rules: serRules(RATES[c.colour].key), list });
  }

  // 4. blocks out
  const at = new Map();
  for (const b of blocks) for (const n of b.ends) { if (!at.has(n)) at.set(n, []); at.get(n).push(b); }
  const cross = (b, n) => [...new Set((at.get(n) || []).filter((o) => o !== b && o.name && nameKey(o.name) !== nameKey(b.name)).map((o) => o.name))].sort()[0] || '';
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const out = [], byColour = {}, parityConflicts = [];
  let noParity = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id);
    const all = sides.flatMap(([, v]) => v.list);
    // the odd side: the side whose numbers are odd (80% of a side's numbers agreeing)
    const parity = {};
    for (const [lr, v] of sides) {
      const nums = v.list.map((p) => p.pt.number).filter(Boolean), odd = nums.filter((n) => n % 2).length;
      if (nums.length) parity[lr] = odd >= 0.8 * nums.length ? 'odd' : nums.length - odd >= 0.8 * nums.length ? 'even' : 'mixed';
    }
    const lrs = Object.keys(parity).filter((lr) => parity[lr] !== 'mixed');
    let o = null;
    if (lrs.length === 2 && parity.L !== parity.R) o = parity.L === 'odd' ? 'L' : 'R';
    else if (lrs.length === 1 && Object.keys(parity).length === 1) o = parity[lrs[0]] === 'odd' ? lrs[0] : lrs[0] === 'L' ? 'R' : 'L';
    if (lrs.length === 2 && parity.L === parity.R) parityConflicts.push(`${b.name} (${id})`);
    if (!o) noParity++;
    const nums = all.map((p) => p.pt.number).filter(Boolean);
    const hood = Object.entries(tally(all, (p) => p.pt.barrio)).sort((x, y) => y[1] - x[1])[0][0];
    const label = (lr) => (o ? (lr === o ? 'Odd side' : 'Even side') : compass(b.coords, lr) + ' side');
    out.push({ c: id, s: b.name, l: [cross(b, b.ends[0]), cross(b, b.ends[1])].filter(Boolean).map(shortName).join(' - '), ...(hood ? { h: hood } : {}),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: sides.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, v]) => { byColour[v.colour] = (byColour[v.colour] || 0) + 1; return [lr, label(lr), v.rules]; }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  // 5. the zone table: each point's number in its street's odd or even range, and that range's zone its own barrio
  const zr = csvRows(zoneText).slice(1);
  const ranges = new Map();
  for (const r of zr) { const k = nameKey(r[3]); if (!ranges.has(k)) ranges.set(k, []); ranges.get(k).push({ type: r[4], from: +r[6], to: +r[8], zone: String(+r[10]) }); }
  const zoneCheck = { inRange: 0, sameBarrio: 0, noRange: 0, noStreet: 0, noNumber: 0 };
  for (const p of points) {
    if (!p.number) { zoneCheck.noNumber++; continue; }
    const rs = ranges.get(p.key);
    if (!rs) { zoneCheck.noStreet++; continue; }
    const z = rs.find((r) => r.type === (p.number % 2 ? 'impar' : 'par') && r.from <= p.number && p.number <= r.to);
    if (!z) { zoneCheck.noRange++; continue; }
    zoneCheck.inRange++;
    if (z.zone === String(+p.codBarrio)) zoneCheck.sameBarrio++;
  }

  // 6. the City's fines: their hours against the SER's, and their addresses against the sides drawn (a fine names the building
  // the car stood at; the SER's point for that stretch names one of its numbers: the nearest of the same parity, 10 numbers at most)
  const drawnBy = new Map();   // street key → [[number, drawn?], ...] of its placed points
  for (const p of sided) {
    if (!p.pt.number) continue;
    if (!drawnBy.has(p.pt.key)) drawnBy.set(p.pt.key, []);
    drawnBy.get(p.pt.key).push([p.pt.number, sideOut.has(p.block.id + '|' + p.side)]);
  }
  const onDrawnSide = (a) => {
    let best = null;
    for (const [n, drawn] of (a && drawnBy.get(a.key)) || []) if (n % 2 === a.number % 2 && Math.abs(n - a.number) <= 10 && (!best || Math.abs(n - a.number) < best[0])) best = [Math.abs(n - a.number), drawn];
    return !!best && best[1];
  };
  const finesCheck = {};
  for (const [m, list] of Object.entries(fines)) {
    const aug = m.endsWith('-08'), inHours = (h) => h != null && h >= 9 && h < (aug ? 15 : 21);
    const noTicket = list.filter((f) => f.what === 'noTicket');
    const onMap = noTicket.filter((f) => onDrawnSide(f.address)).length;
    finesCheck[m] = { serFines: list.length, noTicket: noTicket.length, overstay: list.length - noTicket.length,
      amounts: tally(list, (f) => `${f.what} ${f.amount}`), inTheSerHours: list.filter((f) => inHours(f.hour)).length,
      hours: tally(list, (f) => (f.hour == null ? 'none' : String(Math.floor(f.hour)).padStart(2, '0'))),
      noTicketAtAnAddressCurbDraws: onMap, noTicketAtAnAddressCurbDrawsShare: +(onMap / Math.max(1, noTicket.length)).toFixed(3) };
  }

  // 7. holidays: Spain's and the Comunidad de Madrid's (BOE), and the City's two
  const holidays = Object.fromEntries(Object.entries({ ...englishHolidays({ ...boeHolidays(boe[2026], 2026, /Madrid/), ...boeHolidays(boe[2027], 2027, /Madrid/) }), ...LOCAL }).sort());
  const years = tally(Object.keys(holidays), (d) => d.slice(0, 4));
  if (years['2026'] !== 14 || years['2027'] !== 14) throw new Error(`holidays: ${JSON.stringify(years)}, Madrid has 14 a year (12 + 2 local): the BOE page changed`);

  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, x) => s + x.d.length, 0);
  const paid = Object.fromEntries(Object.values(RATES).map((r) => [r.key, paidEntry(r)]));
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); the SER\'s paid sides (flag 128, the rate named by rule[7] in `paid`; flag 16: stopped on 24 and 31 December, city.json cityHolidays, when the listed `short` dates rule takes over); a side not listed is unknown',
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright), the blocks and their lines; the SER\'s spaces are the Ayuntamiento de Madrid\'s (datos.madrid.es, CC BY 4.0)',
      sources: [SOURCES.ser.page, SOURCES.zones.page, SOURCES.fines.page, 'https://www.openstreetmap.org/copyright'] },
    paid,
    dates: { short: SHORT_DAYS },
    b: out,
  };
  const city = {
    id: 'madrid', name: 'Madrid', region: 'Spain', tz: 'Europe/Madrid',
    center: [40.4265, -3.7005], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: SOURCES.boe2027.url, holidayRule: 'all',
    cityHolidays: CITY_DAYS, cityHolidaysSource: PAGES.hours,
    fine: '€90', tow: null, fineSource: SOURCES.fines.page,
    fineNote: 'The SER\'s fine for no ticket, half if paid within 20 days. Up to an hour past your ticket can be paid at the meter for €4; overstaying longer is a €30 fine',
    agency: 'Ayuntamiento de Madrid (Servicio de Estacionamiento Regulado)',
    scheduleUrl: PAGES.hours,
    portal: 'https://datos.madrid.es/', currency: 'EUR',
    kinds: true,
    languages: ['es-ES', 'en'],
    sources: [
      { name: 'Servicio de Estacionamiento Regulado (SER): calles y número de plazas, datos.madrid.es', url: SOURCES.ser.page, license: 'CC BY 4.0, Ayuntamiento de Madrid', fetched: fetched(SOURCES.ser.file) },
      { name: 'Zonas del Servicio de Estacionamiento Regulado (SER), datos.madrid.es', url: SOURCES.zones.page, license: 'CC BY 4.0, Ayuntamiento de Madrid', fetched: fetched(SOURCES.zones.file) },
      { name: 'Multas de circulación: detalle (the check of the hours and sides), datos.madrid.es', url: SOURCES.fines.page, license: 'CC BY 4.0, Ayuntamiento de Madrid', fetched: fetched('multas-2026-06.csv') },
      { name: 'OpenStreetMap streets (the blocks the SER\'s spaces are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors; data/madrid/segments.json is offered under the ODbL', derived: true, fetched: fetched(SOURCES.osm.file) },
      { name: 'SER: horario, delimitación territorial y ámbitos diferenciados (madrid.es)', url: PAGES.hours, license: 'City page', fetched: '2026-12-15' },
      { name: 'Ordenanza Fiscal Reguladora de la Tasa por Estacionamiento de Vehículos en Determinadas Zonas de la Capital (2026 text)', url: PAGES.ordinance, license: 'City regulation', fetched: '2026-12-15' },
      { name: 'Fiestas laborales 2026 and 2027 (BOE), and the City\'s local days', url: SOURCES.boe2027.url, license: 'Official gazette', fetched: fetched(SOURCES.boe2027.file) },
    ],
    credit: 'Data: Ayuntamiento de Madrid, datos.madrid.es (CC BY 4.0). Streets: © OpenStreetMap contributors (ODbL)',
    creditUrl: 'https://datos.madrid.es/',
    paidNote: 'Pay at the meter or in an app with your plate · the price goes by your car\'s environmental label (0 Emisiones park free), and in blue spaces rises after the first hour',
    paidAfterpass: 'The sign and the meter win.',
    words: {
      what: 'parking rules', tagline: 'the SER\'s blue and green spaces',
      rule: 'Inside Madrid\'s SER area every space on the street is paid, Monday to Friday 9 AM to 9 PM and Saturday 9 AM to 3 PM (in August and on 24 and 31 December, 9 AM to 3 PM). Anyone may park in a blue space for up to 4 hours; green spaces are for the barrio\'s residents first, and anyone else pays more, 2 hours at most. The price goes by the car\'s environmental label. Sundays and holidays are free.',
      afterpass: 'The sign and the meter win.',
      dataNotes: 'The curbs come from the City\'s SER spaces (datos.madrid.es), one point per building number, each placed on the side of the OpenStreetMap street it lies on, or by its number\'s side where it lies on the line; a side shows the colour of most of its spaces. High rotation spaces are left out, and a street the map leaves blank is not in the data, not free.',
      alerts: 'SER sides are paid, not closed: they have no alerts.',
      holidays: 'The SER is free on Spain\'s, the Comunidad de Madrid\'s and the City\'s holidays, 14 a year, and on Sundays. On 24 and 31 December it runs 9 AM to 3 PM.',
      faq: [
        ['Where and when do you pay?', 'Everywhere inside the SER area: Monday to Friday 9 AM to 9 PM and Saturday 9 AM to 3 PM; in August, Monday to Saturday 9 AM to 3 PM, and on 24 and 31 December 9 AM to 3 PM. Sundays and holidays are free.'],
        ['How much is it?', 'It goes by your car\'s environmental label: a blue space costs €0.30 (ECO) to €1.30 (B) the first hour, and more each hour after, up to 4 hours; a green space €0.50 to €2.45 an hour, 2 hours at most. 0 Emisiones cars don\'t pay. C label cars pay the base rate: their 10% discount ended on 31 December 2026.'],
        ['What if I stay too long?', 'Up to an hour past your ticket can be settled at the meter for €4. Past that, or with no ticket, the fine is €30 or €90, half if paid within 20 days.'],
      ],
    },
    og: { h1: 'Sabe dónde<br>aparcar en<br>Madrid', h1Size: 62, sub: 'Las plazas azules y verdes del SER, calle por calle, con su horario y su precio.',
      from: 'con datos del Ayuntamiento', no: 'PLAZA<br>VERDE', days: 'LUNES A VIERNES', time: '9 <span class="to">a</span> 21 <small>H</small>', tow: '',
      plate: 'De pago <em>hasta 21 h</em>' },
    words_es: {
      rule: 'Dentro del área del SER de Madrid todas las plazas de la calle son de pago, de lunes a viernes de 9 a 21 h y los sábados de 9 a 15 h (en agosto y el 24 y el 31 de diciembre, de 9 a 15 h). En las plazas azules aparca cualquiera hasta 4 horas; las verdes son primero para los residentes del barrio, y el resto paga más, 2 horas como máximo. El precio depende de la etiqueta ambiental del coche. Domingos y festivos, gratis.',
      afterpass: 'La señal y el parquímetro mandan.',
      paidAfterpass: 'La señal y el parquímetro mandan.',
      paidNote: 'Paga en el parquímetro o con una app con tu matrícula · el precio depende de la etiqueta ambiental del coche (los 0 Emisiones no pagan) y en las plazas azules sube después de la primera hora',
      dataNotes: 'Las aceras salen de las plazas del SER del Ayuntamiento (datos.madrid.es), un punto por número de portal, cada uno en la acera de la calle de OpenStreetMap en la que está, o en la de su número si está sobre el eje; cada acera muestra el color de la mayor parte de sus plazas. Las plazas de alta rotación no se incluyen, y una calle que el mapa deja en blanco no está en los datos, no es gratis.',
      zones: { 'Plaza azul (visitors)': 'Plaza azul (visitantes)', 'Plaza verde (residents first)': 'Plaza verde (prioridad para residentes)', 'Long stay area': 'Ámbito disuasorio (larga estancia)', 'Hospital area': 'Ámbito hospitalario' },
      tagline: 'las plazas azules y verdes del SER',
      alerts: 'Las aceras del SER son de pago, no se cierran: no tienen alertas.',
      credit: 'Datos: Ayuntamiento de Madrid, datos.madrid.es (CC BY 4.0). Calles: © colaboradores de OpenStreetMap (ODbL)',
    },
  };
  const dist = placed.map((p) => p.d).sort((x, y) => x - y), q = (f) => Math.round(dist[Math.floor(f * (dist.length - 1))] * 10) / 10;
  const report = {
    generated,
    in: { points: points.length, spaces: points.reduce((t, p) => t + p.spaces, 0), byColour: tally(points, (p) => p.colour), osmWays: osm.elements.length, blocks: blocks.length },
    placement: { placed: placed.length, spacesPlaced: placed.reduce((t, p) => t + p.pt.spaces, 0), unplaced: unplaced.length, unplacedStreets: Object.fromEntries(Object.entries(tally(unplaced, (p) => p.street)).sort((a, b) => b[1] - a[1]).slice(0, 25)),
      distanceFromCenterline: { p10: q(0.1), median: q(0.5), p90: q(0.9) }, withinTwoMetres: placed.filter((p) => p.d < 2).length,
      sidedByTheirNumber: sided.filter((p) => p.byParity).length,
      parityFit: { ...fit, note: 'blocks whose points lie 2 m or more off the line: how many have one odd side for 80% of their spaces, and the share of spaces on the side their number\'s parity has there', spacesShare: +(fit.spacesAgree / Math.max(1, fit.spaces)).toFixed(3) } },
    zoneTable: { ...zoneCheck, note: 'each point\'s number against its street\'s odd or even ranges in "Zonas del SER"; sameBarrio: the range\'s zone is the point\'s own barrio' },
    sides: { withPoints: bySide.size, drawn: sideOut.size, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why),
      highRotationSpacesLeftOut: skipped.filter((s) => /high rotation/.test(s.why)).reduce((t, s) => t + s.spaces, 0),
      byColour, mixedColours: mixed.length, mixedExamples: mixed.slice(0, 8) },
    out: { blocks: out.length, sides, bothSides: out.filter((x) => x.d.length === 2).length, noParity, parityConflicts: parityConflicts.length, parityConflictExamples: parityConflicts.slice(0, 8) },
    fines: { ...finesCheck, note: 'the SER\'s own fines (denunciante SER) for no ticket (90 €) and overstaying (30 €): their hours against the SER\'s (9 to 21, in August 9 to 15; the file has no day, so Saturday\'s 15 to 21 can\'t be told apart), and the no ticket fines whose address (street and number) is a point CURB placed on a side it draws' },
    rates: Object.fromEntries(Object.entries(paid).map(([k, v]) => [k, `${v.rate.join(' to ')} the first hour (ECO to B label), ${v.max / 60} hours at most`])),
    holidays: { count: Object.keys(holidays).length, source: [SOURCES.boe2026.url, SOURCES.boe2027.url, PAGES.local2027] },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(byColour).map(([k, v]) => `${k} ${v}`).join(', ')}), ${placed.length} of ${points.length} points placed,`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
