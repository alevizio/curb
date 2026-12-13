#!/usr/bin/env node
// San Mateo for CURB: a LOCAL PREVIEW (December 2026; docs/multi-city/city-build.md, research in docs/multi-city/san-mateo.md).
// Never deployed and not on the public list. It maps only the streets the City's 2019 sign layer lists as posted, with
// the day and hours those signs gave, so the signs can be checked on Street View while the City's answer is awaited
// (an email asking which streets are posted today, and with what hours, went out on 2026-12-13).
//
// The City says most residential routes are unposted (residents move voluntarily) and only "some high traffic streets"
// are posted with a "No Parking" sign and ticketed, $41. Three public layers of the City of San Mateo's ArcGIS organization:
//
//   1. SignedNoParking_10_2019: the street sweeping "No Parking" signs as of October 2019, 406 line pieces drawn along the
//      curb, each with a route, a day, weeks and hours ("10B", "THU", "2/4", "8-10 AM"). The only data that says which
//      streets are posted. The map is built from it.
//   2. StreeSweep_Times (September 2026): today's sweeping schedule, one record per parcel (~25,700): route, day, weeks,
//      sweep time. Only the street name, route and schedule are read, with each parcel's centroid; no house numbers.
//      It disagrees with the 2019 signs on about 90% of the sides where both can be compared; it is recorded in the
//      report as a second opinion for every side, never put on the map.
//   3. Streets_8_9_23: the City's street centerline (August 2023): the blocks. Each signed piece and each parcel is put on
//      the nearest centerline segment of its own street, and on its side.
//
// Writes data/san-mateo/{segments,city,report}.json; report.json holds every signed side's class against today's
// schedule and the Street View check list (STREET VIEW below).
//
// Run: node scripts/cities/san-mateo.mjs [--refresh]   (Node 18+; inputs cached in private/cache/san-mateo/)
// Tests: npx vitest run scripts/cities/san-mateo.test.mjs

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compass, titleCase } from './santa-monica.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/san-mateo/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/san-mateo/';
const log = (...a) => console.error('[san-mateo]', ...a);

const ORG = 'https://services2.arcgis.com/g26Y0m7OCdjU0ObA/arcgis/rest/services/';
const SIGNED = ORG + 'SignedNoParking_10_2019/FeatureServer/0';
const PARCELS = ORG + 'StreeSweep_Times/FeatureServer/2';
const STREETS = ORG + 'Streets_8_9_23/FeatureServer/0';
const PAGES = {
  residential: 'https://www.cityofsanmateo.org/2148/Residential-Street-Cleaning',
  improvements: 'https://www.cityofsanmateo.org/3688/Street-Sweeping-Program-Improvements',
  business: 'https://www.cityofsanmateo.org/2147/Business-Area-Street-Cleaning',
  holidays: 'https://www.cityofsanmateo.org/Calendar.aspx?CID=35',
};
const UA = 'curb-city-build (+https://curb.guide)';

// ---------- the signs' words and the schedule's words ------------------------------------------------

const DAY = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3,
  THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
/* "THU" → [4], "MWF" or "M/W/F" → [1, 3, 5]; null when unknown. */
export function parseDays(s) {
  const v = String(s || '').toUpperCase().replace(/\s+/g, '');
  if (v === 'MWF' || v === 'M/W/F') return [1, 3, 5];
  return v in DAY ? [DAY[v]] : null;
}
/* "1/3" or "1st/3rd" → 5, "2/4" or "2nd/4th" → 10, "WEEKLY" → 31 (bit i = the (i+1)th weekday); "BI-WEEKLY" (every
   other week, El Camino Real) has no such pattern: null. */
export function parseWeeks(s) {
  const v = String(s || '').toUpperCase().replace(/\s+/g, '');
  if (v === 'WEEKLY') return 31;
  const m = /^([1-5])(?:ST|ND|RD|TH)?\/([1-5])(?:ST|ND|RD|TH)?$/.exec(v);
  return m ? (1 << (m[1] - 1)) | (1 << (m[2] - 1)) : null;
}
const hm = (h, min) => (min ? `${h}:${String(min).padStart(2, '0')}` : h);
/* A sign's hours: "7-9 AM" → [7, 9], "11-1 PM" → [11, 13], "12-2 PM" → [12, 14], "7-7:30 AM" → [7, "7:30"]. The meridiem
   is said once, for the end: a start after the end moves to the morning ("11-1 PM" is 11 AM to 1 PM). */
export function parseSignTime(s) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*$/i.exec(String(s || ''));
  if (!m) return null;
  const pm = /PM/i.test(m[5]);
  let to = (+m[3] % 12) + (pm ? 12 : 0), from = (+m[1] % 12) + (pm ? 12 : 0);
  if (from > to || (from === to && (m[2] || 0) > (m[4] || 0))) from -= 12;
  if (from < 0) return null;
  return [hm(from, +m[2] || 0), hm(to, +m[4] || 0)];
}
/* The schedule's sweep time: "5:00am to 7:00am" → [5, 7], "NOON to 2:00pm" → [12, 14], "11:30am to 2:00pm" → ["11:30", 14]. */
export function parseSweepTime(s) {
  const one = (t) => {
    const v = t.trim().toUpperCase();
    if (v === 'NOON') return [12, 0];
    const m = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/.exec(v);
    return m ? [(+m[1] % 12) + (m[3] === 'PM' ? 12 : 0), +m[2] || 0] : null;
  };
  const parts = String(s || '').split(/\s+TO\s+/i);
  if (parts.length !== 2) return null;
  const a = one(parts[0]), b = one(parts[1]);
  return a && b ? [hm(...a), hm(...b)] : null;
}
/* A sign's rules, CURB's shape: [dow, from, to, weeks, months, flags], one per day. null when a word can't be read.
   flags 0: a City holiday stops it (the City sweeps "every day of the year except for City Holidays"), no tow. */
export function signRules(p) {
  const days = parseDays(p.Day_), weeks = parseWeeks(p.Week), win = parseSignTime(p.Time_);
  if (!days || !weeks || !win) return null;
  return days.map((d) => [d, win[0], win[1], weeks, 0, 0]);
}
/* The same for a parcel's schedule record (NEW_DAY, NEW_WEEK, SWEEP_TIME). */
export function scheduleRules(a) {
  const days = parseDays(a.NEW_DAY), weeks = parseWeeks(a.NEW_WEEK), win = parseSweepTime(a.SWEEP_TIME);
  if (!days || !weeks || !win) return null;
  return days.map((d) => [d, win[0], win[1], weeks, 0, 0]);
}

// ---------- streets and sides ------------------------------------------------------------------------

const TYPES = new Set(['ST', 'AVE', 'AV', 'BLVD', 'BL', 'DR', 'RD', 'WY', 'WAY', 'CT', 'CIR', 'LN', 'PL', 'TERR', 'TER',
  'PKWY', 'HWY', 'SQ', 'ROW', 'LANE', 'COURT', 'STREET', 'AVENUE', 'DRIVE', 'ROAD', 'TRL', 'PT', 'PLZ', 'ALY', 'WALK']);
/* One key per street for the three layers: "S CLAREMONT" + "ST", "CLAREMONT ST S", "01ST AVE", "1ST" → "CLAREMONT", "1ST". */
export function streetKey(name, type = '') {
  let w = `${name || ''} ${type || ''}`.toUpperCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (w.length > 1 && /^[NSEW]$/.test(w[0])) w = w.slice(1);
  if (w.length > 1 && /^[NSEW]$/.test(w[w.length - 1])) w = w.slice(0, -1);
  if (w.length > 1 && TYPES.has(w[w.length - 1])) w = w.slice(0, -1);
  return w.map((x) => x.replace(/^0+(\d)/, '$1')).join(' ');
}

const LAT0 = 37.55, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
const xy = ([lon, lat]) => [lon * KX, lat * KY];
const lines = (g) => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

/* A spatial index of centerline pieces, and the nearest piece of a given street to a point: { si, side: 'L' | 'R', d }.
   L and R: the side of the centerline, looking from its first point to its last. */
export function streetIndex(streets) {
  const CELL = 50, grid = new Map(), cell = (v) => Math.floor(v / CELL);
  streets.forEach((s, si) => {
    for (const c of lines(s.geometry)) {
      const P = c.map(xy);
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], piece = { a, b, si, k: s.key };
        for (let x = cell(Math.min(a[0], b[0]) - 80); x <= cell(Math.max(a[0], b[0]) + 80); x++)
          for (let y = cell(Math.min(a[1], b[1]) - 80); y <= cell(Math.max(a[1], b[1]) + 80); y++) {
            const k = x + ',' + y;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(piece);
          }
      }
    }
  });
  return function nearest(pt, key, maxD) {
    const p = xy(pt);
    let best = null;
    for (const pc of grid.get(cell(p[0]) + ',' + cell(p[1])) || []) {
      if (key && pc.k !== key) continue;
      const dx = pc.b[0] - pc.a[0], dy = pc.b[1] - pc.a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((p[0] - pc.a[0]) * dx + (p[1] - pc.a[1]) * dy) / l2)) : 0;
      const d = Math.hypot(p[0] - pc.a[0] - t * dx, p[1] - pc.a[1] - t * dy);
      if (d <= maxD && (!best || d < best.d)) best = { si: pc.si, d, side: dx * (p[1] - pc.a[1]) - dy * (p[0] - pc.a[0]) > 0 ? 'L' : 'R' };
    }
    return best;
  };
}

/* The centerline sides a signed piece lies along: points every 5 m, each on the nearest segment of the sign's street
   within 25 m; a side counts with 3 points, or a fifth of them. → [{ si, side, n, at }], `at` the middle one of that
   side's points, [lng, lat] on the sign's own line (along the curb): where to look on Street View. */
export function signSides(feature, key, nearest) {
  const votes = new Map();
  let total = 0;
  for (const c of lines(feature.geometry)) for (let i = 1; i < c.length; i++) {
    const A = c[i - 1], B = c[i], L = Math.hypot((B[0] - A[0]) * KX, (B[1] - A[1]) * KY), n = Math.max(1, Math.round(L / 5));
    for (let j = 0; j <= n; j++) {
      const t = j / n, pt = [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])], r = nearest(pt, key, 25);
      if (!r) continue;
      total++;
      const k = r.si + '|' + r.side;
      if (!votes.has(k)) votes.set(k, []);
      votes.get(k).push(pt);
    }
  }
  return [...votes.entries()].filter(([, v]) => v.length >= 3 || v.length / total >= 0.2).map(([k, pts]) => {
    const [si, side] = k.split('|');
    return { si: +si, side, n: pts.length, at: pts[Math.floor(pts.length / 2)] };
  });
}

/* A signed side against today's schedule on that side (the parcels' most common record): 'agree' (same days, weeks and
   hours), 'hours differ' (same days and weeks), 'days differ', or 'no schedule' (no parcel on that side). */
export function compare(sign, today) {
  if (!today) return 'no schedule';
  const key = (rs) => rs.map((r) => `${r[0]}|${r[3]}`).sort().join(',');
  if (key(sign) !== key(today)) return 'days differ';
  return sign.every((r, i) => String(r[1]) === String(today[i][1]) && String(r[2]) === String(today[i][2])) ? 'agree' : 'hours differ';
}
/* compare()'s answers, as the report and the docs name the four classes. */
export const CLASSES = { agree: 'same as today', 'hours differ': 'same days, other hours', 'days differ': 'other days or weeks', 'no schedule': 'no parcel to compare' };

/* The sign a side keeps when several signed pieces reach it: the reading carried by the most points. Two sides have two
   readings (Ivy St, 19th Ave: the other side's route, 4 points at one end, against 36 and 61). Each reading keeps the
   `at` of its longest piece. → { main, others } */
export function mainSign(signs) {
  const by = new Map();
  for (const s of signs) {
    const k = JSON.stringify(s.rules), g = by.get(k);
    if (!g) by.set(k, { ...s, top: s.n });
    else { g.n += s.n; if (s.n > g.top) Object.assign(g, { at: s.at, top: s.n }); }
  }
  const all = [...by.values()].sort((a, b) => b.n - a.n);
  return { main: all[0], others: all.slice(1) };
}

// ---------- blocks ------------------------------------------------------------------------------------

/* The street as the City writes it: "S EL CAMINO REAL" → "S El Camino Real", "ALAMEDA DE LAS PULGAS" → "Alameda de las Pulgas". */
export const streetName = (s) => titleCase(String(s || '').trim()).replace(/(?<= )(De|Del|La|Las|Los)(?= )/g, (m) => m.toLowerCase());
const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
/* Lowest and highest house number of a centerline segment, and the side (L|R) with the odd numbers. */
export function addressRange(p) {
  const L = [num(p.FR_ADD_L), num(p.TO_ADD_L)].filter(Boolean), R = [num(p.FR_ADD_R), num(p.TO_ADD_R)].filter(Boolean), all = [...L, ...R];
  const odd = (a) => a.length && a.every((v) => v % 2 === 1), even = (a) => a.length && a.every((v) => v % 2 === 0);
  return { ...(all.length ? { n: [Math.min(...all), Math.max(...all)] } : {}),
    ...(odd(L) && !odd(R) ? { o: 'L' } : odd(R) && !odd(L) ? { o: 'R' } : {}), L, R };
}
/* "the 400 block": a side's lowest house number to the hundred, or null. */
export const blockOf = (nums) => (nums.length ? `the ${Math.floor(Math.min(...nums) / 100) * 100} block` : null);

// ---------- STREET VIEW -------------------------------------------------------------------------------

/* Compass bearing (degrees from north, clockwise) of a line from its first point to its last. */
export function bearing(c) {
  const a = xy(c[0]), b = xy(c[c.length - 1]);
  return ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;
}
/* A Google Street View link at a curb, facing it: side L of a line is 90 degrees left of its bearing, R 90 degrees right. */
export function streetViewUrl([lng, lat], lineBearing, side) {
  const heading = Math.round((lineBearing + (side === 'L' ? -90 : 90) + 360) % 360);
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${heading}&pitch=0&fov=90`;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_WORDS = { 5: '1st and 3rd', 10: '2nd and 4th', 31: 'every week' };
const clock = (v) => { const [h, m] = String(v).split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 || h === 24 ? 'AM' : 'PM'}`; };
/* Rules in words: [[4, 7, 9, 5, 0, 0]] → "Thursday, 1st and 3rd, 7 AM to 9 AM"; Monday, Wednesday and Friday share one line. */
export function ruleWords(rules) {
  const days = rules.map((r) => DAY_NAMES[r[0]]), [, from, to, weeks] = rules[0];
  return `${days.length > 1 ? days.slice(0, -1).join(', ') + ' and ' + days[days.length - 1] : days[0]}, ${WEEK_WORDS[weeks] || `weeks ${weeks}`}, ${clock(from)} to ${clock(to)}`;
}
/* What to read on the sign at a checked side: where the 2019 sign and today's schedule part, or, with no today, the
   2019 sign alone (and the other side's schedule as a hint). Every check also reads any holiday line. */
export function whatToRead(sign, today, otherSide) {
  const holiday = ' Also note any "except holidays" line and the sign\'s condition (faded, newer).';
  if (!today) return `Is there a sign? The 2019 layer says ${ruleWords(sign)}.${otherSide ? ` (No parcel on this side; the other side's schedule today is ${ruleWords(otherSide)}.)` : ''}${holiday}`;
  const c = compare(sign, today);
  if (c === 'agree') return `Control: is the sign there, reading ${ruleWords(sign)}? Both sources agree.${holiday}`;
  if (c === 'hours differ') return `The hours: ${clock(sign[0][1])} to ${clock(sign[0][2])} (2019) or ${clock(today[0][1])} to ${clock(today[0][2])} (today)? Both say ${ruleWords(sign).split(', ').slice(0, -1).join(', ')}.${holiday}`;
  return `The day and weeks: ${ruleWords(sign)} (2019) or ${ruleWords(today)} (today)?${holiday}`;
}

/* The check list: up to `quotas` sides of each group, spread across the city. Each pick is the candidate farthest from
   every side already picked (any group), on a street not picked yet, ties to the higher `rank` (busier street, more
   sign); the first of all is the highest ranked. Candidates: { key, group, street, xy: [m east, m north], rank }. */
export function pickChecks(candidates, quotas) {
  const picked = [], streets = new Set(), left = { ...quotas };
  const dist = (c) => (picked.length ? Math.min(...picked.map((p) => Math.hypot(p.xy[0] - c.xy[0], p.xy[1] - c.xy[1]))) : 0);
  for (;;) {
    let best = null, bestScore = -Infinity;
    for (const c of candidates) {
      if (!left[c.group] || streets.has(c.street)) continue;
      const score = dist(c) + c.rank * 1e-3;   // distance in m first; rank breaks ties (and picks the first)
      if (score > bestScore || (score === bestScore && c.key < best.key)) { best = c; bestScore = score; }
    }
    if (!best) return picked;
    picked.push(best); streets.add(best.street); left[best.group]--;
  }
}

// ---------- holidays ------------------------------------------------------------------------------------

// The City's "City of San Mateo Holiday Closures" calendar (PAGES.holidays, read 2026-12-13 month by month, January 2026
// to December 2027): every City holiday of 2026 but New Year's Day, and of 2027 only New Year's Day. The residential page:
// "We street clean every day of the year except for City Holidays". The calendar keeps the observed day (Independence
// Day 2026, a Saturday, is closed Friday July 3, not July 4).
export const HOLIDAYS_LISTED = {
  '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': "Presidents' Day", '2026-05-25': 'Memorial Day',
  '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day (observed)', '2026-09-07': 'Labor Day',
  '2026-11-11': 'Veterans Day', '2026-11-26': 'Thanksgiving', '2026-11-27': 'Day after Thanksgiving',
  '2026-12-25': 'Christmas', '2027-01-01': "New Year's Day",
};
// UNVERIFIED, not on the calendar: New Year's Day 2026 (before the calendar's first 2026 entry), and the rest of 2027 by
// 2026's list and its rule for a weekend holiday (a Saturday one kept the Friday before; a Sunday one, by the same
// federal rule, the Monday after). Christmas Eve and Cesar Chavez Day are not on the 2026 calendar and are left out.
export const HOLIDAYS_UNVERIFIED = {
  '2026-01-01': "New Year's Day",
  '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': "Presidents' Day", '2027-05-31': 'Memorial Day',
  '2027-06-18': 'Juneteenth (observed)', '2027-07-05': 'Independence Day (observed)', '2027-09-06': 'Labor Day',
  '2027-11-11': 'Veterans Day', '2027-11-25': 'Thanksgiving', '2027-11-26': 'Day after Thanksgiving',
  '2027-12-24': 'Christmas (observed)', '2027-12-31': "New Year's Day 2028 (observed)",
};
export const HOLIDAYS = Object.fromEntries(Object.entries({ ...HOLIDAYS_LISTED, ...HOLIDAYS_UNVERIFIED }).sort(([a], [b]) => a.localeCompare(b)));

// ---------- fetching ----------------------------------------------------------------------------------

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
async function getJSON(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const d = await r.json();
      if (d.error) throw new Error(`${url}: ${JSON.stringify(d.error)}`);
      return d;
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(2000 * i);
    }
  }
}
async function layer(url, params) {
  const out = [];
  for (let off = 0; ; off += 2000) {
    const d = await getJSON(`${url}/query?${new URLSearchParams({ ...params, resultOffset: off, resultRecordCount: 2000 })}`);
    out.push(...(d.features || []));
    if ((d.features || []).length < 2000 && !d.exceededTransferLimit) return out;
    await sleep(500);
  }
}
async function cached(file, refresh, fetcher) {
  const f = CACHE + file;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
async function edited(url) {
  const d = await getJSON(`${url}?f=json`);
  const t = d.editingInfo?.dataLastEditDate || d.editingInfo?.lastEditDate;
  return t ? new Date(t).toISOString().slice(0, 10) : null;
}

// ---------- the build ---------------------------------------------------------------------------------

const r6 = (v) => Math.round(v * 1e6) / 1e6;
const signText = (s) => `${s.route} ${s.day} ${s.week} ${s.time}`;
const todayText = (t) => `${t.route} ${t.day} ${t.week} ${t.time}`;
const todayCounted = (t) => `${todayText(t)} (${t.n} of ${t.of} parcels)`;

async function main() {
  const refresh = process.argv.includes('--refresh');
  const signed = await cached('signed-no-parking-2019.json', refresh, () => layer(SIGNED, { where: '1=1', outFields: 'FID,Route,Day_,Week,Time_,ST_NAME,Type', outSR: 4326, f: 'geojson', orderByFields: 'FID' }));
  const parcels = await cached('parcel-schedule.json', refresh, async () => (await layer(PARCELS, { where: '1=1',
    outFields: 'FID,STNAME,S_ROUTE,NEW_DAY,NEW_WEEK,SWEEP_TIME,TrashCat',
    returnGeometry: 'false', returnCentroid: 'true', outSR: 4326, f: 'json', orderByFields: 'FID' }))
    .map((f) => ({ ...f.attributes, c: f.centroid ? [+f.centroid.x.toFixed(6), +f.centroid.y.toFixed(6)] : null })));
  const streets = await cached('streets-2023.json', refresh, () => layer(STREETS, { where: '1=1',
    outFields: 'FID,STREET_ID,FACILITYID,FULL_NAME,PREFIX,ST_NAME,TYPE,FROM_ST,TO_ST,FR_ADD_L,TO_ADD_L,FR_ADD_R,TO_ADD_R,CLASSIFICA', outSR: 4326, f: 'geojson', orderByFields: 'FID' }));
  const dates = await cached('edited.json', refresh, async () => ({ signed: await edited(SIGNED), parcels: await edited(PARCELS), streets: await edited(STREETS) }));
  if (signed.length < 300 || parcels.length < 20000 || streets.length < 2000) throw new Error(`the layers changed: ${signed.length} signs, ${parcels.length} parcels, ${streets.length} streets`);
  for (const k of ['Route', 'Day_', 'Week', 'Time_', 'ST_NAME']) if (!(k in (signed[0].properties || {}))) throw new Error(`SignedNoParking has no ${k}`);
  for (const k of ['FACILITYID', 'FULL_NAME', 'FROM_ST', 'TO_ST', 'FR_ADD_L', 'CLASSIFICA']) if (!(k in (streets[0].properties || {}))) throw new Error(`Streets_8_9_23 has no ${k} (rerun with --refresh?)`);
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);

  for (const s of streets) s.key = streetKey(s.properties.FULL_NAME || s.properties.ST_NAME);
  const nearest = streetIndex(streets);
  // a block id: the centerline's FACILITYID ("ST-546"); one id is used twice in the layer, so a repeat takes its FID
  const idCount = {};
  for (const s of streets) idCount[s.properties.FACILITYID] = (idCount[s.properties.FACILITYID] || 0) + 1;
  const blockId = (s) => (idCount[s.properties.FACILITYID] > 1 ? `${s.properties.FACILITYID}/${s.properties.FID}` : s.properties.FACILITYID);

  // 1. today's schedule, side by side: each parcel on the nearest segment of its own street (80 m), on its side
  const today = new Map();                      // si|side → Map(record → count)
  let placed = 0;
  for (const p of parcels) {
    if (!p.c) continue;
    const r = nearest(p.c, streetKey(p.STNAME), 80);
    if (!r) continue;
    placed++;
    const k = r.si + '|' + r.side, rec = [p.S_ROUTE, p.NEW_DAY, p.NEW_WEEK, p.SWEEP_TIME].map((v) => String(v || '').trim()).join('|');
    if (!today.has(k)) today.set(k, new Map());
    today.get(k).set(rec, (today.get(k).get(rec) || 0) + 1);
  }
  const todayOf = (k) => {
    const m = today.get(k);
    if (!m) return null;
    const [rec, n] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    const [route, day, week, time] = rec.split('|');
    return { route, day, week, time, n, of: [...m.values()].reduce((a, b) => a + b, 0), rules: scheduleRules({ NEW_DAY: day, NEW_WEEK: week, SWEEP_TIME: time }) };
  };

  // 2. the signs, side by side
  const bySide = new Map();                     // si|side → { si, side, signs: [] }
  const unread = [], unplaced = [];
  for (const f of signed) {
    const p = f.properties, rules = signRules(p);
    if (!rules) { unread.push({ fid: p.FID, street: `${p.ST_NAME} ${p.Type}`.trim(), day: p.Day_, week: p.Week, time: p.Time_ }); continue; }
    const on = signSides(f, streetKey(p.ST_NAME, p.Type), nearest);
    if (!on.length) { unplaced.push({ fid: p.FID, street: `${p.ST_NAME} ${p.Type}`.trim() }); continue; }
    for (const { si, side, n, at } of on) {
      const k = si + '|' + side;
      if (!bySide.has(k)) bySide.set(k, { si, side, signs: [] });
      bySide.get(k).signs.push({ fid: p.FID, route: String(p.Route || '').trim(), day: p.Day_, week: p.Week, time: p.Time_, rules, n, at });
    }
  }

  // 3. each signed side: its sign, today's schedule there, its class
  const sides = [];
  for (const [k, e] of bySide) {
    const s = streets[e.si], p = s.properties, { main, others } = mainSign(e.signs), t = todayOf(k);
    const cls = CLASSES[compare(main.rules, t && t.rules)], ad = addressRange(p), nums = e.side === 'L' ? ad.L : ad.R;
    const g = lines(s.geometry).flat();
    // today's schedule on the other side of the same block: a hint where this side has no parcel
    const o = todayOf(e.si + '|' + (e.side === 'L' ? 'R' : 'L'));
    sides.push({ k, si: e.si, side: e.side, c: blockId(s), street: streetName(p.FULL_NAME), between: [p.FROM_ST, p.TO_ST].filter((x) => String(x || '').trim()).map(streetName).join(' - '),
      block: blockOf(nums), ad, label: compass(g, e.side, xy), cls, roadClass: String(p.CLASSIFICA || '').trim(), main, others, today: t, otherSideToday: o, at: main.at, g,
      points: e.signs.reduce((a, x) => a + x.n, 0) });
  }

  // 4. segments.json: one block per signed centerline segment, its signed sides with the 2019 signs' rules
  const blocks = new Map();
  for (const x of sides) {
    if (!blocks.has(x.si)) blocks.set(x.si, { c: x.c, s: x.street, l: x.between, ...(x.ad.n ? { n: x.ad.n } : {}), ...(x.ad.o ? { o: x.ad.o } : {}),
      g: x.g.map(([lo, la]) => [r6(lo), r6(la)]), d: [] });
    blocks.get(x.si).d.push([x.side, x.label, x.main.rules]);
  }
  const out = [...blocks.values()].map((b) => ({ ...b, d: b.d.sort((p, q) => p[0].localeCompare(q[0])) }))
    .sort((a, b) => a.c.localeCompare(b.c, 'en', { numeric: true }));
  const sources = [
    { name: 'SignedNoParking_10_2019, the City\'s street sweeping No Parking signs as of October 2019 (City of San Mateo ArcGIS)', url: SIGNED, edited: dates.signed, license: 'not stated', fetched: fetched('signed-no-parking-2019.json') },
    { name: 'Streets_8_9_23, street centerline (City of San Mateo ArcGIS)', url: STREETS, edited: dates.streets, license: 'not stated', fetched: fetched('streets-2023.json') },
    { name: 'StreeSweep_Times, today\'s schedule by parcel, read for the report only (City of San Mateo ArcGIS)', url: PARCELS, edited: dates.parcels, license: 'not stated', fetched: fetched('parcel-schedule.json') },
  ];
  const sideCount = out.reduce((a, b) => a + b.d.length, 0), ruleCount = out.reduce((a, b) => a + b.d.reduce((t, [, , r]) => t + r.length, 0), 0);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { city: 'san-mateo', time_zone: 'America/Los_Angeles', generated: new Date().toISOString(), preview: 'local only: the 2019 signs, to be checked on Street View', sources: sources.slice(0, 2), blocks: out.length, sides: sideCount,
      format: 'b[] = {c: Streets_8_9_23 FACILITYID, s: street, l: cross streets, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [jsDow, from, to, weeksMask (31 = every week, 5 = 1st and 3rd, 10 = 2nd and 4th), monthsMask (0 = all year), flags (0: City holidays stop it, no tow)], from the 2019 sign' },
    b: out }));

  // 5. city.json
  let w = 180, s = 90, e = -180, nn = -90;
  for (const b of out) for (const [lo, la] of b.g) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); nn = Math.max(nn, la); }
  const city = {
    id: 'san-mateo', name: 'San Mateo', region: 'California', tz: 'America/Los_Angeles',
    center: [37.5647, -122.3232], zoom: 15,   // downtown (B St and 3rd Ave), the most posted blocks: Monday, Wednesday and Friday mornings
    bounds: [[+(s - 0.002).toFixed(4), +(w - 0.002).toFixed(4)], [+(nn + 0.002).toFixed(4), +(e + 0.002).toFixed(4)]],
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: '$41', tow: 'no', fineSource: PAGES.residential,
    agency: 'City of San Mateo Public Works', scheduleUrl: PAGES.residential,
    sources: sources.slice(0, 2),
    words: {
      rule: 'Only streets posted with a No Parking sign for the street sweeper get a ticket. This map shows the posted streets as of the City\'s 2019 sign survey, with the day and hours those signs gave; the posted sign wins.',
      afterpass: 'All year, except City holidays. $41 ticket, no tow. These are the 2019 signs: if the sign on your block says otherwise, the sign wins.',
      dataNotes: 'Which streets are posted, and their days and hours, come from the City\'s 2019 sign survey (its map of street sweeping No Parking signs, last edited October 2019), placed on the City\'s street centerlines. The City has changed its sweeping routes since, and its 2026 schedule gives other hours or days on most of these blocks, so read the sign on your block: the posted sign wins. Streets without signs are swept too, but get no ticket, and are not shown.',
      source: 'the City\'s 2019 sign survey',
    },
  };
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1));

  // 6. the Street View check list. Groups: downtown's sides (route DT, 4 to 6 AM on the 2019 signs, 3 to 5 AM today),
  // then each class elsewhere. A candidate has at least 8 points of sign (35 m) and, where it is compared, at least 3
  // parcels, most of them on one record (a side's "today" read from one parcel is too thin to settle anything). Rank:
  // an arterial or collector first (Google drives them more often, so their imagery is newer), then the sign's length.
  const DOWNTOWN = (x) => x.main.route === 'DT';   // "STORE", the other Monday, Wednesday and Friday 4 to 6 AM route, is Hillsdale (25th to 43rd Ave)
  const groupOf = (x) => (DOWNTOWN(x) && x.cls === CLASSES['hours differ'] ? 'downtown' : x.cls);
  const QUOTAS = { downtown: 2, [CLASSES.agree]: 3, [CLASSES['hours differ']]: 4, [CLASSES['days differ']]: 4, [CLASSES['no schedule']]: 2 };
  const roadRank = { Arterial: 2, Collector: 1 };
  const solid = (x) => x.points >= 8 && (!x.today || (x.today.n >= 3 && x.today.n / x.today.of >= 0.6 && x.today.rules));
  const candidates = sides.filter(solid).map((x) => ({ key: x.k, group: groupOf(x), street: x.street, xy: xy(x.at), rank: (roadRank[x.roadClass] || 0) + Math.min(1, x.points / 40), x }));
  const checks = pickChecks(candidates, QUOTAS).map(({ group, x }) => ({
    group, class: x.cls, street: x.street, block: x.block, between: x.between, side: `${x.label} (${x.side})`, roadClass: x.roadClass || null,
    latlng: [r6(x.at[1]), r6(x.at[0])], streetView: streetViewUrl(x.at, bearing(x.g), x.side),
    sign2019: signText(x.main),
    today: x.today ? todayCounted(x.today) : null,
    ...(x.today ? {} : { otherSideToday: x.otherSideToday ? todayText(x.otherSideToday) : null }),
    read: whatToRead(x.main.rules, x.today && x.today.rules, !x.today && x.otherSideToday && x.otherSideToday.rules),
    segment: x.c,
  }));

  // 7. report.json
  const n = (cls) => sides.filter((x) => x.cls === cls).length;
  const compared = sides.length - n(CLASSES['no schedule']);
  const byStreet = (list) => Object.entries(list.reduce((m, x) => { m[x.street] = (m[x.street] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([st, c]) => `${st} (${c})`);
  const pairs = {};
  for (const x of sides) if (x.today) { const k = `${x.main.time} | ${x.today.time}`; pairs[k] = (pairs[k] || 0) + 1; }
  // what a car parked by the 2019 map would meet if the signs read like today's schedule instead
  const risk = { todayStartsEarlier: 0, todayStartsLater: 0, otherDays: n(CLASSES['days differ']) };
  const hour = (v) => (typeof v === 'string' ? +v.split(':')[0] + +v.split(':')[1] / 60 : v);
  for (const x of sides) if (x.cls === CLASSES['hours differ']) { if (hour(x.today.rules[0][1]) < hour(x.main.rules[0][1])) risk.todayStartsEarlier++; else risk.todayStartsLater++; }
  const report = {
    generated: new Date().toISOString(),
    built: 'local preview, not public and not deployed',
    preview: 'The map shows only the sides the City\'s 2019 sign layer (SignedNoParking_10_2019) lists as posted, with the day, weeks and hours of those signs. '
      + `Today's schedule (StreeSweep_Times, edited ${dates.parcels}) disagrees with them on ${Math.round(100 * (n(CLASSES['hours differ']) + n(CLASSES['days differ'])) / Math.max(1, compared))}% of the sides where both can be compared, `
      + 'so the preview exists to be checked on Street View (checkList) while the City is asked which streets are posted today and with what hours (email of 2026-12-13, no answer yet).',
    rule: { posted: 'Some high traffic streets are posted with a "No Parking" sign that states the time and day of the week the street vacuum comes through. The Police Department will issue citations for violations of the posted restrictions.',
      unposted: 'Most neighborhood routes do not have signage restricting parking during street cleaning ... We ask residents to voluntarily move their cars.',
      fine: '$41 ("The violation fine is $41.00")', tow: 'none mentioned', holidays: 'We street clean every day of the year except for City Holidays.', source: PAGES.residential,
      expansion: 'In 2018 the City changed routes by trash generation and proposed more parking restriction signs on red/high generation streets (' + PAGES.improvements + '); which signs went up is not published beyond the 2019 layer.' },
    sources: [...sources, { name: 'City of San Mateo Holiday Closures calendar', url: PAGES.holidays, fetched: '2026-12-13' }, { name: 'Residential Street Cleaning', url: PAGES.residential, fetched: '2026-12-13' }],
    input: { signedPieces: signed.length, signedStreets: new Set(signed.map((f) => `${f.properties.ST_NAME} ${f.properties.Type}`.trim())).size,
      signsByHours: Object.fromEntries(Object.entries(signed.reduce((m, f) => { m[f.properties.Time_] = (m[f.properties.Time_] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1])),
      parcels: parcels.length, parcelsPlaced: placed, centerlineSegments: streets.length,
      scheduleByTime: Object.fromEntries(Object.entries(parcels.reduce((m, p) => { const k = String(p.SWEEP_TIME || '').trim() || '(blank)'; m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1])) },
    output: { blocks: out.length, sides: sideCount, rules: ruleCount, oddSideKnown: out.filter((b) => b.o).length,
      byRoadClass: sides.reduce((m, x) => { m[x.roadClass || '(none)'] = (m[x.roadClass || '(none)'] || 0) + 1; return m; }, {}) },
    placement: { method: 'Each signed piece is drawn 5 to 12 m off the centerline, along the curb: sampled every 5 m and put on the nearest centerline segment of its street (25 m) and on that side; a side counts with 3 points or a fifth of the piece (signSides). '
      + 'Each parcel goes on the nearest segment of its street (80 m), on its side; today\'s schedule for a side is its parcels\' most common record.',
      unreadSigns: unread, unplacedSigns: unplaced,
      sidesWithTwoReadings: sides.filter((x) => x.others.length).map((x) => ({ street: x.street, between: x.between, side: x.label, kept: `${signText(x.main)} (${x.main.n} points)`, left: x.others.map((o) => `${signText(o)} (${o.n} points)`) })),
      shortSides: sides.filter((x) => x.points <= 4).map((x) => ({ street: x.street, between: x.between, side: x.label, points: x.points, sign: signText(x.main) })),
      shortSidesNote: 'Sides reached by only 3 or 4 points (15 to 20 m of sign) are kept, as signSides counts them; they may be the end of a sign on the next block.' },
    classes: {
      method: 'Each signed side against today\'s schedule on the same side (compare): same days, weeks and hours; same days and weeks, other hours; other days or weeks; or no parcel on that side to compare.',
      counts: Object.fromEntries(Object.values(CLASSES).map((c) => [c, n(c)])),
      disagreeOfCompared: `${n(CLASSES['hours differ']) + n(CLASSES['days differ'])} of ${compared}`,
      // most "other days or weeks" keep the weekday: North Central's SPT and SPW signs say 1st and 3rd, today every week
      otherDaysOrWeeks: sides.filter((x) => x.cls === CLASSES['days differ']).reduce((m, x) => {
        const k = x.main.rules.map((r) => r[0]).join() === x.today.rules.map((r) => r[0]).join() ? 'sameWeekdayOtherWeeks' : 'otherWeekday';
        m[k]++; return m;
      }, { sameWeekdayOtherWeeks: 0, otherWeekday: 0 }),
      // were the sides swapped? an "other days or weeks" side whose OTHER side's schedule today has the sign's days
      sideFlipCheck: `${sides.filter((x) => x.cls === CLASSES['days differ'] && x.otherSideToday && x.otherSideToday.rules && compare(x.main.rules, x.otherSideToday.rules) !== 'days differ').length} of ${n(CLASSES['days differ'])} "other days or weeks" sides would match on the other side of the street: the disagreement is not a placement error`,
      downtown: { sides: sides.filter(DOWNTOWN).length, ...Object.fromEntries(Object.values(CLASSES).map((c) => [c, sides.filter((x) => DOWNTOWN(x) && x.cls === c).length])) },
      signHoursVsTodaysHours: Object.fromEntries(Object.entries(pairs).sort((a, b) => b[1] - a[1])),
      streets: Object.fromEntries(Object.values(CLASSES).map((c) => [c, byStreet(sides.filter((x) => x.cls === c))])),
    },
    ifSignsReadLike2019: `The map as built: ${sideCount} sides on ${out.length} blocks, ${ruleCount} rules, all from the 2019 signs. It would still need the City's word that no posted street was added or removed since 2019, and the hours of the 4 short sides and the 2 sides with two readings (placement).`,
    ifSignsReadLikeToday: `The same ${sideCount} signed sides, rebuilt with today's schedule where a parcel gives one: ${n(CLASSES.agree)} unchanged, ${n(CLASSES['hours differ'])} take today's hours `
      + `(today starts earlier on ${risk.todayStartsEarlier} of them, later on ${risk.todayStartsLater}), ${n(CLASSES['days differ'])} take today's day or weeks, and the ${n(CLASSES['no schedule'])} with no parcel (mostly downtown and commercial frontage) have no schedule from the City's data and would stay off or wait for the City. `
      + 'Signs that read like today would also mean the City re-signed streets after 2019, so the list of posted streets may have changed too (the 2018 plan proposed more signs): the 2019 layer could then no longer say which streets are posted, and the map would wait for the City\'s list.',
    riskOfThe2019Map: `If the signs read like today's schedule, the preview is wrong on ${n(CLASSES['hours differ']) + n(CLASSES['days differ'])} sides: on ${risk.todayStartsEarlier} the posted window starts earlier than the map says (a car moved by the map's time could already be ticketed), on ${risk.otherDays} the day or weeks are other ones (no alert on the ticketed day).`,
    checkList: {
      purpose: 'Do today\'s signs read like the 2019 layer, or like today\'s schedule? Each side below is one where the two can be told apart (or, for "same as today" and "no parcel to compare", a control that the posted sign is there at all).',
      method: `Up to ${Object.values(QUOTAS).reduce((a, b) => a + b, 0)} sides (pickChecks): ${Object.entries(QUOTAS).map(([g, q]) => `${q} ${g}`).join(', ')}; each the side farthest from those already picked, one per street, arterials and collectors and well signed sides first. latlng is a point of the 2019 sign line, along the curb; streetView opens the nearest panorama facing that curb.`,
      imagery: 'Street View shows its capture date (bottom of the panorama). A sign that reads like today\'s schedule settles it whatever the date (the signs were changed by then). A sign that reads like 2019 counts only if the image is recent (2023 or later): it could have been replaced since. Images before October 2019 say nothing about today. Look first at the sides marked lookFirst (arterials, collectors and downtown, which Google drives most often).',
      // look first, then by group; the sort is stable, so pick order holds within a group
      sides: checks.map((c) => ({ ...c, lookFirst: c.group === 'downtown' || c.roadClass === 'Arterial' || c.roadClass === 'Collector' }))
        .sort((a, b) => b.lookFirst - a.lookFirst || Object.keys(QUOTAS).indexOf(a.group) - Object.keys(QUOTAS).indexOf(b.group)),
    },
    holidays: { listed: HOLIDAYS_LISTED, unverified: HOLIDAYS_UNVERIFIED, source: PAGES.holidays,
      note: 'The calendar lists every City holiday of 2026 but New Year\'s Day, and of 2027 only New Year\'s Day; the rest of 2027 follows 2026\'s list and its observed day rule, unverified. Whether the signs stop on City holidays (an "except holidays" line) is not known.' },
    sides: sides.map((x) => ({ segment: x.c, street: x.street, between: x.between, block: x.block, side: `${x.label} (${x.side})`, class: x.cls,
      sign2019: signText(x.main), today: x.today ? todayCounted(x.today) : null,
      latlng: [r6(x.at[1]), r6(x.at[0])] })).sort((a, b) => a.street.localeCompare(b.street) || a.segment.localeCompare(b.segment, 'en', { numeric: true }) || a.side.localeCompare(b.side)),
    ticketCheck: 'San Mateo publishes no parking citations, so no cross-check.',
    questionsForTheCity: [
      'Which streets are posted with street sweeping "No Parking" signs today? Is the SignedNoParking_10_2019 layer still current, or is there a newer one?',
      'On posted streets, do the signs show the hours in StreeSweep_Times (SWEEP_TIME) or other hours? Downtown signs in the 2019 layer say 4-6 AM, today\'s schedule 3-5 AM.',
      'Are the 2018 "proposed new signage" streets (red, high trash generation) all posted now?',
      'Which City holidays stop street sweeping and its ticketing in 2027?',
      'Is the fine still $41, and are cars ever towed for street sweeping?',
    ],
    asked: 'Email to StreetSweeping@cityofsanmateo.org on 2026-12-13; no answer yet.',
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');

  log(`${signed.length} signed pieces → ${sides.length} signed sides on ${out.length} blocks, ${ruleCount} rules; ${unread.length} unread, ${unplaced.length} unplaced`);
  log(`classes: ${Object.values(CLASSES).map((c) => `${c} ${n(c)}`).join(', ')}`);
  log(`${placed} of ${parcels.length} parcels placed; ${checks.length} sides on the Street View list`);
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/san-mateo/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
