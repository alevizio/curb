#!/usr/bin/env node
// Duluth, Minnesota for CURB (built 2026-12-14, public the same day with the weekly view: scripts/cities/public.mjs; research in
// docs/multi-city/duluth.md).
//
// The rule, City Code Sec. 33-97.8 (alternate side parking), as the City's own summary of its ordinances quotes it: "Except
// where signs direct otherwise, all vehicles parked on streets in Duluth must observe the alternate side parking program to
// enable street cleaning, plowing, and other maintenance. All vehicles must be parked on the side of the street designated
// for parking for the week with house numbers that are either odd or even, see http://www.duluthmn.gov/ for the designation
// of "odd" or "even" side parking for the week. The following week vehicles must be parked on the opposite side of the
// street. Every Sunday between the hours 4:00 p.m. and 8:00 p.m. shall be a changeover period and the provisions of this
// Section shall not be in force during such time". The City: "in effect 24/7 year-round by default unless a particular block
// has parking-related signage stipulating otherwise". Its calendar names each Monday to Sunday week ODD or EVEN (typed below).
//
// What this build reads (raw downloads cached in private/cache/duluth/):
//
//   1. U.S. Census Bureau TIGER/Line 2026, St. Louis County (27137): EDGES and ADDRFEAT. Not copyrighted, credit the Census
//      Bureau. A CURB block is one TIGER edge; its TLID is `c`. Its house number ranges give the odd side.
//   2. TIGER/Line 2026 places, Minnesota: Duluth's city limits (GEOID 2717000). A side is in the city when a point 8 m out
//      from the middle of its block is.
//   3. The City's street map (One_Way_Street_Map, City of Duluth GIS Office; no license stated): its AlternateSideParking
//      field, Y or N, says which streets the City counts in the program. A TIGER block takes the field of the City streets
//      it runs along. Only that choice is kept: nothing from the layer is published.
//   4. The City's Pay By Plate zones (metered parking; no license stated): a side inside one is left out (its meters and
//      signs direct otherwise). The City's Parking Permit Areas are only counted, for the report.
//   5. OpenStreetMap address points (Overpass API, ODbL): house numbers along a block settle its odd side where TIGER has
//      no ranges, and overrule TIGER where three or more houses disagree with it. Only the decision is kept, and that
//      parity data is offered under the ODbL with credit (ODBL below, as Rochester's; owner 2026-12-14).
//   6. The City's address points (no license stated): a CHECK only. Where they put the odd side across the street from the
//      side decided above, the block is left out. Nothing from them is published.
//
// Run: node scripts/cities/duluth.mjs [--refresh]   (Node 18+)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzip, dbf, shp, streetKey, tigerOdd, housesOdd, pointCount, decideOdd, inRings } from './rochester-mn.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ID = 'duluth';
const OUT = ROOT + `data/${ID}/`;
const CACHE = process.env.CURB_CACHE_DIR || ROOT + `private/cache/${ID}/`;
const REFRESH = process.argv.includes('--refresh');
const UA = 'curb-city-build (+https://curb.guide)';
const log = (...a) => console.error(`[${ID}]`, ...a);

const TIGER = 'https://www2.census.gov/geo/tiger/TIGER2026/';
const CITY_GIS = 'https://utility.arcgis.com/usrsvcs/servers/';
export const SOURCES = {
  edges: TIGER + 'EDGES/tl_2026_27137_edges.zip',
  addrfeat: TIGER + 'ADDRFEAT/tl_2026_27137_addrfeat.zip',
  places: TIGER + 'PLACE/tl_2026_27_place.zip',
  overpass: 'https://overpass-api.de/api/interpreter',
  streets: CITY_GIS + '53f4feb657d740d9ae5a1d9d0b863856/rest/services/GeneralUse/One_Way_Street_Map/MapServer/0',
  payZones: CITY_GIS + 'c9f5f49e12b048a0972a5826a5a0fcdb/rest/services/Parking/ParkingPayByPlateService/MapServer/0',
  permitAreas: CITY_GIS + '42fcd2946c334dd4bfca784721661c63/rest/services/Parking/PermitParkingLocationService/MapServer/0',
  addresses: CITY_GIS + 'b1f0cdfa3d73495c96c7ac10f0d3fcc6/rest/services/GeneralUse/AddressPointsNew/MapServer/1',
};
const DULUTH = '2717000';   // TIGER place GEOID: Duluth city, Minnesota
const BBOX = [-92.32, 46.63, -91.9, 46.9];   // w, s, e, n: the city limits and a margin (the basemap's box too)

// ---------- facts (checked 2026-12-14; sources in city.json and docs/multi-city/duluth.md) -----------------------------

const CAL_PAGE = 'https://duluthmn.gov/parking/alternate-side-parking/';
/* The City's calendar, typed from its Alternate Side Parking page (CAL_PAGE, read 2026-12-14): each month's rows as the page
   prints them, [first day, last day, 'ODD' | 'EVEN']. "On calendar days listed as EVEN parking, motorists should park on the
   EVEN numbered side of streets." The page lists November 2026 to October 2027; type the next year's rows before the last
   ones run out (scripts/cities/duluth.test.mjs fails from October 1, 2027). */
export const CALENDAR = {
  '2026-11': [[1, 1, 'ODD'], [2, 8, 'EVEN'], [9, 15, 'ODD'], [16, 22, 'EVEN'], [23, 29, 'ODD'], [30, 30, 'EVEN']],
  '2026-12': [[1, 6, 'EVEN'], [7, 13, 'ODD'], [14, 20, 'EVEN'], [21, 27, 'ODD'], [28, 31, 'EVEN']],
  '2027-01': [[1, 3, 'EVEN'], [4, 10, 'ODD'], [11, 17, 'EVEN'], [18, 24, 'ODD'], [25, 31, 'EVEN']],
  '2027-02': [[1, 7, 'ODD'], [8, 14, 'EVEN'], [15, 21, 'ODD'], [22, 28, 'EVEN']],
  '2027-03': [[1, 7, 'ODD'], [8, 14, 'EVEN'], [15, 21, 'ODD'], [22, 28, 'EVEN'], [29, 31, 'ODD']],
  '2027-04': [[1, 4, 'ODD'], [5, 11, 'EVEN'], [12, 18, 'ODD'], [19, 25, 'EVEN'], [26, 30, 'ODD']],
  // "24th-31st: ODD Parking", then "June 1st-6th: EVEN": eight days, Monday to Monday (Memorial Day). The code changes sides
  // every Sunday and May 2026's Memorial Day week was Monday to Sunday, so the build reads May 31 as the EVEN week's first
  // day and reports the row (calendarWeeks, report.json calendar.disagreements; a question for the City).
  '2027-05': [[1, 2, 'ODD'], [3, 9, 'EVEN'], [10, 16, 'ODD'], [17, 23, 'EVEN'], [24, 31, 'ODD']],
  '2027-06': [[1, 6, 'EVEN'], [7, 13, 'ODD'], [14, 20, 'EVEN'], [21, 27, 'ODD'], [28, 30, 'EVEN']],
  '2027-07': [[1, 4, 'EVEN'], [5, 11, 'ODD'], [12, 18, 'EVEN'], [19, 25, 'ODD'], [26, 31, 'EVEN']],
  '2027-08': [[1, 1, 'EVEN'], [2, 8, 'ODD'], [9, 15, 'EVEN'], [16, 22, 'ODD'], [23, 29, 'EVEN'], [30, 31, 'ODD']],
  '2027-09': [[1, 5, 'ODD'], [6, 12, 'EVEN'], [13, 19, 'ODD'], [20, 26, 'EVEN'], [27, 30, 'ODD']],
  '2027-10': [[1, 3, 'ODD'], [4, 10, 'EVEN'], [11, 17, 'ODD'], [18, 24, 'EVEN'], [25, 31, 'ODD']],
};
// The Sunday changeover: both sides are legal from 4 PM to 8 PM; at 8 PM the coming week's side takes over. The alert goes out
// at 3 PM that Sunday, for a watched side that closes at 8 PM (owner pick 2026-12-14, "Weekly view").
export const CHANGE = { from: 16, to: 20, alert: 15 };
// Flags: 1 = holidays too (the code has no holiday exception and the calendar runs through them), 2 = towable (the City:
// "a parking ticket and getting their vehicle towed"), 4 = a side-switching rule, applied while data/duluth/winter.json says
// the City enforces it (all year: written once, on).
export const FLAGS = 7;
/* A side's rule: closed from 8 PM on each Sunday of its list until 4 PM a week later (city.json winter.weekly, the weekly mode
   of the winter view: lib/city.js weekAt and weekSide). The window [20, 24] is the closing's first evening, where the alerts and
   the calendar arm it; the week comes from the mode. The side with odd numbers closes in EVEN weeks (cars park on the even
   side), so it names the list `even`; the even side names `odd`. */
export const rulesFor = (parity) => [[-1, CHANGE.to, 24, 0, 0, FLAGS, parity === 'odd' ? 'even' : 'odd']];

// How the page shows the rule, for report.json (docs/multi-city/duluth.md, "The rule on the page")
const PAGE = {
  view: 'the weekly mode of the winter view (city.json winter.weekly; lib/winter-ui.js, lib/notify-core.js weeklyPlan; owner pick 2026-12-14, "Weekly view")',
  plate: 'this week\'s side from the calendar\'s lists ("This week: park on the even side", "Switch Sun Dec 20, 4 to 8 PM"); in the Sunday changeover "Either side until 8 PM" and the coming week\'s side',
  sides: 'a side closed this week red, "No parking until Sun 4 PM"; the open side green, "Park until Sun 8 PM"; in the changeover the side that closes at 8 PM amber, "Move by 8 PM tonight"',
  alerts: 'one push a week for a watched side, Sunday at 3 PM before it closes at 8 PM ("Switch to the even side by 8 PM tonight"); none on the other days',
};

export const CITY = { id: ID, name: 'Duluth', region: 'Minnesota', tz: 'America/Chicago', center: [46.8051, -92.0866], zoom: 15 };   // Endion and Chester Park, east of downtown: the most block sides near the center
// No holiday changes the rule (the code names none, and the calendar's weeks run through every holiday), so none is listed.
export const HOLIDAYS = {};
const FINES_PAGE = 'https://duluthmn.gov/parking/parking-tickets/fines/';
const ON_STREET_PAGE = 'https://duluthmn.gov/parking/on-street-parking/';
const ORDINANCES_2026 = 'https://duluthmn.gov/media/ky1fw122/selected-city-ordinances-2026.pdf';
const CODE_URL = 'https://library.municode.com/mn/duluth/codes/legislative_code';
const SNOW_PAGE = 'https://duluthmn.gov/snow/';
const WINTER_RULES_2024 = 'https://web.archive.org/web/20240615232723/https://duluthmn.gov/snow/winter-parking-rules/';
const TIGER_PAGE = 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html';
// OpenStreetMap's houses decide or confirm some blocks' odd side, so the parity data derives from an ODbL database: it is
// offered under the ODbL, credited (owner, 2026-12-14: share-alike sources are fine). In segments.json _meta and report.json.
export const ODBL = 'The odd and even sides (segments.json: each block\'s `o` and its rules\' "odd" or "even" list; report.json: parity) are partly derived from OpenStreetMap address points, © OpenStreetMap contributors, and that parity data is available under the Open Database License 1.0 (ODbL, https://opendatacommons.org/licenses/odbl/1-0/). Streets, cross streets and house number ranges: U.S. Census Bureau TIGER/Line 2026, not copyrighted.';
const CITY_LATE = {
  holidaysSource: CAL_PAGE,
  holidayRule: 'all',
  fine: '$36', tow: 'sometimes', fineSource: FINES_PAGE,
  agency: 'City of Duluth Parking Services',
  scheduleUrl: CAL_PAGE,
  portal: CAL_PAGE,
  credit: 'Streets and house number ranges from the U.S. Census Bureau (TIGER/Line 2026); some odd and even sides © OpenStreetMap contributors',
  creditUrl: TIGER_PAGE,
  words: {
    what: 'alternate side parking',
    tagline: 'each week\'s side of every street',
    source: 'the City\'s parking calendar',
    rule: 'All year, park on the side the City\'s calendar names for the week: odd house numbers in ODD weeks, even house numbers in EVEN weeks. Sunday from 4 to 8 PM both sides are fine; from 8 PM the other side closes for the week.',
    afterpass: 'A closed side stays closed all week, from 8 PM Sunday to 4 PM the next Sunday. A $36 ticket, and the City can tow. A snow emergency moves cars to the plowed side, which this map doesn\'t show. Posted signs come first.',
    dataNotes: 'The weeks follow the City\'s alternate side parking calendar, on the streets the City\'s street map marks for it. Streets and house number ranges come from the U.S. Census Bureau\'s TIGER/Line files; where OpenStreetMap addresses showed the odd numbers on the other side, the houses decided. Metered curbs are left out.',
    alerts: 'Alerts and calendar reminders run on Duluth time: one alert on the Sunday your side closes, at 3 PM, before the 8 PM switch.',
  },
  // the share card's sign (scripts/cities/og-city.mjs): the rule in the calendar's words, not a no parking rule's dates
  og: {
    h1: 'Know where to<br>park in Duluth', sub: 'Duluth alternate side parking, block by block: each week\'s side of every street, with alerts.',
    from: 'from the City\'s parking calendar', no: 'ALTERNATE SIDE', days: 'SWITCH SIDES SUNDAY',
    time: '4 <small>P.M.</small> <span class="to">to</span> 8 <small>P.M.</small>', tow: '', plate: 'Even side <em>this week</em>',
  },
};

// ---------- the calendar -------------------------------------------------------------------------------------------------

const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
const shiftIso = (iso, n) => isoOf(Date.parse(iso + 'T12:00:00Z') + n * 864e5);
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
// Every date of the calendar and its week's name ('ODD' | 'EVEN'), from the typed rows: each date once, none missing
export function calendarDays(cal = CALENDAR) {
  const days = new Map();
  for (const [ym, rows] of Object.entries(cal)) {
    const [y, m] = ym.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (const [a, b, park] of rows) {
      if (!(a >= 1 && b >= a && b <= last) || !/^(ODD|EVEN)$/.test(park)) throw new Error(`calendar ${ym}: bad row ${a}-${b} ${park}`);
      for (let d = a; d <= b; d++) {
        const iso = `${ym}-${String(d).padStart(2, '0')}`;
        if (days.has(iso)) throw new Error(`calendar: ${iso} twice`);
        days.set(iso, park);
      }
    }
  }
  const all = [...days.keys()].sort();
  for (let i = 1; i < all.length; i++) if (shiftIso(all[i - 1], 1) !== all[i]) throw new Error(`calendar: a gap after ${all[i - 1]}`);
  return new Map(all.map((iso) => [iso, days.get(iso)]));
}
/* The City's weeks, Monday to Sunday (the code changes sides every Sunday): each named by most of its days. A day whose row
   says otherwise is a disagreement (May 31, 2027). The weeks must alternate ("The following week vehicles must be parked on
   the opposite side of the street"). */
export function calendarWeeks(days = calendarDays()) {
  const weeks = new Map();
  for (const [iso, park] of days) {
    const monday = shiftIso(iso, -((weekday(iso) + 6) % 7));
    if (!weeks.has(monday)) weeks.set(monday, { monday, sunday: shiftIso(monday, 6), days: [] });
    weeks.get(monday).days.push([iso, park]);
  }
  const out = [], disagreements = [];
  for (const w of [...weeks.values()].sort((a, b) => a.monday.localeCompare(b.monday))) {
    const odd = w.days.filter(([, p]) => p === 'ODD').length, even = w.days.length - odd;
    if (odd === even) throw new Error(`calendar: the week of ${w.monday} is half ODD, half EVEN`);
    w.park = odd > even ? 'ODD' : 'EVEN';
    for (const [iso, p] of w.days) if (p !== w.park) disagreements.push({ date: iso, calendar: p, week: w.park, weekOf: w.monday });
    if (out.length && out[out.length - 1].park === w.park) throw new Error(`calendar: the weeks of ${out[out.length - 1].monday} and ${w.monday} are both ${w.park}`);
    out.push(w);
  }
  return { weeks: out, disagreements };
}
// The two lists, the switches: the Sundays an ODD week begins on (at 8 PM; the even side, whose rule names `odd`, closes until
// 4 PM the next Sunday) and the Sundays an EVEN week begins on, each only within the calendar's own dates
export function weekLists(weeks = calendarWeeks().weeks, days = calendarDays()) {
  const L = { odd: [], even: [] };
  for (const w of weeks) { const eve = shiftIso(w.monday, -1); if (days.has(eve)) L[w.park === 'ODD' ? 'odd' : 'even'].push(eve); }
  return L;
}
// city.json `winter`: the calendar's first and last dates, the rules' window (each closing's first evening) and the weekly mode:
// the changeover, the alert's hour and the switches (lib/city.js weekAt reads the week's side from them)
export function winterOf(lists = weekLists(), days = calendarDays()) {
  const all = [...days.keys()];
  return { from: all[0], to: all[all.length - 1], start: CHANGE.to, end: 24, weekly: { ...CHANGE, odd: lists.odd, even: lists.even } };
}

// ---------- geometry (meters around Duluth) ------------------------------------------------------------------------------

const LAT0 = 46.78, LON0 = -92.1, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const lonlat = ([x, y]) => [x / KX + LON0, y / KY + LAT0];
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
// A line in meters: its length, and the point `s` meters along it with the line's direction there
function walk(c) {
  const P = c.map(xy), seg = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1]));
  const at = (s) => {
    let i = 0;
    while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; }
    const len = seg[i] || 1, t = seg[i] ? s / seg[i] : 0;
    return { p: [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t], d: [(P[i + 1][0] - P[i][0]) / len, (P[i + 1][1] - P[i][1]) / len] };
  };
  return { total: seg.reduce((a, b) => a + b, 0), at };
}
export const lineLength = (c) => walk(c).total;
const middle = (c) => { const { total, at } = walk(c); return at(total / 2); };
// Points every `step` meters along a line (its ends trimmed), each with the line's direction there; the middle alone for a
// line too short to trim
export function samples(c, step = 5, trim = 4) {
  const { total, at } = walk(c);
  if (total <= 2 * trim) return [at(total / 2)];
  const out = [];
  for (let s = trim; s <= total - trim + 1e-9; s += step) out.push(at(s));
  return out;
}
// A point `m` meters out on one side of a line's middle, as [lng, lat]
export function sidePoint(c, side, m = 8) {
  const { p, d } = middle(c), s = side === 'L' ? 1 : -1;
  return lonlat([p[0] - d[1] * m * s, p[1] + d[0] * m * s]);
}
// A grid of line pieces (meters), to find the lines near a point
function lineGrid(lines, reach, cellSize = 50) {
  const grid = new Map(), cell = (v) => Math.floor(v / cellSize);
  lines.forEach((c, li) => {
    const P = c.map(xy);
    for (let i = 1; i < P.length; i++) {
      const [x1, y1] = P[i - 1], [x2, y2] = P[i];
      for (let cx = cell(Math.min(x1, x2) - reach); cx <= cell(Math.max(x1, x2) + reach); cx++)
        for (let cy = cell(Math.min(y1, y2) - reach); cy <= cell(Math.max(y1, y2) + reach); cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, li]);
        }
    }
  });
  return (p) => grid.get(cell(p[0]) + ',' + cell(p[1])) || [];
}
// Where a point (meters) falls along a piece: distance, the piece's position t (0 to 1), the side ('L' | 'R'), and the
// cosine of the angle between the piece and a direction
function along([x1, y1, x2, y2], p) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return null;
  const t = ((p[0] - x1) * dx + (p[1] - y1) * dy) / l2, tc = Math.max(0, Math.min(1, t));
  return { t, dist: Math.hypot(p[0] - x1 - tc * dx, p[1] - y1 - tc * dy), side: dx * (p[1] - y1) - dy * (p[0] - x1) > 0 ? 'L' : 'R', cos: (d) => (dx * d[0] + dy * d[1]) / Math.sqrt(l2) };
}

/* Which designation a TIGER block takes from the City's streets: each of its samples goes to the nearest City street within
   MATCH_M that runs parallel to it (within about 30 degrees), and the block takes the value ('Y', 'N' or 'none' for a street
   the City leaves blank) that half of its samples or more share. null when no value reaches half, or two tie (an unmatched
   or mixed block). */
export const MATCH_M = 15;
export function designation(values) {
  const n = values.length, tally = {};
  for (const v of values) if (v) tally[v] = (tally[v] || 0) + 1;
  const [a, b] = Object.entries(tally).sort((x, y) => y[1] - x[1]);
  return a && a[1] >= n / 2 && !(b && b[1] === a[1]) ? a[0] : null;
}

// ---------- fetching ----------------------------------------------------------------------------------------------------

async function fetchRetry(url, init = {}, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers || {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return r;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((res) => setTimeout(res, 5000 * i));
    }
  }
}
async function cachedFile(name, url) {
  const f = CACHE + name;
  if (REFRESH || !fs.existsSync(f)) {
    log(`downloading ${url}…`);
    const buf = Buffer.from(await (await fetchRetry(url)).arrayBuffer());
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(f, buf);
  }
  return fs.readFileSync(f);
}
async function cachedJson(name, fetcher) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
// An ArcGIS map service layer's features, page by page (the server's page size)
async function features(url, outFields, page = 1000) {
  const out = [];
  for (let off = 0; ; ) {
    const body = new URLSearchParams({ where: '1=1', outFields, returnGeometry: 'true', outSR: '4326', orderByFields: 'OBJECTID',
      resultOffset: String(off), resultRecordCount: String(page), f: 'json' });
    const j = await (await fetchRetry(url + '/query', { method: 'POST', body, headers: { Accept: 'application/json' } })).json();
    if (j.error) throw new Error(`${url}: ${JSON.stringify(j.error)}`);
    out.push(...(j.features || []));
    if (!j.features || !j.features.length || (j.features.length < page && !j.exceededTransferLimit)) return out;
    off += j.features.length;
  }
}
// A TIGER/Line shapefile in a zip: [{ a: attributes, g: parts }]
function shapefile(zip, base) {
  const z = unzip(zip);
  const rows = dbf(z[base + '.dbf']), geo = shp(z[base + '.shp']);
  if (rows.length !== geo.length) throw new Error(`${base}: ${rows.length} records but ${geo.length} shapes`);
  return rows.map((a, i) => ({ a, g: geo[i] }));
}
function expectFields(rows, fields, what) {
  const a = rows[0] && (rows[0].a || rows[0].attributes);
  const missing = fields.filter((k) => !a || !(k in a));
  if (missing.length) throw new Error(`${what}: the data changed shape, missing ${missing.join(', ')}`);
}

// ---------- the build ---------------------------------------------------------------------------------------------------

// A block shorter than this is a piece of an intersection, with no room to park
export const MIN_BLOCK_M = 12;
// Road classes (MTFCC) that are never a parking street: freeways, ramps, walkways, alleys, trails, parking lot roads
const NOT_A_STREET = new Set(['S1100', 'S1630', 'S1710', 'S1720', 'S1730', 'S1500', 'S1750', 'S1780', 'S1820', 'S1830']);
const NOT_A_CROSS_STREET = new Set(['S1100', 'S1630', 'S1640', 'S1710', 'S1720', 'S1730', 'S1750', 'S1780', 'S1820', 'S1830']);

async function build() {
  const edges = shapefile(await cachedFile('tl_2026_27137_edges.zip', SOURCES.edges), 'tl_2026_27137_edges');
  const addrRows = shapefile(await cachedFile('tl_2026_27137_addrfeat.zip', SOURCES.addrfeat), 'tl_2026_27137_addrfeat');
  const places = shapefile(await cachedFile('tl_2026_27_place.zip', SOURCES.places), 'tl_2026_27_place');
  expectFields(edges, ['TLID', 'MTFCC', 'FULLNAME', 'ROADFLG', 'TNIDF', 'TNIDT'], 'TIGER EDGES');
  expectFields(addrRows, ['TLID', 'LFROMHN', 'LTOHN', 'RFROMHN', 'RTOHN'], 'TIGER ADDRFEAT');
  const city = places.find((x) => x.a.GEOID === DULUTH);
  if (!city) throw new Error('Duluth is not in the TIGER places file');
  // the City's streets: name, segment ids and the program's field only (the layer's user fields name City staff: never requested)
  const streets = await cachedJson('city-streets.json', () => { log('fetching the City\'s street map…');
    return features(SOURCES.streets, 'OBJECTID,STREETNAME,SegmentID,StreetID,AlternateSideParking,MNDOT_JURIS,MNDOT_FUNCCLASS,CFCC,Duluth'); });
  const payZones = await cachedJson('pay-zones.json', () => { log('fetching the City\'s pay by plate zones…'); return features(SOURCES.payZones, 'OBJECTID,ZoneID'); });
  const permitAreas = await cachedJson('permit-areas.json', () => { log('fetching the City\'s parking permit areas…'); return features(SOURCES.permitAreas, 'OBJECTID,ZoneName'); });
  // the City's address points: house number and street only
  const cityAddr = await cachedJson('city-addresses.json', () => { log('fetching the City\'s address points (a check only)…');
    return features(SOURCES.addresses, 'OBJECTID,ANUMBER,ST_PRE_DIR,ST_PRE_TYP,ST_NAME,ST_POS_TYP,ST_POS_DIR', 2000); });
  // OpenStreetMap address points: house number and street only (out tags center: a building's middle)
  const osm = await cachedJson('osm-addresses.json', async () => {
    log('fetching OpenStreetMap address points…');
    const q = `[out:json][timeout:180];(node["addr:housenumber"]["addr:street"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]});way["addr:housenumber"]["addr:street"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]}););out tags center;`;
    return (await fetchRetry(SOURCES.overpass, { method: 'POST', body: new URLSearchParams({ data: q }) })).json();
  });
  expectFields(streets, ['STREETNAME', 'AlternateSideParking', 'SegmentID'], 'the City\'s street map');
  const points = (osm.elements || []).filter((e) => e.tags && e.tags['addr:housenumber'] && e.tags['addr:street']);
  if (edges.length < 50000 || addrRows.length < 20000) throw new Error(`TIGER: ${edges.length} edges, ${addrRows.length} address ranges: expected over 50,000 and 20,000`);
  if (streets.length < 5000 || cityAddr.length < 30000) throw new Error(`${streets.length} City streets, ${cityAddr.length} City address points: expected over 5,000 and 30,000`);
  if (payZones.length < 3) throw new Error(`${payZones.length} pay by plate zones: expected 3 or more`);
  log(`${edges.length} TIGER edges, ${addrRows.length} address ranges, ${streets.length} City streets, ${cityAddr.length} City addresses, ${points.length} OpenStreetMap addresses, ${payZones.length} pay zones, ${permitAreas.length} permit areas`);

  const ranges = new Map();
  for (const r of addrRows) { if (!ranges.has(r.a.TLID)) ranges.set(r.a.TLID, []); ranges.get(r.a.TLID).push(r.a); }
  const count = (m, k, n = 1) => { m[k] = (m[k] || 0) + n; };

  // the city's road edges: a side counts when a point 8 m out from its middle is inside the city limits
  const report = { edges: { inCity: 0, byClass: {}, leftOut: {} }, sides: { cityLine: 0 } };
  const roads = edges.filter((e) => e.a.ROADFLG === 'Y' && e.g && e.g.length === 1 && e.g[0].length >= 2);
  const cand = [];
  for (const e of roads) {
    const c = e.g[0], inL = inRings(city.g, sidePoint(c, 'L')), inR = inRings(city.g, sidePoint(c, 'R'));
    if (!inL && !inR) continue;
    report.edges.inCity++;
    count(report.edges.byClass, e.a.MTFCC);
    if (NOT_A_STREET.has(e.a.MTFCC)) { count(report.edges.leftOut, `class ${e.a.MTFCC}`); continue; }
    if (!e.a.FULLNAME) { count(report.edges.leftOut, 'no street name (a driveway or service road)'); continue; }
    if (lineLength(c) < MIN_BLOCK_M) { count(report.edges.leftOut, `shorter than ${MIN_BLOCK_M} m (a piece of an intersection)`); continue; }
    cand.push({ e, a: e.a, c, key: streetKey(e.a.FULLNAME), inCity: { L: inL, R: inR }, median: { L: false, R: false } });
  }

  // the City's designation for each candidate: its samples onto the City's streets (see `designation`)
  const cLines = [];
  for (const f of streets) for (const path of (f.geometry && f.geometry.paths) || []) if (path.length >= 2) cLines.push({ a: f.attributes, c: path });
  const nearC = lineGrid(cLines.map((x) => x.c), MATCH_M);
  const offsets = [], nameCheck = { same: 0, other: 0 }, otherNames = {}, byDesignation = {}, mixed = [], notIn = {};
  for (const b of cand) {
    const vals = [], names = {};
    for (const s of samples(b.c)) {
      let best = null;
      for (const piece of nearC(s.p)) {
        const h = along(piece, s.p);
        if (!h || h.dist > MATCH_M || Math.abs(h.cos(s.d)) < 0.87) continue;
        if (!best || h.dist < best.dist) best = { li: piece[4], dist: h.dist };
      }
      if (!best) { vals.push(null); continue; }
      const a = cLines[best.li].a;
      vals.push(a.AlternateSideParking === 'Y' || a.AlternateSideParking === 'N' ? a.AlternateSideParking : 'none');
      count(names, streetKey(a.STREETNAME));
      offsets.push(best.dist);
    }
    b.asp = designation(vals);
    count(byDesignation, b.asp || 'unmatched or mixed');
    if (!b.asp && vals.some(Boolean) && mixed.length < 40) mixed.push({ block: String(b.a.TLID), street: b.a.FULLNAME, samples: vals.length, Y: vals.filter((v) => v === 'Y').length, N: vals.filter((v) => v === 'N').length, blank: vals.filter((v) => v === 'none').length });
    if (b.asp === 'Y') {
      const most = Object.entries(names).sort((x, y) => y[1] - x[1])[0];
      if (most) { nameCheck[most[0] === b.key ? 'same' : 'other']++; if (most[0] !== b.key) count(otherNames, `${b.key} | ${most[0]}`); }
    } else {
      const k = b.asp === 'N' ? 'N (signed otherwise)' : b.asp === 'none' ? 'blank' : 'unmatched or mixed';
      notIn[k] ||= { blocks: 0, byClass: {}, streets: {} };
      notIn[k].blocks++; count(notIn[k].byClass, b.a.MTFCC); count(notIn[k].streets, b.a.FULLNAME);
    }
  }
  const top = (m, n) => Object.fromEntries(Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, n));
  for (const v of Object.values(notIn)) v.streets = top(v.streets, 25);
  offsets.sort((x, y) => x - y);
  const pct = (q) => Math.round(offsets[Math.floor(q * (offsets.length - 1))] * 10) / 10;
  const blocks = cand.filter((b) => b.asp === 'Y');
  for (const b of blocks) if (!b.inCity.L || !b.inCity.R) report.sides.cityLine++;

  // address points onto blocks: the nearest block of the point's own street within 60 m that the point lies beside (not
  // past either end), on the side it lies; counted odd and even per side
  const near = lineGrid(blocks.map((b) => b.c), 60), keys = new Set(blocks.map((b) => b.key));
  const place = (pts) => {
    const votes = new Map(), st = { points: pts.length, placed: 0, noSuchStreet: 0, notBesideABlock: 0, notANumber: 0 };
    for (const { num, street, at } of pts) {
      if (!(num > 0)) { st.notANumber++; continue; }
      const key = streetKey(street);
      if (!keys.has(key)) { st.noSuchStreet++; continue; }
      const p = xy(at);
      let best = null;
      for (const piece of near(p)) {
        const bi = piece[4];
        if (blocks[bi].key !== key) continue;
        const h = along(piece, p);
        if (!h || h.t <= 0 || h.t >= 1 || h.dist > 60) continue;
        if (!best || h.dist < best.dist) best = { bi, dist: h.dist, side: h.side };
      }
      if (!best) { st.notBesideABlock++; continue; }
      st.placed++;
      if (!votes.has(best.bi)) votes.set(best.bi, { L: [0, 0], R: [0, 0] });
      votes.get(best.bi)[best.side][num % 2]++;
    }
    return { votes, st };
  };
  const osmPlaced = place(points.map((el) => ({ num: parseInt(el.tags['addr:housenumber'], 10), street: el.tags['addr:street'],
    at: el.center ? [el.center.lon, el.center.lat] : [el.lon, el.lat] })));
  const cityStreetName = (a) => [a.ST_PRE_DIR, a.ST_PRE_TYP, a.ST_NAME, a.ST_POS_TYP, a.ST_POS_DIR].filter(Boolean).join(' ');
  const cityPlaced = place(cityAddr.filter((f) => f.geometry).map((f) => ({ num: Number(f.attributes.ANUMBER), street: cityStreetName(f.attributes), at: [f.geometry.x, f.geometry.y] })));

  // each block's odd side: TIGER's ranges and the OpenStreetMap houses (Rochester's rule), then the City's address points
  // as a check: a side they put across the street is left out
  const bySource = {}, cityCheck = {}, withheld = [];
  for (const [bi, b] of blocks.entries()) {
    const t = tigerOdd(ranges.get(b.a.TLID)), v = osmPlaced.votes.get(bi), h = housesOdd(v);
    const d = decideOdd(t, h, pointCount(v));
    const ck = housesOdd(cityPlaced.votes.get(bi)), cityHasSide = ck === 'L' || ck === 'R';
    if (d.odd && cityHasSide && ck !== d.odd) {
      withheld.push({ block: String(b.a.TLID), street: b.a.FULLNAME, decided: d.odd, by: d.src, cityAddresses: ck });
      b.odd = null; b.src = `${d.src}, the City's addresses disagree`;
    } else { b.odd = d.odd; b.src = d.src; }
    count(bySource, b.src);
    count(cityCheck, b.odd ? `${b.src}: ${cityHasSide ? 'City addresses agree' : ck === 'mixed' ? 'City addresses mixed' : 'no City addresses'}`
      : `left out (${b.src}): ${cityHasSide ? 'City addresses have a side' : 'no City addresses either'}`);
  }

  // divided streets: a block with another block of the same street within 20 m alongside, running the other way, has the
  // median on the side facing it, not a curb
  const nearB = lineGrid(blocks.map((b) => b.c), 20);
  let medians = 0;
  const medianStreets = {};
  for (const [bi, b] of blocks.entries()) {
    const { p, d } = middle(b.c);
    for (const piece of nearB(p)) {
      if (piece[4] === bi || blocks[piece[4]].key !== b.key) continue;
      const h = along(piece, p);
      if (!h || h.dist > 20 || h.t <= 0 || h.t >= 1 || h.cos(d) > -0.9) continue;
      if (!b.median[h.side]) { b.median[h.side] = true; medians++; count(medianStreets, b.a.FULLNAME); }
      break;
    }
  }

  // metered curbs: a side whose curb point lies in a pay by plate zone is left out; the permit areas are only counted
  const ringsOf = (f) => (f.geometry && f.geometry.rings) || [];
  const pay = payZones.filter((z) => ringsOf(z).length).map((z) => ({ id: String(z.attributes.ZoneID), rings: ringsOf(z) }));
  // ("Other" is one area drawn over the whole city: not a permit area)
  const permits = permitAreas.filter((z) => ringsOf(z).length && z.attributes.ZoneName !== 'Other').map((z) => ({ name: String(z.attributes.ZoneName), rings: ringsOf(z) }));

  // cross streets: the other street at each end most nearly at a right angle, walking on along the same street (up to 6
  // pieces) where it is split with no street crossing
  const nodes = new Map();
  for (const e of roads) {
    if (!e.a.FULLNAME || NOT_A_CROSS_STREET.has(e.a.MTFCC)) continue;
    for (const n of [e.a.TNIDF, e.a.TNIDT]) { if (!nodes.has(n)) nodes.set(n, []); nodes.get(n).push(e); }
  }
  const heading = (e, n) => { const c = e.g[0], [a, b] = e.a.TNIDF === n ? [c[0], c[1]] : [c[c.length - 1], c[c.length - 2]]; const p = xy(a), q = xy(b); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
  const limitsOf = (b) => {
    const end = (start, n) => {
      let from = start;
      for (let hop = 0; hop < 6; hop++) {
        const here = nodes.get(n) || [], mine = heading(from, n);
        const others = here.filter((x) => streetKey(x.a.FULLNAME) !== b.key)
          .map((x) => ({ name: x.a.FULLNAME, sq: Math.abs(Math.cos(heading(x, n) - mine)) })).sort((x, y) => x.sq - y.sq || x.name.localeCompare(y.name));
        if (others.length) return others[0].name;
        const next = here.filter((x) => x !== from && streetKey(x.a.FULLNAME) === b.key);
        if (next.length !== 1) return '';
        from = next[0];
        n = from.a.TNIDF === n ? from.a.TNIDT : from.a.TNIDF;
      }
      return '';
    };
    const x = end(b.e, b.a.TNIDF), y = end(b.e, b.a.TNIDT);
    return x && y && x !== y ? `${x} - ${y}` : x || y;
  };

  // the blocks: each side in the city, on a curb (not a median), not metered, on a block whose odd side is known
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [], sideCount = { total: 0, left: {} }, inPermit = {}, inPay = {};
  for (const [bi, b] of blocks.entries()) {
    const sides = [];
    for (const sd of ['L', 'R']) {
      if (!b.inCity[sd]) { count(sideCount.left, 'outside the city'); continue; }
      if (b.median[sd]) { count(sideCount.left, 'a median (divided street)'); continue; }
      if (!b.odd) { count(sideCount.left, `odd side unknown (${b.src})`); continue; }
      const at = sidePoint(b.c, sd), z = pay.find((x) => inRings(x.rings, at));
      if (z) { count(inPay, z.id); count(sideCount.left, 'metered (a pay by plate zone)'); continue; }
      const pa = permits.find((x) => inRings(x.rings, at));
      if (pa) count(inPermit, pa.name);
      sides.push([sd, compass(b.c, sd), rulesFor(sd === b.odd ? 'odd' : 'even')]);
    }
    if (!sides.length) continue;
    sideCount.total += sides.length;
    const nums = (ranges.get(b.a.TLID) || []).flatMap((a) => [a.LFROMHN, a.LTOHN, a.RFROMHN, a.RTOHN]).map((v) => parseInt(v, 10)).filter((v) => v > 0);
    out.push({ c: String(b.a.TLID), s: b.a.FULLNAME, l: limitsOf(b),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), o: b.odd,
      g: b.c.map(([lo, la]) => [r6(lo), r6(la)]), d: sides, src: b.src });
  }
  out.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c));
  // each published block's odd side and where it came from (both its sides follow it)
  const sources = {};
  for (const b of out) { (sources[b.src] ||= []).push(b.c); delete b.src; }

  // ---------- write -----------------------------------------------------------------------------------------------------
  const today = new Date().toISOString().slice(0, 10);
  const src = [
    { name: 'Alternate Side Parking calendar, City of Duluth (November 2026 to October 2027, typed into scripts/cities/duluth.mjs)', url: CAL_PAGE, license: 'facts', fetched: today },
    { name: 'Selected City Ordinances on Parking, Parks, Pets & Noise (2026): Sec. 33-97.8, Alternate side parking', url: ORDINANCES_2026, page: CODE_URL, license: 'facts', fetched: today },
    { name: 'On-Street Parking, City of Duluth ("in effect 24/7 year-round by default")', url: ON_STREET_PAGE, license: 'facts', fetched: today },
    { name: 'Parking ticket fines, City of Duluth ("Alternate side (calendar parking) infraction", $36)', url: FINES_PAGE, license: 'facts', fetched: today },
    { name: 'Snow Emergencies in Duluth, City of Duluth', url: SNOW_PAGE, license: 'facts', fetched: today },
    { name: 'Winter Parking Rules, City of Duluth (2024, archived): "risk receiving a parking ticket and getting their vehicle towed"', url: WINTER_RULES_2024, license: 'facts', fetched: today },
    { name: 'TIGER/Line Shapefiles 2026, St. Louis County: edges and address range features (U.S. Census Bureau)', url: TIGER_PAGE, api: SOURCES.edges,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau (the files\' use constraints)', fetched: today },
    { name: 'TIGER/Line Shapefiles 2026, Minnesota places: Duluth\'s city limits (U.S. Census Bureau)', url: TIGER_PAGE, api: SOURCES.places,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau', fetched: today },
    { name: 'OpenStreetMap address points (Overpass API), used to settle odd and even sides', url: 'https://www.openstreetmap.org/copyright', api: SOURCES.overpass,
      license: 'ODbL 1.0, © OpenStreetMap contributors', fetched: today },
    { name: 'One_Way_Street_Map, City of Duluth GIS Office: its AlternateSideParking field (Y / N)', url: 'https://www.arcgis.com/home/item.html?id=53f4feb657d740d9ae5a1d9d0b863856', api: SOURCES.streets,
      license: 'No license stated; used only to choose which blocks get the rule, nothing published', fetched: today },
    { name: 'Pay By Plate Zone and Parking Permit Areas, City of Duluth', url: 'https://www.arcgis.com/home/item.html?id=c9f5f49e12b048a0972a5826a5a0fcdb', api: SOURCES.payZones,
      license: 'No license stated; used only to leave out metered curbs (and count permit areas), nothing published', fetched: today },
    { name: 'AddressPointsDuluth, City of Duluth GIS Office', url: 'https://www.arcgis.com/home/item.html?id=b1f0cdfa3d73495c96c7ac10f0d3fcc6', api: SOURCES.addresses,
      license: 'No license stated; a check only, nothing published', fetched: today },
  ];
  const days = calendarDays(), { weeks, disagreements } = calendarWeeks(days), lists = weekLists(weeks, days);
  fs.mkdirSync(OUT, { recursive: true });
  const body = JSON.stringify({
    _meta: { city: ID, time_zone: CITY.tz, generated: new Date().toISOString(), winter: true, sources: src, license: ODBL, blocks: out.length, sides: sideCount.total,
      format: 'b[] = {c: TIGER/Line edge TLID, s: street, l: cross streets, n: [lowest, highest house number] (TIGER ranges), o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [-1, 20, 24, 0, 0, 7, "odd"|"even"]: closed from 8 PM on each Sunday of that list in `dates` until 4 PM the next Sunday (the weekly mode, city.json winter.weekly; [20, 24] is each closing\'s first evening). '
        + 'The lists are the Sundays an ODD or EVEN week of the City\'s calendar begins on: the odd side names `even` (it closes in EVEN weeks), the even side `odd`. '
        + 'Flags 1 = holidays too, 2 = towable, 4 = a side-switching rule, applied while data/duluth/winter.json says the City enforces it' },
    dates: lists,
    b: out });
  fs.writeFileSync(OUT + 'segments.json', body);
  const gz = zlib.gzipSync(body).length;
  const rep = {
    generated: new Date().toISOString(),
    rule: 'Sec. 33-97.8: all year, every street unless signs direct otherwise; park on the side the City\'s calendar names for the week (Monday to Sunday); Sunday 4 to 8 PM both sides; from 8 PM Sunday the other side closes',
    page: PAGE,
    calendar: { from: [...days.keys()][0], to: [...days.keys()].pop(), days: days.size, weeks: weeks.length,
      oddWeeks: weeks.filter((w) => w.park === 'ODD').length, evenWeeks: weeks.filter((w) => w.park === 'EVEN').length,
      lists: Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length])), disagreements,
      note: 'typed by hand from the City\'s page; a week is Monday to Sunday and takes the name most of its days have; the weeks alternate. A disagreement is a day whose row names the other week (read by the week, as the code changes sides only on Sundays). The lists are the Sundays each week begins on, at 8 PM' },
    input: { tigerEdges: edges.length, tigerRoadEdges: roads.length, tigerAddressRanges: addrRows.length, cityStreets: streets.length,
      cityStreetLines: cLines.length, cityAddressPoints: cityAddr.length, osmAddressPoints: points.length, payZones: payZones.length, permitAreas: permitAreas.length },
    streets: { roadEdgesInTheCity: report.edges.inCity, byClass: report.edges.byClass, leftOut: report.edges.leftOut, candidates: cand.length,
      byCityDesignation: byDesignation, alongTheCityLine: report.sides.cityLine,
      notInTheProgram: notIn,
      match: { metersToTheCityStreet: { p50: pct(0.5), p90: pct(0.9), p99: pct(0.99) }, sameStreetName: nameCheck, otherNames: top(otherNames, 30), unmatchedOrMixedExamples: mixed,
        note: `each TIGER block's samples (every 5 m) go to the nearest City street within ${MATCH_M} m running parallel; the block takes the AlternateSideParking value half of its samples share or more: Y blocks get the rule; N (signed otherwise) and blank (most arterials, county and state roads, private streets) don't` },
      cityStreetsByDesignation: streets.reduce((m, f) => { count(m, f.attributes.AlternateSideParking || 'blank'); return m; }, {}),
      note: 'a road edge counts when a point 8 m out from its middle, on either side, lies inside Duluth\'s city limits (TIGER places 2026); only the sides inside get a rule' },
    parity: { license: ODBL, bySource, sources,
      sourceNote: 'every published block\'s odd side (and so each of its sides\' parity) by where it came from: "tiger" (TIGER\'s ranges on both sides, or on one side with the other parity across), "tiger, houses agree" (OpenStreetMap houses agree), "houses" (OpenStreetMap houses where TIGER has no numbers), "houses over tiger" (three or more houses against TIGER)',
      osm: { ...osmPlaced.st, blocksWithPoints: osmPlaced.votes.size },
      cityAddresses: { ...cityPlaced.st, blocksWithPoints: cityPlaced.votes.size, check: Object.fromEntries(Object.entries(cityCheck).sort()) },
      withheld: { blocks: withheld.length, list: withheld },
      note: 'odd side from TIGER\'s address ranges; OpenStreetMap houses (two or more, 85% agreeing) settle a block TIGER has no numbers for, and overrule TIGER with three or more; a block whose odd side the City\'s address points (two or more, 85%) put across the street is left out. The City\'s points are a check only.' },
    dividedStreets: { medianSidesDropped: medians, streets: Object.fromEntries(Object.entries(medianStreets).sort((x, y) => y[1] - x[1])), note: 'a block with another block of its street within 20 m running the other way has the median on that side' },
    metered: { sidesLeftOut: Object.values(inPay).reduce((a, b) => a + b, 0), byZone: inPay, note: 'sides whose curb point (8 m out from the middle of the block) lies in one of the City\'s pay by plate zones' },
    permitAreas: { publishedSides: inPermit, note: 'published sides inside the City\'s residential parking permit areas: the rule is shown there too (unverified: see the questions for the City)' },
    sides: { published: sideCount.total, leftOut: sideCount.left },
    notOnTheMap: {
      signedOtherwise: 'Blocks signed otherwise ("Example: No parking on one side") are exempt; the City\'s street map marks some as N, and anything posted since is only on the signs.',
      snowEmergencies: 'A declared snow emergency moves cars to the plowed side between 4 and 8 PM that day, and back to the scheduled side by 8 PM when it ends: no feed, not on the map.',
      twentyFourHours: 'Sec. 33-85: no vehicle may stay parked more than 24 consecutive hours on a street; not on the map.',
      tickets: 'The City publishes no parking ticket data.' },
    output: { blocks: out.length, blockSides: sideCount.total, bytes: body.length, gzipBytes: gz },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(rep, null, 1));
  // city.json: the city's facts and the map's frame (its blocks)
  let w = 180, so = 90, e = -180, n = -90;
  for (const b of out) for (const [lo, la] of b.g) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS, ...CITY_LATE, winter: winterOf(lists, days), sources: src }, null, 1));
  // The switch (data/duluth/winter.json): on, from the calendar's first day, since the code applies every week of the year.
  // Written once; flip it to paused (scripts/cities/winter.mjs duluth paused --reason "…") if the City ever stops enforcing.
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'on', from: days.keys().next().value, at: '2026-11-01T05:00:00.000Z', reason: 'By City Code, every week of the year: the City\'s calendar names each week\'s side.' }, null, 1) + '\n');
  log(`calendar: ${days.size} days, ${weeks.length} weeks; disagreements ${JSON.stringify(disagreements)}`);
  log(`streets: ${cand.length} candidate blocks; City designation ${JSON.stringify(byDesignation)}; offsets p50 ${pct(0.5)} m, p90 ${pct(0.9)} m; names ${JSON.stringify(nameCheck)}`);
  log(`odd side: ${JSON.stringify(bySource)}; City check: ${JSON.stringify(cityCheck)}`);
  log(`OpenStreetMap: ${JSON.stringify(osmPlaced.st)}; City addresses: ${JSON.stringify(cityPlaced.st)}; withheld ${withheld.length}; medians ${medians}`);
  log(`sides left out: ${JSON.stringify(sideCount.left)}; permit areas ${JSON.stringify(inPermit)}`);
  log(`wrote ${out.length} blocks, ${sideCount.total} block sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(gz / 1024)} KB gzip)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build();
