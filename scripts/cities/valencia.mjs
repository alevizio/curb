#!/usr/bin/env node
// València (Ajuntament de València, Spain) for CURB: the ORA, the City's regulated street parking, side by side (research in
// docs/multi-city/valencia.md). Builds data/valencia/ from:
//
//   1. The ORA's road markings (València Open Data, CC BY 4.0, credit "Ajuntament de València"): every painted stroke of the
//      ORA bays, with its colour and the street it is on. The City publishes the same 33,423 lines twice: "Aparcamientos ORA"
//      (geoportal layer 205, colour only) and inside "Señalización Horizontal" (layer 238, the ORA groups, with the street):
//      the build reads layer 238's ORA groups, which are layer 205's lines to the vertex.
//   2. The City's districts and barrios (the same portal, CC BY 4.0): the blue zone's rate goes by district, each block's `h`.
//   3. OpenStreetMap (ODbL, © OpenStreetMap contributors) for the street centerlines the strokes are placed on: a block is an
//      OSM road cut at every junction with another road (scripts/cities/barcelona.mjs blocksOf), its id the OSM nodes at its
//      two ends. data/valencia/segments.json is then a derived database of OpenStreetMap, offered under the ODbL.
//   4. Holidays: Spain's and the Comunitat Valenciana's from the BOE's yearly list (Comunitat Valenciana column), and the
//      City's two local days (its Pleno).
//   5. Hours and rates: the ORA service's own page (ora-valencia.es, "Horarios y tarifas" and its FAQ) and the Ordenanza Fiscal
//      de la Tasa por Estacionamiento (the rate tables).
//
// What an ordinary car (no resident card) may do, by the colour on the curb (ora-valencia.es):
//   Azul     everyone pays at the meter, 2 hours at most, Monday to Saturday 9 to 14 and 16 to 20 (Saturdays 9 to 14 only on
//            twelve streets); free outside those hours and on holidays                                → paid (flag 128)
//   Verde    residents only, "24h los 365 días del año"                                              → never (flag 1|32, all week)
//   Naranja  paid, 2 hours at most, in its rotation hours (Ciutat Vella Monday to Friday 9 to 20, the others 9 to 19; Saturday 9
//            to 15); residents only the rest of the time, nights, Sundays and holidays included    → paid (flag 128), then
//            residents only (flag 1|32|256): the page's "paid, then residents only" view (orangeRules)
//   Blanco   motorcycle and reduced mobility bays; Amarillo: loading                                    → not drawn
// A side takes the colour that marks most of its curb a car may use; see sideRule.
//
// Run: node scripts/cities/valencia.mjs [--refresh]   (inputs cached in private/cache/valencia/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blocksOf, crossNames } from './barcelona.mjs';
import { lenOf } from './france.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/valencia/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/valencia/';
const log = (...a) => console.error('[valencia]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const GEO = 'https://geoportal.valencia.es/server/rest/services/OPENDATA/';
const PORTAL = 'https://opendata.vlci.valencia.es/dataset/';
// the ORA groups of the road markings (layer 238): bays in line, motorcycle and reduced mobility bays, loading zigzags
export const ORA_WHERE = "GRUPO LIKE '%ORA%' AND GRUPO <> 'CebreadosORA'";
// the ordinary parking bays (white, outside the ORA) of the same layer, around the ORA's streets: a side the ORA marks only in
// part (a few bays at a corner) is drawn only where its bays are most of the side's marked parking
export const WHITE_WHERE = "GRUPO = 'Estacionamiento10' AND COLOR = 'Blanco'";
export const WHITE_BOX = { xmin: -0.4025, ymin: 39.4495, xmax: -0.3325, ymax: 39.4925, spatialReference: { wkid: 4326 } };
export const SOURCES = {
  ora: { layer: GEO + 'Trafico/MapServer/238', page: PORTAL + 'senalizacion-horizontal', pageOra: PORTAL + 'aparcaments-ora-aparcamientos-ora', file: 'ora.geojson' },
  white: { file: 'white.geojson' },
  barrios: { url: GEO + 'UrbanismoEInfraestructuras/MapServer/224/query?where=1%3D1&outFields=nombre,coddistrit&outSR=4326&f=geojson', page: PORTAL + 'barris-barrios', file: 'barrios.geojson' },
  districts: { url: GEO + 'UrbanismoEInfraestructuras/MapServer/225/query?where=1%3D1&outFields=nombre,coddistrit&outSR=4326&f=geojson', page: PORTAL + 'districtes-distritos', file: 'districts.geojson' },
  osm: { url: 'https://overpass-api.de/api/interpreter', file: 'osm-ways.json',
    query: '[out:json][timeout:240];way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian)$"](39.425,-0.42,39.505,-0.315);out body geom;' },
  // the BOE's yearly list of Spain's holidays by region (Resolución de la Dirección General de Trabajo)
  boe2026: { url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-21667', file: 'boe-2026.html' },
  boe2027: { url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-21254', file: 'boe-2027.html' },
};
// The City's and the ORA service's own pages behind the rules (read 15 December 2026)
export const PAGES = {
  hours: 'https://ora-valencia.es/horarios-y-tarifas/',
  faq: 'https://ora-valencia.es/preguntas-frecuentes/',
  ordinance: 'https://sede.valencia.es/sede/descarga/doc/DOCUMENT_1_ORD0043_C',
  fallas: 'https://www.valencia.es/cas/actualidad/-/content/ora-en-fallas',
  local2027: 'https://www.valencia.es/cas/actualidad/-/content/fiestas-locales-val%C3%A8ncia-2027',
  fines: 'https://www.valencia.es/cas/tramites/multas-trafico-y-ora',
};

// ---------- holidays -------------------------------------------------------------------------------------------

const ws = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/**
 * The BOE's yearly list of holidays (its table: a month row, then a row per day, "1 Año Nuevo.", with a mark under each region
 * that keeps it) → { "2027-01-01": "Año Nuevo", ... } for the region whose column header matches `region` (a RegExp).
 */
export function boeHolidays(html, year, region) {
  const t = String(html), rows = [...t.slice(t.indexOf('<table'), t.lastIndexOf('</table>')).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => ws(c[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' '))));
  // the header lists the regions after "Fecha de las fiestas"; a day row has the date first, then one cell per region
  const head = rows.find((r) => r.some((c) => region.test(c)));
  if (!head) throw new Error(`BOE ${year}: no column for ${region}`);
  const regions = head.filter((c) => !/^Fecha/i.test(c) && !/^Comunidades/i.test(c));
  const col = regions.findIndex((c) => region.test(c));
  const out = {};
  let month = -1;
  for (const r of rows) {
    const mi = MONTHS_ES.indexOf((r[0] || '').toLowerCase());
    if (mi >= 0) { month = mi; continue; }
    const m = /^(\d{1,2}) (.+?)\.?$/.exec(r[0] || '');
    if (!m || month < 0 || r.length !== regions.length + 1) continue;
    if (/\*/.test(r[col + 1] || '')) out[`${year}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`] = m[2];
  }
  return out;
}
// The BOE's names in English (the page's base language; Barcelona's are the City's own English)
export const HOLIDAY_EN = {
  'Año Nuevo': 'New Year\'s Day', 'Epifanía del Señor': 'Epiphany / Three Kings\' Day', 'San José': 'Saint Joseph\'s Day',
  'Jueves Santo': 'Maundy Thursday', 'Viernes Santo': 'Good Friday', 'Lunes de Pascua': 'Easter Monday', 'Fiesta del Trabajo': 'Labour Day',
  'Fiesta de la Comunidad de Madrid': 'Community of Madrid Day', 'San Juan': 'Saint John\'s Day', 'Día de San Juan': 'Saint John\'s Day',
  'Asunción de la Virgen': 'Assumption of Mary', 'Lunes siguiente a asunción de la Virgen': 'Assumption of Mary (Monday after)',
  'Día de la Comunitat Valenciana': 'Valencian Community Day', 'Fiesta Nacional de España': 'National Day of Spain',
  'Todos los Santos': 'All Saints\' Day', 'Día siguiente a Todos los Santos': 'All Saints\' Day (Monday after)',
  'Día de la Constitución Española': 'Constitution Day', 'Lunes siguiente al Día de la Constitución Española': 'Constitution Day (Monday after)',
  'Inmaculada Concepción': 'Immaculate Conception', 'Natividad del Señor': 'Christmas Day',
};
export const englishHolidays = (h) => Object.fromEntries(Object.entries(h).map(([iso, n]) => {
  if (!HOLIDAY_EN[n]) throw new Error(`holidays: no English name for "${n}" (${iso}): add it to HOLIDAY_EN`);
  return [iso, HOLIDAY_EN[n]];
}));
// The City's two local days a year (the Pleno; 2027 approved in July 2026, PAGES.local2027)
export const LOCAL = { '2026-01-22': 'Sant Vicent Màrtir', '2026-04-13': 'Sant Vicent Ferrer', '2027-01-22': 'Sant Vicent Màrtir', '2027-04-05': 'Sant Vicent Ferrer' };

// ---------- rules ----------------------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128, PERMIT: 256 };
const MON_SAT = [1, 2, 3, 4, 5, 6], MON_FRI = [1, 2, 3, 4, 5], ALL = [0, 1, 2, 3, 4, 5, 6];
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’'·.]/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
/**
 * The blue zone on twelve streets is paid Saturday mornings only (the ORA's FAQ: "Brasil, Democracia, Linares, Lorca, Emilio Baró,
 * Dolores Marqués, Dr. Vicente Pallarés, Campoamor, Santos Justo y Pastor, Pobla de Farnals, Rodríguez de Cepeda, Plaza San
 * Felipe Neri ... de lunes a viernes de 9h a 14h y de 16h a 20h y los sábados de 9h a 14h"), as the City's data names them
 * (Lorca is LLORCA there, Santos Justo y Pastor SANTOS JUSTO Y PASTOR).
 */
export const SAT_MORNING = new Set(['BRASIL', 'DEMOCRACIA', 'LINARES', 'LORCA', 'LLORCA', 'EMILIO BARO', 'DOLORES MARQUES', 'DOCTOR VICENTE PALLARES',
  'CAMPOAMOR', 'SANTOS JUSTO Y PASTOR', 'POBLA DE FARNALS', 'RODRIGUEZ DE CEPEDA', 'SAN FELIPE NERI'].map(plain));
/** A blue side's rules: 9 to 14 and 16 to 20, Monday to Saturday (Saturday 9 to 14 alone on the twelve streets), paid
 *  (flag 128), naming its rate at rule[7] ('centro' or 'general'); holidays stop them ("Los días festivos la zona azul está
 *  exenta de pago"). */
export function blueRules(street, rate) {
  const sat = SAT_MORNING.has(plain(street));
  return MON_SAT.flatMap((d) => (d === 6 && sat ? [[9, 14]] : [[9, 14], [16, 20]]).map(([f, t]) => [d, f, t, 31, 0, FLAG.PAID, 0, rate]));
}
/** A green side: residents only at every hour of every day, holidays included (the never kind). */
export const GREEN_RULES = ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]);
/**
 * A side paid in set hours and for residents only at every other hour (owner pick 2026-12-15, "Build the view": the orange zone):
 * the residents' hours around its paid rules ([day, from, to], to before from ending the next morning), as permit rules (flag 1 |
 * 32 | 256: "Permit holders only", which a holiday doesn't stop), day by day: each stretch between two paid windows cut at
 * midnight (Monday 8 PM to midnight, Tuesday to 9 AM; Saturday 3 PM to midnight, Sunday, Monday to 9 AM), so the page finds the
 * one it is in after midnight too (lib/sweep-core.js nextSweep looks from today). A holiday stops the paid rules, so on a holiday their hours are the
 * residents' too: one rule on the holidays' dates per paid window, its list named by the days it falls on (`hol12345` for a
 * weekday's, `hol6` for a Saturday's; `holidayLists` fills them).
 */
export function residentsAround(paid) {
  const RES = FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT, WEEK = 168, at = (d, h) => d * 24 + h;
  const spans = paid.map(([d, f, t]) => [at(d, f), t > f ? at(d, t) : at(d + 1, t)]).sort((a, b) => a[0] - b[0]);
  const out = [];
  spans.forEach(([, end], i) => {
    let s = end;
    const e = i + 1 < spans.length ? spans[i + 1][0] : spans[0][0] + WEEK;
    while (s < e) {
      const d = Math.floor(s / 24) % 7, h = s % 24, midnight = (Math.floor(s / 24) + 1) * 24;
      if (e <= midnight) { out.push([d, h, e - midnight + 24, 31, 0, RES]); break; }
      out.push([d, h, 24, 31, 0, RES]);
      s = midnight;
    }
  });
  const shapes = new Map();
  for (const [d, f, t] of paid) { const k = f + '-' + t; if (!shapes.has(k)) shapes.set(k, { f, t, days: [] }); shapes.get(k).days.push(d); }
  for (const { f, t, days } of shapes.values()) out.push([-1, f, t, 0, 0, RES, 'hol' + [...new Set(days)].sort().join('')]);
  return out;
}
/** The `dates` lists the holiday rules name: each list's holidays, those that fall on its days ("hol12345": Monday to Friday). */
export function holidayLists(holidays, keys) {
  return Object.fromEntries([...keys].sort().map((k) => [k, Object.keys(holidays).sort()
    .filter((iso) => k.slice(3).includes(String(new Date(iso + 'T12:00:00Z').getUTCDay())))]));
}
/** The orange zone's rotation hours (ora-valencia.es, "Horarios y tarifas" and its FAQ): Monday to Friday 9 to 20 in Ciutat Vella
 *  (district 1), 9 to 19 in Russafa, El Botànic, La Roqueta and La Petxina; Saturday 9 to 15. */
export const orangeEnd = (district) => (String(district) === '1' ? 20 : 19);
/** A blue or orange side shows only where its bays of that colour mark a quarter of the block's curb (less 20 m of corners, at
 *  least half of it) or 30 m (Lisbon's rule for a side's lines, scripts/cities/lisbon.mjs MIN_SHARE and MIN_OWN): on Street View,
 *  Gran Via de Ferran el Catòlic's 6 m of orange strokes at its corner drew 107 m of curb that is a bike lane, Carrer de les
 *  Garrigues's 21 m drew 127 m of motorcycle bays. A side says what its paint says, where the paint is. */
export const ORA_SHARE = 0.25, ORA_OWN = 30;
export const oraEnough = (metres, blockLen) => metres >= ORA_OWN || metres >= ORA_SHARE * Math.max(blockLen - 20, blockLen / 2);
/** An orange side: paid in its rotation hours (flag 128, the rate `naranja`), holidays off, then residents only every other hour
 *  (residentsAround). */
export function orangeRules(end) {
  const paid = [...MON_FRI.map((d) => [d, 9, end, 31, 0, FLAG.PAID, 0, 'naranja']), [6, 9, 15, 31, 0, FLAG.PAID, 0, 'naranja']];
  return [...paid, ...residentsAround(paid)];
}
/** The ORA's two blue rates (Ordenanza Fiscal, art. 6.2; ora-valencia.es): the centre's three districts and the rest of the city.
 *  The card says the first hour's price ("1 hora: 1,00 €"; 2 hours cost 1,70 €) and the longest stay, 2 hours. */
export const CENTRO = new Set(['1', '2', '3']);   // Ciutat Vella, L'Eixample, Extramurs (coddistrit)
export const PAID = {
  centro: { rate: '€1.00', max: 120, zone: 'Zona Azul (visitors)' },
  general: { rate: '€0.80', max: 120, zone: 'Zona Azul (visitors)' },
  // the orange zone, everyone but its residents (Ordenanza Fiscal; ora-valencia.es: 1.10 € up to 25 minutes, 2.10 € the hour,
  // 3.30 € for 2 hours, the most)
  naranja: { rate: '€2.10', max: 120, zone: 'Zona Naranja (visitors)' },
};

// ---------- names ----------------------------------------------------------------------------------------------

// Spanish and Valencian street words and articles, left out when the City's street ("PEDRO III EL GRANDE") is matched to an
// OSM name ("Carrer de Pere III el Gran", name:es "Calle de Pedro III el Grande")
const GENERIC = new Set(['CARRER', 'CALLE', 'AVINGUDA', 'AVENIDA', 'PLACA', 'PLAZA', 'PASSEIG', 'PASEO', 'GRAN', 'VIA', 'PASSATGE', 'PASAJE',
  'CAMI', 'CAMINO', 'RONDA', 'CARRERO', 'CALLEJON', 'TRAVESSIA', 'TRAVESIA', 'BULEVARD', 'BULEVAR', 'PONT', 'PUENTE',
  'DE', 'DEL', 'DELS', 'LA', 'LES', 'LAS', 'LOS', 'EL', 'ELS', 'L', 'D', 'I', 'Y', 'EN', 'NA', 'SANT', 'SANTA', 'SAN', 'SANTO', 'ST', 'STA']);
export const nameKey = (s) => plain(s).split(' ').filter((w) => w && !GENERIC.has(w)).join(' ');
/** A cross street as the card's line says it: "Carrer de Sueca" → "Sueca", "Avinguda del Regne de València" → "Av. del Regne de València". */
export function shortName(s) {
  const t = ws(s);
  const m = /^(?:Carrer|Calle) (?:de les |de la |de los |de las |de l’|de l'|dels |del |de |d’|d')(.+)$/i.exec(t) || /^(?:Carrer|Calle) (.+)$/i.exec(t);
  if (m) return m[1];
  return t.replace(/^(Avinguda|Avenida) /i, 'Av. ').replace(/^(Passeig|Paseo) /i, 'Pg. ').replace(/^(Plaça|Plaza) /i, 'Pl. ').replace(/^(Passatge|Pasaje) /i, 'Ptge. ');
}
// the barrios' names as the City writes them in capitals without accents ("EL BOTANIC"), in its own spelling
const BARRIO = { 'EL BOTANIC': 'El Botànic', 'EXPOSICIO': 'Exposició', 'CIUTAT UNIVERSITARIA': 'Ciutat Universitària', 'SANT LLORENS': 'Sant Llorenç',
  'SANT MARCEL.LI': 'Sant Marcel·lí', 'CIUTAT DE LES ARTS I DE LES CIENCIES': 'Ciutat de les Arts i de les Ciències', 'LA FONTETA S.LLUIS': 'La Fonteta de Sant Lluís',
  'BORBOTO': 'Borbotó', 'BENIMAMET': 'Benimàmet', 'LES CASES DE BARCENA': 'Les Cases de Bàrcena', 'LA RAIOSA': 'La Raïosa', 'CAMI DE VERA': 'Camí de Vera',
  'CAMI REAL': 'Camí Real', 'CAMI FONDO': 'Camí Fondo', 'LA MALVA-ROSA': 'La Malva-rosa', 'PENYA-ROJA': 'Penya-roja', "L'ILLA PERDUDA": "L'Illa Perduda",
  "EL FORN D'ALCEDO": "El Forn d'Alcedo", "CASTELLAR-L'OLIVERAL": "Castellar-l'Oliveral", 'JAUME ROIG': 'Jaume Roig', 'ELS ORRIOLS': 'Els Orriols' };
export function barrioName(s) {
  const t = ws(s).toUpperCase();
  if (BARRIO[t]) return BARRIO[t];
  return t.toLowerCase().replace(/(^|[\s\-'’(])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase())
    .replace(/\b(De|Del|Dels|Les|La|I|D’|D')\b/g, (w, _a, i) => (i ? w.toLowerCase() : w)).replace(/^L'([a-z])/, (_, c) => "L'" + c.toUpperCase());
}

// ---------- geometry (metres around the Plaça de l'Ajuntament) -----------------------------------------------

const LAT0 = 39.47, LON0 = -0.376, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111050;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The compass word for side L or R of a line, looking from its first point to its last. */
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/** A painted stroke (a thin closed outline, ~10 cm wide) → its two ends along its length, its middle and its length (m). */
export function strokeOf(geometry) {
  const pts = (geometry.type === 'LineString' ? geometry.coordinates : geometry.coordinates.flat()).map(xy);
  let len = 0, a = pts[0], z = pts[0];
  for (let i = 0; i < pts.length; i++) for (let k = i + 1; k < pts.length; k++) {
    const d = Math.hypot(pts[i][0] - pts[k][0], pts[i][1] - pts[k][1]);
    if (d > len) { len = d; a = pts[i]; z = pts[k]; }
  }
  return { a, z, m: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], len };
}
// point in polygon, for a side's district and a block's barrio
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
export function areaAt(areas, lonlat) {
  return areas.find((a) => polysOf(a.geometry).some(([outer, ...holes]) => inRing(lonlat, outer) && !holes.some((h) => inRing(lonlat, h)))) || null;
}

/**
 * The strokes → blocks: each goes to the block whose line lies nearest its middle, of the street the City names for it within
 * `maxD` m, another street's only within `maxOther` m. `off` is how far its middle lies off the line, left (+) or right (-)
 * looking along the block; t0..t1 the stretch of the block's line it covers (m from its first point).
 */
export function placeStrokes(strokes, blocks, { maxD = 25, maxOther = 10 } = {}) {
  const CELL = 40, cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy);
    let run = 0;
    for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i], l = Math.hypot(x2 - x1, y2 - y1);
      for (let cx = cell(Math.min(x1, x2) - maxD); cx <= cell(Math.max(x1, x2) + maxD); cx++)
        for (let cy = cell(Math.min(y1, y2) - maxD); cy <= cell(Math.max(y1, y2) + maxD); cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, run, b]);
        }
      run += l;
    }
  }
  const placed = [], unplaced = [];
  const along = (pt, [x1, y1, x2, y2, run]) => { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; return run + Math.max(0, Math.min(1, ((pt[0] - x1) * dx + (pt[1] - y1) * dy) / l2)) * Math.sqrt(l2); };
  for (const s of strokes) {
    let best = null;
    for (const seg of grid.get(cell(s.m[0]) + ',' + cell(s.m[1])) || []) {
      const [x1, y1, x2, y2, , b] = seg, dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const u = Math.max(0, Math.min(1, ((s.m[0] - x1) * dx + (s.m[1] - y1) * dy) / l2)), d = Math.hypot(s.m[0] - x1 - u * dx, s.m[1] - y1 - u * dy);
      const named = !!s.key && b.keys.some((k) => k === s.key || k.endsWith(' ' + s.key) || s.key.endsWith(' ' + k));
      if (d > (named ? maxD : maxOther)) continue;
      const score = d + (named ? 0 : 100);
      if (!best || score < best.score) best = { score, d, b, seg, named, off: (dx * (s.m[1] - y1) - dy * (s.m[0] - x1) > 0 ? 1 : -1) * d };
    }
    if (!best) { unplaced.push(s); continue; }
    const t = [along(s.a, best.seg), along(s.z, best.seg)].sort((x, y) => x - y);
    placed.push({ s, block: best.b, side: best.off > 0 ? 'L' : 'R', off: best.off, d: best.d, named: best.named, t0: t[0], t1: t[1] });
  }
  return { placed, unplaced };
}
/** The length of curb a set of strokes marks: their stretches along the block, joined across gaps up to `gap` m (a bay's dashes
 *  and the ticks between bays), so a dashed line counts the curb it runs along, not its paint. */
export function covered(spans, gap = 6) {
  const s = spans.map(([a, b]) => [a, Math.max(b, a + 0.5)]).sort((x, y) => x[0] - y[0]);
  let total = 0, cur = null;
  for (const [a, b] of s) {
    if (cur && a <= cur[1] + gap) cur[1] = Math.max(cur[1], b);
    else { if (cur) total += cur[1] - cur[0]; cur = [a, b]; }
  }
  return cur ? total + cur[1] - cur[0] : 0;
}

// ---------- each side's rule -------------------------------------------------------------------------------------

// a stroke's kind: the colour of a car's bay (EstacionamientoORA), an ordinary bay outside the ORA ('Blanco': Estacionamiento,
// white), or 'other' (motorcycle, reduced mobility, loading)
export const kindOf = (grupo, color) => (/^EstacionamientoORA\d+$/.test(grupo) && /^(Azul|Naranja|Verde)$/.test(color) ? color
  : /^Estacionamiento\d+$/.test(grupo) && color === 'Blanco' ? 'Blanco' : 'other');
export const MIN_M = 5;    // a side needs at least one car's length of a car's bays
export const OWN_M = 20;   // ... and half as much as its other ORA marks (motorcycles, loading), unless it has 20 m of its own
export const CENTER_M = 0.5;   // bays whose strokes lie, as a rule, within half a metre of the centerline: their side can't be told
/** A side's strokes → { colour, metres } of the ORA car bays that mark most of its curb, or { skip }: an ORA colour needs more
 *  of the side's curb than its ordinary white bays (Carrer de la Reina Na Germana: blue bays at one corner, white the rest). */
export function sideColour(strokes) {
  const by = {};
  for (const p of strokes) (by[kindOf(p.s.grupo, p.s.color)] ||= []).push(p);
  const m = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, covered(v.map((p) => [p.t0, p.t1]))]));
  const cars = ['Azul', 'Verde', 'Naranja'].filter((k) => m[k]).sort((a, b) => m[b] - m[a]);
  if (!cars.length || m[cars[0]] < MIN_M) return { skip: 'no bay a car may use' };
  if (m[cars[0]] * 2 < (m.other || 0) && m[cars[0]] < OWN_M) return { skip: 'motorcycle, reduced mobility or loading bays are most of the curb' };
  if ((m.Blanco || 0) > m[cars[0]]) return { skip: 'ordinary white bays, outside the ORA, are most of its curb' };
  // a median parking strip, or a street drawn along its parking lane: the strokes sit on the line, either side would be a guess
  const offs = by[cars[0]].map((p) => Math.abs(p.off)).sort((a, b) => a - b);
  if (offs[Math.floor(offs.length / 2)] < CENTER_M) return { skip: 'its bays lie on the street\'s centerline: the side can\'t be told' };
  return { colour: cars[0], metres: m[cars[0]], mixed: cars.length > 1 && m[cars[1]] > 0.25 * m[cars[0]] };
}

// ---------- build ----------------------------------------------------------------------------------------------

async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, v);
  return v;
}
export async function fetchRetry(url, opts = {}, tries = 6) {
  for (let i = 0, wait = 5e3; ; i++, wait = Math.min(wait * 2, 120e3)) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (r.ok) return r;
      if (i >= tries - 1) throw new Error(`${url}: HTTP ${r.status}`);
      log(`HTTP ${r.status}, again in ${wait / 1000} s`);
    } catch (e) { if (i >= tries - 1) throw e; log(`${e.message}, again in ${wait / 1000} s`); }
    await new Promise((res) => setTimeout(res, wait));
  }
}
/** Overpass, until it answers with ways (the public server answers 502 when it is full) */
export async function overpass(query) {
  for (let i = 0, wait = 30e3; ; i++, wait = Math.min(wait * 2, 600e3)) {
    const t = await (await fetchRetry(SOURCES.osm.url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: query }) })).text();
    try { const j = JSON.parse(t); if (Array.isArray(j.elements) && j.elements.length > 1000) return t; } catch (_) { /* a busy server's page */ }
    if (i >= 8) throw new Error('Overpass: no answer after 9 tries');
    log(`Overpass busy, again in ${wait / 1000} s`);
    await new Promise((res) => setTimeout(res, wait));
  }
}
// every stroke of layer 238 a query selects (within a box, if given), a thousand ids at a time
async function layerStrokes(where, box) {
  const q = (p) => fetchRetry(`${SOURCES.ora.layer}/query?${new URLSearchParams(p)}`).then((r) => r.json());
  const within = box ? { geometry: JSON.stringify(box), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' } : {};
  const ids = (await q({ where, ...within, returnIdsOnly: 'true', f: 'json' })).objectIds.sort((a, b) => a - b);
  const features = [];
  for (let i = 0; i < ids.length; i += 1000) {
    const c = ids.slice(i, i + 1000);
    const j = await q({ where: `OBJECTID >= ${c[0]} AND OBJECTID <= ${c[c.length - 1]} AND ${where}`, ...within, outFields: 'OBJECTID,CALLE,TIPOCALLE,GRUPO,COLOR', outSR: '4326', geometryPrecision: '6', f: 'geojson' });
    features.push(...j.features);
    if (i % 20000 === 0) log(`… ${features.length} of ${ids.length}`);
  }
  if (features.length !== ids.length) throw new Error(`layer 238: ${features.length} strokes read of ${ids.length} (${where})`);
  return JSON.stringify({ type: 'FeatureCollection', features });
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});

async function main() {
  const refresh = process.argv.includes('--refresh');
  const ora = JSON.parse(await cached(SOURCES.ora.file, () => layerStrokes(ORA_WHERE), refresh)).features;
  const white = JSON.parse(await cached(SOURCES.white.file, () => layerStrokes(WHITE_WHERE, WHITE_BOX), refresh)).features;
  const barrios = JSON.parse(await cached(SOURCES.barrios.file, async () => (await fetchRetry(SOURCES.barrios.url)).text(), refresh)).features;
  const districts = JSON.parse(await cached(SOURCES.districts.file, async () => (await fetchRetry(SOURCES.districts.url)).text(), refresh)).features;
  const osm = JSON.parse(await cached(SOURCES.osm.file, () => overpass(SOURCES.osm.query), refresh));
  const boe = { 2026: await cached(SOURCES.boe2026.file, async () => (await fetchRetry(SOURCES.boe2026.url)).text(), refresh),
    2027: await cached(SOURCES.boe2027.file, async () => (await fetchRetry(SOURCES.boe2027.url)).text(), refresh) };
  if (ora.length < 30000) throw new Error(`ORA: ${ora.length} strokes, expected about 33,400 (the layer changed)`);
  if (barrios.length < 80 || districts.length < 19) throw new Error(`barrios ${barrios.length}, districts ${districts.length}: the layers changed`);
  const colours = tally(ora, (f) => f.properties.COLOR);
  log(`${ora.length} ORA strokes (${Object.entries(colours).map(([k, v]) => `${k} ${v}`).join(', ')}), ${osm.elements.length} OSM ways`);

  // 1. the strokes and the blocks (an OSM road's names: name, Spanish, Valencian, older)
  const strokeRow = (f) => ({ ...strokeOf(f.geometry), id: f.properties.OBJECTID, street: ws(f.properties.CALLE), key: nameKey(f.properties.CALLE),
    grupo: f.properties.GRUPO, color: f.properties.COLOR });
  const strokes = ora.map(strokeRow);
  const blocks = blocksOf(osm.elements);
  const tags = new Map(osm.elements.map((w) => [w.id, w.tags || {}]));
  for (const b of blocks) { const t = tags.get(b.way) || {}; b.keys = [...new Set([t.name, t['name:es'], t['name:ca'], t.alt_name, t.old_name].filter(Boolean).map(nameKey).filter(Boolean))]; }
  const { placed, unplaced } = placeStrokes(strokes, blocks);
  const bySide = new Map();
  for (const p of placed) { const k = p.block.id + '|' + p.side; if (!bySide.has(k)) bySide.set(k, []); bySide.get(k).push(p); }
  // the ordinary white bays on the sides the ORA marks, to weigh against its bays
  const whitePlaced = placeStrokes(white.map(strokeRow), blocks).placed;
  let whiteOnOraSides = 0;
  for (const p of whitePlaced) { const list = bySide.get(p.block.id + '|' + p.side); if (list) { list.push(p); whiteOnOraSides++; } }

  // 2. each side's colour, then its rules; the district (the blue rate) from where its strokes lie
  const sideOut = new Map(), skipped = [], orange = [], mixed = [];
  for (const [k, list] of bySide) {
    const c = sideColour(list);
    if (c.skip) { skipped.push({ side: k, why: c.skip }); continue; }
    if (c.mixed) mixed.push(k);
    const street = (list.find((p) => p.named) || list[0]).s.street;
    if (c.colour === 'Verde') { sideOut.set(k, { colour: 'Verde', rules: GREEN_RULES, list }); continue; }
    if (!oraEnough(c.metres, lenOf(list[0].block.coords.map(xy)))) {
      skipped.push({ side: k, why: `${c.colour === 'Naranja' ? 'orange' : 'blue'} bays along under a quarter of the curb and under 30 m` }); continue;
    }
    // the district where the side's own strokes lie: the blue rate, the orange zone's hours
    const mine = list.filter((p) => kindOf(p.s.grupo, p.s.color) === c.colour);
    const mid = [mine.reduce((t, p) => t + p.s.m[0], 0) / mine.length, mine.reduce((t, p) => t + p.s.m[1], 0) / mine.length];
    const d = areaAt(districts, [mid[0] / KX + LON0, mid[1] / KY + LAT0]), district = d ? String(d.properties.coddistrit) : '';
    if (c.colour === 'Naranja') {
      const end = orangeEnd(district);
      orange.push({ side: k, street, metres: Math.round(c.metres), end });
      sideOut.set(k, { colour: 'Naranja', rules: orangeRules(end), street, list });
      continue;
    }
    const rate = CENTRO.has(district) ? 'centro' : 'general';
    sideOut.set(k, { colour: 'Azul', rules: blueRules(street, rate), rate, street, list });
  }

  // 3. blocks out: the OSM name (Valencian, the City's official names) or the City's for an unnamed road; cross streets; barrio
  const cross = crossNames(blocks);
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const out = [], counts = { paid: 0, never: 0, paidThenResidents: 0 }, byRate = {}, satMorning = [];
  let noName = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id);
    const name = b.name || sides[0][1].list[0].s.street;
    if (!b.name) noName++;
    const mid = b.coords[Math.floor(b.coords.length / 2)];
    const barrio = areaAt(barrios, mid);
    out.push({ c: id, s: name, l: cross.get(b).filter(Boolean).map(shortName).join(' - '),
      ...(barrio ? { h: barrioName(barrio.properties.nombre) } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: sides.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, v]) => {
        if (v.colour === 'Azul') { counts.paid++; byRate[v.rate] = (byRate[v.rate] || 0) + 1; if (v.rules.length === 11) satMorning.push(`${name} (${lr})`); }
        else if (v.colour === 'Naranja') counts.paidThenResidents++; else counts.never++;
        return [lr, compass(b.coords, lr) + ' side', v.rules];
      }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  // 4. holidays: Spain's and the Comunitat Valenciana's (BOE), and the City's two
  const holidays = Object.fromEntries(Object.entries({ ...englishHolidays({ ...boeHolidays(boe[2026], 2026, /Valenciana/), ...boeHolidays(boe[2027], 2027, /Valenciana/) }), ...LOCAL }).sort());
  const years = tally(Object.keys(holidays), (d) => d.slice(0, 4));
  if (years['2026'] !== 14 || years['2027'] !== 14) throw new Error(`holidays: ${JSON.stringify(years)}, València has 14 a year (12 + 2 local): the BOE page changed`);

  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, x) => s + x.d.length, 0);
  // the orange sides' holiday rules name their dates' lists (residentsAround)
  const lists = new Set(out.flatMap((x) => x.d.flatMap(([, , rules]) => rules.map((r) => r[6]).filter((k) => typeof k === 'string'))));
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); blue zone sides (paid, flag 128, the rate named by rule[7] in `paid`), orange zone sides (paid in its hours, flag 128, then residents only: permit rules flagged 1|32|256 at every other hour, and on the holidays of `dates`) and green zone sides (residents only at every hour: never, flag 1|32); a side not listed is unknown',
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright), the blocks and their lines; the parking colours are the Ajuntament de València\'s (València Open Data, CC BY 4.0)',
      sources: [SOURCES.ora.pageOra, SOURCES.ora.page, SOURCES.districts.page, SOURCES.barrios.page, 'https://www.openstreetmap.org/copyright'] },
    paid: PAID,
    dates: holidayLists(holidays, lists),
    b: out,
  };
  const city = {
    id: 'valencia', name: 'Valencia', region: 'Spain', tz: 'Europe/Madrid',
    center: [39.4669, -0.3748], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: SOURCES.boe2027.url, holidayRule: 'all',
    tow: null, fineSource: PAGES.faq,
    fineNote: 'A ticket can be cancelled at the meter for €4 (the ORA\'s "anulación de denuncia")',
    agency: 'Ajuntament de València (the ORA)',
    scheduleUrl: PAGES.hours,
    portal: 'https://opendata.vlci.valencia.es/', currency: 'EUR',
    kinds: true,   // paid sides and never sides (lib/city.js, index.html KIND); the orange sides, paid then residents only, are rules
    languages: ['es-ES', 'en'],
    sources: [
      { name: 'Aparcamientos ORA and Señalización Horizontal (the ORA\'s road markings and the ordinary bays beside them), València Open Data', url: SOURCES.ora.pageOra, license: 'CC BY 4.0, Ajuntament de València', fetched: fetched(SOURCES.ora.file) },
      { name: 'Distritos and Barrios, València Open Data', url: SOURCES.districts.page, license: 'CC BY 4.0, Ajuntament de València', fetched: fetched(SOURCES.districts.file) },
      { name: 'OpenStreetMap streets (the blocks the ORA bays are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors; data/valencia/segments.json is offered under the ODbL', derived: true, fetched: fetched(SOURCES.osm.file) },
      { name: 'ORA València: horarios y tarifas, preguntas frecuentes', url: PAGES.hours, license: 'The ORA service\'s page', fetched: '2026-12-15' },
      { name: 'Ordenanza Fiscal Reguladora de la Tasa por Estacionamiento de Vehículos en la Vía Pública', url: PAGES.ordinance, license: 'City regulation', fetched: '2026-12-15' },
      { name: 'Fiestas laborales 2026 and 2027 (BOE), and the City\'s local days', url: SOURCES.boe2027.url, license: 'Official gazette', fetched: fetched(SOURCES.boe2027.file) },
    ],
    credit: 'Data: Ajuntament de València, València Open Data (CC BY 4.0). Streets: © OpenStreetMap contributors (ODbL)',
    creditUrl: 'https://opendata.vlci.valencia.es/',
    paidNote: 'Pay at the meter or in a parking app with your plate · 2 hours at most',
    paidAfterpass: 'The sign and the meter win.',
    // the line under an orange side's card, in its paid hours and outside them (scripts/cities/city-page.mjs, the mixed edits)
    mixedAfterpass: 'Zona Naranja: outside these hours, nights, Sundays and holidays included, only residents with the ORA\'s card may park.',
    words: {
      what: 'parking rules', tagline: 'the ORA\'s blue, orange and green zone curbs',
      rule: 'Valencia\'s ORA paints its curbs by colour. In the blue zone everyone pays at the meter, 2 hours at most, Monday to Saturday 9 AM to 2 PM and 4 PM to 8 PM; it is free outside those hours and on holidays. The orange zone is paid for visitors in its hours, 2 hours at most, and for residents only the rest of the time. The green zone is for residents only, at every hour.',
      afterpass: 'Zona Verde: residents only, at every hour of every day.',
      dataNotes: 'The curbs come from the colour of the ORA\'s road markings (València Open Data), each stroke placed on the side of the OpenStreetMap street it lies along; a side shows its ORA colour where the ORA\'s bays are most of its marked parking. Motorcycle, loading and reduced mobility bays are left out, and a street the map leaves blank is not in the data, not free.',
      alerts: 'Blue zone sides are paid, not closed: they have no alerts. An orange zone side\'s alerts warn before its residents-only hours begin. Green zone sides are residents only at every hour.',
      holidays: 'The blue zone is free on Spain\'s, the Comunitat Valenciana\'s and the City\'s holidays, 14 a year, and the orange zone is for residents only all day. The green zone stays residents only.',
      faq: [
        ['Where and when do you pay?', 'In the ORA\'s blue zone, Monday to Saturday from 9 AM to 2 PM and from 4 PM to 8 PM (on a dozen streets, Saturdays 9 AM to 2 PM only); it is free outside those hours, on Sundays and on holidays. In the orange zone, Monday to Friday from 9 AM to 8 PM in Ciutat Vella and to 7 PM in Russafa, El Botànic, La Roqueta and La Petxina, Saturday from 9 AM to 3 PM; outside those hours it is for residents only.'],
        ['How much is it?', 'In the blue zone €1.00 the first hour in Ciutat Vella, L\'Eixample and Extramurs, €0.80 elsewhere; 2 hours cost €1.70 or €1.50, the most you can stay. In the orange zone €2.10 the first hour, €3.30 for 2 hours. A ticket can be cancelled at the meter for €4.'],
        ['Can anyone park in the green and orange zones?', 'The green zone is for residents with a card, at every hour. The orange zone is paid for everyone else in its hours (€2.10 the first hour, 2 hours at most) and residents only the rest of the time, nights, Sundays and holidays included.'],
      ],
    },
    og: { h1: 'Sabe dónde<br>aparcar en<br>Valencia', h1Size: 62, sub: 'La zona azul y la zona verde de la ORA, calle por calle, con su horario y su precio.',
      from: 'con datos del Ayuntamiento', no: 'ZONA<br>AZUL', days: 'LUNES A SÁBADO', time: '9 <span class="to">a</span> 20 <small>H</small>', tow: '',
      plate: 'De pago <em>hasta 20 h</em>' },
    words_es: {
      rule: 'La ORA de Valencia pinta sus aceras por colores. En la zona azul todos pagan en el parquímetro, 2 horas como máximo, de lunes a sábado de 9 a 14 h y de 16 a 20 h; fuera de ese horario y en los festivos es gratis. La zona naranja es de pago para los visitantes en su horario, 2 horas como máximo, y solo para residentes el resto del tiempo. La zona verde es solo para residentes, a todas horas.',
      afterpass: 'Zona Verde: solo residentes, a todas horas, todos los días.',
      paidAfterpass: 'La señal y el parquímetro mandan.',
      paidNote: 'Paga en el parquímetro o con una app de aparcamiento con tu matrícula · 2 horas como máximo',
      mixedAfterpass: 'Zona Naranja: fuera de este horario, noches, domingos y festivos incluidos, solo pueden aparcar los residentes con la tarjeta de la ORA.',
      dataNotes: 'Las aceras salen del color de las marcas viales de la ORA (València Open Data), cada trazo en la acera de la calle de OpenStreetMap junto a la que está; cada acera muestra el color de la ORA donde sus plazas son la mayor parte de las pintadas. Las plazas de motos, carga y descarga y movilidad reducida no se incluyen, y una calle que el mapa deja en blanco no está en los datos, no es gratis.',
      zones: { 'Zona Azul (visitors)': 'Zona Azul (visitantes)', 'Zona Naranja (visitors)': 'Zona Naranja (visitantes)' },
      tagline: 'la zona azul, la naranja y la verde de la ORA',
      alerts: 'Las aceras de zona azul son de pago, no se cierran: no tienen alertas. Las alertas de una acera de zona naranja te avisan antes de que empiecen sus horas solo para residentes. Las de zona verde son solo para residentes a todas horas.',
      credit: 'Datos: Ajuntament de València, València Open Data (CC BY 4.0). Calles: © colaboradores de OpenStreetMap (ODbL)',
      // the page's words for a permit rule in Spain's Spanish, as the ORA says its residents' hours: the orange zone's verdict
      // outside its paid hours ("Solo residentes hasta / lun. 9 h") and the other side's fact (scripts/cities/city-page.mjs)
      phrases: [['Permit holders only until', 'Solo residentes hasta'], ['Permit only', 'Residentes']],
    },
  };
  const dist = placed.map((p) => p.d).sort((x, y) => x - y), q = (f) => Math.round(dist[Math.floor(f * (dist.length - 1))] * 10) / 10;
  const report = {
    generated,
    in: { strokes: ora.length, byColour: colours, byGroup: tally(ora, (f) => f.properties.GRUPO), osmWays: osm.elements.length, blocks: blocks.length,
      ordinaryWhiteStrokesAround: white.length, ordinaryWhiteStrokesOnOraSides: whiteOnOraSides },
    placement: { placed: placed.length, onTheirOwnStreet: placed.filter((p) => p.named).length, unplaced: unplaced.length,
      unplacedStreets: tally(unplaced, (s) => s.street), distanceFromCenterline: { p10: q(0.1), median: q(0.5), p90: q(0.9) },
      withinOneAndAHalfMetres: placed.filter((p) => p.d < 1.5).length },
    sides: { withStrokes: bySide.size, drawn: sideOut.size, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why), byKind: counts, blueByRate: byRate,
      mixedColours: mixed.length, mixedExamples: mixed.slice(0, 8), saturdayMorningOnly: satMorning.length, saturdayMorningExamples: satMorning.slice(0, 8),
      orange: { sides: orange.length, metres: orange.reduce((t, o) => t + o.metres, 0), byEnd: tally(orange, (o) => `Monday to Friday 9 to ${o.end}, Saturday 9 to 15`),
        rule: 'paid in its rotation hours (flag 128, 2 hours at most), residents only every other hour and on holidays (permit rules, flag 1|32|256): the page\'s "paid, then residents only" view',
        examples: orange.slice(0, 10).map((o) => `${o.street} (${o.side})`) } },
    out: { blocks: out.length, sides, bothSides: out.filter((x) => x.d.length === 2).length, noStreetName: noName, noBarrio: out.filter((x) => !x.h).length },
    rates: Object.fromEntries(Object.entries(PAID).map(([k, v]) => [k, `${v.rate} the first hour, ${v.max / 60} hours at most`])),
    holidays: { count: Object.keys(holidays).length, source: [SOURCES.boe2026.url, SOURCES.boe2027.url, PAGES.local2027] },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (paid ${counts.paid}, orange ${counts.paidThenResidents}, green ${counts.never}), ${placed.length} of ${strokes.length} strokes placed,`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
