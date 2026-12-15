#!/usr/bin/env node
// Syracuse, New York for CURB (built 2026-12-14 as a local preview; research in docs/multi-city/syracuse.md).
//
// The rule, City Code Sec. 15-318(a)(2): on streets "designated by regulations of the commissioner" and signed, parking is
// allowed "for twenty-four (24) hour periods ... on odd or even days of the month starting at 6:00 p.m. respectively". The
// signs read "PARKING PERMITTED FROM 6PM ODD DAYS TO 6PM EVEN DAYS" on the side with odd house numbers and the reverse on the
// even side (11 read in Street View, 2023 to 2025); some add dates ("NOVEMBER 1ST TO APRIL 1ST"). So a side closes for 24 hours
// at a time: the even side from 6 PM on an odd date to 6 PM the next day, the odd side from 6 PM on an even date. On the 31st
// and the 1st (both odd) the even side stays closed 48 hours. All year unless the sign says otherwise; no holiday exception.
//
// The City keeps no list or map of the signed streets (Open Data Syracuse, by email, 2026-12-14), so the blocks are where its
// police write odd/even tickets. What this build reads (raw downloads cached in private/cache/syracuse/):
//
//   1. Open Data Syracuse, Parking Violations 2023 to Present (ArcGIS, updated daily): every "ODD/EVEN PARKING" ticket's date
//      and time, its location (a block, "typically rounded to the 100 block number level"), its status and its approximate
//      point. Never the ticket number. Reuse with credit is allowed (the portal's terms, and the City's written yes).
//   2. U.S. Census Bureau TIGER/Line 2026, Onondaga County (36067): EDGES and ADDRFEAT. Not copyrighted, credit the Census
//      Bureau. A CURB block is one TIGER edge; its TLID is `c`. Its house number ranges place a ticket's block and give the
//      odd side.
//   3. TIGER/Line 2026 places, New York: Syracuse's city limits (GEOID 3673000).
//   4. OpenStreetMap address points (Overpass API, ODbL): settle the odd side where TIGER has no ranges, overrule TIGER where
//      three or more houses disagree. Only the decision is kept, offered under the ODbL with credit (as Rochester's).
//
// Run: node scripts/cities/syracuse.mjs [--refresh]   (Node 18+)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzip, dbf, shp, tigerOdd, housesOdd, pointCount, decideOdd, inRings } from './rochester-mn.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ID = 'syracuse';
const OUT = ROOT + `data/${ID}/`;
const CACHE = process.env.CURB_CACHE_DIR || ROOT + `private/cache/${ID}/`;
const REFRESH = process.argv.includes('--refresh');
const UA = 'curb-city-build (+https://curb.guide)';
const log = (...a) => console.error(`[${ID}]`, ...a);

const TIGER = 'https://www2.census.gov/geo/tiger/TIGER2026/';
export const SOURCES = {
  tickets: 'https://services6.arcgis.com/bdPqSfflsdgFRVVM/arcgis/rest/services/Parking_Violations_2023_Present/FeatureServer/0',
  ticketsPage: 'https://data.syr.gov/datasets/ed3bd67233154117ad894ce4f2430f5c_0/about',
  terms: 'https://data.syr.gov/pages/termsofuse',
  edges: TIGER + 'EDGES/tl_2026_36067_edges.zip',
  addrfeat: TIGER + 'ADDRFEAT/tl_2026_36067_addrfeat.zip',
  places: TIGER + 'PLACE/tl_2026_36_place.zip',
  overpass: 'https://overpass-api.de/api/interpreter',
};
const SYRACUSE = '3673000';   // TIGER place GEOID: Syracuse city, New York
const BBOX = [-76.215, 42.975, -76.065, 43.095];   // w, s, e, n: the city limits and a margin (the basemap's box too)

// ---------- facts (checked 2026-12-14; sources in city.json and docs/multi-city/syracuse.md) -----------------------------

// Sec. 15-318(a)(2): 24 hour periods "starting at 6:00 p.m.". A period is named by the date it starts on, the evening's. The
// page shows it with the daily view (owner pick 2026-12-14): city.json winter.daily, lib/city.js cycleOf; the push at 5 PM.
export const SWITCH = 18, ALERT = 17;
// Flags: 1 = holidays too (the section names none), 2 = towable (the City: "may be ticketed or towed"), 4 = a side-switching rule,
// applied while data/syracuse/winter.json says on (it always is: the code runs every day).
export const FLAGS = 7;
// The dates listed: from the build to the end of next year (rebuild before then: the test fails a month ahead)
export const LIST_FROM = '2026-12-01', LIST_TO = '2027-12-31';
// The dates a seasonal sign gives, "NOVEMBER 1ST TO APRIL 1ST" (E Division St, 600 block). A seasonal side's closings are the
// periods that touch them: from 6 PM October 31 (its period runs into November 1) to the one from 6 PM April 1, the cautious
// reading (an alert too many, never a ticket; question 3 in the doc).
export const SEASON = { from: '10-31', to: '04-01', words: 'November 1 to April 1' };
const inSeason = (iso) => { const md = iso.slice(5); return md >= SEASON.from || md <= SEASON.to; };

const shiftIso = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const oddDate = (iso) => +iso.slice(8, 10) % 2 === 1;
// The date lists: the dates whose 6 PM begins a period that allows the odd side (`odd`, so the even side closes) and the even
// side (`even`); `winterOdd` and `winterEven` only those in a seasonal sign's months
export function dayLists(from = LIST_FROM, to = LIST_TO) {
  const L = { odd: [], even: [], winterOdd: [], winterEven: [] };
  for (let iso = from; iso <= to; iso = shiftIso(iso, 1)) {
    const p = oddDate(iso) ? 'odd' : 'even';
    L[p].push(iso);
    if (inSeason(iso)) L[p === 'odd' ? 'winterOdd' : 'winterEven'].push(iso);
  }
  return L;
}
// A side's rule: the side with odd house numbers closes in the periods that begin on even dates (6 PM to 6 PM the next day: the
// rule's window is the first evening, the closing's length the daily view's), the even side in the odd ones
export function ruleFor(parity, seasonal = false) {
  const p = parity === 'odd' ? 'even' : 'odd';
  return [-1, SWITCH, 24, 0, 0, FLAGS, seasonal ? 'winter' + p[0].toUpperCase() + p.slice(1) : p];
}

export const CITY = { id: ID, name: 'Syracuse', region: 'New York', tz: 'America/New_York', center: [43.0400, -76.1290], zoom: 15 };   // University Hill and the Westcott area: the most signed blocks
// No holiday changes the rule (Sec. 15-318 names none; the City's holiday list is for meters), so none is listed
export const HOLIDAYS = {};
const CODE_URL = 'https://library.municode.com/ny/syracuse/codes/code_of_ordinances?nodeId=PTMMI_CH15TRCO_ARTXVISTPAPRSPPL';
const FINES_URL = 'https://library.municode.com/ny/syracuse/codes/code_of_ordinances?nodeId=PTMMI_CH15TRCO_TRSC_SCHEDULE_VPATIFISC';
const RULES_PAGE = 'https://www.syr.gov/Departments/PVB/Parking-Rules';
const DOWNTOWN_2025 = 'https://www.syr.gov/News/Traffic-Infrastructure-News/Traffic-Infrastructure-2025/2025-10-31Infrastructure-News-350-PM';
const TIGER_PAGE = 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html';
export const DISCLAIMER = 'The City of Syracuse makes no representation, warranty or guarantee relating to the data or analyses derived from these data.';
export const ODBL = 'The odd and even sides (segments.json: each block\'s `o` and its rules\' "odd" or "even" lists; report.json: parity) are partly derived from OpenStreetMap address points, © OpenStreetMap contributors, and that parity data is available under the Open Database License 1.0 (ODbL, https://opendatacommons.org/licenses/odbl/1-0/). Streets, cross streets and house number ranges: U.S. Census Bureau TIGER/Line 2026, not copyrighted. Which blocks are signed: from Open Data Syracuse\'s parking violations. ' + DISCLAIMER;

// ---------- the tickets ---------------------------------------------------------------------------------------------------

// The two codes the City writes for this rule ("ODD/EVEN PARKING APR-OCT CO15-318 (A)2", "... NOV-MAR ..."): the fine differs
export const isOddEven = (desc) => /^ODD\/EVEN PARKING\b/.test(String(desc || ''));
// Tickets thrown out (dismissed, voided, an appeal won) say nothing about a sign: not counted
const VOID = new Set(['ADJUDICATION DISMISSED', 'VOID APPROVED', 'VOID PENDING', 'APPEAL APPROVED']);
export const stands = (status) => !VOID.has(String(status || '').trim().toUpperCase());
// The issued date is Syracuse wall time stored as if it were UTC (the meter tickets "MON-SAT 9AM-6PM" fall 9 AM to 5 PM read
// this way, 4 AM to 1 PM read as UTC): its UTC fields are the local date and time
export function wall(ms) {
  const d = new Date(ms);
  return { iso: d.toISOString().slice(0, 10), h: d.getUTCHours(), mi: d.getUTCMinutes(), mo: d.getUTCMonth() + 1, dow: d.getUTCDay() };
}
// The parity of the side the rule closes at a moment: a period starts at 6 PM on its date and allows the side of that date's
// parity, so the other one is closed. 1 = the odd side is closed, 0 = the even side.
export function closedParity(t, switchHour = SWITCH) {
  const iso = t.h >= switchHour ? t.iso : shiftIso(t.iso, -1);
  return oddDate(iso) ? 0 : 1;
}

// A street as the tickets type it ("FAYETTE ST E", "TOWNSEND ST N", "GENESEE PK DR", "WENDELL TERR", "SECOND NORTH ST") and
// as TIGER writes it ("E Fayette St", "N Townsend St", "Genesee Park Dr", "Wendell Ter", "2nd North St"), in one form: the
// direction first, ordinals as numbers, the type abbreviated.
const TYPE = { STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', BOULEVARD: 'BLVD', PLACE: 'PL', DRIVE: 'DR', COURT: 'CT',
  LANE: 'LN', TERRACE: 'TER', TERR: 'TER', PARKWAY: 'PKWY', PKY: 'PKWY', HIGHWAY: 'HWY', SQUARE: 'SQ', CIRCLE: 'CIR', CIRC: 'CIR',
  PK: 'PARK', ALLEY: 'ALY', TRAIL: 'TRL' };
const ORDINAL = { FIRST: '1', SECOND: '2', THIRD: '3', FOURTH: '4', FIFTH: '5', SIXTH: '6', SEVENTH: '7', EIGHTH: '8', NINTH: '9', TENTH: '10' };
export function streetKey(s) {
  let t = String(s || '').toUpperCase().replace(/[.,'’"#]/g, '').replace(/-/g, ' ').trim().split(/\s+/).filter(Boolean);
  t = t.map((w) => ORDINAL[w] || w.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1'));
  let dir = '';
  if (t.length > 2 && /^[NSEW]$/.test(t[t.length - 1])) dir = t.pop();
  else if (t.length > 2 && /^[NSEW]$/.test(t[0])) dir = t.shift();
  t = t.map((w, i) => (i === t.length - 1 || w === 'PK' ? TYPE[w] || w : w));
  return (dir ? dir + ' ' : '') + t.join(' ');
}
const loose = (k) => k.replace(/ /g, '');
// Spellings in the tickets that name a street TIGER spells otherwise, checked by hand: the tickets' approximate points lie on it
export const ALIASES = { 'GRIFFITH ST': 'GRIFFITHS ST', 'DOUGALL AVE': 'DOUGAL AVE' };
const noDir = (k) => k.replace(/^[NSEW] /, '');
// A ticket's location: "200 WALNUT PL" (the 200 block), "1041 LANCASTER AVE" (a house), or nothing usable
export function parseLocation(loc) {
  const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(String(loc || ''));
  if (!m) return null;
  const n = +m[1];
  return n > 0 && n < 10000 ? { n, street: m[2], hundred: n % 100 === 0 } : null;
}

// ---------- geometry (a local plane around Syracuse) ------------------------------------------------------------------------

const LAT0 = 43.04, LON0 = -76.14, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const lonlat = ([x, y]) => [x / KX + LON0, y / KY + LAT0];
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
export const lineLength = (c) => { let n = 0; for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); n += Math.hypot(b[0] - a[0], b[1] - a[1]); } return n; };
function middle(c) {
  const P = c.map(xy), seg = [];
  let total = 0;
  for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(d); total += d; }
  let half = total / 2, i = 0;
  while (i < seg.length - 1 && half > seg[i]) { half -= seg[i]; i++; }
  const t = seg[i] ? half / seg[i] : 0, len = seg[i] || 1;
  return { p: [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t], d: [(P[i + 1][0] - P[i][0]) / len, (P[i + 1][1] - P[i][1]) / len] };
}
// A point `m` meters out on one side of a line's middle, as [lng, lat]
export function sidePoint(c, side, m = 8) {
  const { p, d } = middle(c), s = side === 'L' ? 1 : -1;
  return lonlat([p[0] - d[1] * m * s, p[1] + d[0] * m * s]);
}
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
function along([x1, y1, x2, y2], p) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return null;
  const t = ((p[0] - x1) * dx + (p[1] - y1) * dy) / l2, tc = Math.max(0, Math.min(1, t));
  return { t, dist: Math.hypot(p[0] - x1 - tc * dx, p[1] - y1 - tc * dy), side: dx * (p[1] - y1) - dy * (p[0] - x1) > 0 ? 'L' : 'R', cos: (d) => (dx * d[0] + dy * d[1]) / Math.sqrt(l2) };
}

// ---------- fetching -------------------------------------------------------------------------------------------------------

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
// Every odd/even ticket: date, location, violation, status, amount, approximate point. Never the ticket number.
async function fetchTickets() {
  const out = [];
  for (let off = 0; ; ) {
    const body = new URLSearchParams({ where: "description LIKE 'ODD/EVEN%'", outFields: 'ObjectId,issued_date,location,description,status,amount,LAT,LONG',
      returnGeometry: 'false', orderByFields: 'ObjectId', resultOffset: String(off), resultRecordCount: '1000', f: 'json' });
    const j = await (await fetchRetry(SOURCES.tickets + '/query', { method: 'POST', body, headers: { Accept: 'application/json' } })).json();
    if (j.error) throw new Error(`tickets: ${JSON.stringify(j.error)}`);
    out.push(...(j.features || []).map((f) => f.attributes));
    if (!j.features || !j.features.length || (j.features.length < 1000 && !j.exceededTransferLimit)) return { fetched: new Date().toISOString(), rows: out };
    off += j.features.length;
  }
}
function shapefile(zip, base) {
  const z = unzip(zip);
  const rows = dbf(z[base + '.dbf']), geo = shp(z[base + '.shp']);
  if (rows.length !== geo.length) throw new Error(`${base}: ${rows.length} records but ${geo.length} shapes`);
  return rows.map((a, i) => ({ a, g: geo[i] }));
}
function expectFields(rows, fields, what) {
  const a = rows[0] && (rows[0].a || rows[0]);
  const missing = fields.filter((k) => !a || !(k in a));
  if (missing.length) throw new Error(`${what}: the data changed shape, missing ${missing.join(', ')}`);
}

// ---------- which blocks count as signed -----------------------------------------------------------------------------------

// Tickets that stood, on 2 or more different days since January 2023 (the layer's first year), and at least one since December
// 2024: one ticket in four years can be a typo or a wrong code; none in two years, signs taken down (Salt Springs Rd, Tully St
// and E Genesee St had dozens through 2023 and none since). The counts at other thresholds are in report.json thresholds.
export const MIN_DAYS = 2, RECENT = '2024-12-01';
export const signed = (s) => s.days >= MIN_DAYS && s.recent >= 1;
// A sign with dates: 10 or more tickets, 95% or more of them written November to March (E Division St's 600 block, signed
// "NOVEMBER 1ST TO APRIL 1ST": 99 of 104). Fewer, or a summer share above that, and the block shows the rule all year, the
// cautious reading (an alert too many, never a ticket).
export const SEASONAL_MIN = 10;
export const seasonal = (s) => s.n >= SEASONAL_MIN && s.summer * 20 <= s.n;
// Downtown's overnight program (10 PM to 6 AM, November 1 to April 1, its own signs; the central traffic district bans parking
// 12 to 7 AM otherwise): the blocks the City's releases name, and any block whose tickets look like it (5 or more, 80% at night,
// 90% in winter) are left out. Its sides and nights aren't known.
export const DOWNTOWN = [['E ERIE BLVD', 100, 299], ['E WATER ST', 100, 299], ['S WARREN ST', 100, 499], ['MONTGOMERY ST', 300, 399],
  ['MADISON ST', 100, 299], ['E JEFFERSON ST', 100, 299], ['W JEFFERSON ST', 100, 199]];
export const nightWinter = (s) => s.n >= 5 && s.night * 5 >= s.n * 4 && (s.n - s.summer) * 10 >= s.n * 9;

// Street classes (MTFCC) with curbs a sign can govern: S1200 (secondary roads: Burnet Ave, Teall Ave) and S1400 (local streets)
const STREET_CLASSES = new Set(['S1200', 'S1400']);
const NOT_A_CROSS_STREET = new Set(['S1100', 'S1630', 'S1640', 'S1710', 'S1720', 'S1730', 'S1750', 'S1780', 'S1820', 'S1830']);
export const MIN_BLOCK_M = 12;

async function build() {
  const edges = shapefile(await cachedFile('tl_2026_36067_edges.zip', SOURCES.edges), 'tl_2026_36067_edges');
  const addrRows = shapefile(await cachedFile('tl_2026_36067_addrfeat.zip', SOURCES.addrfeat), 'tl_2026_36067_addrfeat');
  const places = shapefile(await cachedFile('tl_2026_36_place.zip', SOURCES.places), 'tl_2026_36_place');
  expectFields(edges, ['TLID', 'MTFCC', 'FULLNAME', 'ROADFLG', 'TNIDF', 'TNIDT'], 'TIGER EDGES');
  expectFields(addrRows, ['TLID', 'LFROMHN', 'LTOHN', 'RFROMHN', 'RTOHN'], 'TIGER ADDRFEAT');
  const city = places.find((x) => x.a.GEOID === SYRACUSE);
  if (!city) throw new Error('Syracuse is not in the TIGER places file');
  const tk = await cachedJson('tickets.json', () => { log('fetching the odd/even tickets…'); return fetchTickets(); });
  expectFields(tk.rows, ['issued_date', 'location', 'description', 'status', 'amount', 'LAT', 'LONG'], 'parking violations');
  const osm = await cachedJson('osm-addresses.json', async () => {
    log('fetching OpenStreetMap address points…');
    const q = `[out:json][timeout:150];(node["addr:housenumber"]["addr:street"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]});way["addr:housenumber"]["addr:street"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]}););out tags center;`;
    return (await fetchRetry(SOURCES.overpass, { method: 'POST', body: new URLSearchParams({ data: q }) })).json();
  });
  const points = (osm.elements || []).filter((e) => e.tags && e.tags['addr:housenumber'] && e.tags['addr:street']);
  const tickets = tk.rows.filter((r) => isOddEven(r.description));
  if (edges.length < 25000 || addrRows.length < 15000) throw new Error(`TIGER: ${edges.length} edges, ${addrRows.length} address ranges: expected over 25,000 and 15,000`);
  if (tickets.length < 60000) throw new Error(`${tickets.length} odd/even tickets: expected over 60,000 (2023 to 2026)`);
  log(`${edges.length} TIGER edges, ${addrRows.length} address ranges, ${tickets.length} odd/even tickets (fetched ${tk.fetched}), ${points.length} OpenStreetMap addresses`);

  const listIn = (m, k) => m.get(k) || m.set(k, []).get(k);
  const ranges = new Map();
  for (const r of addrRows) listIn(ranges, r.a.TLID).push(r.a);
  const nums = (tlid) => (ranges.get(tlid) || []).flatMap((a) => [a.LFROMHN, a.LTOHN, a.RFROMHN, a.RTOHN]).map((v) => parseInt(v, 10)).filter((v) => v > 0);
  const count = (m, k, n = 1) => { m[k] = (m[k] || 0) + n; };

  // the city's road edges: a side counts when a point 8 m out from its middle is inside the city limits
  const report = { edges: { inCity: 0, byClass: {}, leftOut: {} }, sides: { cityLine: 0 } };
  const roads = edges.filter((e) => e.a.ROADFLG === 'Y' && e.g && e.g.length === 1 && e.g[0].length >= 2);
  const blocks = [];
  for (const e of roads) {
    const c = e.g[0], inL = inRings(city.g, sidePoint(c, 'L')), inR = inRings(city.g, sidePoint(c, 'R'));
    if (!inL && !inR) continue;
    e.inCity = true;
    report.edges.inCity++;
    count(report.edges.byClass, e.a.MTFCC);
    if (!STREET_CLASSES.has(e.a.MTFCC)) { count(report.edges.leftOut, `class ${e.a.MTFCC}`); continue; }
    if (!e.a.FULLNAME) { count(report.edges.leftOut, 'no street name'); continue; }
    if (lineLength(c) < MIN_BLOCK_M) { count(report.edges.leftOut, `shorter than ${MIN_BLOCK_M} m (a piece of an intersection)`); continue; }
    if (!inL || !inR) report.sides.cityLine++;
    const v = nums(e.a.TLID);
    blocks.push({ e, a: e.a, c, key: streetKey(e.a.FULLNAME), lo: v.length ? Math.min(...v) : null, hi: v.length ? Math.max(...v) : null,
      inCity: { L: inL, R: inR }, median: { L: false, R: false }, t: [] });
  }
  // the streets by key; TIGER spells a few two ways ("S Mc Bride St", "S McBride St"): one street
  const byKey = new Map(), byLoose = new Map();
  for (const b of blocks) {
    const k = byLoose.get(loose(b.key)) || b.key;
    byLoose.set(loose(b.key), k);
    b.key = k;
    listIn(byKey, k).push(b);
  }
  const baseOf = (k) => { const w = k.split(' '); return w.length > 1 ? w.slice(0, -1).join(' ') : k; };
  const byBase = new Map(), byNoDir = new Map();
  for (const k of byKey.keys()) { listIn(byBase, baseOf(k)).push(k); listIn(byNoDir, noDir(k)).push(k); }
  // a ticket's street: its key (or a checked alias), the same with no spaces ("LA FORTE AVE", "Laforte Ave"), the one street of
  // that name with a direction ("LAUREL ST" for E Laurel St, never "GENESEE ST": E or W), else its name without the type when one
  // street of the city has it ("GALE AVE" for Gale St)
  const streetOf = (s) => {
    let k = streetKey(s);
    k = ALIASES[k] || k;
    if (byKey.has(k)) return k;
    if (byLoose.has(loose(k))) return byLoose.get(loose(k));
    const d = byNoDir.get(k);
    if (d && d.length === 1) return d[0];
    const hits = byBase.get(baseOf(k)) || byBase.get(k);
    return hits && hits.length === 1 ? hits[0] : null;
  };

  // each ticket onto the blocks it names: a house number onto the blocks whose ranges hold it; a hundred ("200 WALNUT PL") onto
  // every block of the street whose ranges overlap 200 to 299; else its approximate point onto the nearest block of its street
  // within 40 m
  const near = lineGrid(blocks.map((b) => b.c), 40);
  const tstat = { tickets: tickets.length, thrownOut: 0, noLocation: 0, noStreet: 0, byRange: 0, byPoint: 0, unplaced: 0, exact: 0, byStatus: {} };
  const noStreet = {}, unplaced = {};
  const exactSides = [];
  for (const r of tickets) {
    count(tstat.byStatus, String(r.status || '').trim() || 'none');
    if (!stands(r.status)) { tstat.thrownOut++; continue; }
    const loc = parseLocation(r.location);
    if (!loc) { tstat.noLocation++; continue; }
    const key = streetOf(loc.street);
    if (!key) { tstat.noStreet++; count(noStreet, loc.street.toUpperCase()); continue; }
    const t = wall(r.issued_date), lo = loc.n, hi = loc.hundred ? loc.n + 99 : loc.n;
    let hit = byKey.get(key).filter((b) => b.lo != null && b.hi >= lo && b.lo <= hi);
    if (!hit.length && !loc.hundred) hit = byKey.get(key).filter((b) => b.lo != null && b.hi >= Math.floor(lo / 100) * 100 && b.lo <= Math.floor(lo / 100) * 100 + 99);
    if (hit.length) tstat.byRange++;
    else if (r.LAT && r.LONG) {
      const p = xy([r.LONG, r.LAT]);
      let best = null;
      for (const piece of near(p)) { const b = blocks[piece[4]]; if (b.key !== key) continue; const h = along(piece, p); if (h && h.dist <= 40 && (!best || h.dist < best.dist)) best = { b, dist: h.dist }; }
      if (best) { hit = [best.b]; tstat.byPoint++; }
    }
    if (!hit.length) { tstat.unplaced++; count(unplaced, `${key} ${Math.floor(lo / 100) * 100}`); continue; }
    const rec = { iso: t.iso, h: t.h, winter: t.mo <= 3 || t.mo >= 11 };
    for (const b of hit) b.t.push(rec);
    if (!loc.hundred) { tstat.exact++; exactSides.push({ ok: loc.n % 2 === closedParity(t), h: t.h }); }
  }

  // each block's tickets: how many, on how many days, since when, in which months and hours
  const statOf = (b) => {
    const days = new Set(b.t.map((x) => x.iso));
    return { n: b.t.length, days: days.size, recent: b.t.filter((x) => x.iso >= RECENT).length, summer: b.t.filter((x) => !x.winter).length,
      night: b.t.filter((x) => x.h >= 22 || x.h < 6).length };
  };
  for (const b of blocks) b.s = statOf(b);
  const ticketed = blocks.filter((b) => b.s.n > 0);
  const downtownListed = (b) => DOWNTOWN.some(([k, lo, hi]) => b.key === k && b.lo != null && b.hi >= lo && b.lo <= hi);
  const thresholds = {};
  for (const d of [1, 2, 3, 4, 5, 8, 10]) {
    thresholds[`${d}+ days`] = ticketed.filter((b) => b.s.days >= d).length;
    thresholds[`${d}+ days, one since ${RECENT}`] = ticketed.filter((b) => b.s.days >= d && b.s.recent >= 1).length;
  }

  // the odd side: TIGER's ranges and the OpenStreetMap houses along the block (Rochester's rule)
  const nearH = lineGrid(blocks.map((b) => b.c), 60);
  const votes = new Map(), osmStats = { points: points.length, placed: 0, noSuchStreet: 0, notBesideABlock: 0, notANumber: 0 };
  for (const el of points) {
    const num = parseInt(el.tags['addr:housenumber'], 10);
    if (!(num > 0)) { osmStats.notANumber++; continue; }
    const key = streetOf(el.tags['addr:street']);
    if (!key) { osmStats.noSuchStreet++; continue; }
    const p = xy(el.center ? [el.center.lon, el.center.lat] : [el.lon, el.lat]);
    let best = null;
    for (const piece of nearH(p)) {
      const bi = piece[4];
      if (blocks[bi].key !== key) continue;
      const h = along(piece, p);
      if (!h || h.t <= 0 || h.t >= 1 || h.dist > 60) continue;
      if (!best || h.dist < best.dist) best = { bi, dist: h.dist, side: h.side };
    }
    if (!best) { osmStats.notBesideABlock++; continue; }
    osmStats.placed++;
    if (!votes.has(best.bi)) votes.set(best.bi, { L: [0, 0], R: [0, 0] });
    votes.get(best.bi)[best.side][num % 2]++;
  }

  // divided streets: a block with another block of the same street within 20 m alongside, running the other way, has the
  // median on that side
  const nearB = lineGrid(blocks.map((b) => b.c), 20);
  for (const [bi, b] of blocks.entries()) {
    const { p, d } = middle(b.c);
    for (const piece of nearB(p)) {
      if (piece[4] === bi || blocks[piece[4]].key !== b.key) continue;
      const h = along(piece, p);
      if (!h || h.dist > 20 || h.t <= 0 || h.t >= 1 || h.cos(d) > -0.9) continue;
      b.median[h.side] = true;
      break;
    }
  }

  // cross streets: the other street at each end most nearly at a right angle, walking on along the same street where it is
  // split with no street crossing
  const nodes = new Map();
  for (const e of roads) {
    if (!e.a.FULLNAME || NOT_A_CROSS_STREET.has(e.a.MTFCC)) continue;
    for (const n of [e.a.TNIDF, e.a.TNIDT]) listIn(nodes, n).push(e);
  }
  const heading = (e, n) => { const c = e.g[0], [a, b] = e.a.TNIDF === n ? [c[0], c[1]] : [c[c.length - 1], c[c.length - 2]]; const p = xy(a), q = xy(b); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
  const limitsOf = (b) => {
    const end = (start, n) => {
      let from = start;
      for (let hop = 0; hop < 6; hop++) {
        const here = nodes.get(n) || [], mine = heading(from, n);
        const others = here.filter((x) => loose(streetKey(x.a.FULLNAME)) !== loose(b.key))
          .map((x) => ({ name: x.a.FULLNAME, sq: Math.abs(Math.cos(heading(x, n) - mine)) })).sort((x, y) => x.sq - y.sq || x.name.localeCompare(y.name));
        if (others.length) return others[0].name;
        const next = here.filter((x) => x !== from && loose(streetKey(x.a.FULLNAME)) === loose(b.key));
        if (next.length !== 1) return '';
        from = next[0];
        n = from.a.TNIDF === n ? from.a.TNIDT : from.a.TNIDF;
      }
      return '';
    };
    const x = end(b.e, b.a.TNIDF), y = end(b.e, b.a.TNIDT);
    return x && y && x !== y ? `${x} - ${y}` : x || y;
  };

  // the blocks: signed by the tickets, not downtown, each side in the city, on a curb, on a block whose odd side is known
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [], sideCount = { total: 0, left: {} }, why = {}, bySource = {}, decidedByHouses = [], seasonalBlocks = [], leftDowntown = [];
  for (const [bi, b] of blocks.entries()) {
    if (!b.s.n) continue;
    if (!signed(b.s)) { count(why, b.s.days < MIN_DAYS ? `tickets on fewer than ${MIN_DAYS} days` : `no ticket since ${RECENT}`); continue; }
    const listed = downtownListed(b);
    if (listed || nightWinter(b.s)) {
      count(why, listed ? 'downtown, named in the City\'s overnight releases' : 'tickets at night in winter only (downtown\'s overnight program or a night rule)');
      leftDowntown.push({ block: String(b.a.TLID), street: b.a.FULLNAME, from: b.lo, to: b.hi, tickets: b.s.n, night: b.s.night, summer: b.s.summer });
      continue;
    }
    const v = votes.get(bi), d = decideOdd(tigerOdd(ranges.get(b.a.TLID)), housesOdd(v), pointCount(v));
    count(bySource, d.src);
    if (!d.odd) { count(why, `odd side unknown (${d.src})`); continue; }
    if (d.src.startsWith('houses')) decidedByHouses.push({ block: String(b.a.TLID), street: b.a.FULLNAME, src: d.src });
    const season = seasonal(b.s);
    const sides = [];
    for (const sd of ['L', 'R']) {
      if (!b.inCity[sd]) { count(sideCount.left, 'outside the city'); continue; }
      if (b.median[sd]) { count(sideCount.left, 'a median (divided street)'); continue; }
      sides.push([sd, compass(b.c, sd), [ruleFor(sd === d.odd ? 'odd' : 'even', season)]]);
    }
    if (!sides.length) continue;
    if (season) seasonalBlocks.push({ block: String(b.a.TLID), street: b.a.FULLNAME, from: b.lo, to: b.hi, tickets: b.s.n, aprilToOctober: b.s.summer });
    sideCount.total += sides.length;
    out.push({ c: String(b.a.TLID), s: b.a.FULLNAME, l: limitsOf(b), ...(b.lo != null ? { n: [b.lo, b.hi] } : {}), o: d.odd,
      g: b.c.map(([lo, la]) => [r6(lo), r6(la)]), d: sides });
  }
  out.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c));

  // what the tickets say about the rule: hours, months, weekdays, and the tickets typed with a house number against the side
  // the rule closes at that hour
  const hist = (f, n) => { const h = Array(n).fill(0); for (const x of tickets) { if (!stands(x.status)) continue; h[f(wall(x.issued_date))]++; } return h; };
  const sideOk = exactSides.filter((x) => x.ok).length;
  const switchCheck = {};
  for (const sw of [0, 12, 15, 17, 18, 19, 21]) {
    let ok = 0, n = 0;
    for (const r of tickets) {
      if (!stands(r.status)) continue;
      const loc = parseLocation(r.location);
      if (!loc || loc.hundred) continue;
      n++; if (loc.n % 2 === closedParity(wall(r.issued_date), sw)) ok++;
    }
    switchCheck[`${sw}:00`] = n ? Math.round(1000 * ok / n) / 10 : null;
  }

  // ---------- write --------------------------------------------------------------------------------------------------------
  // dates in Syracuse's time: the day the City's data and the other sources were read
  const localDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: CITY.tz });
  const today = localDay(Date.now());
  const sources = [
    { name: 'Parking Violations 2023 to Present (Open Data Syracuse, City of Syracuse Parking Violations Bureau): the odd/even tickets ("ODD/EVEN PARKING APR-OCT" and "NOV-MAR", CO15-318 (A)2), their dates, blocks and statuses', url: SOURCES.ticketsPage, api: SOURCES.tickets,
      license: `Open Data Syracuse terms of use (${SOURCES.terms}): reuse with the City as the source and the dates; the City's written yes, 2026-12-14 ("using the parking violations data with attribution is okay"); credit Open Data Syracuse. ${DISCLAIMER}`, fetched: localDay(tk.fetched), published: 'updated daily' },
    { name: 'TIGER/Line Shapefiles 2026, Onondaga County: edges and address range features (U.S. Census Bureau)', url: TIGER_PAGE, api: SOURCES.edges,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau (the files\' use constraints)', fetched: today },
    { name: 'TIGER/Line Shapefiles 2026, New York places: Syracuse\'s city limits (U.S. Census Bureau)', url: TIGER_PAGE, api: SOURCES.places,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau', fetched: today },
    { name: 'OpenStreetMap address points (Overpass API), used to settle odd and even sides', url: 'https://www.openstreetmap.org/copyright', api: SOURCES.overpass,
      license: 'ODbL 1.0, © OpenStreetMap contributors', fetched: today },
    { name: 'City Code Sec. 15-318, All night parking prohibited: (a)(2), 24 hour periods starting at 6 PM on signed streets (Municode)', url: CODE_URL, license: 'facts', fetched: today },
    { name: 'City Code Ch. 15, Schedule V, Parking Ticket Fine Schedule: Odd/Even Parking $25 April to October, $60 November to March (Municode)', url: FINES_URL, license: 'facts', fetched: today },
    { name: 'Parking Rules, City of Syracuse Parking Violations Bureau ("from 6 p.m. on an odd day to 6 p.m. on an even day"; "fool\'s days")', url: RULES_PAGE, license: 'facts', fetched: today },
    { name: 'Downtown Syracuse Overnight Parking Restrictions in Effect, City of Syracuse, 2025-10-31 (fines $40 and $75; the downtown blocks)', url: DOWNTOWN_2025, license: 'facts', fetched: today },
  ];
  const lists = dayLists();
  fs.mkdirSync(OUT, { recursive: true });
  const body = JSON.stringify({
    _meta: { city: ID, time_zone: CITY.tz, generated: new Date().toISOString(), sources, license: ODBL, blocks: out.length, sides: sideCount.total,
      format: 'b[] = {c: TIGER/Line edge TLID, s: street, l: cross streets, n: [lowest, highest house number] (TIGER ranges), o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'a side closes 24 hours at a time, from 6 PM on a date to 6 PM the next (City Code Sec. 15-318(a)(2)): rule [-1, 18, 24, 0, 0, 7, "even"] on the odd side names the dates its closings begin (its window the first evening; the closing\'s length is city.json winter.daily\'s), '
        + '"odd" the even side\'s; "winterOdd" and "winterEven" hold only the periods that touch November 1 to April 1 (from October 31 to April 1), for the blocks a seasonal sign covers; '
        + 'flags 1 = holidays too, 2 = towable, 4 = side-switching, applied while data/syracuse/winter.json says on' },
    dates: lists,
    b: out });
  fs.writeFileSync(OUT + 'segments.json', body);
  const gz = zlib.gzipSync(body).length;
  const rep = {
    generated: new Date().toISOString(),
    rule: 'Sec. 15-318(a)(2): on signed streets, 24 hour periods from 6 PM; the even side is closed from 6 PM on an odd date to 6 PM the next day, the odd side from 6 PM on an even date',
    dates: { from: LIST_FROM, to: LIST_TO, ...Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length])) },
    input: { tigerEdges: edges.length, tigerRoadEdges: roads.length, tigerAddressRanges: addrRows.length, oddEvenTickets: tickets.length, ticketsFetched: tk.fetched, osmAddressPoints: points.length },
    streets: { roadEdgesInTheCity: report.edges.inCity, byClass: report.edges.byClass, leftOut: report.edges.leftOut, cityStreets: blocks.length, alongTheCityLine: report.sides.cityLine },
    tickets: { ...tstat, placedOnBlocks: tstat.byRange + tstat.byPoint, blocksWithTickets: ticketed.length,
      streetsNotFound: Object.fromEntries(Object.entries(noStreet).sort((x, y) => y[1] - x[1]).slice(0, 40)),
      notPlaced: Object.fromEntries(Object.entries(unplaced).sort((x, y) => y[1] - x[1]).slice(0, 40)),
      note: 'tickets dismissed, voided or won on appeal are not counted; a ticket with a hundred ("200 WALNUT PL") counts on every block of its street whose TIGER ranges overlap that hundred, one with a house number on the blocks whose ranges hold it, else its approximate point on the nearest block of its street within 40 m' },
    rule_check: {
      exactAddressTickets: exactSides.length, onTheClosedSide: sideOk, share: Math.round(1000 * sideOk / Math.max(1, exactSides.length)) / 10,
      bySwitchHour: switchCheck,
      note: 'tickets typed with a house number (not a hundred): the share whose number has the parity the rule closes at that hour (from 6 PM on an even date to 6 PM the next day, the odd side). bySwitchHour: the same share if the period started at another hour' },
    when: { byHour: hist((t) => t.h, 24), byMonth: hist((t) => t.mo - 1, 12), byWeekday: hist((t) => t.dow, 7), note: 'tickets that stood, Syracuse time; weekday 0 = Sunday' },
    signed: { rule: `tickets on ${MIN_DAYS} or more days since 2023-01-01, one or more since ${RECENT}`, thresholds, leftOut: why,
      note: 'blocks are TIGER edges; a block with tickets on one day only, or none since December 2024, is left out' },
    season: { rule: `${SEASONAL_MIN} or more tickets, 95% or more of them written November to March: the sign's "NOVEMBER 1ST TO APRIL 1ST" (the periods from 6 PM October 31 to the one from 6 PM April 1)`, blocks: seasonalBlocks.length, list: seasonalBlocks,
      note: 'every other block shows the rule all year, the ordinance\'s default and the cautious reading' },
    downtown: { blocks: leftDowntown.length, list: leftDowntown, note: 'downtown\'s overnight program (10 PM to 6 AM, November 1 to April 1, its own signs) is not on the map: the blocks the City\'s releases name, and blocks whose tickets are 80% at night and 90% in winter (5 or more)' },
    parity: { license: ODBL, bySource, decidedByHouses, osm: { ...osmStats, blocksWithPoints: votes.size },
      note: 'odd side from TIGER\'s address ranges; OpenStreetMap houses (two or more, 85% agreeing) settle a block TIGER has no numbers for, and overrule TIGER with three or more' },
    sides: { published: sideCount.total, leftOut: sideCount.left },
    notOnTheMap: {
      unsignedBlocks: 'Signed blocks where no odd/even ticket stood twice since 2023 are not on the map; blocks shown may have lost their signs since.',
      seasons: 'A sign may give dates; only the blocks whose tickets show it are marked November to April.',
      downtown: 'Downtown\'s overnight odd/even program and the central traffic district\'s 12 to 7 AM ban.',
      postedRules: 'Other posted restrictions (no stopping, no parking, permits, meters) win over this map.' },
    output: { blocks: out.length, blockSides: sideCount.total, seasonalBlocks: seasonalBlocks.length, bytes: body.length, gzipBytes: gz },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(rep, null, 1));
  let w = 180, so = 90, e = -180, n = -90;
  for (const b of out) for (const [lo, la] of b.g) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const fetchedDay = new Date(tk.fetched).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: CITY.tz });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS,
    holidaysSource: CODE_URL, holidayRule: 'all',
    fine: '$40 to $75', tow: 'sometimes', fineSource: FINES_URL,
    agency: 'City of Syracuse: Department of Public Works (signs), Syracuse Police Department (tickets), Parking Violations Bureau',
    scheduleUrl: RULES_PAGE, portal: SOURCES.ticketsPage,
    // the daily view (lib/city.js cycleOf): a period from 6 PM each date to 6 PM the next, its side the date's parity, the push at 5 PM
    winter: { from: LIST_FROM, to: LIST_TO, start: SWITCH, end: 24, daily: { at: SWITCH, alert: ALERT, season: SEASON.words } },
    credit: `Blocks from Open Data Syracuse, Parking Violations 2023 to Present (updated daily, read ${fetchedDay}). ${DISCLAIMER} Streets from the U.S. Census Bureau (TIGER/Line 2026); some odd and even sides © OpenStreetMap contributors`,
    creditUrl: SOURCES.ticketsPage,
    // the share card: the City's sign (scripts/cities/og-city.mjs reads `og`; the sign is the parking permitted one)
    og: { h1: 'Know where to<br>park in Syracuse', sub: 'Syracuse odd/even parking, block by block: which side is closed now and until when, with alerts.',
      from: 'from Syracuse open data', no: 'ODD / EVEN', what: 'PARKING', days: 'SIDES SWITCH AT', time: '6 <small>P.M.</small>', tow: '',
      plate: 'Odd side <em>until 6 pm</em>' },
    words: {
      what: 'odd/even parking',
      tagline: 'which side is closed now and until when',
      rule: 'On signed streets a side closes 24 hours at a time, switching at 6 PM: from 6 PM on an odd date to 6 PM the next day, park on the side with odd house numbers; from 6 PM on an even date, on the even side. On the 31st and the 1st, both odd, the odd side stays legal two days.',
      afterpass: 'Every day, holidays too, on the streets signed for it: a closed side stays closed from 6 PM to 6 PM the next day. A $40 ticket, $75 from November to March, and a tow is possible. The posted sign wins: its dates (some say November 1 to April 1) and its side.',
      dataNotes: 'The City keeps no list of the signed streets, so these are the blocks where its police wrote odd/even tickets that stood, on two days or more since 2023 and once since December 2024 (Open Data Syracuse). The rule is City Code Sec. 15-318(a)(2); streets and house numbers are the Census Bureau\'s TIGER/Line. Blocks whose tickets are all November to March show the rule only then.',
      alerts: 'Alerts and calendar reminders run on Syracuse time: one alert at 5 PM the day your side closes at 6 PM.',
    },
    sources }, null, 1));
  // The switch (data/syracuse/winter.json): on, since the code applies every day on signed streets. A build never touches it once
  // it exists (flip it with scripts/cities/winter.mjs if the City ever suspends the rule).
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'on', from: LIST_FROM, at: LIST_FROM + 'T05:00:00.000Z', reason: 'By City Code, every day on signed streets.' }, null, 1) + '\n');
  log(`tickets: ${JSON.stringify({ ...tstat, byStatus: undefined })}`);
  log(`rule check: ${sideOk} of ${exactSides.length} tickets with a house number on the side closed at that hour; by switch hour ${JSON.stringify(switchCheck)}`);
  log(`thresholds: ${JSON.stringify(thresholds)}`);
  log(`left out: ${JSON.stringify(why)}; sides left: ${JSON.stringify(sideCount.left)}`);
  log(`odd side: ${JSON.stringify(bySource)}; OpenStreetMap: ${osmStats.placed} of ${osmStats.points} beside a block`);
  log(`seasonal blocks ${seasonalBlocks.length}; downtown or night-winter blocks ${leftDowntown.length}`);
  log(`wrote ${out.length} blocks, ${sideCount.total} block sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(gz / 1024)} KB gzip)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build();
