#!/usr/bin/env node
// Minneapolis, Minnesota for CURB (built 2026-12-15, by docs/multi-city/city-build.md). Writes data/minneapolis/ from the City
// of Minneapolis's open data (its ArcGIS organization, the layers behind opendata.minneapolismn.gov). On every layer read here
// "the City of Minneapolis has waived all copyright and related or neighboring rights to Open Data" (CC0 1.0):
//
//   1. Snow_Emergency_Routes: 21,644 curb side polygons, each with DAY1, DAY2 and DAY3: 1 where parking is allowed on that day
//      of a snow emergency, 0 where it is not (checked: the DAY1 0 sides are the Public Works centerline's snow emergency
//      routes). Its WINTERRULES field is the winter parking restriction, a different rule: not read.
//   2. MPLS_Centerline: every street segment, its id (GBSID, the block id), name, cross streets and address ranges.
//   3. Minneapolis_Neighborhoods: a block's neighborhood.
//   4. EAS_Addresses: address points (house number and street only), to check which side is odd and which even.
//   Checks, report.json only: PW_Street_Centerline's SNOW_EMERGENCY_ROUTE flag, the parkways map's two layers (no license
//   stated: read for the check only), and the City's snow emergency tags (tickets) of recent emergencies, by day and place
//   only (one layer's schema also lists names, plates and birth dates: never requested).
//
// The rule (City Code 478.1000; the City's snow emergency pages): once the City declares a snow emergency, Day 1 from 9 PM
// that day to 8 AM, no parking on either side of snow emergency routes; Day 2, 8 AM to 8 PM the next day, no parking on the
// even side of the other streets and on either side of parkways; Day 3, 8 AM to 8 PM the day after, the odd side. "Or until
// the street is fully plowed." A side's rules name their day (rule[9], DAY_AT, after 0 for the rate and the season's days at
// rule[7] and rule[8]); they apply only on the day of the declaration that
// winter.json names (lib/city.js, city.json winter.sequence): the City's declaration is CURB's switch, flipped by
// scripts/cities/winter-switch.mjs minneapolis from the banner the City puts on every page of its site (snowNotices below).
//
// Run: node scripts/cities/minneapolis.mjs [--refresh]   (Node 18+; inputs cached in private/cache/minneapolis/, about 80 MB)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/minneapolis/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/minneapolis/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[minneapolis]', ...a);

export const ORG = 'https://services.arcgis.com/afSMGVsC7QlRK1kZ/arcgis/rest/services/';
const ITEM = (id) => `https://www.arcgis.com/home/item.html?id=${id}`;
export const LICENSE = 'CC0 1.0: "To the extent possible under law, City of Minneapolis has waived all copyright and related or neighboring rights to Open Data" (each layer\'s Access and Use Constraints)';
export const LICENSE_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
export const INPUTS = {
  routes: { layer: 'Snow_Emergency_Routes/FeatureServer/0', item: '9a1e00d0a52d4e8db2a0b85ad3495fd6', file: 'snow-emergency-routes.json',
    fields: 'OBJECTID,DAY1,DAY2,DAY3', what: 'Snow_Emergency_Routes (Public Works, refreshed weekly)' },
  centerline: { layer: 'MPLS_Centerline/FeatureServer/0', item: 'e68d01d782c04d88876bbd51e1c40702', file: 'centerline.json',
    fields: 'OBJECTID,GBSID,STREETALL,F_CLASS,L_F_ADD,L_T_ADD,R_F_ADD,R_T_ADD,CITYLEFT,CITYRIGT,F_XSTREET_1,T_XSTREET_1', what: 'MPLS_Centerline (Street Centerlines for the City of Minneapolis)' },
  neighborhoods: { layer: 'Minneapolis_Neighborhoods/FeatureServer/0', item: 'ea0561bb00a94ba8b286a736464ee326', file: 'neighborhoods.json',
    fields: 'OBJECTID,BDNAME', what: 'Minneapolis_Neighborhoods (official neighborhood boundaries)' },
  addresses: { layer: 'EAS_Addresses/FeatureServer/0', item: 'da0d8e48df10478bb2160977f988a113', file: 'addresses.json', order: 'OBJECTID_1', page: 16000,
    fields: 'OBJECTID_1,AddrNum,StreetName,StreetType,PostDir,IsAlias,StatusCode', what: 'EAS_Addresses (address points: house number and street only)' },
  pw: { layer: 'PW_Street_Centerline/FeatureServer/0', item: 'ec28f7083c9346bf8a9fe44f8546c055', file: 'pw-centerline.json', page: 1000,
    fields: 'OBJECTID,GBSID,SNOW_EMERGENCY_ROUTE,STREET_TYPE', what: 'PW_Street_Centerline (its SNOW_EMERGENCY_ROUTE flag, for the check)' },
};
// The parkways map (getting-around/snow/snow-emergencies/snow-parking-rules/parkways-map): no license stated, read for the check
export const PARKWAYS = { item: '680d8e0b790f4be689a7bb605be1d497', layers: { 1: 'Snow_Emergency_Parkways_in_Minneapolis/FeatureServer/0', 2: 'Snow_Emergency_Parkways_in_Minneapolis/FeatureServer/1' } };
// The City's snow emergency tags (tickets), one layer per emergency with each tag's day and place: the check. Only `Day` and the
// point are requested (outFields), never anything else.
export const TAGS = [
  ['Jefferson', '2025-12-28', 'Snow_Emergency_Jefferson_Tags_2025/FeatureServer/0'],
  ['Glenwood', '2025-12-10', 'Snow_Emergency_Glenwood_Tags_2025/FeatureServer/3'],
  ['Bridge', '2025-11-30', 'Snow_Emergency_Bridge_Tags_2025/FeatureServer/0'],
  ['Omega', '2025-02-08', 'Snow_Emergency_Omega_Tags/FeatureServer/0'],
  ['Howard', '2024', 'Snow_Emergency_Howard_Tags_2024/FeatureServer/0'],
];
export const RULES_PAGE = 'https://www.minneapolismn.gov/getting-around/snow/snow-emergencies/snow-parking-rules/';
export const NOTICES = 'https://www.minneapolismn.gov/media/minneapolismngov/site-assets/javascript/site-wide-notices/emergency-en.json';
export const IMPOUND_PAGE = 'https://www.minneapolismn.gov/getting-around/parking-driving/impound-lot/';

// ---------- the rule (checked 2026-12-15; sources in city.json and docs/multi-city/minneapolis.md) -----------------------------

// A snow emergency's three days, each a window from the declaration's date (winter.json `from`): day k on the date from + k - 1.
// Their words, for the page's Day counter (lib/winter-ui.js) and the pushes (lib/notify-core.js): what closes, the sides it
// names, and what "move off" names.
// what = the plate's "No parking on <what>" (hi in yellow), side = the key's and a one-sided side's name, short = "Day 3 tomorrow:
// <short>", off = "move off <off>"
export const SEQUENCE = [
  { from: 21, to: 8, what: 'snow emergency routes', hi: 'snow emergency routes', side: 'Snow route', short: 'snow emergency routes', off: 'snow emergency routes' },
  { from: 8, to: 20, what: 'the even side of non-route streets', hi: 'even side', side: 'Even side', short: 'the even side', off: 'the even side' },
  { from: 8, to: 20, what: 'the odd side of non-route streets', hi: 'odd side', side: 'Odd side', short: 'the odd side', off: 'the odd side' },
];
// The season the switch can turn the days on in (the City has declared from late November to mid-March: its tags layers'
// emergencies), as two lists of dates under the 96 a saved alert keeps (api/_spot.js MAX_DATES): every date a day's window may
// start on, through two days past the last declaration date (Day 3 of an emergency declared April 30).
export const SEASON = { from: '2026-11-01', to: '2027-04-30', split: '2027-01-31' };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays (a snow emergency has no holiday exception: Dec 24, 2020), 2 = towable,
// 4 = applies only while the switch is on (the City's declaration), 8 = closes both sides (snow emergency routes, parkways)
export const FLAGS = 7, BOTH = 8;

export const CITY = { id: 'minneapolis', name: 'Minneapolis', region: 'Minnesota', tz: 'America/Chicago',
  center: [44.9590, -93.2765], zoom: 15 };   // Whittier and Lyndale: snow routes, even and odd sides, parkways nearby

// ---------- the data's words ------------------------------------------------------------------------------------------------

/** The days a curb side closes, from its polygon's DAY1, DAY2, DAY3 (1 = parking allowed that day, 0 = not): [2] for "0 on Day 2".
 *  Throws on a value other than 0 or 1: the City's data changed shape. */
export function closedDays(p) {
  const out = [];
  for (const k of [1, 2, 3]) {
    const v = p['DAY' + k];
    if (v !== 0 && v !== 1) throw new Error(`Snow_Emergency_Routes: DAY${k} is ${JSON.stringify(v)}, not 0 or 1: the City's data changed shape`);
    if (v === 0) out.push(k);
  }
  return out;
}

const TYPES = { AVE: 'Ave', ST: 'St', PKWY: 'Pkwy', BLVD: 'Blvd', PL: 'Pl', RD: 'Rd', DR: 'Dr', LN: 'Ln', HWY: 'Hwy', TERR: 'Ter', TER: 'Ter',
  CT: 'Ct', CIR: 'Cir', WAY: 'Way', CV: 'Cv', TRL: 'Trl', ALY: 'Aly', SQ: 'Sq', XING: 'Xing' };
const DIRS = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW']);
const LOWER = new Set(['OF', 'THE', 'AND']);
/** A centerline street as people write it: "41ST AVE S" → "41st Ave S", "EAST MINNEHAHA PKWY" → "East Minnehaha Pkwy",
 *  "7 1/2 ST S" → "7 1/2 St S", "THE MALL" → "The Mall", "MCKINLEY ST NE" → "McKinley St NE". '' unnamed. */
export function streetName(s) {
  const w = String(s || '').trim().toUpperCase().split(/\s+/).filter(Boolean);
  return w.map((x, i) => {
    if (/^\d+(ST|ND|RD|TH)$/.test(x)) return x.replace(/(ST|ND|RD|TH)$/, (m) => m.toLowerCase());
    if (/^\d/.test(x)) return x;
    if (i > 0 && DIRS.has(x)) return x;
    if (i > 0 && TYPES[x]) return TYPES[x];
    if (i > 0 && LOWER.has(x)) return x.toLowerCase();
    const t = x.charAt(0) + x.slice(1).toLowerCase();
    return t.replace(/^Mc([a-z])/, (m, c) => 'Mc' + c.toUpperCase()).replace(/-([a-z])/g, (m, c) => '-' + c.toUpperCase());
  }).join(' ');
}
/** The key a street is matched on, the centerline's and the address points' alike: "41ST AVE S". */
export const streetKey = (...parts) => parts.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
/** A neighborhood's name as people write it: the layer's "Cedar - Isles - Dean" → "Cedar-Isles-Dean", and its two names spelled
 *  with a hyphen there, "Bryn - Mawr" and "Near - North", as the City writes them elsewhere ("Bryn Mawr", "Near North"). */
const HOOD_NAMES = { 'Bryn-Mawr': 'Bryn Mawr', 'Near-North': 'Near North' };
export const placeName = (s) => { const t = String(s || '').trim().replace(/\s+-\s+/g, '-'); return HOOD_NAMES[t] || t; };

// ---------- the City's site-wide notice: the switch's source ---------------------------------------------------------------

const plain = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** The City's snow emergency notices in the banner file every page of minneapolismn.gov reads (NOTICES): the entries with id
 *  "snow-emergency", each { publish, expire (ms, NaN when absent), text, day (1, 2, 3 when the text names a day's rules, 0 when it
 *  says no snow emergency is in effect, null otherwise), declared (it announces one) }. During an emergency the City schedules one
 *  entry per stage, each shown between its publish and expire dates (December 23, 2020: declared, Day 1 from 9 PM, Day 2, Day 2
 *  over, Day 3); outside one, a single entry says "A snow emergency is not currently in effect. Normal parking rules apply."
 *  [] when the file can't be read. */
export function snowNotices(json) {
  let j = json;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch { return []; } }
  const list = j && Array.isArray(j.notices) ? j.notices : [];
  return list.filter((n) => n && n.id === 'snow-emergency' && typeof n.html === 'string').map((n) => {
    const h = n.html.replace(/\\\//g, '/');
    const text = plain((/<p[^>]*>([\s\S]*?)<\/p>/i.exec(h) || /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(h) || [])[1] || h);
    const none = /\b(not currently in effect|currently no snow emergency|no snow emergency (is )?(currently )?in effect)\b/i.test(text);
    const d = /\bday\s*([123])\b/i.exec(text);
    return { publish: Date.parse(n.publishDate), expire: Date.parse(n.expireDate), text, day: none ? 0 : d ? +d[1] : null,
      declared: !none && /\b(has declared|declared a snow emergency|declares? a snow emergency)\b/i.test(text) };
  });
}
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** What the notices say at `now`: { state: 'on', from: 'YYYY-MM-DD' (Day 1's date, Minneapolis's), text } from an emergency's
 *  first entry to its last one's expiry; { state: 'none', text } when the City says none is in effect, or an emergency's entries
 *  have all expired; { state: null, text } when nothing can be read or Day 1's date can't be told. Day 1's date, in order: the
 *  date the entry naming Day 1's rules in effect is published (at 9 PM that day); the date a Day 1 entry that says they "begin"
 *  expires (when they begin); the day the declaration names ("tonight", "tomorrow", "Sunday") from its publish date; Day 2's or
 *  Day 3's entry counted back. */
export function emergencyAt(notices, now = Date.now(), tz = CITY.tz) {
  const ymd = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
  const plus = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const shown = (n) => (!Number.isFinite(n.publish) || n.publish <= now) && (!Number.isFinite(n.expire) || now < n.expire);
  const emerg = notices.filter((n) => n.day > 0 || n.declared);
  const live = notices.filter(shown), text = (live.find((n) => n.day !== 0) || live[0] || notices[0] || {}).text || '';
  if (emerg.length) {
    const first = Math.min(...emerg.map((n) => (Number.isFinite(n.publish) ? n.publish : now)));
    const last = Math.max(...emerg.map((n) => (Number.isFinite(n.expire) ? n.expire : Infinity)));
    if (now >= first && now < last) {
      const has = (n) => Number.isFinite(n.publish);
      const d1on = emerg.find((n) => n.day === 1 && has(n) && /\bin effect\b/i.test(n.text));
      const d1begin = emerg.find((n) => n.day === 1 && Number.isFinite(n.expire) && /\bbegins?\b/i.test(n.text));
      const decl = emerg.find((n) => n.declared && has(n));
      const named = (n) => { const t = n.text.toLowerCase(), base = ymd(n.publish), w = WEEKDAYS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t));
        if (/\btonight\b|\btoday\b/.test(t)) return base;
        if (/\btomorrow\b/.test(t)) return plus(base, 1);
        if (w >= 0) { let d = base; for (let i = 0; i < 7 && new Date(d + 'T12:00:00Z').getUTCDay() !== w; i++) d = plus(d, 1); return d; }
        return null; };
      const d2 = emerg.find((n) => n.day === 2 && has(n)), d3 = emerg.find((n) => n.day === 3 && has(n));
      const from = d1on ? ymd(d1on.publish) : d1begin ? ymd(d1begin.expire) : (decl && named(decl)) || (d2 ? plus(ymd(d2.publish), -1) : d3 ? plus(ymd(d3.publish), -2) : null);
      return { state: from ? 'on' : null, from, text: (live.find((n) => n.day !== 0) || emerg[0]).text };
    }
    if (now >= last) return { state: 'none', text: emerg.sort((a, b) => b.expire - a.expire)[0].text, ended: true };
  }
  const none = live.find((n) => n.day === 0) || (!live.some((n) => n.day !== 0) && notices.find((n) => n.day === 0));
  if (none) return { state: 'none', text: none.text };
  return { state: null, text };
}

// ---------- geometry (local metres around Minneapolis) ----------------------------------------------------------------------

const LAT0 = 44.98, LON0 = -93.27, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lo, la]) => [(lo - LON0) * KX, (la - LAT0) * KY];
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
export const lineLength = (c) => { let l = 0; for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]); return l; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The compass side a curb faces, L or R of the line drawn first point to last. */
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const nx = side === 'L' ? -dy : dy, ny = side === 'L' ? dx : -dx;
  const ang = (Math.atan2(ny, nx) * 180) / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/** Point in polygon (rings in metres, the first the outline, the rest holes). */
export function inPoly(rings, [x, y]) {
  let inside = false;
  for (const ring of rings) {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    if (c) inside = !inside;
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
/** The line with points within `tol` metres of the straight line between their neighbours dropped, coordinates to 6 decimals. */
export function simplify(c, tol = 0.5) {
  if (c.length <= 2) return c.map(([lo, la]) => [r6(lo), r6(la)]);
  const keep = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const a = xy(keep[keep.length - 1]), b = xy(c[i]), z = xy(c[i + 1]), dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy);
    if (!l || Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l > tol) keep.push(c[i]);
  }
  keep.push(c[c.length - 1]);
  return keep.map(([lo, la]) => [r6(lo), r6(la)]);
}

/* ---------- placing the curb side polygons on the centerline ------------------------------------------------------------------
   The polygons sit along each curb, from about the centre of the street to the curb (their middles 2.6 to 6.9 m off the centerline
   for 80% of them). Each segment is sampled every STEP metres between ENDS of its length from each end (clear of the crossing
   streets' polygons); at each sample a point OFFSETS metres to the left and to the right falls in that side's polygon. A side takes
   the days of the polygons its samples fall in when COVER of them fall in one and SHARE of those agree; else it is left out. */
export const STEP = 4, ENDS = 0.12, OFFSETS = [3, 5, 7.5], COVER = 0.4, SHARE = 0.7, CELL = 40;
// Segments with no curb to park at, whatever polygons of a street beside them the samples may meet: the centerline's interstates
// (F_CLASS A10), HOV lanes (A15), greenway and trail links (A53), private and military drives (A60), ramps (A63) and the
// transitway (A64); the freeway stretches of Highways 62 and 77 (A25, like the City's at-grade state highways, kept); and the
// connectors named "<street> TO <street>".
export const NOT_STREETS = new Set(['A10', 'A15', 'A53', 'A60', 'A63', 'A64']);
export const notStreet = (p) => NOT_STREETS.has(String(p.F_CLASS || '')) || /^HIGHWAY (62|77)$|\bTO\b/i.test(String(p.STREETALL || '').trim());

export function polyIndex(features) {
  const polys = [], grid = new Map();
  features.forEach((f) => {
    const g = f.geometry;
    if (!g) return;
    const parts = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const rings of parts) {
      const r = rings.map((ring) => ring.map(xy));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of r[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const id = polys.length;
      polys.push({ rings: r, box: [x0, y0, x1, y1], f });
      for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (let gy = Math.floor(y0 / CELL); gy <= Math.floor(y1 / CELL); gy++) {
        const k = gx + ',' + gy; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(id);
      }
    }
  });
  const at = (p) => {
    const l = grid.get(Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL));
    if (!l) return null;
    for (const id of l) { const q = polys[id]; if (p[0] >= q.box[0] && p[0] <= q.box[2] && p[1] >= q.box[1] && p[1] <= q.box[3] && inPoly(q.rings, p)) return q; }
    return null;
  };
  return { polys, at };
}

/** A segment's two sides against the polygons: { L, R }, each { n (samples), hit (samples in a polygon), days (the agreeing
 *  polygons' closed days, or null), share, polys (their OBJECTIDs) }. */
export function placeSides(line, index) {
  const p = line.map(xy), segs = [];
  let total = 0;
  for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (l > 0) segs.push({ a: p[i - 1], b: p[i], l, at: total }); total += l; }
  const out = {};
  for (const side of ['L', 'R']) out[side] = { n: 0, hit: 0, by: new Map(), polys: new Set() };
  if (!segs.length) return out;
  const from = total * ENDS, to = total * (1 - ENDS), n = Math.max(3, Math.floor((to - from) / STEP) + 1);
  for (let k = 0; k < n; k++) {
    const s = n === 1 ? total / 2 : from + ((to - from) * k) / (n - 1);
    const seg = segs.find((x) => s <= x.at + x.l) || segs[segs.length - 1];
    const t = (s - seg.at) / seg.l, ux = (seg.b[0] - seg.a[0]) / seg.l, uy = (seg.b[1] - seg.a[1]) / seg.l;
    const q = [seg.a[0] + ux * seg.l * t, seg.a[1] + uy * seg.l * t];
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1, o = out[side];
      o.n++;
      let hit = null;
      for (const d of OFFSETS) { hit = index.at([q[0] - uy * d * sg, q[1] + ux * d * sg]); if (hit) break; }
      if (!hit) continue;
      o.hit++;
      const key = closedDays(hit.f.properties).join('');
      o.by.set(key, (o.by.get(key) || 0) + 1);
      o.polys.add(hit.f.properties.OBJECTID);
    }
  }
  for (const side of ['L', 'R']) {
    const o = out[side], top = [...o.by.entries()].sort((a, b) => b[1] - a[1])[0];
    o.share = top ? top[1] / o.hit : 0;
    o.days = top && o.hit / o.n >= COVER && o.share >= SHARE ? top[0].split('').map(Number) : null;
    o.mixed = o.by.size > 1;
    o.polys = [...o.polys];
    delete o.by;
  }
  return out;
}

// ---------- fetching ------------------------------------------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJSON(url) {
  let err;
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120000), headers: { 'user-agent': 'CURB city build (curb.guide)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j && j.error) throw new Error(JSON.stringify(j.error).slice(0, 200));
      return j;
    } catch (e) { err = e; log(`retry ${i + 1}: ${String((e && e.message) || e).slice(0, 120)}`); await sleep(2000 * (i + 1)); }
  }
  throw new Error(`${url}: ${err && err.message}`);
}
const cached = (file) => (!REFRESH && fs.existsSync(CACHE + file) ? JSON.parse(fs.readFileSync(CACHE + file, 'utf8')) : null);
const keep = (file, data) => { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(CACHE + file, JSON.stringify(data)); return data; };
/** Every feature of a layer (outFields only, WGS84), paged; with the layer's last data edit. Cached. */
async function layer(layer, file, { fields, order = 'OBJECTID', page = 2000, where = '1=1', geometry = true } = {}) {
  const c = cached(file);
  if (c) return c;
  const meta = await getJSON(ORG + layer + '?f=json');
  const feats = [], ord = order || meta.objectIdField || 'OBJECTID';
  for (let off = 0; ; off += page) {
    const q = new URLSearchParams({ where, outFields: fields, returnGeometry: String(geometry), outSR: '4326', orderByFields: ord,
      resultOffset: String(off), resultRecordCount: String(page), f: 'geojson' });
    const j = await getJSON(ORG + layer + '/query?' + q);
    feats.push(...(j.features || []));
    log(`${file}: ${feats.length}`);
    if ((j.features || []).length < page && !(j.properties && j.properties.exceededTransferLimit)) break;
  }
  const edited = meta.editingInfo && meta.editingInfo.dataLastEditDate;
  return keep(file, { fetched: new Date().toISOString(), edited: edited ? new Date(edited).toISOString() : null, features: feats });
}
const input = (k) => layer(INPUTS[k].layer, INPUTS[k].file, INPUTS[k]);

// ---------- the build -----------------------------------------------------------------------------------------------------------

const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daysFrom = (a, b) => { const o = []; for (let d = a; d <= b; d = shift(d, 1)) o.push(d); return o; };
/** The season's two date lists (SEASON): s1 to the day before the split, s2 from it through two days past the last date. */
export function seasonLists(s = SEASON) {
  return { s1: daysFrom(s.from, shift(s.split, -1)), s2: daysFrom(s.split, shift(s.to, 2)) };
}
/** A side's rules: each of its days twice, once per list. flags: FLAGS, and BOTH when the block's other side closes that day too. */
export const DAY_AT = 9;
export const sideRules = (days, both) => days.flatMap((k) => ['s1', 's2'].map((list) =>
  [-1, SEQUENCE[k - 1].from, SEQUENCE[k - 1].to, 0, 0, FLAGS | (both.includes(k) ? BOTH : 0), list, 0, 0, k]));
const odd = (n) => Number.isFinite(n) && n > 0 && n % 2 === 1;
const even = (n) => Number.isFinite(n) && n > 0 && n % 2 === 0;

async function build() {
  const [routes, center, hoods, pw] = await Promise.all([input('routes'), input('centerline'), input('neighborhoods'), input('pw')]);
  log(`inputs: ${routes.features.length} curb side polygons (edited ${routes.edited}), ${center.features.length} centerline segments, ${hoods.features.length} neighborhoods`);
  const index = polyIndex(routes.features);
  const hoodPolys = hoods.features.filter((f) => f.geometry).map((f) => ({ name: placeName(f.properties.BDNAME),
    parts: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((rings) => rings.map((r) => r.map(xy))) }));
  const hoodAt = (pt) => { const q = xy(pt); const h = hoodPolys.find((x) => x.parts.some((rings) => inPoly(rings, q))); return h ? h.name : ''; };

  // the streets meeting each segment end (within about a metre), for a block whose centerline names no cross street there
  const endKey = ([lo, la]) => `${lo.toFixed(5)},${la.toFixed(5)}`, ends = new Map();
  for (const f of center.features) {
    const c = f.geometry && f.geometry.type === 'LineString' ? f.geometry.coordinates : null;
    if (c && c.length > 1) for (const p of [c[0], c[c.length - 1]]) { const k = endKey(p); if (!ends.has(k)) ends.set(k, new Set()); ends.get(k).add(String(f.properties.STREETALL || '')); }
  }
  const crossAt = (p, own) => [...(ends.get(endKey(p)) || [])].filter((n) => n && n !== own && !/\bTO\b/.test(n)).sort()[0] || '';
  const ids = new Map(), blocks = [], skipped = { noPolygon: 0, mixed: [], notStreet: 0, oneSideOnly: 0 }, placed = new Set();
  const combos = {}, parity = { agree: 0, disagree: 0, unknown: 0, examples: [] };
  for (const f of center.features) {
    const pr = f.properties, g = f.geometry;
    if (!g || g.type !== 'LineString' || g.coordinates.length < 2) continue;
    if (notStreet(pr)) { skipped.notStreet++; continue; }
    const c = g.coordinates, sides = placeSides(c, index);
    const got = ['L', 'R'].filter((s) => sides[s].days && sides[s].days.length);
    for (const s of ['L', 'R']) if (!sides[s].days && sides[s].hit) skipped.mixed.push({ gbsid: pr.GBSID, street: pr.STREETALL, side: s, hit: sides[s].hit, n: sides[s].n, share: Math.round(sides[s].share * 100) / 100 });
    if (!got.length) { skipped.noPolygon++; continue; }
    for (const s of got) sides[s].polys.forEach((id) => placed.add(id));
    const base = String(pr.GBSID ?? pr.OBJECTID), n = (ids.get(base) || 0) + 1;
    ids.set(base, n);
    const id = n === 1 ? base : `${base}-${pr.OBJECTID}`;
    const daysOf = (s) => (sides[s].days || []);
    const both = [1, 2, 3].filter((k) => daysOf('L').includes(k) && daysOf('R').includes(k));
    // the odd side: Day 3's (the City's rule: the odd side closes on Day 3) when one side closes Day 2 only and the other Day 3
    // only; else the address ranges'
    const only = (s, k) => daysOf(s).length === 1 && daysOf(s)[0] === k;
    const rangeOdd = odd(pr.L_F_ADD) || odd(pr.L_T_ADD) ? 'L' : odd(pr.R_F_ADD) || odd(pr.R_T_ADD) ? 'R' : null;
    const dayOdd = only('L', 3) && only('R', 2) ? 'L' : only('R', 3) && only('L', 2) ? 'R' : null;
    if (dayOdd) {
      if (!rangeOdd) parity.unknown++;
      else if (rangeOdd === dayOdd) parity.agree++;
      else { parity.disagree++; if (parity.examples.length < 25) parity.examples.push({ gbsid: pr.GBSID, street: pr.STREETALL, from: pr.F_XSTREET_1, to: pr.T_XSTREET_1, L: [pr.L_F_ADD, pr.L_T_ADD], R: [pr.R_F_ADD, pr.R_T_ADD] }); }
    }
    const nums = [pr.L_F_ADD, pr.L_T_ADD, pr.R_F_ADD, pr.R_T_ADD].filter((x) => Number.isFinite(x) && x > 0);
    const b = { c: id, s: streetName(pr.STREETALL) };
    b.l = [pr.F_XSTREET_1 || crossAt(c[0], pr.STREETALL), pr.T_XSTREET_1 || crossAt(c[c.length - 1], pr.STREETALL)].map(streetName).filter(Boolean).join(' - ');
    const h = hoodAt(midpoint(c));
    if (h) b.h = h;
    if (nums.length) b.n = [Math.min(...nums), Math.max(...nums)];
    const o = dayOdd || rangeOdd;
    if (o) b.o = o;
    b.g = simplify(c);
    b.d = got.map((s) => [s, compass(c, s), sideRules(daysOf(s), both)]);
    for (const s of got) combos[daysOf(s).join('+')] = (combos[daysOf(s).join('+')] || 0) + 1;
    if (got.length === 1) skipped.oneSideOnly++;
    blocks.push(b);
  }
  blocks.sort((a, b) => a.s.localeCompare(b.s) || a.c.localeCompare(b.c, undefined, { numeric: true }));
  const unplaced = routes.features.filter((f) => f.geometry && !placed.has(f.properties.OBJECTID));
  log(`${blocks.length} blocks, ${blocks.reduce((n, b) => n + b.d.length, 0)} sides; ${unplaced.length} polygons not on a side`);

  // ---- checks ----
  // the Public Works centerline's SNOW_EMERGENCY_ROUTE flag against the Day 1 sides
  const pwBy = new Map(pw.features.map((f) => [String(f.properties.GBSID), f.properties]));
  const route = { flagY: 0, flagN: 0, notFlagged: 0, blocks: 0, examples: [] };
  for (const b of blocks) {
    const day1 = b.d.some((s) => s[2].some((r) => r[DAY_AT] === 1)), q = pwBy.get(String(b.c).split('-')[0]);
    if (!day1 || !q) continue;
    route.blocks++;
    if (q.SNOW_EMERGENCY_ROUTE === 'Y') route.flagY++;
    else if (q.SNOW_EMERGENCY_ROUTE === 'N') { route.flagN++; if (route.examples.length < 15) route.examples.push(`${b.s} (${b.l})`); }
    else route.notFlagged++;
  }
  const routeBlocksFlagged = { routes: 0, mapped: 0 };
  for (const [gb, q] of pwBy) if (q.SNOW_EMERGENCY_ROUTE === 'Y') { routeBlocksFlagged.routes++; if (blocks.some((b) => String(b.c).split('-')[0] === gb && b.d.some((s) => s[2].some((r) => r[DAY_AT] === 1)))) routeBlocksFlagged.mapped++; }

  const lists = seasonLists();
  const sides = blocks.reduce((n, b) => n + b.d.length, 0);
  const report = {
    generated: new Date().toISOString().slice(0, 10),
    inputs: Object.fromEntries(['routes', 'centerline', 'neighborhoods', 'pw'].map((k) => [k, { layer: ORG + INPUTS[k].layer, features: ({ routes, centerline: center, neighborhoods: hoods, pw })[k].features.length,
      edited: ({ routes, centerline: center, neighborhoods: hoods, pw })[k].edited, fetched: ({ routes, centerline: center, neighborhoods: hoods, pw })[k].fetched }])),
    blocks: blocks.length, sides,
    sidesByDays: Object.fromEntries(Object.entries(combos).sort((a, b) => b[1] - a[1])),
    oneSideOnly: skipped.oneSideOnly,
    segmentsWithoutPolygons: skipped.noPolygon,
    notStreets: { count: skipped.notStreet, why: 'interstates, HOV lanes, ramps, greenway links, private drives, the transitway and the freeway stretches of Highways 62 and 77 (centerline F_CLASS and names)' },
    sidesLeftOut: { count: skipped.mixed.length, why: `a side whose samples fall in a polygon less than ${COVER * 100}% of the time, or in polygons that disagree on their days (under ${SHARE * 100}% for the top one)`, examples: skipped.mixed.slice(0, 20) },
    polygonsNotPlaced: { count: unplaced.length, why: 'on no centerline segment\'s side as sampled (alleys, plazas, ends of segments, sides left out above)',
      byDays: unplaced.reduce((m, f) => { const k = closedDays(f.properties).join('+'); m[k] = (m[k] || 0) + 1; return m; }, {}) },
    parity: { what: 'blocks whose sides close on Day 2 (even) and Day 3 (odd): the odd side by the days against the centerline\'s address ranges', ...parity },
    snowEmergencyRoutes: { what: 'blocks with a Day 1 side: the Public Works centerline\'s SNOW_EMERGENCY_ROUTE flag for that GBSID', ...route, flaggedRoutesMapped: routeBlocksFlagged },
    season: { ...SEASON, lists: { s1: [lists.s1[0], lists.s1.at(-1), lists.s1.length], s2: [lists.s2[0], lists.s2.at(-1), lists.s2.length] } },
  };
  return { blocks, report, routes, center };
}

/* The cross checks that need more downloads (addresses, parkways, tags): report.json's `checks`. */
async function checks(blocks) {
  const pieces = [], grid = new Map(), G = 30;
  for (const b of blocks) {
    const p = b.g.map(xy);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], z = p[i], l = Math.hypot(z[0] - a[0], z[1] - a[1]);
      if (!l) continue;
      const id = pieces.length;
      pieces.push({ a, l, ux: (z[0] - a[0]) / l, uy: (z[1] - a[1]) / l, b });
      for (let gx = Math.floor((Math.min(a[0], z[0]) - G) / G); gx <= Math.floor((Math.max(a[0], z[0]) + G) / G); gx++)
        for (let gy = Math.floor((Math.min(a[1], z[1]) - G) / G); gy <= Math.floor((Math.max(a[1], z[1]) + G) / G); gy++) {
          const k = gx + ',' + gy; let l2 = grid.get(k); if (!l2) grid.set(k, l2 = []); l2.push(id);
        }
    }
  }
  // the nearest block within `max` metres of a point, the side it is on (L or R), how far (and, with `key`, of that street only)
  const nearest = (pt, max, key) => {
    const q = xy(pt), l = grid.get(Math.floor(q[0] / G) + ',' + Math.floor(q[1] / G)) || [];
    let best = null;
    for (const id of l) {
      const s = pieces[id];
      if (key && streetKey(s.b.s) !== key) continue;
      const t = Math.max(0, Math.min(s.l, (q[0] - s.a[0]) * s.ux + (q[1] - s.a[1]) * s.uy));
      const dx = q[0] - s.a[0] - s.ux * t, dy = q[1] - s.a[1] - s.uy * t, d = Math.hypot(dx, dy);
      if (d <= max && (!best || d < best.d)) best = { d, b: s.b, side: s.ux * dy - s.uy * dx > 0 ? 'L' : 'R', t: t / s.l };
    }
    return best;
  };
  const daysOn = (b, side) => { const s = b.d.find((x) => x[0] === side); return s ? [...new Set(s[2].map((r) => r[DAY_AT]))] : []; };
  const out = {};

  // 1. address points: a house's side by its point against its street's block; odd numbers on the side `o` names
  {
    const a = await layer(INPUTS.addresses.layer, INPUTS.addresses.file, INPUTS.addresses);
    let n = 0, near = 0, agree = 0, dayAgree = 0, dayN = 0;
    for (const f of a.features) {
      const p = f.properties, g = f.geometry;
      if (!g || !Number.isFinite(p.AddrNum) || p.AddrNum <= 0 || p.IsAlias === 'Y' || (p.StatusCode && !/^A/i.test(p.StatusCode))) continue;
      n++;
      const key = streetKey(streetName(streetKey(p.StreetName, p.StreetType, p.PostDir)));
      const hit = nearest(g.coordinates, 45, key);
      if (!hit || hit.t < 0.05 || hit.t > 0.95 || !hit.b.o) continue;
      near++;
      const isOdd = p.AddrNum % 2 === 1;
      if ((hit.side === hit.b.o) === isOdd) agree++;
      const days = daysOn(hit.b, hit.side);
      if (days.length === 1 && (days[0] === 2 || days[0] === 3)) { dayN++; if ((days[0] === 3) === isOdd) dayAgree++; }
    }
    out.addresses = { what: 'active address points (house number and street) beside a block of their own street, away from its ends', points: n, beside: near,
      oddSideAgrees: near ? Math.round((agree / near) * 1000) / 10 : null,
      dayAgrees: { what: 'on a side that closes Day 2 only or Day 3 only: an even number on a Day 2 side, an odd one on a Day 3 side', n: dayN, pct: dayN ? Math.round((dayAgree / dayN) * 1000) / 10 : null } };
    log(`addresses: ${near} of ${n} beside their block; odd side agrees ${out.addresses.oddSideAgrees}%; day agrees ${out.addresses.dayAgrees.pct}%`);
  }
  // 2. the parkways map: its Day 1 and Day 2 parkway segments against the sides closing those days on both sides
  {
    const res = {};
    for (const [day, lyr] of Object.entries(PARKWAYS.layers)) {
      const j = await layer(lyr, `parkways-day${day}.json`, { fields: 'OBJECTID,GBSID,STREET_O_NAME', page: 1000 });
      let segs = 0, mapped = 0, both = 0, dayHit = 0;
      for (const f of j.features) {
        segs++;
        const gb = String(f.properties.GBSID), b = blocks.find((x) => String(x.c).split('-')[0] === gb);
        if (!b) continue;
        mapped++;
        const both2 = b.d.length === 2 && b.d.every((s) => s[2].some((r) => r[DAY_AT] === +day));
        if (both2) both++;
        if (b.d.some((s) => s[2].some((r) => r[DAY_AT] === +day))) dayHit++;
      }
      res['day' + day] = { segments: segs, onTheMap: mapped, closeThatDay: dayHit, bothSides: both };
    }
    out.parkways = { what: 'the parkways map\'s layers (Parkways - Day One, Parkways - Day Two; no license stated, read for this check only), by GBSID', ...res };
    log(`parkways: ${JSON.stringify(res)}`);
  }
  // 3. the City's tags of recent emergencies: a tag's day against the side it was written on (by its point)
  {
    const res = [];
    for (const [name, declared, lyr] of TAGS) {
      let j;
      try { j = await layer(lyr, `tags-${name.toLowerCase()}.json`, { fields: 'Day', order: '', page: 2000 }); } catch (e) { res.push({ name, error: String(e.message).slice(0, 120) }); continue; }
      // per day: tags, beside a block, on a block with a side closed that day, and, for points 3 m or more off the centerline (the
      // tags' points are often on it: half of those within 1 m land on the other side), on a side closed that day
      const by = { 1: [0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0], 3: [0, 0, 0, 0, 0] };
      for (const f of j.features) {
        const d = f.properties.Day, g = f.geometry;
        if (!by[d] || !g || g.type !== 'Point') continue;
        by[d][0]++;
        const hit = nearest(g.coordinates, 30);
        if (!hit) continue;
        by[d][1]++;
        if (hit.b.d.some((s) => daysOn(hit.b, s[0]).includes(d))) by[d][2]++;
        if (hit.d < 3) continue;
        by[d][3]++;
        if (daysOn(hit.b, hit.side).includes(d)) by[d][4]++;
      }
      const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
      res.push({ name, declared, tags: j.features.length, byDay: Object.fromEntries(Object.entries(by).map(([k, [t, near, blk, off, side]]) =>
        [k, { tags: t, beside: near, onTheBlock: pct(blk, near), offCenter: off, onTheSide: pct(side, off) }])) });
      log(`tags ${name}: ${JSON.stringify(res.at(-1).byDay)}`);
    }
    out.tags = { what: 'snow emergency tags (tickets) by day: each tag\'s point against the nearest block within 30 m: onTheBlock, the % on a block with a side closed that day; onTheSide, for points 3 m or more off the centerline, the % on a side closed that day (Day and the point only were requested)', emergencies: res };
  }
  return out;
}

// a layer's last edit as the date the about page reads ("2026-12-11"); report.json keeps the instant
const dateOf = (iso) => (iso ? String(iso).slice(0, 10) : null);
export function cityJson(routesEdited, centerEdited, fetched) {
  const W = SEASON;
  return {
    ...CITY,
    bounds: [[44.8895, -93.3292], [45.0514, -93.1979]],
    holidays: {}, holidaysSource: RULES_PAGE, holidayRule: 'all',
    tow: 'yes', fineSource: IMPOUND_PAGE,
    fineNote: 'A standard tow is $222 at the Minneapolis Impound Lot, plus $18 a day for storage. Snow emergency citations are issued by the authority of Hennepin County',
    agency: 'Minneapolis Public Works', scheduleUrl: RULES_PAGE,
    portal: 'https://opendata.minneapolismn.gov/',
    winter: {
      from: W.from, to: W.to, start: SEQUENCE[0].from, end: SEQUENCE[0].to, declared: true, sequence: SEQUENCE, alert: 20,
      name: 'Snow emergency', ends: 'the snow emergency', while: 'a snow emergency is declared', event: 'snow emergency',
      route: 'snow emergency route', routes: 'snow emergency routes',
      // the plate with no emergency ("No snow emergency") and the line on a side's sheet then
      normal: 'Normal parking rules',
      none: 'When the City declares one: snow emergency routes close on Day 1 from 9 PM, the even side of other streets and the parkways on Day 2, the odd side on Day 3. Tap a curb for its day.',
    },
    sources: [
      { name: 'Snow_Emergency_Routes, City of Minneapolis Public Works: curb side polygons with DAY1, DAY2 and DAY3 (refreshed weekly)', url: ITEM(INPUTS.routes.item), api: ORG + INPUTS.routes.layer, license: LICENSE, edited: dateOf(routesEdited), fetched },
      { name: 'MPLS_Centerline: street centerlines, names, cross streets and address ranges', url: ITEM(INPUTS.centerline.item), api: ORG + INPUTS.centerline.layer, license: LICENSE, edited: dateOf(centerEdited), fetched },
      { name: 'Minneapolis_Neighborhoods: official neighborhood boundaries', url: ITEM(INPUTS.neighborhoods.item), license: LICENSE, fetched },
      { name: 'EAS_Addresses: address points, for the odd and even sides (check)', url: ITEM(INPUTS.addresses.item), license: LICENSE, fetched },
      { name: 'Snow emergency parking rules, City of Minneapolis', url: RULES_PAGE, license: 'facts', fetched },
      { name: 'City declares Snow Emergency starting Sunday (news release, March 14, 2026): the three days, "or the street is fully plowed", "A standard tow charge is $222"', url: 'https://www.minneapolismn.gov/news/2026/march/snow-march-15/', license: 'facts', fetched },
      { name: 'Minneapolis Impound Lot: impound vehicle fees ($222 standard tow, $18 a day storage)', url: IMPOUND_PAGE, license: 'facts', fetched },
      { name: 'The site-wide notice every page of minneapolismn.gov shows ("A snow emergency is not currently in effect. Normal parking rules apply."), the switch\'s source', url: NOTICES, license: 'facts', fetched },
    ],
    credit: 'Snow emergency streets and sides from the City of Minneapolis (Snow_Emergency_Routes, MPLS_Centerline), which has waived all copyright to its open data',
    creditUrl: ITEM(INPUTS.routes.item),
    // the share card (scripts/cities/og-city.mjs): the three days, not "when a ban is declared" over the commonest rule's hours
    // (Day 2's and Day 3's 8 to 8; Day 1 runs 9 PM to 8 AM)
    og: { h1: 'Know where to<br>park in Minneapolis', sub: 'Minneapolis snow emergency parking, block by block: which day of a snow emergency each side of every street closes, with alerts.',
      from: 'from Minneapolis open data', no: 'NO PARKING', what: 'SNOW EMERGENCY', days: 'DAY 1 · DAY 2 · DAY 3', time: '', tow: 'TOW ZONE',
      plate: 'Alert when <em>declared</em>' },
    words: {
      what: 'snow emergency parking',
      tagline: 'which day of a snow emergency each side of every street closes',
      rule: 'When the City declares a snow emergency, Day 1 from 9 PM to 8 AM: no parking on either side of snow emergency routes. Day 2, 8 AM to 8 PM the next day: no parking on the even side of other streets or on either side of parkways. Day 3, 8 AM to 8 PM the day after: no parking on the odd side.',
      afterpass: 'Each day\'s rule lasts until 8 AM (Day 1) or 8 PM (Days 2 and 3), or until the street is fully plowed. Cars left there can be ticketed and towed ($222, plus $18 a day at the Impound Lot). Snow emergency routes have red signs and blue street name signs.',
      when: 'Only after the City declares a snow emergency, usually by 6 PM: Day 1 from 9 PM that night to 8 AM, Day 2 from 8 AM to 8 PM the next day, Day 3 from 8 AM to 8 PM the day after, holidays included. A street can be parked on again once it is fully plowed.',
      dataNotes: 'Each side\'s day comes from the City\'s Snow_Emergency_Routes layer (its DAY1, DAY2 and DAY3 for each curb), placed on the City\'s street centerline. The map follows the City\'s declarations: it reads the notice the City puts at the top of every page of minneapolismn.gov.',
      alerts: 'Alerts run on Minneapolis time: one alert when the City declares a snow emergency, and one the evening before your side\'s day, around 8 PM.',
    },
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { blocks, report, routes, center } = await build();
  report.checks = await checks(blocks);
  const lists = seasonLists();
  const fetched = routes.fetched.slice(0, 10);
  const city = cityJson(routes.edited, center.edited, fetched);
  const meta = { generated: new Date().toISOString().slice(0, 10),
    sources: city.sources.filter((s) => s.api).map((s) => ({ name: s.name, url: s.url, license: s.license, edited: s.edited })),
    license: LICENSE, licenseUrl: LICENSE_URL,
    format: 'docs/multi-city/city-build.md; a rule [-1, from, to, 0, 0, flags, list, 0, 0, day]: day of a snow emergency (city.json winter.sequence), on the dates of `dates`[list] the City may declare from' };
  const segments = { _meta: meta, dates: lists, b: blocks };
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(segments));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'waiting' }, null, 1) + '\n');
  log(`wrote data/minneapolis/: ${blocks.length} blocks, ${report.sides} sides, segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
