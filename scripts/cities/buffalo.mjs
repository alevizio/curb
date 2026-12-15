#!/usr/bin/env node
// Buffalo, New York for CURB (built 2026-12-14 by docs/multi-city/city-build.md; research in docs/multi-city/buffalo.md).
//
// The rule: the winter night ban on bus routes, City Ordinance Chapter 479, Section 15.45, as the City's Winter Parking - Bus
// Route List quotes it (the traffic ordinances are on file with the City Clerk, not online): "it is unlawful for any person to
// park any vehicle on any portion of any street on which passenger buses are legally operated, or permit any vehicle under
// their control to remain parked thereon for a longer time than necessary to load or unload passengers or property during Any
// Period From 1:30AM Until 7:00AM On Any Day Between November 15th and April 1st". "If a side of the street is referenced in
// parentheses, the side of the street referenced is the prohibited side. If no side is referenced then the restriction applies
// to both sides of the street." Open Data Buffalo, answering CURB on 2026-12-14: every day from November 15 to April 1,
// holidays included. Whether a car is towed, fined or both, the City couldn't confirm, so nothing here says towed.
//
// What this build reads (raw downloads cached in private/cache/buffalo/):
//
//   1. NFTA Route Winter Parking Restrictions (City of Buffalo GIS, Parking/NFTA_Route_Winter_Parking_Restrictions, layer 4):
//      2,824 street segments on bus routes with the street's name and ParkingNotes, the side the ban covers. Not on Open Data
//      Buffalo's catalog; the City's open data team answered CURB's email naming it that "All data found on the Open Data
//      Buffalo website are free for public use", which CURB takes as its yes for this layer. Credit: Open Data Buffalo.
//   2. Parking Summonses (Open Data Buffalo, yvvn-sykd, Public Domain U.S. Government), grouped in the query by street and house
//      number (never a single summons): where the City placed each ticketed address and its neighborhood. They give each
//      block its house numbers, its odd side and its neighborhood. The bus route summonses check the map (report.json).
//   3. U.S. Census Bureau TIGER/Line 2026: Erie County (36029) EDGES and ADDRFEAT, and New York's places. Cross streets, the
//      city limits, and the odd side where the summonses don't settle it. Not copyrighted, credit the Census Bureau.
//   4. The City's Winter Parking - Bus Route List, effective 11/15/26 to 4/1/27, typed below (LIST): a check of the streets and
//      the sides, and the words for the streets the layer marks one side "Full Time" or "Winter Alternate".
//
// Run: node scripts/cities/buffalo.mjs [--refresh]   (Node 18+)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzip, dbf, shp, inRings, tigerOdd, housesOdd, decideOdd } from './rochester-mn.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ID = 'buffalo';
const OUT = ROOT + `data/${ID}/`;
const CACHE = process.env.CURB_CACHE_DIR || ROOT + `private/cache/${ID}/`;
const REFRESH = process.argv.includes('--refresh');
const UA = 'curb-city-build (+https://curb.guide)';
const log = (...a) => console.error(`[${ID}]`, ...a);

const TIGER = 'https://www2.census.gov/geo/tiger/TIGER2026/';
const PORTAL = 'https://data.buffalony.gov';
export const SOURCES = {
  layer: 'https://gis.buffalony.gov/server/rest/services/Parking/NFTA_Route_Winter_Parking_Restrictions/FeatureServer/4',
  webMap: 'https://www.arcgis.com/home/item.html?id=709aff53eaf540e6aa0978ff4c80c2f4',   // Winter Weather Resources, which draws it
  summonses: PORTAL + '/resource/yvvn-sykd.json',
  summonsPage: PORTAL + '/d/yvvn-sykd',
  edges: TIGER + 'EDGES/tl_2026_36029_edges.zip',
  addrfeat: TIGER + 'ADDRFEAT/tl_2026_36029_addrfeat.zip',
  places: TIGER + 'PLACE/tl_2026_36_place.zip',
  list: 'https://www.buffalony.gov/DocumentCenter/View/8062/NFTA-BUS-ROUTES-2026-TO-2027',
  parking: 'https://www.buffalony.gov/485/Parking-Enforcement-Division',
  faq: 'https://www.buffalony.gov/m/faq?cat=34',
  fines: 'https://ecode360.com/13623682',   // City Code § 307-11, Schedule of fines and penalties
};
const BUFFALO = '3611000';   // TIGER place GEOID: Buffalo city, New York
const BBOX = [-78.93, 42.82, -78.79, 42.97];   // w, s, e, n: the city and a margin

// ---------- facts (checked 2026-12-14; sources in city.json and docs/multi-city/buffalo.md) -----------------------------

/* The season: every morning from November 15 to April 1, both included, 1:30 to 7 AM. A window's date is its morning's. The
   summonses ("BUS RT. NO PARKING 1:30 TO 7:00 AM 11/15-4/1") were written on the morning of November 15 in 2009 to 2012 and
   2014, and of April 1 in 2010 and 2026, so both ends count. The next season is listed too: the ordinance stands every year,
   and the City's list "Subject to Change" is rebuilt from when it publishes 2027-28's (docs/multi-city/buffalo.md). */
export const SEASONS = [{ from: '2026-11-15', to: '2027-04-01' }, { from: '2027-11-15', to: '2028-04-01' }];
export const HOURS = { start: '1:30', end: 7 };
// Flags: 1 = holidays too (Open Data Buffalo: "holidays included"; the Parking FAQ: "every day of the year, no exceptions for
// holidays"), 32 = a no parking rule, not a sweep. No 2 (towable): the City couldn't confirm a tow.
export const FLAGS = 33;
export const banRule = () => [-1, HOURS.start, HOURS.end, 0, 0, FLAGS, 'ban'];

// Every morning of the seasons, "YYYY-MM-DD"
export function seasonDates(seasons = SEASONS) {
  const out = [];
  for (const { from, to } of seasons)
    for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/* ParkingNotes → which sides the ban covers. "Both Sides": both. "Even Side Only" / "Odd Side Only": the side with those house
   numbers, the prohibited side (the City's list: "the side of the street referenced is the prohibited side"). Left out:
   "Full Time" (the list: "parking is prohibited at all times on one side of the street. On the opposite side, parking is
   allowed at all times", so no night rule on either side) and "Winter Alternate Restriction" (the list: "parking is allowed
   on one side of the street unless it is prohibited by alternate parking regulations", the alternate parking rule's streets,
   which this map doesn't have). A note not listed here stops the build: the City changed the layer. */
export const NOTES = {
  'Winter Bus Restriction: Both Sides': 'both',
  'Winter Bus Restriction: Even Side Only': 'even',
  'Winter Bus Restriction: Odd Side Only': 'odd',
  'Winter Bus Restriction: Odd Side Only, Full Time': 'full time',
  'Winter Alternate Restriction: Even Side Only': 'alternate',
  'Winter Alternate Restriction: Odd Side Only': 'alternate',
};
// The sides (L | R) a note bans, given the block's odd side (`o`, or null when unknown): null when the block is left out
export function sidesFor(note, o) {
  const k = NOTES[note];
  if (k === undefined) throw new Error(`NFTA Route Winter Parking Restrictions: a note this build doesn't know, "${note}"`);
  if (k === 'both') return ['L', 'R'];
  if ((k !== 'odd' && k !== 'even') || !o) return null;
  return [k === 'odd' ? o : o === 'L' ? 'R' : 'L'];
}

/* The City's Winter Parking - Bus Route List, "Effective 11/15/26 - 4/1/27", "Bus Route List Subject to Change", typed from its
   PDF (SOURCES.list, read 2026-12-14) as the City spells it: [street, from, to, side]. side: null = both sides, 'odd' | 'even' =
   the prohibited side, 'full odd' = no parking at all times on the odd side and parking at all times on the even side, 'alt odd'
   | 'alt even' = "parking is allowed on one side of the street unless it is prohibited by alternate parking regulations". */
export const LIST = [
  ['East Amherst Street', 'Parkridge Avenue', 'Bailey Avenue', 'full odd'],
  ['West Delevan Avenue', 'Niagara Street', 'Herkimer Street', 'full odd'],
  ['Jersey Street', 'Lakeview Avenue', 'Fourth Street', 'alt odd'],
  ['Lakeview Avenue', 'Porter Avenue', 'Jersey Street', 'alt even'],
  ['Fourth Street', 'Porter Avenue', 'Jersey Street', 'alt even'],
  ['Abbott Road', 'South Park Avenue', 'the City Line', null],
  ['Amherst Street', 'Niagara Street', 'Parkridge', null],
  ['Bailey Avenue', 'South Park', 'Seneca Street', null],
  ['Bailey Avenue', 'Clinton Street', 'Broadway', null],
  ['Bailey Avenue', 'Walden Avenue', 'the City Line', null],
  ['Berkshire Avenue', 'Amherst Street', 'Baily Avenue', 'even'],
  ['Best Street', 'Main Street', 'Genesee Street', null],
  ['Broadway', 'Washington Street', 'the City Line', null],
  ['Busti Avenue', 'Niagara Street', 'Massachusetts Avenue', null],
  ['Chicago Street', 'South Park Ave', 'Perry Street', null],
  ['Chicago Street', 'Perry Street', 'Scott Street', 'odd'],
  ['Church Street', 'Terrace', 'Main Street', null],
  ['Clinton Street', 'Main Street', 'Michigan Avenue', 'odd'],
  ['Clinton Street', 'Michigan Avenue', 'the City Line', null],
  ['Columbus Parkway', 'Massachusetts Avenue', 'Busti Avenue', null],
  ['Colvin Avenue', 'Hertel Avenue', 'Kenmore Avenue', null],
  ['Delaware Avenue', 'Niagara Circle', 'the City Line', null],
  ['East Delevan', 'Main Street', 'the City Line', null],
  ['West Delevan', 'Herkimer Street', 'Main Street', null],
  ['North Division', 'Elm Street', 'Main Street', null],
  ['South Division', 'Main Street', 'Michigan Avenue', 'odd'],
  ['Eggert Road', 'Langfield Drive', 'Winspear Avenue', null],
  ['Elmwood Avenue', 'Virginia Street', 'the City Line', null],
  ['South Elmwood Avenue', 'West Huron Street', 'Niagara Street', null],
  ['East Utica Street', 'Main Street', 'Fillmore Avenue', null],
  ['Erie Street', 'Lakefront Boulevard', 'Marine Drive', null],
  ['East Ferry Street', 'Main Street', 'Bailey Avenue', null],
  ['West Ferry Street', 'Niagara Street', 'Richmond Avenue', null],
  ['Fillmore Avenue', 'Seneca Street', 'Main Street', null],
  ['Franklin Street', 'Upper Terrace', 'Virginia Street', 'odd'],
  ['Genesee Street', 'Washington Street', 'the City Line', null],
  ['Grant Street', 'Hampshire Street', 'Military Road', null],
  ['Grider Street', 'East Ferry Street', 'Kensington Avenue', null],
  ['Hamburg Street', 'South Park Ave', 'Jefferson Ave', 'even'],
  ['Hampshire Street', 'Plymouth Avenue', 'Arkansas Street', null],
  ['Hertel Avenue', 'Niagara Street', 'Main Street', null],
  ['Huron Street', 'Main Street', 'Oak Street', null],
  ['Jefferson Avenue', 'South Division', 'East Delevan Avenue', null],
  ['Kenmore Avenue', 'Military Road', 'Main Street', 'even'],
  ['Kensington Avenue', 'Fillmore Ave', 'the City Line', null],
  ['Langfield Drive', 'Bailey Avenue', 'Eggert Road', null],
  ['Louisiana Street', 'South Street', 'Perry Street', null],
  ['Louisiana Street', 'Ohio Street', 'Scott Street', null],
  ['East Lovejoy', 'Bailey Avenue', 'Goethe Street', null],
  ['Main Street', 'Edward Street', 'the City Line', null],
  ['Massachusetts Avenue', 'Busti Avenue', 'Columbus Parkway', null],
  ['Michigan Avenue', 'Ohio Street', 'High Street', null],
  ['Military Road', 'Grant Street', 'the City Line', null],
  ['Niagara Street', 'Eagle Street', 'Niagara Square', null],
  ['Niagara Street', 'Niagara Square', 'Vulcan Street', null],
  ['Niagara Square', 'Entire Circle', '', null],
  ['Ontario Street', 'Tonawanda Street', 'Skillen Ave', null],
  ['Pearl Street', 'Commercial Street', 'Main Street', 'even'],
  ['Perry Street', 'Louisiana Street', 'Chicago Ave', null],
  ['Porter Avenue', 'Lakeview Avenue', 'Richmond Avenue', null],
  ['Scott Street', 'Michigan Avenue', 'Louisiana Street', 'odd'],
  ['Seneca Street', 'City Line', 'Hamburg Street', null],
  ['Seneca Street', 'Washington Street', 'Erie Street', 'even'],
  ['Skillen Street', 'Military Road', 'Vulcan Street', null],
  ['Smith Street', 'South Park Avenue', 'Fillmore/Seneca', null],
  ['South Park Avenue', 'Michigan Street', 'City Line', null],
  ['Summer Street', 'Richmond Avenue', 'Main Street', null],
  ['Swan Street', 'Seneca Street', 'Michigan Avenue', null],
  ['Sycamore Street', 'Oak Street', 'Walden Avenue', null],
  ['Winspear Avenue', 'Bailey Avenue', 'Eggert Road', null],
  ['Tonawanda Street', 'Ontario Street', 'the City Line', null],
  ['West Utica Street', 'Richmond Avenue', 'Main Street', null],
  ['Van Rensselaer Street', 'Seneca Street', 'South Park Ave', null],
  ['Walden Avenue', 'Genesee Street', 'the City Line', null],
  ['Washington Street', 'Goodell Street', 'Scott Street', null],
  ['Washington Street', 'Carlton Street', 'South Division', 'odd'],
  ['William Street', 'Ellicott Street', 'the City Line', null],
  ['Winspear Avenue', 'Main Street', 'Eggert Road', null],
];

export const CITY = { id: ID, name: 'Buffalo', region: 'New York', tz: 'America/New_York', center: [42.9125, -78.8765], zoom: 14 };
// No holiday changes the rule (flag 1 on every rule), so none is listed.
export const HOLIDAYS = {};
const TIGER_PAGE = 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html';
const CITY_LATE = {
  holidaysSource: SOURCES.faq,
  holidayRule: 'all',
  fine: '$50', tow: '', fineSource: SOURCES.fines,
  fineNote: 'A ticket rises to $95 after 30 days unpaid',
  agency: 'City of Buffalo Parking Enforcement Division',
  scheduleUrl: SOURCES.list,
  portal: SOURCES.parking,
  credit: 'Data from Open Data Buffalo; cross streets from the U.S. Census Bureau (TIGER/Line 2026)',
  creditUrl: PORTAL + '/',
  // the share card (scripts/cities/og-city.mjs): the rule's own sign, every night, not "on posted dates" (the card of a no
  // parking rule has no second line or season to fill)
  og: { h1: 'Know where to<br>park in Buffalo', sub: 'Buffalo winter parking, block by block: the night parking ban on bus routes, with alerts.',
    from: 'from Open Data Buffalo', no: 'NO PARKING', days: 'EVERY NIGHT', time: '1:30 <small>A.M.</small> <span class="to">to</span> 7 <small>A.M.</small>',
    tow: '', plate: 'Move by <em>1:30 am</em>' },
  words: {
    what: 'winter parking',   // the page's title and descriptions (scripts/cities/city-page.mjs): not a sweeping map
    tagline: 'the night parking ban on bus routes',
    rule: 'No parking on bus routes from 1:30 to 7 AM, every night from November 15 to April 1, holidays included (City Ordinance Chapter 479, Section 15.45). It covers both sides of the street, except where the City names one side.',
    // the sheet's line under the facts, and the about page's answer to "When does it apply?"
    afterpass: 'Every night from November 15 to April 1, holidays included. Bus routes have no signs for this rule. Some winters the City announces a later start or an early end; this map follows the ordinance\'s dates.',
    dataNotes: 'The bus routes and the side the ban covers come from the City\'s NFTA Route Winter Parking Restrictions map and its 2026-27 bus route list. House numbers and neighborhoods come from the City\'s parking summonses on Open Data Buffalo, cross streets from the Census Bureau\'s TIGER/Line.',
    alerts: 'Alerts and calendar reminders run on Buffalo time: each night your side closes at 1:30 AM gets one alert around 9 PM.',
  },
};

// ---------- decoding ---------------------------------------------------------------------------------------------------

/* A street as each source writes it, in one form: the layer's "E Delavan Ave", the summonses' "DELAVAN EAST" or "E. DELAVAN",
   TIGER's "E Delavan Ave", the City's list "East Delevan" → { base: 'DELAVAN', dir: 'E', type: 'AVE' | '' }. Two forms are the
   same street when base and direction match and their types do, or one has none ("ELMWOOD" is Elmwood Ave, "NIAGARA SQ" is
   not Niagara St). */
const DIRS = { N: 'N', S: 'S', E: 'E', W: 'W', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
const TYPES = { ST: 'ST', STREET: 'ST', AVE: 'AVE', AV: 'AVE', AVENUE: 'AVE', RD: 'RD', ROAD: 'RD', BLVD: 'BLVD', BOULEVARD: 'BLVD',
  DR: 'DR', DRIVE: 'DR', PL: 'PL', PLACE: 'PL', PKWY: 'PKWY', PKY: 'PKWY', PARKWAY: 'PKWY', TER: 'TER', TERRACE: 'TER', CT: 'CT',
  COURT: 'CT', LN: 'LN', LANE: 'LN', SQ: 'SQ', SQUARE: 'SQ', CIR: 'CIR', CIRCLE: 'CIR', HWY: 'HWY', EXPY: 'EXPY', WAY: 'WAY' };
// the City's own spellings that differ from its street signs (its list's "Delevan" and "Baily")
const SPELLING = { DELEVAN: 'DELAVAN', BAILY: 'BAILEY', FOURTH: '4TH' };
export function streetParts(s) {
  const w = String(s || '').toUpperCase().replace(/[.,'’"]/g, '').replace(/-/g, ' ').split(/\s+/).filter(Boolean).map((x) => SPELLING[x] || x);
  let dir = '', type = '';
  if (w.length > 1 && DIRS[w[0]]) dir = DIRS[w.shift()];
  if (w.length > 1 && DIRS[w[w.length - 1]]) dir = DIRS[w.pop()];
  if (w.length > 1 && TYPES[w[w.length - 1]]) type = TYPES[w.pop()];
  return { base: w.join(' '), dir, type };
}
export const sameStreet = (a, b) => a.base === b.base && a.dir === b.dir && (!a.type || !b.type || a.type === b.type);
const keyOf = (p) => p.base + '|' + p.dir;   // the index key; sameStreet then checks the type
// A cross street as the City's list names it ("Delevan", "South Park", "Fillmore/Seneca") on a TIGER edge: its base, and its
// direction and type where the list gives them
export const namedAs = (want, e) => want.base === e.base && (!want.dir || want.dir === e.dir) && (!want.type || !e.type || want.type === e.type);

// ---------- geometry ----------------------------------------------------------------------------------------------------

const LAT0 = 42.9, LON0 = -78.85, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const lonlat = ([x, y]) => [x / KX + LON0, y / KY + LAT0];
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
// "North" for the left side of a line drawn west to east: the side's compass name, from the line's ends
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
const lengthM = (P) => { let n = 0; for (let i = 1; i < P.length; i++) n += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return n; };
export const lineLength = (c) => lengthM(c.map(xy));
// Halfway along a line in meters: the point and the line's direction there
export function middle(P) {
  let half = lengthM(P) / 2;
  for (let i = 1; i < P.length; i++) {
    const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (d && half <= d) { const t = half / d; return { p: [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t], d: [(P[i][0] - P[i - 1][0]) / d, (P[i][1] - P[i - 1][1]) / d] }; }
    half -= d;
  }
  return { p: P[P.length - 1], d: [1, 0] };
}
// A point `m` meters out on one side of a line's middle, as [lng, lat]
export function sidePoint(c, side, m = 8) {
  const { p, d } = middle(c.map(xy)), s = side === 'L' ? 1 : -1;
  return lonlat([p[0] - d[1] * m * s, p[1] + d[0] * m * s]);
}
// Points every `step` meters along a line (meters), its ends trimmed, each with the line's direction there
function samples(P, step = 5, trim = 4) {
  const total = lengthM(P), out = [];
  if (total < 2 * trim + 2) trim = total / 4;
  let i = 1, done = 0;
  for (let s = trim; s <= total - trim + 1e-9; s += step) {
    while (i < P.length - 1 && done + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) < s) { done += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); i++; }
    const [x1, y1] = P[i - 1], [x2, y2] = P[i], len = Math.hypot(x2 - x1, y2 - y1) || 1, t = Math.min(1, (s - done) / len);
    out.push({ p: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], d: [(x2 - x1) / len, (y2 - y1) / len] });
  }
  return out;
}
// A grid of line pieces (meters), to find the lines near a point: near(p) → [[x1, y1, x2, y2, line index], ...]
export function lineGrid(lines, reach, cellSize = 50) {
  const grid = new Map(), cell = (v) => Math.floor(v / cellSize);
  lines.forEach((P, li) => {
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
// Where a point (meters) falls along a piece: its distance, its position t (0 to 1 inside the piece), its side (L | R), and the
// cosine between the piece and a direction
export function along([x1, y1, x2, y2], p) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return null;
  const t = ((p[0] - x1) * dx + (p[1] - y1) * dy) / l2, tc = Math.max(0, Math.min(1, t));
  return { t, dist: Math.hypot(p[0] - x1 - tc * dx, p[1] - y1 - tc * dy), side: dx * (p[1] - y1) - dy * (p[0] - x1) > 0 ? 'L' : 'R', cos: (d) => (dx * d[0] + dy * d[1]) / Math.sqrt(l2) };
}
// How much of a line (share of its samples) other lines run along: parallel (within about 30 degrees) within `tol` meters
function coverBy(P, near, tol, skip) {
  const smp = samples(P);
  if (!smp.length) return { share: 0, by: new Map() };
  const by = new Map();
  let hit = 0;
  for (const { p, d } of smp) {
    let ok = false;
    const seen = new Set();
    for (const piece of near(p)) {
      const li = piece[4];
      if (li === skip || seen.has(li)) continue;
      const a = along(piece, p);
      if (!a || a.dist > tol || Math.abs(a.cos(d)) < 0.87) continue;
      seen.add(li); ok = true;
      by.set(li, (by.get(li) || 0) + 1);
    }
    if (ok) hit++;
  }
  return { share: hit / smp.length, by: new Map([...by].map(([k, v]) => [k, v / smp.length])) };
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
export async function cachedFile(name, url) {
  const f = CACHE + name;
  if (REFRESH || !fs.existsSync(f)) {
    log(`downloading ${url}…`);
    const buf = Buffer.from(await (await fetchRetry(url)).arrayBuffer());
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(f, buf);
  }
  return fs.readFileSync(f);
}
export async function cachedJson(name, fetcher) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
// The layer's features, page by page; created and edited user fields are never requested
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
// A Socrata query, page by page ($order keeps the pages stable)
export async function soql(params, page = 50000) {
  const out = [];
  for (let off = 0; ; off += page) {
    const q = new URLSearchParams({ ...params, $limit: String(page), $offset: String(off) });
    const rows = await (await fetchRetry(SOURCES.summonses + '?' + q, { headers: { Accept: 'application/json' } })).json();
    if (!Array.isArray(rows)) throw new Error(`Parking Summonses: ${JSON.stringify(rows).slice(0, 200)}`);
    out.push(...rows);
    log(`  summonses: ${out.length} rows`);
    if (rows.length < page) return out;
  }
}
// A TIGER/Line shapefile in a zip: [{ a: attributes, g: parts }]
export function shapefile(zip, base) {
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

// A piece shorter than this is inside an intersection, with no room to park
export const MIN_BLOCK_M = 12;
// A segment that runs along a longer one for this share of its length is the same curb drawn twice
const SAME_CURB = 0.8;
// An address the City placed this far from a block (its parcel, about 15 to 40 m off the centerline) is on that block
export const ADDRESS_M = 45;
// Road classes (MTFCC) that are never a cross street: freeways, ramps, service drives, walkways, alleys, trails, private and
// parking lot roads
export const NOT_A_CROSS_STREET = new Set(['S1100', 'S1630', 'S1640', 'S1710', 'S1720', 'S1730', 'S1740', 'S1750', 'S1780', 'S1820', 'S1830']);
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const share = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null);
const ex = (list, v, n = 8) => { if (list.length < n) list.push(v); };
// "02:12:00AM" → minutes after midnight
export const minutesOf = (t) => { const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)$/i.exec(String(t || '').trim()); return m ? ((+m[1] % 12) + (/PM/i.test(m[3]) ? 12 : 0)) * 60 + +m[2] : null; };

/* ---------- alternate parking (scripts/cities/buffalo-alternate.mjs writes data/buffalo/alternate.json) --------------------
   The half-week view (owner pick 2026-12-14): sides switch Monday and Thursday at 6 PM, each block's sides read from its tickets.
   A side closed from Monday names the list of Mondays ([-1, 18, 24, 0, 0, 5, "mon"]: its window each closing's first evening;
   flags 1 holidays too, 4 the side-switching rule; no tow flag), the other the Thursdays (lib/city.js cycleOf, kind 'half').
   A bus block the alternate block runs along (Berkshire Ave) takes its rules, so one sheet shows both; the bus route ban's own
   rules and sides are untouched. The lists run a year: rebuild before `to` (scripts/cities/buffalo.test.mjs warns a month ahead). */
export const ALTERNATE = { from: '2026-12-10', to: '2027-12-30', at: 18, alert: 17, days: [1, 4] };
// The page's words once alternate parking is on it (owner pick 2026-12-14: the title "Buffalo Alternate Parking Map | CURB").
// The winter night ban on bus routes stays in the description (the tagline), on the welcome card (rule) and on /buffalo/about
// (when, faq); words.afterpass stays the bus route side's line on the sheet.
const ALTERNATE_WORDS = {
  what: 'alternate parking',
  tagline: 'which side is closed now and until when, and the winter night ban on bus routes',
  rule: 'On streets signed for alternate parking, one side is closed from 6 PM Monday to 6 PM Thursday and the other from 6 PM Thursday to 6 PM Monday, all year. The City publishes no list of these streets, so this map reads each block\'s side from where its 2026 alternate parking tickets were written. In winter, bus routes also close from 1:30 to 7 AM every night (City Ordinance Chapter 479, Section 15.45).',
  // the about page's answer to "When does it apply?" (city-pages.mjs words.when), both rules
  when: 'Alternate parking: all year, every day, holidays included; the sides switch at 6 PM on Mondays and Thursdays. The bus route ban: every night from November 15 to April 1, 1:30 to 7 AM, holidays included.',
  // the sheet's line under the facts on an alternate parking side (city-page.mjs words.winterAfterpass), as approved
  winterAfterpass: 'Side read from the City\'s tickets. The sign on your block wins.',
  faq: [['Is there a winter parking ban on bus routes?', 'Yes. No parking on bus routes from 1:30 to 7 AM, every night from November 15 to April 1, holidays included (City Ordinance Chapter 479, Section 15.45), on both sides of the street unless the City names one side. Bus routes have no signs for this rule: this map follows the City\'s bus route list. Some winters the City announces a later start or an early end; this map follows the ordinance\'s dates.']],
  dataNotes: CITY_LATE.words.dataNotes + ' Alternate parking sides come from where the City\'s 2026 alternate parking tickets were written; the City publishes no list of those streets.',
  alerts: 'Alerts and calendar reminders run on Buffalo time: each night your side closes at 1:30 AM gets one alert around 9 PM, and on alternate parking one at 5 PM the Monday or Thursday your side closes at 6 PM.',
};
// the share card's line (scripts/cities/og-city.mjs); its sign stays the bus route ban's
const ALTERNATE_OG = { sub: 'Buffalo alternate parking and the winter bus route ban, block by block, with alerts.' };
export const altRule = (half) => [-1, ALTERNATE.at, 24, 0, 0, 5, half === 'mon-thu' ? 'mon' : 'thu'];
export function altLists(from = ALTERNATE.from, to = ALTERNATE.to) {
  const out = { mon: [], thu: [] };
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) {
    const d = new Date(t), wd = d.getUTCDay();
    if (wd === 1) out.mon.push(d.toISOString().slice(0, 10)); else if (wd === 4) out.thu.push(d.toISOString().slice(0, 10));
  }
  return out;
}
// The alternate blocks into the bus blocks (in place) and the lists: { blocks, added, merged, into }, null without the file
function withAlternate(blocks, lists) {
  const f = OUT + 'alternate.json';
  if (!fs.existsSync(f)) return null;
  const alt = JSON.parse(fs.readFileSync(f, 'utf8')).b;
  Object.assign(lists, altLists());
  const near = lineGrid(alt.map((a) => a.g.map(xy)), 10), merged = new Set(), into = [];
  for (const b of blocks) {
    const m = middle(b.g.map(xy)).p;
    const hit = near(m).find((piece) => { const q = along(piece, m); return q && q.dist <= 10 && sameStreet(streetParts(b.s), streetParts(alt[piece[4]].s)); });
    if (!hit) continue;
    const a = alt[hit[4]], mine = { L: compass(b.g, 'L'), R: compass(b.g, 'R') };
    const sideOf = (label) => (mine.L === label ? 'L' : mine.R === label ? 'R' : null);
    for (const [, label, half] of a.d) {
      const sd = sideOf(label);
      if (!sd) throw new Error(`alternate ${a.c}: bus block ${b.c} has no ${label} side`);
      const side = b.d.find((x) => x[0] === sd);
      if (side) side[2].push(altRule(half)); else b.d.push([sd, label, [altRule(half)]]);
    }
    b.d.sort((x, y) => x[0].localeCompare(y[0]));
    const odd = sideOf(a.d.find((x) => x[0] === a.o)[1]);
    if (b.o && b.o !== odd) throw new Error(`alternate ${a.c}: bus block ${b.c} puts odd numbers on the other side`);
    b.o = odd;
    merged.add(a.c); into.push(b.c);
  }
  const ids = new Set(blocks.map((b) => b.c)), added = alt.filter((a) => !merged.has(a.c));
  for (const a of added) {
    if (ids.has(a.c)) throw new Error(`alternate ${a.c}: a bus block's id`);
    blocks.push({ c: a.c, s: a.s, l: a.l, ...(a.h ? { h: a.h } : {}), ...(a.n ? { n: a.n } : {}), o: a.o, g: a.g, d: a.d.map(([sd, label, half]) => [sd, label, [altRule(half)]]) });
  }
  return { blocks: alt.length, added: added.length, merged: [...merged], into };
}

async function build() {
  // 1. the layer
  const raw = await cachedJson('nfta-winter-parking.json', () => { log('fetching the NFTA Route Winter Parking Restrictions layer…'); return features(SOURCES.layer, 'OBJECTID,Streetname,ParkingNotes'); });
  expectFields(raw, ['OBJECTID', 'Streetname', 'ParkingNotes'], 'NFTA Route Winter Parking Restrictions');
  if (raw.length < 2500) throw new Error(`NFTA Route Winter Parking Restrictions: ${raw.length} segments, expected about 2,824`);
  for (const f of raw) sidesFor(f.attributes.ParkingNotes, null);   // stops on a note this build doesn't know
  const report = { layer: { features: raw.length, notes: {} }, leftOut: {}, examples: {} };
  const out1 = (why, id) => { report.leftOut[why] = (report.leftOut[why] || 0) + 1; ex(report.examples[why] ||= [], id); };
  for (const f of raw) report.layer.notes[f.attributes.ParkingNotes] = (report.layer.notes[f.attributes.ParkingNotes] || 0) + 1;

  // 2. one block per distinct line: the layer draws 791 segments twice or three times (bus routes sharing a street), with the
  //    same note; the lowest OBJECTID names it. A feature in several pieces that touch is one line; pieces that don't touch
  //    are blocks of their own ("<OBJECTID>-2").
  const lines = new Map();
  let twice = 0;
  for (const f of raw.slice().sort((x, y) => x.attributes.OBJECTID - y.attributes.OBJECTID)) {
    const a = f.attributes, paths = (f.geometry && f.geometry.paths || []).filter((p) => p.length > 1).map((p) => p.map(([lo, la]) => [r6(lo), r6(la)]));
    if (!paths.length) { out1('no geometry', a.OBJECTID); continue; }
    // join pieces end to end where they touch (within 1 m)
    const parts = paths.map((p) => p.slice());
    for (let joined = true; joined && parts.length > 1; ) {
      joined = false;
      for (let i = 0; i < parts.length && !joined; i++) for (let j = 0; j < parts.length && !joined; j++) {
        if (i === j) continue;
        const A = parts[i], B = parts[j], end = xy(A[A.length - 1]);
        const touch = (q) => Math.hypot(xy(q)[0] - end[0], xy(q)[1] - end[1]) <= 1;
        if (touch(B[0])) { parts[i] = A.concat(B.slice(1)); parts.splice(j, 1); joined = true; }
        else if (touch(B[B.length - 1])) { parts[i] = A.concat(B.slice(0, -1).reverse()); parts.splice(j, 1); joined = true; }
      }
    }
    parts.forEach((c, i) => {
      const key = JSON.stringify(c), rev = JSON.stringify(c.slice().reverse());
      const id = String(a.OBJECTID) + (i ? '-' + (i + 1) : '');
      if (lines.has(key) || lines.has(rev)) {
        const was = lines.get(key) || lines.get(rev);
        if (was.note !== a.ParkingNotes) throw new Error(`segments ${was.id} and ${id} are the same line with different notes`);
        twice++;
        return;
      }
      lines.set(key, { id, street: String(a.Streetname || '').trim(), note: a.ParkingNotes, c });
    });
  }
  let segs = [...lines.values()].map((s) => ({ ...s, P: s.c.map(xy), parts: streetParts(s.street) }));
  report.layer.drawnTwice = twice;
  // pieces inside intersections, and a segment drawn along a longer one (the same curb twice)
  segs = segs.filter((s) => { s.len = lengthM(s.P); if (s.len < MIN_BLOCK_M) { out1(`shorter than ${MIN_BLOCK_M} m (inside an intersection)`, s.id); return false; } return true; });
  {
    const near = lineGrid(segs.map((s) => s.P), 5);
    const drop = new Set();
    segs.forEach((s, i) => {
      const { by } = coverBy(s.P, near, 3, i);
      for (const [j, v] of by) if (v >= SAME_CURB && !drop.has(j) && (segs[j].len > s.len || (segs[j].len === s.len && j < i))) { drop.add(i); break; }
    });
    segs = segs.filter((s, i) => { if (drop.has(i)) { out1('drawn along a longer segment of the layer', s.id); return false; } return true; });
  }
  log(`${raw.length} layer segments, ${lines.size} distinct lines (${twice} drawn more than once); ${segs.length} blocks`);

  // 3. TIGER: the city limits, road edges (cross streets) and address ranges (the odd side where the summonses don't say)
  const places = shapefile(await cachedFile('tl_2026_36_place.zip', SOURCES.places), 'tl_2026_36_place');
  const city = places.find((p) => p.a.GEOID === BUFFALO);
  if (!city || !city.g) throw new Error(`TIGER places: no Buffalo city (${BUFFALO})`);
  const cityRings = city.g;
  const edges = shapefile(await cachedFile('tl_2026_36029_edges.zip', SOURCES.edges), 'tl_2026_36029_edges');
  expectFields(edges, ['TLID', 'MTFCC', 'FULLNAME', 'ROADFLG', 'TNIDF', 'TNIDT'], 'TIGER EDGES');
  const inBox = (g) => g && g.some((part) => part.some(([lo, la]) => lo >= BBOX[0] && lo <= BBOX[2] && la >= BBOX[1] && la <= BBOX[3]));
  const roads = edges.filter((e) => e.a.ROADFLG === 'Y' && e.g && e.g[0] && e.g[0].length > 1 && inBox(e.g)).map((e) => ({ ...e, c: e.g[0], parts: streetParts(e.a.FULLNAME) }));
  const addrRows = shapefile(await cachedFile('tl_2026_36029_addrfeat.zip', SOURCES.addrfeat), 'tl_2026_36029_addrfeat');
  expectFields(addrRows, ['TLID', 'LFROMHN', 'LTOHN', 'RFROMHN', 'RTOHN'], 'TIGER ADDRFEAT');
  const ranges = new Map();
  for (const r of addrRows) { const k = String(r.a.TLID); if (!ranges.has(k)) ranges.set(k, []); ranges.get(k).push(r.a); }
  log(`TIGER: ${roads.length} road edges around Buffalo, ${addrRows.length} address ranges`);
  // the named streets at each TIGER node (cross streets, and the City's list placed on TIGER)
  const nodes = new Map(), nodeAt = new Map();
  for (const e of roads) {
    if (!e.a.FULLNAME || NOT_A_CROSS_STREET.has(e.a.MTFCC)) continue;
    for (const [n, q] of [[e.a.TNIDF, e.c[0]], [e.a.TNIDT, e.c[e.c.length - 1]]]) {
      if (!nodes.has(n)) nodes.set(n, []);
      nodes.get(n).push(e);
      nodeAt.set(n, xy(q));
    }
  }

  // 3b. The City's list on TIGER: each line's street between its two cross streets (or the city line), the shortest way along
  //     the street's TIGER edges, and how much of it the layer covers, with which sides. A line the layer lacks entirely (the
  //     2026-27 list has streets the layer doesn't) is added from TIGER, with the list's side. Where the list bans both sides
  //     and the layer one, both are banned (the newer list, and an alert too many is never a ticket).
  const cityXY = cityRings.map((ring) => ring.map(xy));
  const toCityLine = (p) => { let best = Infinity; for (const R of cityXY) for (let i = 1; i < R.length; i++) { const a = along([R[i - 1][0], R[i - 1][1], R[i][0], R[i][1]], p); if (a && a.dist < best) best = a.dist; } return best; };
  const edgeLen = (e) => lengthM(e.c.map(xy));
  // TIGER splits some crossings into two nodes joined by a few meters of the other street (Hertel Ave at Military Rd): a way
  // along a street may cross such a piece
  const CONNECT_M = 30;
  const connectors = roads.filter((e) => !NOT_A_CROSS_STREET.has(e.a.MTFCC) && edgeLen(e) <= CONNECT_M);
  // the City's list names a few cross streets as TIGER doesn't
  const LIST_ALIAS = { 'NIAGARA CIRCLE': 'Niagara Square', TERRACE: 'The Terrace', 'UPPER TERRACE': 'Upper Ter', 'CHICAGO AVE': 'Chicago Street',
    'MICHIGAN STREET': 'Michigan Avenue', 'SKILLEN AVE': 'Skillen Street' };
  function listPath([street, from, to]) {
    const sp = streetParts(street);
    const mine = roads.filter((e) => e.a.FULLNAME && !NOT_A_CROSS_STREET.has(e.a.MTFCC) && namedAs(sp, e.parts));
    if (!mine.length) return { why: 'the street is not in TIGER' };
    if (/entire circle/i.test(from)) return { edges: mine };
    const mineNodes = new Set(mine.flatMap((e) => [e.a.TNIDF, e.a.TNIDT]));
    const at = (name) => {
      if (/city line/i.test(name)) return new Set([...mineNodes].filter((n) => { const p = nodeAt.get(n); return p && (!inRings(cityRings, lonlat(p)) || toCityLine(p) <= 30); }));
      const wants = name.split('/').map((x) => streetParts(LIST_ALIAS[x.trim().toUpperCase()] || x));
      const crossing = (match) => new Set([...mineNodes].filter((n) => (nodes.get(n) || []).some((e) => !namedAs(sp, e.parts) && wants.some((w) => match(w, e.parts)))));
      // the name as written, else its base alone ("Jefferson Ave" for Jefferson Avenue, a direction left out), else a street of
      // that name ending within 30 m (a crossing TIGER doesn't join)
      let got = crossing(namedAs);
      if (!got.size) got = crossing((w, p) => w.base === p.base);
      if (!got.size) {
        const ends = roads.filter((e) => wants.some((w) => w.base === e.parts.base) && !namedAs(sp, e.parts)).flatMap((e) => [xy(e.c[0]), xy(e.c[e.c.length - 1])]);
        got = new Set([...mineNodes].filter((n) => { const p = nodeAt.get(n); return p && ends.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= 30); }));
      }
      return got;
    };
    const A = at(from), B = at(to);
    if (!A.size || !B.size) return { why: `no crossing with ${!A.size ? from : to}` };
    const adj = new Map();
    for (const e of [...mine, ...connectors]) for (const [u, v] of [[e.a.TNIDF, e.a.TNIDT], [e.a.TNIDT, e.a.TNIDF]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push([v, e]); }
    const dist = new Map([...A].map((n) => [n, 0])), prev = new Map(), todo = new Set(A);
    while (todo.size) {
      let u = null;
      for (const n of todo) if (u === null || dist.get(n) < dist.get(u)) u = n;
      todo.delete(u);
      if (B.has(u) && !A.has(u)) { const edges = []; for (let n = u; prev.has(n); n = prev.get(n)[0]) edges.push(prev.get(n)[1]); return { edges, m: Math.round(dist.get(u)) }; }
      for (const [v, e] of adj.get(u) || []) { const d = dist.get(u) + edgeLen(e); if (!dist.has(v) || d < dist.get(v)) { dist.set(v, d); prev.set(v, [u, e]); todo.add(v); } }
    }
    return { why: 'no way along the street between them' };
  }
  const LIST_NOTE = { both: 'Winter Bus Restriction: Both Sides', odd: 'Winter Bus Restriction: Odd Side Only', even: 'Winter Bus Restriction: Even Side Only' };
  const listLines = [], added = new Set(), widened = [], listSides = new Map();   // listSides: layer block → the list's sides along it
  {
    const nearLayer = lineGrid(segs.map((s) => s.P), 15), layerCount = segs.length;
    for (const line of LIST) {
      const [street, from, to, side] = line, name = `${street}, ${from}${to ? ' to ' + to : ''}`, sp = streetParts(street);
      const r = listPath(line);
      if (!r.edges) { listLines.push({ line: name, side: side || 'both', placed: false, why: r.why }); continue; }
      let total = 0, covered = 0;
      const notes = {}, along2 = new Set(), bare = [];
      for (const e of r.edges.filter((x) => namedAs(sp, x.parts))) {
        const E = e.c.map(xy), L = lengthM(E);
        const { share: sh, by } = coverBy(E, (p) => nearLayer(p).filter((piece) => piece[4] < layerCount && namedAs(sp, segs[piece[4]].parts)), 15, -1);
        total += L; covered += L * sh;
        for (const [j, v] of by) if (v >= 0.25) along2.add(j);
        if (sh < 0.5) bare.push(e);
      }
      for (const j of along2) { const k = NOTES[segs[j].note]; notes[k] = (notes[k] || 0) + 1;
        if (!listSides.has(j)) listSides.set(j, new Set()); listSides.get(j).add(side || 'both'); }
      const cover = share(covered, total);
      listLines.push({ line: name, side: side || 'both', meters: Math.round(total), layerCovers: cover, layerNotes: notes });
      // a street the layer lacks: its TIGER edges, with the list's side (not the full time and alternate parking streets)
      if (cover < 20 && (side === null || side === 'odd' || side === 'even'))
        for (const e of bare) {
          const id = 'T' + e.a.TLID;
          if (added.has(id)) continue;
          added.add(id);
          const c = e.c.map(([lo, la]) => [r6(lo), r6(la)]);
          segs.push({ id, street: e.a.FULLNAME, note: LIST_NOTE[side || 'both'], c, P: c.map(xy), parts: streetParts(e.a.FULLNAME), len: edgeLen(e) });
        }
    }
    // the list bans both sides where the layer names one, and no line of the list names a side there: both (Washington St's
    // two lines overlap, one for both sides, one for the odd side: the layer's side stays)
    for (const [j, sides] of listSides) if ((NOTES[segs[j].note] === 'odd' || NOTES[segs[j].note] === 'even') && sides.size === 1 && sides.has('both')) {
      widened.push({ block: segs[j].id, street: segs[j].street, layer: segs[j].note });
      segs[j].note = LIST_NOTE.both;
    }
  }
  log(`the City's list on TIGER: ${listLines.filter((l) => l.placed !== false).length} of ${LIST.length} lines placed; ${added.size} TIGER edges added for streets the layer lacks; ${widened.length} one-side blocks widened to both sides`);

  // 4. the City's addresses: each ticketed address once, where the City placed it, with its neighborhood (summonses since
  //    2023, grouped in the query)
  const addresses = await cachedJson('summons-addresses.json', () => { log('fetching ticketed addresses (Parking Summonses, grouped)…');
    return soql({ $select: 'violation_street,violation_address_number,neighborhood,avg(latitude::number) as lat,avg(longitude::number) as lon,count(*) as n',
      $where: "latitude IS NOT NULL AND summdt >= '2023-01-01T00:00:00'", $group: 'violation_street,violation_address_number,neighborhood',
      $order: 'violation_street,violation_address_number,neighborhood' }); });
  // the bus route summonses since the 2022-23 season, for the check (date, time, street, house number, place; nothing else)
  const busTickets = await cachedJson('bus-route-summonses.json', () => { log('fetching the bus route summonses…');
    return soql({ $select: 'summdt,viotime,violation_street,violation_address_number,latitude,longitude', $where: "viodesc like 'BUS RT%' AND summdt >= '2022-11-01T00:00:00'",
      $order: 'summdt,viotime,summno' }); });
  if (addresses.length < 50000) throw new Error(`Parking Summonses: ${addresses.length} addresses, expected about 100,000`);

  // 5. match each address to the block of its street it lies beside (within ADDRESS_M, not past an end): its side, number and
  //    neighborhood
  const byStreet = new Map(), dirsOf = new Map();
  segs.forEach((s, i) => { const k = keyOf(s.parts); if (!byStreet.has(k)) byStreet.set(k, []); byStreet.get(k).push(i);
    if (!dirsOf.has(s.parts.base)) dirsOf.set(s.parts.base, new Set()); dirsOf.get(s.parts.base).add(s.parts.dir); });
  const nearSeg = lineGrid(segs.map((s) => s.P), ADDRESS_M);
  // a street typed without its direction ("LOVEJOY ST") is the mapped one when the map has only one, with a direction
  // (E Lovejoy St); "ELMWOOD" stays Elmwood Ave, never S Elmwood Ave
  const streetOf = (street) => {
    const sp = streetParts(street), dirs = dirsOf.get(sp.base);
    return !sp.dir && dirs && dirs.size === 1 && !dirs.has('') ? { ...sp, dir: [...dirs][0] } : sp;
  };
  const blockOf = (street, p) => {
    const sp = streetOf(street), cand = new Set((byStreet.get(keyOf(sp)) || []).filter((i) => sameStreet(sp, segs[i].parts)));
    if (!cand.size) return null;
    let best = null;
    for (const piece of nearSeg(p)) {
      if (!cand.has(piece[4])) continue;
      const a = along(piece, p);
      if (!a || a.t < 0 || a.t > 1 || a.dist > ADDRESS_M) continue;
      if (!best || a.dist < best.dist) best = { i: piece[4], dist: a.dist, side: a.side };
    }
    return best;
  };
  for (const s of segs) { s.houses = { L: [0, 0], R: [0, 0] }; s.nums = []; s.hoods = new Map(); }
  let placed = 0;
  const hoodGrid = new Map(), HCELL = 150, hcell = (v) => Math.floor(v / HCELL);   // every address's neighborhood, for blocks with none
  for (const r of addresses) {
    const lat = +r.lat, lon = +r.lon, num = parseInt(String(r.violation_address_number || ''), 10);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(num > 0)) continue;
    const p = xy([lon, lat]);
    if (lat > BBOX[1] && lat < BBOX[3] && lon > BBOX[0] && lon < BBOX[2] && r.neighborhood && r.neighborhood !== 'UNKNOWN') {
      const k = hcell(p[0]) + ',' + hcell(p[1]);
      if (!hoodGrid.has(k)) hoodGrid.set(k, []);
      hoodGrid.get(k).push([p, r.neighborhood]);
    }
    const m = blockOf(r.violation_street, p);
    if (!m) continue;
    const s = segs[m.i];
    s.houses[m.side][num % 2]++;
    s.nums.push(num);
    if (r.neighborhood && r.neighborhood !== 'UNKNOWN') s.hoods.set(r.neighborhood, (s.hoods.get(r.neighborhood) || 0) + (+r.n || 1));
    placed++;
  }
  log(`${addresses.length} ticketed addresses, ${placed} beside a block of their street`);

  // 6. TIGER's edges along each block (its street, parallel within 15 m, along a quarter of it or more), for the odd side where
  //    the addresses don't say, and their direction (TIGER's left may be the block's right)
  const nearRoad = lineGrid(roads.map((e) => e.c.map(xy)), 15);
  for (const s of segs) {
    const { by } = coverBy(s.P, (p) => nearRoad(p).filter((piece) => sameStreet(s.parts, roads[piece[4]].parts)), 15, -1);
    const dS = [s.P[s.P.length - 1][0] - s.P[0][0], s.P[s.P.length - 1][1] - s.P[0][1]], rows = [];
    for (const e of [...by].filter(([, v]) => v >= 0.25).map(([j]) => roads[j])) {
      const E = e.c.map(xy), dE = [E[E.length - 1][0] - E[0][0], E[E.length - 1][1] - E[0][1]];
      const same = dE[0] * dS[0] + dE[1] * dS[1] >= 0;
      for (const a of ranges.get(String(e.a.TLID)) || []) rows.push(same ? a : { LFROMHN: a.RFROMHN, LTOHN: a.RTOHN, RFROMHN: a.LFROMHN, RTOHN: a.LTOHN });
    }
    s.tigerRows = rows;
  }

  // 7. each block's odd side: the City's addresses (two or more, 85% agreeing; three or more overrule TIGER), else TIGER's ranges
  const paritySrc = {};
  for (const s of segs) {
    const houses = housesOdd(s.houses), tiger = tigerOdd(s.tigerRows), pts = s.houses.L[0] + s.houses.L[1] + s.houses.R[0] + s.houses.R[1];
    const d = decideOdd(tiger, houses, pts);
    s.o = d.odd; s.oSrc = d.src;
  }
  // a block with no numbers of its own between blocks of its street that agree: the odd side carries on along the street (the
  // same side when they run the same way), for a block whose note names one side (Hamburg St, Pearl St)
  const ends = (s) => [s.P[0], s.P[s.P.length - 1]], dirOf = (s) => { const [a, b] = ends(s); const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  for (const s of segs) {
    if (s.o || (NOTES[s.note] !== 'odd' && NOTES[s.note] !== 'even')) continue;
    const votes = new Set();
    for (const t of segs) {
      if (t === s || !t.o || !sameStreet(t.parts, s.parts) || !ends(s).some((p) => ends(t).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 20))) continue;
      const [a, b] = [dirOf(s), dirOf(t)], dot = a[0] * b[0] + a[1] * b[1];
      if (Math.abs(dot) < 0.7) continue;   // a turn: not the same line of houses
      votes.add(dot > 0 ? t.o : t.o === 'L' ? 'R' : 'L');
    }
    if (votes.size === 1) { s.o = [...votes][0]; s.oSrc = 'the next block of its street'; }
  }
  for (const s of segs) paritySrc[s.oSrc] = (paritySrc[s.oSrc] || 0) + 1;

  // 8. the sides: the note's. On the city line the City's notes already name Buffalo's side (Kenmore Ave: "Even Side Only"),
  //    and tickets are written on both sides of the city line streets it marks "Both Sides" (Seneca St, Eggert Rd), so both are
  //    kept; only a block with no side in the city limits (TIGER: a point 8 m out from its middle) is left out. The sides TIGER's
  //    line puts outside are counted for the report.
  const sideStats = { both: 0, odd: 0, even: 0 }, cityLine = [];
  let lineSides = 0;
  for (const s of segs) {
    const kind = NOTES[s.note];
    s.sides = [];
    if (kind === 'full time') { out1('one side no parking at all times, the other side allowed at all times (Full Time): no night rule', s.id); continue; }
    if (kind === 'alternate') { out1('Winter Alternate Restriction: the alternate parking rule, not this one', s.id); continue; }
    const sides = sidesFor(s.note, s.o);
    if (!sides) { out1('one side named, but its odd side is unknown', s.id); continue; }
    const outside = sides.filter((sd) => !inRings(cityRings, sidePoint(s.c, sd))).length;
    if (outside === sides.length) { out1('outside the city', s.id); continue; }
    if (outside) { lineSides += outside; ex(cityLine, `${s.id} ${s.street}`); }
    s.sides = sides;
    sideStats[kind] += sides.length;
  }

  // 9. cross streets: at each end, the other street at the nearest TIGER node (within 25 m) most nearly at a right angle,
  //    walking on along the block's street (up to 6 TIGER edges) where it is split with no street crossing
  const nodeGrid = new Map(), NCELL = 50, ncell = (v) => Math.floor(v / NCELL);
  for (const [n, p] of nodeAt) { const k = ncell(p[0]) + ',' + ncell(p[1]); if (!nodeGrid.has(k)) nodeGrid.set(k, []); nodeGrid.get(k).push(n); }
  const nodeNear = (p, max) => {
    let best = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const n of nodeGrid.get((ncell(p[0]) + dx) + ',' + (ncell(p[1]) + dy)) || []) {
      const q = nodeAt.get(n), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d <= max && (!best || d < best.d)) best = { n, d };
    }
    return best && best.n;
  };
  const heading = (e, n) => { const [a, b] = e.a.TNIDF === n ? [e.c[0], e.c[1]] : [e.c[e.c.length - 1], e.c[e.c.length - 2]]; const p = xy(a), q = xy(b); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
  const crossAt = (s, atStart) => {
    const P = s.P, end = atStart ? P[0] : P[P.length - 1], back = atStart ? P[Math.min(1, P.length - 1)] : P[Math.max(0, P.length - 2)];
    let n = nodeNear(end, 25);
    if (n == null) return '';
    let mine = Math.atan2(back[1] - end[1], back[0] - end[0]), from = null;
    for (let hop = 0; hop < 6; hop++) {
      const here = nodes.get(n) || [];
      const others = here.filter((x) => !sameStreet(x.parts, s.parts)).map((x) => ({ name: x.a.FULLNAME, sq: Math.abs(Math.cos(heading(x, n) - mine)) }))
        .sort((x, y) => x.sq - y.sq || x.name.localeCompare(y.name));
      if (others.length) return others[0].name;
      // on along the street, away from the block: the edge of the street at this node that doesn't run back along it
      const next = here.filter((x) => x !== from && sameStreet(x.parts, s.parts) && Math.cos(heading(x, n) - mine) < 0.5);
      if (next.length !== 1) return '';
      from = next[0];
      const m = from.a.TNIDF === n ? from.a.TNIDT : from.a.TNIDF;
      mine = heading(from, m);
      n = m;
    }
    return '';
  };

  // 10. the blocks
  const lists = { ban: seasonDates() };
  const blocks = [], hoodNames = new Map();
  for (const s of segs) {
    if (!s.sides || !s.sides.length) continue;
    const ends = [crossAt(s, true), crossAt(s, false)].filter(Boolean);
    const nums = s.nums.length >= 2 ? s.nums : s.tigerRows.flatMap((a) => [a.LFROMHN, a.LTOHN, a.RFROMHN, a.RTOHN]).map((v) => parseInt(String(v ?? ''), 10)).filter((v) => v > 0);
    let hood = ([...s.hoods].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] || [])[0];
    if (!hood) {   // no address of its own: the nearest ticketed address within 150 m of its middle, on any street
      const m = middle(s.P).p;
      let best = null;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [q, name] of hoodGrid.get((hcell(m[0]) + dx) + ',' + (hcell(m[1]) + dy)) || []) {
        const d = Math.hypot(q[0] - m[0], q[1] - m[1]);
        if (d <= 150 && (!best || d < best.d)) best = { d, name };
      }
      hood = best && best.name;
    }
    if (hood) hoodNames.set(hood, (hoodNames.get(hood) || 0) + 1);
    blocks.push({ c: s.id, s: s.street, l: [...new Set(ends)].join(' - '), ...(hood ? { h: hood } : {}),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), ...(s.o ? { o: s.o } : {}),
      g: s.c, d: ['L', 'R'].filter((sd) => s.sides.includes(sd)).map((sd) => [sd, compass(s.c, sd), [banRule()]]) });
  }
  const blockOrder = (x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c, 'en', { numeric: true });
  blocks.sort(blockOrder);
  const sideCount = blocks.reduce((n, b) => n + b.d.length, 0);

  // ---------- checks ----------------------------------------------------------------------------------------------------
  // 1. The bus route summonses: of those with a place and a house number, how many the map puts on a side it bans that night and
  //    hour. The side is the house number's parity across the block's odd side (the City placed the address, not the car).
  const byId = new Map(blocks.map((b) => [b.c, b]));
  const segIndex = new Map(segs.map((s, i) => [s.id, i]));
  const inSeason = (iso) => { const md = iso.slice(5, 10); return md >= '11-15' || md <= '04-01'; };
  const ticketCheck = { tickets: busTickets.length, since: '2022-11-01', withPlace: 0, onAMappedBlock: 0, onABannedSide: 0, onAnOpenSide: 0, sideUnknown: 0,
    notNearAMappedBlock: 0, inTheWindow: 0, outsideTheWindow: 0, inTheSeason: 0, outsideTheSeason: 0, streetsNotMapped: {}, openSideExamples: [] };
  for (const t of busTickets) {
    const lat = +t.latitude, lon = +t.longitude, num = parseInt(String(t.violation_address_number || ''), 10), iso = String(t.summdt || '').slice(0, 10);
    const mn = minutesOf(t.viotime);
    if (mn !== null) ticketCheck[mn >= 90 && mn < 420 ? 'inTheWindow' : 'outsideTheWindow']++;
    ticketCheck[inSeason(iso) ? 'inTheSeason' : 'outsideTheSeason']++;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(num > 0)) continue;
    ticketCheck.withPlace++;
    const m = blockOf(t.violation_street, xy([lon, lat]));
    const b = m && byId.get(segs[m.i].id);
    if (!b) { ticketCheck.notNearAMappedBlock++; const k = String(t.violation_street || '').trim().toUpperCase(); ticketCheck.streetsNotMapped[k] = (ticketCheck.streetsNotMapped[k] || 0) + 1; continue; }
    ticketCheck.onAMappedBlock++;
    const side = b.o ? (num % 2 ? b.o : b.o === 'L' ? 'R' : 'L') : null;
    if (!side) { ticketCheck.sideUnknown++; continue; }
    if (b.d.some(([sd]) => sd === side)) ticketCheck.onABannedSide++;
    else { ticketCheck.onAnOpenSide++; ex(ticketCheck.openSideExamples, { block: b.c, street: b.s, number: num % 2 ? 'odd' : 'even', note: segs[segIndex.get(b.c)].note }, 12); }
  }
  ticketCheck.share = share(ticketCheck.onABannedSide, ticketCheck.onABannedSide + ticketCheck.onAnOpenSide);
  ticketCheck.streetsNotMapped = Object.fromEntries(Object.entries(ticketCheck.streetsNotMapped).sort((x, y) => y[1] - x[1]).slice(0, 25));

  // 2. The City's list against the layer, line by line (3b): how much of each line the layer covers and with which notes; and
  //    the layer's streets the list doesn't name
  const listNames = LIST.map(([st]) => streetParts(st));
  const notOnTheList = [...new Set([...lines.values()].map((l) => l.street))].filter((st) => { const p = streetParts(st); return !listNames.some((w) => namedAs(w, p)); });
  const listCheck = { listLines: LIST.length, placed: listLines.filter((l) => l.placed !== false).length,
    coveredByTheLayer: listLines.filter((l) => l.layerCovers >= 80).length, partly: listLines.filter((l) => l.layerCovers >= 20 && l.layerCovers < 80).length,
    notInTheLayer: listLines.filter((l) => l.layerCovers < 20).map((l) => l.line), addedFromTiger: added.size, widenedToBothSides: widened,
    layerStreetsNotOnTheList: notOnTheList, lines: listLines };

  // 3. the odd side, by where it came from
  const parityCheck = { blocks: segs.length, bySource: paritySrc, publishedWithOddSide: blocks.filter((b) => b.o).length };

  // ---------- write -----------------------------------------------------------------------------------------------------
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'NFTA Route Winter Parking Restrictions (City of Buffalo GIS)', url: SOURCES.webMap, api: SOURCES.layer,
      license: 'Free for public use (Open Data Buffalo, 2026-12-14: "All data found on the Open Data Buffalo website are free for public use"); credit Open Data Buffalo', fetched: today },
    { name: 'Winter Parking - Bus Route List, effective 11/15/26 to 4/1/27 (City of Buffalo)', url: SOURCES.list, license: 'facts (City Ordinance Chapter 479, Section 15.45)', fetched: today },
    { name: 'Parking Summonses (Open Data Buffalo)', url: SOURCES.summonsPage, api: SOURCES.summonses, license: 'Public Domain U.S. Government', fetched: today },
    { name: 'TIGER/Line Shapefiles 2026: Erie County edges and address ranges, New York places (U.S. Census Bureau)', url: TIGER_PAGE,
      license: 'Not copyrighted; free to use with credit to the U.S. Census Bureau (the files\' use constraints)', fetched: today },
    { name: 'Parking Enforcement Division and Parking FAQ (City of Buffalo)', url: SOURCES.parking, license: 'facts', fetched: today },
    { name: 'City Code § 307-11, Schedule of fines and penalties', url: SOURCES.fines, license: 'facts', fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  // alternate parking joins after the checks, which read the bus route ban alone
  const alt = withAlternate(blocks, lists);
  if (alt) blocks.sort(blockOrder);
  const body = JSON.stringify({
    _meta: { city: ID, time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: blocks.length, sides: blocks.reduce((k, b) => k + b.d.length, 0),
      ...(alt ? { alternate: alt } : {}),
      format: 'b[] = {c: the layer\'s OBJECTID (the lowest where it draws a line more than once), or "T" + a TIGER TLID, s: street, l: cross streets, h: neighborhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rule = [-1, "${HOURS.start}", ${HOURS.end}, 0, 0, ${FLAGS}, "ban"]: no parking ${HOURS.start} to ${HOURS.end} AM on the mornings listed in dates.ban (every morning from November 15 to April 1); flags 1 = holidays too, 32 = a no parking rule, not a sweep`
        + (alt ? `; alternate parking: [-1, ${ALTERNATE.at}, 24, 0, 0, 5, "mon"] closes a side from 6 PM on each Monday in dates.mon to 6 PM Thursday, "thu" from each Thursday to 6 PM Monday (flag 4, the side-switching rule; city.json winter.semiweekly)` : '') },
    dates: lists,
    b: blocks });
  fs.writeFileSync(OUT + 'segments.json', body);
  const gz = zlib.gzipSync(body).length;

  // the opening view: the square kilometer with the most block sides
  const cells = new Map();
  for (const b of blocks) { const m = b.g[Math.floor(b.g.length / 2)], k = Math.round(m[1] * 100) + ',' + Math.round(m[0] * 75); cells.set(k, (cells.get(k) || 0) + b.d.length); }
  const rep = {
    generated: new Date().toISOString(),
    layer: { ...report.layer, distinctLines: lines.size, blocks: segs.length },
    season: { mornings: SEASONS.map((x) => `${x.from} to ${x.to}`), hours: `${HOURS.start} to ${HOURS.end} AM`, dates: lists.ban.length, flags: FLAGS },
    sides: { banned: sideStats, sidesOnTheCityLineLeftOut: lineSides, cityLineExamples: cityLine },
    leftOut: Object.fromEntries(Object.entries(report.leftOut).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, { n: v, examples: report.examples[k] }])),
    checks: { busRouteSummonses: ticketCheck, cityList: listCheck, parity: parityCheck,
      crossStreets: { two: blocks.filter((b) => b.l.includes(' - ')).length, one: blocks.filter((b) => b.l && !b.l.includes(' - ')).length, none: blocks.filter((b) => !b.l).length },
      neighborhoods: { blocksWithOne: blocks.filter((b) => b.h).length, names: hoodNames.size } },
    busiestSquareKm: [...cells].sort((x, y) => y[1] - x[1]).slice(0, 3),
    output: { blocks: blocks.length, blockSides: sideCount, bytes: body.length, gzipBytes: gz },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(rep, null, 1));
  // city.json: the city's facts and the map's frame (every block)
  let w = 180, so = 90, e = -180, n = -90;
  for (const b of blocks) for (const [lo, la] of b.g) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS, ...CITY_LATE,
    ...(alt ? { winter: { from: ALTERNATE.from, to: ALTERNATE.to, start: ALTERNATE.at, end: 24, semiweekly: { at: ALTERNATE.at, alert: ALTERNATE.alert, days: ALTERNATE.days } },
      words: { ...CITY_LATE.words, ...ALTERNATE_WORDS }, og: { ...CITY_LATE.og, ...ALTERNATE_OG } } : {}), sources }, null, 1));
  if (alt) log(`alternate parking: ${alt.added} blocks added, ${alt.merged.length} run along bus blocks (${alt.into.join(', ')}), which carry both rules`);
  log(`sides banned: ${JSON.stringify(sideStats)}; left out: ${Object.entries(report.leftOut).map(([k, v]) => `${v} ${k}`).join('; ')}`);
  log(`odd side: ${JSON.stringify(paritySrc)}`);
  log(`bus route summonses: ${ticketCheck.onABannedSide} on a banned side, ${ticketCheck.onAnOpenSide} on an open side (${ticketCheck.share}%), ${ticketCheck.notNearAMappedBlock} not near a mapped block, ${ticketCheck.sideUnknown} side unknown`);
  log(`the City's list: ${listCheck.placed} of ${LIST.length} lines placed on TIGER, ${listCheck.coveredByTheLayer} covered by the layer, ${listCheck.partly} partly; not in the layer: ${JSON.stringify(listCheck.notInTheLayer)}; the layer's streets not on the list: ${JSON.stringify(notOnTheList)}`);
  log(`wrote ${blocks.length} blocks, ${sideCount} block sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(gz / 1024)} KB gzip)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build();
