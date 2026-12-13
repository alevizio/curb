#!/usr/bin/env node
// Mendoza (Ciudad de Mendoza, Argentina) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/mendoza.md).
// The City publishes no rule per curb side. What it publishes, and what this build reads:
//
//   1. Paid blocks, "Estacionamiento Medido" (ArcGIS layer 26 of Uso_público_Movilidad_Urbana_y_Transporte, surveyed
//      June to August 2024): 214 lines on the street centerlines, with days, hours and spaces, and spaces per side only for
//      the north and south sides. No license stated on the layer.
//   2. The same program in 2020 (CKAN "Estacionamiento Medido", KMZ, CC BY 4.0): spaces per compass side, so it gives the
//      paid side of many blocks the 2024 layer leaves without one.
//   3. The City's current hours, from its own pages: the card (tarjeta) instructions for 2026 (Monday to Friday 8 to 20,
//      Saturday 8 to 13) and the digital system's page (Zona Centro Monday to Thursday 8 to 24, Friday and Saturday 8 to 2;
//      Zona Parque Cívico Monday to Friday 8 to 14; national, provincial and municipal holidays free). The 2024 layer's own
//      hours ("8:30 - 13:30 / 16:30 - 21:00") are the 2020 file's, out of date: they are read and reported, not used.
//   4. The digital zones' streets and sides from their decrees (361/25 as quoted by the press, 959/25 from the Boletín).
//   5. Road signs (ArcGIS layer 23 of Infraestructura): points geocoded from a house number, no extent, no date. A no
//      parking sign becomes a whole side only when two or more of them span most of that side (see signNever).
//   6. Street centerlines (Servicio_Calles), the City's 13 secciones for `h`, and the national holiday file.
//   7. OpenStreetMap (ODbL) for one thing only: the direction of traffic, for Ley 9024 art. 53 (in town you park on the
//      right; the left side of the roadway is prohibited unless a sign says otherwise). The left side of a one way block
//      is drawn as never, unless the City's data or signs say that side is paid or allowed.
//
// Kinds as in Buenos Aires (city.json `kinds`): a paid side is weekly rules all flagged 128; never is seven all-day rules
// flagged 1|2|32 (+64 no stopping); a side the build knows nothing about is left out. No side is ever written as free:
// nothing the City publishes says a side is free.
//
// Run: node scripts/cities/mendoza.mjs [--refresh] [--left-side]   (inputs cached in private/cache/mendoza/; --left-side
// also draws Ley 9024 art. 53 on every one way block, see step 6)

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, lineLen, matchCurbs, limits, addresses, hoodAt, midpoint, compass, fetchLayer } from './santa-monica.mjs';
import { nameEs, derivedHolidays } from './buenos-aires.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/mendoza/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/mendoza/';
const log = (...a) => console.error('[mendoza]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const GIS = 'https://webgis.ciudaddemendoza.gob.ar/server/rest/services/';
const OSM_BOX = '-32.907,-68.919,-32.860,-68.815';   // the street layer's extent, a little wider
export const SOURCES = {
  paid: { url: GIS + 'Uso_p%C3%BAblico_Movilidad_Urbana_y_Transporte/FeatureServer/26', oid: 'objectid', file: 'paid-2024.geojson' },
  paid2020: { url: 'https://datos.ciudaddemendoza.gob.ar/dataset/e7150ce0-bbef-43b2-bcfa-360a2a9a8085/resource/e7595c7b-3286-41e6-ab19-247fc3440ed3/download/estacionamiento-medido.kmz', file: 'paid-2020.kmz' },
  signs: { url: GIS + 'Infraestructura/FeatureServer/23', oid: 'objectid', file: 'signs.geojson' },
  streets: { url: GIS + 'Servicio_Calles/FeatureServer/0', oid: 'objectid', file: 'streets.geojson' },
  sections: { url: GIS + 'Demarcaci%C3%B3n_y_Divisiones/FeatureServer/6', oid: 'objectid', file: 'secciones.geojson' },
  holidays: { url: 'https://www.argentina.gob.ar/sites/default/files/holidays-2026-es.json', file: 'holidays-2026.json' },
  osm: { url: 'https://overpass-api.de/api/interpreter', file: 'osm-ways.json',
    query: `[out:json][timeout:90];way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|trunk|primary_link|secondary_link|tertiary_link|service)$"](${OSM_BOX});out tags geom;` },
};
// The City's own pages behind the hours and the rule (read 13 Dec 2026)
export const PAGES = {
  digital: 'https://ciudaddemendoza.gob.ar/sistema-estacionamiento-digital/',
  card: 'https://ciudaddemendoza.gob.ar/wp-content/uploads/2026/09/Instrucciones-tarjeta-Estacionamiento-Medido-2026.docx',
  decree959: 'https://www.elsol.com.ar/wp-content/uploads/2025/09/pedido_289010_29082025.pdf',
  ley9024: 'https://ciudaddemendoza.gob.ar/wp-content/uploads/2024/11/LEY-9024-TRANSITO-MENDOZA.pdf',
};

const LAT0 = -32.89, LON0 = -68.845, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export const plain = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9:]+/g, ' ').trim();

// ---------- rules ----------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, TOW: 2, NO_PARKING: 32, NO_STOPPING: 64, PAID: 128 };
/** Never: every day, all day, holidays too, towable (Ley 9024 art. 54 b); `noStop` adds no stopping either. */
export const neverRules = (noStop = false) => [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0,
  FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING | (noStop ? FLAG.NO_STOPPING : 0)]);
const paid = (days, from, to) => days.map((d) => [d, from, to, 31, 0, FLAG.PAID]);
const MON_FRI = [1, 2, 3, 4, 5];

// The City's current paid hours. Paid rules are off on holidays (no flag 1): "Los feriados nacionales, provinciales y
// municipales son de libre estacionamiento" (the digital system's page; the card's instructions don't say, assumed the same).
export const SCHEDULES = {
  card: { rules: [...paid(MON_FRI, 8, 20), ...paid([6], 8, 13)], words: 'card: Monday to Friday 8 to 20, Saturday 8 to 13', source: PAGES.card },
  cardWeekdays: { rules: paid(MON_FRI, 8, 20), words: 'card, the layer says Monday to Friday: 8 to 20', source: PAGES.card },
  morning: { rules: paid(MON_FRI, 8, 14), words: 'Monday to Friday 8 to 14 (Parque Cívico, Barrio Bombal)', source: PAGES.digital },
  digital: { rules: [...paid([1, 2, 3, 4], 8, 24), ...paid([5, 6], 8, 2)], words: 'digital Zona Centro: Monday to Thursday 8 to 24, Friday and Saturday 8 to 2', source: PAGES.digital },
};

const DAYS = { 'LUNES A VIERNES': MON_FRI, 'LUNES A SABADO': [1, 2, 3, 4, 5, 6], 'LUNES A DOMINGO': [0, 1, 2, 3, 4, 5, 6] };
const hourOf = (h, m) => (m && m !== '00' ? `${+h}:${m}` : +h);
const hours = (v) => (typeof v === 'number' ? v : +v.split(':')[0] + v.split(':')[1] / 60);
/** The layer's days and hours, as written ("Lunes a Sábado", "8:30 - 13:30 / 16:30 - 21:00") → { days, windows: [[from, to]] }. */
export function layerHours(dias, horario) {
  const days = DAYS[plain(dias)] || null;
  const windows = [];
  for (const w of String(horario ?? '').split('/')) {
    const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(?:-|a)\s*(\d{1,2})(?::(\d{2}))?\s*$/.exec(w);
    if (!m) continue;
    const to = hourOf(m[3], m[4]);
    windows.push([hourOf(m[1], m[2]), to === 0 ? 24 : to]);
  }
  return { days, windows };
}
/** The layer's days and hours as CURB rules: one rule flagged 128 per window and day (a window ending before it starts
 *  crosses midnight). Kept to report what the layer says; the build uses the City's current hours (scheduleFor). */
export function layerRules(dias, horario) {
  const { days, windows } = layerHours(dias, horario);
  return days ? days.flatMap((d) => windows.map(([a, b]) => [d, a, b, 31, 0, FLAG.PAID])) : [];
}
/** Which of the City's current schedules a 2024 row is on, from what its days and hours say: { key } or { skip: why }. */
export function scheduleFor(dias, horario) {
  const { days, windows } = layerHours(dias, horario);
  if (!days) return { skip: `days "${dias}"` };
  if (windows.some(([a, b]) => hours(b) < hours(a))) return { skip: `night hours "${horario}": the 2024 layer's, current hours unverified` };
  const w = windows.map(([a, b]) => `${a}-${b}`).join(' / '), weekdays = days.length === 5;
  if (weekdays && (!windows.length || w === '8-14')) return { key: 'morning' };
  if (w === '8:30-13:30 / 16:30-21' || w === '8-20') return { key: weekdays ? 'cardWeekdays' : 'card' };
  return { skip: `hours "${horario}"` };
}

/** What a side's rules mean (as lib/city.js reads them): paid | never | nostop | timed. */
export function kindOf(rules) {
  if (rules.every((r) => r[5] & FLAG.PAID)) return 'paid';
  const allDay = rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & FLAG.NOT_SUSPENDED));
  return allDay ? (rules.some((r) => r[5] & FLAG.NO_STOPPING) ? 'nostop' : 'never') : 'timed';
}

// ---------- the digital zones' decrees --------------------------------------------------------------

// Decreto 361/25 (digital Zona Centro, from 1 April 2025): streets and sides as quoted in the press on 1 April 2025; the
// decree's own text was not found. Decreto 959/25 (Parque Cívico, from 1 September 2025): Boletín Oficial 32424, 1 Sep 2025.
// `sides`: 'both', or the compass sides ("margen sur") the decree names. Street names are the centerline layer's.
export const ZONES = [
  { zone: 'digital', street: 'ARISTIDES VILLANUEVA', sides: 'both', text: 'Arístides Villanueva: en su totalidad, costado norte y sur' },
  { zone: 'digital', street: 'J B JUSTO', sides: 'both', text: 'Juan B. Justo en su totalidad, costado norte y sur' },
  { zone: 'digital', street: 'BELGRANO', from: 'J B JUSTO', to: 'PEDRO MOLINA', sides: 'both', text: 'Belgrano, desde Juan B. Justo a Pedro Molina, costado este y oeste' },
  { zone: 'digital', street: 'SARMIENTO', from: 'BELGRANO', to: '25 DE MAYO', sides: 'both', text: 'Sarmiento, desde Belgrano hasta 25 de Mayo, costado norte y sur' },
  { zone: 'digital', street: 'T BENEGAS', from: 'ARISTIDES VILLANUEVA', to: 'R ORTEGA', sides: 'both', text: 'Tiburcio Benegas, desde Arístides Villanueva a Rufino Ortega, costado este y oeste' },
  { zone: 'morning', street: 'J L PELTIER', from: 'LA PAMPA', to: 'BELGRANO', sides: ['South', 'North'], text: 'L. Peltier: márgenes sur y norte desde La Pampa a Belgrano' },
  { zone: 'morning', street: 'VIRGEN DEL CARMEN DE CUYO', from: 'LA PAMPA', to: 'V OBLIGADO', sides: ['South', 'North'], text: 'Virgen del Carmen de Cuyo: márgenes sur y norte desde La Pampa a V. de Obligado' },
  { zone: 'morning', street: 'PEDRO MOLINA', from: 'BELGRANO', to: 'PATRICIAS MENDOCINAS', sides: ['South'], text: 'Pedro Molina: margen sur desde Belgrano a Patricias Mendocinas' },
  { zone: 'morning', street: 'LA PAMPA', from: 'PEDRO MOLINA', to: 'J L PELTIER', sides: ['West'], text: 'La Pampa: margen oeste desde Pedro Molina a L. Peltier' },
  { zone: 'morning', street: 'BELGRANO', from: 'VIRGEN DEL CARMEN DE CUYO', to: 'PEDRO MOLINA', sides: ['East'], text: 'Belgrano: margen este desde Virgen del Carmen de Cuyo a Pedro Molina' },
  { zone: 'morning', street: 'PERU', from: 'VIRGEN DEL CARMEN DE CUYO', to: 'PEDRO MOLINA', sides: ['West'], text: 'Perú: margen oeste desde Virgen del Carmen de Cuyo a Pedro Molina' },
  { zone: 'morning', street: 'V OBLIGADO', sides: ['East', 'South', 'North'], text: 'Vuelta de Obligado margen este y márgenes sur y norte' },
];

/** Does side `lr` of a block face one of `dirs` ('North', 'East', ...)? A diagonal ('Northeast') faces both. */
export const faces = (coords, lr, dirs, project = xy) => dirs.some((d) => compass(coords, lr, project).includes(d));

// ---------- geometry helpers --------------------------------------------------------------------------

function segIndex(lines, cellM, project) {   // lines: [{ coords, ...payload }] → grid of segments
  const cell = (v) => Math.floor(v / cellM), grid = new Map();
  for (const ln of lines) {
    const pts = ln.coords.map(project);
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      for (let cx = cell(Math.min(x1, x2)) - 1; cx <= cell(Math.max(x1, x2)) + 1; cx++)
        for (let cy = cell(Math.min(y1, y2)) - 1; cy <= cell(Math.max(y1, y2)) + 1; cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, ln]);
        }
    }
  }
  return { at: (x, y) => grid.get(cell(x) + ',' + cell(y)) || [] };
}

/**
 * The direction of traffic on each block, from OpenStreetMap ways: `ways` = [{ coords, oneway: 1 | -1 | 0 }]. Every 5 m
 * of block takes the nearest way within `maxD` m running within ~25° of it. Returns Map(block id → 'fwd' | 'back' | 'two')
 * ('fwd': traffic runs from the block's first point to its last), only where at least 60% of the block is matched and
 * 80% of that agrees.
 */
export function trafficDirections(blocks, ways, { maxD = 12, cosMin = 0.9, step = 5, project = xy } = {}) {
  const idx = segIndex(ways, 50, project), out = new Map();
  for (const b of blocks) {
    const pts = b.coords.map(project);
    let len = 0, fwd = 0, back = 0, two = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], l = Math.hypot(x2 - x1, y2 - y1);
      if (!l) continue;
      const n = Math.max(1, Math.round(l / step)), w = l / n, ux = (x2 - x1) / l, uy = (y2 - y1) / l;
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n, px = x1 + t * (x2 - x1), py = y1 + t * (y2 - y1);
        len += w;
        let best = null;
        for (const [ax, ay, bx, by, way] of idx.at(px, py)) {
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          if (!l2) continue;
          const cos = (dx * ux + dy * uy) / Math.sqrt(l2);
          if (Math.abs(cos) < cosMin) continue;
          const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
          if (d <= maxD && (!best || d < best.d)) best = { d, cos, way };
        }
        if (!best) continue;
        if (!best.way.oneway) two += w;
        else if ((best.cos > 0) === (best.way.oneway > 0)) fwd += w;
        else back += w;
      }
    }
    const got = fwd + back + two;
    if (!len || got < 0.6 * len) continue;
    const dir = two >= 0.8 * got ? 'two' : fwd >= 0.8 * got ? 'fwd' : back >= 0.8 * got ? 'back' : null;
    if (dir) out.set(b.id, dir);
  }
  return out;
}
/** OSM's oneway tag → 1 (along the way), -1 (against it), 0 (both ways). A roundabout is one way. */
export function onewayOf(tags = {}) {
  const v = String(tags.oneway ?? '').toLowerCase();
  if (['yes', '1', 'true'].includes(v)) return 1;
  if (['-1', 'reverse'].includes(v)) return -1;
  if (v === 'no') return 0;
  return tags.junction === 'roundabout' || tags.junction === 'circular' ? 1 : 0;
}

/** Of `blocks`, the ones whose midpoint lies between where `street` meets `from` and `to` (within `band` m of that line). */
export function between(blocks, a, b, { band = 60, project = xy } = {}) {
  const [ax, ay] = project(a), [bx, by] = project(b), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  return blocks.filter((p) => {
    const [px, py] = project(midpoint(p.coords)), t = ((px - ax) * dx + (py - ay) * dy) / l2;
    return t > 0 && t < 1 && Math.abs((px - ax) * dy - (py - ay) * dx) / Math.sqrt(l2) <= band;
  });
}
/** Where two streets meet: the vertex of `A` closest to any segment of `B`, if within `maxD` m. */
export function meet(A, B, { maxD = 25, project = xy } = {}) {
  let best = null;
  for (const p of A) for (const c of p.coords) {
    const [px, py] = project(c);
    for (const q of B) {
      const pts = q.coords.map(project);
      for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
        const d = Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
        if (d <= maxD && (!best || d < best.d)) best = { d, c };
      }
    }
  }
  return best ? best.c : null;
}

/** Which sides of a centerline carry house numbers: 'L', 'R', both, or none. One side only = one carriageway of a divided avenue. */
export function numberedSides(p) {
  const has = (a, b) => (+a || 0) > 0 || (+b || 0) > 0;
  return [...(has(p.cal_l_f_add, p.cal_l_t_add) ? ['L'] : []), ...(has(p.cal_r_f_add, p.cal_r_t_add) ? ['R'] : [])];
}

/** The sides of a block a count per compass side names: counts { North, South, East, West } (spaces). */
export function sidesFromCounts(coords, counts, project = xy) {
  const out = new Set();
  for (const lr of ['L', 'R']) {
    const c = compass(coords, lr, project);
    for (const [dir, n] of Object.entries(counts)) if (n > 0 && c.includes(dir)) out.add(lr);
  }
  return [...out];
}

// ---------- the 2020 file -------------------------------------------------------------------------------

/** The 2020 KML's placemarks → [{ ref, spaces, North, South, East, West, days, hours, saturday, coords: [[lng,lat]...][] }]. */
export function parseKml2020(kml) {
  const out = [];
  for (const pm of String(kml).split('<Placemark').slice(1)) {
    const f = {};
    for (const m of pm.matchAll(/<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>/g)) f[m[1].trim()] = m[2].trim();
    const coords = [...pm.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g)]
      .map((m) => m[1].trim().split(/\s+/).map((t) => t.split(',').slice(0, 2).map(Number))).filter((c) => c.length > 1);
    if (!coords.length) continue;
    out.push({ ref: f.Referencia || '', spaces: +f.Lugares || 0, North: +f.Lado_Norte || 0, South: +f.Lado_Sur || 0,
      East: +f.Lado_Este || 0, West: +f.Lado_Oeste || 0, days: f.Dias || '', hours: f.Horario || '', saturday: f.Hora_Sa || '', coords });
  }
  return out;
}

// ---------- signs -------------------------------------------------------------------------------------------

// Streets whose sign points the street itself contradicts, left out of signNever. San Martín: Street View of July 2026 shows
// cars parked along the whole west curb from Espejo to Las Heras, where the sign layer's points made the side no parking or
// no stopping; the City made that side paid in June 2026 (press), after the layer's signs were surveyed.
export const STALE_SIGN_STREETS = new Set(['San Martin']);

export const BAN = { 'PROHIBIDO ESTACIONAR': 'never', 'PROHIBIDO ESTACIONAR Y DETENERSE': 'nostop',
  'PROHIBIDO ESTACIONAR DE LUNES A VIERNES DE 7 A 21': 'weekdays' };
export const ALLOW = new Set(['PERMITIDO ESTACIONAR', 'ESTACIONAMIENTO MEDIDO', 'PERMITIDO ESTACIONAR A 45',
  'PERMITIDO ESTACIONAR DE 8:30 A 14:00']);
/** Ley 9024's weekday ban, as a sign says it: Monday to Friday 7 to 21, holidays too (the sign names days, not business days). */
export const WEEKDAY_BAN = MON_FRI.map((d) => [d, 7, 21, 31, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING]);

/**
 * A side's signs → its rules, or null. The national sign standard (Decreto 779/95, Anexo L, R.8) reads one sign as the whole
 * block side and two as the stretch between them ("entre discos"). The City's points are geocoded from a house number and
 * sit anywhere along the block (no more often near its start than in the middle), so one sign can't be told from a sign
 * for one doorway. Rule: a side is never only when two or more ban signs of one meaning span at least `span` of its
 * house numbers and no sign on it allows parking. `signs` = [{ tipo, rel (0 to 1 along the side's numbers) }].
 */
export function signNever(signs, { span = 0.7 } = {}) {
  if (signs.some((s) => ALLOW.has(s.tipo))) return null;
  const bans = signs.filter((s) => BAN[s.tipo]);
  if (bans.length < 2) return null;
  const kinds = new Set(bans.map((s) => BAN[s.tipo]));
  if (kinds.has('weekdays') && kinds.size > 1) return null;
  const rel = bans.map((s) => s.rel);
  if (Math.max(...rel) - Math.min(...rel) < span) return null;
  if (kinds.has('weekdays')) return WEEKDAY_BAN;
  return neverRules(!kinds.has('never'));
}

// ---------- holidays -----------------------------------------------------------------------------------

/** The national file → the days paid parking stops: national holidays (inamovible, trasladable) and the ones the file
 *  names for Mendoza ("especial ... Mendoza"). "No laborable" and tourist days stay business days (unverified). */
export function holidaysMendoza(file) {
  const items = (file?.mainEntity?.itemListElement || []).map((x) => x.item).filter(Boolean);
  if (items.length < 20) throw new Error(`holidays: ${items.length} items, expected the year's list`);
  const out = {};
  for (const i of items) {
    const kind = i.additionalProperty?.value, d = i.startDate, name = String(i.name || '').replace(/\s+/g, ' ').trim();
    const here = kind === 'especial' && /Mendoza/i.test(name);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(kind === 'inamovible' || kind === 'trasladable' || here)) continue;
    out[d] = out[d] || name.replace(/\s*feriado en .*$/i, '').replace(/\s*\(\d+\/\d+\)$/, '');
  }
  return out;
}
/** Mendoza's provincial holiday (the press, every year; the provincial law was not read): 25 July, Santiago Apóstol. */
export const provincialHolidays = (y) => ({ [`${y}-07-25`]: 'Santiago Apóstol, patrono de Mendoza' });

// ---------- build -----------------------------------------------------------------------------------

const r6 = (v) => Math.round(v * 1e6) / 1e6;
async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
const layer = (src) => async () => ({ type: 'FeatureCollection', features: await fetchLayer(src) });
async function getJSON(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}
async function overpass() {   // the public server answers "at capacity" now and then: back off and retry
  for (let i = 0, wait = 30e3; ; i++, wait *= 2) {
    const r = await fetch(SOURCES.osm.url, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ data: SOURCES.osm.query }) });
    if (r.ok) return r.json();
    if (i >= 4) throw new Error(`Overpass: HTTP ${r.status}`);
    log(`Overpass: HTTP ${r.status}, again in ${wait / 1000} s`);
    await new Promise((res) => setTimeout(res, wait));
  }
}
function expectShape(name, features, fields, min) {
  if (features.length < min) throw new Error(`${name}: ${features.length} features, expected at least ${min}`);
  const missing = fields.filter((k) => !(k in (features[0].properties || {})));
  if (missing.length) throw new Error(`${name}: no field ${missing.join(', ')} (the layer changed)`);
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const group = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };

async function main() {
  const refresh = process.argv.includes('--refresh');
  const LEFT_SIDE = process.argv.includes('--left-side');   // draw Ley 9024 art. 53 (off by default: see step 6)
  const paidF = (await cached(SOURCES.paid.file, layer(SOURCES.paid), refresh)).features;
  const signsF = (await cached(SOURCES.signs.file, layer(SOURCES.signs), refresh)).features;
  const streetsF = (await cached(SOURCES.streets.file, layer(SOURCES.streets), refresh)).features;
  const sections = (await cached(SOURCES.sections.file, layer(SOURCES.sections), refresh)).features;
  const holidays2026 = await cached(SOURCES.holidays.file, () => getJSON(SOURCES.holidays.url), refresh);
  const osm = await cached(SOURCES.osm.file, overpass, refresh);
  const kmz = CACHE + SOURCES.paid2020.file;
  if (refresh || !fs.existsSync(kmz)) {
    log('fetching the 2020 paid blocks (KMZ)…');
    const r = await fetch(SOURCES.paid2020.url, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`${SOURCES.paid2020.url}: HTTP ${r.status}`);
    fs.writeFileSync(kmz, Buffer.from(await r.arrayBuffer()));
  }
  const rows2020 = parseKml2020(execFileSync('unzip', ['-p', kmz, 'doc.kml'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  if (rows2020.length < 240) throw new Error(`2020 paid blocks: ${rows2020.length}, expected 248 (the file changed)`);
  expectShape('paid', paidF, ['cal_street', 'lugares', 'lado_norte', 'lado_sur', 'dias', 'horario', 'tipologia', 'nom_completo'], 200);
  expectShape('signs', signsF, ['tipo', 'calle', 'num'], 5000);
  expectShape('streets', streetsF, ['cal_street_nam', 'cal_l_f_add', 'cal_l_t_add', 'cal_r_f_add', 'cal_r_t_add'], 3000);
  expectShape('sections', sections, ['name'], 13);
  log(`${paidF.length} paid rows (2024), ${rows2020.length} (2020), ${signsF.length} signs, ${streetsF.length} centerlines, ${osm.elements.length} OSM ways`);

  // 1. blocks: every centerline with a geometry
  const blocks = [];
  for (const f of streetsF) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1);
    if (!parts.length || !p.cal_street_nam) continue;
    blocks.push({ id: p.objectid, raw: plain(p.cal_street_nam), name: nameEs(p.cal_street_nam), coords: parts.flat(), props: p });
  }
  const byId = new Map(blocks.map((b) => [b.id, b])), byName = new Map();
  for (const b of blocks) group(byName, b.raw, b);
  const ends = limits(blocks, { project: xy });
  const len = new Map(blocks.map((b) => [b.id, lineLen(b.coords)]));

  // 2. traffic direction (OSM), checked against the City's own CONTRAMANO signs further down
  const ways = osm.elements.filter((w) => w.type === 'way' && w.geometry && w.tags?.highway !== 'service')
    .map((w) => ({ coords: w.geometry.map((g) => [g.lon, g.lat]), oneway: onewayOf(w.tags) }));
  const dir = trafficDirections(blocks, ways);

  // 3. signs → block side and place along it (house number parity and range)
  const signsBySide = new Map(), signMiss = {};
  for (const f of signsF) {
    const p = f.properties, n = parseInt(String(p.num ?? '').trim(), 10), tipo = String(p.tipo || '').trim();
    if (!BAN[tipo] && !ALLOW.has(tipo) && tipo !== 'CONTRAMANO' && tipo !== 'DOBLE MANO') continue;
    let hit = null;
    if (Number.isFinite(n)) for (const b of byName.get(plain(p.calle)) || []) {
      const q = b.props;
      for (const [lr, a, z] of [['L', q.cal_l_f_add, q.cal_l_t_add], ['R', q.cal_r_f_add, q.cal_r_t_add]])
        if (a && z && Math.min(a, z) <= n && n <= Math.max(a, z) && n % 2 === a % 2) hit = { b, lr, rel: (n - Math.min(a, z)) / Math.max(1, Math.abs(z - a)) };
    }
    if (!hit) { signMiss[tipo] = (signMiss[tipo] || 0) + 1; continue; }
    group(signsBySide, hit.b.id + '|' + hit.lr, { tipo, n, rel: hit.rel });
  }
  // CONTRAMANO ("wrong way") signs face traffic entering the wrong way, at the end where a one way block's traffic leaves:
  // a sign past the middle of the house numbers says traffic runs towards the higher numbers.
  const contramano = { agree: 0, disagree: 0, twoWayInOsm: 0, noOsm: 0, examples: [] };
  for (const [k, list] of signsBySide) for (const s of list) {
    if (s.tipo !== 'CONTRAMANO' || Math.abs(s.rel - 0.5) < 0.2) continue;
    const id = +k.split('|')[0], d = dir.get(id);
    if (!d) { contramano.noOsm++; continue; }
    if (d === 'two') { contramano.twoWayInOsm++; continue; }
    const b = byId.get(id), q = b.props, firstLow = Math.min(+q.cal_l_f_add || 1e9, +q.cal_r_f_add || 1e9) <= Math.min(+q.cal_l_t_add || 1e9, +q.cal_r_t_add || 1e9);
    const towardHigh = s.rel > 0.5, alongLine = towardHigh === firstLow;   // numbers rise along the line when its first end is low
    if ((d === 'fwd') === alongLine) contramano.agree++;
    else { contramano.disagree++; if (contramano.examples.length < 8) contramano.examples.push(`${b.name} ${s.n} (block ${id})`); }
  }

  // 4. the 2024 paid rows → blocks (their lines lie on the centerlines), and the 2020 rows the same way
  const onBlocks = (lines) => {
    const m = matchCurbs(lines, blocks, { maxD: 12, project: xy }), cover = new Map();
    for (const [key, side] of m.sides) {
      const id = +key.split('|')[0];
      for (const [label, s] of side.scheds) {
        if (!cover.has(id)) cover.set(id, new Map());
        cover.get(id).set(label, (cover.get(id).get(label) || 0) + s.len);
      }
    }
    const out = new Map();   // block id → [row labels covering at least half of it], the most first
    for (const [id, labels] of cover) {
      const kept = [...labels].filter(([, l]) => l >= 0.5 * len.get(id)).sort((a, b) => b[1] - a[1]).map(([lab]) => lab);
      if (kept.length) out.set(id, kept);
    }
    return out;
  };
  const rows24 = new Map(paidF.map((f) => [String(f.properties.objectid), f.properties]));
  const m24 = onBlocks(paidF.map((f) => ({ id: f.properties.objectid, coords: partsOf(f.geometry), rules: [], label: String(f.properties.objectid) })));
  const rows20 = new Map(rows2020.map((r, i) => [String(i), r]));
  const m20 = onBlocks(rows2020.map((r, i) => ({ id: i, coords: r.coords, rules: [], label: String(i) })));
  const rowsCovered = new Set([...m24.values()].flat());

  // 5. paid sides
  const sideRules = new Map(), why = new Map(), skipped = [], conflicts = [];
  const put = (id, lr, rules, reason) => { const k = id + '|' + lr; sideRules.set(k, rules); why.set(k, reason); };
  const decreeSides = new Map();   // block id → { zone, sides } from the decrees (they win over the 2024 layer)
  const zoneLog = [];
  for (const z of ZONES) {
    let list = byName.get(z.street) || [];
    if (z.from) {
      const a = meet(list, byName.get(z.from) || []), b = meet(list, byName.get(z.to) || []);
      list = a && b ? between(list, a, b) : [];
    }
    if (z.street === 'V OBLIGADO') list = list.filter((p) => midpoint(p.coords)[1] < -32.893);   // the Parque Cívico's stretch
    // a piece with no house numbers (a link between the two carriageways of an avenue) has no curb of its own
    const unnumbered = list.filter((b) => !numberedSides(b.props).length);
    list = list.filter((b) => numberedSides(b.props).length);
    zoneLog.push({ text: z.text, blocks: list.length, ...(unnumbered.length ? { unnumberedLeftOut: unnumbered.length } : {}) });
    for (const b of list) {
      const sides = numberedSides(b.props).filter((lr) => z.sides === 'both' || faces(b.coords, lr, z.sides));
      decreeSides.set(b.id, { zone: z.zone, sides: [...new Set([...(decreeSides.get(b.id)?.sides || []), ...sides])] });
    }
  }
  const how = { decree: 0, divided: 0, layer2024: 0, file2020: 0 };
  for (const [id, { zone, sides }] of decreeSides) for (const lr of sides) { put(id, lr, SCHEDULES[zone].rules, 'decree'); how.decree++; }
  const unknownSide = [], agree2020 = { same: 0, differ: 0, examples: [] };
  for (const [id, labels] of m24) {
    if (decreeSides.has(id)) continue;
    const b = byId.get(id), row = rows24.get(labels[0]);
    if (!(row.lugares > 0)) { skipped.push({ c: String(id), s: b.name, why: 'no spaces (lugares 0)' }); continue; }
    const sch = scheduleFor(row.dias, row.horario);
    if (sch.skip) { skipped.push({ c: String(id), s: b.name, row: row.objectid, why: sch.skip }); continue; }
    const rules = SCHEDULES[sch.key].rules, numbered = numberedSides(b.props);
    const r20 = (m20.get(id) || []).map((l) => rows20.get(l)).find((r) => r.North + r.South + r.East + r.West > 0);
    const by20 = r20 ? sidesFromCounts(b.coords, r20) : [];
    let sides = [], src = '';
    if (numbered.length === 1) { sides = numbered; src = 'divided'; }
    if (!sides.length) {
      sides = sidesFromCounts(b.coords, { North: row.lado_norte || 0, South: row.lado_sur || 0 }); src = 'layer2024';
      if (sides.length && by20.length) {
        if (sides.join() === by20.join()) agree2020.same++;
        else { agree2020.differ++; if (agree2020.examples.length < 8) agree2020.examples.push(`${b.name} (${id}): 2024 ${sides.join('+')}, 2020 ${by20.join('+')}`); }
      }
    }
    if (!sides.length && by20.length) { sides = by20; src = 'file2020'; }
    // No guess from the direction of traffic: of the one-sided paid blocks on one way streets, about a third are paid
    // on the left (report.json direction.paidSides), so "the right side" is not a safe default here.
    if (!sides.length) { unknownSide.push({ c: String(id), s: b.name, l: (ends.get(b) || []).join(' - '), row: row.objectid, dir: dir.get(id) || 'unknown' }); continue; }
    for (const lr of sides) { put(id, lr, rules, src); how[src]++; }
  }
  // where the paid sides stand relative to traffic (OSM): how often the City's paid side is the left one, where Ley 9024
  // art. 53 forbids parking unless a sign allows it
  const paidVsTraffic = { right: 0, left: 0, both: 0, twoWay: 0, unknown: 0, leftExamples: [] };
  for (const b of blocks) {
    const ps = ['L', 'R'].filter((lr) => sideRules.has(b.id + '|' + lr));
    if (!ps.length || numberedSides(b.props).length === 1) continue;
    const d = dir.get(b.id);
    if (d === 'two') { paidVsTraffic.twoWay++; continue; }
    if (d !== 'fwd' && d !== 'back') { paidVsTraffic.unknown++; continue; }
    if (ps.length === 2) { paidVsTraffic.both++; continue; }
    if (ps[0] === (d === 'fwd' ? 'L' : 'R')) { paidVsTraffic.left++; if (paidVsTraffic.leftExamples.length < 10) paidVsTraffic.leftExamples.push(`${b.name}, ${(ends.get(b) || []).join(' - ')} (${b.id}, ${why.get(b.id + '|' + ps[0])})`); }
    else paidVsTraffic.right++;
  }

  // 6. No parking signs that span most of a side (signNever), and, only with --left-side, Ley 9024 art. 53: the left side
  // of a one way block is never unless the City's data or signs say that side is paid or allowed. Off by default: the
  // City's own paid sides are on the left of OSM's traffic about a third of the time, so in the center the law's
  // exceptions are common and unpublished (docs/multi-city/mendoza.md, "The left side rule").
  const fromSigns = { sides: 0, onPaid: 0, stale: [], list: [] };
  for (const [k, list] of signsBySide) {
    const rules = signNever(list);
    if (!rules) continue;
    const [id, lr] = k.split('|'), b = byId.get(+id);
    if (STALE_SIGN_STREETS.has(b.name)) { fromSigns.stale.push(`${b.name}, ${(ends.get(b) || []).join(' - ')} ${lr}`); continue; }
    if (sideRules.has(k)) { fromSigns.onPaid++; conflicts.push({ side: k, why: 'no parking signs on a paid side', signs: list.map((s) => `${s.tipo} ${s.n}`) }); continue; }
    put(+id, lr, rules, 'signs'); fromSigns.sides++;
    fromSigns.list.push({ c: id, s: b.name, l: (ends.get(b) || []).join(' - '), side: lr, faces: compass(b.coords, lr, xy), kind: kindOf(rules),
      signs: list.filter((s) => BAN[s.tipo]).map((s) => `${s.tipo} ${s.n}`) });
  }
  const left = { drawn: LEFT_SIDE, sides: 0, keptPaid: 0, keptAllowSign: 0, keptSigns: 0 };
  for (const b of blocks) {
    const d = dir.get(b.id);
    if (d !== 'fwd' && d !== 'back') continue;
    const lr = d === 'fwd' ? 'L' : 'R', k = b.id + '|' + lr;
    if (sideRules.has(k)) { why.get(k) === 'signs' ? left.keptSigns++ : left.keptPaid++; continue; }
    if ((signsBySide.get(k) || []).some((s) => ALLOW.has(s.tipo))) { left.keptAllowSign++; continue; }
    left.sides++;
    if (LEFT_SIDE) put(b.id, lr, neverRules(), 'art53');
  }

  // what the signs say, side by side, for the report: where the ban, permit and paid signs stand relative to traffic
  const signSides = {};
  for (const [k, list] of signsBySide) {
    const [id, lr] = k.split('|'), d = dir.get(+id), rel = d === 'fwd' || d === 'back' ? ((d === 'fwd') === (lr === 'L') ? 'left' : 'right') : d === 'two' ? 'two way' : 'unknown';
    for (const s of list) { if (s.tipo === 'CONTRAMANO' || s.tipo === 'DOBLE MANO') continue; signSides[s.tipo] = signSides[s.tipo] || {}; signSides[s.tipo][rel] = (signSides[s.tipo][rel] || 0) + 1; }
  }
  const banSides = { single: 0, spread: 0, short: 0 };
  for (const list of signsBySide.values()) {
    const bans = list.filter((s) => BAN[s.tipo]);
    if (bans.length === 1) banSides.single++;
    else if (bans.length > 1) (Math.max(...bans.map((s) => s.rel)) - Math.min(...bans.map((s) => s.rel)) >= 0.7 ? banSides.spread++ : banSides.short++);
  }

  // 7. blocks out
  const out = [], counts = { paid: 0, never: 0, nostop: 0, timed: 0 };
  let noNumbers = 0;
  const sidesOf = new Map();
  for (const [k, rules] of sideRules) { const [id, lr] = k.split('|'); group(sidesOf, +id, [lr, rules]); counts[kindOf(rules)]++; }
  for (const [id, d] of sidesOf) {
    const b = byId.get(id), [a, z] = ends.get(b) || ['', ''];
    const { n, o } = addresses([{ piece: b, fwd: true }], ['cal_l_f_add', 'cal_l_t_add', 'cal_r_f_add', 'cal_r_t_add']);
    if (!o) noNumbers++;
    const hood = hoodAt(midpoint(b.coords), sections, 'name').split(' - ').slice(1).join(' - ');
    const label = (lr) => (o ? (lr === o ? 'Odd side' : 'Even side') : compass(b.coords, lr, xy) + ' side');
    out.push({ c: String(id), s: b.name, l: [a, z].filter(Boolean).join(' - '),
      ...(hood ? { h: hood } : {}), ...(n ? { n } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: d.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, rules]) => [lr, label(lr), rules]) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  const holidays = { ...holidaysMendoza(holidays2026), ...provincialHolidays(2026), ...derivedHolidays(2027), ...provincialHolidays(2027) };
  const sorted = Object.fromEntries(Object.entries(holidays).sort());
  const lats = out.flatMap((b) => b.g.map((p) => p[1])), lngs = out.flatMap((b) => b.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, b) => s + b.d.length, 0);
  const seg = {
    _meta: { generated, preview: true, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides (flag 128) and never sides; a side not listed is unknown',
      sources: Object.values(SOURCES).map((s) => s.url) },
    b: out,
  };
  const city = {
    id: 'mendoza', name: 'Mendoza', region: 'Argentina', tz: 'America/Argentina/Mendoza',
    center: [-32.8908, -68.8443], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays: sorted, holidaysSource: 'https://www.argentina.gob.ar/feriados', holidayRule: 'all',
    fine: '70 to 100 UF', tow: 'sometimes', fineSource: PAGES.ley9024,
    agency: 'Coordinación de Estacionamiento Medido, Municipalidad de la Ciudad de Mendoza',
    scheduleUrl: PAGES.digital,
    kinds: true,   // paid and never sides, as in Buenos Aires (lib/city.js, index.html KIND)
    languages: ['es', 'en'],
    sources: [
      { name: 'Estacionamiento Medido 2024 (ArcGIS, Movilidad Urbana y Transporte, layer 26)', url: SOURCES.paid.url, license: 'none stated; asked', fetched: fetched(SOURCES.paid.file) },
      { name: 'Estacionamiento Medido 2020 (datos.ciudaddemendoza.gob.ar)', url: SOURCES.paid2020.url, license: 'CC BY 4.0', fetched: fetched(SOURCES.paid2020.file) },
      { name: 'Señalética vial (ArcGIS, Infraestructura, layer 23)', url: SOURCES.signs.url, license: 'none stated; asked', fetched: fetched(SOURCES.signs.file) },
      { name: 'Calles (ArcGIS, Servicio_Calles)', url: SOURCES.streets.url, license: 'none stated; asked', fetched: fetched(SOURCES.streets.file) },
      { name: 'Secciones (ArcGIS, Demarcación y Divisiones, layer 6)', url: SOURCES.sections.url, license: 'none stated; asked', fetched: fetched(SOURCES.sections.file) },
      { name: 'Sistema de Estacionamiento Digital (hours, holidays)', url: PAGES.digital, license: 'City page', fetched: '2026-12-13' },
      { name: 'Instrucciones tarjeta Estacionamiento Medido 2026 (card hours)', url: PAGES.card, license: 'City document', fetched: '2026-12-13' },
      { name: 'Feriados nacionales 2026', url: SOURCES.holidays.url, license: 'argentina.gob.ar', fetched: fetched(SOURCES.holidays.file) },
      ...(LEFT_SIDE ? [{ name: 'OpenStreetMap (direction of traffic only)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL, © OpenStreetMap contributors', fetched: fetched(SOURCES.osm.file) }] : []),
    ],
    ...(LEFT_SIDE ? { credit: '© OpenStreetMap contributors', creditUrl: 'https://www.openstreetmap.org/copyright' } : {}),
    paidNote: 'Free on Sundays and holidays · pay with a parking card, or the SEM Mendoza app in the digital zones',   // the paid card's line (index.html)
    paidAfterpass: 'With the card, 2 hours at most in one place.',   // under it, on paid sides only (city-page.mjs)
    words: {
      what: 'parking rules', tagline: LEFT_SIDE ? 'the paid and no parking sides of every block' : 'the paid parking side of every block downtown',
      rule: 'Paid parking downtown: Monday to Friday 8 to 20 and Saturday 8 to 13 with the card; the digital zone runs to midnight, to 2 on Fridays and Saturdays. On a one way street you can\'t park on the left side unless a sign allows it.',
      afterpass: 'A car parked where it is not allowed can be towed.',   // on the no parking sides; paid sides read paidAfterpass
      dataNotes: 'Paid blocks come from the City\'s paid parking map (2024) and its decrees for the digital zones, with today\'s hours. '
        + (LEFT_SIDE ? 'The left side of one way streets is gray by provincial law (Ley 9024, art. 53), with the direction of traffic from OpenStreetMap. Other sides'
          : 'A few sides are gray where two or more of the City\'s no parking signs cover the block. Every other side')
        + ' is not in the data: the sign and the curb paint always have the final word.',
    },
    og: { h1: 'Sabé dónde<br>estacionar en<br>Mendoza', h1Size: 62, sub: 'El estacionamiento medido de cada cuadra, con alertas antes de que empiece a cobrarse.',
      from: 'con datos de la Ciudad', no: 'ESTACIONAMIENTO<br>MEDIDO', days: 'LUNES A VIERNES', time: '8 <span class="to">a</span> 20 <small>HS</small>', tow: '',
      plate: 'Gratis hasta <em>lun. 8 h</em>' },
    words_es: {
      rule: 'Estacionamiento medido en el centro: con tarjeta, de lunes a viernes de 8 a 20 y los sábados de 8 a 13; en la zona digital, hasta las 24, y hasta las 2 los viernes y sábados. En una calle de una sola mano no podés estacionar del lado izquierdo, salvo que un cartel lo permita.',
      afterpass: 'Si estacionás donde no se puede, te puede llevar la grúa.',
      paidAfterpass: 'Con tarjeta, hasta 2 horas en el mismo lugar.',
      paidNote: 'Gratis domingos y feriados · pagás con tarjeta, o con la app SEM Mendoza en la zona digital',
      dataNotes: 'Las cuadras con estacionamiento medido salen del mapa de la Ciudad (2024) y de sus decretos para la zona digital, con los horarios de hoy. '
        + (LEFT_SIDE ? 'El lado izquierdo de las calles de una mano va en gris por la ley provincial de tránsito (Ley 9024, art. 53), con el sentido de circulación de OpenStreetMap.'
          : 'Algunos lados van en gris donde dos o más carteles de prohibido estacionar de la Ciudad cubren la cuadra.')
        + ' Los demás lados no están en los datos: siempre mandan el cartel y la pintura del cordón.',
    },
  };
  const layerSaid = tally(paidF.map((f) => f.properties), (p) => `${p.dias} | ${p.horario}`);
  const report = {
    generated, preview: true,
    in: { paid2024: paidF.length, paid2020: rows2020.length, signs: signsF.length, centerlines: streetsF.length, blocks: blocks.length, osmWays: osm.elements.length },
    hours: { used: Object.fromEntries(Object.entries(SCHEDULES).map(([k, s]) => [k, s.words])),
      layerSaid, note: 'The 2024 layer repeats the 2020 file\'s "8:30 - 13:30 / 16:30 - 21:00"; the City\'s 2026 card says Monday to Friday 8 to 20 and Saturday 8 to 13, so the card hours are used. Rows the layer gives night hours (to 4:00) are left out until their current hours are known.' },
    placement: { rows2024OnBlocks: rowsCovered.size, rows2024Unplaced: paidF.length - rowsCovered.size,
      unplacedExamples: paidF.filter((f) => !rowsCovered.has(String(f.properties.objectid))).slice(0, 8).map((f) => `${f.properties.objectid} ${f.properties.nom_completo || f.properties.cal_street}`),
      paidBlocks2024: m24.size, paidBlocks2020: m20.size },
    zones: zoneLog,
    paidSides: { how, layer2024vsFile2020: agree2020, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why.replace(/".*"/, '"…"')), skippedExamples: skipped.slice(0, 10),
      unknownSide: unknownSide.length, unknownSideExamples: unknownSide.slice(0, 12) },
    direction: { source: 'OpenStreetMap (ODbL), report only unless --left-side', blocks: dir.size, ...tally([...dir.values()], (d) => d),
      contramanoCheck: contramano, paidSides: paidVsTraffic },
    leftSide: left,
    signs: { bySide: signSides, banSides, notPlaced: signMiss, fromSigns, conflicts },
    out: { blocks: out.length, sides, bothSides: out.filter((b) => b.d.length === 2).length, oneSide: out.filter((b) => b.d.length === 1).length, noNumbers, byKind: counts },
    holidays: { kept: Object.keys(sorted).length, rule: 'national (inamovible, trasladable), Mendoza "especial" ones, and 25 July (provincial, press); no laborable and tourist days stay business days (unverified). No municipal holiday found.', derived2027: true },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}),`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
