#!/usr/bin/env node
// Grand Rapids, Michigan for CURB (built 2026-11-30, by docs/multi-city/city-build.md). Writes data/grand-rapids/ from the
// City of Grand Rapids' public map server (maps.grcity.us, open to scripts):
//
//   1. Parking Restrictions (ArcGIS_Online/MobileGR_Data_Inventory/FeatureServer/6, Mobile GR and Parking Services; the
//      layer behind the City's "Odd and Even Season Parking Restrictions" map, which the City's odd/even request form links
//      to): 19,980 curb lines, each drawn along its curb with the posted rule. 2,526 read "No Parking Odd Dates" or "No
//      Parking Even Dates", with the hours and season as text ("1 am - 6 pm / Nov 1 - Apr 1") and the side of the street
//      (North, East, South, West). The same layer is served again as MobileGR_OpenData/MapServer/1.
//   2. Street centerlines (ArcGIS_Online/Engineering_Map_View/MapServer/29, "General Street View", City Engineering): 10,859
//      street segments with names, left and right address ranges, owner and functional class. A curb line belongs to the
//      centerline it runs along, on the side it is drawn on.
//   3. Neighborhoods (ArcGIS_Online/Planning_Atlas/MapServer/6): the City's 37 neighborhood areas.
//   4. Seasonal Parking Restrictions (ArcGIS_Online/SeasonalParkingRestrictions/FeatureServer/0): the City's street layer of
//      odd/even and one side streets ("Seasonal Parking restrictions by LSS"), read only for a cross check.
//   5. Parcels (ArcGIS_Online/UE_Basemap/MapServer/24), the property address and outline only, in two sample areas: the
//      check that the centerline's address ranges put odd numbers on the side the houses are.
//
// The rule (City Code Sec. 10.70): from 12:01 AM November 1 to 11:59 PM April 1, on every block posted for it, parking is
// prohibited 1 AM to 6 PM on the even numbered side on odd dates and on the odd numbered side on even dates. Each curb's
// sign names the dates it closes, so the build takes the side from the sign, not from house numbers.
//
// Run: node scripts/cities/grand-rapids.mjs [--refresh]   (Node 18+; inputs cached in private/cache/grand-rapids/)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/grand-rapids/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/grand-rapids/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[grand-rapids]', ...a);

const GR = 'https://maps.grcity.us/arcgis/rest/services/ArcGIS_Online/';
export const RESTRICTIONS_URL = GR + 'MobileGR_Data_Inventory/FeatureServer/6';
export const CENTERLINE_URL = GR + 'Engineering_Map_View/MapServer/29';
export const HOODS_URL = GR + 'Planning_Atlas/MapServer/6';
export const STREETS_URL = GR + 'SeasonalParkingRestrictions/FeatureServer/0';
export const PARCELS_URL = GR + 'UE_Basemap/MapServer/24';
const WEBMAP = 'https://grandrapids.maps.arcgis.com/apps/mapviewer/index.html?webmap=38ef3f0c4c604e5f94b9720ad519f794';

// ---------- facts (checked 2026-11-30; sources in city.json and docs/multi-city/grand-rapids.md) ------------------------

// City Code Sec. 10.70 (Ord. 2001-43, 2002-47): "From 12:01 a.m. on November 1 of each year until 11:59 p.m. on April 1 of
// the following year ... On each even numbered day, starting at 1:00 a.m. and until 6:00 p.m. on the same even numbered
// day, parking is prohibited on the odd numbered side of the street. On each odd numbered day ... on the even numbered
// side". The window falls on one calendar date, so a date names its own window: the first is 1 AM to 6 PM on November 1,
// the last 1 AM to 6 PM on April 1. "Whether snow is present or not" (Public Works): every day of the season.
export const WINTER = { from: '2026-11-01', to: '2027-04-01', start: 1, end: 18 };
// Flags: 1 = holidays too (the section has no holiday exception), 2 = towable (Sec. 10.64: a car parked against the
// chapter may be ticketed and removed to the pound), 4 = a side-switching rule shown as today's side, applied while
// data/grand-rapids/winter.json says the City enforces it (on, the whole season: the ordinance applies every day).
export const FLAGS = 7;
export const RULE_TEXT = { 'NO PARKING ODD DATES': 'odd', 'NO PARKING EVEN DATES': 'even' };

export const CITY = { id: 'grand-rapids', name: 'Grand Rapids', region: 'Michigan', tz: 'America/Detroit',
  center: [42.9740, -85.6880], zoom: 15 };   // the West Side (West Grand, John Ball Park): the densest odd/even blocks
// "Paid on-street parking is not enforced on the following holidays" (Mobile GR, Street Parking), on their calendar dates.
// The odd/even rule has no holiday exception, so they change nothing on this map.
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': "Presidents' Day",
  '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-04': 'Independence Day', '2026-09-07': 'Labor Day',
  '2026-11-11': 'Veterans Day', '2026-11-26': 'Thanksgiving Day', '2026-11-27': 'Day after Thanksgiving',
  '2026-12-24': 'Christmas Eve', '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': "Presidents' Day",
  '2027-05-31': 'Memorial Day', '2027-06-19': 'Juneteenth', '2027-07-04': 'Independence Day', '2027-09-06': 'Labor Day',
  '2027-11-11': 'Veterans Day', '2027-11-25': 'Thanksgiving Day', '2027-11-26': 'Day after Thanksgiving',
  '2027-12-24': 'Christmas Eve', '2027-12-25': 'Christmas Day',
};
const CITY_LATE = {
  holidaysSource: 'https://www.grandrapidsmi.gov/departments/mobile-gr/parking/street-parking/',
  holidayRule: 'all',
  fine: '$20', tow: 'sometimes',
  fineSource: 'https://www.grandrapidsmi.gov/media/yzacoprw/parking-ticket-schedule-of-finesupdated_05_08_24.pdf',
  agency: 'City of Grand Rapids Mobile GR and Public Works',
  scheduleUrl: 'https://www.grandrapidsmi.gov/departments/mobile-gr/parking/street-parking/oddeven-parking/',
  words: {
    what: 'odd/even parking',
    rule: 'From November 1 to April 1, on streets signed for odd/even parking: on odd dates, 1 AM to 6 PM, park on the side with odd house numbers; on even dates, the even side. From 6 PM to 1 AM either side is fine.',
    afterpass: 'A $20 ticket ($40 after 10 days, $60 after 90), snow or not, and the City Code allows a tow. Streets signed for one side parking all winter are not on this map yet.',
    dataNotes: 'Odd/even curbs come from the City\'s Parking Restrictions layer (Mobile GR), which draws each signed curb with the dates it closes; they are placed on the City\'s street centerlines by the side they are drawn on. Season, hours and fine follow City Code Sec. 10.70 and the City\'s schedule of fines. Where a curb\'s sign and its house numbers disagree, the side shows both dates.',
    alerts: 'Alerts and calendar reminders run on Grand Rapids time: a day your side closes at 1 AM gets one alert around 9 PM the evening before.',
  },
};

// ---------- decoding ---------------------------------------------------------------------------------------------------

// The curb's sign → the dates it closes ('odd' | 'even'), or null for anything else ("No parking Odd Dates" once).
export const closesOn = (restrict) => RULE_TEXT[String(restrict || '').replace(/\s+/g, ' ').trim().toUpperCase()] || null;
// ADD_RESTR, "1 am - 6 pm / Nov 1 - Apr 1" (also "1AM - 6PM", "1AM-6PM", "1 AM - 6 PM/ Nov 1 - Apr 1", with "/ Double",
// "/ Left", "/ Right" after it): the hours and season it states, { from, to, season, extra }, or null when it states none.
export function parseAddRestr(s) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const hm = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*-\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(t);
  const h24 = (h, m, ap) => ((+h % 12) + (/pm/i.test(ap) ? 12 : 0)) + (m ? +m / 60 : 0);
  const from = hm ? h24(hm[1], hm[2], hm[3]) : null, to = hm ? h24(hm[4], hm[5], hm[6]) : null;
  const sea = /(Nov)\s*(\d{1,2})?\s*-\s*(Apr)\s*(\d{1,2})/i.exec(t);
  const season = sea ? `Nov ${sea[2] || '?'} - Apr ${sea[4]}` : null;
  const extra = t.split('/').map((x) => x.trim()).filter((x) => x && !/\d\s*(am|pm)/i.test(x) && !/^Nov/i.test(x));
  return { from, to, season, extra };
}
// Does a row's text agree with the ordinance (1 AM to 6 PM, November 1 to April 1)? Rows with no text follow the
// ordinance (it applies to every posted block); rows that state something else are counted, never silently changed.
export function agreesWithOrdinance(p) {
  if (!p) return true;
  return (p.from === null || (p.from === WINTER.start && p.to === WINTER.end)) && (!p.season || p.season === 'Nov 1 - Apr 1' || p.season === 'Nov ? - Apr 1');
}
// The rule a side's sign gives: 1 AM to 6 PM on the dates of the file's 'odd' or 'even' list.
export const ruleOf = (list) => [-1, WINTER.start, WINTER.end, 0, 0, FLAGS, list];

// Every date of the season, split by the day of the month: odd dates and even dates ("YYYY-MM-DD").
export function seasonDates(from = WINTER.from, to = WINTER.to) {
  const odd = [], even = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) {
    const iso = new Date(t).toISOString().slice(0, 10);
    (+iso.slice(8, 10) % 2 ? odd : even).push(iso);
  }
  return { odd, even };
}

// A street as the centerline writes it ("LYON ST NE", "28TH ST SW") and as the curb layer does ("Lyon Street Northeast"),
// in one form: "LYON ST NE", "28 ST SW".
const SHORT = { STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', BOULEVARD: 'BLVD', PLACE: 'PL', DRIVE: 'DR', COURT: 'CT',
  LANE: 'LN', TERRACE: 'TER', PARKWAY: 'PKWY', HIGHWAY: 'HWY', SQUARE: 'SQ', CIRCLE: 'CIR', TRAIL: 'TRL', ALLEY: 'ALY',
  SAINT: 'ST', MOUNT: 'MT', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE',
  SOUTHWEST: 'SW' };
export const streetKey = (s) => String(s || '').toUpperCase().replace(/[.,'’"]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
  .split(' ').map((w) => SHORT[w] || w.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1')).join(' ');
const DIRS = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW']);
const TYPES = new Set(['ST', 'AVE', 'RD', 'BLVD', 'PL', 'DR', 'CT', 'LN', 'TER', 'PKWY', 'HWY', 'SQ', 'CIR', 'TRL', 'ALY', 'WAY']);
// A street's name without its type and quadrant, spaces dropped: "Pine Grove St NW" and "Pinegrove Street Northwest" →
// "PINEGROVE"
export function streetCore(s) {
  const w = streetKey(s).split(' ').filter(Boolean);
  if (w.length > 1 && DIRS.has(w[w.length - 1])) w.pop();
  if (w.length > 1 && TYPES.has(w[w.length - 1])) w.pop();
  return w.join('');
}
// "LYON ST NE" → "Lyon St NE", "28TH ST SW" → "28th St SW", "MCREYNOLDS AVE NW" → "McReynolds Ave NW"
export function streetLabel(full) {
  return String(full || '').replace(/\s+/g, ' ').trim().split(' ').map((w) => {
    if (DIRS.has(w)) return w;
    if (/^\d/.test(w)) return w.toLowerCase();
    const t = w.charAt(0) + w.slice(1).toLowerCase();
    return t.replace(/^Mc(\w)/, (m, c) => 'Mc' + c.toUpperCase());
  }).join(' ');
}
// The centerline's full name from its parts (FULLNAME is the same on every row seen; the parts are the fallback).
const fullName = (a) => (String(a.FULLNAME || '').trim() || [a.PREFIXDIRE, a.STREETNAME, a.SUFFIXTYPE, a.SUFFIXDIRE].map((x) => String(x || '').trim()).filter(Boolean).join(' '));
// Names that are not a cross street: alleys, ramps and freeways
export const notACrossStreet = (a) => / ALY\b/.test(' ' + fullName(a).toUpperCase()) || [11, 12].includes(Number(a.FUNCTIONAL)) || /\bRAMP\b|^I ?\d|^US ?\d|^M ?\d/i.test(fullName(a));
// "HERITAGE HILL" → "Heritage Hill"
export const titleCase = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/(^|[\s\-\/(])([a-z])/g, (m, p, c) => p + c.toUpperCase());

// ---------- geometry ----------------------------------------------------------------------------------------------------

const LAT0 = 42.96, LON0 = -85.66, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
// The angle between two compass words in steps of 45 degrees (0 to 4), or null
export function compassGap(a, b) {
  const i = COMPASS.indexOf(a), j = COMPASS.indexOf(b);
  if (i < 0 || j < 0) return null;
  const d = Math.abs(i - j) % 8;
  return Math.min(d, 8 - d);
}
const parity = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n % 2 : null; };
// The side (L | R) with odd house numbers from the address ranges. A street with house numbers on one side only still has
// an odd and an even side: the other one.
export function oddSide(a) {
  const l = parity(a.LEFTFROMAD) ?? parity(a.LEFTTOADDR), r = parity(a.RIGHTFROMA) ?? parity(a.RIGHTTOADD);
  if (l === 1 && r !== 1) return 'L';
  if (r === 1 && l !== 1) return 'R';
  if (l === 0 && r === null) return 'R';
  if (r === 0 && l === null) return 'L';
  return null;
}
// Points every `step` meters along a line (ends trimmed by `trim` meters), each with the line's direction there.
export function samples(c, step = 4, trim = 2) {
  const pts = c.map(xy), segs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); total += d; }
  const out = [];
  if (total < 2 * trim + 1) trim = 0;
  for (let s = trim; s <= total - trim + 1e-9; s += Math.min(step, Math.max(1, (total - 2 * trim) / 2))) {
    let rest = s, i = 0;
    while (i < segs.length - 1 && rest > segs[i]) { rest -= segs[i]; i++; }
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], t = segs[i] ? rest / segs[i] : 0, len = segs[i] || 1;
    out.push({ p: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], d: [(x2 - x1) / len, (y2 - y1) / len] });
  }
  return out;
}
export const lineLength = (c) => { let n = 0; for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); n += Math.hypot(b[0] - a[0], b[1] - a[1]); } return n; };
// point in polygon (rings in [lng, lat]), even-odd
export function inRings(rings, [x, y]) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------- fetching ----------------------------------------------------------------------------------------------------

async function post(url, params, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams(params),
        headers: { Accept: 'application/json', 'User-Agent': 'curb-city-build (+https://curb.guide)' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const j = await r.json();
      if (j.error) throw new Error(`${url}: ${JSON.stringify(j.error)}`);
      return j;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((res) => setTimeout(res, 2500 * i));
    }
  }
}
async function features(url, where, outFields, order, extra = {}) {
  const out = [];
  for (let off = 0; ; ) {
    const j = await post(url + '/query', { where, outFields, returnGeometry: 'true', outSR: '4326', orderByFields: order,
      resultOffset: off, resultRecordCount: 1000, f: 'json', ...extra });
    const page = j.features || [];
    out.push(...page);
    if (!page.length || (page.length < 1000 && !j.exceededTransferLimit)) return out;
    off += page.length;
  }
}
async function cached(name, fetcher) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
function expectFields(list, fields, what) {
  const a = list[0] && list[0].attributes;
  const missing = fields.filter((k) => !a || !(k in a));
  if (missing.length) throw new Error(`${what}: the City's data changed shape, missing ${missing.join(', ')}`);
}

// Two sample areas for the address check (parcels' property addresses): Heritage Hill and Midtown, and the West Side
// around John Ball Park. Envelopes in WGS84 (w, s, e, n).
const PARCEL_AREAS = [[-85.6600, 42.9520, -85.6380, 42.9700], [-85.7000, 42.9550, -85.6800, 42.9700]];

// ---------- the build ---------------------------------------------------------------------------------------------------

async function build() {
  // Creator and Editor name City staff: never requested. Last_Editor is the date of the last edit.
  const R_FIELDS = 'OBJECTID_1,OBJECTID,RESTRICT_,STREET,DIRECTION,ADD_RESTR,ZONE_ID,Shape_Leng,Last_Editor';
  const L_FIELDS = 'OBJECTID,ASSETID,ENABLED,FACILITYID,SUBTYPE,OWNER,ONEWAY,PREFIXDIRE,STREETNAME,SUFFIXTYPE,SUFFIXDIRE,LEFTFROMAD,LEFTTOADDR,RIGHTFROMA,RIGHTTOADD,FULLNAME,COMMUNITY,FUNCTIONAL,DATE_MODIF';
  const where = `RESTRICT_ IN ('No Parking Odd Dates','No Parking Even Dates','No Parking Seasonal')`;
  const rows = await cached('parking-restrictions.json', () => { log('fetching parking restrictions…'); return features(RESTRICTIONS_URL, where, R_FIELDS, 'OBJECTID_1'); });
  const total = await cached('parking-restrictions-count.json', async () => (await post(RESTRICTIONS_URL + '/query', { where: '1=1', returnCountOnly: 'true', f: 'json' })).count);
  const lines = await cached('centerlines.json', () => { log('fetching street centerlines…'); return features(CENTERLINE_URL, '1=1', L_FIELDS, 'OBJECTID'); });
  const hoods = await cached('neighborhoods.json', () => { log('fetching neighborhoods…'); return features(HOODS_URL, '1=1', 'OBJECTID,NEBRH', 'OBJECTID'); });
  // LastEditor names City staff: never requested
  const streets = await cached('seasonal-streets.json', () => { log('fetching the seasonal parking street layer…'); return features(STREETS_URL, '1=1', 'OBJECTID,Type,Road,LastDate', 'OBJECTID'); });
  // Owner and taxpayer names and addresses: never requested. Only the property's own address number and street.
  const parcels = await cached('parcels-sample.json', async () => {
    log('fetching parcels in the sample areas…');
    const out = [];
    for (const [w, s, e, n] of PARCEL_AREAS) out.push(...await features(PARCELS_URL, '1=1', 'OBJECTID,PROPADDRESSNUMBER,PROPADDSTREET', 'OBJECTID',
      { geometry: JSON.stringify({ xmin: w, ymin: s, xmax: e, ymax: n, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', geometryPrecision: '6' }));
    return out;
  });
  expectFields(rows, R_FIELDS.split(','), 'Parking Restrictions');
  expectFields(lines, L_FIELDS.split(','), 'street centerlines');
  const oe = rows.filter((f) => closesOn(f.attributes.RESTRICT_));
  if (oe.length < 2000 || oe.length > 4000) throw new Error(`${oe.length} odd/even curb lines: expected 2,000 to 4,000`);
  if (lines.length < 9000) throw new Error(`${lines.length} centerlines: expected over 9,000`);
  log(`${total} parking restriction lines, ${oe.length} odd/even, ${lines.length} centerline segments, ${hoods.length} neighborhoods, ${streets.length} seasonal streets, ${parcels.length} sample parcels`);

  // centerlines: one block per segment, keyed by ASSETID (the City's asset id, unique; FACILITYID repeats on 493 split
  // segments). 7 segments drawn in more than one piece are left out.
  const segs = [], ids = new Map();
  let multiPart = 0;
  for (const f of lines) {
    const a = f.attributes, paths = f.geometry && f.geometry.paths;
    if (paths && paths.length > 1) { multiPart++; continue; }
    if (!paths || paths[0].length < 2 || !(Number(a.ASSETID) > 0)) continue;
    const id = String(Math.round(a.ASSETID));
    ids.set(id, (ids.get(id) || 0) + 1);
    segs.push({ a, id, key: streetKey(fullName(a)), core: streetCore(fullName(a)), c: paths[0].map((p) => [p[0], p[1]]) });
  }
  const dupIds = [...ids].filter(([, n]) => n > 1).map(([k]) => k);
  if (dupIds.length > 20) throw new Error(`${dupIds.length} centerline ASSETIDs repeat: block ids would not be unique`);
  const usable = segs.filter((s) => ids.get(s.id) === 1);

  // grid of centerline pieces
  const CELL = 40, MAXD = 20, cell = (v) => Math.floor(v / CELL), grid = new Map();
  usable.forEach((s, si) => {
    const pts = s.c.map(xy);
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      for (let cx = cell(Math.min(x1, x2) - MAXD); cx <= cell(Math.max(x1, x2) + MAXD); cx++)
        for (let cy = cell(Math.min(y1, y2) - MAXD); cy <= cell(Math.max(y1, y2) + MAXD); cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, si]);
        }
    }
  });
  // The centerline piece a curb point lies along: within 20 m, parallel within ~30 degrees, and of the curb's own street:
  // its full name, else its name without the type and quadrant ("Fisk Road Southeast" on FISK ST SE, "Dean Street
  // Northwest" on DEAN ST NE). A curb whose name is on no centerline at all (a typo: "Melburne", "Prospect Avenye"), or that
  // runs along no centerline of its name (a second pass: "Oak Park Drive" along CURWOOD AVE SE), takes the nearest street
  // of any name. So a curb drawn past its corner onto the next street in line (Webster St NW into Crosby St NW) stays on
  // its own street.
  const cores = new Set(usable.map((s) => s.core));
  function along(p, d, key, core, anyStreet = false) {
    const anyName = anyStreet || !cores.has(core);
    let best = null;
    for (const [x1, y1, x2, y2, si] of grid.get(cell(p[0]) + ',' + cell(p[1])) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / l2)), dist = Math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy);
      if (dist > MAXD || Math.abs((dx * d[0] + dy * d[1]) / Math.sqrt(l2)) < 0.87) continue;
      const tier = usable[si].key === key ? 0 : usable[si].core === core ? 1 : anyName ? 2 : 3;
      if (tier === 3) continue;
      const hit = { si, dist, tier, side: dx * (p[1] - y1) - dy * (p[0] - x1) > 0 ? 'L' : 'R' };
      if (!best || tier < best.tier || (tier === best.tier && dist < best.dist)) best = hit;
    }
    return best;
  }

  const report = { lines: oe.length, used: 0, unmatched: [], otherStreet: [], text: {}, notOrdinance: [], extra: {}, direction: { agree: 0, off90: 0, opposite: 0, none: 0, examples: [] },
    offset: [], centerlinesPerLine: {}, sideAmbiguous: [] };
  // segment index → Map(side → Map(list → samples)); a curb placed on another street's centerline (the second pass) counts
  // only on a side that no curb of that street's own name reaches
  const sides = new Map(), borrowed = new Map();
  const put = (si, side, list, n, own) => {
    const into = own ? sides : borrowed;
    if (!into.has(si)) into.set(si, new Map());
    const m = into.get(si);
    if (!m.has(side)) m.set(side, new Map());
    m.get(side).set(list, (m.get(side).get(list) || 0) + n);
  };
  for (const f of oe) {
    const a = f.attributes, list = closesOn(a.RESTRICT_);
    const p = parseAddRestr(a.ADD_RESTR);
    const tx = String(a.ADD_RESTR || '').trim() || '(none)';
    report.text[tx] = (report.text[tx] || 0) + 1;
    if (!agreesWithOrdinance(p)) report.notOrdinance.push({ id: a.OBJECTID_1, text: a.ADD_RESTR });
    for (const x of (p && p.extra) || []) report.extra[x] = (report.extra[x] || 0) + 1;
    const path = f.geometry && f.geometry.paths && f.geometry.paths.length ? f.geometry.paths.flat() : null;
    if (!path || path.length < 2) { report.unmatched.push({ id: a.OBJECTID_1, why: 'no line' }); continue; }
    const key = streetKey(a.STREET), core = streetCore(a.STREET);
    const pts = samples(path.map((q) => [q[0], q[1]]));
    let other = 0, hits = [], own = true;
    for (const anyStreet of [false, true]) {
      own = !anyStreet;
      const votes = new Map(), offs = [];
      other = 0;
      for (const { p: q, d } of pts) {
        const hit = along(q, d, key, core, anyStreet);
        if (!hit) continue;
        if (hit.tier === 2) other++;
        if (!votes.has(hit.si)) votes.set(hit.si, { L: 0, R: 0 });
        votes.get(hit.si)[hit.side]++;
        offs.push(hit.dist);
      }
      // every centerline the curb runs along for at least 2 samples (8 m) or a third of its length, on the side most of
      // its samples are on
      hits = [...votes].filter(([, v]) => v.L + v.R >= 2 || v.L + v.R >= pts.length / 3);
      if (hits.length) { report.offset.push(...offs); break; }
    }
    if (!hits.length) { report.unmatched.push({ id: a.OBJECTID_1, street: a.STREET, why: 'along no centerline within 20 m' }); continue; }
    if (other > pts.length / 2) report.otherStreet.push({ id: a.OBJECTID_1, street: a.STREET, on: [...new Set(hits.map(([si]) => fullName(usable[si].a)))] });
    report.used++;
    report.centerlinesPerLine[hits.length] = (report.centerlinesPerLine[hits.length] || 0) + 1;
    for (const [si, v] of hits) {
      const side = v.L >= v.R ? 'L' : 'R';
      if (Math.min(v.L, v.R) > 0.4 * Math.max(v.L, v.R)) report.sideAmbiguous.push({ id: a.OBJECTID_1, street: a.STREET, samples: { L: v.L, R: v.R } });
      put(si, side, list, v.L + v.R, own);
      // the City's side word against the side the line is drawn on
      const dir = String(a.DIRECTION || '').trim();
      if (!dir) report.direction.none++;
      else {
        const g = compassGap(compass(usable[si].c, side), dir);
        if (g === null || g <= 1) report.direction.agree++;
        else if (g === 2) report.direction.off90++;
        else { report.direction.opposite++; if (report.direction.examples.length < 12) report.direction.examples.push({ id: a.OBJECTID_1, street: a.STREET, direction: dir, drawn: compass(usable[si].c, side) }); }
      }
    }
  }

  // one rule per block side: the list with the most curb along it (a side with both is counted and shown in the report)
  const check = { bothListsOnASide: [], sameListBothSides: [], oneSideOnly: 0, oneSideList: [], twoSides: 0, parity: { agree: 0, disagree: 0, noRanges: 0, examples: [] }, coverage: [] };
  for (const [si, m] of borrowed) for (const [side, lists] of m) {
    if (!sides.has(si)) sides.set(si, new Map());
    if (!sides.get(si).has(side)) sides.get(si).set(side, lists);
  }
  const blockRules = new Map();   // si → { L: list, R: list }
  for (const [si, m] of sides) {
    const s = usable[si], r = {}, cov = {};
    for (const [side, lists] of m) {
      const sorted = [...lists].sort((x, y) => y[1] - x[1]);
      if (sorted.length > 1) check.bothListsOnASide.push({ block: s.id, street: fullName(s.a), side, samples: Object.fromEntries(sorted) });
      r[side] = sorted[0][0];
      cov[side] = Math.round(Math.min(1, (sorted.reduce((n, [, v]) => n + v, 0) * 4) / Math.max(1, lineLength(s.c))) * 100) / 100;
      check.coverage.push(cov[side]);
    }
    if (r.L && r.R) { check.twoSides++; if (r.L === r.R) check.sameListBothSides.push({ block: s.id, street: fullName(s.a), list: r.L }); }
    else { check.oneSideOnly++; const sd = r.L ? 'L' : 'R'; check.oneSideList.push({ block: s.id, street: fullName(s.a), side: sd, list: r[sd], coverage: cov[sd], meters: Math.round(lineLength(s.c)) }); }
    // the signs against the address ranges: a side closed on even dates is the odd numbered side
    const o = oddSide(s.a);
    let agree = null;
    for (const [side, list] of Object.entries(r)) {
      if (!o) continue;
      const ok = (list === 'even') === (side === o);
      agree = agree === false ? false : ok;
    }
    if (!o) check.parity.noRanges++;
    else if (agree) check.parity.agree++;
    else { check.parity.disagree++; if (check.parity.examples.length < 15) check.parity.examples.push({ block: s.id, street: fullName(s.a), ranges: [s.a.LEFTFROMAD, s.a.LEFTTOADDR, s.a.RIGHTFROMA, s.a.RIGHTTOADD], signs: r }); }
    blockRules.set(si, { r, oddByRanges: o, agree });
  }

  // cross streets: the other streets at each end of a block, walking on along the same street (up to 6 pieces) where its
  // line is split with no street crossing
  const nodeId = ([lon, lat]) => lon.toFixed(5) + ',' + lat.toFixed(5);
  const nodeSegs = new Map();
  for (const s of usable) for (const n of [nodeId(s.c[0]), nodeId(s.c[s.c.length - 1])]) {
    if (!nodeSegs.has(n)) nodeSegs.set(n, []);
    nodeSegs.get(n).push(s);
  }
  const limitsOf = (s) => {
    const end = (n) => {
      let from = s;
      for (let hop = 0; hop < 6; hop++) {
        const other = [...new Set((nodeSegs.get(n) || []).filter((x) => x.key !== s.key && !notACrossStreet(x.a)).map((x) => streetLabel(fullName(x.a))))].sort();
        if (other.length) return other[0];
        const next = (nodeSegs.get(n) || []).filter((x) => x !== from && x.key === s.key);
        if (next.length !== 1) return '';
        from = next[0];
        n = nodeId(from.c[0]) === n ? nodeId(from.c[from.c.length - 1]) : nodeId(from.c[0]);
      }
      return '';
    };
    const a = end(nodeId(s.c[0])), b = end(nodeId(s.c[s.c.length - 1]));
    return a && b && a !== b ? `${a} - ${b}` : a || b;
  };

  // the address check: sample parcels' property addresses against the centerline's ranges, on their street within 60 m
  const byKey = new Map();
  usable.forEach((s, si) => { if (!byKey.has(s.key)) byKey.set(s.key, []); byKey.get(s.key).push(si); });
  // a parcel → { num, si, side }: its property address on the nearest centerline of its own street within 60 m (null: no
  // address; { num } alone: no such centerline)
  function placeParcel(f) {
    const a = f.attributes, ring = f.geometry && f.geometry.rings && f.geometry.rings[0];
    const num = Math.round(Number(a.PROPADDRESSNUMBER)), key = streetKey(a.PROPADDSTREET);
    if (!ring || !(num > 0) || !key) return null;
    const pt = xy([ring.reduce((n, q) => n + q[0], 0) / ring.length, ring.reduce((n, q) => n + q[1], 0) / ring.length]);
    let best = null;
    for (const si of byKey.get(key) || []) {
      const P = usable[si].c.map(xy);
      for (let i = 1; i < P.length; i++) {
        const [x1, y1] = P[i - 1], [x2, y2] = P[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
        if (!l2) continue;
        const t = Math.max(0, Math.min(1, ((pt[0] - x1) * dx + (pt[1] - y1) * dy) / l2)), dist = Math.hypot(pt[0] - x1 - t * dx, pt[1] - y1 - t * dy);
        if (dist <= 60 && t > 0 && t < 1 && (!best || dist < best.dist)) best = { si, dist, side: dx * (pt[1] - y1) - dy * (pt[0] - x1) > 0 ? 'L' : 'R' };
      }
    }
    return { num, ...(best || {}) };
  }
  const addr = { parcels: parcels.length, placed: 0, agree: 0, disagree: 0, noRange: 0, noStreet: 0, onOddEvenBlocks: { agree: 0, disagree: 0 } };
  for (const f of parcels) {
    const best = placeParcel(f);
    if (!best) continue;
    const { num } = best;
    if (best.si === undefined) { addr.noStreet++; continue; }
    addr.placed++;
    const o = oddSide(usable[best.si].a);
    if (!o) { addr.noRange++; continue; }
    const ok = (num % 2 === 1) === (best.side === o);
    ok ? addr.agree++ : addr.disagree++;
    if (blockRules.has(best.si)) ok ? addr.onOddEvenBlocks.agree++ : addr.onOddEvenBlocks.disagree++;
  }

  // The blocks whose signs disagree with their address ranges: the houses along each (parcels within 40 m of the block)
  // say which side is odd, so the report can tell a wrong range from a sign recorded (or posted) on the other parity.
  const disagreeing = [...blockRules].filter(([, v]) => v.oddByRanges && v.agree === false).map(([si]) => si);
  const want = disagreeing.map((si) => usable[si].id).sort().join(',');
  let nearBlocks = await cached('parcels-disagreeing-blocks.json', () => Promise.resolve(null));
  if (!nearBlocks || nearBlocks.ids !== want) {
    log(`fetching parcels along ${disagreeing.length} blocks whose signs disagree with their address ranges…`);
    const per = {};
    for (const si of disagreeing) {
      let w = 180, s = 90, e = -180, n = -90;
      for (const [lo, la] of usable[si].c) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); }
      per[usable[si].id] = await features(PARCELS_URL, '1=1', 'OBJECTID,PROPADDRESSNUMBER,PROPADDSTREET', 'OBJECTID',
        { geometry: JSON.stringify({ xmin: w - 0.0005, ymin: s - 0.0004, xmax: e + 0.0005, ymax: n + 0.0004, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', geometryPrecision: '6' });
    }
    nearBlocks = { ids: want, per };
    fs.writeFileSync(CACHE + 'parcels-disagreeing-blocks.json', JSON.stringify(nearBlocks));
  }
  const signsVsHouses = disagreeing.map((si) => {
    const s = usable[si], { r, oddByRanges } = blockRules.get(si), odd = { L: 0, R: 0 }, even = { L: 0, R: 0 };
    for (const f of nearBlocks.per[s.id] || []) { const p = placeParcel(f); if (p && p.si === si) (p.num % 2 ? odd : even)[p.side]++; }
    const n = odd.L + odd.R + even.L + even.R;
    const housesOdd = n < 2 ? null : odd.L + even.R > odd.R + even.L ? 'L' : odd.R + even.L > odd.L + even.R ? 'R' : null;
    const signsOdd = r.L ? (r.L === 'even' ? 'L' : 'R') : (r.R === 'even' ? 'R' : 'L');
    const verdict = !housesOdd ? 'no houses to tell' : housesOdd === oddByRanges ? 'houses agree with the ranges: the sign data has the other parity'
      : housesOdd === signsOdd ? 'houses agree with the signs: the address ranges are swapped' : 'unclear';
    return { block: s.id, street: streetLabel(fullName(s.a)), limits: limitsOf(s), ranges: { L: [s.a.LEFTFROMAD, s.a.LEFTTOADDR], R: [s.a.RIGHTFROMA, s.a.RIGHTTOADD] },
      signs: r, houses: { odd, even }, verdict };
  });

  // neighborhoods: the area around the block's midpoint
  const hoodPolys = hoods.filter((h) => h.geometry && h.geometry.rings && String(h.attributes.NEBRH || '').trim())
    .map((h) => ({ name: titleCase(h.attributes.NEBRH), rings: h.geometry.rings }));
  const hoodAt = (c) => { const m = c[Math.floor(c.length / 2)]; const h = hoodPolys.find((p) => inRings(p.rings, m)); return h ? h.name : ''; };

  // the cross check against the City's street layer (odd/even and one side streets): how much of each odd/even block lies
  // along one of its odd/even lines, and how many of its odd/even lines have no signed curb on this map
  const streetCheck = (() => {
    const kinds = {}; for (const f of streets) kinds[f.attributes.Type] = (kinds[f.attributes.Type] || 0) + 1;
    const sGrid = new Map(), SC = 40;
    streets.forEach((f, i) => {
      for (const path of (f.geometry && f.geometry.paths) || []) {
        const P = path.map(xy);
        for (let j = 1; j < P.length; j++) {
          const [x1, y1] = P[j - 1], [x2, y2] = P[j];
          for (let cx = Math.floor((Math.min(x1, x2) - 15) / SC); cx <= Math.floor((Math.max(x1, x2) + 15) / SC); cx++)
            for (let cy = Math.floor((Math.min(y1, y2) - 15) / SC); cy <= Math.floor((Math.max(y1, y2) + 15) / SC); cy++) {
              const k = cx + ',' + cy; if (!sGrid.has(k)) sGrid.set(k, []); sGrid.get(k).push([x1, y1, x2, y2, i]);
            }
        }
      }
    });
    const near = (p) => { const out = new Set(); for (const [x1, y1, x2, y2, i] of sGrid.get(Math.floor(p[0] / SC) + ',' + Math.floor(p[1] / SC)) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / l2));
      if (Math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy) <= 15) out.add(i); } return out; };
    let onOE = 0, onOS = 0, onNone = 0;
    const noneList = [];
    const hitLines = new Set();
    for (const si of blockRules.keys()) {
      const mids = samples(usable[si].c, 10, 5).map((x) => x.p);
      const types = new Map();
      for (const p of mids) for (const i of near(p)) { hitLines.add(i); const t = streets[i].attributes.Type; types.set(t, (types.get(t) || 0) + 1); }
      const oeN = types.get('OE') || 0, osN = types.get('OS') || 0;
      if (oeN >= mids.length / 2) onOE++; else if (osN >= mids.length / 2) onOS++; else { onNone++; noneList.push(`${streetLabel(fullName(usable[si].a))} (${limitsOf(usable[si])})`); }
    }
    // the street layer's odd/even lines with no odd/even block of this map along them
    const oeLines = streets.map((f, i) => i).filter((i) => streets[i].attributes.Type === 'OE');
    const missing = oeLines.filter((i) => !hitLines.has(i));
    return { lines: streets.length, kinds, blocks: blockRules.size, blocksAlongAnOddEvenLine: onOE, blocksAlongAOneSideLine: onOS, blocksAlongNeither: onNone, blocksAlongNeitherList: noneList.sort(),
      oddEvenLines: oeLines.length, oddEvenLinesWithNoBlockHere: missing.length, examples: missing.slice(0, 15).map((i) => streets[i].attributes.Road) };
  })();

  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [], bothShown = [];
  for (const [si, { r, oddByRanges, agree }] of blockRules) {
    const { a, c, id } = usable[si];
    const nums = ['LEFTFROMAD', 'LEFTTOADDR', 'RIGHTFROMA', 'RIGHTTOADD'].map((k) => Math.round(a[k])).filter((v) => v > 0);
    // `o` (the odd numbered side, for an address search): where the signs agree with the address ranges, or where the
    // houses along the block side with the signs against swapped ranges
    const hv = signsVsHouses.find((x) => x.block === id);
    const swapped = hv && hv.verdict.startsWith('houses agree with the signs');
    const o = oddByRanges && agree ? oddByRanges : swapped ? (oddByRanges === 'L' ? 'R' : 'L') : null;
    // Where the houses (or, with none to tell, the address ranges) put the other parity on a side than its sign does, which
    // dates close it is unsure: the side shows both (closed 1 AM to 6 PM every day of the season), the safe reading
    const unsure = (sd) => hv && !swapped && (r[sd] === 'even') !== (sd === oddByRanges);
    const rulesOf = (sd) => (unsure(sd) ? [ruleOf('even'), ruleOf('odd')] : [ruleOf(r[sd])]);
    for (const sd of ['L', 'R']) if (r[sd] && unsure(sd)) bothShown.push({ block: id, street: streetLabel(fullName(a)), limits: limitsOf(usable[si]), side: compass(c, sd), sign: r[sd], why: hv.verdict });
    out.push({ c: id, s: streetLabel(fullName(a)), l: limitsOf(usable[si]), h: hoodAt(c),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), ...(o ? { o } : {}),
      g: c.map(([lo, la]) => [r6(lo), r6(la)]),
      d: ['L', 'R'].filter((sd) => r[sd]).map((sd) => [sd, compass(c, sd), rulesOf(sd)]) });
  }
  out.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c));

  // the seasonal one side curbs ("No Parking Seasonal"), counted only: not on the map yet
  const oneSide = rows.filter((f) => String(f.attributes.RESTRICT_ || '').trim() === 'No Parking Seasonal');
  const lastEdit = Math.max(...oe.map((f) => Number(f.attributes.Last_Editor) || 0));

  // ---------- write -----------------------------------------------------------------------------------------------------
  const today = new Date().toISOString().slice(0, 10);
  const terms = 'No license stated. Published by the City on its public map server (also as MobileGR_OpenData, tagged Open Data); the City\'s GIS use constraints elsewhere provide data "as is"';
  const gisTerms = 'No license stated. Published by the City on its public map server; the City\'s GIS use constraints elsewhere provide data "as is"';
  const sources = [
    { name: 'Parking Restrictions (Mobile GR and Parking Services), the Odd and Even Season Parking Restrictions map', url: WEBMAP, api: RESTRICTIONS_URL, license: terms, fetched: today },
    { name: 'Street centerlines, General Street View (City Engineering)', url: 'https://maps.grcity.us/arcgis/rest/services/ArcGIS_Online/Engineering_Map_View/MapServer', api: CENTERLINE_URL, license: gisTerms, fetched: today },
    { name: 'Neighborhoods (Planning)', url: 'https://maps.grcity.us/arcgis/rest/services/ArcGIS_Online/Planning_Atlas/MapServer', api: HOODS_URL, license: gisTerms, fetched: today },
    { name: 'City Code Sec. 10.70, Seasonal Parking', url: 'https://library.municode.com/mi/grand_rapids/codes/code_of_ordinances?nodeId=TITX--TRAFFIC_CH181GETRRE_ART4PARE', license: 'facts', fetched: today },
    { name: 'Odd/Even and One-Side Seasonal Parking (Mobile GR)', url: CITY_LATE.scheduleUrl, license: 'facts', fetched: today },
  ];
  const { odd, even } = seasonDates();
  const sideCount = out.reduce((n, b) => n + b.d.length, 0);
  fs.mkdirSync(OUT, { recursive: true });
  const body = JSON.stringify({
    _meta: { city: 'grand-rapids', time_zone: 'America/Detroit', generated: new Date().toISOString(), winter: true, sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: centerline ASSETID, s: street, l: cross streets, h: neighborhood, n: [lowest, highest house number], o: the side with odd numbers (L|R, only where the signs agree with the house numbers), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [-1, 1, 18, 0, 0, 7, "odd"|"even"]: no parking 1 AM to 6 PM on the dates of that list in `dates` (the dates the curb\'s sign closes it, November 1 to April 1; a side whose sign and house numbers disagree has both); '
        + 'flags 1 = holidays too, 2 = towable, 4 = a side-switching rule, applied while data/grand-rapids/winter.json says the City enforces it' },
    dates: { odd, even },
    b: out });
  fs.writeFileSync(OUT + 'segments.json', body);
  const gz = zlib.gzipSync(body).length;
  const rep = {
    generated: new Date().toISOString(),
    season: `${WINTER.from} to ${WINTER.to}, 1 AM to 6 PM`, dates: { odd: odd.length, even: even.length },
    input: { restrictionLines: total, oddEvenLines: oe.length, byRule: Object.fromEntries(['odd', 'even'].map((k) => [`closes on ${k} dates`, oe.filter((f) => closesOn(f.attributes.RESTRICT_) === k).length])),
      lastEdited: lastEdit ? new Date(lastEdit).toISOString().slice(0, 10) : null, centerlines: lines.length, centerlineIdsRepeated: dupIds.length, centerlinesInPieces: multiPart },
    placing: { used: report.used, unmatched: report.unmatched, alongAnotherStreetsCenterline: report.otherStreet, centerlinesPerLine: report.centerlinesPerLine,
      curbOffsetMeters: quantiles(report.offset), sideAmbiguous: report.sideAmbiguous,
      sideWordAgainstDrawnSide: report.direction },
    text: { values: Object.fromEntries(Object.entries(report.text).sort((x, y) => y[1] - x[1])), notTheOrdinance: report.notOrdinance, extraWords: report.extra,
      note: 'every odd/even row follows the ordinance (1 AM to 6 PM, November 1 to April 1); rows with no text get the ordinance\'s hours' },
    blocks: { blocks: out.length, blockSides: sideCount, twoSides: check.twoSides, oneSideOnly: check.oneSideOnly, bothListsOnASide: check.bothListsOnASide,
      sameListBothSides: check.sameListBothSides, oneSideList: check.oneSideList, sideCoverage: quantiles(check.coverage),
      note: 'one side only: the layer has a signed curb on one side of the block; the other side gets no rule here' },
    parity: { signsAgainstAddressRanges: check.parity,
      signsAgainstHouses: { verdicts: signsVsHouses.reduce((m, x) => ({ ...m, [x.verdict]: (m[x.verdict] || 0) + 1 }), {}), blocks: signsVsHouses,
        note: 'the blocks whose signs disagree with their address ranges, against the property addresses of the parcels along each (within 40 m); `o` comes from the signs where the ranges are swapped, and is left out otherwise' },
      bothDatesShown: { sides: bothShown.length, list: bothShown,
        note: 'sides whose sign names the dates of the other parity than its houses (or, with no houses to tell, its address ranges): which dates close them is unsure, so they show both, no parking 1 AM to 6 PM every day of the season' },
      addressRangesAgainstParcels: { ...addr, areas: PARCEL_AREAS, note: 'sample parcels\' property address number on the side the centerline ranges give its parity, within 60 m of its own street' } },
    crossCheck: { cityStreetLayer: { source: STREETS_URL, ...streetCheck,
      note: 'the City\'s other seasonal parking layer, one line per street stretch, OE = odd/even, OS = one side; a block counts as along a line when half its points are within 15 m of one' },
      tickets: 'The City publishes no parking ticket data.' },
    leftOut: { oneSideSeasonal: { curbLines: oneSide.length, why: 'No Parking Seasonal (one side parking, no parking at all times November 1 to April 1 on the posted side): a rule of every hour of the season has no form on the page yet' } },
    output: { blocks: out.length, blockSides: sideCount, bytes: body.length, gzipBytes: gz },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(rep, null, 1));
  // city.json: the city's facts, its holidays and the map's frame (the City's own centerlines)
  let w = 180, so = 90, e = -180, n = -90;
  for (const sg of usable) if (sg.a.COMMUNITY === 'GR') for (const [lo, la] of sg.c) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS, ...CITY_LATE, winter: WINTER, sources }, null, 1));
  // The switch (data/grand-rapids/winter.json): on, from the season's first day, since the ordinance applies every day of
  // the season whether or not it snows. A build never touches it once it exists.
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'on', from: WINTER.from, at: WINTER.from + 'T04:01:00.000Z', reason: 'By ordinance, every day from November 1 to April 1, snow or not.' }, null, 1) + '\n');
  log(`placed ${report.used}/${oe.length} odd/even curb lines; ${report.unmatched.length} along no centerline`);
  log(`blocks: ${out.length}, both sides ${check.twoSides}, one side ${check.oneSideOnly}; both lists on a side ${check.bothListsOnASide.length}; same list both sides ${check.sameListBothSides.length}`);
  log(`signs vs ranges: ${check.parity.agree} agree, ${check.parity.disagree} disagree, ${check.parity.noRanges} no ranges; parcels: ${addr.agree} agree, ${addr.disagree} disagree of ${addr.placed} placed`);
  log(`signs vs houses on those blocks: ${JSON.stringify(rep.parity.signsAgainstHouses.verdicts)}; ${bothShown.length} sides show both date lists`);
  log(`side word vs drawn side: ${JSON.stringify({ ...report.direction, examples: undefined })}`);
  log(`street layer: ${JSON.stringify({ ...streetCheck, examples: undefined })}`);
  log(`wrote ${out.length} blocks, ${sideCount} block sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(gz / 1024)} KB gzip)`);
}
function quantiles(v) {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), q = (p) => Math.round(s[Math.floor(p * (s.length - 1))] * 100) / 100;
  return { p10: q(0.1), median: q(0.5), p90: q(0.9), max: q(1) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build();
