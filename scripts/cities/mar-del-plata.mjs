#!/usr/bin/env node
// Mar del Plata (Municipio de General Pueyrredon, Argentina) for CURB: a LOCAL PREVIEW, not public (research in
// docs/multi-city/mar-del-plata.md). Builds data/mar-del-plata/ from:
//
//   1. The Municipio's street index, "Callejero" (datos.mardelplata.gob.ar, ODbL, file of February 2019): 30,007
//      centerlines with odd and even address ranges. A block is one centerline; its id is the row's cartodb_id.
//   2. Ordenanza 23.457 (2017; the same zone again in Annex I of the 2023 concession tender): paid parking (estacionamiento
//      medido) in the area bounded by Buenos Aires, España, Av. Colón and 25 de Mayo "y su continuación Diagonal Juan
//      Bautista Alberdi, arteria norte"; Monday to Saturday, 8 to 23 from 16 December to 15 March and 8 to 20 from 16 March
//      to 15 December; free on Sundays, holidays and "asuetos". The zone exists only in words: the build traces it on the
//      Callejero, and calls every block inside it, and both sides of its boundary streets (the press says "inclusive"), paid.
//   3. Ordenanza 21.260 in the Concejo Deliberante's updated text (o21260a.pdf, through Ordenanza 26.943 of April 2026):
//      article 1 lists the streets where parking is banned from 7 to 24 or all day, on both sides or on the left or right
//      side in the direction of traffic; article 9 one more. Encoded by hand below (BANS), and every entry's words are
//      checked against the PDF's text at each build, which stops when the Concejo adds an amendment.
//   4. OpenStreetMap (ODbL, © OpenStreetMap contributors), only for the direction of traffic (the left and right side bans
//      need it) and the pedestrian streets inside the zone.
//   5. The Municipio's paid parking tickets 2014 to 2018 and traffic tickets 2018 and January to April 2021 (ODbL): a cross
//      check, kept in report.json. Never shown on the page.
//   6. argentina.gob.ar's holiday file (2026); 2027 derived by Ley 27.399 (buenos-aires.mjs).
//
// Rules: a paid side's rules are all flagged 128 (the paid kind, lib/city.js `kinds`); a side banned all day is seven all-day
// rules flagged 1|2|32 (never); a side banned 7 to 24 is seven weekly rules 7 to 24 flagged 1|32 (every day, holidays too;
// towing not verified). A ban beats paid parking on the same side. Outside the zone only the banned sides are kept: the
// Municipio publishes nothing else, so the map says nothing there.
//
// Run: node scripts/cities/mar-del-plata.mjs [--refresh]   (inputs cached in private/cache/mar-del-plata/)

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { limits, addresses } from './santa-monica.mjs';
import { holidaysFrom, derivedHolidays, nameEs } from './buenos-aires.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/mar-del-plata/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/mar-del-plata/';
const log = (...a) => console.error('[mar-del-plata]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const PORTAL = 'https://datos.mardelplata.gob.ar/sites/default/files/';
const OSM_QUERY = '[out:json][timeout:90];way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|service|trunk|primary_link|secondary_link|tertiary_link)$"]["name"](-38.10,-57.64,-37.93,-57.52);out tags geom;';
export const SOURCES = {
  streets: { url: PORTAL + 'callejero.geojson', file: 'callejero.geojson' },
  zone: { url: 'https://www.concejomdp.gov.ar/biblioteca/docs/o23457.pdf', file: 'o23457.pdf' },
  // the Municipio's own pages for the paid zone and its hours (linked from mardelplata.gob.ar/estacionamientodigital)
  zonePage: { url: 'https://www.mardelplata.gob.ar/estacionamientodigital/zonas', file: 'web-zonas.html',
    says: 'La zona comprendida por el Sistema de Estacionamiento se limita entre las calles: Av. Colón a 25 de Mayo, de España a Buenos Aires' },
  hoursPage: { url: 'https://www.mardelplata.gob.ar/horariosdeestacionamiento', file: 'web-horarios.html',
    says: 'de lunes a sábados de 8 a 20 durante la temporada de invierno, comprendida entre el 16 de marzo y el 15 de diciembre, y de lunes a sábados de 8 a 23 durante la temporada de verano, entre el 16 de diciembre y el 15 de marzo' },
  bans: { url: 'https://www.concejomdp.gov.ar/biblioteca/docs/o21260a.pdf', file: 'o21260a.pdf' },
  osm: { url: 'https://overpass-api.de/api/interpreter', file: 'osm-ways.json', query: OSM_QUERY },
  holidays: { url: 'https://www.argentina.gob.ar/sites/default/files/holidays-2026-es.json', file: 'holidays-2026.json' },
  paidTickets: [2014, 2015, 2016, 2017, 2018].map((y) => ({ year: y, url: `${PORTAL}infracciones-${y}.csv`, file: `infracciones-${y}.csv` })),
  trafficTickets: [
    { year: 2018, url: PORTAL + 'detalle-infracciones-transito-2018.csv', file: 'detalle-infracciones-transito-2018.csv' },
    { year: 2021, url: PORTAL + 'detalle-infracciones-transito-2021_0.csv', file: 'detalle-infracciones-transito-2021_0.csv' },
  ],
};

// ---------- geometry (metres around the city centre) ------------------------------------------------

const LAT0 = -38.0, LON0 = -57.55, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** Halfway along a line, by length. */
export function midpoint(c) {
  let half = lineLen(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]; }
    half -= d;
  }
  return c[c.length - 1];
}
/** Distance in m from a point to a polyline, and the unit direction of the polyline's piece nearest to it. */
export function nearest(pt, line) {
  const [px, py] = xy(pt);
  let best = { d: Infinity, ux: 0, uy: 0 };
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = xy(line[i - 1]), [bx, by] = xy(line[i]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d < best.d) { const l = Math.sqrt(l2); best = { d, ux: dx / l, uy: dy / l }; }
  }
  return best;
}
/** Metres between two [lng, lat] points. */
export const metres = (u, v) => { const [ax, ay] = xy(u), [bx, by] = xy(v); return Math.hypot(bx - ax, by - ay); };
/** The unit direction of a whole line, first point to last. */
export function heading(c) {
  const [ax, ay] = xy(c[0]), [bx, by] = xy(c[c.length - 1]), l = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / l, (by - ay) / l];
}
export function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;

// ---------- names ----------------------------------------------------------------------------------

// The Callejero's names are upper case without accents, some surname first ("MITRE BARTOLOME"). How people write the
// ones this map draws; any other gets buenos-aires.mjs nameEs ("SANTIAGO DEL ESTERO" → "Santiago del Estero").
export const NAMES = {
  'AVENIDA COLON': 'Av. Colón', 'AVENIDA PEDRO LURO': 'Av. Luro', 'AVENIDA INDEPENDENCIA': 'Av. Independencia',
  'AVENIDA PATRICIO PERALTA RAMOS': 'Av. Patricio Peralta Ramos', 'AVENIDA JUAN B. JUSTO DOCTOR': 'Av. Juan B. Justo',
  'AVENIDA CONSTITUCION': 'Av. Constitución', 'AVENIDA JUAN HECTOR JARA': 'Av. Jara', 'AVENIDA JUAN JOSE PASO': 'Av. Juan José Paso',
  'MITRE BARTOLOME': 'Mitre', 'BOLIVAR': 'Bolívar', 'CORDOBA': 'Córdoba', 'ENTRE RIOS': 'Entre Ríos', 'TUCUMAN': 'Tucumán',
  'HIPOLITO YRIGOYEN': 'Hipólito Yrigoyen', 'SAN MARTIN': 'San Martín', 'JULIO MUÑOZ': 'Julio Muñoz', 'ESPAÑA': 'España',
  'JUAN BAUTISTA ALBERDI': 'Diagonal Alberdi', 'DIAGONAL PUEYRREDON': 'Diagonal Pueyrredón', 'PASAJE CATEDRAL': 'Pasaje Catedral',
  'ALVARADO RUDECINDO': 'Alvarado', 'BROWN ALMIRANTE': 'Almirante Brown', 'MARTIN MIGUEL DE GUEMES': 'Güemes',
  'URQUIZA JUAN JOSE DE GENERAL': 'Urquiza', 'BELISARIO ROLDAN': 'Belisario Roldán', 'PEHUAJO': 'Pehuajó',
  'TOMAS ALVA EDISON': 'Edison', 'JOSE DUTTO PADRE': 'Padre Dutto', 'FUNES GREGORIO': 'Funes', 'ADOLFO E DAVILA': 'Adolfo E. Dávila',
  'O\'HIGGINS': 'O’Higgins', 'MORENO PERITO': 'Perito Moreno', 'ALVEAR CARLOS MARIA DE': 'Alvear', 'OLAZABAL FELIX DE': 'Olazábal',
  'GUIDO TOMAS': 'Guido', 'LEANDRO N. ALEM': 'Leandro N. Alem', '20 DE SETIEMBRE': '20 de Septiembre',
};
export const displayName = (s) => NAMES[s] || nameEs(s).replace(/^Avenida /, 'Av. ');

// A street name as plain words: no accents, upper case, letters and digits ("Bolívar" → "BOLIVAR").
export const plain = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const STOP = new Set(['AVENIDA', 'AV', 'AVDA', 'CALLE', 'DIAGONAL', 'DIAG', 'DE', 'DEL', 'LA', 'LAS', 'LOS', 'EL', 'Y', 'GENERAL', 'GRAL',
  'DOCTOR', 'DR', 'PASEO', 'PRESIDENTE', 'NORTE', 'SUR', 'BIS', 'PADRE', 'ALMIRANTE', 'PERITO', 'B', 'J', 'N', 'E']);
const tokens = (s) => plain(s).split(' ').filter((w) => w && !STOP.has(w));
/** Whether an OpenStreetMap name is the same street as a Callejero name: a shared word, and the same numbers. */
export function sameStreet(osmName, calleName) {
  const a = tokens(osmName), b = tokens(calleName);
  const nums = (t) => t.filter((w) => /^\d+$/.test(w)).sort().join(' ');
  if (nums(a) !== nums(b)) return false;
  return a.some((w) => w.length >= 3 && !/^\d+$/.test(w) && b.includes(w)) || (!!nums(a) && a.join(' ') === b.join(' '));
}

// ---------- rules ----------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, TOW: 2, NO_PARKING: 32, NO_STOPPING: 64, PAID: 128 };
const DAYS7 = [0, 1, 2, 3, 4, 5, 6];
/** All day, every day, holidays too: the never kind (lib/city.js). */
export const NEVER_RULES = DAYS7.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING]);
/** 7 to 24 every day, holidays too (Ord. 21.260 gives no days, so every day). Towing is not verified: no flag 2. */
export const DAYTIME_RULES = DAYS7.map((d) => [d, 7, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]);

// Paid parking (Ord. 23.457 art. 4): Monday to Saturday, 8 to 23 from 16 December to 15 March, 8 to 20 from 16 March to
// 15 December, free on Sundays and holidays (not flagged 1: a holiday stops it). The whole months are weekly rules with a
// season (`months`: January and February = 3, April to November = 2040); the half months, March and December, are two
// date lists stored once in segments.json (`dates.verano`, `dates.invierno`).
export const MONTHS = { SUMMER: 0b11, WINTER: 0b11111111000 };
export const PAID_RULES = [
  ...[1, 2, 3, 4, 5, 6].map((d) => [d, 8, 20, 31, MONTHS.WINTER, FLAG.PAID]),
  ...[1, 2, 3, 4, 5, 6].map((d) => [d, 8, 23, 31, MONTHS.SUMMER, FLAG.PAID]),
  [-1, 8, 23, 0, 0, FLAG.PAID, 'verano'],
  [-1, 8, 20, 0, 0, FLAG.PAID, 'invierno'],
];
/** Monday to Saturday dates of the half months: 1 to 15 March and 16 to 31 December are summer, the rest of both winter. */
export function seasonDates(years) {
  const verano = [], invierno = [];
  for (const y of years) for (const m of [3, 12]) for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1 || t.getUTCDay() === 0) continue;
    const iso = t.toISOString().slice(0, 10);
    ((m === 3 && d <= 15) || (m === 12 && d >= 16) ? verano : invierno).push(iso);
  }
  return { verano: verano.sort(), invierno: invierno.sort() };
}
/** What a side's rules mean: paid | daytime | never. */
export function kindOf(rules) {
  if (rules.length && rules.every((r) => r[5] & FLAG.PAID)) return 'paid';
  if (rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24)) return 'never';
  return rules.length ? 'daytime' : 'free';
}
const RANK = { paid: 1, daytime: 2, never: 3 };

// ---------- the no parking list (Ord. 21.260, updated text) -------------------------------------------

// Each entry: the ordinance's own words (`text`, checked against the PDF), the Callejero street, the cross streets (or `all`,
// or a `range` of house numbers where a cross street meets it twice), which side, and the hours. `side`: both, left or right
// in the direction of traffic (OpenStreetMap's oneway; `dir` when the ordinance names the direction itself), odd or even.
// `carriageway` picks Diagonal Alberdi's north or south roadway (OpenStreetMap's names). `skip` says why an entry is not drawn.
export const BANS = [
  // 7 to 24, both sides
  { text: 'CORRIENTES, desde 9 de Julio hasta Diagonal Alberdi Sur.', street: 'CORRIENTES', from: '9 DE JULIO', to: 'JUAN BAUTISTA ALBERDI', range: [1400, 1524], side: 'both', hours: 'daytime' },
  { text: '25 DE MAYO, desde Catamarca hasta Avda. Independencia.', street: '25 DE MAYO', from: 'CATAMARCA', to: 'AVENIDA INDEPENDENCIA', side: 'both', hours: 'daytime' },
  { text: 'BELGRANO, desde Avda. Patricio Peralta Ramos hasta Buenos Aires.', street: 'BELGRANO', from: 'AVENIDA PATRICIO PERALTA RAMOS', to: 'BUENOS AIRES', side: 'both', hours: 'daytime' },
  { text: 'MORENO, desde Avda. Patricio Peralta Ramos hasta Buenos Aires.', street: 'MORENO', from: 'AVENIDA PATRICIO PERALTA RAMOS', to: 'BUENOS AIRES', side: 'both', hours: 'daytime' },
  { text: 'AVDA. DE LOS TRABAJADORES, desde su comienzo en la Avda. Patricio Peralta Ramos hasta Avenida Juan B. Justo.', skip: 'not in the Callejero under this name' },
  { text: 'PASEO JESÚS DE GALÍNDEZ, desde el acceso a la playa de estacionamiento hasta la Avda. Patricio Peralta Ramos.', skip: 'ends at a car park entrance, not a street' },
  { text: 'CALLE de unión entre la Avda. de los Trabajadores y el Paseo Guardavidas Guillermo Volpe.', skip: 'an unnamed link road' },
  { text: 'AVDA. DE LOS TRABAJADORES, calzada sur a norte, desde Diagonal Vélez Sarsfield hasta calle Valentín Vergara.', skip: 'one roadway of a divided avenue the Callejero draws as one line' },
  { text: 'AVDA. DE LOS TRABAJADORES, calzada norte a sur, desde S. de Arana y Goiri hasta Pedro Aráoz.', skip: 'one roadway of a divided avenue the Callejero draws as one line' },
  { text: 'CALLE Colectora de balnearios del Complejo Punta Mogotes, en toda su extensión, incluidos sus accesos.', skip: 'beach resort service road, not named in the Callejero' },
  { text: 'CÓRDOBA, desde Avda. Juan B. Justo hasta Azcuénaga.', street: 'CORDOBA', from: 'AVENIDA JUAN B. JUSTO DOCTOR', to: 'AZCUENAGA', side: 'both', hours: 'daytime' },
  { text: 'BOLÍVAR, desde Buenos Aires a Entre Ríos.', street: 'BOLIVAR', from: 'BUENOS AIRES', to: 'ENTRE RIOS', side: 'both', hours: 'daytime' },
  { text: 'LAMADRID, desde Av. Colón hasta Avda. Patricio Peralta Ramos.', street: 'LAMADRID', from: 'AVENIDA COLON', to: 'AVENIDA PATRICIO PERALTA RAMOS', side: 'both', hours: 'daytime' },
  // 7 to 24, left side
  { text: 'SALTA, desde 25 de Mayo hasta Avenida Pedro Luro.', street: 'SALTA', from: '25 DE MAYO', to: 'AVENIDA PEDRO LURO', side: 'left', hours: 'daytime' },
  { text: 'MORENO, desde Catamarca hasta Avenida Independencia.', street: 'MORENO', from: 'CATAMARCA', to: 'AVENIDA INDEPENDENCIA', side: 'left', hours: 'daytime' },
  { text: 'PATRICIO PERALTA RAMOS, desde Avda. Luro hasta Juan B. Alberdi.', street: 'AVENIDA PATRICIO PERALTA RAMOS', from: 'AVENIDA PEDRO LURO', to: 'JUAN BAUTISTA ALBERDI', side: 'left', hours: 'daytime' },
  { text: 'SAN JUAN, desde San Martín hasta Avda. Luro.', street: 'SAN JUAN', from: 'SAN MARTIN', to: 'AVENIDA PEDRO LURO', side: 'left', hours: 'daytime' },
  { text: 'PASEO JESÚS DE GALÍNDEZ, desde el Torreón hasta el acceso a la playa de estacionamiento.', skip: 'between a landmark and a car park entrance' },
  { text: 'PRESIDENTE ARTURO UMBERTO ILLIA calzada de norte a sur, desde V. Vergara hasta S. de Arana y Goiri, y desde Pedro Aráoz hasta Diagonal Vélez Sarsfield.', skip: 'one roadway of a divided avenue the Callejero draws as one line' },
  // 7 to 24, right side
  { text: 'AVDA. LURO, desde Hipólito Yrigoyen hasta San Luis.', street: 'AVENIDA PEDRO LURO', from: 'HIPOLITO YRIGOYEN', to: 'SAN LUIS', range: [2700, 2899], side: 'right', hours: 'daytime' },
  { text: 'AVDA. LURO, desde Santiago del Estero hasta Entre Ríos.', street: 'AVENIDA PEDRO LURO', from: 'SANTIAGO DEL ESTERO', to: 'ENTRE RIOS', side: 'right', hours: 'daytime' },
  { text: '12 DE OCTUBRE, desde Avda. de los Trabajadores hasta Padre Dutto.', skip: 'Avenida de los Trabajadores is not in the Callejero under this name' },
  { text: 'FUNES, desde Roca hasta 20 metros hacia el norte.', skip: '20 m of one block, not a block side' },
  { text: 'BOLÍVAR, desde Entre Ríos a Corrientes.', street: 'BOLIVAR', from: 'ENTRE RIOS', to: 'CORRIENTES', side: 'right', hours: 'daytime' },
  { text: 'EDISON, desde Benito Lynch hasta Av. Mario Bravo.', street: 'TOMAS ALVA EDISON', from: 'BENITO LYNCH', to: 'MARIO BRAVO', side: 'right', hours: 'daytime' },
  { text: 'FUNES (acera impar), 40 metros desde la calle Matheu hacia el sudoeste', skip: '40 m of one block, not a block side' },
  // all day, both sides
  { text: 'BUENOS AIRES, desde San Martín hasta la Avda. Colón.', street: 'BUENOS AIRES', from: 'SAN MARTIN', to: 'AVENIDA COLON', side: 'both', hours: 'never' },
  { text: 'CENTENARIO.', skip: 'not in the Callejero' },
  { text: '9 DE JULIO entre Misiones y la Avda. Jara, micros de larga distancia (prohibido estacionar ni detenerse con el motor en marcha).', skip: 'reads as a rule for long distance coaches; unclear for cars' },
  // all day, right side
  { text: 'AVDA. PATRICIO PERALTA RAMOS entre Avda. Luro y San Martín.', street: 'AVENIDA PATRICIO PERALTA RAMOS', from: 'AVENIDA PEDRO LURO', to: 'SAN MARTIN', side: 'right', hours: 'never' },
  { text: 'URQUIZA (números impares, calzada adyacente al Parque Primavesi) entre las calles Almafuerte y Avda. Paso.', street: 'URQUIZA JUAN JOSE DE GENERAL', from: 'ALMAFUERTE', to: 'AVENIDA JUAN JOSE PASO', side: 'odd', hours: 'never' },
  { text: 'CÓRDOBA, desde San Martín a Avenida Luro.', street: 'CORDOBA', from: 'SAN MARTIN', to: 'AVENIDA PEDRO LURO', side: 'right', hours: 'never' },
  { text: 'DIAGONAL ALBERDI SUR, desde Adolfo E. Dávila hasta Mitre.', street: 'JUAN BAUTISTA ALBERDI', carriageway: 'south', all: true, side: 'right', hours: 'never' },
  { text: 'DIAGONAL ALBERDI NORTE, en toda su extensión.', street: 'JUAN BAUTISTA ALBERDI', carriageway: 'north', all: true, side: 'right', hours: 'never' },
  { text: 'AVDA. LURO, desde Mitre a H. Yrigoyen.', street: 'AVENIDA PEDRO LURO', from: 'MITRE BARTOLOME', to: 'HIPOLITO YRIGOYEN', range: [2800, 2899], side: 'right', hours: 'never' },
  { text: 'PASEO JESÚS DE GALÍNDEZ, acceso Cabo Corrientes hasta Centenario.', skip: 'Centenario is not in the Callejero' },
  { text: 'SAN JUAN, entre Avda. Luro y 9 de Julio.', street: 'SAN JUAN', from: 'AVENIDA PEDRO LURO', to: '9 DE JULIO', side: 'right', hours: 'never' },
  { text: 'ROJAS, entre la calle Valencia y la Avda. Constitución.', street: 'RICARDO ROJAS', from: 'VALENCIA', to: 'AVENIDA CONSTITUCION', side: 'right', hours: 'never' },
  { text: '9 DE JULIO entre Misiones y Don Bosco.', street: '9 DE JULIO', from: 'MISIONES', to: 'DON BOSCO', side: 'right', hours: 'never' },
  { text: 'BELISARIO ROLDÁN entre Florisbelo Acosta y Avda. Constitución.', street: 'BELISARIO ROLDAN', from: 'FLORISBELO ACOSTA', to: 'AVENIDA CONSTITUCION', side: 'right', hours: 'never' },
  { text: 'ALEM entre Avenida Juan B. Justo y Almafuerte, en sentido sur a norte.', street: 'LEANDRO N. ALEM', from: 'AVENIDA JUAN B. JUSTO DOCTOR', to: 'ALMAFUERTE', side: 'right', dir: 'N', hours: 'never' },
  { text: 'ALEM entre O´Higgins y Avenida Juan B. Justo, en sentido norte a sur.', street: 'LEANDRO N. ALEM', from: 'O\'HIGGINS', to: 'AVENIDA JUAN B. JUSTO DOCTOR', side: 'right', dir: 'S', hours: 'never' },
  { text: 'LA RIOJA entre Rivadavia y Belgrano.', street: 'LA RIOJA', from: 'RIVADAVIA', to: 'BELGRANO', side: 'right', hours: 'never' },
  // all day, left side
  { text: 'BUENOS AIRES, entre Rivadavia y Moreno.', street: 'BUENOS AIRES', from: 'RIVADAVIA', to: 'MORENO', side: 'left', hours: 'never' },
  { text: 'AVDA. PATRICIO PERALTA RAMOS entre las calles San Martín y Belgrano.', street: 'AVENIDA PATRICIO PERALTA RAMOS', from: 'SAN MARTIN', to: 'BELGRANO', side: 'left', hours: 'never' },
  { text: 'LA RIOJA entre 25 de Mayo y Avda. Colón.', street: 'LA RIOJA', from: '25 DE MAYO', to: 'AVENIDA COLON', side: 'left', hours: 'never' },
  { text: 'SAN JUAN, entre Avda. Luro y 9 de Julio.', street: 'SAN JUAN', from: 'AVENIDA PEDRO LURO', to: '9 DE JULIO', side: 'left', hours: 'never' },
  { text: 'ALVARADO, entre Santiago del Estero y Santa Fe.', street: 'ALVARADO RUDECINDO', from: 'SANTIAGO DEL ESTERO', to: 'SANTA FE', side: 'left', hours: 'never' },
  // article 5: kept for official vehicles, so no parking for anyone else, all day
  { text: 'HIPÓLITO YRIGOYEN, desde San Martín hasta Avenida Luro.', street: 'HIPOLITO YRIGOYEN', from: 'SAN MARTIN', to: 'AVENIDA PEDRO LURO', side: 'both', hours: 'never', official: true },
  { text: 'AVDA. PATRICIO PERALTA RAMOS, desde Sarmiento hasta Arenales.', skip: 'one side of a divided avenue; official vehicles' },
  { text: 'AVDA. PATRICIO PERALTA RAMOS, desde Moreno hasta la finalización del edificio Casino.', skip: 'ends at a building, not a street; official vehicles' },
  { text: 'AVDA. LURO, desde La Rioja hasta Hipólito Yrigoyen.', street: 'AVENIDA PEDRO LURO', from: 'LA RIOJA', to: 'HIPOLITO YRIGOYEN', side: 'even', hours: 'never', official: true },
  // article 9 (no hours: all day)
  { text: 'Prohíbese el estacionamiento sobre la acera de los números pares de la calle Pehuajó entre la Avda. Juan B. Justo y 12 de Octubre.', street: 'PEHUAJO', from: 'AVENIDA JUAN B. JUSTO DOCTOR', to: '12 DE OCTUBRE', side: 'even', hours: 'never' },
  // seasonal and partial rules, not drawn (see the research page)
  { text: 'Establécese la peatonalización de la calle Rivadavia, desde la calle Buenos Aires a San Luis, en el período comprendido entre el 15 de diciembre y el último día de febrero de cada año, en el horario de 19 a 2', skip: 'summer nights on paid blocks: a side can\'t be paid and banned at once on the page yet' },
  { text: 'Prohíbase el estacionamiento vehicular en la Avenida Independencia entre la calle 3 de febrero y la Avenida Libertad, en sentido de circulación de sur a norte, de 9:00 a 22:00 horas.', skip: 'one roadway of a two way avenue; which curb is unclear' },
  { text: 'Prohíbase el estacionamiento vehicular en la Avda. Colón entre las calles Tucumán y Arenales, junto a la acera izquierda en el sentido de circulación, calzada adyacente a la Plaza Colón, desde el 15 de diciembre hasta el último día de febrero de cada año.', skip: 'summer only, one roadway around Plaza Colón' },
];

/** Every entry's words must still be in the ordinance's text (accents, case, spaces and punctuation aside). */
export function checkBanText(pdfText, bans = BANS) {
  const norm = (s) => plain(s).replace(/ /g, '');
  const t = norm(pdfText);
  return bans.filter((b) => !t.includes(norm(b.text))).map((b) => b.text);
}
// The amendments the updated text lists today; a new one stops the build until BANS is read against it.
export const AMENDMENTS = '21631 21765 22471 22827 23688 24002 24376 24940 25814 25909 26090 26287 26417 26367 26700 26770 26803 26943';
export function amendmentsOf(pdfText) {
  const m = /modificaciones introducidas por las ordenanzas([\s\S]*?)\)/i.exec(pdfText);
  return m ? m[1].replace(/\by\b/g, ' ').replace(/[^\d]+/g, ' ').trim() : '';
}

// ---------- holidays -----------------------------------------------------------------------------------

// Paid parking stops on "feriados y asuetos" (Ord. 23.457 art. 4). National holidays (inamovible, trasladable) and the
// national list's holidays for the Province of Buenos Aires ("especial ... Provincia de Buenos Aires") stop it; a City of
// Buenos Aires one does not. Days the list calls "no laborable" and the Municipio's own "asuetos" (set by decree, none
// found published as a list) are kept as paid days: unverified, asked. 2027 is derived until its file is out.
export function holidaysMdp(file) {
  const items = file?.mainEntity?.itemListElement || [];
  const keep = items.filter((x) => {
    const kind = x?.item?.additionalProperty?.value, name = String(x?.item?.name || '');
    return kind !== 'especial' || /Provincia de Buenos Aires/i.test(name);
  }).map((x) => {   // holidaysFrom keeps "especial" only for the City of Buenos Aires: give the province's its words
    const kind = x.item.additionalProperty?.value;
    return kind === 'especial' ? { item: { ...x.item, additionalProperty: { value: 'inamovible' } } } : x;
  });
  return holidaysFrom({ mainEntity: { itemListElement: keep } });
}

// ---------- tickets ----------------------------------------------------------------------------------

/** One CSV line → fields (quotes respected). */
export function csvLine(line, sep = ',') {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === sep && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
/** A paid parking ticket row → { place ("ENTRE RIOS 1700"), date (ISO), hour (decimal) or null when the year has none }. */
export function paidTicket(cols, year) {
  const [d, t, place] = year === 2018 ? [cols[0], cols[1], cols[2]] : [cols[1].split(' ')[0], cols[1].split(' ')[1] || '', cols[0]];
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(d).trim());
  if (!m) return null;
  const date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  let hour = null;
  const h = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?\s*m?\.?$/i.exec(String(t).trim());
  if (h) {
    let hr = +h[1];
    if (h[3]) hr = (hr % 12) + (h[3].toLowerCase() === 'p' ? 12 : 0);
    hour = hr + +h[2] / 60;
  }
  return { place: String(place).trim(), date, hour };
}
/** A traffic ticket row (2018 comma separated, 2021 semicolon): { date, hour, place, what }. `hora` is HMM as a number. */
export function trafficTicket(cols) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(cols[1]).trim());
  if (!m) return null;
  const hm = parseInt(cols[2], 10);
  return { date: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, hour: Number.isFinite(hm) ? Math.floor(hm / 100) + (hm % 100) / 60 : null,
    place: String(cols[3] || '').trim(), what: String(cols[4] || '').trim() };
}
// "In summer": the paid season's 8 to 23 hours (16 December to 15 March).
export const inSummer = (iso) => { const md = iso.slice(5); return md >= '12-16' || md <= '03-15'; };

// Ticket street words → Callejero names, for the ways the traffic tickets write the busiest ones.
export const ALIASES = {
  'BS AS': 'BUENOS AIRES', 'BSAS': 'BUENOS AIRES', 'P P RAMOS': 'AVENIDA PATRICIO PERALTA RAMOS', 'PP RAMOS': 'AVENIDA PATRICIO PERALTA RAMOS',
  'P RAMOS': 'AVENIDA PATRICIO PERALTA RAMOS', 'PATRICIO PERALTA RAMOS': 'AVENIDA PATRICIO PERALTA RAMOS', 'PERALTA RAMOS': 'AVENIDA PATRICIO PERALTA RAMOS',
  'COLON': 'AVENIDA COLON', 'LURO': 'AVENIDA PEDRO LURO', 'PEDRO LURO': 'AVENIDA PEDRO LURO', 'STGO DEL ESTERO': 'SANTIAGO DEL ESTERO',
  'SGO DEL ESTERO': 'SANTIAGO DEL ESTERO', 'STGO ESTERO': 'SANTIAGO DEL ESTERO', 'MITRE': 'MITRE BARTOLOME', 'YRIGOYEN': 'HIPOLITO YRIGOYEN',
  'H YRIGOYEN': 'HIPOLITO YRIGOYEN', 'INDEPENDENCIA': 'AVENIDA INDEPENDENCIA', 'GUEMES': 'MARTIN MIGUEL DE GUEMES', 'ALVARADO': 'ALVARADO RUDECINDO',
  'JB JUSTO': 'AVENIDA JUAN B. JUSTO DOCTOR', 'J B JUSTO': 'AVENIDA JUAN B. JUSTO DOCTOR', 'JUAN B JUSTO': 'AVENIDA JUAN B. JUSTO DOCTOR',
  'CONSTITUCION': 'AVENIDA CONSTITUCION', 'ALBERDI': 'JUAN BAUTISTA ALBERDI', 'DIAG ALBERDI': 'JUAN BAUTISTA ALBERDI', 'BROWN': 'BROWN ALMIRANTE',
  'ALEM': 'LEANDRO N. ALEM', 'JARA': 'AVENIDA JUAN HECTOR JARA', 'URQUIZA': 'URQUIZA JUAN JOSE DE GENERAL', 'EDISON': 'TOMAS ALVA EDISON',
  'DIAG PUEYRREDON': 'DIAGONAL PUEYRREDON', 'PUEYRREDON': 'DIAGONAL PUEYRREDON', 'FUNES': 'FUNES GREGORIO', 'ESPANA': 'ESPAÑA',
  'PASO': 'AVENIDA JUAN JOSE PASO', 'LIBERTAD': 'AVENIDA LIBERTAD',
};
/** A street as tickets write it → a Callejero name, or ''. `names` = the Callejero's names. */
export function makeStreetFinder(names) {
  const byPlain = new Map();
  for (const n of names) { const k = plain(n); if (!byPlain.has(k)) byPlain.set(k, n); const k2 = k.replace(/^AVENIDA /, ''); if (!byPlain.has(k2)) byPlain.set(k2, n); }
  // a garbled Ñ in the ticket files ("ESPAÃ\u0083Â\u0091A"): any run of non-letters between letters
  const garbled = names.filter((n) => /[^A-Z0-9 .'/-]/.test(n)).map((n) => [new RegExp('^' + n.split(/[^A-Z0-9 .'/-]+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^A-Z0-9 ]+') + '$'), n]);
  return (raw) => {
    const s = String(raw || '').toUpperCase().trim();
    for (const [re, n] of garbled) if (re.test(s)) return n;
    const k = plain(s).replace(/^(AV|AVDA|AVENIDA|CALLE|DIAG|DIAGONAL) /, '').replace(/ (S N|SN)$/, '').trim();
    if (ALIASES[k]) return ALIASES[k];
    return byPlain.get(k) || byPlain.get(plain(s)) || '';
  };
}
/** A ticket's place → { street, number } or { a, b } (an intersection) or null. */
export function parsePlace(s) {
  const t = String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const y = t.split(/ Y | E\/ | ESQ\.? /);
  if (y.length === 2 && y[0] && y[1]) return { a: y[0].trim(), b: y[1].trim() };
  const m = /^(.*?\D)\s*(\d{2,5})$/.exec(t);
  if (m) return { street: m[1].trim(), number: +m[2] };
  return null;
}

// ---------- build -----------------------------------------------------------------------------------

async function fetchTo(file, url, opts = {}) {
  log('fetching', url.replace(/\?.*$/, ''), '…');
  const r = await fetch(url, { headers: { 'User-Agent': UA }, ...opts });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(CACHE + file, Buffer.from(await r.arrayBuffer()));
}
async function cached(src, refresh, opts) {
  if (refresh || !fs.existsSync(CACHE + src.file)) await fetchTo(src.file, src.url, opts);
  return CACHE + src.file;
}
const pdfText = (pdf) => {
  const txt = pdf.replace(/\.pdf$/, '.txt');
  if (!fs.existsSync(txt) || fs.statSync(txt).mtimeMs < fs.statSync(pdf).mtimeMs)
    fs.writeFileSync(txt, execFileSync('swift', [ROOT + 'scripts/cities/pdftext.swift', pdf], { encoding: 'utf8', maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] }));
  return fs.readFileSync(txt, 'utf8');
};

async function main() {
  const refresh = process.argv.includes('--refresh');
  const streetsF = JSON.parse(fs.readFileSync(await cached(SOURCES.streets, refresh), 'utf8')).features;
  const osm = JSON.parse(fs.readFileSync(await cached(SOURCES.osm, refresh, { method: 'POST', body: new URLSearchParams({ data: SOURCES.osm.query }) }), 'utf8'));
  const holidays2026 = JSON.parse(fs.readFileSync(await cached(SOURCES.holidays, refresh), 'utf8'));
  const zoneText = pdfText(await cached(SOURCES.zone, refresh));
  const banText = pdfText(await cached(SOURCES.bans, refresh));
  for (const s of [...SOURCES.paidTickets, ...SOURCES.trafficTickets]) await cached(s, refresh);

  // the law still says what the build encodes
  if (!/Buenos Aires, España, Avenida Colón y 25 de\s+Mayo, y su continuación Diagonal Juan Bautista Alberdi, arteria norte/.test(zoneText))
    throw new Error('Ord. 23.457: the zone\'s words changed');
  if (!/a\) Temporada estival, 16 de diciembre al 15 de marzo, de 8 a 23 horas\.\s*b\) Temporada invernal, 16 de marzo al 15 de diciembre, de 8 a 20 horas\./.test(zoneText))
    throw new Error('Ord. 23.457: the hours\' words changed');
  for (const page of [SOURCES.zonePage, SOURCES.hoursPage]) {
    const html = fs.readFileSync(await cached(page, refresh), 'utf8').replace(/<[^>]+>/g, ' ');
    if (!plain(html).includes(plain(page.says))) throw new Error(`${page.url} no longer says: "${page.says}"`);
  }
  if (amendmentsOf(banText) !== AMENDMENTS) throw new Error(`Ord. 21.260: amendments are now "${amendmentsOf(banText)}"; read the new ones into BANS`);
  const missing = checkBanText(banText);
  if (missing.length) throw new Error('Ord. 21.260 no longer has: ' + missing.join(' | '));
  if (streetsF.length < 29000) throw new Error(`callejero: ${streetsF.length} rows`);
  const need = ['cartodb_id', 'cod_calles', 'nom_comple', 'l_f_add', 'l_t_add', 'r_f_add', 'r_t_add'];
  if (need.some((k) => !(k in streetsF[0].properties))) throw new Error('callejero: fields changed');

  // 1. blocks: every Callejero line, with its cross streets at both ends
  const blocks = streetsF.map((f) => ({ id: f.properties.cartodb_id, name: f.properties.nom_comple, coords: f.geometry.coordinates.flat(), props: f.properties }))
    .filter((b) => b.coords.length > 1 && b.name);
  const byId = new Map(blocks.map((b) => [b.id, b])), byName = new Map();
  for (const b of blocks) { if (!byName.has(b.name)) byName.set(b.name, []); byName.get(b.name).push(b); }
  const ends = limits(blocks, { project: xy, snap: 12 });
  // every street name within 12 m of a block's ends (a node can join three), not only the nearest
  const CELL = 60, cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const [w, s] = xy([Math.min(...b.coords.map((p) => p[0])), Math.min(...b.coords.map((p) => p[1]))]);
    const [e, n] = xy([Math.max(...b.coords.map((p) => p[0])), Math.max(...b.coords.map((p) => p[1]))]);
    for (let cx = cell(w - 15); cx <= cell(e + 15); cx++) for (let cy = cell(s - 15); cy <= cell(n + 15); cy++) {
      const k = cx + ',' + cy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b);
    }
  }
  const near = (pt, m) => { const [x, y] = xy(pt); return [...new Set(grid.get(cell(x) + ',' + cell(y)) || [])].filter((b) => nearest(pt, b.coords).d <= m); };
  const crossesAt = (b, pt) => new Set(near(pt, 12).map((q) => q.name).filter((n) => n !== b.name));
  for (const b of blocks) { b.a = b.coords[0]; b.z = b.coords[b.coords.length - 1]; }
  const nums = (b) => [b.props.l_f_add, b.props.l_t_add, b.props.r_f_add, b.props.r_t_add].map(Number).filter((v) => v > 0);
  const span = (b) => { const v = nums(b); return v.length ? [Math.min(...v), Math.max(...v)] : null; };

  // 2. OpenStreetMap: direction of traffic and pedestrian streets
  const ways = osm.elements.filter((e) => e.type === 'way' && e.geometry).map((e) => ({ id: e.id, tags: e.tags, coords: e.geometry.map((p) => [p.lon, p.lat]) }));
  /** +1 when traffic runs from the block's first point to its last, -1 the other way, 0 two way or unknown. */
  function traffic(b) {
    const m = midpoint(b.coords), [hx, hy] = heading(b.coords), votes = new Set();
    let seen = 0;
    for (const w of ways) {
      if (!sameStreet(w.tags.name, b.name)) continue;
      const n = nearest(m, w.coords);
      if (n.d > 18 || Math.abs(n.ux * hx + n.uy * hy) < 0.8) continue;
      seen++;
      const ow = w.tags.oneway, s = Math.sign(n.ux * hx + n.uy * hy);
      votes.add(ow === 'yes' || ow === '1' || ow === 'true' ? s : ow === '-1' ? -s : 0);
    }
    return seen && votes.size === 1 ? [...votes][0] : 0;
  }
  const carriageway = (b) => {   // Diagonal Alberdi's roadways, by the nearest OpenStreetMap way's name
    const m = midpoint(b.coords);
    let best = null;
    for (const w of ways) if (/Alberdi/i.test(w.tags.name)) { const n = nearest(m, w.coords); if (!best || n.d < best.d) best = { d: n.d, name: w.tags.name }; }
    return best && best.d < 15 ? (/Norte/i.test(best.name) ? 'north' : /Sur/i.test(best.name) ? 'south' : '') : '';
  };
  const pedestrian = ways.filter((w) => w.tags.highway === 'pedestrian');

  // 3. the paid zone: Av. Colón, España, 25 de Mayo and Diagonal Alberdi's north roadway as the Callejero draws them, closed
  // along the coast (Av. Patricio Peralta Ramos, where Buenos Aires ends at San Martín) and back down Buenos Aires
  const node = (a, b) => {   // where streets a and b meet: a block end of a within 12 m of b
    for (const x of byName.get(a) || []) for (const pt of [x.a, x.z]) if (crossesAt(x, pt).has(b)) return pt;
    throw new Error(`no corner ${a} × ${b}`);
  };
  /** The blocks of `street` from point p to point q (a path along its own blocks), and the line they draw. */
  function walk(street, p, q, only = () => true) {
    const segs = (byName.get(street) || []).filter(only), key = (pt) => pt[0].toFixed(4) + ',' + pt[1].toFixed(4);
    const adj = new Map();
    const add = (k, v) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(v); };
    for (const s of segs) { add(key(s.a), s); add(key(s.z), s); }
    const closest = (to) => segs.flatMap((s) => [s.a, s.z]).sort((u, v) => metres(u, to) - metres(v, to))[0];
    const start = closest(p), goal = key(closest(q));
    const prev = new Map([[key(start), null]]), queue = [start];   // breadth first, node → [the node before, the block]
    while (queue.length) {
      const k = key(queue.shift());
      if (k === goal) break;
      for (const s of adj.get(k) || []) { const o = key(s.a) === k ? s.z : s.a; if (!prev.has(key(o))) { prev.set(key(o), [k, s]); queue.push(o); } }
    }
    if (!prev.has(goal)) throw new Error(`no path along ${street}`);
    const path = [], line = [];
    for (let k = goal; prev.get(k); k = prev.get(k)[0]) path.unshift(prev.get(k)[1]);
    for (const s of path) { const c = line.length && metres(line[line.length - 1], s.a) < 3 ? s.coords : s.coords.slice().reverse(); line.push(...(line.length ? c.slice(1) : c)); }
    return { path, line };
  }
  const A = node('BUENOS AIRES', 'AVENIDA COLON'), B = node('ESPAÑA', 'AVENIDA COLON'), C = node('ESPAÑA', '25 DE MAYO');
  const D = node('25 DE MAYO', 'JUAN BAUTISTA ALBERDI'), F = node('BUENOS AIRES', 'SAN MARTIN');
  const north = (b) => carriageway(b) === 'north';
  const alberdiN = (byName.get('JUAN BAUTISTA ALBERDI') || []).filter(north);
  if (alberdiN.length < 3) throw new Error('Diagonal Alberdi north roadway not found');
  const E = alberdiN.flatMap((s) => [s.a, s.z]).sort((u, v) => u[0] - v[0]).pop();   // its coastal (eastern) end
  const edges = [walk('AVENIDA COLON', A, B), walk('ESPAÑA', B, C), walk('25 DE MAYO', C, D), walk('JUAN BAUTISTA ALBERDI', D, E, north),
    walk('AVENIDA PATRICIO PERALTA RAMOS', E, F), walk('BUENOS AIRES', F, A)];
  const outline = edges.flatMap((e) => e.line), ring = outline.map(xy);
  const boundary = new Set(edges.filter((_, i) => i !== 4).flatMap((e) => e.path.map((s) => s.id)));   // not the coast road
  const zone = new Set(), pedestrianBlocks = [];
  for (const b of blocks) {
    const m = midpoint(b.coords);
    if (!boundary.has(b.id) && !(inRing(xy(m), ring) && nearest(m, outline).d > 8)) continue;
    const [hx, hy] = heading(b.coords);
    if (pedestrian.some((w) => { const n = nearest(m, w.coords); return n.d < 12 && Math.abs(n.ux * hx + n.uy * hy) > 0.8; })) { pedestrianBlocks.push(b); continue; }
    zone.add(b.id);
  }
  const pedestrianIds = new Set(pedestrianBlocks.map((b) => b.id));

  // 4. the no parking list → block sides
  // `unsure`: blocks where a one side ban could not be placed (a two way street, no house numbers); inside the zone such a
  // block is left off rather than drawn paid on a side the law may ban
  const banSides = new Map(), banReport = [], unsure = new Set();
  for (const entry of BANS) {
    if (entry.skip) { banReport.push({ text: entry.text, drawn: 0, skipped: entry.skip }); continue; }
    let segs = (byName.get(entry.street) || []).filter((b) => !entry.carriageway || carriageway(b) === entry.carriageway);
    let range = entry.range;
    if (!entry.all && !range) {
      const at = (cross) => segs.flatMap((b) => [[b.a, 'f'], [b.z, 't']].filter(([pt]) => crossesAt(b, pt).has(cross))
        .map(([, e]) => { const v = e === 'f' ? [b.props.l_f_add, b.props.r_f_add] : [b.props.l_t_add, b.props.r_t_add]; const n = v.map(Number).filter((x) => x > 0); return n.length ? Math.round(n.reduce((s, x) => s + x, 0) / n.length) : null; }))
        .filter((v) => v != null);
      const f = at(entry.from), t = at(entry.to);
      if (!f.length || !t.length) { banReport.push({ text: entry.text, drawn: 0, skipped: `cross street not found on the Callejero (${!f.length ? entry.from : entry.to})` }); continue; }
      let best = null;
      for (const a of f) for (const z of t) if (a !== z && (!best || Math.abs(a - z) < Math.abs(best[0] - best[1]))) best = [a, z];
      if (!best) { banReport.push({ text: entry.text, drawn: 0, skipped: 'cross streets meet it at one place' }); continue; }
      range = [Math.min(...best), Math.max(...best)];
    }
    if (range) segs = segs.filter((b) => { const s = span(b); return s && s[0] >= range[0] - 1 && s[1] <= range[1] + 1; });
    const unresolved = [];
    let drawn = 0;
    for (const b of segs) {
      let sides;
      if (entry.side === 'both') sides = ['L', 'R'];
      else if (entry.side === 'odd' || entry.side === 'even') {
        const { o } = addresses([{ piece: b, fwd: true }], ['l_f_add', 'l_t_add', 'r_f_add', 'r_t_add']);
        if (!o) { unresolved.push(String(b.id)); unsure.add(b.id); continue; }
        sides = [entry.side === 'odd' ? o : o === 'L' ? 'R' : 'L'];
      } else {
        let dir = traffic(b);
        if (entry.dir) { const [, hy] = heading(b.coords); dir = (entry.dir === 'N') === (hy > 0) ? 1 : -1; }
        if (!dir) { unresolved.push(String(b.id)); unsure.add(b.id); continue; }
        const right = dir > 0 ? 'R' : 'L';
        sides = [entry.side === 'right' ? right : right === 'R' ? 'L' : 'R'];
      }
      for (const lr of sides) {
        const k = b.id + '|' + lr, kind = entry.hours, cur = banSides.get(k);
        if (!cur || RANK[kind] > RANK[cur.kind]) banSides.set(k, { kind, text: entry.text });
        drawn++;
      }
    }
    banReport.push({ text: entry.text, drawn, blocks: segs.length, ...(range ? { range } : {}), ...(entry.official ? { official: true } : {}),
      ...(unresolved.length ? { notDrawn: unresolved.length, why: entry.side === 'odd' || entry.side === 'even' ? 'no house numbers' : 'two way street, or no direction of traffic in OpenStreetMap', blockIds: unresolved } : {}) });
  }

  // 5. sides out: the zone's sides paid unless banned; outside it, only banned sides
  const out = [], stubs = [], counts = { paid: 0, daytime: 0, never: 0 }, inZoneBanned = { daytime: 0, never: 0 };
  const verano = seasonDates([2026, 2027, 2028]);
  const segBlocks = new Set([...zone, ...[...banSides.keys()].map((k) => +k.split('|')[0])]);
  for (const id of [...segBlocks].sort((x, y) => x - y)) {
    const b = byId.get(id), inZone = zone.has(id), d = [];
    // a link of a few metres where two roadways meet (Av. Luro at Mitre): no curb to speak of
    if (lineLen(b.coords) < 15) { stubs.push({ c: String(id), s: displayName(b.name), m: Math.round(lineLen(b.coords)) }); continue; }
    const { n, o } = addresses([{ piece: b, fwd: true }], ['l_f_add', 'l_t_add', 'r_f_add', 'r_t_add']);
    for (const lr of ['L', 'R']) {
      const ban = banSides.get(id + '|' + lr);
      const kind = ban ? ban.kind : inZone && !unsure.has(id) ? 'paid' : null;
      if (!kind) continue;
      counts[kind]++;
      if (ban && inZone) inZoneBanned[kind]++;
      const rules = kind === 'paid' ? PAID_RULES : kind === 'never' ? NEVER_RULES : DAYTIME_RULES;
      d.push([lr, o ? (lr === o ? 'Odd side' : 'Even side') : lr === 'L' ? 'Left side' : 'Right side', rules]);
    }
    if (!d.length) continue;
    const [a, z] = ends.get(b) || ['', ''];
    out.push({ c: String(id), s: displayName(b.name), l: [a, z].filter(Boolean).map(displayName).join(' - '), ...(inZone ? { h: 'Centro' } : {}),
      ...(n ? { n } : {}), ...(o ? { o } : {}), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }

  // 6. tickets: where and when the paid parking tickets land, and the no parking tickets
  const findStreet = makeStreetFinder([...byName.keys()]);
  const blocksAt = (street, number) => (byName.get(street) || []).filter((b) => { const s = span(b); return s && s[0] <= number + 99 && s[1] >= number; });
  const paid = { years: {}, byHour: { summer: Array(24).fill(0), winter: Array(24).fill(0) }, byWeekday: Array(7).fill(0), placed: 0, inZone: 0, total: 0 };
  const perBlock = new Map(), outside = new Map(), holidayTickets = new Map();
  const H = { ...holidaysMdp(holidays2026) };
  for (const src of SOURCES.paidTickets) {
    const lines = fs.readFileSync(CACHE + src.file, 'latin1').split(/\r?\n/).slice(1).filter(Boolean);
    const y = { rows: lines.length, placed: 0, inZone: 0, withTime: 0, sundays: 0, after20: { summer: 0, winter: 0 } };
    for (const line of lines) {
      const t = paidTicket(csvLine(line), src.year);
      if (!t) continue;
      paid.total++;
      const wd = new Date(t.date + 'T12:00:00Z').getUTCDay();
      paid.byWeekday[wd]++; if (wd === 0) y.sundays++;
      if (t.hour != null) { y.withTime++; paid.byHour[inSummer(t.date) ? 'summer' : 'winter'][Math.floor(t.hour)]++; if (t.hour >= 20) y.after20[inSummer(t.date) ? 'summer' : 'winter']++; }
      const p = parsePlace(t.place), street = p && p.street ? findStreet(p.street) : '';
      const hits = street ? blocksAt(street, Math.floor(p.number / 100) * 100) : [];
      if (!hits.length) continue;
      y.placed++; paid.placed++;
      // inside the traced zone, its pedestrian blocks included (they were open to cars in some of these years)
      if (hits.some((b) => zone.has(b.id) || boundary.has(b.id) || pedestrianIds.has(b.id))) { y.inZone++; paid.inZone++; for (const b of hits) perBlock.set(b.id, (perBlock.get(b.id) || 0) + 1 / hits.length); }
      else { const k = `${street} ${Math.floor(p.number / 100) * 100}`; outside.set(k, (outside.get(k) || 0) + 1); }
    }
    paid.years[src.year] = y;
  }
  const zoneBlocks = [...zone].map((id) => byId.get(id));
  const quiet = zoneBlocks.filter((b) => !(perBlock.get(b.id) >= 5)).map((b) => ({ c: String(b.id), s: displayName(b.name), n: span(b), tickets: Math.round(perBlock.get(b.id) || 0) }));
  const busiestBanned = [...perBlock].filter(([id]) => banSides.has(id + '|L') && banSides.has(id + '|R'))
    .map(([id, v]) => ({ c: String(id), s: displayName(byId.get(id).name), n: span(byId.get(id)), tickets: Math.round(v) })).sort((a, b) => b.tickets - a.tickets);

  const traffic2 = { years: {}, noParking: { total: 0, placed: 0, onBannedBlocks: 0, byHour: Array(24).fill(0), byHourOnDaytimeBans: Array(24).fill(0) } };
  const NO_PARKING = /^(ESTACIONAR LUGAR PROHIBIDO|LUGAR RESERVADO\/ PROHIBIDO)$/;
  const hot = new Map();
  for (const src of SOURCES.trafficTickets) {
    const sep = src.year === 2021 ? ';' : ',';
    const text = fs.readFileSync(CACHE + src.file, src.year === 2021 ? 'latin1' : 'utf8');
    const lines = text.split(/\r?\n/).slice(1).filter(Boolean);
    const y = { rows: lines.length, parking: {}, noParking: 0, placed: 0, onBannedBlocks: 0 };
    for (const line of lines) {
      const t = trafficTicket(csvLine(line, sep));
      if (!t) continue;
      if (/^ESTAC/.test(t.what)) y.parking[t.what] = (y.parking[t.what] || 0) + 1;
      if (!NO_PARKING.test(t.what)) continue;
      y.noParking++; traffic2.noParking.total++;
      if (t.hour != null) traffic2.noParking.byHour[Math.floor(t.hour) % 24]++;
      const p = parsePlace(t.place);
      let hits = [], key = '';
      if (p && p.street) { const s = findStreet(p.street); if (s) { hits = blocksAt(s, Math.floor(p.number / 100) * 100); key = `${displayName(s)} ${Math.floor(p.number / 100) * 100}`; } }
      else if (p && p.a) {
        const a = findStreet(p.a), b2 = findStreet(p.b);
        if (a && b2) { hits = (byName.get(a) || []).filter((b) => crossesAt(b, b.a).has(b2) || crossesAt(b, b.z).has(b2)); key = `${displayName(a)} y ${displayName(b2)}`; }
      }
      if (!hits.length) continue;
      y.placed++; traffic2.noParking.placed++;
      const banned = hits.filter((b) => banSides.has(b.id + '|L') || banSides.has(b.id + '|R'));
      if (banned.length) {
        y.onBannedBlocks++; traffic2.noParking.onBannedBlocks++;
        if (t.hour != null && banned.every((b) => ['L', 'R'].every((lr) => (banSides.get(b.id + '|' + lr) || { kind: 'daytime' }).kind === 'daytime'))) traffic2.noParking.byHourOnDaytimeBans[Math.floor(t.hour) % 24]++;
      }
      const h = hot.get(key) || { place: key, tickets: 0, banned: banned.length ? [...new Set(banned.flatMap((b) => ['L', 'R'].map((lr) => banSides.get(b.id + '|' + lr)?.kind).filter(Boolean)))] : [], inZone: hits.some((b) => zone.has(b.id)), ids: hits.map((b) => String(b.id)) };
      h.tickets++; hot.set(key, h);
    }
    traffic2.years[src.year] = y;
  }
  const hotspots = [...hot.values()].sort((a, b) => b.tickets - a.tickets).slice(0, 30);

  // 7. write
  const holidays = { ...H, ...derivedHolidays(2027) };
  const lats = out.flatMap((b) => b.g.map((p) => p[1])), lngs = out.flatMap((b) => b.g.map((p) => p[0]));
  const zl = zoneBlocks.flatMap((b) => b.coords), zlat = zl.map((p) => p[1]), zlng = zl.map((p) => p[0]);
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, b) => s + b.d.length, 0);
  const seg = {
    _meta: { generated, preview: true, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides carry flag 128 on every rule',
      sources: [SOURCES.streets.url, SOURCES.zone.url, SOURCES.bans.url, 'OpenStreetMap (Overpass), © OpenStreetMap contributors, ODbL'],
      credit: 'Callejero: Municipalidad de General Pueyrredon, ODbL. Direction of traffic: © OpenStreetMap contributors, ODbL.' },
    dates: verano,
    b: out,
  };
  const city = {
    id: 'mar-del-plata', name: 'Mar del Plata', region: 'Argentina', tz: 'America/Argentina/Buenos_Aires',
    center: [r6((Math.min(...zlat) + Math.max(...zlat)) / 2), r6((Math.min(...zlng) + Math.max(...zlng)) / 2)], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: 'https://www.argentina.gob.ar/feriados', holidayRule: 'all',
    // no `fine`: the page shows it on no parking sides too, and the fine for parking where it is banned (provincial traffic
    // law, set by the municipal court) was not found; the paid parking fine is in paidAfterpass, shown on paid sides only
    tow: 'sometimes',
    agency: 'Municipalidad de General Pueyrredon, Subsecretaría de Transporte y Tránsito',
    scheduleUrl: 'https://www.mardelplata.gob.ar/estacionamientodigital',
    kinds: true,
    languages: ['es', 'en'],
    credit: 'Callejero: Municipalidad de General Pueyrredon (ODbL) · direction of traffic © OpenStreetMap contributors',
    creditUrl: 'https://datos.mardelplata.gob.ar/?q=dataset/callejero',
    sources: [
      { name: 'Callejero (Municipalidad de General Pueyrredon)', url: SOURCES.streets.url, license: 'ODbL', fetched: fetched(SOURCES.streets.file) },
      { name: 'Ordenanza 23.457 (estacionamiento medido: zona y horarios)', url: SOURCES.zone.url, license: 'public law', fetched: fetched(SOURCES.zone.file) },
      { name: 'Estacionamiento digital: zonas y horarios (Municipio)', url: SOURCES.zonePage.url, license: 'municipal page', fetched: fetched(SOURCES.zonePage.file) },
      { name: 'Ordenanza 21.260, texto actualizado hasta la Ordenanza 26.943 (prohibiciones de estacionamiento)', url: SOURCES.bans.url, license: 'public law', fetched: fetched(SOURCES.bans.file) },
      { name: 'OpenStreetMap (sentido de circulación, calles peatonales)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL, © OpenStreetMap contributors', fetched: fetched(SOURCES.osm.file) },
      { name: 'Feriados nacionales 2026', url: SOURCES.holidays.url, license: 'argentina.gob.ar', fetched: fetched(SOURCES.holidays.file) },
    ],
    // the paid card (index.html): its rows, since the hours change with the season, and the line under them
    paidFacts: [['Mon to Sat', '8 AM to 8 PM'], ['16 Dec to 15 Mar', '8 AM to 11 PM']],
    paidNote: 'Free on Sundays and holidays · pay in the SEM Mobile app or at a shop',
    paidAfterpass: 'Not paying: 30 hours of parking if you pay within 24 hours, then 100 to 150 hours at the municipal court.',
    words: {
      what: 'parking rules', tagline: 'paid parking and no parking, curb by curb',
      rule: 'Downtown, between Buenos Aires, España, Colón and 25 de Mayo, parking is paid Monday to Saturday, 8 to 20, and 8 to 23 from 16 December to 15 March. Some streets ban parking from 7 to 24 or all day.',
      afterpass: 'No parking applies every day, holidays too.',   // on the no parking sides; paid sides read paidAfterpass
      dataNotes: 'The paid zone is drawn from the ordinance\'s boundary streets on the Municipio\'s street map, and the no parking streets from the ordinance\'s list (updated April 2026). Outside downtown the map shows only those streets. Signs, loading zones, bus stops and garage entrances are not in the data: the posted sign always has the final word.',
      alerts: 'Alerts work on the no parking streets.',
    },
    og: { h1: 'Sabé dónde<br>estacionar en<br>Mar del Plata', h1Size: 58, sub: 'El estacionamiento medido y las prohibiciones de cada cuadra, con alertas.',
      from: 'con datos del Municipio', no: '<span style="font-size:27px">ESTACIONAMIENTO</span><br>MEDIDO', days: 'LUNES A SÁBADOS', time: '8 <span class="to">a</span> 20 <small>HS</small>', tow: '',
      plate: 'Gratis hasta <em>lun. 8 h</em>' },
    words_es: {
      rule: 'En el centro, entre Buenos Aires, España, Colón y 25 de Mayo, el estacionamiento es medido de lunes a sábados de 8 a 20, y de 8 a 23 del 16 de diciembre al 15 de marzo. En algunas calles está prohibido estacionar de 7 a 24 o todo el día.',
      afterpass: 'La prohibición rige todos los días, feriados incluidos.',
      paidAfterpass: 'Si no pagás: 30 horas de estacionamiento si pagás dentro de las 24 horas, y después de 100 a 150 horas en el Juzgado de Faltas.',
      dataNotes: 'La zona del medido sale de las calles que la limitan según la ordenanza, dibujada sobre el callejero del Municipio, y las calles con prohibición, de la lista de la ordenanza (actualizada en abril de 2026). Fuera del centro el mapa muestra solo esas calles. Los carteles, las zonas de carga y descarga, las paradas de colectivo y las entradas de garaje no están en los datos: siempre manda el cartel.',
      alerts: 'Las alertas funcionan en las calles con prohibición.',
      paidFacts: [['Lun. a sáb.', '8 a 20 h'], ['16/12 al 15/3', '8 a 23 h']],
      paidNote: 'Gratis domingos y feriados · pagás con la app SEM Mobile o en comercios',
    },
  };
  const report = {
    generated, preview: true,
    in: { callejeroRows: streetsF.length, osmWays: ways.length, osmPedestrianWays: pedestrian.length },
    zone: { blocks: zone.size, boundaryBlocks: boundary.size, rule: 'Ord. 23.457 art. 2: Buenos Aires, España, Av. Colón, 25 de Mayo and Diagonal Alberdi\'s north roadway; boundary streets both sides (press: "inclusive")',
      corners: { colonBuenosAires: A, colonEspana: B, espana25deMayo: C, mayoAlberdi: D, alberdiCoast: E, buenosAiresSanMartin: F },
      pedestrianLeftOut: pedestrianBlocks.map((b) => ({ c: String(b.id), s: displayName(b.name), n: span(b), paidTickets2014to2018: Math.round(perBlock.get(b.id) || 0) })),
      pedestrianNote: 'OpenStreetMap draws these as pedestrian streets today; a block with hundreds of paid tickets in 2014 to 2018 was open to cars then (unverified when it closed)',
      spacesByOrdinance: 3818, hours: 'Mon to Sat 8 to 20 (16 Mar to 15 Dec), 8 to 23 (16 Dec to 15 Mar); free on Sundays, holidays and asuetos' },
    bans: { entries: BANS.length, drawn: banReport.filter((b) => b.drawn).length, skipped: banReport.filter((b) => !b.drawn).length, list: banReport,
      sidesInZone: inZoneBanned,
      zoneBlocksLeftUnsure: [...unsure].filter((id) => zone.has(id)).map((id) => ({ c: String(id), s: displayName(byId.get(id).name), n: span(byId.get(id)),
        sidesDrawn: ['L', 'R'].filter((lr) => banSides.has(id + '|' + lr)).length })),
      flags: 'never 1|2|32 (tow not verified); 7 to 24 is 1|32' },
    out: { stubsLeftOut: stubs, blocks: out.length, sides, inZoneBlocks: out.filter((b) => b.h).length, outsideZoneBlocks: out.filter((b) => !b.h).length, bySideKind: counts },
    paidTickets: {
      source: 'Estacionamiento Medido - Infracciones, 2014 to 2018 (ODbL); street and hundred, no side; 2015 has no times',
      total: paid.total, placed: paid.placed, inZone: paid.inZone, inZoneShare: +(paid.inZone / paid.placed).toFixed(4), years: paid.years,
      byHour: paid.byHour, byWeekday: { sun: paid.byWeekday[0], mon: paid.byWeekday[1], tue: paid.byWeekday[2], wed: paid.byWeekday[3], thu: paid.byWeekday[4], fri: paid.byWeekday[5], sat: paid.byWeekday[6] },
      outsideZoneTop: [...outside].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => ({ place: k, tickets: v })),
      zoneBlocksWithFewTickets: { count: quiet.length, note: 'under 5 tickets in five years: pedestrian, banned, a plaza side or a short link', examples: quiet.slice(0, 40) },
      ticketedBlocksBannedBothSides: busiestBanned.slice(0, 20),
    },
    noParkingTickets: { source: 'Actas de Constatación - Tránsito: 2018 (full year) and January to April 2021 (ODbL)', reasons: 'ESTACIONAR LUGAR PROHIBIDO and LUGAR RESERVADO/ PROHIBIDO',
      ...traffic2.noParking, years: traffic2.years, hotspots },
    holidays: { kept: Object.keys(holidays).length, rule: 'national inamovible and trasladable, and the national list\'s holidays for the Province of Buenos Aires; no laborable, tourist days and municipal asuetos stay paid (unverified)', derived2027: true },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), zone ${zone.size} blocks,`,
    `bans drawn ${report.bans.drawn}/${BANS.length}, paid tickets in zone ${(100 * report.paidTickets.inZoneShare).toFixed(1)}%,`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
