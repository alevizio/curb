#!/usr/bin/env node
// Austin, Texas for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/austin.md).
//
// What the City publishes, and what this build reads (data.austintexas.gov, public domain):
//
//   1. Parking Zones (2342-grqa; ArcGIS Parking_Inventory_FME_UPDATE_view, layer 0): 5,602 curb lines in central Austin and
//      its residential permit areas. Each line is one use of a stretch of curb (PARKING_TYPE) with its hours as the sign
//      gives them (HOURS_OF_OPERATION; DAY_HOUR_CONCATENATE is the same as JSON, cut off at 256 characters). A stretch
//      whose use changes with the hour ("Flex": loading by day, paid at night; permit by day, free at night) is several
//      lines sharing one PARKING_ZONE_ID and one geometry. BLOCK_NAME ends with the curb: NC, SC, EC, WC.
//   2. Street Centerline (8hf2-pdmb; ArcGIS TRANSPORTATION_street_segment): the 9-1-1 street segments, with the
//      SEGMENT_ID each parking zone names, address ranges and names. A CURB block is one segment; its SEGMENT_ID is `c`.
//
// Each zone goes on its segment, on the side its line lies (left or right looking along the segment), or, where the line
// lies on the centerline itself, on the side its curb code names. A side takes the rule of most of its curb, hour by hour
// (sideWeek): paid (flag 128), no parking (flag 32, holidays too), free, or never. What CURB can't show (time limits,
// "Other", hours the data leaves out, paid hours next to no parking hours) leaves the side out, never drawn as free.
//
// Run: node scripts/cities/austin.mjs [--refresh]   (inputs cached in private/cache/austin/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, limits, addresses, titleCase, compass, fetchLayer } from './santa-monica.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/austin/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/austin/';
const log = (...a) => console.error('[austin]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const GIS = 'https://services.arcgis.com/0L95CJ0VTaxqcmED/arcgis/rest/services/';
export const SOURCES = {
  zones: { url: GIS + 'Parking_Inventory_FME_UPDATE_view/FeatureServer/0', oid: 'OBJECTID', file: 'zones.json',
    page: 'https://data.austintexas.gov/d/2342-grqa' },
  streets: { url: GIS + 'TRANSPORTATION_street_segment/FeatureServer/0', oid: 'OBJECTID', file: 'streets.json',
    page: 'https://data.austintexas.gov/d/8hf2-pdmb',
    fields: ['OBJECTID', 'SEGMENT_ID', 'FULL_STREET_NAME', 'LEFT_FROM_ADDRESS', 'LEFT_TO_ADDRESS', 'RIGHT_FROM_ADDRESS', 'RIGHT_TO_ADDRESS', 'ROAD_CLASS', 'ONE_WAY'] },
};

// ---------- hours ------------------------------------------------------------------------------------

const DAY = { sun: 0, mon: 1, tu: 2, tue: 2, tues: 2, wed: 3, th: 4, thu: 4, thur: 4, thurs: 4, fr: 5, fri: 5, sat: 6 };
const DAY_RE = '(?:mon|tues|tue|tu|wed|thurs|thur|thu|th|fri|fr|sat|sun)';
const TIME_RE = '(?:\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|mid(?:night)?)?|mid(?:night)?|noon)';
const TOKEN = new RegExp(`(${DAY_RE}(?:\\s*[-,]\\s*${DAY_RE})*)(?![a-z])|(all[\\s-]*day)|(${TIME_RE})\\s*-\\s*(${TIME_RE})`, 'g');

/** "mon-fri" → [1..5], "sat-thur" → [0,1,2,3,4,6] (a range may wrap), "mon,tues,fri" → [1,2,5]; null when unreadable. */
export function parseDays(spec) {
  const out = new Set();
  for (const item of spec.split(',')) {
    const [a, b] = item.split('-').map((s) => DAY[s.trim()]);
    if (a == null) return null;
    if (b == null) { out.add(a); continue; }
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return [...out].sort((x, y) => x - y);
}

// One clock time: { m } minutes after midnight, or { mid } for midnight ("12MID", "MID", "Midnight", "12:00MID"). A start
// with no AM or PM borrows its end's ("4:30-11:30PM"), PM before midnight ("11-12MID"). "12AM" ends a window at midnight.
function clock(t, mer) {
  const s = t.replace(/\s+/g, '');
  if (/^(12(:00)?)?mid(night)?$/.test(s)) return { mid: true };
  if (s === 'noon') return { m: 720 };
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(s);
  if (!m) return null;
  const h = +m[1], mi = m[2] ? +m[2] : 0, ap = m[3] || mer;
  if (h < 1 || h > 12 || mi > 59 || !ap) return null;
  return { m: ((h % 12) + (ap === 'pm' ? 12 : 0)) * 60 + mi, am12: ap === 'am' && h === 12 && !mi };
}

/**
 * The City's hours as written ("Mon-Tue: 8AM-6PM, Wed-Fri: 8AM-Midnight, Sat: 11AM-Midnight", "Mon-Fri: 7:30AM-8:30AM,
 * 3PM-4PM", "Thurs: 7PM-12MID, Fri: MID-4AM & 7PM-12MID", "Mon-Sun: All Day") → { windows: [{ days, from, to }] }, minutes
 * after midnight: `to` is 1440 for a window ending at midnight, and below `from` for one that runs past it ("6PM-8AM": 1080
 * to 480). A window with no days of its own takes the days before it; "All Day" alone is every day. { why } when it can't
 * be read or isn't weekly ("Event Days: 8AM-12MID").
 */
export function parseHours(text) {
  const s = String(text ?? '').toLowerCase().replace(/_/g, '-').trim();
  if (!s) return { why: 'no hours' };
  if (/event/.test(s)) return { why: 'event days only' };
  const windows = [];
  let days = null;
  for (const m of s.matchAll(TOKEN)) {
    if (m[1]) { days = parseDays(m[1].replace(/\s+/g, '')); if (!days) return { why: `days "${m[1]}"` }; continue; }
    const on = days || [0, 1, 2, 3, 4, 5, 6];
    if (m[2]) { windows.push({ days: on, from: 0, to: 1440 }); continue; }
    const endMer = (/(am|pm)\s*$/.exec(m[4]) || [])[1] || (/mid/.test(m[4]) ? 'pm' : null);
    const a = clock(m[3], endMer), b = clock(m[4], null);
    if (!a || !b) return { why: `hours "${m[0].trim()}"` };
    const from = a.mid ? 0 : a.m, to = b.mid || b.am12 ? 1440 : b.m;
    if (from === to) return { why: `empty window "${m[0].trim()}"` };
    windows.push({ days: on, from, to });
  }
  return windows.length ? { windows } : { why: `hours "${String(text).trim()}"` };
}

const minutesOf = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
/** DAY_HOUR_CONCATENATE (lines of JSON: [{"days": ["mon"], "start_time": "08:00", "end_time": "18:00"}]) → windows, or null
 *  when it isn't JSON (the field is cut off at 256 characters). "00:00" and "23:59" as an end are midnight. */
export function parseDayHour(text) {
  let list;
  try { list = JSON.parse(String(text ?? '').trim().replace(/\]\s*[\r\n]+\s*\[/g, ',')); } catch { return null; }
  if (!Array.isArray(list) || !list.length) return null;
  const out = [];
  for (const x of list) {
    const days = (x.days || []).map((d) => DAY[String(d).toLowerCase()]).sort((a, b) => a - b);
    const from = minutesOf(x.start_time), to0 = minutesOf(x.end_time);
    if (!days.length || days.some((d) => d == null) || from == null || to0 == null) return null;
    const to = to0 === 0 || to0 === 1439 ? 1440 : to0;
    if (from === to) return null;
    out.push({ days, from, to });
  }
  return out;
}

// ---------- the week, in quarter hours ----------------------------------------------------------------

export const SLOT = 15, SLOTS = (7 * 1440) / SLOT;   // 672 quarter hours, from Sunday midnight
/** The quarter hours a window covers (a window past midnight runs into the next day, Saturday's into Sunday's). */
export function windowSlots({ days, from, to }) {
  const len = to > from ? to - from : to + 1440 - from, out = [];
  for (const d of days) for (let m = from; m < from + len; m += SLOT) out.push((d * 96 + Math.floor(m / SLOT)) % SLOTS);
  return out;
}

// What each PARKING_TYPE means for a car without a permit, a placard or a commercial plate (the City's words in austin.md):
//   paid: pay at the station or in the Park ATX app; free: parking allowed, no fee; limited: parking up to a time limit (CURB
//   has none yet); no: a car can't be left there at those hours: no parking, a bus stop, residents' permits ("All vehicles
//   parked in RPP-designated areas must display a valid permit"), commercial loading (commercial vehicles, 30 minutes),
//   passenger and customer service zones (5 and 15 minutes, flashers on), valet, police, reserved and accessible spaces,
//   bicycle corrals; other: not said.
export const USE = {
  'Paystation Zone': 'paid', 'Mobile Pay': 'paid', 'Parking Meter Zone': 'paid',
  'Unrestricted Parking': 'free',
  'Time Limited Parking': 'limited',
  'No Parking': 'no', 'Bus Stop': 'no', 'Residential Parking Permit': 'no', 'Commercial Service Zone': 'no',
  'Passenger Loading Zone': 'no', 'Customer Service Zone': 'no', 'Valet Parking Zone': 'no', 'Special Reserved': 'no', 'Reserved': 'no',
  'Police Only': 'no', 'Pedicab Zone': 'no', 'Bicycle Parking Zone': 'no', 'Marked ADA Zone': 'no',
  'Other': 'other',
};
// A quarter hour's state, ranked: where two lines of one zone cover the same hour, the stricter wins.
export const ST = { UNKNOWN: 0, FREE: 1, LIMITED: 2, PAID: 3, OTHER: 4, NO: 5 };
const STATE = { free: ST.FREE, limited: ST.LIMITED, paid: ST.PAID, other: ST.OTHER, no: ST.NO };

/**
 * One zone's week: `lines` = [{ PARKING_TYPE, HOURS_OF_OPERATION, DAY_HOUR_CONCATENATE }] (the lines sharing its id and
 * geometry) → { slots: Uint8Array(672) of ST, uses: [type...], notes: [...] }. Hours come from HOURS_OF_OPERATION, else
 * DAY_HOUR_CONCATENATE. Hours no line covers are free (the general rule: parking allowed where no sign says otherwise:
 * a permit zone's weekend, a loading zone's night), except in a zone whose only lines are "Unrestricted Parking" for part
 * of the week: the data says nothing of its other hours, so they stay unknown.
 */
export function zoneWeek(lines) {
  const slots = new Uint8Array(SLOTS), notes = [], uses = [];
  let onlyFree = true, whole = false;
  for (const p of lines) {
    const use = USE[p.PARKING_TYPE];
    if (!use) { notes.push(`type "${p.PARKING_TYPE}"`); continue; }
    let w = parseHours(p.HOURS_OF_OPERATION);
    if (w.why) {
      const j = parseDayHour(p.DAY_HOUR_CONCATENATE);
      if (!j || w.why === 'event days only') { notes.push(`${p.PARKING_TYPE}: ${w.why}`); continue; }
      w = { windows: j };
    }
    const cover = new Set(w.windows.flatMap(windowSlots));
    if (use !== 'free') onlyFree = false;
    if (cover.size === SLOTS) whole = true;
    for (const i of cover) slots[i] = Math.max(slots[i], STATE[use]);
    uses.push(p.PARKING_TYPE);
  }
  if (uses.length && (!onlyFree || whole)) for (let i = 0; i < SLOTS; i++) if (!slots[i]) slots[i] = ST.FREE;
  return { slots, uses, notes };
}

// ---------- a side's rule ------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128 };   // never 2 (towable): the data doesn't say which curbs are towed

/**
 * A block side's rule from its zones (`zones` = [{ len (m of curb on the side), slots }]), hour by hour: no parking where
 * most of the zoned curb is no parking; else paid or free, as most of the curb open to parking is. An hour the data can't
 * tell (most of the curb unknown, or most of what's open time limited or "other") leaves the side out, and so does a side
 * that is paid at some hours and no parking at others (CURB draws one kind a side). → { kind: 'free' | 'paid' | 'never' |
 * 'timed', week: Uint8Array(672) of ST } or { skip: why }.
 */
export function sideWeek(zones) {
  const total = zones.reduce((s, z) => s + z.len, 0), week = new Uint8Array(SLOTS);
  for (let i = 0; i < SLOTS; i++) {
    const by = [0, 0, 0, 0, 0, 0];
    for (const z of zones) by[z.slots[i]] += z.len;
    const known = total - by[ST.UNKNOWN];
    if (known < total / 2) return { skip: 'hours not in the data' };
    if (by[ST.NO] >= known / 2) { week[i] = ST.NO; continue; }
    const open = [ST.FREE, ST.LIMITED, ST.PAID, ST.OTHER].sort((a, b) => by[b] - by[a] || b - a)[0];
    if (open === ST.LIMITED) return { skip: 'time limited' };
    if (open === ST.OTHER) return { skip: 'other' };
    week[i] = open;
  }
  const has = (s) => week.includes(s);
  if (has(ST.PAID) && has(ST.NO)) return { skip: 'paid and no parking' };
  return { kind: has(ST.PAID) ? 'paid' : has(ST.NO) ? (week.every((s) => s === ST.NO) ? 'never' : 'timed') : 'free', week };
}

const hm = (m) => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : m / 60);
/**
 * The quarter hours in state `st` → CURB rules [dow, from, to, 31, 0, flags], one per run of hours: a run under a day is one
 * rule, past midnight when it crosses one ([1, 18, 8]: Monday 6 PM to Tuesday 8 AM); a longer run is cut at each midnight.
 */
export function weekRules(week, st, flags) {
  const on = (i) => week[((i % SLOTS) + SLOTS) % SLOTS] === st, rules = [];
  if (!week.some((s) => s === st)) return rules;
  if (week.every((s) => s === st)) return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, flags]);
  let start = 0;
  while (on(start)) start++;   // begin just after a slot that isn't in the state, so no run is cut at Sunday midnight
  for (let i = start; i < start + SLOTS; i++) {
    if (!on(i) || on(i - 1)) continue;
    let end = i;
    while (on(end)) end++;
    for (let p = i * SLOT; p < end * SLOT;) {
      const day = Math.floor(p / 1440), stop = end * SLOT - p < 1440 ? end * SLOT : (day + 1) * 1440, to = stop - day * 1440;
      rules.push([day % 7, hm(p - day * 1440), hm(to > 1440 ? to - 1440 : to), 31, 0, flags]);   // past midnight: the next day's hour
      p = stop;
    }
  }
  return rules.sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
}

// ---------- geometry ------------------------------------------------------------------------------------

const LAT0 = 30.27, LON0 = -97.74, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export const lineLen = (c) => { let s = 0; for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const CURB = { NC: [0, 1], SC: [0, -1], EC: [1, 0], WC: [-1, 0] };
const CURB_WORD = { NC: 'North', SC: 'South', EC: 'East', WC: 'West' };
/** BLOCK_NAME's curb: "COLORADO ST 401 EC" → 'EC'; null when it has none. */
export const curbCode = (name) => (/\b(NC|SC|EC|WC)\s*$/.exec(String(name ?? '').toUpperCase()) || [])[1] || null;

/**
 * Where a zone's line lies against its segment's centerline: every 2 m of it, the nearest point of the centerline.
 * → { len, dist (mean m), share (of its length on the side it mostly lies), geo ('L' | 'R'), code ('L' | 'R' | null: the
 * side the curb code names, by the centerline's direction where the zone is) }.
 */
export function placeZone(zoneParts, segCoords, code, { step = 2 } = {}) {
  const line = segCoords.map(xy);
  let len = 0, dsum = 0, L = 0, nx = 0, ny = 0;
  for (const part of zoneParts) {
    const pts = part.map(xy);
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], l = Math.hypot(x2 - x1, y2 - y1);
      if (!l) continue;
      const n = Math.max(1, Math.round(l / step)), w = l / n;
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n, px = x1 + t * (x2 - x1), py = y1 + t * (y2 - y1);
        let best = null;
        for (let k = 1; k < line.length; k++) {
          const [ax, ay] = line[k - 1], [bx, by] = line[k], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          if (!l2) continue;
          const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
          if (!best || d < best.d) best = { d, left: dx * (py - ay) - dy * (px - ax) > 0, ux: dx / Math.sqrt(l2), uy: dy / Math.sqrt(l2) };
        }
        if (!best) continue;
        len += w; dsum += w * best.d; if (best.left) L += w;
        nx -= w * best.uy; ny += w * best.ux;   // the centerline's left normal, summed where the zone lies
      }
    }
  }
  if (!len) return null;
  const geo = L >= len / 2 ? 'L' : 'R', nl = Math.hypot(nx, ny) || 1;
  const dot = code ? (nx / nl) * CURB[code][0] + (ny / nl) * CURB[code][1] : 0;
  return { len, dist: dsum / len, share: Math.max(L, len - L) / len, geo, code: dot > 0.5 ? 'L' : dot < -0.5 ? 'R' : null };
}

/** The side a zone goes on: its line's side when it clearly lies off the centerline (1.5 m or more, 80% on one side), else
 *  the side its curb code names; null when neither can tell, or the line is more than `maxD` m away (a lot, not a curb). */
export function zoneSide(pl, { minD = 1.5, maxD = 30 } = {}) {
  if (!pl || pl.dist > maxD) return null;
  if (pl.dist >= minD && pl.share >= 0.8) return { lr: pl.geo, by: pl.code && pl.code !== pl.geo ? 'line, against its curb code' : 'line' };
  return pl.code ? { lr: pl.code, by: 'curb code' } : null;
}

/** How much of a side's curb the City's zones cover: zoned metres over the block's length less 15 m at each end, where the
 *  cross street and the corner take the curb (at least half its length, for a short block). A side is drawn from 50%
 *  (MIN_COVER): under it, most of its curb is not in the data, and a short no parking stretch would color the whole side. */
export const MIN_COVER = 0.5;
export const cover = (zonedM, blockM) => zonedM / Math.max(blockM - 30, blockM / 2);

/** A segment's line as one run of points: a MultiLineString's parts joined end to start where they meet (within 1 m),
 *  else its longest part. */
export function oneLine(parts) {
  if (parts.length === 1) return parts[0];
  const near = (a, b) => { const p = xy(a), q = xy(b); return Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1; };
  if (parts.every((p, i) => !i || near(parts[i - 1][parts[i - 1].length - 1], p[0]))) return parts.flatMap((p, i) => (i ? p.slice(1) : p));
  return parts.slice().sort((a, b) => lineLen(b) - lineLen(a))[0];
}

/** The two sides' labels: the City's curb code most of a side's zones carry ("East side"), else its compass word; where
 *  the two would read the same, both take their compass words. → { L, R }. */
export function sideLabels(coords, codesBySide) {
  const top = (codes) => { const t = tally(codes || [], (c) => c); return Object.keys(t).sort((a, b) => t[b] - t[a])[0]; };
  const byCode = (lr) => { const c = top(codesBySide[lr]); return c ? CURB_WORD[c] + ' side' : null; };
  const L = byCode('L') || compass(coords, 'L', xy) + ' side', R = byCode('R') || compass(coords, 'R', xy) + ' side';
  return L !== R ? { L, R } : { L: compass(coords, 'L', xy) + ' side', R: compass(coords, 'R', xy) + ' side' };
}

// ---------- the City's facts -------------------------------------------------------------------------------

// The City's own pages behind the hours, holidays, fines and words (read 14 December 2026)
export const PAGES = {
  paid: 'https://www.austintexas.gov/transportation-public-works/paid-parking',
  code: 'https://services.austintexas.gov/edims/document.cfm?id=448754',   // Ordinance 20250213-026 (City Code ch. 12-3, 12-5)
  fines: 'https://www.austintexas.gov/municipal-court/charge-codes-and-fine-schedule-austin-municipal-court',   // its "Active Statute Fee", 12/07/2026
  tickets: 'https://www.austintexas.gov/transportation-public-works/parking-regulations-and-tickets',
  rpp: 'https://www.austintexas.gov/transportation-public-works/programs/residential-permit-parking-program',
  rppRules: 'https://services.austintexas.gov/edims/document.cfm?id=455366',
  terms: 'https://data.austintexas.gov/stories/s/ranj-cccq',
};

// The days meters stop: "City parking meters are not enforced on: New Year's Day, Independence Day, Labor Day, Thanksgiving
// Day, Christmas Day" (PAGES.paid); City Code § 12-3-9 names the dates, with no day moved for a weekend: January 1, July 4,
// the first Monday in September, the last Thursday in November, December 25. They stop the meters only (§ 12-3-9 exempts
// the two meter sections; "Residential parking signs ... can be enforced at any time"): no parking rules carry flag 1.
export function meterHolidays(y) {
  const nth = (mo, dow, n) => { const d = new Date(Date.UTC(y, mo - 1, 1)); d.setUTCDate(1 + ((dow - d.getUTCDay() + 7) % 7) + 7 * (n - 1)); return d; };
  const last = (mo, dow) => { const d = new Date(Date.UTC(y, mo, 0)); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - dow + 7) % 7)); return d; };
  const iso = (d) => d.toISOString().slice(0, 10);
  return { [`${y}-01-01`]: "New Year's Day", [`${y}-07-04`]: 'Independence Day', [iso(nth(9, 1, 1))]: 'Labor Day',
    [iso(last(11, 4))]: 'Thanksgiving Day', [`${y}-12-25`]: 'Christmas Day' };
}
export const HOLIDAYS = { ...meterHolidays(2026), ...meterHolidays(2027) };
export const HOLIDAY_NOTE = 'City Code § 12-3-9: meters are free on January 1, July 4, the first Monday in September, the last Thursday in November and December 25 (no day moves for a weekend). They stop the paid rules only; no parking, permit and loading hours run on holidays too (flag 1). 2028: the last Thursday in November is November 30, a week after Thanksgiving: ask the City which day.';
export const COVERAGE_NOTE = 'The Parking Zones map covers central Austin: downtown, the University and West Campus, East Austin, South Congress and Bouldin, and the residential permit areas around them, with some zones further out. Streets outside it are not in the data: the page draws nothing there and never calls them free.';

/** data/austin/city.json: the facts the page and the alert server read, `bounds` and `fetched` from the build. */
export function cityJson({ bounds, fetched }) {
  const read = '2026-12-14';
  return {
    id: 'austin', name: 'Austin', region: 'Texas', tz: 'America/Chicago',
    center: [30.2686, -97.7428], zoom: 15, bounds,   // Congress Ave at 6th St: the downtown meters
    holidays: HOLIDAYS, holidaysSource: PAGES.paid, holidayRule: 'all',
    fine: '$50', tow: 'sometimes', fineSource: PAGES.fines,
    // the about page's fines, from the Municipal Court's schedule and who tows (scripts/cities/city-pages.mjs adds the period)
    fineNote: 'Not paying at a meter is a $75 ticket, $50 if paid early. A no parking or residents\' permit ticket is $50, $35 if paid early. Austin Police tow on Sixth Street from Red River to Brazos, Thursday to Sunday from 9 PM to 3 AM, and a car on a permit street without the permit may be towed',
    agency: 'Austin Transportation and Public Works, Parking Enterprise', scheduleUrl: PAGES.paid,
    kinds: true,   // paid, never and free sides, as in Buenos Aires (lib/city.js, index.html KIND)
    sources: [
      { name: 'Parking Zones (Austin Transportation and Public Works)', url: SOURCES.zones.page, license: 'Public Domain', fetched: fetched.zones },
      { name: 'Street Centerline (Austin Technology Services, 9-1-1 addressing)', url: SOURCES.streets.page, license: 'Public Domain (no license in its metadata: the portal\'s terms)', fetched: fetched.streets },
      { name: 'City of Austin Open Data Portal terms of use', url: PAGES.terms, license: 'City page', fetched: read },
      { name: 'Paid parking: downtown hours, meter holidays, the Park ATX app, Sixth Street towing', url: PAGES.paid, license: 'City page', fetched: read },
      { name: 'Ordinance 20250213-026, City Code ch. 12-3 and 12-5: meter holidays (§ 12-3-9), loading, customer service and passenger zones', url: PAGES.code, license: 'City document', fetched: read },
      { name: 'Austin Municipal Court, charge codes and fine schedule (Active Statute Fee, 12/07/2026)', url: PAGES.fines, license: 'City page', fetched: read },
      { name: 'Parking regulations and tickets: who tows', url: PAGES.tickets, license: 'City page', fetched: read },
      { name: 'Residential Permit Parking program', url: PAGES.rpp, license: 'City page', fetched: read },
      { name: 'Residential Permit Parking rules (effective 16 July 2025): permits, Hybrid zones, enforcement', url: PAGES.rppRules, license: 'City document', fetched: read },
    ],
    // the portal's terms ask for credit to the City and the department the data comes from
    credit: 'Data from the City of Austin, Transportation and Public Works (data.austintexas.gov).', creditUrl: SOURCES.zones.page,
    paidNote: 'Pay at the pay station or in the Park ATX app · free on New Year\'s Day, July 4, Labor Day, Thanksgiving and Christmas',
    paidAfterpass: 'Not paying: a $75 ticket, $50 if paid early. The pay station or the app shows how long you can stay.',
    words: {
      what: 'parking rules', tagline: 'the paid, permit and no parking curbs of central Austin',
      rule: 'Most central Austin curbs are paid, at a pay station or in the Park ATX app, downtown until midnight Wednesday to Saturday. On residential permit streets, only cars with the area\'s permit may park in the posted hours.',
      afterpass: 'No parking here includes residents\' permit hours and loading, valet and accessible spaces: a car with the area\'s permit may stay. A no parking ticket is $50, $35 if paid early.',
      // the about page says "The posted sign always wins" right after these, as on every city's page
      dataNotes: 'The curbs come from the City\'s Parking Zones map, which covers downtown, the University area, East Austin, South Congress and the residential permit areas; each zone was put on the side of the City\'s street centerline it lies on, and a side shows the rule of most of its curb, hour by hour. Sides with time limits, and permit areas that are paid by day, are left out. A street the map leaves blank is missing from the data, not free.',
      // the page's default speaks of nights a side closes (the winter cities): here alerts come before no parking hours
      alerts: 'Alerts and calendar reminders run on Austin time. They come before a side\'s no parking hours start, residents\' permit and loading hours included. Paid and free sides have none.',
      // the about page's holidays (HOLIDAY_NOTE) and its own questions, in the City's terms (scripts/cities/city-pages.mjs)
      holidays: 'The City doesn\'t enforce its parking meters on these holidays (City Code § 12-3-9), and one on a weekend doesn\'t move to a weekday. Residents\' permit hours and no parking signs still apply on them. CURB\'s colors and alerts already know.',
      faq: [
        ['Where and when do you pay?', 'Downtown, from I-35 to Lamar Boulevard and from Lady Bird Lake to 10th Street, you pay Monday and Tuesday 8 AM to 6 PM, Wednesday to Friday 8 AM to midnight, and Saturday 11 AM to midnight. Downtown is free on Sundays. South Congress is paid in the Park ATX app only, Monday to Saturday 8 AM to midnight and Sunday 1 PM to midnight. Other areas post their own hours, and the map shows each curb\'s. Pay at the pay station or in the app: either shows how long you can stay. A car with an accessible placard or plate parks at meters without paying.'],
        ['What about residents\' permit streets?', 'On a residential permit street, only cars with the area\'s permit may park in the posted hours. Guests use a visitor hangtag or a day pass. The map shows those hours as no parking, since for any other car that is what they are. A car without the permit can be ticketed or towed.'],
      ],
    },
    og: { h1: 'Know where to<br>park in Austin', sub: 'Austin parking rules, block by block: the paid, permit and no parking curbs of central Austin, with alerts.',
      from: 'from Austin open data', no: 'PAID PARKING', days: 'MON TO SAT', time: '8 <small>A.M.</small> <span class="to">to</span> 6 <small>P.M.</small>',
      tow: '', plate: 'Free until <em>Mon 8 am</em>' },
  };
}

// ---------- names --------------------------------------------------------------------------------------

/** "W 5TH ST" → "W 5th St", "N CAPITAL OF TEXAS HWY SB" → "N Capital of Texas Hwy SB", "LBJ WAY" → "LBJ Way". */
export function streetName(s) {
  return titleCase(s).replace(/\b(Ih|Lbj|Ut|Mlk|Fm|Us|Nb|Sb|Eb|Wb)\b/g, (m) => m.toUpperCase()).replace(/\bMopac\b/g, 'MoPac')
    .replace(/(?<=\S )(Of|On|The|At|To)\b/g, (m) => m.toLowerCase());
}

// ---------- build --------------------------------------------------------------------------------------

async function getJSON(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const j = await r.json();
      if (j.error) throw new Error(`${url}: ${JSON.stringify(j.error)}`);
      return j;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
// The street segments inside a box (lng/lat), paged like fetchLayer, only the fields the build reads (the layer also
// carries who edited each segment: never fetched).
async function fetchStreets(box) {
  const out = [];
  for (;;) {
    const q = new URLSearchParams({ where: '1=1', geometry: box.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects', outFields: SOURCES.streets.fields.join(','), outSR: '4326', f: 'geojson',
      orderByFields: 'OBJECTID', resultOffset: out.length, resultRecordCount: 2000 });
    const page = await getJSON(`${SOURCES.streets.url}/query?${q}`);
    const got = page.features || [];
    out.push(...got);
    if (!got.length || (got.length < 2000 && !(page.properties && page.properties.exceededTransferLimit))) return out;
  }
}
async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
function expectShape(name, features, fields, min) {
  if (features.length < min) throw new Error(`${name}: ${features.length} features, expected at least ${min}`);
  const missing = fields.filter((k) => !(k in (features[0].properties || {})));
  if (missing.length) throw new Error(`${name}: no field ${missing.join(', ')} (the layer changed)`);
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r1 = (v) => Math.round(v * 10) / 10;

async function main() {
  const refresh = process.argv.includes('--refresh');
  const zonesF = (await cached(SOURCES.zones.file, async () => ({ type: 'FeatureCollection', features: await fetchLayer(SOURCES.zones) }), refresh)).features;
  expectShape('zones', zonesF, ['PARKING_ZONE_ID', 'BLOCK_NAME', 'PARKING_TYPE', 'HOURS_OF_OPERATION', 'DAY_HOUR_CONCATENATE', 'SEGMENT_ID'], 5000);
  // the streets: the zones' box, a little wider
  let w = 180, s = 90, e = -180, n = -90;
  for (const f of zonesF) for (const part of partsOf(f.geometry)) for (const [lo, la] of part) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); }
  const box = [w - 0.004, s - 0.004, e + 0.004, n + 0.004].map((v) => v.toFixed(3));
  const streetsF = (await cached(SOURCES.streets.file, async () => ({ type: 'FeatureCollection', box, features: await fetchStreets(box) }), refresh)).features;
  expectShape('streets', streetsF, SOURCES.streets.fields, 10000);
  log(`${zonesF.length} zone lines, ${streetsF.length} street segments`);

  // 1. zones: the lines sharing an id and a geometry are one stretch of curb
  const groups = new Map(), noGeom = [];
  for (const f of zonesF) {
    const p = f.properties;
    if (!f.geometry) { noGeom.push(p.PARKING_ZONE_ID); continue; }
    const k = p.PARKING_ZONE_ID + '|' + JSON.stringify(f.geometry.coordinates);
    if (!groups.has(k)) groups.set(k, { id: p.PARKING_ZONE_ID, parts: partsOf(f.geometry), lines: [] });
    groups.get(k).lines.push(p);
  }
  const segs = new Map(streetsF.map((f) => [String(f.properties.SEGMENT_ID), f]));
  const sides = new Map(), out = { noSegment: [], far: [], noSide: [], noWeek: [] }, how = {}, codeAgainst = [];
  for (const z of groups.values()) {
    const p = z.lines[0], seg = segs.get(String(p.SEGMENT_ID || ''));
    if (!seg) { out.noSegment.push(`zone ${z.id} (${p.PARKING_TYPE}, segment ${p.SEGMENT_ID || 'none'})`); continue; }
    const week = zoneWeek(z.lines);
    if (!week.uses.length) { out.noWeek.push(`${p.BLOCK_NAME}: ${week.notes.join('; ')}`); continue; }
    const codes = z.lines.map((l) => curbCode(l.BLOCK_NAME)).filter(Boolean);
    const pl = placeZone(z.parts, oneLine(partsOf(seg.geometry)), codes[0] || null), side = zoneSide(pl);
    if (!side) { (pl && pl.dist > 30 ? out.far : out.noSide).push(`${p.BLOCK_NAME} (${p.PARKING_TYPE}, ${pl ? Math.round(pl.dist) + ' m' : 'no line'})`); continue; }
    how[side.by] = (how[side.by] || 0) + 1;
    if (side.by === 'line, against its curb code') codeAgainst.push(`${p.BLOCK_NAME} (${p.PARKING_TYPE}): on the ${side.lr === 'L' ? 'left' : 'right'}, ${r1(pl.dist)} m off`);
    const key = seg.properties.SEGMENT_ID + '|' + side.lr;
    if (!sides.has(key)) sides.set(key, []);
    sides.get(key).push({ len: pl.len, slots: week.slots, uses: week.uses, code: codes[0] || null });
  }
  log(`zones ${groups.size}: placed on ${sides.size} sides`, how, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));

  // 2. each side's rule: enough of its curb in the data, then hour by hour (sideWeek)
  const kept = new Map(), skipped = [], lens = { paid: 0, never: 0, timed: 0, free: 0 }, mainUse = {};
  for (const [key, zs] of sides) {
    const [id, lr] = key.split('|'), seg = segs.get(id), coords = oneLine(partsOf(seg.geometry)), blockM = lineLen(coords);
    const zoned = zs.reduce((t, z) => t + z.len, 0), c = cover(zoned, blockM);
    const r = c < MIN_COVER ? { skip: 'under half its curb in the data' } : sideWeek(zs);
    const uses = {};
    for (const z of zs) for (const u of z.uses) uses[u] = (uses[u] || 0) + z.len;
    if (r.skip) { skipped.push({ c: id, side: lr, s: seg.properties.FULL_STREET_NAME, why: r.skip, cover: r1(c * 100), uses: Object.keys(uses) }); continue; }
    // what made the side's rule, for the report: its longest use of that kind (a permit block's "Residential Parking Permit")
    const want = { paid: 'paid', free: 'free', never: 'no', timed: 'no' }[r.kind];
    const top = Object.keys(uses).filter((u) => USE[u] === want).sort((a, b) => uses[b] - uses[a])[0];
    const rules = r.kind === 'paid' ? weekRules(r.week, ST.PAID, FLAG.PAID)
      : r.kind === 'free' ? [] : weekRules(r.week, ST.NO, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING);
    lens[r.kind] += Math.min(zoned, blockM);
    mainUse[r.kind] = mainUse[r.kind] || {}; mainUse[r.kind][top] = (mainUse[r.kind][top] || 0) + 1;
    if (!kept.has(id)) kept.set(id, { seg, coords, sides: {} });
    kept.get(id).sides[lr] = { rules, kind: r.kind, codes: zs.map((z) => z.code).filter(Boolean) };
  }

  // 3. blocks: one per segment with a side kept, named as the City writes it, with its cross streets and house numbers
  const pieces = streetsF.filter((f) => f.geometry && f.properties.FULL_STREET_NAME)
    .map((f) => ({ id: String(f.properties.SEGMENT_ID), name: f.properties.FULL_STREET_NAME.trim(), coords: oneLine(partsOf(f.geometry)) }));
  const ends = limits(pieces, { project: xy }), endsById = new Map(pieces.map((p) => [p.id, ends.get(p)]));
  const blocks = [], kinds = { paid: 0, never: 0, timed: 0, free: 0 };
  let ruleCount = 0;
  for (const [id, { seg, coords, sides: sd }] of kept) {
    const p = seg.properties, { n, o } = addresses([{ piece: p, fwd: true }], ['LEFT_FROM_ADDRESS', 'LEFT_TO_ADDRESS', 'RIGHT_FROM_ADDRESS', 'RIGHT_TO_ADDRESS']);
    const label = sideLabels(coords, { L: sd.L && sd.L.codes, R: sd.R && sd.R.codes }), [a, z] = endsById.get(id) || ['', ''];
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length; return [lr, label[lr], sd[lr].rules]; });
    blocks.push({ c: id, s: streetName(p.FULL_STREET_NAME), l: [a, z].filter(Boolean).map(streetName).join(' - '),
      ...(n ? { n } : {}), ...(o ? { o } : {}), g: coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  blocks.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${blocks.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 4. checks for the report: the two hours fields against each other, line by line
  const hoursCheck = { same: 0, differ: 0, textOnly: 0, jsonOnly: 0, neither: 0, examples: [] };
  const weekOf = (ws) => { const a = new Uint8Array(SLOTS); for (const i of ws.flatMap(windowSlots)) a[i] = 1; return a; };
  for (const f of zonesF) {
    const p = f.properties, t = parseHours(p.HOURS_OF_OPERATION), j = parseDayHour(p.DAY_HOUR_CONCATENATE);
    if (t.why && !j) { hoursCheck.neither++; continue; }
    if (t.why) { hoursCheck.jsonOnly++; continue; }
    if (!j) { hoursCheck.textOnly++; continue; }
    const a = weekOf(t.windows), b = weekOf(j);
    if (a.every((v, i) => v === b[i])) { hoursCheck.same++; continue; }
    hoursCheck.differ++;
    if (hoursCheck.examples.length < 12) hoursCheck.examples.push(`${p.BLOCK_NAME} (${p.PARKING_TYPE}): "${p.HOURS_OF_OPERATION}" vs ${String(p.DAY_HOUR_CONCATENATE).replace(/\s+/g, ' ').slice(0, 120)}`);
  }

  // 5. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.zones.url, SOURCES.streets.url],
      format: 'CURB city segments (docs/multi-city/city-build.md): c = Street Centerline SEGMENT_ID; paid sides (flag 128), no parking (flag 32, holidays too: 1|32) and never sides, free sides with no rules; a side not listed is not in the data' },
    b: blocks }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = blocks.flatMap((b) => b.g.map((q) => q[1])), lngs = blocks.flatMap((b) => b.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    fetched: { zones: fetched(SOURCES.zones.file), streets: fetched(SOURCES.streets.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const report = {
    generated, preview: true,
    in: { zoneLines: zonesF.length, linesWithoutGeometry: noGeom.length, zones: groups.size, streetSegments: streetsF.length,
      types: tally(zonesF.map((f) => f.properties), (p) => p.PARKING_TYPE) },
    meaning: { rule: 'What each PARKING_TYPE means for an ordinary car (USE in scripts/cities/austin.mjs); hours no line covers are free, the general rule, except in a zone with only partial "Unrestricted Parking"', USE },
    hours: { source: 'HOURS_OF_OPERATION as written; DAY_HOUR_CONCATENATE where the text can\'t be read', textVsJson: hoursCheck },
    placement: {
      method: 'Each zone on the segment its SEGMENT_ID names: every 2 m of its line to the nearest point of the centerline. Its side is where the line lies when 1.5 m or more off the centerline with 80% on one side, else the side its curb code (NC, SC, EC, WC) names by the centerline\'s direction there. A line 30 m or more away is a lot or a median, not a curb.',
      zones: { byLine: how.line || 0, byLineAgainstCurbCode: how['line, against its curb code'] || 0, byCurbCode: how['curb code'] || 0,
        noSegment: out.noSegment.length, lotsOrFar: out.far.length, sideUnknown: out.noSide.length, noWeeklyHours: out.noWeek.length },
      sideCodeCheck: `Of the ${(how.line || 0) + (how['line, against its curb code'] || 0)} zones placed by their line, ${how.line || 0} lie on the side their curb code names; ${how['line, against its curb code'] || 0} lie on the other side (the line wins: examples below).`,
      againstCode: codeAgainst.slice(0, 15), farExamples: out.far.slice(0, 10), noWeekExamples: out.noWeek.slice(0, 10), noSegmentExamples: out.noSegment.slice(0, 10),
    },
    sides: { placed: sides.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 8)
        .map((x) => `${streetName(x.s)} (${x.c} ${x.side}, ${x.cover}% of its curb): ${x.uses.join(', ')}`)])),
      coverRule: `A side is drawn when its zones cover ${MIN_COVER * 100}% or more of its curb (the block's length less 15 m at each end, where the cross street and the corner take the curb)` },
    out: { blocks: blocks.length, sides: sideCount, bothSides: blocks.filter((b) => b.d.length === 2).length, rules: ruleCount, byKind: kinds,
      km: Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, km(v)])), mainUse,
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, source: city.holidaysSource, rule: HOLIDAY_NOTE },
    ticketCheck: 'No parking citations with time and place were found on data.austintexas.gov (searched 14 December 2026), so no cross-check against tickets.',
    coverage: COVERAGE_NOTE,
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/austin/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
