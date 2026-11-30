#!/usr/bin/env node
// Winnipeg, Manitoba for CURB (built 2026-11-30, by docs/multi-city/city-build.md). Writes data/winnipeg/ from the City of
// Winnipeg's open data (data.winnipeg.ca, Socrata, Open Government Licence - Winnipeg):
//
//   1. Snow Parking Bans (mfzv-893p, refreshed daily): every winter parking ban since 2015 with its start and end, by type:
//      ANNUAL SNOW ROUTE (the annual winter route parking ban: no parking on winter routes 2 to 7 AM nightly, from its start
//      "until further notice"), EXTENDED SNOW ROUTE (the same from midnight, for a few nights), RESIDENTIAL (KNOW YOUR ZONE).
//   2. Plow Zone Schedule (tix9-r5tc, refreshed daily): each residential ban's 12 hour shift for each snow zone letter.
//   3. LRS Block Segments (sr8r-ehr3): every street block (block_id, the block id `c`), its name, class and line.
//   4. Snow Clearing Status and Winter Parking Bans, address level (g3p4-h83y): each address's block, side, snow clearing
//      priority (P3 = residential) and snow zone letter. Only block_id, house number, side, priority, zone and the point are
//      read.
//   5. Neighbourhoods (8k6x-xxsy): a block's neighbourhood.
//   6. Parking Contravention (bhrt-29rb), for report.json only: where and on which dates winter ban tickets were written.
//
// The winter route ban follows CURB's switch (data/winnipeg/winter.json, scripts/cities/winter.mjs), like Toronto's snow
// routes: on while the annual ban is on, paused while a residential ban suspends it, waiting otherwise. Unlike Toronto's, the
// City publishes it as data: switchFromBans() below says what the switch should be at any moment, from the bans file.
// Residential and extended bans are dated: the build writes the shifts of any ban that is on or upcoming as rules on listed
// dates (none on 2026-11-30); see docs/multi-city/winnipeg.md for the gap.
//
// Run: node scripts/cities/winnipeg.mjs [--refresh] [--at YYYY-MM-DDTHH:MM]   (Node 18+; inputs cached in
// private/cache/winnipeg/, about 70 MB; --at builds as of that Winnipeg time, for a past ban's shifts)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/winnipeg/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/winnipeg/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[winnipeg]', ...a);

export const SODA = 'https://data.winnipeg.ca/resource/';
// The licence's own name, with the hyphen its page heading uses (CURB's copy has no en dashes)
export const LICENCE = 'Open Government Licence - Winnipeg';
export const LICENCE_URL = 'https://data.winnipeg.ca/stories/s/rwzh-4ijx';
export const INPUTS = {
  bans: { id: 'mfzv-893p', file: 'bans.json', what: 'Snow Parking Bans', page: 'https://data.winnipeg.ca/d/mfzv-893p' },
  schedule: { id: 'tix9-r5tc', file: 'plow-zone-schedule.json', what: 'Plow Zone Schedule', page: 'https://data.winnipeg.ca/d/tix9-r5tc' },
  blocks: { id: 'sr8r-ehr3', file: 'blocks.json', what: 'LRS Block Segments', page: 'https://data.winnipeg.ca/d/sr8r-ehr3',
    select: 'block_id,street_name,street_qualifier,street_class,street_type_secondary,location' },
  addresses: { id: 'g3p4-h83y', file: 'addresses.json', what: 'Snow Clearing Status and Winter Parking Bans (Address-Level)', page: 'https://data.winnipeg.ca/d/g3p4-h83y',
    select: 'block_id,address_number,street_side,priority,plow_zone,from_st,to_st,location' },
  hoods: { id: '8k6x-xxsy', file: 'neighbourhoods.json', what: 'Neighbourhoods', page: 'https://data.winnipeg.ca/d/8k6x-xxsy', select: 'name,location' },
  tickets: { id: 'bhrt-29rb', file: 'tickets.json', what: 'Parking Contravention (Citations)', page: 'https://data.winnipeg.ca/d/bhrt-29rb' },
};
export const BANS_PAGE = 'https://legacy.winnipeg.ca/publicworks/snow/winter-parking-bans.stm';
export const FINES_PAGE = 'https://legacy.winnipeg.ca/publicworks/snow/winter-parking-ban-tickets.stm';
export const PRIORITIES_PDF = 'https://legacy.winnipeg.ca/publicworks/snow/pdf/Street-Priorities-and-Definitions.pdf';
export const STATUS_INCLUDE = 'https://legacy.winnipeg.ca/publicworks/snow/parkingBans/parkingBansInclude.asp?lang=EN';
export const NEWS_RSS = 'https://www.winnipeg.ca/rss/en/media-releases.xml';
export const RELEASE_2025 = 'https://www.winnipeg.ca/news/2025-11-25-annual-winter-route-parking-ban-starts-december-3';

// ---------- facts (checked 2026-11-30; sources in city.json and docs/multi-city/winnipeg.md) ------------------------------

// The annual winter route parking ban "can come into effect at any point from November 1 to the end of April": every night's
// window, 2 to 7 AM on the morning's date, in two lists of under 96 dates (a saved alert keeps 96 dates a rule:
// api/_spot.js). It follows the switch: city.json `winter` with `declared` (Toronto's branch: the City turns it on and off).
export const WINTER = { from: '2026-11-01', to: '2027-04-30', start: 2, end: 7, declared: true };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays, 2 = towable, 4 = applies only while the switch is on, 8 = closes
// both sides, 32 = a no parking rule, not a sweep. The winter route rule: 1, 2, 4, 8. A dated ban (extended, residential):
// 1, 2, 8, 32, on the dates the City scheduled (no switch: the dates are the declaration).
export const WINTER_FLAGS = 15, DATED_FLAGS = 43;
// Street classes: the block segments' classes match the City's snow clearing priorities (in eight sample tiles of its snow
// map: Arterial 334 of 337 P1, Collector 366 of 369 P2, Local 651 of 654 P3). P1 streets "are designated winter routes";
// "many P2 streets are". A block the address data marks P3 is residential whatever its class.
export const ROUTE_CLASSES = new Set(['Arterial', 'Collector']);
export const BAN_TYPES = { 'ANNUAL SNOW ROUTE': 'annual', 'EXTENDED SNOW ROUTE': 'extended', 'RESIDENTIAL (KNOW YOUR ZONE)': 'residential' };

export const CITY = { id: 'winnipeg', name: 'Winnipeg', region: 'Manitoba', tz: 'America/Winnipeg',
  center: [49.8899, -97.1453], zoom: 14 };   // downtown, Portage Avenue and the Exchange
// Manitoba's general holidays (HOLIDAYS_URL). A ban has no holiday exception (flag 1); listed for the time core.
export const HOLIDAYS_URL = 'https://www.gov.mb.ca/labour/standards/doc,gen-holidays-after-april-30-07,factsheet.html';
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-02-16': 'Louis Riel Day', '2026-04-03': 'Good Friday', '2026-05-18': 'Victoria Day',
  '2026-07-01': 'Canada Day', '2026-09-07': 'Labour Day', '2026-09-30': 'National Day for Truth and Reconciliation',
  '2026-10-12': 'Thanksgiving Day', '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-02-15': 'Louis Riel Day', '2027-03-26': 'Good Friday', '2027-05-24': 'Victoria Day',
  '2027-07-01': 'Canada Day', '2027-09-06': 'Labour Day', '2027-09-30': 'National Day for Truth and Reconciliation',
  '2027-10-11': 'Thanksgiving Day', '2027-12-25': 'Christmas Day',
};

// ---------- the bans, as the City publishes them ----------------------------------------------------------------------------

/** A ban row: { id, type: 'annual'|'extended'|'residential', start, end } with local times "YYYY-MM-DDTHH:MM" (end null while
 *  "until further notice"). Throws on a type the build doesn't know: the City's data changed shape. */
export function readBan(r) {
  const type = BAN_TYPES[String(r.description || '').trim().toUpperCase()];
  if (!type) throw new Error(`bans: unknown description "${r.description}": the City's data changed shape`);
  const t = (v) => (v ? String(v).slice(0, 16) : null);
  return { id: String(r.id), type, start: t(r.ban_start), end: t(r.ban_end) };
}
/** Winnipeg's wall clock at an instant, "YYYY-MM-DDTHH:MM". */
export function localNow(now = new Date(), tz = CITY.tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
const live = (b, at) => b.start <= at && (!b.end || at < b.end);
const ahead = (b, at) => b.start > at;
/** What CURB's switch (data/winnipeg/winter.json) should say at local time `at`, from the bans file alone: 'on' from the
 *  annual ban's first morning while it is on or announced (a residential ban suspends it: 'paused'), else 'waiting'. Also
 *  the dated bans on or ahead (residential, extended), which need their shifts on the map. */
export function switchFromBans(bans, at) {
  const annual = bans.filter((b) => b.type === 'annual' && (live(b, at) || ahead(b, at))).sort((a, b) => a.start.localeCompare(b.start))[0];
  const residential = bans.filter((b) => b.type === 'residential' && (live(b, at) || ahead(b, at)));
  const extended = bans.filter((b) => b.type === 'extended' && (live(b, at) || ahead(b, at)));
  const day = (s) => s.slice(0, 10), clock = (s) => { const [h, m] = s.slice(11, 16).split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
  const res = residential.find((b) => live(b, at));
  let state;
  if (annual && res) state = { state: 'paused', reason: `A residential parking ban suspends the winter route ban until ${clock(res.end)} ${day(res.end)}.` };
  else if (annual) state = { state: 'on', from: day(annual.start), reason: `Winnipeg's winter route parking ban is on from ${clock(annual.start)} ${day(annual.start)}.` };
  else state = { state: 'waiting' };
  return { ...state, annual: annual || null, residential, extended };
}

/** The rules a dated ban gives: an extended ban, [-1, 0, 7, ...] on each morning from its start to its end; a residential
 *  ban, per zone letter, its shifts ([-1, 7, 19, ...] or [-1, 19, 7, ...] on the shift's start date). */
export function extendedRules(b) {
  const out = [];
  const last = (b.end || b.start).slice(0, 10);
  for (let t = Date.parse(b.start.slice(0, 10) + 'T12:00:00Z'); t <= Date.parse(last + 'T12:00:00Z'); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  // a ban ending at 7 AM covers that morning; one starting after midnight's window began still covers its first morning
  return out.length ? [[-1, 0, 7, 0, 0, DATED_FLAGS, out]] : [];
}
export function zoneRules(schedule, banId) {
  const byZone = new Map();
  for (const r of schedule) {
    if (String(r.snow_ban_id) !== String(banId)) continue;
    const z = String(r.plow_zone || '').trim().toUpperCase(), s = String(r.shift_start).slice(0, 16), e = String(r.shift_end).slice(0, 16);
    if (!z || !s || !e) continue;
    const from = Number(s.slice(11, 13)) + Number(s.slice(14, 16)) / 60, to = Number(e.slice(11, 13)) + Number(e.slice(14, 16)) / 60;
    let l = byZone.get(z); if (!l) byZone.set(z, l = []);
    l.push([-1, from, to, 0, 0, DATED_FLAGS, [s.slice(0, 10)]]);
  }
  return byZone;
}

/** The status box on winnipeg.ca/snow (the legacy page's include): { banInEffect, text }. On 2026-11-30: false, "There are
 *  currently no winter parking bans in effect." null when the box says neither. */
export function statusInclude(html) {
  const s = String(html), h3 = /<h3[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/h3>/.exec(s);
  const text = h3 ? h3[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null;
  const banInEffect = h3 ? (/\bno-ban\b/.test(h3[1]) || /\bno winter parking bans\b/i.test(text) ? false : /\bin effect\b/i.test(text) ? true : null) : null;
  return { banInEffect, text };
}

// ---------- geometry (metres around Winnipeg) -------------------------------------------------------------------------------

const LAT0 = 49.89, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lo, la]) => [lo * KX, la * KY];
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
export const lineLength = (c) => { let l = 0; for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]); return l; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The side of a street looking from its first point to its last: its compass name ("North", "Southeast"). */
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/** Which side of a line (first point to last) a point is on, by the nearest piece: { side: 'L'|'R', d } or null beyond max. */
export function sideOf(c, p, max = 60) {
  const q = xy(p);
  let best = null;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)), d = Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
    if (!best || d < best.d) best = { d, cross: dx * (q[1] - a[1]) - dy * (q[0] - a[0]) };
  }
  return best && best.d <= max && best.cross ? { side: best.cross > 0 ? 'L' : 'R', d: best.d } : null;
}
export function inRing(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function midpoint(c) {
  let half = lineLength(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const d = dist(c[i - 1], c[i]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t]; }
    half -= d;
  }
  return c[c.length - 1];
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r6p = ([lo, la]) => [r6(lo), r6(la)];
export function simplify(c, tol = 0.25) {
  if (c.length <= 2) return c.map(r6p);
  const keep = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const a = xy(keep[keep.length - 1]), b = xy(c[i]), z = xy(c[i + 1]), dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy);
    if (!l || Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l > tol) keep.push(c[i]);
  }
  keep.push(c[c.length - 1]);
  return keep.map(r6p);
}

// ---------- names -----------------------------------------------------------------------------------------------------------

// A street in one form, for matching the tickets' and the address data's spellings ("William AVE", "Garwood Av") to the
// blocks' ("William Ave", "Garwood Ave"): capitals, no periods, no street type or direction.
const TYPE_WORDS = /\b(AVE|AV|AVENUE|ST|STREET|RD|ROAD|BLVD|BOULEVARD|DR|DRIVE|CRES|CRESCENT|PL|PLACE|BAY|CRT|COURT|CT|WAY|WY|HWY|HIGHWAY|LANE|LN|PKY|PKWY|PARKWAY|RTE|ROUTE|TER|TERRACE|CIR|CIRCLE|GATE|GT|TR|TRAIL|SQ|SQUARE|COVE|CV|ROW|PT|POINT|PATH|CLOSE|GROVE|GRV|FWY|FREEWAY|LOOP|MEWS|WALK|CRK|LINK|RIDGE|BEND|HTS|HEIGHTS)\b/g;
export const nameKey = (s) => String(s || '').toUpperCase().replace(/[.'’]/g, '').replace(TYPE_WORDS, ' ')
  .replace(/\b(N|S|E|W|NORTH|SOUTH|EAST|WEST)\b/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- inputs ----------------------------------------------------------------------------------------------------------

async function getJSON(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'CURB city build (curb.guide)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
async function soda(id, params = {}) {
  const out = [], PAGE = 50000;
  for (let off = 0; ; off += PAGE) {
    const q = new URLSearchParams({ $limit: String(PAGE), $offset: String(off), $order: ':id', ...params });
    const page = await getJSON(`${SODA}${id}.json?${q}`);
    out.push(...page);
    log(`  ${id}: ${out.length} rows`);
    if (page.length < PAGE) return out;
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
const fetchedOn = (name) => new Date(fs.statSync(CACHE + name).mtimeMs).toISOString().slice(0, 10);
const expect = (rows, fields, what) => {
  const r = rows.find((x) => fields.every((f) => f in x));
  if (!r) throw new Error(`${what}: no row with ${fields.join(', ')}: the City's data changed shape`);
};
// The winter ban tickets read for the check (since the 2021-22 winter; P69 is the annual winter route ban, P68 the extended,
// P39 and P65 their names before November 2022, P37 the residential ban)
export const TICKETS = { route: ['P69Annual Winter Route', 'P39Snow Route'], extended: ['P68Extended Winter Route', 'P65Extended Snow Route'],
  residential: ['P37RPB', 'P37RPB Zone', 'P37-RPB Zone', 'MP37-RPB Zone'] };

// ---------- the build -------------------------------------------------------------------------------------------------------

/** Each block's address data: { p3, zone, n: [lo, hi], sides: { L: [even, odd], R: [even, odd] }, cityL: agree/total, from, to }.
 *  The block is residential when most of its addresses are P3; its zone is their most common letter. */
export function blockAddresses(rows, lineOf) {
  const acc = new Map();
  for (const r of rows) {
    const id = r.block_id != null ? String(r.block_id) : null;
    if (!id) continue;
    let a = acc.get(id);
    if (!a) acc.set(id, a = { n: 0, p3: 0, zones: {}, lo: Infinity, hi: -Infinity, L: [0, 0], R: [0, 0], agree: 0, sided: 0, ft: {} });
    a.n++;
    if (r.priority === 'P3') a.p3++;
    if (r.plow_zone) a.zones[r.plow_zone] = (a.zones[r.plow_zone] || 0) + 1;
    if (r.from_st || r.to_st) { const k = `${r.from_st || ''}|${r.to_st || ''}`; a.ft[k] = (a.ft[k] || 0) + 1; }
    const num = Math.round(Number(r.address_number)), c = lineOf(id), p = r.location && r.location.coordinates;
    if (!(num > 0) || !c || !p) continue;
    a.lo = Math.min(a.lo, num); a.hi = Math.max(a.hi, num);
    const s = sideOf(c, p);
    if (!s) continue;
    a[s.side][num % 2]++;
    if (r.street_side === 'Left' || r.street_side === 'Right') { a.sided++; if ((r.street_side === 'Left') === (s.side === 'L')) a.agree++; }
  }
  const out = new Map();
  for (const [id, a] of acc) {
    const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1])[0];
    const z = top(a.zones), ft = top(a.ft);
    const oddL = a.L[1] / ((a.L[0] + a.L[1]) || 1), oddR = a.R[1] / ((a.R[0] + a.R[1]) || 1), nL = a.L[0] + a.L[1], nR = a.R[0] + a.R[1];
    let o = null;
    if (nL && nR) { if (oddL >= 0.8 && oddR <= 0.2) o = 'L'; else if (oddR >= 0.8 && oddL <= 0.2) o = 'R'; }
    else if (nL) o = oddL >= 0.8 ? 'L' : oddL <= 0.2 ? 'R' : null;
    else if (nR) o = oddR >= 0.8 ? 'R' : oddR <= 0.2 ? 'L' : null;
    out.set(id, { p3: a.p3 * 2 > a.n, zone: z ? z[0] : null, ...(a.lo <= a.hi ? { nums: [a.lo, a.hi] } : {}), o,
      clean: nL && nR ? (a.L[0] === 0 || a.L[1] === 0) && (a.R[0] === 0 || a.R[1] === 0) : null, agree: a.agree, sided: a.sided,
      cross: ft ? ft[0].split('|').filter(Boolean) : [] });
  }
  return out;
}

/** Cross streets from the blocks' ends: the other streets whose blocks end within 3 m. */
export function crossFromEnds(blocks) {
  const G = 3, at = new Map(), key = (p) => { const q = xy(p); return Math.round(q[0] / G) + ',' + Math.round(q[1] / G); };
  for (const b of blocks) for (const p of [b.c[0], b.c[b.c.length - 1]]) { const k = key(p); let l = at.get(k); if (!l) at.set(k, l = []); l.push(b); }
  return (b, end) => {
    const here = at.get(key(end ? b.c[b.c.length - 1] : b.c[0])) || [];
    const other = here.filter((x) => x !== b && nameKey(x.name) !== nameKey(b.name)).map((x) => x.name);
    return other.sort()[0] || null;
  };
}

/** Last winters' tickets on the map: each ticket with a point placed on the nearest block of its street within 30 m. */
export function placeTickets(tickets, blocks) {
  const G = 60, grid = new Map();
  for (const b of blocks) {
    const p = b.c.map(xy), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (let x = Math.floor((Math.min(...xs) - 30) / G); x <= Math.floor((Math.max(...xs) + 30) / G); x++)
      for (let y = Math.floor((Math.min(...ys) - 30) / G); y <= Math.floor((Math.max(...ys) + 30) / G); y++) {
        const k = x + ',' + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b);
      }
  }
  const out = [];
  for (const t of tickets) {
    const p = t.point && t.point.coordinates;
    if (!p) { out.push({ t, b: null }); continue; }
    const q = xy(p), k = nameKey(t.street);
    let best = null;
    for (const b of grid.get(Math.floor(q[0] / G) + ',' + Math.floor(q[1] / G)) || []) {
      if (b.key !== k) continue;
      const s = sideOf(b.c, p, 30);
      if (s && (!best || s.d < best.d)) best = { d: s.d, b };
    }
    out.push({ t, b: best ? best.b : null });
  }
  return out;
}

/** The season's nights, in two lists of under 96 (a saved alert keeps 96 dates a rule): { win1, win2 }. */
export function winterDates(from = WINTER.from, to = WINTER.to) {
  const all = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
  const n = Math.ceil(all.length / 95), size = Math.ceil(all.length / n), out = {};
  for (let i = 0; i < n; i++) out['win' + (i + 1)] = all.slice(i * size, (i + 1) * size);
  return out;
}
export const winterRules = (lists = Object.keys(winterDates())) => lists.map((k) => [-1, WINTER.start, WINTER.end, 0, 0, WINTER_FLAGS, k]);

// city.json's words: what a resident reads on the page (the welcome card, the line under a sheet's schedule, the data notes)
export const WORDS = {
  what: 'winter parking',
  tagline: 'winter routes and residential parking bans',
  alerts: 'Alerts run on Winnipeg time: a winter route gets one alert when the City turns its winter route parking ban on.',
  rule: 'No parking on winter routes from 2 to 7 AM every night while the City\'s winter route parking ban is on, usually from December to March. During a residential parking ban, each snow zone\'s streets close for one 12 hour shift, and the winter route ban is suspended.',
  afterpass: 'Winter route ban: a $100 ticket, $75 if paid early, and the car can be towed. Residential ban: a $200 ticket, $150 if paid early.',
  dataNotes: 'Winter routes are the City\'s arterial and collector streets from its block segments open data: the City says all of its main (P1) streets and many of its collector (P2) streets are winter routes, so a collector shown here may not be signed. Residential streets show their snow zone\'s shift when the City schedules a residential ban, from its Plow Zone Schedule.',
};

export async function run() {
  const atArg = process.argv.includes('--at') ? process.argv[process.argv.indexOf('--at') + 1] : null;
  const at = atArg || localNow();
  const today = new Date().toISOString().slice(0, 10);
  log(`inputs (cached in private/cache/winnipeg/; --refresh fetches again); as of ${at} Winnipeg time`);
  const banRows = await cached(INPUTS.bans.file, () => soda(INPUTS.bans.id));
  expect(banRows, ['description', 'ban_start'], INPUTS.bans.what);
  const schedule = await cached(INPUTS.schedule.file, () => soda(INPUTS.schedule.id));
  expect(schedule, ['snow_ban_id', 'shift_start', 'shift_end', 'plow_zone'], INPUTS.schedule.what);
  const blockRows = await cached(INPUTS.blocks.file, () => soda(INPUTS.blocks.id, { $select: INPUTS.blocks.select }));
  expect(blockRows, ['block_id', 'street_name', 'street_class', 'location'], INPUTS.blocks.what);
  const addrRows = await cached(INPUTS.addresses.file, () => soda(INPUTS.addresses.id, { $select: INPUTS.addresses.select }));
  expect(addrRows, ['block_id', 'priority', 'plow_zone', 'location'], INPUTS.addresses.what);
  const hoodRows = await cached(INPUTS.hoods.file, () => soda(INPUTS.hoods.id, { $select: INPUTS.hoods.select }));
  const tickets = await cached(INPUTS.tickets.file, () => soda(INPUTS.tickets.id, { $select: 'issue_date,violation,street,point',
    $where: `violation in (${Object.values(TICKETS).flat().map((v) => `'${v}'`).join(',')}) and issue_date > '2021-10-01'` }));
  const statusHtml = await cached('status-include.json', async () => (await fetch(STATUS_INCLUDE, { headers: { 'User-Agent': 'Mozilla/5.0 (CURB city build; curb.guide)' } })).text());

  // ---- the bans and the switch ----
  const bans = banRows.map(readBan).sort((a, b) => a.start.localeCompare(b.start));
  const sw = switchFromBans(bans, at);

  // ---- the blocks and what each is ----
  const blocks = [], skipped = { noLine: 0, otherClass: {}, localNotResidential: 0, residentialNoZone: 0, bridgesAndBrt: 0 };
  for (const r of blockRows) {
    const g = r.location, c = g && g.type === 'LineString' ? g.coordinates : null;
    if (!c || c.length < 2 || !r.block_id) { skipped.noLine++; continue; }
    blocks.push({ id: String(r.block_id), name: String(r.street_name || '').trim(), key: nameKey(r.street_name), cls: r.street_class || '', qual: r.street_qualifier,
      type2: r.street_type_secondary || '', c });
  }
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const addr = blockAddresses(addrRows, (id) => (byId.get(id) || {}).c);
  const route = [], residential = [];
  for (const b of blocks) {
    const a = addr.get(b.id);
    if (b.type2 === 'BRT' || b.type2 === 'Bridge' || b.type2 === 'Overpass' || b.type2 === 'Railway Crossing') { if (!(a && a.p3)) { skipped.bridgesAndBrt++; continue; } }
    if (a && a.p3) { if (a.zone) residential.push(b); else skipped.residentialNoZone++; continue; }
    if (ROUTE_CLASSES.has(b.cls)) route.push(b);
    else if (b.cls === 'Local') skipped.localNotResidential++;
    else skipped.otherClass[b.cls || '(none)'] = (skipped.otherClass[b.cls || '(none)'] || 0) + 1;
  }

  // ---- the dated bans on or ahead: their rules ----
  const dated = new Map();   // block id → rules
  const add = (id, rules) => { if (!rules.length) return; let l = dated.get(id); if (!l) dated.set(id, l = []); l.push(...rules); };
  for (const b of sw.extended) for (const x of route) add(x.id, extendedRules(b));
  const shifts = {};
  for (const b of sw.residential) {
    const z = zoneRules(schedule, b.id);
    shifts[b.id] = Object.fromEntries([...z].map(([k, v]) => [k, v.map((r) => `${r[6][0]} ${r[1]} to ${r[2]}`)]));
    for (const x of residential) add(x.id, z.get(addr.get(x.id).zone) || []);
  }

  // ---- segments.json ----
  const hoods = [];
  for (const r of hoodRows) {
    const g = r.location, polys = !g ? [] : g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
    for (const poly of polys) hoods.push({ name: String(r.name || '').trim(), ring: poly[0] });
  }
  const hoodOf = (c) => { const m = midpoint(c); const h = hoods.find((x) => inRing(x.ring, m)); return h ? h.name : null; };
  const crossAt = crossFromEnds(blocks);
  const lists = Object.keys(winterDates());
  const write = (b, rules) => {
    const a = addr.get(b.id), h = hoodOf(b.c);
    const cross = a && a.cross.length === 2 ? a.cross : [crossAt(b, 0), crossAt(b, 1)].filter(Boolean);
    return { c: b.id, s: b.name, l: [...new Set(cross)].join(' - '), ...(h ? { h } : {}), ...(a && a.nums ? { n: a.nums } : {}), ...(a && a.o ? { o: a.o } : {}),
      g: simplify(b.c), d: ['L', 'R'].map((sd) => [sd, compass(b.c, sd), rules]) };
  };
  const out = [];
  for (const b of route) out.push(write(b, [...winterRules(lists), ...(dated.get(b.id) || [])]));
  let residentialOnMap = 0;
  for (const b of residential) { const r = dated.get(b.id); if (r) { out.push(write(b, r)); residentialOnMap++; } }
  out.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c, 'en', { numeric: true }));

  // ---- the cross checks: last winters' tickets ----
  const routeIds = new Set(route.map((b) => b.id)), resIds = new Set(residential.map((b) => b.id));
  const kind = (v) => Object.keys(TICKETS).find((k) => TICKETS[k].includes(v));
  const placed = placeTickets(tickets, [...route, ...residential, ...blocks.filter((b) => !routeIds.has(b.id) && !resIds.has(b.id))]);
  const season = (d) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 7 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`; };
  const annualOn = (d) => bans.some((b) => b.type === 'annual' && d >= b.start.slice(0, 10) && (!b.end || d <= b.end.slice(0, 10)));
  const resOn = (d) => bans.find((b) => b.type === 'residential' && d >= b.start.slice(0, 10) && d <= (b.end || b.start).slice(0, 10));
  const chk = { route: {}, extended: {}, residential: {} };
  const routeTicketBlocks = new Set();
  for (const { t, b } of placed) {
    const k = kind(t.violation), d = String(t.issue_date).slice(0, 10), s = season(d);
    const r = (chk[k][s] = chk[k][s] || { tickets: 0, withPoint: 0, placed: 0, onRoute: 0, onResidential: 0, elsewhere: 0, inBanDates: 0, zoneShiftDate: 0 });
    r.tickets++;
    if (t.point) r.withPoint++;
    if (k === 'route' && annualOn(d)) r.inBanDates++;
    if (!b) continue;
    r.placed++;
    if (routeIds.has(b.id)) { r.onRoute++; if (k === 'route') routeTicketBlocks.add(b.id); }
    else if (resIds.has(b.id)) r.onResidential++;
    else r.elsewhere++;
    if (k === 'residential' && resIds.has(b.id)) {
      // the ticket's date is a day of its block's zone shift in the ban on that date (a night shift spans two dates)
      const ban = resOn(d), z = addr.get(b.id).zone;
      const zr = ban ? zoneRules(schedule, ban.id).get(z) || [] : [];
      if (zr.some((x) => { const s0 = x[6][0]; const s1 = x[1] > x[2] ? new Date(Date.parse(s0 + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10) : s0; return d === s0 || d === s1; })) r.zoneShiftDate++;
    }
  }
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  for (const k of Object.keys(chk)) for (const r of Object.values(chk[k])) { r.onRoutePct = pct(r.onRoute, r.placed); r.onResidentialPct = pct(r.onResidential, r.placed); }
  const byClass = {};
  for (const b of route) { const c = (byClass[b.cls] = byClass[b.cls] || { blocks: 0, withRouteTickets: 0 }); c.blocks++; if (routeTicketBlocks.has(b.id)) c.withRouteTickets++; }
  const zones = {};
  for (const b of residential) { const z = addr.get(b.id).zone; zones[z] = (zones[z] || 0) + 1; }
  const agree = [...addr.values()].reduce((s, a) => [s[0] + a.agree, s[1] + a.sided], [0, 0]);
  const cleanBoth = [...addr.values()].filter((a) => a.clean === true).length, mixedBoth = [...addr.values()].filter((a) => a.clean === false).length;

  // ---- report ----
  const sideCount = out.reduce((n, b) => n + b.d.length, 0);
  const dates = winterDates();
  const sources = [
    { name: INPUTS.bans.what, url: INPUTS.bans.page, license: LICENCE, fetched: fetchedOn(INPUTS.bans.file) },
    { name: INPUTS.schedule.what, url: INPUTS.schedule.page, license: LICENCE, fetched: fetchedOn(INPUTS.schedule.file) },
    { name: INPUTS.blocks.what, url: INPUTS.blocks.page, license: LICENCE, fetched: fetchedOn(INPUTS.blocks.file) },
    { name: INPUTS.addresses.what + ' (each block\'s priority, snow zone and house numbers)', url: INPUTS.addresses.page, license: LICENCE, fetched: fetchedOn(INPUTS.addresses.file) },
    { name: INPUTS.hoods.what, url: INPUTS.hoods.page, license: LICENCE, fetched: fetchedOn(INPUTS.hoods.file) },
    { name: 'Parking Contravention (the cross check in report.json)', url: INPUTS.tickets.page, license: LICENCE, fetched: fetchedOn(INPUTS.tickets.file) },
    { name: 'Winter parking bans (the rules)', url: BANS_PAGE, license: 'City page', fetched: today },
    { name: 'Winter parking ban ticket fines', url: FINES_PAGE, license: 'City page', fetched: today },
    { name: 'Street priorities and definitions (P1, P2, P3)', url: PRIORITIES_PDF, license: 'City page', fetched: today },
  ];
  const report = {
    generated: new Date().toISOString(), asOf: at,
    winterRoutes: {
      rule: 'Annual winter route parking ban: no parking on designated winter routes ("WINTER ROUTE" or "SNOW ROUTE" signs) from 2 to 7 AM daily, from the start the City announces seven days ahead (any time from November 1 to the end of April) until it lifts it in spring; suspended while a residential parking ban is on. Extended: from midnight instead, on the nights the City says. Both sides. $100 ($75 early), tow. Switch: data/winnipeg/winter.json.',
      season: `${WINTER.from} to ${WINTER.to} (the mornings the switch can turn on; ${lists.length} lists, ${lists.map((k) => dates[k].length).join(' and ')} dates)`,
      howMapped: 'Every LRS block of class Arterial or Collector that the address data does not mark P3 (residential), both sides. The City: "P1 streets are designated winter routes", "Many P2 streets are designated winter routes". Bridges, overpasses, railway crossings and BRT segments left out.',
      blocks: route.length, byClass,
      note: 'withRouteTickets: blocks with an annual winter route ticket (P69 or P39) since the 2021-22 winter. A collector without one may not be signed as a winter route (the City publishes no list of winter routes).',
    },
    residential: {
      rule: 'Residential parking ban (Know Your Zone): every residential street has a snow zone letter; when the City calls a ban, each zone\'s streets close for one 12 hour shift (7 AM to 7 PM or 7 PM to 7 AM) on the schedule it publishes. Both sides. $200 ($150 early).',
      howMapped: 'Blocks whose addresses the City marks P3, with their most common snow zone letter. Their shifts are written as rules on listed dates for a ban that is on or upcoming when the build runs; otherwise they are not on the map.',
      blocks: residential.length, onTheMap: residentialOnMap, byZone: Object.fromEntries(Object.entries(zones).sort()), shiftsWritten: shifts,
    },
    switch: { asOf: at, ...sw, note: 'What data/winnipeg/winter.json should say now, from the bans file alone (switchFromBans).' },
    bans: { rows: bans.length, byType: bans.reduce((o, b) => ({ ...o, [b.type]: (o[b.type] || 0) + 1 }), {}), annual: bans.filter((b) => b.type === 'annual').map((b) => `${b.start} to ${b.end || 'open'}`),
      last: bans.slice(-4) },
    status: { page: STATUS_INCLUDE, fetched: fetchedOn('status-include.json'), ...statusInclude(statusHtml) },
    houseNumbers: { blocksWithNumbers: out.filter((b) => b.n).length, oddSideKnown: out.filter((b) => b.o).length, bothSidesClean: cleanBoth, bothSidesMixed: mixedBoth,
      cityStreetSideAgrees: pct(agree[0], agree[1]), note: 'From the address level snow data: each address placed beside its block (the City\'s street_side Left/Right agrees with the side the map draws, cityStreetSideAgrees %).' },
    tickets: { note: 'Parking Contravention since October 2021, date only (no time) since 2022. Placed on the nearest block of the ticket\'s street within 30 m of its point. inBanDates: dated within an annual ban. zoneShiftDate: a residential ticket dated on its block\'s zone shift.', ...chk },
    leftOut: skipped,
    output: { blocks: out.length, blockSides: sideCount },
  };

  // ---- write ----
  const body = JSON.stringify({
    _meta: { city: 'winnipeg', time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: LRS block_id, s: street, l: cross streets, h: neighbourhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: block line [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rule = [-1, 2, 7, 0, 0, ${WINTER_FLAGS}, "win1"|"win2"] for a winter route (2 to 7 AM on the dates of that list in \`dates\`, applied only while data/winnipeg/winter.json says the annual ban is on), `
        + `or [-1, from, to, 0, 0, ${DATED_FLAGS}, [dates]] for a dated ban (an extended ban's nights, a residential zone's shift); `
        + 'flags 1 = holidays too, 2 = towable, 4 = applies only while the switch is on, 8 = both sides close, 32 = a no parking rule, not a sweep' },
    dates,
    b: out });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', body);
  report.output.bytes = body.length;
  report.output.gzipBytes = zlib.gzipSync(body).length;
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  let w = 180, so = 90, e = -180, n = -90;
  for (const b of blocks) for (const [lo, la] of b.c) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS,
    holidaysSource: HOLIDAYS_URL, holidayRule: 'all',
    // the winter route ban's ticket: $100, $75 if paid early, "may be towed"; the residential ban's is $200 ($150)
    fine: '$100', tow: 'sometimes', fineSource: FINES_PAGE,
    agency: 'City of Winnipeg Public Works', scheduleUrl: BANS_PAGE, portal: 'https://data.winnipeg.ca/',
    credit: `Contains information licensed under the ${LICENCE}.`, creditUrl: LICENCE_URL,
    // the ban's own words on the page and in the push (lib/winter-ui.js DECL / DEND / DWHILE), not Toronto's
    winter: { from: WINTER.from, to: WINTER.to, start: WINTER.start, end: WINTER.end, declared: true,
      name: 'Winter Route Parking Ban', ends: 'the parking ban', while: 'a winter route parking ban is on' },
    words: WORDS, sources }, null, 1) + '\n');
  // The switch (data/winnipeg/winter.json): written once, then only by scripts/cities/winter.mjs
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'waiting' }, null, 1) + '\n');
  log(`winter routes: ${route.length} blocks (${JSON.stringify(byClass)}); residential: ${residential.length} blocks in ${Object.keys(zones).length} zones, ${residentialOnMap} on the map (dated bans on or ahead: ${sw.residential.length} residential, ${sw.extended.length} extended)`);
  log(`switch now: ${sw.state}${sw.from ? ' from ' + sw.from : ''}; status box: ${report.status.text}`);
  log(`wrote ${out.length} blocks, ${sideCount} sides; segments.json ${Math.round(body.length / 1024)} KB (${Math.round(report.output.gzipBytes / 1024)} KB gzip)`);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
