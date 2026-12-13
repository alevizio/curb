#!/usr/bin/env node
// Buenos Aires (Argentina) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/buenos-aires.md). The layer's
// terms say personal use only and no commercial use; the City was asked for permission on 13 Dec 2026, so nothing built
// from it is published until it answers. Builds data/buenos-aires/ from the City's map server (geoserver.buenosaires.gob.ar,
// WFS, CORS open):
//
//   1. catalogo_og_130:estacionamiento_normativa ("Normativa de estacionamiento", IDECABA, March 2026): 51,755 curb lines,
//      one per block side, drawn about 4.5 m off the centerline, each with the City's rule in one string (7 values). It is
//      not a street sweeping city: the rules are "free all day", "never" (no parking, or no parking and no stopping, all
//      day) and the avenues' general rule, no parking on business days 7 to 21 (towable, mostly unsigned).
//   2. catalogo_og_130:vias_de_circulacion (the callejero, BA Data CC BY 2.5 AR): 31,976 centerlines with names and odd and
//      even address ranges. A block is one centerline; its id is the block id.
//   3. catalogo_og_130:barrios: the 48 barrios, for `h`.
//   4. argentina.gob.ar's holiday file (2026); 2027 is derived by the law's rule until its file is out.
//
// Curb lines are put on block sides by geometry, with the same code as Santa Monica and Glendale (santa-monica.mjs).
// Unlike every other city, a side that is free all day is kept, with no rules: in Buenos Aires the question is "can I
// park here", and a side the City says is free is not the same as a side the layer leaves out (about one block in ten).
// Rules: "never" is seven all-day rules flagged 1 (holidays too), 2 (tow) and 32 (no parking), plus 64 (no stopping
// either) where the City says so; the avenue rule is five weekday rules 7 to 21 flagged 2 and 32, off on holidays.
//
// Run: node scripts/cities/buenos-aires.mjs [--refresh]   (inputs cached in private/cache/buenos-aires/)

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, lineLen, matchCurbs, limits, addresses, hoodAt, midpoint } from './santa-monica.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/buenos-aires/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/buenos-aires/';
const log = (...a) => console.error('[buenos-aires]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const WFS = 'https://geoserver.buenosaires.gob.ar/geoserver/catalogo_og_130/ows?service=WFS&version=2.0.0&request=GetFeature'
  + '&outputFormat=application/json&srsName=EPSG:4326&typeNames=catalogo_og_130:';
export const SOURCES = {
  curbs: { url: WFS + 'estacionamiento_normativa', file: 'estacionamiento_normativa.json' },
  streets: { url: WFS + 'vias_de_circulacion', file: 'vias_de_circulacion.json' },
  hoods: { url: WFS + 'barrios', file: 'barrios.json' },
  holidays: { url: 'https://www.argentina.gob.ar/sites/default/files/holidays-2026-es.json', file: 'holidays-2026.json' },
  // the paid block sides (estacionamiento medido), "Tramos Tarifado Feb-25", linked from the City's paid parking page in
  // October 2026 (the page now refuses scripts). A PDF: its text is read with macOS PDFKit (scripts/cities/pdftext.swift)
  paid: { url: 'https://static.buenosaires.gob.ar/sites/default/files/2025-02/Tramos%20tarifado%20-%20Tramos%20Tarifado%20Feb-25%20%281%29.pdf',
    file: 'tramos-tarifado-feb25.pdf', text: 'tramos-tarifado-feb25.txt' },
};

const LAT0 = -34.6, LON0 = -58.44, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];

// ---------- rules ----------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, TOW: 2, NO_PARKING: 32, NO_STOPPING: 64, PAID: 128 };
const NEVER = FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING;
// The layer's seven rule strings. kind: free | never | weekdays. A string the build doesn't know stops it.
export const RULES = {
  'PERMITIDO ESTACIONAR 24 HORAS': { kind: 'free' },
  'PERMITIDO ESTACIONAR A 45° 24 HORAS': { kind: 'free', note: 'angle parking, 45°' },
  'PERMITIDO ESTACIONAR A 90° 24 HORAS': { kind: 'free', note: 'angle parking, 90°' },
  'PERMITIDO ESTACIONAR PARALELO A CICLOVIA 24 HORAS': { kind: 'free', note: 'next to the bike lane' },
  'PROHIBIDO ESTACIONAR 24 HORAS': { kind: 'never' },
  'PROHIBIDO ESTACIONAR Y DETENERSE 24 HORAS': { kind: 'never', noStop: true },
  'PROHIBIDO ESTACIONAR DIAS HABILES DE 7 A 21 HORAS': { kind: 'weekdays' },
};
const RANK = { free: 0, paid: 1, weekdays: 2, never: 3, nostop: 4 };   // the stricter one wins when a side carries two

/** A rule string → { kind, rules, note? }: the rule tuples CURB reads ([dow, from, to, weeks, months, flags]). */
export function rulesFor(rgl) {
  const r = RULES[String(rgl ?? '').trim()];
  if (!r) return null;
  if (r.kind === 'free') return { kind: 'free', rules: [], ...(r.note ? { note: r.note } : {}) };
  if (r.kind === 'weekdays') return { kind: 'weekdays', rules: [1, 2, 3, 4, 5].map((d) => [d, 7, 21, 31, 0, FLAG.TOW | FLAG.NO_PARKING]) };
  const flags = NEVER | (r.noStop ? FLAG.NO_STOPPING : 0);
  return { kind: r.noStop ? 'nostop' : 'never', rules: [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, flags]) };
}

// Paid parking (chapter 7.4 of the Traffic Code): business days 8 to 20, Saturdays 8 to 13, free on Sundays and holidays.
// Flag 128 marks it: not a ban, not towable, shown as its own kind (blue) on a side where parking is allowed.
export const PAID_RULES = [[1, 8, 20, 31, 0, FLAG.PAID], [2, 8, 20, 31, 0, FLAG.PAID], [3, 8, 20, 31, 0, FLAG.PAID], [4, 8, 20, 31, 0, FLAG.PAID],
  [5, 8, 20, 31, 0, FLAG.PAID], [6, 8, 13, 31, 0, FLAG.PAID]];

/** The PDF's text → [{ street (plain), from, to, side ('derecho' | 'izquierdo'), mode ('Simple' | 'Progresiva'), barrio }]. */
export function parsePaid(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = /^(AVENIDA|CALLE|PASAJE|BOULEVARD|AUTOPISTA|SENDERO)\s+(.+?)\s+(\d+)\s+(\d+)\s+(izquierdo|derecho)\s+(DOBLE|CRECIENTE|DECRECIENTE)\s+(.+?)\s+Comuna\s+\d+\s+(Simple|Progresiva)\s*$/.exec(line.trim());
    if (m) out.push({ street: plainName(m[2]), from: +m[3], to: +m[4], side: m[5], mode: m[8], barrio: m[7] });
  }
  return out;
}

/** What a side's rules mean, read back from the tuples: free | paid | weekdays | never | nostop. */
export function kindOf(rules) {
  if (!rules.length) return 'free';
  if (rules.every((r) => r[5] & FLAG.PAID)) return 'paid';
  if (rules.some((r) => r[5] & FLAG.NO_STOPPING)) return 'nostop';
  return rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24) ? 'never' : 'weekdays';
}

// ---------- names --------------------------------------------------------------------------------------

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'al', 'en']);
const ROMAN = /^(?=[ivxlc]+$)c{0,3}(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/i;
/** "AV. SANTA FE" → "Av. Santa Fe", "AV. 9 DE JULIO" → "Av. 9 de Julio", "PIO XII" → "Pio XII", "AV.GRAL PAZ" → "Av. Gral Paz". */
export function nameEs(s) {
  return String(s || '').trim().toLowerCase().replace(/\.(?=\p{L})/gu, '. ').replace(/\s+/g, ' ').split(' ').map((w, i) => {
    if (i && SMALL.has(w)) return w;
    if (ROMAN.test(w)) return w.toUpperCase();
    return w.replace(/(^|[-'’(.])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
  }).join(' ');
}

// ---------- holidays -----------------------------------------------------------------------------------

// The avenue rule runs on "días hábiles". National holidays (inamovible, trasladable) and holidays the national list
// names for the City ("especial" ... "Ciudad Autónoma de Buenos Aires") stop it. Days the list calls "no laborable"
// (including the tourist ones) are kept as business days: whether they count is unverified (asked the City, 13 Dec
// 2026), and showing the rule on a day it is off costs a driver a move, while hiding it on a day it is on costs a tow.
export function holidaysFrom(file) {
  const items = (file?.mainEntity?.itemListElement || []).map((x) => x.item).filter(Boolean);
  if (items.length < 20) throw new Error(`holidays: ${items.length} items, expected the year's list`);
  const out = {};
  for (const i of items) {
    const kind = i.additionalProperty?.value, d = i.startDate, name = String(i.name || '').replace(/\s+/g, ' ').trim();
    const city = kind === 'especial' && /Ciudad Autónoma de Buenos Aires/i.test(name);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(kind === 'inamovible' || kind === 'trasladable' || city)) continue;
    out[d] = out[d] ? out[d] : name.replace(/\s*feriado en .*$/i, '').replace(/\s*\(\d+\/\d+\)$/, '');
  }
  return out;
}

const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const addDays = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function easter(y) {   // Gregorian computus (Meeus/Jones/Butcher)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return iso(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}
/** A year's national holidays by Ley 27.399: the fixed ones, Carnaval, Good Friday, and the movable ones (Tuesday or
 *  Wednesday → the Monday before, Thursday or Friday → the Monday after). Tourist days are set by decree each year and
 *  are left out, as above. For the years whose official file isn't out yet. */
export function derivedHolidays(y) {
  const e = easter(y), out = {
    [iso(y, 1, 1)]: 'Año Nuevo', [addDays(e, -48)]: 'Carnaval', [addDays(e, -47)]: 'Carnaval',
    [iso(y, 3, 24)]: 'Día Nacional de la Memoria por la Verdad y la Justicia', [addDays(e, -2)]: 'Viernes Santo',
    [iso(y, 4, 2)]: 'Día del Veterano y de los Caídos en la Guerra de Malvinas', [iso(y, 5, 1)]: 'Día del Trabajador',
    [iso(y, 5, 25)]: 'Día de la Revolución de Mayo', [iso(y, 6, 20)]: 'Paso a la Inmortalidad del Gral. Manuel Belgrano',
    [iso(y, 7, 9)]: 'Día de la Independencia', [iso(y, 12, 8)]: 'Inmaculada Concepción de María', [iso(y, 12, 25)]: 'Navidad',
  };
  const move = (m, d, name) => {
    const s = iso(y, m, d), dow = new Date(s + 'T00:00:00Z').getUTCDay();
    out[dow === 2 || dow === 3 ? addDays(s, 1 - dow) : dow === 4 || dow === 5 ? addDays(s, 8 - dow) : s] = name;
  };
  move(6, 17, 'Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes');
  move(8, 17, 'Paso a la Inmortalidad del Gral. José de San Martín');
  move(10, 12, 'Día del Respeto a la Diversidad Cultural');
  move(11, 20, 'Día de la Soberanía Nacional');
  return Object.fromEntries(Object.entries(out).sort());
}

// ---------- build -----------------------------------------------------------------------------------

const KEEP_TYPES = new Set(['CALLE', 'AVENIDA', 'PASAJE', 'BOULEVARD', 'SENDERO', 'PASAJE PARTICULAR', 'PASAJE PÚBLICO',
  'CALLE PASAJE PARTICULAR']);   // streets with curbs; not motorways, ramps, bridges, tunnels or pedestrian streets
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const plainName = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

async function cached(name, url, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', url.replace(/^.*typeNames=/, ''), '…');
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const v = await r.json();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
function expectShape(name, features, fields, min) {
  if (features.length < min) throw new Error(`${name}: ${features.length} features, expected at least ${min}`);
  const missing = fields.filter((k) => !(k in (features[0].properties || {})));
  if (missing.length) throw new Error(`${name}: no field ${missing.join(', ')} (the layer changed)`);
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const curbsF = (await cached(SOURCES.curbs.file, SOURCES.curbs.url, refresh)).features;
  const streetsF = (await cached(SOURCES.streets.file, SOURCES.streets.url, refresh)).features;
  const hoods = (await cached(SOURCES.hoods.file, SOURCES.hoods.url, refresh)).features;
  const holidays2026 = await cached(SOURCES.holidays.file, SOURCES.holidays.url, refresh);
  // the paid block sides: the PDF (cached), its text (cached), its rows
  const pdf = CACHE + SOURCES.paid.file, txt = CACHE + SOURCES.paid.text;
  if (refresh || !fs.existsSync(pdf)) {
    log('fetching the paid block sides (PDF)…');
    const r = await fetch(SOURCES.paid.url, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`${SOURCES.paid.url}: HTTP ${r.status}`);
    fs.writeFileSync(pdf, Buffer.from(await r.arrayBuffer()));
  }
  if (refresh || !fs.existsSync(txt)) fs.writeFileSync(txt, execFileSync('swift', [ROOT + 'scripts/cities/pdftext.swift', pdf], { encoding: 'utf8', maxBuffer: 1 << 24 }));
  const paidRows = parsePaid(fs.readFileSync(txt, 'utf8'));
  if (paidRows.length < 700) throw new Error(`paid block sides: ${paidRows.length} rows, expected about 737 (the PDF changed)`);
  expectShape('curbs', curbsF, ['id', 'nam', 'ldo', 'ade', 'aha', 'rgl', 'trf'], 50000);
  expectShape('streets', streetsF, ['id', 'nam', 'nom_mapa', 'tvc', 'typ', 'aii', 'aif', 'adi', 'adf'], 30000);
  expectShape('barrios', hoods, ['nam'], 48);
  log(`${curbsF.length} curb lines, ${streetsF.length} centerlines, ${hoods.length} barrios`);

  // 1. curb lines, by rule. A free curb line on a paid block side (the PDF's street, side and number range) is paid.
  const paidBy = new Map();
  for (const row of paidRows) { const k = row.street + '|' + row.side; if (!paidBy.has(k)) paidBy.set(k, []); paidBy.get(k).push(row); }
  const paidHit = new Set(), paidOnBanned = [];
  const curbs = [], unknown = {}, byRule = {}, notes = {}, paidTagged = { lines: 0, notFree: 0 };
  for (const f of curbsF) {
    const p = f.properties, coords = partsOf(f.geometry).filter((c) => c.length > 1);
    let r = rulesFor(p.rgl);
    const paid = r && (paidBy.get(plainName(p.nam) + '|' + p.ldo) || []).filter((row) => p.ade > 0 && row.from <= p.aha && row.to >= p.ade);
    if (paid && paid.length) {
      paid.forEach((row) => paidHit.add(row));
      if (r.kind === 'free') r = { kind: 'paid', rules: PAID_RULES };
      else paidOnBanned.push({ id: p.id, street: p.nam, from: p.ade, side: p.ldo, rule: p.rgl });
    }
    if (!r) { unknown[p.rgl] = (unknown[p.rgl] || 0) + 1; continue; }
    if (!coords.length) continue;
    const km = coords.reduce((s, c) => s + lineLen(c), 0) / 1000;
    byRule[p.rgl] = byRule[p.rgl] || { lines: 0, km: 0 }; byRule[p.rgl].lines++; byRule[p.rgl].km += km;
    if (r.note) notes[r.note] = (notes[r.note] || 0) + 1;
    if (p.trf) { paidTagged.lines++; if (r.kind !== 'free') paidTagged.notFree++; }
    curbs.push({ id: p.id, coords, rules: r.rules, label: r.kind });
  }
  if (Object.keys(unknown).length) throw new Error('rule strings the build does not know: ' + JSON.stringify(unknown));

  // 2. blocks
  const pieces = [], skippedTypes = {};
  for (const f of streetsF) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1);
    if (!KEEP_TYPES.has(p.tvc)) { skippedTypes[p.tvc] = (skippedTypes[p.tvc] || 0) + 1; continue; }
    if (!parts.length) continue;
    pieces.push({ id: p.id, name: nameEs(p.nom_mapa || p.nam), coords: parts.flat(), props: p });
  }
  const ends = limits(pieces.filter((p) => p.name), { project: xy }), byId = new Map(pieces.map((p) => [p.id, p]));

  // 3. curb lines → block sides
  const m = matchCurbs(curbs, pieces, { project: xy, maxD: 15 });
  const sidesByBlock = new Map(), mixed = [], weak = { sides: 0, m: 0 }, counts = { free: 0, paid: 0, weekdays: 0, never: 0, nostop: 0 };
  for (const [key, side] of m.sides) {
    const [id, lr] = key.split('|'), b = byId.get(+id), blockLen = lineLen(b.coords);
    // every schedule covering at least 30% of the side (or 15 m on a short block); the stricter one wins
    const need = Math.max(Math.min(15, 0.6 * blockLen), 0.3 * blockLen) - 0.5;
    const kept = [...side.scheds.entries()].filter(([, s]) => s.len >= need).sort((x, y) => RANK[y[0]] - RANK[x[0]]);
    if (!kept.length) { weak.sides++; weak.m += side.len; continue; }
    if (kept.length > 1) mixed.push({ c: String(b.id), s: b.name, kinds: kept.map(([k, s]) => `${k} ${Math.round(s.len)} m`) });
    const [kind, { rules }] = kept[0];
    counts[kind]++;
    if (!sidesByBlock.has(b.id)) sidesByBlock.set(b.id, []);
    sidesByBlock.get(b.id).push([lr, rules]);
  }

  // 4. blocks out
  const out = [];
  let noNumbers = 0;
  for (const [id, d] of sidesByBlock) {
    const b = byId.get(id), [a, z] = ends.get(b) || ['', ''];
    const { n, o } = addresses([{ piece: b, fwd: true }], ['aii', 'aif', 'adi', 'adf']);
    if (!o) noNumbers++;
    const hood = hoodAt(midpoint(b.coords), hoods, 'nam');
    const label = (lr) => (o ? (lr === o ? 'Odd side' : 'Even side') : lr === 'L' ? 'Left side' : 'Right side');
    out.push({ c: String(id), s: b.name, l: [a, z].filter(Boolean).join(' - '),
      ...(hood ? { h: hood } : {}), ...(n ? { n } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: d.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, rules]) => [lr, label(lr), rules]) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  const holidays = { ...holidaysFrom(holidays2026), ...derivedHolidays(2027) };
  const lats = out.flatMap((b) => b.g.map((p) => p[1])), lngs = out.flatMap((b) => b.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, b) => s + b.d.length, 0);
  const seg = {
    _meta: { generated, preview: true, format: 'CURB city segments (docs/multi-city/city-build.md); a side with no rules is free all day',
      sources: Object.values(SOURCES).map((s) => s.url) },
    b: out,
  };
  const city = {
    id: 'buenos-aires', name: 'Buenos Aires', region: 'Argentina', tz: 'America/Argentina/Buenos_Aires',
    center: [-34.5889, -58.4106], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: 'https://www.argentina.gob.ar/feriados', holidayRule: 'all',
    fine: '100 UF', tow: 'yes', fineSource: 'https://www.estadisticaciudad.gob.ar/eyc/unidad-fija-uf',
    agency: 'Secretaría de Tránsito, Ciudad de Buenos Aires',
    scheduleUrl: 'https://buenosaires.gob.ar/gcaba_historico/jefaturadegabinete/movilidad/transporte/normas-de-estacionamiento',
    kinds: true,   // free and never sides are kept and drawn (lib/city.js, index.html KIND)
    paidNote: 'Free on Sundays and holidays · pay in the Blinkay app or at a shop',   // the paid card's line (index.html)
    languages: ['es', 'en'],
    sources: [
      { name: 'Normativa de estacionamiento (IDECABA, catalogo_og_130:estacionamiento_normativa)', url: SOURCES.curbs.url,
        license: 'IDECABA terms: personal use, source credited, no commercial use. Permission asked 13 Dec 2026; not public until then',
        fetched: fetched(SOURCES.curbs.file) },
      { name: 'Vías de circulación (callejero)', url: SOURCES.streets.url, license: 'CC BY 2.5 AR (BA Data)', fetched: fetched(SOURCES.streets.file) },
      { name: 'Barrios', url: SOURCES.hoods.url, license: 'CC BY 2.5 AR (BA Data)', fetched: fetched(SOURCES.hoods.file) },
      { name: 'Feriados nacionales 2026', url: SOURCES.holidays.url, license: 'argentina.gob.ar', fetched: fetched(SOURCES.holidays.file) },
    ],
    words: {
      what: 'parking rules', tagline: 'the rule of every curb side',
      rule: 'Avenues: no parking on business days from 7 to 21, and you can be towed. Streets: parking on both sides all day, unless a sign says otherwise.',
      afterpass: 'Fine: 100 fixed units (UF), more at bus stops, garage entrances and bike lanes. A car parked where it is not allowed can be towed.',
      dataNotes: 'Each curb side shows the rule the City publishes for it (IDECABA, March 2026). Corners, garage entrances, bus stops and signed exceptions are not in the data: the posted sign always has the final word.',
    },
    // the share card (scripts/cities/og-city.mjs): in Spanish, with the avenue rule's sign
    og: { h1: 'Sabé dónde<br>estacionar en<br>Buenos Aires', h1Size: 62, sub: 'La regla de cada cuadra, con alertas antes de que empiece la prohibición.',
      from: 'con datos de la Ciudad', no: 'PROHIBIDO<br>ESTACIONAR', days: 'DÍAS HÁBILES', time: '7 <span class="to">a</span> 21 <small>HS</small>', tow: '',
      plate: 'Estacioná hasta <em>lun. 7 h</em>' },
    words_es: {
      paidNote: 'Gratis domingos y feriados · pagás con la app Blinkay o en comercios',
      rule: 'Avenidas: prohibido estacionar en días hábiles de 7 a 21 h, y te puede llevar la grúa. Calles: se puede estacionar de los dos lados todo el día, salvo que un cartel diga otra cosa.',
      afterpass: 'Multa: 100 unidades fijas (UF), más en paradas de colectivo, entradas de garaje y ciclovías. Si estacionás donde no se puede, te puede llevar la grúa.',
      dataNotes: 'Cada lado de cada cuadra muestra la regla que publica la Ciudad (IDECABA, marzo de 2026). Las esquinas, las entradas de garaje, las paradas de colectivo y los carteles especiales no están en los datos: siempre manda el cartel.',
    },
  };
  const report = {
    generated, preview: true,
    in: { curbLines: curbsF.length, centerlines: streetsF.length, barrios: hoods.length },
    byRule: Object.fromEntries(Object.entries(byRule).map(([k, v]) => [k, { lines: v.lines, km: Math.round(v.km) }])),
    notesKeptAsFree: notes,
    skippedCenterlineTypes: skippedTypes,
    placement: { sampledKm: Math.round(m.sampled / 1000), placedKm: Math.round(m.placed / 1000),
      unassignedLines: m.unassigned.length, unassignedExamples: m.unassigned.slice(0, 8),
      weakSides: { sides: weak.sides, m: Math.round(weak.m) }, mixedSides: mixed.length, mixedExamples: mixed.slice(0, 8) },
    out: { blocks: out.length, sides, bothSides: out.filter((b) => b.d.length === 2).length, oneSide: out.filter((b) => b.d.length === 1).length,
      noNumbers, byKind: counts },
    paidTagInLayer: { ...paidTagged, note: 'trf is set on tariffed blocks, including sides where parking is never allowed: not used; the PDF list is.' },
    paid: { source: 'Tramos Tarifado Feb-25 (PDF)', rows: paidRows.length, rowsMatched: paidHit.size,
      unmatchedExamples: paidRows.filter((row) => !paidHit.has(row)).slice(0, 10).map((row) => `${row.street} ${row.from}-${row.to} ${row.side}`),
      onSidesNotAllowingParking: paidOnBanned.length, onSidesNotAllowingParkingExamples: paidOnBanned.slice(0, 6),
      hours: 'business days 8 to 20, Saturdays 8 to 13, free on Sundays and holidays' },
    holidays: { kept: Object.keys(holidays).length, rule: 'inamovible, trasladable and the City\'s "especial"; no laborable and tourist days stay business days (unverified, asked)', derived2027: true },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}),`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(1)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
