#!/usr/bin/env node
// Rochester, Minnesota for CURB (built 2026-12-14, public the same day: scripts/cities/public.mjs; research in
// docs/multi-city/rochester-mn.md).
//
// The rule, City Code Sec. 11-6-49 (Ord. 4388, 2019; season cut to November 1 to April 1 in 2021): on any street in the
// city, every day from 2 AM to 3 PM, November 1 to April 1, cars park on the side with even house numbers on even dates and
// on the side with odd house numbers on odd dates. Not on streets where parking is limited to one side, streets with more
// restrictive posted rules, or metered spaces. Snow or not, holidays too.
//
// What this build reads (raw downloads cached in private/cache/rochester-mn/):
//
//   1. U.S. Census Bureau TIGER/Line 2026, Olmsted County (27109): EDGES (every road edge, its name, class and end nodes)
//      and ADDRFEAT (each edge's left and right house number ranges). Not copyrighted, credit the Census Bureau. A CURB
//      block is one TIGER edge; its TLID is `c`. Its house number ranges give the odd side.
//   2. TIGER/Line 2026 places, Minnesota: Rochester's city limits (GEOID 2754880). A side is in the city when a point 8 m
//      out from the middle of its block is.
//   3. OpenStreetMap address points (Overpass API, ODbL): house numbers along a block settle its odd side where TIGER has
//      no ranges, and overrule TIGER where three or more houses disagree with it. Only the decision is kept, never an
//      address, and that parity data is offered under the ODbL with credit (ODBL below, owner 2026-12-14).
//   4. City of Rochester, Downtown Parking Spaces and Downtown Parking Restriction Zones (the City's Downtown Metered
//      Parking map): curbs with meters or signed spaces, and the signed downtown zones, are left out (the ordinance
//      excludes metered spaces and streets with more restrictive rules). Nothing from these layers is published.
//   5. Olmsted County centerlines (the County's AGOL open data, E-911 address ranges; no license stated): a CHECK only.
//      Where the County's ranges put the odd side across the street from TIGER's and no houses settle it, the block is
//      left out. Nothing from the County is published.
//
// Run: node scripts/cities/rochester-mn.mjs [--refresh]   (Node 18+)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ID = 'rochester-mn';
const OUT = ROOT + `data/${ID}/`;
const CACHE = process.env.CURB_CACHE_DIR || ROOT + `private/cache/${ID}/`;
const REFRESH = process.argv.includes('--refresh');
const UA = 'curb-city-build (+https://curb.guide)';
const log = (...a) => console.error(`[${ID}]`, ...a);

const TIGER = 'https://www2.census.gov/geo/tiger/TIGER2026/';
export const SOURCES = {
  edges: TIGER + 'EDGES/tl_2026_27109_edges.zip',
  addrfeat: TIGER + 'ADDRFEAT/tl_2026_27109_addrfeat.zip',
  places: TIGER + 'PLACE/tl_2026_27_place.zip',
  overpass: 'https://overpass-api.de/api/interpreter',
  spaces: 'https://services1.arcgis.com/zC7pGkrIoR451W0i/arcgis/rest/services/Downtown_Parking_Spaces_ViewLayer/FeatureServer/0',
  zones: 'https://services1.arcgis.com/zC7pGkrIoR451W0i/arcgis/rest/services/Downtown_Parking_Restriction_Zones_View/FeatureServer/0',
  county: 'https://public.gis.olmstedcounty.gov/arcgis/rest/services/AGOL_Open_Data/Olmsted_Transportation/FeatureServer/1',
};
const ROCHESTER = '2754880';   // TIGER place GEOID: Rochester city, Minnesota
const BBOX = [-92.59, 43.87, -92.37, 44.12];   // w, s, e, n: the city limits and a margin (the basemap's box too)

// ---------- facts (checked 2026-12-14; sources in city.json and docs/multi-city/rochester-mn.md) ------------------------

// Sec. 11-6-49(a), as amended in 2021: "No person shall park or leave standing any vehicle on any street in the city on any
// day between the hours of 2:00 a.m. and 3:00 p.m. beginning November 1 and ending April 1, except ... On even-numbered
// calendar dates, vehicles may be parked on the near side of the street adjacent to properties which have been assigned
// even numbers; and On odd-numbered calendar dates ... odd numbers." The window falls on one calendar date, so a date names
// its own window: the first is 2 AM to 3 PM on November 1, the last on April 1 ("ending April 1", read as through April 1,
// the cautious reading; the City's site banner says "November 1 to March 31").
export const WINTER = { from: '2026-11-01', to: '2027-04-01', start: 2, end: 15 };
// Flags: 1 = holidays too ("on any day"; the City: "every day"), 2 = towable (Sec. 11-8-5: a car parked against 11-6-49
// may be towed), 4 = a side-switching rule shown as today's side, applied while data/rochester-mn/winter.json says the City
// enforces it (on, the whole season: the ordinance applies snow or not; the City has ended enforcement early in March).
export const FLAGS = 7;
// The odd side closes on even dates (cars park on the even side), the even side on odd dates.
export const ruleFor = (parity) => [-1, WINTER.start, WINTER.end, 0, 0, FLAGS, parity === 'odd' ? 'even' : 'odd'];

export const CITY = { id: ID, name: 'Rochester', region: 'Minnesota', tz: 'America/Chicago', center: [44.0310, -92.4700], zoom: 15 };   // north and west of downtown (Kutzky Park, Old Northside): the most block sides
// No holiday changes the rule ("on any day"), so none is listed: the six days meters are free don't apply to it.
export const HOLIDAYS = {};
const FEE_PAGE = 'https://www.rochestermn.gov/council-administration/budget-finances/fee-schedule/';
const FEE_2026 = 'https://media-002-us.cdn.govstack.com/rochestermn-us/media/auhfqac5/fee-schedule-test-final.pdf';
const WINTER_PAGE = 'https://www.rochestermn.gov/streets-parking-transit/parking/winter-parking/';
const CODE_URL = 'https://library.municode.com/mn/rochester/codes/code_of_ordinances?nodeId=PTIICOOR_TIT11TRVE_CH11-6PARE_S11-6-49SEPARE';
const ORD_2019 = 'https://rochestercitymn.iqm2.com/Citizens/FileOpen.aspx?Type=4&ID=19827&MeetingID=3440';
const ORD_2021 = 'https://rochestercitymn.iqm2.com/Citizens/FileOpen.aspx?Type=4&ID=25420&MeetingID=4145';
const NEWS_2026 = 'https://www.rochestermn.gov/news/posts/reminders-in-advance-of-anticipated-snow-event/';
const TIGER_PAGE = 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html';
// OpenStreetMap's houses decide or confirm some blocks' odd side, so the parity data derives from an ODbL database: it is
// offered under the ODbL, credited (owner, 2026-12-14: share-alike sources are fine). In segments.json _meta and report.json.
export const ODBL = 'The odd and even sides (segments.json: each block\'s `o` and its rules\' "odd" or "even" list; report.json: parity) are partly derived from OpenStreetMap address points, © OpenStreetMap contributors, and that parity data is available under the Open Database License 1.0 (ODbL, https://opendatacommons.org/licenses/odbl/1-0/). Streets, cross streets and house number ranges: U.S. Census Bureau TIGER/Line 2026, not copyrighted.';
const CITY_LATE = {
  holidaysSource: NEWS_2026,
  holidayRule: 'all',
  fine: '$35', tow: 'sometimes', fineSource: FEE_2026,
  agency: 'City of Rochester Public Works (seasonal parking) and Rochester Police Department (parking enforcement)',
  scheduleUrl: WINTER_PAGE,
  portal: WINTER_PAGE,
  credit: 'Streets and house number ranges from the U.S. Census Bureau (TIGER/Line 2026); some odd and even sides © OpenStreetMap contributors',
  creditUrl: TIGER_PAGE,
  words: {
    what: 'alternate side parking',
    source: 'the City\'s parking code',
    rule: 'From November 1 to April 1, every day from 2 AM to 3 PM: on odd dates park on the side with odd house numbers, on even dates on the even side. From 3 PM to 2 AM either side is fine, so park for the next date before you leave the car overnight.',
    afterpass: 'A $35 ticket, snow or not, and the City Code allows a tow. Posted signs come first: streets with parking on one side only and metered spaces don\'t follow this rule, and this map can\'t tell which streets allow one side only.',
    dataNotes: 'The rule follows City Code Sec. 11-6-49 on every city street with house numbers. Streets and house number ranges come from the U.S. Census Bureau\'s TIGER/Line files; where OpenStreetMap addresses showed the odd numbers on the other side, the houses decided. Downtown\'s metered and signed curbs are left out.',
    alerts: 'Alerts and calendar reminders run on Rochester time: a day your side closes at 2 AM gets one alert around 9 PM the evening before.',
  },
};

// ---------- decoding ---------------------------------------------------------------------------------------------------

// Every date of the season, split by the day of the month: odd dates and even dates ("YYYY-MM-DD").
export function seasonDates(from = WINTER.from, to = WINTER.to) {
  const odd = [], even = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) {
    const iso = new Date(t).toISOString().slice(0, 10);
    (+iso.slice(8, 10) % 2 ? odd : even).push(iso);
  }
  return { odd, even };
}

// A street as TIGER writes it ("2nd St SW", "W Circle Dr NW") and as OpenStreetMap does ("2nd Street Southwest", "West
// Circle Drive Northwest"), in one form: "2 ST SW", "W CIRCLE DR NW".
const SHORT = { STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', BOULEVARD: 'BLVD', PLACE: 'PL', DRIVE: 'DR', COURT: 'CT',
  LANE: 'LN', TERRACE: 'TER', PARKWAY: 'PKWY', HIGHWAY: 'HWY', SQUARE: 'SQ', CIRCLE: 'CIR', TRAIL: 'TRL', ALLEY: 'ALY',
  POINT: 'PT', POINTE: 'PTE', CROSSING: 'XING', HEIGHTS: 'HTS', HILL: 'HL', HILLS: 'HLS', RIDGE: 'RDG', VIEW: 'VW', LANDING: 'LNDG',
  BEND: 'BND', COVE: 'CV', GLEN: 'GLN', GREEN: 'GRN', GROVE: 'GRV', HOLLOW: 'HOLW', MEADOW: 'MDW', MEADOWS: 'MDWS', VALLEY: 'VLY',
  VILLAGE: 'VLG', ESTATES: 'ESTS', SPRINGS: 'SPGS', CREEK: 'CRK', CENTER: 'CTR', EXTENSION: 'EXT', KNOLL: 'KNL', TRACE: 'TRCE',
  CURVE: 'CURV', SAINT: 'ST', MOUNT: 'MT', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW',
  SOUTHEAST: 'SE', SOUTHWEST: 'SW' };
export const streetKey = (s) => String(s || '').toUpperCase().replace(/[.,'’"]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
  .split(' ').map((w) => SHORT[w] || w.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1')).join(' ');

// The parity of a house number field ("1705", "", "1705A" → 1, null, 1)
export const parity = (v) => { const n = parseInt(String(v ?? ''), 10); return n > 0 ? n % 2 : null; };
const flip = (s) => (s === 'L' ? 'R' : s === 'R' ? 'L' : s);
// The side (L | R) with odd house numbers, from each side's parity (1 odd, 0 even, null none). A street with numbers on
// one side only still has an odd and an even side: the other one. null when both sides share a parity or none is known.
export function oddFrom(l, r) {
  if (l === 1 && r !== 1) return 'L';
  if (r === 1 && l !== 1) return 'R';
  if (l === 0 && r === null) return 'R';
  if (r === 0 && l === null) return 'L';
  return null;
}
// TIGER's odd side from an edge's ADDRFEAT rows (LFROMHN, LTOHN, RFROMHN, RTOHN; an edge may have several ranges a side):
// 'L' | 'R', 'mixed' when a side holds both parities, or null without numbers.
export function tigerOdd(rows) {
  const l = new Set(), r = new Set();
  for (const a of rows || []) {
    for (const v of [a.LFROMHN, a.LTOHN]) { const p = parity(v); if (p !== null) l.add(p); }
    for (const v of [a.RFROMHN, a.RTOHN]) { const p = parity(v); if (p !== null) r.add(p); }
  }
  if (l.size > 1 || r.size > 1) return 'mixed';
  return oddFrom(l.size ? [...l][0] : null, r.size ? [...r][0] : null);
}
// The houses' odd side from the address points along a block: { L: [even, odd], R: [even, odd] } counts. Two points at
// least, and 85% of them agreeing; 'mixed' when they don't; null with fewer than two.
export function housesOdd(v) {
  if (!v) return null;
  const oddL = v.L[1] + v.R[0], oddR = v.R[1] + v.L[0], n = oddL + oddR;
  if (n < 2) return null;
  return oddL >= 0.85 * n ? 'L' : oddR >= 0.85 * n ? 'R' : 'mixed';
}
export const pointCount = (v) => (v ? v.L[0] + v.L[1] + v.R[0] + v.R[1] : 0);
// One block's odd side and where it came from: TIGER's ranges, unless the houses disagree (three or more points: the
// houses win; two: unsure); the houses alone where TIGER has none. { odd: 'L' | 'R' | null, src }
export function decideOdd(tiger, houses, points) {
  const t = tiger === 'L' || tiger === 'R' ? tiger : null, h = houses === 'L' || houses === 'R' ? houses : null;
  if (t && h) return t === h ? { odd: t, src: 'tiger, houses agree' } : points >= 3 ? { odd: h, src: 'houses over tiger' } : { odd: null, src: 'tiger and houses disagree' };
  if (t) return { odd: t, src: 'tiger' };
  if (h) return { odd: h, src: 'houses' };
  return { odd: null, src: tiger === 'mixed' || houses === 'mixed' ? 'mixed numbers' : 'no house numbers' };
}

// ---------- files: zip, dBase, shapefile (no dependencies) -------------------------------------------------------------

// The files of a .zip archive (stored or deflated), by name
export function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('not a zip archive');
  const n = buf.readUInt16LE(eocd + 10), out = {};
  for (let i = 0, p = buf.readUInt32LE(eocd + 16); i < n; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28);
    const el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), data = buf.subarray(start, start + size);
    out[name] = method === 0 ? data : zlib.inflateRawSync(data);
    p += 46 + nl + el + cl;
  }
  return out;
}
// A dBase III table: one object per record, numbers as numbers (null when blank), text trimmed
export function dbf(b) {
  const n = b.readUInt32LE(4), hl = b.readUInt16LE(8), rl = b.readUInt16LE(10), fields = [];
  for (let i = 32; b[i] !== 0x0d; i += 32) fields.push({ name: b.toString('latin1', i, i + 11).replace(/\0.*$/, ''), type: String.fromCharCode(b[i + 11]), len: b[i + 16] });
  const rows = [];
  for (let r = 0; r < n; r++) {
    let o = hl + r * rl + 1;
    const row = {};
    for (const f of fields) { const v = b.toString('utf8', o, o + f.len).trim(); row[f.name] = f.type === 'N' ? (v === '' ? null : Number(v)) : v; o += f.len; }
    rows.push(row);
  }
  return rows;
}
// A shapefile's polylines or polygons: each record's parts as [[lng, lat], ...] (null for a null shape)
export function shp(b) {
  const out = [];
  for (let o = 100; o < b.length; ) {
    const len = b.readUInt32BE(o + 4) * 2, type = b.readInt32LE(o + 8);
    if (type === 0) { out.push(null); o += 8 + len; continue; }
    const np = b.readInt32LE(o + 44), nn = b.readInt32LE(o + 48), base = o + 52 + 4 * np, parts = [];
    for (let i = 0; i < np; i++) parts.push(b.readInt32LE(o + 52 + 4 * i));
    const pts = [];
    for (let i = 0; i < nn; i++) pts.push([b.readDoubleLE(base + 16 * i), b.readDoubleLE(base + 16 * i + 8)]);
    out.push(parts.map((s, i) => pts.slice(s, i + 1 < np ? parts[i + 1] : nn)));
    o += 8 + len;
  }
  return out;
}

// ---------- geometry ----------------------------------------------------------------------------------------------------

const LAT0 = 44.02, LON0 = -92.47, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const lonlat = ([x, y]) => [x / KX + LON0, y / KY + LAT0];
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
export const lineLength = (c) => { let n = 0; for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); n += Math.hypot(b[0] - a[0], b[1] - a[1]); } return n; };
// Halfway along a line: the point (in meters) and the line's direction there
export function middle(c) {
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
// point in polygon (rings in [lng, lat]), even-odd
export function inRings(rings, [x, y]) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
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
// Where a point (meters) falls along a piece: distance, the piece's position t (0 to 1), and the side ('L' | 'R')
function along([x1, y1, x2, y2], p) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return null;
  const t = ((p[0] - x1) * dx + (p[1] - y1) * dy) / l2, tc = Math.max(0, Math.min(1, t));
  return { t, dist: Math.hypot(p[0] - x1 - tc * dx, p[1] - y1 - tc * dy), side: dx * (p[1] - y1) - dy * (p[0] - x1) > 0 ? 'L' : 'R', cos: (d) => (dx * d[0] + dy * d[1]) / Math.sqrt(l2) };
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
async function features(url, where, outFields) {
  const out = [];
  for (let off = 0; ; ) {
    const body = new URLSearchParams({ where, outFields, returnGeometry: 'true', outSR: '4326', orderByFields: 'OBJECTID',
      resultOffset: String(off), resultRecordCount: '1000', f: 'json' });
    const j = await (await fetchRetry(url + '/query', { method: 'POST', body, headers: { Accept: 'application/json' } })).json();
    if (j.error) throw new Error(`${url}: ${JSON.stringify(j.error)}`);
    out.push(...(j.features || []));
    if (!j.features || !j.features.length || (j.features.length < 1000 && !j.exceededTransferLimit)) return out;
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
  const a = rows[0] && rows[0].a;
  const missing = fields.filter((k) => !a || !(k in a));
  if (missing.length) throw new Error(`${what}: the data changed shape, missing ${missing.join(', ')}`);
}

// ---------- the build ---------------------------------------------------------------------------------------------------

// A block shorter than this is a piece of an intersection (a divided street's crossing, a corner cut), with no room to park
export const MIN_BLOCK_M = 12;
// Street classes (MTFCC) that are city streets: S1400, local roads and city streets. Left out: S1100 (US Hwy 52, a
// freeway), S1200 (US and state highways and arterials such as 12th St SE and Broadway, posted no parking almost
// everywhere), ramps, service drives, private roads, parking lot roads, alleys and walkways.
const STREET_CLASS = 'S1400';
const CLASS_NAMES = { S1100: 'freeway', S1200: 'highway or arterial', S1630: 'ramp', S1640: 'service drive', S1740: 'private road',
  S1750: 'Census internal', S1780: 'parking lot road', S1500: 'vehicular trail', S1710: 'walkway', S1730: 'alley' };
const NOT_A_CROSS_STREET = new Set(['S1100', 'S1630', 'S1640', 'S1710', 'S1720', 'S1730', 'S1750', 'S1780', 'S1820', 'S1830']);

async function build() {
  const edges = shapefile(await cachedFile('tl_2026_27109_edges.zip', SOURCES.edges), 'tl_2026_27109_edges');
  const addrRows = shapefile(await cachedFile('tl_2026_27109_addrfeat.zip', SOURCES.addrfeat), 'tl_2026_27109_addrfeat');
  const places = shapefile(await cachedFile('tl_2026_27_place.zip', SOURCES.places), 'tl_2026_27_place');
  expectFields(edges, ['TLID', 'MTFCC', 'FULLNAME', 'ROADFLG', 'TNIDF', 'TNIDT'], 'TIGER EDGES');
  expectFields(addrRows, ['TLID', 'LFROMHN', 'LTOHN', 'RFROMHN', 'RTOHN'], 'TIGER ADDRFEAT');
  const city = places.find((x) => x.a.GEOID === ROCHESTER);
  if (!city) throw new Error('Rochester is not in the TIGER places file');
  // OpenStreetMap address points: house number and street only (out tags center: a building's middle)
  const osm = await cachedJson('osm-addresses.json', async () => {
    log('fetching OpenStreetMap address points…');
    const q = `[out:json][timeout:150];(node["addr:housenumber"]["addr:street"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]});way["addr:housenumber"]["addr:street"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]}););out tags center;`;
    return (await fetchRetry(SOURCES.overpass, { method: 'POST', body: new URLSearchParams({ data: q }) })).json();
  });
  // ChangedBy names City staff: never requested
  const spaces = await cachedJson('downtown-spaces.json', () => { log('fetching downtown parking spaces…'); return features(SOURCES.spaces, '1=1', 'OBJECTID,Type,Metered,Curbside,Side,Restrict1,Restrict2,Space_STAT'); });
  const zones = await cachedJson('downtown-zones.json', () => { log('fetching downtown restriction zones…'); return features(SOURCES.zones, '1=1', 'OBJECTID,Label'); });
  // EDIT_USER and GIS911POC name County staff: never requested
  const county = await cachedJson('county-centerlines.json', () => { log('fetching the County\'s centerlines (a check only)…');
    return features(SOURCES.county, "CTU_NAME_L='Rochester' OR CTU_NAME_R='Rochester'", 'OBJECTID,CL_ID,A_L_F_ADD,A_L_T_ADD,A_R_F_ADD,A_R_T_ADD,ST_NAME,ST_TYPE,PRE_DIR,POST_DIR,CTU_NAME_L,CTU_NAME_R'); });
  const points = (osm.elements || []).filter((e) => e.tags && e.tags['addr:housenumber'] && e.tags['addr:street']);
  if (edges.length < 15000 || addrRows.length < 10000) throw new Error(`TIGER: ${edges.length} edges, ${addrRows.length} address ranges: expected over 15,000 and 10,000`);
  if (points.length < 4000) throw new Error(`${points.length} OpenStreetMap address points: expected over 4,000`);
  if (spaces.length < 1500 || county.length < 6000) throw new Error(`${spaces.length} downtown spaces, ${county.length} County centerlines: expected over 1,500 and 6,000`);
  log(`${edges.length} TIGER edges, ${addrRows.length} address ranges, ${points.length} OpenStreetMap addresses, ${spaces.length} downtown spaces, ${zones.length} zones, ${county.length} County centerlines`);

  const ranges = new Map();
  for (const r of addrRows) { if (!ranges.has(r.a.TLID)) ranges.set(r.a.TLID, []); ranges.get(r.a.TLID).push(r.a); }
  const count = (m, k) => { m[k] = (m[k] || 0) + 1; };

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
    if (e.a.MTFCC !== STREET_CLASS) { count(report.edges.leftOut, `class ${e.a.MTFCC} (${CLASS_NAMES[e.a.MTFCC] || 'other'})`); continue; }
    if (!e.a.FULLNAME) { count(report.edges.leftOut, 'no street name (a driveway or service road)'); continue; }
    if (lineLength(c) < MIN_BLOCK_M) { count(report.edges.leftOut, `shorter than ${MIN_BLOCK_M} m (a piece of an intersection)`); continue; }
    if (!inL || !inR) report.sides.cityLine++;
    blocks.push({ e, a: e.a, c, key: streetKey(e.a.FULLNAME), inCity: { L: inL, R: inR }, median: { L: false, R: false } });
  }

  // OpenStreetMap address points onto blocks: the nearest block of the point's own street within 60 m that the point lies
  // beside (not past either end), on the side it lies
  const near = lineGrid(blocks.map((b) => b.c), 60);
  const votes = new Map(), osmStats = { points: points.length, placed: 0, noSuchStreet: 0, notBesideABlock: 0, notANumber: 0 };
  const keys = new Set(blocks.map((b) => b.key));
  for (const el of points) {
    const num = parseInt(el.tags['addr:housenumber'], 10);
    if (!(num > 0)) { osmStats.notANumber++; continue; }
    const key = streetKey(el.tags['addr:street']);
    if (!keys.has(key)) { osmStats.noSuchStreet++; continue; }
    const at = el.center ? [el.center.lon, el.center.lat] : [el.lon, el.lat], p = xy(at);
    let best = null;
    for (const piece of near(p)) {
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

  // the County's centerlines, a check: the County's odd side of the centerline along each block's middle, in the block's
  // direction ('none' without ranges, 'no match' with no centerline of the same direction within 20 m)
  const cLines = county.filter((f) => f.geometry && f.geometry.paths && f.geometry.paths.length === 1).map((f) => ({ a: f.attributes, c: f.geometry.paths[0] }));
  const nearC = lineGrid(cLines.map((x) => x.c), 20);
  const countyOdd = (b) => {
    const { p, d } = middle(b.c);
    let best = null;
    for (const piece of nearC(p)) {
      const h = along(piece, p);
      if (!h || h.dist > 20) continue;
      const cos = h.cos(d);
      if (Math.abs(cos) < 0.87) continue;
      if (!best || h.dist < best.dist) best = { li: piece[4], dist: h.dist, same: cos > 0 };
    }
    if (!best) return 'no match';
    const a = cLines[best.li].a, o = oddFrom(parity(a.A_L_F_ADD) ?? parity(a.A_L_T_ADD), parity(a.A_R_F_ADD) ?? parity(a.A_R_T_ADD));
    return o ? (best.same ? o : flip(o)) : 'none';
  };

  // each block's odd side: TIGER's ranges and the houses, then the County's check
  const bySource = {}, countyCheck = {}, withheld = [], gapStreets = {};
  for (const [bi, b] of blocks.entries()) {
    const t = tigerOdd(ranges.get(b.a.TLID)), v = votes.get(bi), h = housesOdd(v);
    const d = decideOdd(t, h, pointCount(v));
    const ck = countyOdd(b);
    if (d.odd && (ck === 'L' || ck === 'R') && ck !== d.odd && d.src === 'tiger') {
      // TIGER alone against the County's E-911 ranges, and no houses to settle it: unsure, left out
      withheld.push({ block: String(b.a.TLID), street: b.a.FULLNAME, tiger: d.odd, county: ck });
      b.odd = null; b.src = 'tiger and the County disagree';
    } else { b.odd = d.odd; b.src = d.src; }
    count(bySource, b.src);
    if (b.odd) count(countyCheck, `${b.src}: ${ck === 'L' || ck === 'R' ? (ck === b.odd ? 'County agrees' : 'County disagrees') : `County ${ck}`}`);
    else {
      count(countyCheck, `left out (${b.src}): ${ck === 'L' || ck === 'R' ? 'County has numbers' : `County ${ck}`}`);
      if (b.src === 'no house numbers' && (ck === 'L' || ck === 'R')) count(gapStreets, b.a.FULLNAME);
    }
  }

  // divided streets: a block with another block of the same street within 20 m alongside, running the other way, has the
  // median on that side, not a curb (its rule goes only on the outer side). This block's middle lies on the other block's
  // side that faces this block, which (the two running opposite ways) is the side of this block facing the other.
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

  // downtown: curbs with the City's metered or signed spaces, and the City's signed downtown zones, are left out
  const spaceAt = (f) => { const r = f.geometry && f.geometry.rings && f.geometry.rings[0]; return r ? [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length] : null; };
  // (each space goes on the nearest road edge of any class within 25 m, so a space along Broadway never lands on a side
  // street's corner)
  const cityRoads = roads.filter((e) => e.inCity), blockOf = new Map(blocks.map((b, bi) => [b.e, bi]));
  const nearR = lineGrid(cityRoads.map((e) => e.g[0]), 25);
  const downtown = { spaces: 0, onACityStreet: 0, sidesWithSpaces: 0, sidesInZones: 0, byType: {} };
  const signed = new Set();
  for (const f of spaces) {
    if (!/^YES/i.test(String(f.attributes.Curbside || ''))) continue;
    const at = spaceAt(f);
    if (!at) continue;
    const p = xy(at);
    let best = null;
    for (const piece of nearR(p)) { const h = along(piece, p); if (h && h.dist <= 25 && (!best || h.dist < best.dist)) best = { e: cityRoads[piece[4]], dist: h.dist, side: h.side }; }
    downtown.spaces++;
    count(downtown.byType, String(f.attributes.Type || 'unknown'));
    if (!best || !blockOf.has(best.e)) continue;
    downtown.onACityStreet++;
    signed.add(blockOf.get(best.e) + best.side);
  }
  const zoneRings = zones.filter((z) => z.geometry && z.geometry.rings).map((z) => ({ label: z.attributes.Label, rings: z.geometry.rings }));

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

  // the blocks: each side in the city, on a curb (not a median), not signed downtown, on a block whose odd side is known
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [], sideCount = { total: 0, left: {} };
  for (const [bi, b] of blocks.entries()) {
    const sides = [];
    for (const sd of ['L', 'R']) {
      if (!b.inCity[sd]) { count(sideCount.left, 'outside the city'); continue; }
      if (b.median[sd]) { count(sideCount.left, 'a median (divided street)'); continue; }
      if (!b.odd) { count(sideCount.left, `odd side unknown (${b.src})`); continue; }
      if (signed.has(bi + sd)) { downtown.sidesWithSpaces++; count(sideCount.left, 'downtown: metered or signed spaces'); continue; }
      const z = zoneRings.find((zr) => inRings(zr.rings, sidePoint(b.c, sd)));
      if (z) { downtown.sidesInZones++; count(sideCount.left, `downtown zone: ${z.label}`); continue; }
      sides.push([sd, compass(b.c, sd), [ruleFor(sd === b.odd ? 'odd' : 'even')]]);
    }
    if (!sides.length) continue;
    sideCount.total += sides.length;
    const nums = (ranges.get(b.a.TLID) || []).flatMap((a) => [a.LFROMHN, a.LTOHN, a.RFROMHN, a.RTOHN]).map((v) => parseInt(v, 10)).filter((v) => v > 0);
    out.push({ c: String(b.a.TLID), s: b.a.FULLNAME, l: limitsOf(b),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), o: b.odd,
      g: b.c.map(([lo, la]) => [r6(lo), r6(la)]), d: sides, src: b.src });
  }
  out.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c));
  // where each published block's odd side came from: TIGER's ranges, unless listed here (the houses decided)
  const srcCount = {}, byHouses = [];
  for (const b of out) {
    count(srcCount, b.src);
    if (b.src.startsWith('houses')) byHouses.push({ block: b.c, street: b.s, limits: b.l, src: b.src });
    delete b.src;
  }

  // ---------- write -----------------------------------------------------------------------------------------------------
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'TIGER/Line Shapefiles 2026, Olmsted County: edges and address range features (U.S. Census Bureau)', url: TIGER_PAGE, api: SOURCES.edges,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau (the files\' use constraints)', fetched: today },
    { name: 'TIGER/Line Shapefiles 2026, Minnesota places: Rochester\'s city limits (U.S. Census Bureau)', url: TIGER_PAGE, api: SOURCES.places,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau', fetched: today },
    { name: 'OpenStreetMap address points (Overpass API), used to settle odd and even sides', url: 'https://www.openstreetmap.org/copyright', api: SOURCES.overpass,
      license: 'ODbL 1.0, © OpenStreetMap contributors', fetched: today },
    { name: 'Downtown Metered Parking map: Downtown Parking Spaces and Downtown Parking Restriction Zones (City of Rochester)', url: 'https://experience.arcgis.com/experience/a4a7ac6330134b39b91507dda5a57738', api: SOURCES.spaces,
      license: 'No license stated (a disclaimer: "reference only"); used only to leave out downtown\'s metered and signed curbs, nothing published', fetched: today },
    { name: 'Olmsted County centerlines, E-911 address ranges (County AGOL open data, Olmsted County Transportation)', url: 'https://www.olmstedcounty.gov/business/building-development-gis/building-well-septic/about-gis-maps-addressing', api: SOURCES.county,
      license: 'No license stated (a disclaimer only; also in the State\'s compilation of counties that opted in to share road centerlines openly); a check only, nothing published', fetched: today },
    { name: 'City Code Sec. 11-6-49, Seasonal parking restrictions: paragraph (a) as amended in 2021 (the Council\'s agenda file)', url: CODE_URL, page: ORD_2021, license: 'facts', fetched: today },
    { name: 'Ordinance No. 4388 (2019): Sec. 11-6-49 (b) exemptions and (d) snow emergencies, Sec. 11-8-5 towing (the Council\'s agenda file)', url: ORD_2019, license: 'facts', fetched: today },
    { name: 'Reminders in Advance of Anticipated Snow Event, City of Rochester, 2026-03-13 ("in effect from 2 a.m. to 3 p.m. every day")', url: NEWS_2026, license: 'facts', fetched: today },
    { name: 'Winter Parking, City of Rochester', url: WINTER_PAGE, license: 'facts', fetched: today },
    { name: '2026 Fee Schedule, City of Rochester (Parking Ticket - On-Street Violation)', url: FEE_PAGE, page: FEE_2026, license: 'facts', fetched: today },
  ];
  const { odd, even } = seasonDates();
  fs.mkdirSync(OUT, { recursive: true });
  const body = JSON.stringify({
    _meta: { city: ID, time_zone: CITY.tz, generated: new Date().toISOString(), winter: true, sources, license: ODBL, blocks: out.length, sides: sideCount.total,
      format: 'b[] = {c: TIGER/Line edge TLID, s: street, l: cross streets, n: [lowest, highest house number] (TIGER ranges), o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [-1, 2, 15, 0, 0, 7, "odd"|"even"]: no parking 2 AM to 3 PM on the dates of that list in `dates` (the odd side closes on even dates, the even side on odd dates, November 1 to April 1); '
        + 'flags 1 = holidays too, 2 = towable, 4 = a side-switching rule, applied while data/rochester-mn/winter.json says the City enforces it' },
    dates: { odd, even },
    b: out });
  fs.writeFileSync(OUT + 'segments.json', body);
  const gz = zlib.gzipSync(body).length;
  const rep = {
    generated: new Date().toISOString(),
    season: `${WINTER.from} to ${WINTER.to}, 2 AM to 3 PM every day`, dates: { odd: odd.length, even: even.length },
    input: { tigerEdges: edges.length, tigerRoadEdges: roads.length, tigerAddressRanges: addrRows.length, osmAddressPoints: points.length,
      downtownSpaces: spaces.length, downtownZones: zones.length, countyCenterlines: county.length },
    streets: { roadEdgesInTheCity: report.edges.inCity, byClass: report.edges.byClass, leftOut: report.edges.leftOut, cityStreets: blocks.length,
      alongTheCityLine: report.sides.cityLine,
      note: 'a road edge counts when a point 8 m out from its middle, on either side, lies inside Rochester\'s city limits (TIGER places 2026); only the sides inside get a rule' },
    parity: { license: ODBL, bySource, blocksPublished: srcCount, decidedByHouses: byHouses,
      sourceNote: 'every published block\'s odd side is TIGER\'s (its ranges on both sides, or on one side with the other parity across), checked by OpenStreetMap houses where "tiger, houses agree", except the blocks in decidedByHouses',
      osm: { ...osmStats, blocksWithPoints: votes.size },
      countyCheck: Object.fromEntries(Object.entries(countyCheck).sort()), withheld: { blocks: withheld.length, list: withheld },
      noNumbersInTigerButTheCountyHasThem: { blocks: Object.values(gapStreets).reduce((a, b) => a + b, 0), streets: Object.fromEntries(Object.entries(gapStreets).sort((x, y) => y[1] - x[1])),
        note: 'blocks left out because TIGER has no house numbers and no houses settle them, where the County\'s E-911 centerlines have numbers: the County\'s data, if it may be used, would add them' },
      note: 'odd side from TIGER\'s address ranges; OpenStreetMap houses (two or more, 85% agreeing) settle a block TIGER has no numbers for, and overrule TIGER with three or more; a TIGER side the County\'s E-911 ranges put across the street, with no houses to settle it, is left out. The County is a check only.' },
    dividedStreets: { medianSidesDropped: medians, streets: Object.fromEntries(Object.entries(medianStreets).sort((x, y) => y[1] - x[1])), note: 'a block with another block of its street within 20 m running the other way has the median on that side' },
    downtown: { ...downtown, note: 'the City\'s downtown curbside spaces (metered, loading, accessible, bus and others) put on the nearest block side within 25 m, and sides whose curb point lies in a downtown restriction zone ("No Parking 2AM-6AM All Days", "No Parking 6AM-9AM Saturdays"): left out, as the ordinance excludes metered spaces and streets with more restrictive rules' },
    sides: { published: sideCount.total, leftOut: sideCount.left },
    notOnTheMap: {
      oneSideStreets: 'Streets where parking is allowed on one side only are exempt (Sec. 11-6-49(b)); no data says which they are, so they show the rule.',
      postedRules: 'Other posted restrictions (no parking zones, signed hours) win over this map.',
      snowEmergencies: 'Declared snow emergencies (Sec. 11-8-3) add snow emergency route and downtown restrictions; the seasonal rule stays in effect.',
      tickets: 'The City publishes no parking ticket data.' },
    output: { blocks: out.length, blockSides: sideCount.total, bytes: body.length, gzipBytes: gz },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(rep, null, 1));
  // city.json: the city's facts and the map's frame (its blocks)
  let w = 180, so = 90, e = -180, n = -90;
  for (const b of out) for (const [lo, la] of b.g) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS, ...CITY_LATE, winter: WINTER, sources }, null, 1));
  // The switch (data/rochester-mn/winter.json): on, from the season's first day, since the ordinance applies every day of
  // the season whether or not it snows. When the City ends enforcement early (March 5, 2024; March 11, 2025), switch it
  // with scripts/cities/winter.mjs. A build never touches it once it exists.
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'on', from: WINTER.from, at: WINTER.from + 'T05:01:00.000Z', reason: 'By City Code, every day from November 1 to April 1, snow or not.' }, null, 1) + '\n');
  log(`city streets: ${blocks.length} of ${report.edges.inCity} road edges in the city; left out ${Object.entries(report.edges.leftOut).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  log(`odd side: ${JSON.stringify(bySource)}; County check: ${JSON.stringify(countyCheck)}`);
  log(`OpenStreetMap: ${osmStats.placed} of ${osmStats.points} addresses beside a block, on ${votes.size} blocks; withheld ${withheld.length}; medians ${medians}; downtown ${JSON.stringify({ ...downtown, byType: undefined })}`);
  log(`sides left out: ${JSON.stringify(sideCount.left)}`);
  log(`wrote ${out.length} blocks, ${sideCount.total} block sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(gz / 1024)} KB gzip)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build();
