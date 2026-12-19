#!/usr/bin/env node
// Vienna (Wien, Austria) for CURB: the short-stay zone, its shopping streets, loading zones and residents' spots, in Austria's
// German (docs/multi-city/vienna.md). Builds data/vienna/ from the City's open data (data.wien.gv.at's WFS, every layer CC BY 4.0,
// "Datenquelle: Stadt Wien – data.wien.gv.at"):
//
//   1. STRASSENGRAPHOGD, the City's street graph (GIP.at): its edges joined end to end into blocks (dutch-curbs.mjs blocksOf), car
//      roads only (no footpaths, stairs, pedestrian zones, motorways, bridges or tunnels).
//   2. FMZKVERKEHR1OGD class 33, "Ruhender Verkehr": the parking surfaces of the City's multi-purpose map (Flächen-Mehrzweckkarte),
//      64,081 polygons. Each is put on the block side it lies along; a side is a parking kerb where its surfaces cover 40% of it
//      (Camden's measure, Rotterdam's "parking kerbs only": owner pick, build/rotterdam-utrecht), so a main road with no parking along
//      it never reads as paid. A surface deeper than MAX_DEPTH m per metre of kerb is a car park, not kerb parking. A parking kerb
//      whose surfaces cover under 60% of it is drawn only along them (Lisbon's sideSpans), so a corner of motorbike parking or a
//      hotel's front on a side mostly parked stays blank (Street View, 18 December 2026: Zieglergasse, Schulerstraße).
//   3. KURZPARKZONEOGD: the short-stay zones (all of Vienna since March 2022, a few outskirts left out), "Mo.-Fr. (werkt.) v. 9-22
//      Uhr", 2 hours. A parking kerb inside one is paid in its hours (flag 128, the Parkschein's €3.40 an hour, its longest stay).
//   4. KURZPARKSTREIFENOGD: the 800 stretches of the shopping streets (Geschäftsstraßen), with their own hours and 1.5 hours: they
//      are out of the district-wide zone ("Geschäftsstraßen sind aus der flächendeckenden Kurzparkzone ausgenommen"), so on their
//      kerb their hours replace the zone's and outside them parking is free.
//   5. LADEZONENOGD: 3,198 loading zones as kerb lines, each with up to five windows (a weekday mask, a workday flag, a holiday flag,
//      the hours): no parking for a car in them (flag 32 | 1024, Perth's loading words), the zone's paid hours around them.
//   6. PARKENANRAINEROGD: the residents' spots (Anwohnerparken), kerb lines: permit holders only at every hour (flag 1 | 32 | 256).
//   7. PARKENGELTUNGOGD: where each district's Parkpickerl is valid, for the paid card's note (a Parkpickerl for the district parks
//      free and unlimited; CURB can't tell which car has one, so the map shows the fee and says so).
//
// A block whose sides change along it (a loading zone, a shopping street's stretch, residents' spots, a parking kerb drawn only along
// its surfaces) is cut where they begin and end, as Lisbon's are: "<block>.1", ".2", each piece carrying the sides drawn along it.
// The rules (wien.gv.at, read 18 December 2026): the zone applies "von Montag bis Freitag (werktags) von 9 bis 22 Uhr", a Parkschein
// or HANDYPARKEN for 2 hours at most (15 minutes free, then €1.70 the half hour since 1 January 2026); "werktags" leaves out
// Austria's 13 public holidays (Arbeitsruhegesetz § 7 Abs. 2). Not paying: an Organstrafverfügung of €50.
//
// Run: node scripts/cities/vienna.mjs [--refresh]   (inputs cached in private/cache/vienna/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { frame, blocksOf, blockGrid, covered, MIN_COVER, cover, SLOTS, windowSlots, weekRules, sideLabel, easter, shiftDay, r6, tally,
  inPolygon, bboxOf, fetchText, normName } from './dutch-curbs.mjs';
import { sliceLine, sideSpans, WHOLE } from './lisbon.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/vienna/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/vienna/';
const log = (...a) => console.error('[vienna]', ...a);

// ---------- the City's data -------------------------------------------------------------------------------------------------------

export const WFS = 'https://data.wien.gv.at/daten/geo';
const catalog = (id) => `https://www.data.gv.at/katalog/dataset/${id}`;
// each layer, its file in the cache, and its record on data.gv.at (every one CC BY 4.0, read 18 December 2026)
export const LAYERS = {
  graph: { type: 'STRASSENGRAPHOGD', file: 'STRASSENGRAPHOGD.json', page: catalog('1039ed7e-97fb-435f-b6cc-f6a105ba5e09'), name: 'Intermodales Verkehrsreferenzsystem (GIP.at) Straßengraph Wien', sort: 'OBJECTID', min: 25000 },
  surfaces: { type: 'FMZKVERKEHR1OGD', file: 'fmzk33.json', page: catalog('7cf0da04-1f77-4321-929e-78172c74aa0b'), name: 'Flächen-Mehrzweckkarte Vektordaten Wien (Ruhender Verkehr)', filter: ['F_KLASSE', 33], sort: 'FMZK_ID', min: 50000 },
  zones: { type: 'KURZPARKZONEOGD', file: 'KURZPARKZONEOGD.json', page: catalog('6858b208-62bc-424e-9d7b-c89b74d3d3e3'), name: 'Kurzparkzonen Wien', min: 60 },
  stretches: { type: 'KURZPARKSTREIFENOGD', file: 'KURZPARKSTREIFENOGD.json', page: catalog('aa8876c7-9711-4969-b428-34400f2d0dbe'), name: 'Kurzparkstreifen Wien', min: 600 },
  loading: { type: 'LADEZONENOGD', file: 'LADEZONENOGD.json', page: catalog('2ed7403c-5acc-499f-a317-a911da03d9da'), name: 'Ladezonen Standorte (Linienbestand) Wien', min: 2500 },
  residents: { type: 'PARKENANRAINEROGD', file: 'PARKENANRAINEROGD.json', page: catalog('6d92970a-d698-418b-8576-f3b03dc1a59a'), name: 'AnrainerInnenparkplätze Standorte Wien', min: 1000 },
  pickerl: { type: 'PARKENGELTUNGOGD', file: 'PARKENGELTUNGOGD.json', page: catalog('71a6ca86-228a-4b57-b1bc-c3b887dd009e'), name: 'Parkpickerl Geltungsbereiche Wien', min: 150 },
};
// The City's pages behind the rules (read 18 December 2026; their text is CC BY 4.0 too)
export const PAGES = {
  zone: 'https://www.wien.gv.at/verkehr/kurzparkzonen',
  shopping: 'https://www.wien.gv.at/verkehr/kurzparkzonen-geschaeftsstrassen',
  fees: 'https://www.wien.gv.at/verkehr/parkgebuehren',
  residents: 'https://www.wien.gv.at/verkehr/anwohnerparkplaetze',
  ticket: 'https://www.wien.gv.at/verkehr/organstrafverfuegung',
  anonym: 'https://www.wien.gv.at/verkehr/anonymverfuegung',
  towed: 'https://www.wien.gv.at/verkehr/auto-abgeschleppt',
  terms: 'https://digitales.wien.gv.at/ogd-nutzungsbedingungen/',
  holidays: 'https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008541&Paragraf=7',
};
export const CREDIT = 'Datenquelle: Stadt Wien – data.wien.gv.at';

async function fetchLayer({ type, filter, sort = 'OBJECTID' }) {
  const q = (o) => WFS + '?' + new URLSearchParams({ service: 'WFS', request: 'GetFeature', version: '2.0.0', typeNames: 'ogdwien:' + type, srsName: 'EPSG:4326', ...o });
  const f = filter ? { FILTER: `<Filter><PropertyIsEqualTo><PropertyName>${filter[0]}</PropertyName><Literal>${filter[1]}</Literal></PropertyIsEqualTo></Filter>` } : {};
  const hits = +(/numberMatched="(\d+)"/.exec(await fetchText(q({ resultType: 'hits', ...f }))) || [])[1];
  if (!(hits > 0)) throw new Error(`${type}: no features (the service changed)`);
  const features = new Map();
  for (let start = 0; start < hits; start += 10000) {
    const j = JSON.parse(await fetchText(q({ outputFormat: 'json', count: '10000', startIndex: String(start), sortBy: sort, ...f })));
    for (const x of j.features || []) features.set(x.id || JSON.stringify(x.properties), x);
  }
  if (features.size < hits * 0.99) throw new Error(`${type}: ${features.size} of ${hits} features read`);
  return JSON.stringify({ type: 'FeatureCollection', features: [...features.values()] });
}
async function load(layer, refresh) {
  const p = CACHE + layer.file;
  if (refresh || !fs.existsSync(p)) { log(`fetching ${layer.type}`); fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(p, await fetchLayer(layer)); }
  const fc = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!Array.isArray(fc.features) || fc.features.length < layer.min) throw new Error(`${layer.type}: ${fc.features && fc.features.length} features, expected at least ${layer.min} (the layer changed)`);
  return fc.features;
}

// ---------- the rules' words ---------------------------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128, PERMIT: 256, LOADING: 1024 };
// The Parkschein (wien.gv.at, "gültig seit 1. Jänner 2026"): 15 minutes free, then €1.70 a half hour, €3.40 an hour
export const RATE = '€3.40';
export const PRICE_CHECKED = '2026-12-18';
const DAY = { 'Mo.': 1, 'Di.': 2, 'Mi.': 3, 'Do.': 4, 'Fr.': 5, 'Sa.': 6, 'So.': 0 };
const hour = (h, m) => (+m ? `${+h}:${String(+m).padStart(2, '0')}` : +h);
/**
 * The hours as the City's layers write them: "Mo.-Fr. (werkt.) v. 9-22 Uhr", "Mo.-Fr. (w.) v. 8-18h, Sa. (w.) v. 8-12h",
 * "Mo.-Fr. (werkt.) v.8-18h; Sa. (werkt.) v. 8-12h", "Mo.-Fr. (w.) v. 8:30-18h", "Mo.-Fr. (w.) v. 10.30-15h", "Sa. (w.) v. 8-13h"
 * → [{ days: [1, 2, 3, 4, 5], from, to }] (JavaScript weekdays; hours as CURB writes them: 9, "8:30"). Every part must say
 * "werktags" ("(w.)", "(werkt.)"): on workdays, so a public holiday stops it. Throws on a form it doesn't know.
 */
export function parseHours(text) {
  const out = [];
  for (const part of String(text || '').split(/[,;]\s*/)) {
    const m = /^\s*(Mo\.|Di\.|Mi\.|Do\.|Fr\.|Sa\.|So\.)(?:-(Mo\.|Di\.|Mi\.|Do\.|Fr\.|Sa\.|So\.))?\s*\((?:w|werkt)\.\)\s*v\.\s*(\d{1,2})(?:[:.](\d{2}))?-(\d{1,2})(?:[:.](\d{2}))?\s*(?:h|Uhr)\s*$/.exec(part);
    if (!m) throw new Error(`hours "${text}": unknown form`);
    const a = DAY[m[1]], b = m[2] ? DAY[m[2]] : a, days = [];
    for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === b) break; }
    out.push({ days, from: hour(m[3], m[4]), to: hour(m[5], m[6]) });
  }
  return out;
}
/** A longest stay as the layers write it, "2 h", "1,5 h" → minutes. */
export function stayOf(text) {
  const m = /^\s*(\d+)(?:,(\d))?\s*h\s*$/.exec(String(text || ''));
  if (!m) throw new Error(`stay "${text}": unknown form`);
  return +m[1] * 60 + (m[2] ? +m[2] * 6 : 0);
}
/** Windows → CURB rules [dow, from, to, 31, 0, flags]. */
export const rulesOf = (windows, flags) => windows.flatMap((w) => w.days.map((d) => [d, w.from, w.to, 31, 0, flags]))
  .sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
const mins = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h)); return m ? +m[1] * 60 + +m[2] : +h * 60; };
/** The quarter hours of a week (dutch-curbs.mjs SLOTS, from Sunday midnight) that windows cover. */
export function weekOfWindows(windows) {
  const w = new Uint8Array(SLOTS);
  for (const x of windows) for (const i of windowSlots({ days: x.days, from: mins(x.from), to: mins(x.to) === 0 ? 1440 : mins(x.to) })) w[i] = 1;
  return w;
}

/**
 * A loading zone's windows (LADEZONENOGD: LZ_<n>WEEKDAYS "1111100" Monday first, LZ_<n>WORKDAY -1 "werktags", LZ_<n>HOLIDAY -1 "u.
 * Feiertag", LZ_<n>TIME_FROM / _TO "07:00", "24:00") → [{ days, from, to, holiday, allHolidays }], as Austria's signs read: a
 * "werktags" window leaves out Sundays and public holidays (no flag 1); one without it ("Mo. - Fr. v. 8-16h", "v. 7-19h") holds on a
 * holiday that falls on its days (flag 1); "u. Feiertag" adds every public holiday, whatever its weekday (`allHolidays`: rules on the
 * holidays of its other weekdays). null where a window can't be read.
 */
export function loadingWindows(p) {
  const out = [];
  for (let i = 1; i <= 5; i++) {
    const mask = p[`LZ_${i}WEEKDAYS`];
    if (!mask || mask === '0000000') continue;
    if (!/^[01]{7}$/.test(mask)) return null;
    const f = /^(\d{2}):(\d{2})$/.exec(p[`LZ_${i}TIME_FROM`] || ''), t = /^(\d{2}):(\d{2})$/.exec(p[`LZ_${i}TIME_TO`] || '');
    if (!f || !t) return null;
    const from = hour(f[1], f[2]), to = hour(t[1], t[2]);
    if (from === to || (to === 0 && from === 0)) return null;
    const allHolidays = p[`LZ_${i}HOLIDAY`] === -1, werktags = p[`LZ_${i}WORKDAY`] === -1 && !allHolidays;
    const days = [...mask].map((c, k) => (c === '1' ? (k + 1) % 7 : -1)).filter((d) => d >= 0 && !(werktags && d === 0)).sort((a, b) => a - b);
    if (!days.length) return null;
    out.push({ days, from, to: to === 0 ? 24 : to, holiday: !werktags, allHolidays });
  }
  return out.length ? out : null;
}

// ---------- Austria's public holidays (Arbeitsruhegesetz § 7 Abs. 2: thirteen) ---------------------------------------------------------

/** Austria's thirteen public holidays of each year, in English as city.json writes them (lib/i18n-de.js names them in Austria's words). */
export function austrianHolidays(years) {
  const out = {};
  for (const y of years) {
    const E = easter(y);
    for (const [d, n] of [[`${y}-01-01`, "New Year's Day"], [`${y}-01-06`, 'Epiphany'], [shiftDay(E, 1), 'Easter Monday'], [`${y}-05-01`, 'Labour Day'],
      [shiftDay(E, 39), 'Ascension Day'], [shiftDay(E, 50), 'Whit Monday'], [shiftDay(E, 60), 'Corpus Christi'], [`${y}-08-15`, 'Assumption Day'],
      [`${y}-10-26`, 'Austrian National Day'], [`${y}-11-01`, "All Saints' Day"], [`${y}-12-08`, 'Immaculate Conception'], [`${y}-12-25`, 'Christmas Day'],
      [`${y}-12-26`, "St. Stephen's Day"]]) out[d] = n;
  }
  return Object.fromEntries(Object.entries(out).sort());
}
const dowOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

// ---------- streets ------------------------------------------------------------------------------------------------------------

const DISTRICTS = ['', 'Innere Stadt', 'Leopoldstadt', 'Landstraße', 'Wieden', 'Margareten', 'Mariahilf', 'Neubau', 'Josefstadt', 'Alsergrund',
  'Favoriten', 'Simmering', 'Meidling', 'Hietzing', 'Penzing', 'Rudolfsheim-Fünfhaus', 'Ottakring', 'Hernals', 'Währing', 'Döbling',
  'Brigittenau', 'Floridsdorf', 'Donaustadt', 'Liesing'];
/** A graph edge's district code ("AT90801") → its number (8). */
export const districtOf = (code) => { const m = /^AT9(\d{2})01$/.exec(String(code || '')); return m ? +m[1] : 0; };
// a car road: no footpaths, cycle paths, stairs, pedestrian zones, car parks, forest or farm tracks, motorways, bridges or tunnels
export const isCarRoad = (p) => /^(002|003|004|010) /.test(p.FOW_NAME || '') && !/^(001|010|011|012|045|106) /.test(p.FRC_NAME || '') && !p.LEVELINTERMEDIATE;
/** The graph's edges → dutch-curbs.mjs blocksOf's segments. */
export function segmentsOf(features) {
  const seen = new Map();
  return features.filter((f) => f.geometry && f.geometry.type === 'LineString' && isCarRoad(f.properties)).map((f) => {
    const p = f.properties, g = String(p.GIP_OBJECTID);
    const n = (seen.get(g) || 0) + 1; seen.set(g, n);
    return { id: n > 1 ? `${g}_${n}` : g, name: String(p.FEATURENAME || '').trim(), coords: f.geometry.coordinates, a: 'n' + p.NODEFROM_OBJECTID, z: 'n' + p.NODETO_OBJECTID,
      rank: 20 - (+String(p.FRC_NAME || '').slice(0, 3) || 10), district: districtOf(p.BEZIRK) };
  });
}
/** "Hegelgasse 11", "5, Wehrgasse 15 bis 21", "Mariahilfer Gürtel 23-27", "1., Burgring 7" → the street, "Wehrgasse". */
export const streetOfAddress = (a) => String(a || '').replace(/^\s*\d+\.?,\s*/, '').replace(/\s+(gegenüber\s+)?\d+[a-zA-Z]?(\s*(-|bis)\s*\d+[a-zA-Z]?)?(\s*\/.*)?\s*$/, '').trim();

// ---------- placing the City's lines and surfaces on the blocks ---------------------------------------------------------------------

/** A surface deeper than this (m² a metre of kerb) is a car park or a square reaching the street, not kerb parking. */
export const MAX_DEPTH = 10;
/** A polygon's area in m² (its outer ring; F: dutch-curbs.mjs frame). */
export function areaOf(ring, F) {
  let s = 0;
  for (let i = 1; i < ring.length; i++) { const [x1, y1] = F.xy(ring[i - 1]), [x2, y2] = F.xy(ring[i]); s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}
/** Points every `step` m along a line (its vertices and between them), for placing it point by point. */
export function along(coords, F, step = 2) {
  const out = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = F.xy(coords[i - 1]), [bx, by] = F.xy(coords[i]), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([coords[i - 1][0] + ((coords[i][0] - coords[i - 1][0]) * k) / n, coords[i - 1][1] + ((coords[i][1] - coords[i - 1][1]) * k) / n]);
  }
  return out;
}
/**
 * A kerb line or a surface's outline (`points`) on the nearest block it runs along: its own street's (by name) within `maxD` m, else
 * any block within `anyD` m. → { b, side ('L' | 'R' by most of its points), t0, t1 (m along the block), d (the median distance), both
 * (its points lie on both sides, within 2 m of the centreline: a line drawn on the street's axis) } or null.
 */
export function placeOn(points, name, near, F, { maxD = 25, anyD = 12 } = {}) {
  const key = normName(name);
  let best = null;
  for (const b of near(points[Math.floor(points.length / 2)], maxD + 30)) {
    const p = F.placeBay(points, b.coords);
    if (!p) continue;
    const own = key && normName(b.name) === key;
    if (p.d > (own ? maxD : anyD)) continue;
    const score = p.d - (own ? 1000 : 0);
    if (!best || score < best.score) best = { b, p, score };
  }
  if (!best) return null;
  const hits = points.map((q) => F.along(q, best.b.coords)).filter(Boolean);
  const L = hits.filter((h) => h.side === 'L').length, onAxis = hits.filter((h) => h.d < 2).length;
  return { b: best.b, side: best.p.side, t0: best.p.t0, t1: best.p.t1, d: best.p.d, both: onAxis * 2 > hits.length && L > 0 && L < hits.length };
}

// ---------- a side's rules ------------------------------------------------------------------------------------------------------

/** The paid card's entry: the Parkschein's rate, the longest stay, and the zone line (the Parkpickerl that parks free there). */
export function paidEntry(max, zone) { return { rate: RATE, max, ...(zone ? { zone } : {}) }; }
const inEnglish = (ds) => `district${ds.length > 1 ? 's' : ''} ${ds.slice(0, -1).join(', ')}${ds.length > 1 ? ' or ' : ''}${ds[ds.length - 1]}`;
const inGerman = (ds) => `den ${ds.slice(0, -1).map((d) => d + '.').join(', ')}${ds.length > 1 ? ' oder ' : ''}${ds[ds.length - 1]}. Bezirk`;
/**
 * The paid card's zone line for a paid kerb, in English and Austrian German: which district's Parkpickerl parks there free and
 * unlimited (a kerb in two districts' areas, an overlap zone, names both); a shopping street's, which a Parkpickerl doesn't free.
 */
export function zoneWords(districts, shopping) {
  const ds = [...new Set(districts)].sort((a, b) => a - b);
  if (shopping) return ds.length ? [`Shopping street: with a Parkpickerl for ${inEnglish(ds)}, 1½ hours with a parking disc`,
    `Geschäftsstraße: mit Parkpickerl für ${inGerman(ds)} max. 1,5 Std. mit Parkuhr`] : ['Shopping street', 'Geschäftsstraße'];
  return ds.length ? [`Parkpickerl for ${inEnglish(ds)}: free, no time limit`, `Parkpickerl für ${inGerman(ds)}: gratis und unbegrenzt`]
    : ['Kurzparkzone', 'Kurzparkzone'];
}
/**
 * One side of one piece: its rules. `paid` = { windows, max, key } (the zone's or a shopping street's hours, flag 128, held off on
 * holidays), `loading` = a loading zone's windows (flag 32 | 1024; 1 where it holds on holidays, and listed on the other weekdays'
 * holidays as `hol<weekdays>` lists), `residents` = permit holders only at every hour. A loading zone's hours leave the paid hours
 * around them, quarter hour by quarter hour.
 */
export function sideRules({ paid = null, loading = null, residents = false }, holidayDates = {}) {
  if (residents) return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT]);
  const rules = [];
  let paidWeek = paid ? weekOfWindows(paid.windows) : null;
  if (loading) {
    const all = loading.every((w) => w.days.length === 7 && +w.from === 0 && +w.to === 24 && w.holiday);
    if (all) return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.LOADING]);
    for (const w of loading) {
      const flags = FLAG.NO_PARKING | FLAG.LOADING | (w.holiday ? FLAG.NOT_SUSPENDED : 0);
      rules.push(...rulesOf([w], flags));
      // (a window "u. Feiertag" applies on a holiday whatever its weekday: "So. u. Feiertag v. 13-16h")
      const other = [0, 1, 2, 3, 4, 5, 6].filter((d) => !w.days.includes(d));
      if (w.allHolidays && other.length) {
        const name = 'hol' + other.join('');
        if (!holidayDates[name]) holidayDates[name] = Object.keys(holidayDates.all || {}).filter((iso) => other.includes(dowOf(iso)));
        if (holidayDates[name].length) rules.push([-1, w.from, w.to, 0, 0, flags, name]);
      }
    }
    if (paidWeek) { const lw = weekOfWindows(loading); for (let i = 0; i < SLOTS; i++) if (lw[i]) paidWeek[i] = 0; }
  }
  if (paidWeek) for (const r of weekRules(paidWeek, 1, FLAG.PAID)) rules.push([...r, 0, paid.key]);
  return rules.sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
}

/** Where a block is cut: its ends and its overlays' ends, no two cuts within SNAP m (a piece shorter than that joins its neighbour). */
export const SNAP = 4;
export function cutsOf(len, ends) {
  const cuts = [0];
  for (const x of [...new Set(ends)].sort((p, q) => p - q)) if (x - cuts[cuts.length - 1] >= SNAP && len - x >= SNAP) cuts.push(x);
  return [...cuts, len];
}
/** The pieces ([from, to] m along the block) a parking kerb's zone rule goes on: those its spans (lisbon.mjs sideSpans) cover half
 *  of, else, for spans too short for any piece, the one they overlap most (Lisbon's rule). → a Set of the pieces' indexes. */
export function onSpans(spans, pieces) {
  const over = ([p, q]) => spans.reduce((t, [a, b]) => t + Math.max(0, Math.min(q, b) - Math.max(p, a)), 0);
  const half = pieces.map((x, i) => (2 * over(x) >= x[1] - x[0] ? i : -1)).filter((i) => i >= 0);
  return new Set(half.length ? half : [pieces.reduce((best, x, i) => (over(x) > over(pieces[best]) ? i : best), 0)]);
}

// ---------- the build ------------------------------------------------------------------------------------------------------------

async function main() {
  const refresh = process.argv.includes('--refresh');
  const data = {};
  for (const [k, layer] of Object.entries(LAYERS)) data[k] = await load(layer, refresh);
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  log(Object.entries(data).map(([k, v]) => `${k} ${v.length}`).join(', '));
  const F = frame(48.2, 16.37);

  // 1. blocks from the street graph
  const segs = segmentsOf(data.graph), districtOfSeg = new Map(segs.map((s) => [s.id, s.district]));
  const blocks = blocksOf(segs).filter((b) => b.name);
  for (const b of blocks) { b.len = F.lineLen(b.coords); b.district = tallyTop(b.segs.map((id) => districtOfSeg.get(id)).filter(Boolean)); }
  const near = blockGrid(blocks, F);
  log(`${segs.length} car road edges, ${blocks.length} blocks`);

  // 2. the parking surfaces on their block sides
  const stretches = new Map(), surf = { placed: 0, carPark: 0, noBlock: 0, middle: 0, tiny: 0 };
  for (const f of data.surfaces) {
    const g = f.geometry, ring = g && (g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null);
    if (!ring || ring.length < 4) { surf.noBlock++; continue; }
    const pts = ring.map((c) => [c[0], c[1]]), hit = placeOn(pts, '', near, F, { maxD: 25, anyD: 25 });
    if (!hit) { surf.noBlock++; continue; }
    const run = hit.t1 - hit.t0;
    if (run < 2) { surf.tiny++; continue; }
    if (hit.both) { surf.middle++; continue; }
    const area = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).reduce((s, poly) => s + areaOf(poly[0], F), 0);
    if (area / run > MAX_DEPTH) { surf.carPark++; continue; }
    const k = hit.b.id + '|' + hit.side;
    if (!stretches.has(k)) stretches.set(k, []);
    stretches.get(k).push([hit.t0, hit.t1]);
    surf.placed++;
  }
  log(`parking surfaces: ${JSON.stringify(surf)}`);

  // 3. the zones and the Parkpickerl areas at a point
  const zones = data.zones.map((f) => ({ g: f.geometry, bb: bboxOf(f.geometry), windows: parseHours(f.properties.ZEITRAUM), max: stayOf(f.properties.DAUER), p: f.properties }));
  const pickerl = data.pickerl.map((f) => ({ g: f.geometry, bb: bboxOf(f.geometry), d: +String(f.properties.BEZIRK).replace(/\D.*$/, '') })).filter((x) => x.d > 0);
  const inBox = ([lo, la], bb) => lo >= bb[0] && lo <= bb[2] && la >= bb[1] && la <= bb[3];
  const zoneAt = (pt) => zones.find((z) => inBox(pt, z.bb) && inPolygon(pt, z.g)) || null;
  const pickerlAt = (pt) => pickerl.filter((z) => inBox(pt, z.bb) && inPolygon(pt, z.g)).map((z) => z.d);
  // (the frame's metres back to [lon, lat]: dutch-curbs.mjs frame is linear, so two points give its inverse)
  const [x0, y0] = F.xy([0, 0]), [x1, y1] = F.xy([1, 1]), lonLat = ([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)];
  /** The point `off` m to a side ('L' +, 'R' -) of a block's line at `t` m along it, as [lon, lat]. */
  function beside(b, t, lr, off = 6) {
    const q = b.coords.map(F.xy);
    let run = 0;
    for (let i = 1; i < q.length; i++) {
      const [ax, ay] = q[i - 1], [bx, by] = q[i], l = Math.hypot(bx - ax, by - ay);
      if (l && (run + l >= t || i === q.length - 1)) {
        const s = Math.min(1, Math.max(0, (t - run) / l)), nx = -(by - ay) / l, ny = (bx - ax) / l, k = lr === 'L' ? off : -off;
        return lonLat([ax + s * (bx - ax) + nx * k, ay + s * (by - ay) + ny * k]);
      }
      run += l;
    }
    return b.coords[0];
  }

  // 4. the overlays: shopping streets' stretches, loading zones, residents' spots, each on its block side
  const overlays = new Map(), over = { shopping: { placed: 0, out: 0, axis: 0 }, loading: { placed: 0, out: 0, axis: 0, unread: 0, seasonal: 0 }, residents: { placed: 0, out: 0, axis: 0 } };
  const addOverlay = (hit, o) => {
    for (const lr of hit.both ? ['L', 'R'] : [hit.side]) {
      const k = hit.b.id + '|' + lr;
      if (!overlays.has(k)) overlays.set(k, []);
      overlays.get(k).push({ ...o, t0: Math.max(0, hit.t0), t1: Math.min(hit.b.len, hit.t1) });
    }
  };
  const lineParts = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
  const shopHours = new Map();
  for (const f of data.stretches) {
    const p = f.properties;
    let windows;
    try { windows = parseHours(p.ZEITRAUM); } catch (e) { over.shopping.out++; continue; }
    const max = stayOf(p.DAUER);
    shopHours.set(p.ZEITRAUM, (shopHours.get(p.ZEITRAUM) || 0) + 1);
    let any = false;
    for (const part of lineParts(f.geometry)) {
      const hit = part.length > 1 && placeOn(along(part, F), p.STRNAM, near, F, { maxD: 25, anyD: 10 });
      if (!hit || hit.t1 - hit.t0 < 2) continue;
      if (hit.both) over.shopping.axis++;
      addOverlay(hit, { type: 'shopping', windows, max, district: +p.BEZIRK || 0 });
      any = true;
    }
    over.shopping[any ? 'placed' : 'out']++;
  }
  const holidayReading = { workdaysOnly: 0, holdsOnItsDays: 0, everyHoliday: 0 };
  for (const f of data.loading) {
    const p = f.properties, windows = loadingWindows(p);
    if (!windows) { over.loading.unread++; continue; }
    for (const w of windows) holidayReading[w.allHolidays ? 'everyHoliday' : w.holiday ? 'holdsOnItsDays' : 'workdaysOnly']++;
    // a season the data gives only as text ("von 1.9. bis 30.6."): left out
    if (/\bvon \d{1,2}\.\d{1,2}\. bis \d{1,2}\.\d{1,2}\./.test(p.BESCHREIBUNG || '')) { over.loading.seasonal++; continue; }
    const hit = placeOn(along(f.geometry.coordinates, F), streetOfAddress(p.ADRESSE), near, F, { maxD: 25, anyD: 10 });
    if (!hit || hit.t1 - hit.t0 < 2) { over.loading.out++; continue; }
    if (hit.both) over.loading.axis++;
    addOverlay(hit, { type: 'loading', windows, trucks: /Last|LKW/i.test(p.AUSNAHME_TXT || '') });
    over.loading.placed++;
  }
  for (const f of data.residents) {
    const p = f.properties;
    const hit = placeOn(along(f.geometry.coordinates, F), streetOfAddress(p.ADRESSE), near, F, { maxD: 25, anyD: 10 });
    if (!hit || hit.t1 - hit.t0 < 2) { over.residents.out++; continue; }
    if (hit.both) over.residents.axis++;
    const ds = [...String(p.AUSNAHME_TXT || '').matchAll(/(\d{1,2})\.(?=[/ ,]|\s*Bezirk)/g)].map((m) => +m[1]);
    addOverlay(hit, { type: 'residents', districts: ds });
    over.residents.placed++;
  }
  log(`overlays: ${JSON.stringify(over)}`);

  // 5. each block: its sides' base rule (a parking kerb in a zone: paid in its hours), cut where an overlay begins and ends
  const holidays = austrianHolidays([2026, 2027]);
  const dates = { all: holidays };
  const table = new Map(), paid = {}, zonesDe = {};
  const keyOf = (max, words) => {
    const k = JSON.stringify([max, words[0]]);
    if (!table.has(k)) { const key = 'p' + (table.size + 1); table.set(k, key); paid[key] = paidEntry(max, words[0]); zonesDe[words[0]] = words[1]; }
    return table.get(k);
  };
  const out = [], why = {}, counts = { paid: 0, shopping: 0, loading: 0, loadingAnyTime: 0, residents: 0, mixedLoading: 0 }, km = { paid: 0, shopping: 0, loading: 0, residents: 0 };
  const skip = (w) => { why[w] = (why[w] || 0) + 1; };
  let cutBlocks = 0, sidesTotal = 0;
  const zoneSides = { total: 0, drawn: 0, totalKm: 0, drawnKm: 0, alongKm: 0, partial: 0, partialKm: 0, partialAlongKm: 0 }, byDistrict = {};
  const dk = (b) => (byDistrict[DISTRICTS[b.district] || '?'] ||= { inZonesKm: 0, parkingKerbsKm: 0, drawnKm: 0 });
  for (const b of blocks) {
    const base = {};
    for (const lr of ['L', 'R']) {
      const st = stretches.get(b.id + '|' + lr) || [];
      const pt = beside(b, b.len / 2, lr), z = zoneAt(pt);
      if (z) { zoneSides.total++; zoneSides.totalKm += b.len / 1000; dk(b).inZonesKm += b.len / 1000; }
      if (!st.length) continue;
      if (cover(covered(st, b.len), b.len) < MIN_COVER) { skip('little parking along the side'); continue; }
      if (!z) { skip('outside every short-stay zone'); continue; }
      // (drawn whole where its surfaces cover WHOLE of it, else only along them)
      const spans = sideSpans(st, b.len), along = spans.reduce((t, [p, q]) => t + q - p, 0);
      zoneSides.drawn++; zoneSides.drawnKm += b.len / 1000; zoneSides.alongKm += along / 1000;
      dk(b).parkingKerbsKm += b.len / 1000; dk(b).drawnKm += along / 1000;
      if (along < b.len) { zoneSides.partial++; zoneSides.partialKm += b.len / 1000; zoneSides.partialAlongKm += along / 1000; }
      base[lr] = { z, pt, spans };
    }
    const ov = { L: overlays.get(b.id + '|L') || [], R: overlays.get(b.id + '|R') || [] };
    if (!base.L && !base.R && !ov.L.length && !ov.R.length) continue;
    const cuts = cutsOf(b.len, [...[...ov.L, ...ov.R].flatMap((o) => [o.t0, o.t1]), ...['L', 'R'].flatMap((lr) => (base[lr] ? base[lr].spans.flat() : []))]);
    const ranges = cuts.slice(1).map((q, i) => [cuts[i], q]);
    const onBase = Object.fromEntries(['L', 'R'].filter((lr) => base[lr]).map((lr) => [lr, onSpans(base[lr].spans, ranges)]));
    const pieces = [];
    for (let i = 1; i < cuts.length; i++) {
      const p = cuts[i - 1], q = cuts[i], mid = (p + q) / 2, sides = [];
      for (const lr of ['L', 'R']) {
        const here = ov[lr].filter((o) => o.t0 <= mid && o.t1 >= mid);
        const res = here.find((o) => o.type === 'residents'), load = here.filter((o) => o.type === 'loading'), shop = here.find((o) => o.type === 'shopping');
        let rules = null, kind = null;
        if (res) { rules = sideRules({ residents: true }); kind = 'residents'; }
        else {
          const pt = beside(b, mid, lr), z = zoneAt(pt), kerb = onBase[lr] && onBase[lr].has(i - 1);
          let pay = null;
          // (a shopping street is out of the Parkpickerl's areas: its own district's Parkpickerl, with the parking disc, is the City's word)
          if (shop) pay = { windows: shop.windows, max: shop.max, key: keyOf(shop.max, zoneWords(shop.district ? [shop.district] : pickerlAt(pt), true)) };
          else if (kerb || (load.length && z)) { const zz = kerb ? base[lr].z : z; pay = { windows: zz.windows, max: zz.max, key: keyOf(zz.max, zoneWords(pickerlAt(pt), false)) }; }
          if (load.length) { rules = sideRules({ paid: pay, loading: load.flatMap((o) => o.windows) }, dates); kind = 'loading'; }
          else if (pay) { rules = sideRules({ paid: pay }); kind = shop ? 'shopping' : 'paid'; }
        }
        if (rules && rules.length) sides.push([lr, rules, kind]);
      }
      pieces.push({ p, q, sides });
    }
    // neighbours with the same sides are one piece
    const merged = [];
    for (const x of pieces) {
      const prev = merged[merged.length - 1];
      if (prev && JSON.stringify(prev.sides) === JSON.stringify(x.sides)) prev.q = x.q; else merged.push({ ...x });
    }
    const drawn = merged.filter((x) => x.sides.length);
    if (!drawn.length) continue;
    if (merged.length > 1) cutBlocks++;
    const [a, z] = b.ends, l = [...new Set([a, z].filter(Boolean))].join(' - ');
    const hood = DISTRICTS[b.district] || undefined;
    let n = 0;
    for (const x of drawn) {
      const g = merged.length === 1 ? b.coords : sliceLine(F.xy, b.coords, x.p, x.q);
      if (g.length < 2) continue;
      for (const [, rules, kind] of x.sides) {
        sidesTotal++;
        const k = kind === 'loading' && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & FLAG.LOADING)) ? 'loadingAnyTime'
          : kind === 'loading' && rules.some((r) => r[5] & FLAG.PAID) ? 'mixedLoading' : kind;
        counts[k]++;
        km[kind] += (x.q - x.p) / 1000;
      }
      out.push({ c: merged.length === 1 ? b.id : `${b.id}.${++n}`, s: b.name, l, ...(hood ? { h: hood } : {}), g: g.map(([lo, la]) => [r6(lo), r6(la)]),
        d: x.sides.map(([lr, rules]) => [lr, sideLabel(b.coords, lr, F), rules]) });
    }
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  delete dates.all;
  const usedDates = Object.fromEntries(Object.entries(dates).filter(([k]) => out.some((x) => x.d.some(([, , rs]) => rs.some((r) => r[6] === k)))));
  log(`${out.length} blocks and pieces (${cutBlocks} blocks cut), ${sidesTotal} sides: ${JSON.stringify(counts)}; left out: ${JSON.stringify(why)}`);
  log(`parking kerbs: ${zoneSides.drawn} (${Math.round(zoneSides.drawnKm)} km), drawn along ${Math.round(zoneSides.alongKm)} km; ${zoneSides.partial} under ${WHOLE * 100}% drawn only along their surfaces (${Math.round(zoneSides.partialAlongKm)} of their ${Math.round(zoneSides.partialKm)} km)`);

  // 6. the files
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides (flag 128, the short-stay zone\'s or a shopping street\'s hours, the Parkschein\'s rate and the longest stay in `paid`), loading zones (flags 32 | 1024), residents\' spots (flags 1 | 32 | 256, every hour); a side not listed is unknown, not free',
      license: `CC BY 4.0: ${CREDIT}`, sources: Object.values(LAYERS).map((x) => x.page) },
    paid,
    ...(Object.keys(usedDates).length ? { dates: usedDates } : {}),
    b: out,
  };
  const city = cityJson({ lats, lngs, holidays, fetched, zonesDe });
  const report = {
    generated,
    in: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
    blocks: { carRoadEdges: segs.length, blocks: blocks.length },
    parkingSurfaces: { ...surf, maxDepth: MAX_DEPTH, note: 'FMZK class 33 (Ruhender Verkehr) polygons: placed on the block side they lie along (within 25 m); a polygon over MAX_DEPTH m² a metre of kerb is a car park, one on both sides of the centreline a middle parking strip, both left out' },
    sides: { inZones: zoneSides.total, parkingKerbsInZones: zoneSides.drawn, share: Math.round((zoneSides.drawn / Math.max(1, zoneSides.total)) * 1000) / 1000,
      inZonesKm: Math.round(zoneSides.totalKm), parkingKerbsKm: Math.round(zoneSides.drawnKm), shareKm: Math.round((zoneSides.drawnKm / Math.max(1, zoneSides.totalKm)) * 1000) / 1000,
      drawnKm: Math.round(zoneSides.alongKm), drawnShareKm: Math.round((zoneSides.alongKm / Math.max(1, zoneSides.totalKm)) * 1000) / 1000,
      alongSurfacesOnly: { sides: zoneSides.partial, km: Math.round(zoneSides.partialKm), drawnKm: Math.round(zoneSides.partialAlongKm) }, leftOut: why,
      rule: `a side is a parking kerb where its parking surfaces cover ${MIN_COVER * 100}% of it (the block less 10 m at each end, at least half); one they cover under ${WHOLE * 100}% of is drawn only along them (lisbon.mjs sideSpans: surfaces within 10 m of each other as one stretch, ends within 5 m of a corner to it)`,
      byDistrict: Object.fromEntries(Object.entries(byDistrict).sort((a, b) => DISTRICTS.indexOf(a[0]) - DISTRICTS.indexOf(b[0])).map(([k, v]) => [k, { inZonesKm: Math.round(v.inZonesKm), parkingKerbsKm: Math.round(v.parkingKerbsKm), drawnKm: Math.round(v.drawnKm), share: Math.round((v.drawnKm / Math.max(1e-9, v.inZonesKm)) * 100) / 100 }])) },
    overlays: over,
    loadingWindowsOnHolidays: { ...holidayReading, rule: 'a window "werktags" (LZ_<n>WORKDAY -1) stops on public holidays and leaves out Sundays; one without it holds on a holiday that falls on its days (flag 1); "u. Feiertag" (LZ_<n>HOLIDAY -1) holds on every public holiday, whatever its weekday' },
    shoppingHours: Object.fromEntries(shopHours),
    zones: tally(zones, (z) => `${z.p.ZEITRAUM} · ${z.p.DAUER}`),
    out: { blocksAndPieces: out.length, blocksCut: cutBlocks, sides: sidesTotal, byKind: counts, km: Object.fromEntries(Object.entries(km).map(([k, v]) => [k, Math.round(v * 10) / 10])),
      paidEntries: Object.keys(paid).length, bytes: JSON.stringify(seg).length },
    holidays: { count: Object.keys(holidays).length, lists: Object.fromEntries(Object.entries(usedDates).map(([k, v]) => [k, v.length])) },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`segments.json ${(report.out.bytes / 1e6).toFixed(2)} MB; km ${JSON.stringify(report.out.km)}`);
}
const tallyTop = (arr) => { const t = {}; for (const x of arr) t[x] = (t[x] || 0) + 1; return +(Object.entries(t).sort((a, b) => b[1] - a[1])[0] || [0])[0]; };

// ---------- city.json ------------------------------------------------------------------------------------------------------------

export function cityJson({ lats, lngs, holidays, fetched, zonesDe }) {
  const src = (k, what, whatDe) => ({ name: `${LAYERS[k].name} (data.gv.at): ${what}`, url: LAYERS[k].page, license: 'CC BY 4.0, Datenquelle: Stadt Wien – data.wien.gv.at', fetched: fetched(LAYERS[k].file), de: `${LAYERS[k].name} (data.gv.at): ${whatDe}` });
  const sources = [
    src('graph', 'the streets and their districts', 'die Straßen und ihre Bezirke'), src('surfaces', 'where the streets have parking along them', 'wo an den Straßen geparkt wird'),
    src('zones', 'the short-stay zone and its hours', 'die Kurzparkzone und ihre Zeiten'), src('stretches', 'the shopping streets\' own hours', 'die eigenen Zeiten der Geschäftsstraßen'),
    src('loading', 'the loading zones and their hours', 'die Ladezonen und ihre Zeiten'), src('residents', 'the residents\' spots', 'die Anrainerparkplätze'),
    src('pickerl', 'where each Parkpickerl is valid', 'wo welches Parkpickerl gilt'),
    { name: 'Flächendeckende Kurzparkzone (wien.gv.at): the hours, the longest stay, the Parkpickerl', url: PAGES.zone, license: 'CC BY 4.0, Stadt Wien', fetched: '2026-12-18', de: 'Flächendeckende Kurzparkzone (wien.gv.at): die Zeiten, die Höchstparkdauer, das Parkpickerl' },
    { name: 'Parken in Geschäftsstraßen (wien.gv.at)', url: PAGES.shopping, license: 'CC BY 4.0, Stadt Wien', fetched: '2026-12-18', de: 'Parken in Geschäftsstraßen (wien.gv.at)' },
    { name: 'Parkgebühren in Wien (wien.gv.at): the Parkschein\'s price since 1 January 2026', url: PAGES.fees, license: 'CC BY 4.0, Stadt Wien', fetched: '2026-12-18', de: 'Parkgebühren in Wien (wien.gv.at): der Preis des Parkscheins seit 1. Jänner 2026' },
    { name: 'Umgang mit Organstrafverfügungen (wien.gv.at): the ticket', url: PAGES.ticket, license: 'CC BY 4.0, Stadt Wien', fetched: '2026-12-18', de: 'Umgang mit Organstrafverfügungen (wien.gv.at): der Strafzettel' },
    { name: 'Arbeitsruhegesetz § 7 Abs. 2 (RIS): the public holidays', url: PAGES.holidays, license: 'Official publication', fetched: '2026-12-18', de: 'Arbeitsruhegesetz § 7 Abs. 2 (RIS): die gesetzlichen Feiertage' },
  ];
  const pages = Object.fromEntries([...sources.map((s) => [s.name, s.de]), ['CC BY 4.0, Datenquelle: Stadt Wien – data.wien.gv.at', 'CC BY 4.0, Datenquelle: Stadt Wien – data.wien.gv.at'],
    ['CC BY 4.0, Stadt Wien', 'CC BY 4.0, Stadt Wien']]);
  return {
    id: 'vienna', name: 'Vienna', region: 'Austria', tz: 'Europe/Vienna',
    center: [48.2004, 16.3488], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    languages: ['de-AT', 'en'],
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: '€50', tow: 'sometimes', fineSource: PAGES.ticket,
    kindFines: { paid: '€50', loading: '€50' },
    fineNote: 'No valid Parkschein, or staying past the longest stay: an Organstrafverfügung (a ticket on the car) of €50, to pay within 14 days. Unpaid, an Anonymverfügung or a Strafverfügung follows by post, for more. A car in a loading zone in its hours can be towed',
    agency: 'Stadt Wien', scheduleUrl: PAGES.zone, portal: 'https://www.data.gv.at/katalog/organization/stadt-wien',
    kinds: true,
    // what the map covers, on /cities and its about page (it draws a kerb only where the City maps parking along it)
    covers: ['Kurzparkzone', 'Shopping streets', 'Loading zones', 'Residents\' spots'],
    cardNote: 'Every district, on the kerbs the City\'s map shows parking along',
    // its share card, in Austria's German ("Sie", as the City's pages and apps), with the zone's sign
    og: { h1: 'Wissen, wo Sie<br>in Wien<br>parken können', h1Size: 62, sub: 'Kurzparkzone, Geschäftsstraßen, Ladezonen und Anrainerparkplätze, Straßenseite für Straßenseite.',
      from: 'mit Daten der Stadt Wien', no: 'KURZPARK<br>ZONE', days: 'MO–FR (WERKTAGS)', time: '9 <span class="to">–</span> 22 <small>UHR</small>', tow: '',
      plate: 'Kurzparkzone <em>bis 22 Uhr</em>' },
    sources: sources.map(({ de, ...s }) => s),
    credit: `${CREDIT} (CC BY 4.0)`, creditUrl: PAGES.terms,
    paidNote: 'Pay with a Parkschein or HANDYPARKEN: 15 minutes free, then €1.70 a half hour',
    paidAfterpass: 'Kurzparkzone: a Parkschein or HANDYPARKEN in its hours, up to its longest stay; what a Parkpickerl allows here is on the card above (CURB can\'t tell which car has one). No valid Parkschein: an Organstrafverfügung of €50.',
    mixedAfterpass: 'Loading zone: no stopping or parking in its hours, except to load or unload goods (with a truck where the sign says so). A car parked there gets an Organstrafverfügung and can be towed.',
    loadingAfterpass: 'Loading zone: no stopping or parking in its hours, except to load or unload goods (with a truck where the sign says so). A car parked there gets an Organstrafverfügung and can be towed.',
    words: {
      what: 'parking rules', tagline: 'the short-stay zone, shopping streets, loading zones and residents\' spots',
      owner: 'City', source: 'the City of Vienna\'s open data',
      rule: 'All of Vienna is a short-stay zone (Kurzparkzone): on workdays, Monday to Friday 9 AM to 10 PM, you pay with a Parkschein or HANDYPARKEN and stay 2 hours at most; residents with a Parkpickerl for the district park free. Shopping streets have their own hours, loading zones and residents\' spots their own signs.',
      afterpass: 'Residents\' spots (Anwohnerparken): no stopping or parking for any car without a Parkpickerl for the district on the sign. The posted sign wins.',
      dataNotes: 'Every rule comes from the City of Vienna\'s open data (data.wien.gv.at). A side is drawn where the City\'s map of the streets shows parking along at least 40% of it (where that\'s under 60%, only along the parking), with the short-stay zone\'s hours, or its own: a shopping street\'s stretch, a loading zone, residents\' spots. A street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Vienna time. They come before a loading zone\'s hours start. Paid sides have no alerts: the parking timer pings you before your Parkschein runs out.',
      holidays: 'The short-stay zone and the shopping streets\' hours apply on workdays only, so they stop on Austria\'s 13 public holidays. Most loading zones do too; the ones signed for every day hold on them.',
      faq: [['What does CURB cover in Vienna?', 'The short-stay zone on every kerb the City\'s map of the streets shows parking along (about two fifths of the zone\'s kerb, more in the inner districts), the shopping streets\' own hours, loading zones and residents\' spots, all from the City\'s open data. Disabled bays, taxi and car sharing spots aren\'t in it, nor are kerbs the map shows no parking along: read the signs there. A blank street isn\'t free.']],
    },
    // Austria's German as the City writes it (docs/multi-city/vienna.md, read 18 December 2026): "Sie", as wien.gv.at, the HANDYPARKEN
    // app and WienMobil address their readers; "Anrainerparkplatz", the City's page title ("Anrainerparken") and its dataset's word
    // (the plate itself says "Anwohnerparken"); the euro sign first, as the HANDYPARKEN app's tariff writes it ("€ 1,70")
    words_de: {
      name: 'Wien',
      rule: 'Ganz Wien ist Kurzparkzone: Montag bis Freitag (werktags) von 9 bis 22 Uhr zahlen Sie mit Parkschein oder HANDYPARKEN und parken höchstens 2 Stunden; mit Parkpickerl für den Bezirk parken Sie gratis. Geschäftsstraßen haben eigene Zeiten, Ladezonen und Anrainerparkplätze eigene Schilder.',
      afterpass: 'Anrainerparkplätze (auf der Zusatztafel „Anwohnerparken“): Halte- und Parkverbot für jedes Auto ohne Parkpickerl für den Bezirk, den die Tafel nennt. Das Schild vor Ort gilt.',
      dataNotes: 'Jede Regel stammt aus den offenen Daten der Stadt Wien (data.wien.gv.at). Eine Straßenseite wird gezeichnet, wo die Mehrzweckkarte der Stadt entlang von mindestens 40 % Parkflächen zeigt (unter 60 % nur entlang dieser Flächen), mit den Zeiten der Kurzparkzone oder ihren eigenen: Geschäftsstraße, Ladezone, Anrainerparkplatz. Eine Straße, die die Karte leer lässt, fehlt in den Daten und ist nicht gratis.',
      alerts: 'Benachrichtigungen und Kalendererinnerungen richten sich nach der Wiener Zeit und kommen, bevor die Zeiten einer Ladezone beginnen. Für gebührenpflichtige Straßenseiten gibt es keine Benachrichtigungen: Der Park-Timer erinnert Sie, bevor Ihr Parkschein abläuft.',
      holidays: 'Die Kurzparkzone und die Zeiten der Geschäftsstraßen gelten nur werktags, an den 13 gesetzlichen Feiertagen also nicht. Die meisten Ladezonen auch nicht; die für jeden Tag beschilderten gelten auch an Feiertagen.',
      tagline: 'die Kurzparkzone, Geschäftsstraßen, Ladezonen und Anrainerparkplätze',
      share: 'Parkregeln in Wien, Abschnitt für Abschnitt: die Kurzparkzone, Geschäftsstraßen, Ladezonen und Anrainerparkplätze.',
      built: ' Mit den offenen Daten der Stadt Wien.',
      credit: `${CREDIT} (CC BY 4.0)`,
      fineNote: 'Ohne gültigen Parkschein oder länger als erlaubt: eine Organstrafverfügung (Strafzettel) über € 50, binnen 14 Tagen zu zahlen. Unbezahlt folgt per Post eine Anonymverfügung oder eine Strafverfügung mit höherem Betrag. Ein Auto in einer Ladezone kann in ihren Zeiten abgeschleppt werden',
      paidNote: 'Bezahlen mit Parkschein oder HANDYPARKEN: 15 Minuten gratis, dann € 1,70 pro halbe Stunde',
      paidAfterpass: 'Kurzparkzone: Parkschein oder HANDYPARKEN in ihren Zeiten, bis zur Höchstparkdauer; was ein Parkpickerl hier erlaubt, steht oben (welches Auto eines hat, weiß CURB nicht). Ohne gültigen Parkschein: Organstrafverfügung über € 50.',
      mixedAfterpass: 'Ladezone: Halte- und Parkverbot in ihren Zeiten, ausgenommen Ladetätigkeit (mit Lastfahrzeugen, wo das Schild es sagt). Ein Auto dort bekommt eine Organstrafverfügung und kann abgeschleppt werden.',
      loadingAfterpass: 'Ladezone: Halte- und Parkverbot in ihren Zeiten, ausgenommen Ladetätigkeit (mit Lastfahrzeugen, wo das Schild es sagt). Ein Auto dort bekommt eine Organstrafverfügung und kann abgeschleppt werden.',
      source: 'den offenen Daten der Stadt Wien',
      // the menu's link to the data, its first letter up (scripts/cities/city-page.mjs)
      phrases: [['The City of Vienna\'s open data', 'Offene Daten der Stadt Wien']],
      faq: [['Was zeigt CURB in Wien?', 'Die Kurzparkzone an jeder Straßenseite, an der die Mehrzweckkarte der Stadt Parkflächen zeigt (etwa zwei Fünftel der Zone, in den inneren Bezirken mehr), die eigenen Zeiten der Geschäftsstraßen, Ladezonen und Anrainerparkplätze, alles aus den offenen Daten der Stadt. Behindertenparkplätze, Taxi- und Carsharing-Plätze fehlen, ebenso Straßenseiten ohne Parkflächen auf der Karte: Dort gelten die Schilder. Eine leere Straße ist nicht gratis.']],
      zones: zonesDe,
      pages,
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
