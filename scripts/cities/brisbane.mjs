#!/usr/bin/env node
// Brisbane (Queensland, Australia) for CURB, public since 2026-12-15 (research in docs/multi-city/brisbane.md), CURB's
// first city in Australia, in Australian English (lib/i18n-gb.js, 'en-AU'). Builds data/brisbane/ from Brisbane City Council's
// open data (data.brisbane.qld.gov.au, Opendatasoft, CC BY 4.0, "© Brisbane City Council"):
//
//   1. Parking — Clearways: 648 lines drawn along the kerb they hold (one per kerb, not the centreline), each with its
//      operational_time as the sign reads ("7AM-9AM 4PM-7PM MON-FRI", "AT ALL TIMES"). Clearways are tow away zones.
//   2. Parking — Line locations: the no stopping yellow edge lines (parkingrestrictiontype "No Stopping", 34,295 lines with their
//      street), no stopping at any time.
//   3. Meter locations: 943 meter zones (points) with their street, days, hours, weekday and after hours rates, longest stay, tariff
//      zone and any other rule on the kerb ("CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY").
//   4. OpenStreetMap (ODbL) for the street centrelines: a block is an OSM road cut at every junction. Each line is cut into 5 m
//      pieces, each piece put on the nearest block (of its street, where the data names one) on the side it lies; each meter
//      zone on the nearest block of its street. data/brisbane/segments.json is a derived database of OpenStreetMap (its _meta).
//
// The rules (docs/multi-city/brisbane.md): Queensland's Road Rules (Transport Operations (Road Use Management—Road Rules)
// Regulation 2009) s 318(3): a sign that names days of the week has no effect on a public holiday unless it says so; one with no
// days applies every day. Brisbane's pages: a clearway with no times applies 24 hours; yellow lines are no stopping at any time;
// meters by zone, 15 minutes free in most. A kerb is drawn where its rule runs along 25 m or more (a corner's 10 m of yellow
// line, the road rule's own, is left out); a block is cut where its kerbs' rules begin and end (Lisbon's pieces).
//
// Run: node scripts/cities/brisbane.mjs [--refresh]   (inputs cached in private/cache/brisbane/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, easter, projector, lenOf, compass, blocksOf, piecesOf, cacheIn, fetchRetry, OVERPASS } from './france.mjs';
import { spansOf, cutsOf, sliceLine, crossNames } from './lisbon.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/brisbane/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/brisbane/';
const log = (...a) => console.error('[brisbane]', ...a);
const cached = cacheIn(CACHE, log);

const PORTAL = 'https://data.brisbane.qld.gov.au/';
const API = PORTAL + 'api/explore/v2.1/catalog/datasets/';
export const SOURCES = {
  clearways: { id: 'parking-clearways', file: 'parking-clearways.geojson', page: PORTAL + 'explore/dataset/parking-clearways/' },
  lines: { id: 'parking-line-locations', file: 'parking-line-locations.geojson', page: PORTAL + 'explore/dataset/parking-line-locations/' },
  meters: { id: 'brisbane-parking-meters', file: 'brisbane-parking-meters.geojson', page: PORTAL + 'explore/dataset/brisbane-parking-meters/' },
  signs: { id: 'parking-sign-locations', file: 'parking-sign-locations.geojson', page: PORTAL + 'explore/dataset/parking-sign-locations/' },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
// the Council's and Queensland's pages behind the rules (read 15 December 2026)
export const PAGES = {
  signs: 'https://www.brisbane.qld.gov.au/transport-and-parking/parking/street-parking-rules-and-signs',
  meters: 'https://www.brisbane.qld.gov.au/transport-and-parking/parking/parking-meters-and-fees',
  fines: 'https://www.brisbane.qld.gov.au/transport-and-parking/parking/parking-tickets-and-fines',
  towed: 'https://www.brisbane.qld.gov.au/transport-and-parking/parking/towed-and-seized-vehicles',
  roadRules: 'https://www.legislation.qld.gov.au/view/whole/html/inforce/2026-12-11/sl-2009-0194',
  holidays: 'https://www.qld.gov.au/recreation/travel/holidays/public',
  license: 'https://creativecommons.org/licenses/by/4.0/',
};
// TMR's QLDTraffic road events (special events, closures, notices that mention parking), read live by the page through CURB's
// function (lib/qld-events.js, api/qld-events.js, the SF tow line's place), never by a build: Brisbane's and the Gold Coast's
// city.json `suspensions`, and the source with the credit TMR asked for (17 Dec 2026), the licence linked
export const QLD_EVENTS = { page: 'https://qldtraffic.qld.gov.au/', license: 'CC BY 4.0', script: 'qld-events' };
export const QLD_EVENTS_SOURCE = { name: 'QLDTraffic road events: special events, closures and parking notices (Department of Transport and Main Roads), read live by the page',
  url: QLD_EVENTS.page, license: 'QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
// the four tiles Overpass is asked for (south, west, north, east), over the Council's lines
const TILES = ['-27.665,152.80,-27.47,153.00', '-27.665,153.00,-27.47,153.20', '-27.47,152.80,-27.28,153.00', '-27.47,153.00,-27.28,153.20'];
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
const tileQuery = (box) => `[out:json][timeout:600];(way["highway"~"^(${ROADS})$"](${box});way["highway"="service"]["name"](${box}););out body geom;`;

// ---------- the sign's days and hours ------------------------------------------------------------------------------------------

const DAY = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0 };
const ORDER = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
/** The Council's free text, made regular: "M-F" → "MON-FRI", "MON TO SUN" → "MON-SUN", "12noon" → "12PM", "2.30PM" → "2:30PM". */
export function normText(s) {
  return ws(s).toUpperCase().replace(/\bM\s*-\s*F(RI)?\b/g, 'MON-FRI').replace(/\bM\s*-\s*(SAT|SUN)\b/g, 'MON-$1').replace(/\bS\s*-\s*S\b/g, 'SAT-SUN')
    .replace(/\b(MON|TUE|WED|THU|FRI|SAT|SUN)\s*(?:-|TO)\s*(MON|TUE|WED|THU|FRI|SAT|SUN)\b/g, '$1-$2')
    .replace(/\b(?:12\s*)?NOON\b/g, '12PM').replace(/\bMIDNIGHT\b/g, '12AM').replace(/(\d)\.(\d\d)/g, '$1:$2')
    .replace(/\(\s*/g, '(').replace(/\s*\)/g, ')');
}
const hourOf = (h, m, ap) => { let x = +h % 12 + (ap === 'PM' ? 12 : 0); if (ap === 'AM' && +h === 12) x = 0; return x + (+m || 0) / 60; };
const TIME = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*(?:-|TO)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/y;
const DAYS = /\(?(7 DAYS|DAILY|(?:MON|TUE|WED|THU|FRI|SAT|SUN)-(?:MON|TUE|WED|THU|FRI|SAT|SUN)|(?:MON|TUE|WED|THU|FRI|SAT|SUN)(?:\s*(?:,|&)\s*(?:MON|TUE|WED|THU|FRI|SAT|SUN))*)\)?/y;
/** "MON-FRI" → [1..5], "SAT,SUN" → [6, 0], "DAILY" / "7 DAYS" → every day. */
function daysOf(t) {
  if (t === 'DAILY' || t === '7 DAYS') return ALL;
  const m = /^(\w{3})-(\w{3})$/.exec(t);
  if (m) { const a = ORDER.indexOf(m[1]), b = ORDER.indexOf(m[2]); return b < a ? null : ORDER.slice(a, b + 1).map((d) => DAY[d]); }
  return t.split(/\s*[,&]\s*/).map((d) => DAY[d]);
}
/**
 * A sign's days and hours as the Council types them ("7AM-9AM  4PM-7PM MON-FRI", "7-9AM, 4-7PM MON-SAT", "9AM-6PM M-F, 7AM-NOON
 * SAT", "7AM-7PM,7PM-10PM(MON-FRI),7AM-7PM(SAT,SUN)") → { windows: [{ days, from, to, named }] } or null when unread. Each run of
 * times takes the days written after it; times with no days after them take `dflt` (a meter's operational_day), else every day.
 * `named`: the window's days were written as days of the week, so a public holiday stops it (Road Rules s 318(3)); "DAILY",
 * "7 DAYS" or no days at all don't. A window crossing midnight, or windows that overlap on a day, are unread.
 */
export function hoursOf(text, dflt = null) {
  const s = normText(text).replace(/\b(C|CLEARWAY|C\/WAY)\b|\bTOW ?AWAY\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const windows = [];
  let pending = [], i = 0, sawDays = false;
  const take = (days, named) => { for (const w of pending) windows.push({ ...w, days, named }); pending = []; };
  while (i < s.length) {
    if (/[\s,&]/.test(s[i])) { i++; continue; }
    TIME.lastIndex = i; let m = TIME.exec(s);
    if (m) {
      let to = hourOf(m[4], m[5], m[6]), from = hourOf(m[1], m[2], m[3] || m[6]);
      if (!m[3] && from >= to && m[6] === 'PM') from = hourOf(m[1], m[2], 'AM');   // "10-2PM"
      if (to === 0) to = 24;
      if (!(from < to)) return null;
      pending.push({ from, to }); i = TIME.lastIndex; continue;
    }
    DAYS.lastIndex = i; m = DAYS.exec(s);
    if (m && pending.length) {
      const d = daysOf(m[1]); if (!d || d.includes(undefined)) return null;
      take(d, m[1] !== 'DAILY' && m[1] !== '7 DAYS'); sawDays = true; i = DAYS.lastIndex; continue;
    }
    return null;   // a word this parser doesn't read ("SCHOOL DAYS", "EVENT", a truncated day)
  }
  if (pending.length) { if (dflt) take(daysOf(dflt), dflt !== '7 DAYS'); else if (!sawDays) take(ALL, false); else return null; }
  if (!windows.length) return null;
  for (const d of ALL) {
    const ws_ = windows.filter((w) => w.days.includes(d)).sort((a, b) => a.from - b.from);
    for (let k = 1; k < ws_.length; k++) if (ws_[k].from < ws_[k - 1].to) return null;
  }
  return { windows };
}
/** A clearway sign's days and times as the sign register types them (":7am-9am ,MON-FRI:4pm-7pm", "MON-FRI:7am-9am", "AT ALL
 *  TIMES:-") → the Clearways layer's way of writing them ("7am-9am 4pm-7pm MON-FRI", "AT ALL TIMES"), or '' (none, "ALL OTHER TIMES"). */
export function signTimes(t) {
  const s = ws(t).replace(/\bnull\b/gi, '');   // ("null:7 AM-9 AM": a day left blank)
  if (/AT ALL TIMES/i.test(s)) return 'AT ALL TIMES';
  if (/^[\s:,-]*$/.test(s) || /OTHER TIMES|EVENT|SCHOOL/i.test(s)) return '';
  return s.split(',').map((x) => { const m = /^([^:]*):(.*)$/.exec(x.trim()); return m ? `${m[2]} ${m[1]}` : x; }).join(' ').replace(/\s+/g, ' ').trim();
}
/** A rule's signature, to compare a line's with its signs': "ALWAYS", or each window's days and hours ("12345 7-9|12345 16-19"). */
export const ruleSig = (c) => (!c ? null : c.always ? 'ALWAYS' : c.windows.map((w) => w.days.join('') + ' ' + w.from + '-' + w.to + (w.named ? '' : 'h')).sort().join('|'));
export const SIGN_M = 12;   // a clearway sign this close to a clearway line is one of its signs
/** A clearway's operational_time → { always: true }, { windows } or null (no times in the data: left out, never guessed). */
export function clearwayOf(time) {
  const t = normText(time);
  if (/\bAT ALL\s+TIMES\b/.test(t)) return { always: true };
  if (!t || t === 'NULL' || /NO TIME DATA/.test(t)) return null;
  return hoursOf(t);
}

// ---------- the rule tuples (docs/multi-city/city-build.md) ---------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, TOW: 2, NO_PARKING: 32, NO_STOPPING: 64, PAID: 128 };
const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
/** A no stopping side, at any time (a yellow line, a clearway "AT ALL TIMES"): seven all-day rules that run on holidays too, tow
 *  away (flag 1 | 2 | 32 | 64: lib/city.js's 'nostop' kind, "No stopping at any time"). */
export const noStopRules = () => ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING | FLAG.NO_STOPPING]);
/** A clearway in its hours: a no parking window that tows (flag 2 | 32), stopped by a public holiday when the sign names its days.
 *  A sign naming every day ("MON-SUN") runs on holidays too, as "DAILY" does (owner pick 2026-12-15: the safer reading over s 318(3)
 *  read literally, as a wrong "free" costs a tow; clearways only, every other sign keeps s 318(3)). */
export const clearwayRules = ({ windows }) => windows.flatMap((w) => w.days.map((d) => [d, hh(w.from), hh(w.to), 31, 0,
  FLAG.TOW | FLAG.NO_PARKING | (w.named && w.days.length < 7 ? 0 : FLAG.NOT_SUSPENDED)])).sort((a, b) => (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]));

// ---------- meters --------------------------------------------------------------------------------------------------------------

const money = (v) => '$' + Number(v).toFixed(2);
/** A meter zone → { windows: [{ days, from, to, rate }], max, zone, key fields } or { why } when left out. A window on a weekday
 *  before 7 PM is charged the weekday rate, an evening or weekend one the after hours rate (each falling back on the other where
 *  the zone gives one only); every paid hour names its days, so a public holiday stops it (Road Rules s 318(3)). */
export function meterOf(p) {
  const restr = normText(p.restrictions);
  if (restr === 'M/C PARKING ONLY') return { why: 'motorcycles only' };
  const h = hoursOf(p.operational_time, normText(p.operational_day) || 'MON-FRI');
  if (!h) return { why: `hours "${ws(p.operational_time)}"` };
  const max = +ws(p.max_stay_hrs);
  if (!(max > 0)) return { why: `longest stay "${ws(p.max_stay_hrs)}"` };
  const wk = p.tar_rate_weekday != null ? +p.tar_rate_weekday : null, ah = p.tar_rate_ah_we != null ? +p.tar_rate_ah_we : null;
  const windows = h.windows.map((w) => {
    const weekday = w.days.every((d) => d >= 1 && d <= 5) && w.from < 18;
    const rate = weekday ? wk ?? ah : ah ?? wk;
    return { ...w, rate, weekday };
  });
  const zone = ws(p.tar_zone), z = /^Zone (\d)/.exec(zone), free = /15 min free/.test(zone);
  const app = /MOBILE APP/i.test(ws(p.category));
  const caps = ws(p.max_cap_chg).split('/').map((x) => (x && +x > 0 ? +x : null));
  const other = !restr || /^(NONE|NULL|NIL)$/.test(restr) ? '' : restr;
  return { windows, max: max * 60, zone: z ? +z[1] : 0, free, app, capWeekday: caps[0] ?? null, capWeekend: caps[1] ?? caps[0] ?? null, other };
}
/** The paid card's entry for one of a zone's windows: its rate an hour, the longest stay, and the zone's line. */
export function paidEntry(m, w) {
  const cap = w.weekday ? m.capWeekday : m.capWeekend;
  const zone = [m.zone ? `Zone ${m.zone}` : '', m.free ? 'first 15 minutes free' : '', cap ? `capped at ${money(cap)} a day` : '', m.app ? 'pay by app only' : '']
    .filter(Boolean).join(' · ');
  return { ...(w.rate ? { rate: money(w.rate) } : {}), max: m.max, ...(zone ? { zone: zone[0].toUpperCase() + zone.slice(1) } : {}) };
}
export const paidKey = (e) => [e.rate || 'x', e.max, e.zone || ''].join('|');
// a span of hours [from, to] less the windows `cut` ({ from, to }) → the pieces left
const less = (span, cut) => cut.reduce((left, c) => left.flatMap(([a, z]) => [[a, Math.min(z, c.from)], [Math.max(a, c.to), z]].filter(([p, q]) => q > p)), [span]);
/** A meter zone's paid rules (flag 128, stopped by holidays), each naming its entry in the file's `paid` table by `keyOf`; with a
 *  clearway's hours `cw` ({ windows }), paid only around them, each day's paid hours less that day's clearway windows. */
export const meterRules = (m, keyOf, cw = null) => m.windows.flatMap((w) => w.days.flatMap((d) => less([w.from, w.to], (cw ? cw.windows : []).filter((c) => c.days.includes(d)))
  .map(([a, z]) => [d, hh(a), hh(z), 31, 0, FLAG.PAID, 0, keyOf(paidEntry(m, w))])))
  .sort((a, b) => (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]));
/** A meter zone's other kerb rule when it is a clearway and nothing else ("CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY", "C/W 7-11AM,2-7PM
 *  MON-SAT TOWAWAY") → its { windows }; else null (a bus, loading, taxi or timed no stopping rule, alone or beside one). */
export const meterClearway = (other) => { const m = /^(?:CLEARWAY|C\/WAY|C\/W)\s+(.+)$/.exec(normText(other)); return m ? hoursOf(m[1]) : null; };

// ---------- street names --------------------------------------------------------------------------------------------------------

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’'.]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
// the street words the Council writes out ("WICKHAM TERRACE") and OSM writes out too, but either may shorten
const TYPE = { ST: 'STREET', RD: 'ROAD', AVE: 'AVENUE', AV: 'AVENUE', DR: 'DRIVE', TCE: 'TERRACE', PDE: 'PARADE', HWY: 'HIGHWAY', LN: 'LANE',
  PL: 'PLACE', CT: 'COURT', CRES: 'CRESCENT', CR: 'CRESCENT', BVD: 'BOULEVARD', BLVD: 'BOULEVARD', CL: 'CLOSE', ESP: 'ESPLANADE', CCT: 'CIRCUIT',
  GR: 'GROVE', SQ: 'SQUARE', MWY: 'MOTORWAY' };
export const nameKey = (s) => plain(s).split(' ').map((w) => TYPE[w] || w).join(' ');

// ---------- each piece on its block side --------------------------------------------------------------------------------------

/** A grid of the blocks' segments, and `near(m, dir, key, opts)`: the block whose line lies nearest the point `m` (metres), within
 *  `maxD` m for one of the street `key`, `maxOther` m for any other, running within acos(cosMin) of `dir` (unit vector) when given;
 *  `only` limits it to some blocks. → { b, d, t (metres along the block from its first node), off (+ left, - right) } or null. */
export function blockIndex(xy, blocks, CELL = 50) {
  const cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy); b.key = nameKey(b.name); b.len = lenOf(p);
    let run = 0;
    for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i], at = run;
      run += Math.hypot(x2 - x1, y2 - y1);
      for (let cx = cell(Math.min(x1, x2)) - 1; cx <= cell(Math.max(x1, x2)) + 1; cx++)
        for (let cy = cell(Math.min(y1, y2)) - 1; cy <= cell(Math.max(y1, y2)) + 1; cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, b, at]);
        }
    }
  }
  function near(m, dir, key, { maxD = 25, maxOther = 10, cosMin = 0.8, only = null } = {}) {
    let best = null;
    for (const [x1, y1, x2, y2, b, at] of grid.get(cell(m[0]) + ',' + cell(m[1])) || []) {
      if (only && !only(b)) continue;
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      if (dir && Math.abs((dx * dir[0] + dy * dir[1]) / Math.sqrt(l2)) < cosMin) continue;
      const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
      const named = !!key && b.key === key;
      if (d > (named ? maxD : maxOther)) continue;
      const score = d + (named ? 0 : 100);
      if (!best || score < best.score) best = { score, b, d, named, t: at + s * Math.sqrt(l2), off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d };
    }
    return best;
  }
  return { near };
}

export const MIN_SPAN = 25;   // a rule is drawn along 25 m of kerb or more: a corner's 10 m of yellow line (the road rule's own) is not
export const WHOLE = 0.8;     // a rule along this much of its kerb (the block less 20 m of corners) is drawn along all of it
export const SNAP = 10;       // a stretch ending within 10 m of the block's end runs to it (the corner)
export const ON_AXIS = 1.5;   // a piece this close to the centreline has no side (a clearway's, drawn 7 to 16 m out: 3 m)
/** Where a side's rule of one use is drawn: its stretches joined across gaps of 10 m (a driveway), kept where 25 m or longer,
 *  snapped to the block's ends within 10 m; all the block when they cover WHOLE of its kerb. */
export function useSpans(stretches, len) {
  const kept = spansOf(stretches, len).filter(([a, b]) => b - a >= MIN_SPAN).map(([a, b]) => [a < SNAP ? 0 : a, len - b < SNAP ? len : b]);
  const own = kept.reduce((t, [a, b]) => t + b - a, 0);
  return own && own >= WHOLE * Math.max(len - 20, len / 2) ? [[0, len]] : kept;
}
// a stricter rule wins where two meet on a kerb: no stopping at any time, then a clearway's hours, then a meter; a meter under a
// clearway (paid, then clearway) holds the clearway's hours too
export const RANK = { nostop: 3, paidcw: 2.5, clearway: 2, paid: 1 };

// ---------- Queensland's public holidays (qld.gov.au) -------------------------------------------------------------------------

const pad = (n) => String(n).padStart(2, '0');
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dowOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const nthWeekday = (y, mo, dow, n) => { const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(); return `${y}-${pad(mo)}-${pad(1 + ((dow - first + 7) % 7) + 7 * (n - 1))}`; };
/** Queensland's public holidays in Brisbane, as qld.gov.au lists them (the Holidays Act 1983): Easter's four days, Labour Day (the
 *  first Monday in May), the King's Birthday (the first Monday in October), the Royal Queensland Show (the Ekka: Brisbane only, the
 *  Wednesday of the show, given here: 12 August 2026, 11 August 2027), Christmas and Boxing Day with the Monday or Tuesday after a
 *  weekend one, New Year's and Australia Day on the Monday after a weekend, Anzac Day on the Monday after a Sunday one. Christmas
 *  Eve's part day holiday (6 PM to midnight) is left out: a date stops a whole day's rules, and its morning's aren't stopped. */
export function holidaysOf(years, ekka = { 2026: '2026-08-12', 2027: '2027-08-11' }) {
  const out = {};
  for (const y of years) {
    const [mo, da] = easter(y), e = `${y}-${pad(mo)}-${pad(da)}`;
    const monday = (iso) => (dowOf(iso) === 6 ? shift(iso, 2) : dowOf(iso) === 0 ? shift(iso, 1) : iso);
    Object.assign(out, {
      [monday(`${y}-01-01`)]: 'New Year\'s Day', [monday(`${y}-01-26`)]: 'Australia Day', [shift(e, -2)]: 'Good Friday',
      [shift(e, -1)]: 'The day after Good Friday', [e]: 'Easter Sunday', [shift(e, 1)]: 'Easter Monday',
      [dowOf(`${y}-04-25`) === 0 ? shift(`${y}-04-25`, 1) : `${y}-04-25`]: 'Anzac Day',
      [nthWeekday(y, 5, 1, 1)]: 'Labour Day', [nthWeekday(y, 10, 1, 1)]: 'King\'s Birthday',
      [`${y}-12-25`]: 'Christmas Day', [`${y}-12-26`]: 'Boxing Day',
    });
    if (ekka[y]) out[ekka[y]] = 'Royal Queensland Show (Ekka)';
    const xmas = dowOf(`${y}-12-25`);   // a weekend Christmas or Boxing Day takes the next weekday(s) too
    if (xmas === 6) { out[`${y}-12-27`] = 'Christmas Day (additional day)'; out[`${y}-12-28`] = 'Boxing Day (additional day)'; }
    if (xmas === 5) out[`${y}-12-28`] = 'Boxing Day (additional day)';
    if (xmas === 0) out[`${y}-12-27`] = 'Christmas Day (additional day)';
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(-27.47, 153.02);   // metres around the Brisbane CBD
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const title = (s) => ws(s).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bMc([a-z])/g, (_, c) => 'Mc' + c.toUpperCase());

async function overpassTile(box) {
  for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: tileQuery(box) }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no ways`);
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  throw new Error('no Overpass instance answered for ' + box);
}
const geojson = (src, refresh) => cached(src.file, async () => (await fetchRetry(API + src.id + '/exports/geojson', {}, { log })).text(), refresh);
const linesOf = (g) => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

async function main() {
  const refresh = process.argv.includes('--refresh');
  const clearways = JSON.parse(await geojson(SOURCES.clearways, refresh)).features;
  const lineFs = JSON.parse(await geojson(SOURCES.lines, refresh)).features;
  const meterFs = JSON.parse(await geojson(SOURCES.meters, refresh)).features;
  const signFs = JSON.parse(await geojson(SOURCES.signs, refresh)).features;
  const ways = [];
  for (let i = 0; i < TILES.length; i++) ways.push(...JSON.parse(await cached(`osm-tile${i + 1}.json`, () => overpassTile(TILES[i]), refresh)).elements);
  if (clearways.length < 500 || !('operational_time' in clearways[0].properties)) throw new Error(`clearways: ${clearways.length} lines, or operational_time is missing (the dataset changed)`);
  if (lineFs.length < 40000 || !['parkingrestrictiontype', 'street', 'suburb', 'markingcolour'].every((k) => k in lineFs[0].properties)) throw new Error(`line locations: ${lineFs.length}, or a field is missing (the dataset changed)`);
  if (meterFs.length < 800 || !['operational_day', 'operational_time', 'tar_rate_weekday', 'max_stay_hrs', 'restrictions', 'street'].every((k) => k in meterFs[0].properties)) throw new Error(`meters: ${meterFs.length}, or a field is missing (the dataset changed)`);
  const seen = new Set(), uniq = ways.filter((w) => !seen.has(w.id) && seen.add(w.id));
  log(`${clearways.length} clearways, ${lineFs.length} lines, ${meterFs.length} meter zones, ${uniq.length} OSM ways`);

  const blocks = blocksOf(uniq), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));
  const ARTERIAL = /^(trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link)$/;

  // each side's stretches by use and rule, its suburbs and the Council's street names
  const bySide = new Map();
  const sideOf = (id, lr) => { const k = id + '|' + lr; if (!bySide.has(k)) bySide.set(k, { uses: {}, hood: {}, street: {}, meters: [] }); return bySide.get(k); };
  const add = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  /** A line's 5 m pieces on their blocks: → the metres placed. */
  // (`ruleAt(m)`: the piece's [use, rule key], by where it lies)
  function place(coords, key, ruleAt, opts, hood, street, axis = ON_AXIS) {
    let got = 0;
    for (const p of piecesOf(xy, coords, 5)) {
      const a = xy(p.from), z = xy(p.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], l = Math.hypot(z[0] - a[0], z[1] - a[1]);
      const hit = index.near(m, l ? [(z[0] - a[0]) / l, (z[1] - a[1]) / l] : null, key, opts);
      if (!hit || Math.abs(hit.off) < axis) continue;
      const [use, ruleKey] = ruleAt(m);
      if (!use) continue;
      const s = sideOf(hit.b.id, hit.off > 0 ? 'L' : 'R');
      ((s.uses[use] ||= {})[ruleKey] ||= []).push([hit.t - p.len / 2, hit.t + p.len / 2]);
      if (hood) add(s.hood, hood, p.len);
      if (street) add(s.street, street, p.len);
      got += p.len;
    }
    return got;
  }

  // 1. clearways: each line's hours from its own signs in the Council's sign register (the clearway signs within 12 m of it), its
  // nearest sign's for each piece (the Clearways layer's operational_time disagrees with its signs on about one line in five:
  // Merivale Street's "7AM-9AM 4PM-7PM" signed "AT ALL TIMES", Newnham Road's morning signed 3:30 to 6:30 PM, Street View agreeing
  // with the signs); a line with no sign keeps its own hours. Then, with no street name in the data, on the nearest arterial (else
  // any street) within 20 m
  const cwSigns = signFs.filter((f) => f.geometry && ws(f.properties.signcategory) === 'Clearway' && ws(f.properties.parkingrestrictiontype) !== 'End C')
    // (a sign typed "All Times" with its times left blank reads at all times, as a clearway sign with no times does)
    .map((f) => ({ m: xy(f.geometry.coordinates), c: clearwayOf(/All Times/i.test(ws(f.properties.parkingrestrictiontype)) ? 'AT ALL TIMES' : signTimes(f.properties.parkingrestrictiondaysandtimes)) }));
  const signGrid = new Map(), gk = (x, y) => Math.floor(x / 50) + ',' + Math.floor(y / 50);
  for (const sg of cwSigns) { const k = gk(...sg.m); if (!signGrid.has(k)) signGrid.set(k, []); signGrid.get(k).push(sg); }
  const signsOf = (f) => {
    const found = new Set();
    for (const l of linesOf(f.geometry)) {
      const P = l.map(xy), at = [P[0], ...piecesOf(xy, l, 25).map((q) => xy(q.to))];   // every 25 m along it, not only its vertices
      for (const p of at) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const sg of signGrid.get(gk(p[0] + 50 * i, p[1] + 50 * j)) || []) {
        if (found.has(sg)) continue;
        for (let k = 1; k < P.length; k++) {
          const [x1, y1] = P[k - 1], [x2, y2] = P[k], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; if (!l2) continue;
          const t = Math.max(0, Math.min(1, ((sg.m[0] - x1) * dx + (sg.m[1] - y1) * dy) / l2));
          if (Math.hypot(sg.m[0] - x1 - t * dx, sg.m[1] - y1 - t * dy) < SIGN_M) { found.add(sg); break; }
        }
      }
    }
    return [...found];
  };
  const cwWhy = [], cwRules = new Map(), cwHours = new Map(), cwCheck = { lines: { agree: 0, corrected: 0, unsigned: 0 }, metres: {}, examples: [] };
  const useOf = (c) => { const key = c.always ? 'clearway, at all times' : ruleSig(c); if (!c.always) { cwRules.set(key, clearwayRules(c)); cwHours.set(key, c); } return [c.always ? 'nostop' : 'clearway', key]; };
  let cwPlaced = 0, cwLen = 0;
  for (const f of clearways) {
    const own = clearwayOf(f.properties.operational_time), cat = ws(f.properties.category);
    const len = linesOf(f.geometry).reduce((t, l) => t + lenOf(l.map(xy)), 0); cwLen += len;
    if (cat !== 'Clearway') { cwWhy.push(`category "${cat}"`); continue; }
    const signs = signsOf(f).filter((sg) => sg.c);
    // each piece of a line with signs takes its nearest sign's hours (a sign holds until the next one: Merivale Street's peak hours
    // end at an "End C" and its "AT ALL TIMES" begins); a line with none keeps its own
    if (!own && !signs.length) { cwWhy.push(`no hours read from "${ws(f.properties.operational_time)}"`); continue; }
    let differs = false;
    const ruleAt = (m) => {
      let best = null;
      for (const sg of signs) { const d = Math.hypot(sg.m[0] - m[0], sg.m[1] - m[1]); if (!best || d < best.d) best = { d, c: sg.c }; }
      const c = best ? best.c : own, src = !best ? 'the line\'s own hours (no sign)' : ruleSig(best.c) === ruleSig(own) ? 'signed, as the line' : 'signed, other hours than the line';
      if (!c) return [null, null];
      if (best && ruleSig(best.c) !== ruleSig(own)) differs = true;
      cwCheck.metres[src] = (cwCheck.metres[src] || 0) + 5;
      return useOf(c);
    };
    let got = 0;
    for (const l of linesOf(f.geometry)) {
      got += place(l, '', ruleAt, { maxOther: 20, only: (b) => ARTERIAL.test(b.highway) }, '', '', 3) || place(l, '', ruleAt, { maxOther: 20 }, '', '', 3);
    }
    cwPlaced += got;
    cwCheck.lines[!signs.length ? 'unsigned' : differs ? 'corrected' : 'agree']++;
    if (differs && cwCheck.examples.length < 25) cwCheck.examples.push(`#${f.properties.objectid} "${ws(f.properties.operational_time)}" → its signs: ${[...new Set(signs.map((sg) => ruleSig(sg.c)))].join(' ; ')}`);
  }
  log(`clearways: ${Math.round(cwPlaced)} of ${Math.round(cwLen)} m placed; ${cwWhy.length} left out; against their signs: ${JSON.stringify(cwCheck.lines)}, metres ${JSON.stringify(cwCheck.metres)}`);

  // 2. the no stopping yellow lines, on their own street
  let ysLen = 0, ysPlaced = 0, ysCount = 0;
  for (const f of lineFs) {
    const p = f.properties;
    if (ws(p.parkingrestrictiontype) !== 'No Stopping' || ws(p.markingcolour) !== 'Yellow' || ws(p.assetlifecycle) !== 'In Service') continue;
    ysCount++;
    for (const l of linesOf(f.geometry)) {
      ysLen += lenOf(l.map(xy));
      ysPlaced += place(l, nameKey(p.street), () => ['nostop', 'yellow line'], { maxD: 25, maxOther: 8 }, title(p.suburb), title(p.street));
    }
  }
  log(`yellow lines: ${ysCount} lines, ${Math.round(ysPlaced)} of ${Math.round(ysLen)} m placed`);

  // 3. meter zones: each on the nearest block of its street within 30 m, on the side the point lies
  const meterWhy = [], paid = {}, paidKeys = new Map();
  const keyOf = (e) => { const k = paidKey(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'm' + (paidKeys.size + 1)); paid['m' + paidKeys.size] = e; } return paidKeys.get(k); };
  let metersPlaced = 0;
  for (const f of meterFs) {
    const p = f.properties, m = meterOf(p);
    if (m.why) { meterWhy.push(m.why); continue; }
    const pt = xy(f.geometry.coordinates), hit = index.near(pt, null, nameKey(p.street), { maxD: 30, maxOther: 0 });
    if (!hit || Math.abs(hit.off) < ON_AXIS) { meterWhy.push('not placed on its street'); continue; }
    const s = sideOf(hit.b.id, hit.off > 0 ? 'L' : 'R');
    s.meters.push({ m, bays: +p.veh_bays || 0, t: hit.t, no: ws(p.meter_no), rules: meterRules(m, keyOf) });
    add(s.hood, title(p.suburb), 5); add(s.street, title(p.street), 5);
    metersPlaced++;
  }
  log(`meters: ${metersPlaced} placed, ${meterWhy.length} left out`);

  // 4. each side's rules along its kerb: per use, where it runs (useSpans); a metered side all along it when its zones' bays
  // (6 m each) hold a quarter of its kerb or 30 m. A side whose zones name a clearway on the kerb and nothing else is paid, then
  // clearway (owner pick 2026-12-15; the page's mixed view, scripts/cities/city-page.mjs): paid around the clearway's hours, the
  // clearway in them, its hours its own clearway signs' where the Clearways layer draws one along it, else its meters' record's.
  // A zone naming another rule (a bus or loading zone, timed no stopping, a taxi zone) leaves its side out: such a kerb shows
  // only a clearway the Clearways layer draws there, never the meter
  const sideOut = new Map(), skipped = [], peak = { sides: 0, zones: 0, from: { signs: 0, meters: 0 }, signsAgree: 0, signsDiffer: [], leftOut: { sides: 0, zones: 0 } };
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), entries = [];
    for (const [use, byRule] of Object.entries(s.uses)) {
      for (const [rk, st] of Object.entries(byRule)) {
        const spans = useSpans(st, b.len);
        if (spans.length) entries.push({ use, rk, spans, len: spans.reduce((t, [a, z]) => t + z - a, 0) });
        else skipped.push({ side: k, street: b.name, why: `${use === 'nostop' && rk === 'yellow line' ? 'yellow line' : use} under ${MIN_SPAN} m` });
      }
    }
    if (s.meters.length) {
      const bays = s.meters.reduce((t, x) => t + x.bays, 0), main = s.meters.slice().sort((a, b) => b.bays - a.bays)[0];
      const others = s.meters.filter((x) => x.m.other).sort((a, b) => b.bays - a.bays), cwText = others.map((x) => meterClearway(x.m.other));
      const underCw = others.length > 0 && cwText.every(Boolean);
      if (others.length && !underCw) {
        skipped.push({ side: k, street: b.name, why: 'metered, with a bus, loading, taxi or timed no stopping rule on the kerb' });
        peak.leftOut.sides++; peak.leftOut.zones += others.length;
      } else if (bays * 6 < 30 && bays * 6 < 0.25 * Math.max(b.len - 20, b.len / 2)) skipped.push({ side: k, street: b.name, why: 'a few metered bays on a long block' });
      else if (!underCw) entries.push({ use: 'paid', rk: JSON.stringify(main.rules), spans: [[0, b.len]], len: b.len, rules: main.rules, zones: s.meters.length });
      else {
        // its clearway's hours: the side's own clearway (its signs'), the one along most of it; else its meters' record's
        const own = entries.filter((e) => e.use === 'clearway').sort((x, y) => y.len - x.len)[0], c = own ? cwHours.get(own.rk) : cwText[0];
        const paidRules = meterRules(main.m, keyOf, c);
        if (!paidRules.length) skipped.push({ side: k, street: b.name, why: 'metered only in its clearway\'s hours' });
        else {
          const rules = [...paidRules, ...clearwayRules(c)];
          entries.push({ use: 'paidcw', rk: JSON.stringify(rules), spans: [[0, b.len]], len: b.len, rules, zones: s.meters.length });
          peak.sides++; peak.zones += others.length; peak.from[own ? 'signs' : 'meters']++;
          if (own && ruleSig(c) === ruleSig(cwText[0])) peak.signsAgree++;
          else if (own) peak.signsDiffer.push(`${b.name} (${k}): signs ${ruleSig(c)}, meter "${others[0].m.other}"`);
        }
      }
    }
    // one rule per use: the one along most kerb
    const best = {};
    for (const e of entries) if (!best[e.use] || e.len > best[e.use].len) best[e.use] = e;
    const kept = Object.values(best);
    if (kept.length) sideOut.set(k, { s, kept });
  }

  // 5. blocks out, cut where their sides' rules begin and end: on each piece each side takes its strictest rule covering half of it
  const cross = crossNames(blocks);
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { nostop: 0, clearway: 0, paid: 0, paidcw: 0 }, nostopFrom = { yellow: 0, clearway: 0 }, sideRows = [];
  let cutBlocks = 0, nSides = 0;
  const rulesFor = (e) => (e.use === 'nostop' ? noStopRules() : e.use === 'clearway' ? cwRules.get(e.rk) : e.rules);
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), [a, z] = cross.get(b);
    const hoodLen = {}, streetLen = {};
    for (const [, v] of sides) { for (const [h, n] of Object.entries(v.s.hood)) add(hoodLen, h, n); for (const [h, n] of Object.entries(v.s.street)) add(streetLen, h, n); }
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.kept.flatMap((e) => e.spans)));
    const pieces = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, d: [] }));
    const over = (spans, { p, q }) => spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
    for (const x of pieces) for (const [lr, v] of sides) {
      const e = v.kept.filter((k) => 2 * over(k.spans, x) >= x.q - x.p).sort((m, n) => RANK[n.use] - RANK[m.use])[0];
      if (e) x.d.push([lr, e]);
    }
    // pieces in a row with the same rules on both sides draw as one
    const runs = [];
    for (const x of pieces) {
      const sig = x.d.map(([lr, e]) => lr + e.use + e.rk).join(';'), last = runs[runs.length - 1];
      if (last && last.sig === sig) last.q = x.q; else runs.push({ ...x, sig });
    }
    const drawn = runs.filter((x) => x.d.length);
    if (drawn.length !== 1 || drawn[0].p > 0 || drawn[0].q < b.len) cutBlocks++;
    const base = { s: b.name || title(topOf(streetLen)), l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(topOf(hoodLen) ? { h: topOf(hoodLen) } : {}) };
    let n = 0;
    for (const x of drawn) {
      const whole = drawn.length === 1 && x.p === 0 && x.q === b.len;
      const g = whole ? b.coords : sliceLine(xy, b.coords, x.p, x.q);
      const c = whole ? id : `${id}.${++n}`;
      out.push({ c, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d: x.d.map(([lr, e]) => [lr, compass(xy, b.coords, lr) + ' side', rulesFor(e)]) });
      for (const [lr, e] of x.d) {
        nSides++; counts[e.use]++;
        if (e.use === 'nostop') nostopFrom[e.rk === 'yellow line' ? 'yellow' : 'clearway']++;
        sideRows.push({ c, street: base.s, l: base.l, side: lr, use: e.use, rk: e.rk, m: Math.round(x.q - x.p), mid: g[Math.floor(g.length / 2)] });
      }
    }
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides: ${counts.nostop} no stopping (${nostopFrom.yellow} yellow lines, ${nostopFrom.clearway} clearways at all times), ${counts.clearway} clearway hours, ${counts.paid} metered, ${counts.paidcw} metered then clearway; ${cutBlocks} blocks cut`);

  // the welcome card's neighbourhoods: the suburbs, framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  // (the 24 suburbs with the most kerb drawn: 163 would crowd the card)
  const neighborhoods = Object.entries(byHood).sort(([, p], [, q]) => q.length - p.length).slice(0, 24).sort(([p], [q]) => p.localeCompare(q)).map(([nm, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((p2, q2) => p2 - q2), at = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: nm, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // write
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString(), fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  fs.mkdirSync(OUT, { recursive: true });
  const usedPaid = new Set(out.flatMap((x) => x.d.flatMap(([, , rs]) => rs.map((r) => r[7]).filter(Boolean))));
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.clearways.page, SOURCES.lines.page, SOURCES.meters.page, SOURCES.signs.page, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of Brisbane City Council\'s parking data (data.brisbane.qld.gov.au, CC BY 4.0, © Brisbane City Council); this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); no stopping sides (seven all-day rules, flag 1 | 2 | 32 | 64: a yellow line, a clearway at all times), clearway sides (their hours, flag 2 | 32, 1 more where the sign names no days or every day), metered sides (flag 128, holidays off; the rate named by rule[7] in `paid`), metered sides under a clearway in the peaks (its paid rules around the clearway\'s, then the clearway\'s); a side not listed is not in the data' },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { clearways: fetched(SOURCES.clearways.file), lines: fetched(SOURCES.lines.file), meters: fetched(SOURCES.meters.file), signs: fetched(SOURCES.signs.file), osm: fetched('osm-tile1.json') } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const report = {
    generated, preview: true,
    in: { clearways: clearways.length, clearwayKm: +(cwLen / 1000).toFixed(1), clearwayHours: tally(clearways, (f) => ws(f.properties.operational_time) || 'null'),
      yellowLines: ysCount, yellowKm: +(ysLen / 1000).toFixed(1), meterZones: meterFs.length, meterBays: meterFs.reduce((t, f) => t + (+f.properties.veh_bays || 0), 0),
      meterRestrictions: tally(meterFs, (f) => ws(f.properties.restrictions) || 'null'), osmWays: uniq.length, blocks: blocks.length },
    rules: {
      nostop: 'A yellow edge line ("Yellow lines work the same way as full-time No stopping signs and apply at all times", the Council\'s signs page) and a clearway "AT ALL TIMES": no stopping at any time, holidays too, tow away (seven all-day rules, flag 1 | 2 | 32 | 64)',
      clearway: 'A clearway with hours: no stopping in them, tow away (flag 2 | 32). Queensland Road Rules s 318(3): a sign naming days of the week (MON-FRI, MON-SAT) has no effect on a public holiday, so its rules stop on them; "DAILY", hours with no days and "MON-SUN" run on holidays too (flag 1: owner pick 2026-12-15, a sign for every day read as every day, the safer reading where a wrong "free" costs a tow; clearways only)',
      paidThenClearway: 'A meter zone whose record names a clearway on its kerb and nothing else ("CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY"): its side paid around the clearway\'s hours (flag 128) and the clearway in them (flag 2 | 32), the hours its own clearway signs give where the Clearways layer draws one along the side, else the zone\'s record\'s. A zone naming a bus, loading, taxi or timed no stopping rule leaves its side out',
      paid: 'A meter zone: paid in its hours on its days (flag 128), the weekday rate before 7 PM on weekdays, the after hours rate in the evening and at weekends, its longest stay, zone, 15 free minutes, daily cap and pay by app only in the card. Every meter\'s hours name days, so public holidays stop them (s 318(3); the Council\'s meter page says nothing of holidays: the sign wins)',
      leftOut: { clearways: tally(cwWhy, (x) => x), meters: tally(meterWhy, (x) => x),
        signs: 'The 51,984 parking signs (time limits, permits, loading, bus and taxi zones, no stopping or no parking at set hours) wait on a second pass: a sign is a point, and its rule runs from it along the kerb the way its arrow points to the next sign',
        events: 'Event day rules around Suncorp Stadium (Lang Park), the Gabba, Ballymore and the Tennis Centre (168 signs): no dates in the data',
        areas: 'The 34 traffic and regulated permit parking areas: their area-wide limits are on the boundary signs, not in the data' },
    },
    placement: {
      method: 'Each line cut into 5 m pieces; a clearway piece on the nearest arterial (OSM trunk to tertiary) within 20 m running within 37° of it (else any street), a yellow line piece on the nearest block of its street within 25 m (else any within 8 m); its side by which side of the block\'s line it lies (a piece within 1.5 m of it has none, 3 m for a clearway\'s, drawn 7 to 16 m out). A meter zone on the nearest block of its street within 30 m. A rule is drawn along its stretches joined across 10 m gaps where 25 m or longer, ends within 10 m of a corner run to it, all the block when it covers 80% of its kerb (less 20 m of corners); a metered side all along its block when its bays (6 m each) hold a quarter of it or 30 m. On each piece of a block a side takes its strictest rule (no stopping, then a clearway, then a meter) covering half of it.',
      clearwaySigns: { rule: `a clearway line's hours checked against the Council's clearway signs within ${SIGN_M} m of it (the sign register): each piece of a line with signs takes its nearest sign's hours, a line with none its own; metres placed by where their hours come from`, ...cwCheck },
      clearwayMetres: Math.round(cwPlaced), clearwayOfMetres: Math.round(cwLen), yellowMetres: Math.round(ysPlaced), yellowOfMetres: Math.round(ysLen), metersPlaced,
    },
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why), skippedExamples: skipped.filter((x) => !/under/.test(x.why)).slice(0, 15).map((x) => `${x.street} (${x.side}): ${x.why}`) },
    // metered sides whose zones name a clearway on the kerb: paid, then clearway (their clearway's hours from its signs, else the
    // meters' record; drawn where no stopping at any time doesn't win), and those whose zones name a bus, loading, taxi or timed no
    // stopping rule, left out
    paidThenClearway: { ...peak, signsDiffer: peak.signsDiffer.slice(0, 15), drawn: counts.paidcw },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, nostopFrom, paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length,
      clearwayHours: tally(sideRows.filter((x) => x.use === 'clearway'), (x) => x.rk), suburbs: neighborhoods.length,
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, rule: 'Queensland\'s public holidays in Brisbane (qld.gov.au), the Ekka (Royal Queensland Show, Brisbane only) among them; Christmas Eve\'s 6 PM to midnight part day left out (a date stops the whole day)' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/brisbane/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

export function cityJson({ bounds, neighborhoods = [], fetched }) {
  const read = '2026-12-15';
  return {
    id: 'brisbane', name: 'Brisbane', region: 'Australia', tz: 'Australia/Brisbane',
    center: [-27.4698, 153.0251], zoom: 15, bounds,   // the CBD: meters, clearways and yellow lines
    languages: ['en-AU'],
    neighborhoods,
    holidays: holidaysOf([2026, 2027]), holidaysSource: PAGES.holidays, holidayRule: 'all',
    // the clearway's fine (3 penalty units, from 1 July 2026 $172.70 each, rounded down): the sheet's facts on a clearway side
    fine: '$518', tow: 'yes', fineSource: PAGES.fines,
    // a no stopping side's: 2 units on a yellow line or a no stopping sign, 3 in a clearway at all times (scripts/cities/city-page.mjs)
    kindFines: { nostop: '$345 to $518' },
    fineNote: 'Stopping in a clearway: $518, and the car can be towed (you pay the tow company\'s release fee). Stopping in a no stopping zone or on a yellow line: $345, and it can be towed. Not paying a meter or staying past the time paid: $129. Fines are due within 28 days',
    agency: 'Brisbane City Council', scheduleUrl: PAGES.signs,
    portal: PORTAL, currency: 'AUD',
    kinds: true,   // no stopping and metered sides (lib/city.js, index.html KIND)
    suspensions: QLD_EVENTS,
    sources: [
      { name: 'Parking: Clearways (Brisbane City Council)', url: SOURCES.clearways.page, license: 'CC BY 4.0, © Brisbane City Council', derived: true, fetched: fetched.clearways },
      { name: 'Parking: Line locations, the no stopping yellow lines (Brisbane City Council)', url: SOURCES.lines.page, license: 'CC BY 4.0, © Brisbane City Council', derived: true, fetched: fetched.lines },
      { name: 'Meter locations (Brisbane City Council)', url: SOURCES.meters.page, license: 'CC BY 4.0, © Brisbane City Council', derived: true, fetched: fetched.meters },
      { name: 'Parking: Sign locations, the clearway signs each clearway\'s hours are checked against (Brisbane City Council)', url: SOURCES.signs.page, license: 'CC BY 4.0, © Brisbane City Council', derived: true, fetched: fetched.signs },
      { name: 'OpenStreetMap streets (the blocks the lines are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      QLD_EVENTS_SOURCE,
      { name: 'Street parking rules and signs: clearways, no stopping, yellow lines (Brisbane City Council)', url: PAGES.signs, license: 'Council page', fetched: read },
      { name: 'Parking meters and fees: zones, rates, free 15 minutes (Brisbane City Council)', url: PAGES.meters, license: 'Council page', fetched: read },
      { name: 'Parking tickets and fines: penalty units from 1 July 2026 (Brisbane City Council)', url: PAGES.fines, license: 'Council page', fetched: read },
      { name: 'Towed and seized vehicles (Brisbane City Council)', url: PAGES.towed, license: 'Council page', fetched: read },
      { name: 'Queensland\'s Road Rules (Transport Operations, Road Use Management, Regulation 2009), s 318: signs on public holidays', url: PAGES.roadRules, license: 'Law', fetched: read },
      { name: 'Queensland public holidays, 2026 and 2027 (qld.gov.au)', url: PAGES.holidays, license: 'Queensland Government page', fetched: read },
    ],
    credit: 'Parking data © Brisbane City Council (CC BY 4.0). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.clearways.page,
    paidNote: 'Pay at the meter (cashless, by number plate) or in the CellOPark or PayStay app · check the sign for its hours',
    paidAfterpass: 'Not paying, or staying past the time paid: a $129 fine. On public holidays a sign that names its days doesn\'t apply.',
    // the line of a metered kerb under a clearway in the peaks (paid, then clearway: city-page.mjs's mixed edits), after paidAfterpass
    // in its paid hours
    mixedAfterpass: 'Clearway: no stopping in its hours. A car left there is towed: a $518 fine plus the tow company\'s release fee.',
    // the line under a no stopping side's facts (a yellow line, a clearway at all times)
    noStopAfterpass: 'No stopping at any time, public holidays too: a $345 fine on a yellow line, $518 in a clearway, and the car can be towed (you pay the tow company\'s release fee).',
    words: {
      what: 'parking rules', tagline: 'the clearways, no stopping lines and meters of every street',
      owner: 'Council', source: 'Brisbane City Council\'s open data',
      rule: 'Brisbane\'s main roads are clearways in the peaks, usually 7 to 9am and 4 to 7pm on weekdays: no stopping, and cars are towed. Yellow lines along the kerb mean no stopping at any time. Meters charge in the CBD and the inner suburbs, mostly 7am to 7pm on weekdays, with 15 minutes free.',
      afterpass: 'Clearway: no stopping in its hours. A car left there is towed: a $518 fine plus the tow company\'s release fee. On public holidays a clearway sign that names its days doesn\'t apply, unless they are Mon to Sun.',
      dataNotes: 'The clearways, the yellow no stopping lines and the meter zones come from Brisbane City Council\'s open data (CC BY 4.0). Each clearway and yellow line was put on its side of the OpenStreetMap street it runs along, and drawn where it runs 25 metres or more: the yellow lines at corners are left out. A meter zone colours its side of the block. Left out for now: time limits, loading, bus and taxi zones and permit areas, which are on signs, and event day rules near Suncorp Stadium and the Gabba. A street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Brisbane time. They come before a clearway\'s hours start. No stopping and metered kerbs have none: start the parking timer at a meter, and it pings you before your time runs out.',
      holidays: 'On Queensland\'s public holidays, the Ekka among them, a sign that names its days doesn\'t apply (Road Rules s 318): weekday clearways and meters are off. Yellow lines, clearways with no days and clearways signed Mon to Sun still apply. CURB\'s colours and alerts already know.',
      faq: [
        ['What is a clearway?', 'A stretch of road where you can\'t stop in the hours on its signs, so traffic can use the lane. A car left in a clearway is towed straight away: a $518 fine, and you pay the tow company to get it back. With no times on the sign, it applies at all times.'],
        ['What do yellow lines mean?', 'A continuous yellow line along the kerb means no stopping at any time, for every vehicle. A $345 fine, and the car can be towed.'],
        ['Are meters free on public holidays?', 'Queensland\'s Road Rules (s 318) say a sign that names days of the week doesn\'t apply on a public holiday unless it says so. Brisbane\'s meter signs name their days, so CURB shows them free on public holidays. The sign at the kerb wins.'],
      ],
    },
    // Australian English (lib/i18n-gb.js 'en-AU'): Brisbane's no parking windows are its clearways (flag 2 | 32): the page and the
    // pushes say so (lib/notify-core.js banWord)
    words_au: {
      ban: 'Clearway',
      // (every no parking window here is a clearway: a never side would read "No parking at any time", a whole string the layer
      // words before these)
      phrases: [['No parking', 'Clearway'], ['no parking', 'clearway'], ['NO PARKING', 'CLEARWAY']],
    },
    og: { h1: 'Know where to<br>park in Brisbane', sub: 'Brisbane\'s clearways, no stopping lines and meters, street by street, with alerts.',
      from: 'from Brisbane City Council open data', no: 'CLEARWAY', days: 'MON – FRI', time: '7 <small>AM</small> <span class="to">–</span> 9 <small>AM</small>',
      tow: 'TOW AWAY', plate: 'Park until <em>Wed 7am</em>' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
