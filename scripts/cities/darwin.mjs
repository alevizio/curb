#!/usr/bin/env node
// Darwin (the City of Darwin's CBD, Northern Territory) for CURB (research in docs/multi-city/darwin.md), in Australian English
// (lib/i18n-gb.js, 'en-AU', as Brisbane, Perth, the Gold Coast and Melbourne). Builds data/darwin/ from:
//
//   1. The City's CBD Parking Spaces (its ArcGIS layer "CBD Parking Zones", CC BY 4.0, credit "City of Darwin"): one closed outline
//      per bay in the CBD, 2,037, each with its zone: Zone A, B or C (paid), ZONE FREE SHORT TERM PARKING (1/4P, free), ZONE LOADING,
//      and bays a car can't use (motorcycle, bus, taxi, disabled, permit, other). The layer the City's own parking map draws.
//   2. The City's PayStay Zones (CC BY 4.0): each paid zone's polygon with its hours, read only to leave out the bays of zones paid
//      from 3:30pm alone (another rule holds before it, which the data doesn't carry) and to mark the one Zone C polygon whose
//      price and longest stay are Zone B's (the price on the meter, no longest stay). Its prices are older than the City's: not used.
//   3. The City's pages and its Fees and Charges 2026/27 for the zones' prices, hours, longest stays and public holidays ("Sundays and
//      public holidays: Free"), the NT Traffic Regulations 1999 for the fines (reg 49) and the Australian Road Rules (Schedule 3) r 318.
//   4. OpenStreetMap (ODbL) for the street centrelines (a block is an OSM road cut at every junction) and the localities.
//      data/darwin/segments.json is a derived database of OpenStreetMap (its _meta).
//
// Time zone Australia/Darwin (UTC+9:30, no daylight saving). Where a rule's holiday, hours or price is uncertain it stays in force or
// is left out (owner, 2026-12-15: a wrong "free" costs a fine).
//
// Run: node scripts/cities/darwin.mjs [--refresh]   (inputs cached in private/cache/darwin/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, projector, lenOf, compass, cacheIn, fetchRetry, OVERPASS, inPolys, polysOf } from './france.mjs';
import { blocksOf } from './barcelona.mjs';
import { cutsOf, sliceLine, crossNames } from './lisbon.mjs';
import { FLAG, nameKey } from './brisbane.mjs';
import { frame, blockGrid } from './dutch-curbs.mjs';
import { useSpans, MIN_SPAN, MIN_ROAD, LOADING, ringsOf } from './perth.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/darwin/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/darwin/';
const log = (...a) => console.error('[darwin]', ...a);
const cached = cacheIn(CACHE, log);

const ARC = 'https://services6.arcgis.com/tVfesLETUHNU9Vna/arcgis/rest/services/';
export const SOURCES = {
  bays: { file: 'bays.geojson', layer: ARC + 'CBD_Parking/FeatureServer/0', item: 'https://www.arcgis.com/home/item.html?id=6f807097842e4ffa9fdd6639b7acaf31' },
  paystay: { file: 'paystay.geojson', layer: ARC + 'PayStayZones_Darwin/FeatureServer/0', item: 'https://www.arcgis.com/home/item.html?id=c0470bce519a4f718f79e304f937f430' },
  // the City's meters and sign-plate assets (August 2026; no licence read): used only to leave bays out, nothing from it published
  plates: { file: 'plates.geojson', layer: ARC + 'Assetic_Fleet_Plant_an_Merge1/FeatureServer/171' },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
// the City's pages and the law behind the rules, the fees and the fines (read 16 December 2026, UTC)
const COD = 'https://www.darwin.nt.gov.au/';
export const PAGES = {
  fees: COD + 'resident-services/parking/on-street-parking-fees',
  feeSchedule: COD + 'sites/default/files/2026-09/Car%20Parking%202026-27%20Fees%20and%20Charges.pdf',
  map: COD + 'resident-services/parking/parking-zones/city-parking-location-map',
  zones: COD + 'resident-services/parking/parking-zones',
  parking: COD + 'resident-services/parking',
  permits: COD + 'resident-services/parking/parking-permits/parking-permits',
  regulations: 'https://legislation.nt.gov.au/api/sitecore/Act/PDF?id=12230',
  roadRules: 'https://legislation.nt.gov.au/api/sitecore/Act/PDF?id=12346',
  holidays: 'https://nt.gov.au/nt-public-holidays',
};

// ---------- the zones (Fees and Charges 2026/27, the on-street fees page) -------------------------------------------------------

const WEEKDAYS = [1, 2, 3, 4, 5];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const money = (v) => '$' + Number(v).toFixed(2);
/**
 * The City's paid zones, from its Fees and Charges 2026/27 ("Metered on-street car parking within Darwin city centre") and its
 * On-Street Parking Fees page: Zone A $3.30 an hour Monday to Friday 8am to 5pm and $2.00 Saturday 8am to 2pm, 2 hours at most;
 * Zone B $2.40 Monday to Friday 8am to 5pm, 3 hours at most; Zone C $2.00, $10.00 a day, Monday to Friday 8am to 5pm. Every
 * window "excludes public holidays" (and the City Parking Location Map page: "Public holidays are FREE all day"). The PayStay layer
 * still carries older prices ($2.50, $1.80, $1.30): not used.
 */
export const ZONES = {
  A: { windows: [{ days: WEEKDAYS, from: 8, to: 17, rate: 3.3, key: 'A' }, { days: [6], from: 8, to: 14, rate: 2, key: 'As' }], max: 120 },
  B: { windows: [{ days: WEEKDAYS, from: 8, to: 17, rate: 2.4, key: 'B' }], max: 180 },
  // Zone C's longest stay: "All day (8.00am - 5.00pm)" on the fees page and 540 minutes in PayStay, but "4P (4 hour stay)" in the
  // Fees and Charges' table of stays; its signs read "P", no hours number (Street View, darwin.md): none
  C: { windows: [{ days: WEEKDAYS, from: 8, to: 17, rate: 2, key: 'C' }], max: null, day: 10 },
};
/** The paid card's entry for a zone's window: its rate, its longest stay and its zone's line. */
export function paidEntry(zone, w, { noPrice = false } = {}) {
  const z = ZONES[zone], max = z.max;
  const line = noPrice ? `Zone ${zone} · the price on the meter` : w.key === 'As' ? 'Zone A · Saturday rate' : z.day ? `Zone ${zone} · ${money(z.day)} a day` : `Zone ${zone}`;
  return { ...(noPrice ? {} : { rate: money(w.rate) }), ...(max && !noPrice ? { max } : {}), zone: line };
}
// 1/4P bays: free for 15 minutes, "time restrictions apply at all times" (the fees page; the Fees and Charges: "individually
// signposted"); PayStay's 8 to 5 weekdays is the narrower reading, not used
export const SHORT = { max: 15 };
// loading zones: "15 minute time limits" (the Parking Zones page), "for goods vehicles only"; the data gives no hours: at all times
// unless LOADING_HOURS says otherwise (the stricter reading, darwin.md)
export const LOADING_MAX = 15;
export const LOADING_HOURS = null;

/** A PayStay time field as an hour: whole hours ("8", "17") or, in some rows, HHMM ("1530", "1700", "630"). */
export const psHour = (v) => (v == null ? null : v >= 100 ? Math.floor(v / 100) + (v % 100) / 60 : +v);
/**
 * One bay → { use, why? }: 'paid' (zone A, B or C: { zone }), 'limit' (1/4P), 'loading', or 'out' with a reason (a bay a car
 * can't use, or a rule the data doesn't give). `ps` is the PayStay zone the bay lies in (its row), or null.
 */
export function bayOf(zoneField, ps) {
  const Z = ws(zoneField).toUpperCase();
  const m = /^ZONE ([ABC])$/.exec(Z);
  if (m) {
    // (a zone whose PayStay hours aren't the City's 8am to 5pm: Cavenagh and Lindsay Streets' Zone B, "1530" to "17", paid from 3:30pm
    // only, another rule before it, not in the data)
    if (ps && (psHour(ps.TimeStart) !== 8 || psHour(ps.TimeEnd) !== 17)) return { use: 'out', why: `a zone paid ${psHour(ps.TimeStart)} to ${psHour(ps.TimeEnd)} only (another rule outside it)` };
    // (a Zone C bay in a PayStay polygon priced as Zone B: the price on the meter, no longest stay)
    const noPrice = m[1] === 'C' && ps && /ZONE C/.test(ws(ps.ZoneDescription).toUpperCase()) && ps.COSTPERHOUR !== 130;
    return { use: 'paid', zone: m[1], noPrice };
  }
  if (Z === 'ZONE FREE SHORT TERM PARKING') return { use: 'limit' };
  if (Z === 'ZONE LOADING') return { use: 'loading' };
  const why = /MOTORCYCLE/.test(Z) ? 'motorcycles' : /BUS/.test(Z) ? 'buses' : /TAXI/.test(Z) ? 'taxis' : /DISABLED/.test(Z) ? 'disability permits'
    : /PERMIT/.test(Z) ? 'permit holders' : /OFF-STREET/.test(Z) ? 'off street' : /MINUTE/.test(Z) ? 'a time limit with no hours in the data' : 'other uses';
  return { use: 'out', why };
}

const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
const byDay = (a, b) => (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]);
/**
 * A bay's rules: a paid zone's windows (flag 128, its entry at rule[7]; stopped by public holidays, as the City says); a 1/4P bay's
 * 15 minutes every day at all hours (flag 512 | 1: no day named, so r 318(3) doesn't stop it); a loading zone's hours (flag 32 |
 * LOADING, its 15 minutes at rule[7]), at all times with flag 1, or in LOADING_HOURS stopped by public holidays (r 318(3)).
 */
export function rulesOf(b, keyOf) {
  if (b.use === 'paid') return ZONES[b.zone].windows.flatMap((w) => w.days.map((d) => [d, hh(w.from), hh(w.to), 31, 0, FLAG.PAID, 0, keyOf(paidEntry(b.zone, w, b))])).sort(byDay);
  if (b.use === 'limit') return ALL.map((d) => [d, 0, 24, 31, 0, 512 | FLAG.NOT_SUSPENDED, 0, keyOf({ max: SHORT.max })]).sort(byDay);
  if (b.use === 'loading') {
    const k = keyOf({ max: LOADING_MAX });
    if (!LOADING_HOURS) return ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NO_PARKING | LOADING | FLAG.NOT_SUSPENDED, 0, k]).sort(byDay);
    return LOADING_HOURS.days.map((d) => [d, hh(LOADING_HOURS.from), hh(LOADING_HOURS.to), 31, 0, FLAG.NO_PARKING | LOADING, 0, k]).sort(byDay);
  }
  return null;
}

// ---------- the Northern Territory's public holidays (nt.gov.au, read 16 December 2026) ---------------------------------------

/** The NT's public holidays, 2026 and 2027, typed from the NT Government's page (the Public Holidays Act 1981), with its additional
 *  days. Left out: Christmas Eve's and New Year's Eve's part days (7pm to midnight, after every paid window), and the Darwin Show
 *  Day, a regional holiday (Friday 24 July 2026, Friday 23 July 2027): whether the City's "public holidays are FREE" takes it in, no
 *  page says, so its rules stay in force that day (the stricter reading). */
export const HOLIDAYS = {
  '2026-01-01': 'New Year\'s Day', '2026-01-26': 'Australia Day', '2026-04-03': 'Good Friday', '2026-04-04': 'Easter Saturday',
  '2026-04-05': 'Easter Sunday', '2026-04-06': 'Easter Monday', '2026-04-25': 'Anzac Day', '2026-05-04': 'May Day',
  '2026-06-08': 'King\'s Birthday', '2026-08-03': 'Picnic Day', '2026-12-25': 'Christmas Day', '2026-12-26': 'Boxing Day',
  '2026-12-28': 'Boxing Day (additional day)',
  '2027-01-01': 'New Year\'s Day', '2027-01-26': 'Australia Day', '2027-03-26': 'Good Friday', '2027-03-27': 'Easter Saturday',
  '2027-03-28': 'Easter Sunday', '2027-03-29': 'Easter Monday', '2027-04-26': 'Anzac Day', '2027-05-03': 'May Day',
  '2027-06-14': 'King\'s Birthday', '2027-08-02': 'Picnic Day', '2027-12-25': 'Christmas Day', '2027-12-26': 'Boxing Day',
  '2027-12-27': 'Christmas Day (additional day)', '2027-12-28': 'Boxing Day (additional day)',
};

// ---------- what Street View found the data doesn't carry (owner pick 2026-12-16, "Fix and recheck") ----------------------------

/** School kerbs: a school's Kiss & Go no parking at drop-off and pick-up ("8:00-9:30am and 2:35-3:05pm" on Lindsay Street) and its
 *  crossing (Smith Street) aren't in the data, so the paid bays of these streets within SCHOOL_M of a school's grounds (OpenStreetMap
 *  amenity=school) are left out. */
export const SCHOOL_STREETS = /^(LINDSAY|SMITH) STREET$/;
export const SCHOOL_M = 25;
/** Zone changes since the bays' October 2025 edit: a City sign-plate asset (August 2026) whose zone isn't that of most of the paid
 *  bays within PLATE_M of it (Woods Street's plate says Zone C over bays typed Zone B, its sign "ZONE C, P") leaves out the stretch of
 *  those bays: on the plate's kerb, their zone's bays joined across gaps of PLATE_GAP m. */
export const PLATE_M = 12, PLATE_GAP = 10;
/** The paid zone most of `zones` (the nearby bays' Zone fields) are, when it isn't the plate's ("Zone C" plate, ["Zone B", …]). */
export function plateMismatch(plateZone, zones) {
  const n = {};
  for (const z of zones) n[z] = (n[z] || 0) + 1;
  const top = Object.entries(n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return top && /^Zone [ABC]$/.test(top[0]) && /^Zone [ABC]$/.test(plateZone) && top[0] !== plateZone ? top[0] : null;
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const LAT0 = -12.462, LON0 = 130.842;
const xy = projector(LAT0, LON0);
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
const BOX = '-12.475,130.828,-12.450,130.852';   // the CBD's bays, with a margin
const roadsQ = `[out:json][timeout:300];(way["highway"~"^(${ROADS})$"](${BOX});way["highway"="service"]["name"](${BOX}););out body geom;`;
const placesQ = `[out:json][timeout:300];rel["boundary"="administrative"]["admin_level"="9"](${BOX});out geom;`;
const schoolsQ = `[out:json][timeout:300];(way["amenity"="school"](${BOX});rel["amenity"="school"](${BOX}););out tags geom;`;
// a stricter rule wins where two meet on a kerb: a bay a car can't use (the piece stays blank rather than read free), then a
// loading zone, then the paid zones (A, the dearest and shortest, first), then 1/4P
export const RANK = { out: 8, loading: 7, paidA: 4.3, paidB: 4.2, paidC: 4.1, limit: 2 };

async function overpassQ(q) {
  const urls = ['https://z.overpass-api.de/api/interpreter', ...OVERPASS];
  for (let round = 0; round < 4; round++) for (const url of urls) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no elements`);
    } catch (e) { log(`${url}: ${e.message}`); }
    await new Promise((res) => setTimeout(res, 3000 * (round + 1)));
  }
  throw new Error('no Overpass instance answered');
}
/** A layer's every feature, 1,000 at a time, in WGS84. */
async function fetchLayer(layer) {
  const feats = [];
  for (let off = 0; ; off += 1000) {
    const u = `${layer}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&orderByFields=OBJECTID&resultOffset=${off}&resultRecordCount=1000`;
    const j = await (await fetchRetry(u, {}, { log })).json();
    if (!Array.isArray(j.features)) throw new Error(`${layer} answered without features`);
    feats.push(...j.features);
    if (j.features.length < 1000) break;
  }
  return JSON.stringify({ type: 'FeatureCollection', features: feats });
}
const bboxOf = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
const inBox = (c, bb) => c[0] >= bb[0] && c[0] <= bb[2] && c[1] >= bb[1] && c[1] <= bb[3];

async function main() {
  const refresh = process.argv.includes('--refresh');
  const feats = JSON.parse(await cached(SOURCES.bays.file, () => fetchLayer(SOURCES.bays.layer), refresh)).features;
  if (feats.length < 1800 || !['Zone', 'Street'].every((k) => k in feats[0].properties)) throw new Error(`bays: ${feats.length} outlines, or a field is missing (the dataset changed)`);
  const psFeats = JSON.parse(await cached(SOURCES.paystay.file, () => fetchLayer(SOURCES.paystay.layer), refresh)).features;
  if (psFeats.length < 80 || !['TimeStart', 'COSTPERHOUR', 'ZoneDescription'].every((k) => k in psFeats[0].properties)) throw new Error('paystay: the dataset changed');
  const info = JSON.parse(await cached('bays-meta.json', async () => (await fetchRetry(SOURCES.bays.layer + '?f=json', {}, { log })).text(), refresh));
  const psInfo = JSON.parse(await cached('paystay-meta.json', async () => (await fetchRetry(SOURCES.paystay.layer + '?f=json', {}, { log })).text(), refresh));
  const editOf = (i) => (i.editingInfo && i.editingInfo.dataLastEditDate ? new Date(i.editingInfo.dataLastEditDate).toISOString().slice(0, 10) : null);
  const edited = editOf(info), psEdited = editOf(psInfo);
  // the licence, checked on every run: the City's item says CC BY 4.0
  const item = JSON.parse(await cached('bays-item.json', async () => (await fetchRetry('https://www.arcgis.com/sharing/rest/content/items/6f807097842e4ffa9fdd6639b7acaf31?f=json', {}, { log })).text(), refresh));
  if (!/creativecommons\.org\/licenses\/by\/4\.0/.test(item.licenseInfo || '')) throw new Error('the bays layer\'s licence is no longer CC BY 4.0');

  const zones = psFeats.filter((f) => f.geometry).map((f) => ({ p: f.properties, polys: polysOf(f.geometry), bb: bboxOf(polysOf(f.geometry).flat(2)) }));
  const offStreet = zones.filter((z) => /OFF-STREET/.test(ws(z.p.ZoneDescription).toUpperCase()));
  const onStreet = zones.filter((z) => !offStreet.includes(z));

  // 1. each bay: its outline (a closed line), its centre, its PayStay zone
  const bays = [], dropped = [];
  for (const f of feats) {
    const g = f.geometry;
    const pts = g && g.type === 'LineString' ? g.coordinates.slice(0, -1) : [];
    if (pts.length < 3) { dropped.push('no outline'); continue; }
    const c = [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
    const ps = onStreet.find((z) => inBox(c, z.bb) && inPolys(c, z.polys));
    if (!ps && offStreet.some((z) => inBox(c, z.bb) && inPolys(c, z.polys))) { dropped.push('in an off-street car park\'s PayStay zone'); continue; }
    bays.push({ pts, c, p: f.properties, ps: ps ? ps.p : null });
  }
  log(`${feats.length} bays; ${bays.length} kept; dropped ${JSON.stringify(tally(dropped, (x) => x))}`);

  // 2. OpenStreetMap: roads and localities over the CBD
  const ways = JSON.parse(await cached('osm-roads.json', () => overpassQ(roadsQ), refresh)).elements.filter((e) => e.type === 'way');
  const places = JSON.parse(await cached('osm-places.json', () => overpassQ(placesQ), refresh)).elements.filter((e) => e.type === 'relation' && e.tags && e.tags.name)
    .map((r) => ({ name: r.tags.name, polys: ringsOf(r).map((ring) => [ring]) })).filter((x) => x.polys.length);
  const placeOf = (c) => (places.find((x) => inPolys(c, x.polys)) || {}).name || '';
  log(`${ways.length} OSM ways, ${places.length} localities`);

  // 3. each bay on its block side: the nearest block within 30 m that most of it lies along, favouring its own street (the City's
  // Street) and a block its long side runs along; another street's only within 12 m
  const blocks = blocksOf(ways), F = frame(LAT0, LON0), near = blockGrid(blocks, F), blockById = new Map(blocks.map((b) => [b.id, b]));
  for (const b of blocks) { b.len = lenOf(b.coords.map(xy)); b.key = nameKey(b.name); }
  const placed = [], unplaced = [];
  for (const bay of bays) {
    const ax = F.axis(bay.pts), own = nameKey(ws(bay.p.Street));
    let best = null;
    for (const blk of near(bay.c, 30)) {
      const p = F.placeBay(bay.pts, blk.coords);
      if (!p || p.d > 30) continue;
      const same = !!own && blk.key === own;
      if (!same && p.d > 12) continue;
      const along = ax && p.dir ? Math.abs(ax[0] * p.dir[0] + ax[1] * p.dir[1]) : 1, score = p.d / Math.max(along, 0.3) * (same ? 1 : 2);
      if (!best || score < best.score) best = { score, blk, p };
    }
    if (!best) { unplaced.push('no street within 30 m'); continue; }
    if (best.p.d < MIN_ROAD) { unplaced.push('in the middle of the road'); continue; }
    placed.push({ ...bay, blk: best.blk, side: best.p.side, t0: best.p.t0, t1: best.p.t1, hood: placeOf(bay.c) });
  }
  log(`placed ${placed.length} bays; not placed ${JSON.stringify(tally(unplaced, (x) => x))}`);

  // 3b. what Street View found the data doesn't carry: school kerbs, and stretches whose sign plate names another zone
  const schools = JSON.parse(await cached('osm-schools.json', () => overpassQ(schoolsQ), refresh)).elements.filter((e) => e.tags && e.tags.amenity === 'school')
    .map((e) => ({ name: e.tags.name || '', ring: (e.geometry || (e.members || []).filter((m) => m.role !== 'inner').flatMap((m) => m.geometry || [])).map((g) => [g.lon, g.lat]) }))
    .filter((x) => x.ring.length > 2);
  const nearSchool = (c) => schools.find((x) => inPolys(c, [[x.ring]]) || F.along(c, x.ring).d <= SCHOOL_M);
  for (const bay of placed) {
    const sc = SCHOOL_STREETS.test(ws(bay.p.Street).toUpperCase()) && /^ZONE [ABC]$/.test(ws(bay.p.Zone).toUpperCase()) && nearSchool(bay.c);
    if (sc) bay.school = sc.name || 'a school';
  }
  const plates = JSON.parse(await cached(SOURCES.plates.file, () => fetchLayer(SOURCES.plates.layer), refresh)).features.filter((f) => f.geometry && /^Zone [ABC]$/.test(f.properties.Zone || ''));
  const dist = (a, b) => { const p = xy(a), q = xy(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const plateStretches = [];
  for (const f of plates) {
    const c = f.geometry.coordinates, near = bays.map((b) => [dist(b.c, c), b]).filter(([d]) => d < PLATE_M).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, b]) => b);
    const other = plateMismatch(f.properties.Zone, near.map((b) => ws(b.p.Zone)));
    if (!other) continue;
    // the stretch: the plate's nearby bays of the other zone, grown along their kerb across gaps of PLATE_GAP m
    const ids = new Set(near.map((b) => b.p.OBJECTID)), seeds = placed.filter((b) => ids.has(b.p.OBJECTID) && ws(b.p.Zone) === other);
    if (!seeds.length) continue;
    const kerb = placed.filter((b) => b.blk === seeds[0].blk && b.side === seeds[0].side && ws(b.p.Zone) === other);
    const run = new Set(seeds);
    for (let grew = true; grew;) {
      grew = false;
      for (const b of kerb) if (!run.has(b) && [...run].some((r) => b.t0 <= r.t1 + PLATE_GAP && r.t0 <= b.t1 + PLATE_GAP)) { run.add(b); grew = true; }
    }
    for (const b of run) b.plate = f.properties.Zone;
    plateStretches.push({ street: ws(seeds[0].p.Street), bays: other, plate: f.properties.Zone, n: run.size });
  }
  log(`${placed.filter((b) => b.school).length} paid bays along a school; ${plateStretches.length} stretches whose sign plate names another zone (${plateStretches.reduce((t, x) => t + x.n, 0)} bays)`);

  // 4. each bay's use and rules
  const paid = {}, paidKeys = new Map(), outWhy = [], useCount = {};
  const keyFor = (e) => { const k = JSON.stringify(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'p' + (paidKeys.size + 1)); paid['p' + paidKeys.size] = e; } return paidKeys.get(k); };
  for (const bay of placed) {
    let b = bayOf(bay.p.Zone, bay.ps);
    if (b.use === 'paid' && bay.school) b = { use: 'out', why: 'along a school (its Kiss & Go and crossing hours aren\'t in the data)' };
    else if (b.use === 'paid' && bay.plate) b = { use: 'out', why: 'its sign plate names another zone (a zone changed since the bays\' edit)' };
    const use = b.use === 'paid' ? 'paid' + b.zone : b.use;
    if (b.use === 'out') outWhy.push(b.why);
    const rules = b.use === 'out' ? null : rulesOf(b, keyFor);
    bay.use = use; bay.rules = rules; bay.rk = rules ? use + ' ' + JSON.stringify(rules) : use;
    useCount[use] = (useCount[use] || 0) + 1;
  }
  log(`bays by use ${JSON.stringify(useCount)}; out ${JSON.stringify(tally(outWhy, (x) => x))}`);

  // 5. each side's stretches by use and rule; per use, where it runs (useSpans); one rule per use, the one along most kerb
  const bySide = new Map();
  for (const bay of placed) {
    const k = bay.blk.id + '|' + bay.side;
    if (!bySide.has(k)) bySide.set(k, { uses: {}, hood: {} });
    const s = bySide.get(k);
    ((s.uses[bay.use] ||= {})[bay.rk] ||= { rules: bay.rules, st: [] }).st.push([bay.t0, bay.t1]);
    if (bay.hood) s.hood[bay.hood] = (s.hood[bay.hood] || 0) + (bay.t1 - bay.t0);
  }
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), entries = [];
    for (const [use, byRule] of Object.entries(s.uses)) for (const [rk, o] of Object.entries(byRule)) {
      const spans = useSpans(o.st, b.len);
      if (spans.length) entries.push({ use, rk, rules: o.rules, spans, len: spans.reduce((t, [a, z]) => t + z - a, 0) });
      else skipped.push({ side: k, street: b.name, why: `${use} under ${MIN_SPAN} m` });
    }
    const best = {};
    for (const e of entries) if (!best[e.use] || e.len > best[e.use].len) best[e.use] = e;
    const keep = Object.values(best);
    if (keep.length) sideOut.set(k, { s, kept: keep });
  }

  // 6. blocks out, cut where their sides' rules begin and end: on each piece each side takes its strictest rule covering half of it
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { paidA: 0, paidB: 0, paidC: 0, limit: 0, loading: 0 }, sideRows = [];
  let cutBlocks = 0, nSides = 0, blankPieces = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), [a, z] = cross.get(b);
    const hoodLen = {};
    for (const [, v] of sides) for (const [h, n] of Object.entries(v.s.hood)) hoodLen[h] = (hoodLen[h] || 0) + n;
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.kept.flatMap((e) => e.spans)));
    const pieces = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, d: [] }));
    const over = (spans, { p, q }) => spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
    for (const x of pieces) for (const [lr, v] of sides) {
      const e = v.kept.filter((k) => 2 * over(k.spans, x) >= x.q - x.p).sort((m, n) => RANK[n.use] - RANK[m.use])[0];
      if (e && e.use === 'out') blankPieces++;
      else if (e) x.d.push([lr, e]);
    }
    const runs = [];
    for (const x of pieces) {
      const sig = x.d.map(([lr, e]) => lr + e.rk).join(';'), last = runs[runs.length - 1];
      if (last && last.sig === sig) last.q = x.q; else runs.push({ ...x, sig });
    }
    const drawn = runs.filter((x) => x.d.length);
    if (drawn.length !== 1 || drawn[0].p > 0 || drawn[0].q < b.len) cutBlocks++;
    if (!b.name) continue;
    const hood = topOf(hoodLen), base = { s: b.name, l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(hood ? { h: hood } : {}) };
    let n = 0;
    for (const x of drawn) {
      const whole = drawn.length === 1 && x.p === 0 && x.q === b.len;
      const g = whole ? b.coords : sliceLine(xy, b.coords, x.p, x.q);
      const c = whole ? id : `${id}.${++n}`;
      out.push({ c, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d: x.d.map(([lr, e]) => [lr, compass(xy, b.coords, lr) + ' side', e.rules]) });
      for (const [lr, e] of x.d) {
        nSides++; counts[e.use]++;
        sideRows.push({ c, street: base.s, l: base.l, h: base.h || '', side: lr, label: compass(xy, b.coords, lr) + ' side', use: e.use, m: Math.round(x.q - x.p), g: g.map(([lo, la]) => [r6(lo), r6(la)]), rules: e.rules });
      }
    }
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides: ${JSON.stringify(counts)}; ${cutBlocks} blocks cut; ${blankPieces} piece sides left blank`);

  // the welcome card's neighbourhoods: the localities, framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const neighborhoods = Object.entries(byHood).sort(([p], [q]) => p.localeCompare(q)).map(([nm, pts]) => {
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
    _meta: { generated, sources: [SOURCES.bays.item, SOURCES.paystay.item, PAGES.fees, PAGES.feeSchedule, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of the City of Darwin\'s CBD Parking Spaces and PayStay Zones (CC BY 4.0, City of Darwin), with the fees of the City\'s Fees and Charges 2026/27; this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); paid sides (Zone A, B or C: flag 128, their rate, longest stay and zone at rule[7] in `paid`; stopped by public holidays, as the City says), 1/4P sides (flag 512 | 1, the time limit kind, 15 minutes at all times), loading zones (no parking for other cars, flag 32 | 1024, their 15 minutes in `paid`, at all times with flag 1); a side not listed is not in the data' },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { bays: fetched(SOURCES.bays.file), osm: fetched('osm-roads.json') }, edited });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const report = {
    generated,
    in: { bays: feats.length, edited, zones: tally(feats, (f) => ws(f.properties.Zone)), paystay: psFeats.length, paystayEdited: psEdited, osmWays: ways.length, blocks: blocks.length, localities: places.map((x) => x.name).sort() },
    dropped: tally(dropped, (x) => x),
    rules: {
      paid: 'A Zone A, B or C bay: paid in its zone\'s hours (flag 128), its rate, longest stay and zone line in the card, from the City\'s Fees and Charges 2026/27: Zone A $3.30 an hour Monday to Friday 8am to 5pm and $2.00 Saturday 8am to 2pm, 2 hours at most; Zone B $2.40 Monday to Friday 8am to 5pm, 3 hours at most; Zone C $2.00 Monday to Friday 8am to 5pm, $10.00 a day' + (ZONES.C.max ? `, ${ZONES.C.max / 60} hours at most` : ', no longest stay') + '. Every window stops on public holidays (the City: "Public holidays are FREE all day"). A Zone C bay in the one PayStay polygon priced as Zone B shows no price or longest stay',
      limit: 'A 1/4P bay (ZONE FREE SHORT TERM PARKING): free for 15 minutes at all times, public holidays too (the City: "time restrictions apply at all times"), the time limit kind (flag 512 | 1)',
      loading: LOADING_HOURS ? `A loading zone: no parking for other cars ${JSON.stringify(LOADING_HOURS)} (flag 32 | 1024), 15 minutes for goods vehicles, stopped by public holidays (r 318(3))` : 'A loading zone: no parking for other cars at all times (flag 32 | 1024 | 1: the data gives no hours, the stricter reading), 15 minutes for goods vehicles (the City\'s Parking Zones page)',
      holidays: 'The NT\'s public holidays (nt.gov.au) stop the paid zones (the City\'s Fees and Charges: "excludes public holidays") and any sign naming its days (Australian Road Rules r 318(3), NT Traffic Regulations Schedule 3); 1/4P bays hold at all times. Christmas Eve\'s and New Year\'s Eve\'s part days (7pm to midnight) and the Darwin Show Day (a regional holiday the City\'s pages don\'t name) are left out: rules stay in force',
      leftOut: { bays: tally(outWhy, (x) => x), schools: { streets: 'Lindsay Street, Smith Street', withinM: SCHOOL_M, schools: [...new Set(placed.filter((b) => b.school).map((b) => b.school))].sort() }, plateStretches, paystay: 'Bays in PayStay zones paid from 3:30pm only (Cavenagh Street and Lindsay Street): another rule holds before, not in the data', sweeping: 'The City\'s street sweeping layers give a frequency only (monthly, bi-monthly), no days or bans: not a parking rule' },
    },
    placement: { method: 'Each bay on the nearest block within 30 m that most of it lies along, favouring a block of its own street (the City\'s Street; another street only within 12 m) and one its long side runs along, on the side most of its outline lies; a bay within 2 m of the centreline is centre parking, left out. A side\'s rule of one use is drawn where its bays run 12 m or more, joined across 10 m gaps, run to the block\'s end within 10 m, all the block at 80% of its kerb; on each piece of a block a side takes its strictest rule covering half of it (a bay a car can\'t use, which leaves the piece blank, a loading zone, Zone A, B, C, 1/4P)',
      placedBays: placed.length, unplaced: tally(unplaced, (x) => x), byUse: useCount },
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why) },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, blankPieceSides: blankPieces,
      paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length, localities: neighborhoods.map((x) => x.name), segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/darwin/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

export const COVERS = ['Darwin CBD'];
export function cityJson({ bounds, neighborhoods = [], fetched, edited }) {
  const read = '2026-12-16';
  return {
    id: 'darwin', name: 'Darwin', region: 'Australia', tz: 'Australia/Darwin',
    center: [-12.4625, 130.8418], zoom: 16, bounds,   // the CBD: Smith Street Mall, Knuckey and Cavenagh Streets
    languages: ['en-AU'],
    neighborhoods,
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays, holidayRule: 'all',
    // most parking infringements (staying past the limit, not paying): NT Traffic Regulations 1999 reg 49(c); stopping where it's
    // prohibited (a yellow line, a loading zone without loading goods) reg 49(b), the yellow line's $50 on the City's page
    fine: '$40', tow: 'no', fineSource: PAGES.regulations,
    kindFines: { paid: '$40', disc: '$40', loading: '$50' },
    fineNote: 'Staying past the time limit or not paying: $40. Stopping where it\'s prohibited, a yellow line or a loading zone without a goods vehicle: $50. The NT Traffic Regulations (reg 49); a courtesy letter adds $42 after 14 days',
    agency: 'the City of Darwin', scheduleUrl: PAGES.fees,
    portal: 'https://www.arcgis.com/home/item.html?id=6f807097842e4ffa9fdd6639b7acaf31', currency: 'AUD',
    kinds: true,   // paid, time limited and loading zone sides (lib/city.js)
    // the time limit kind (lib/city.js 'disc', flag 512), without a disc: "Free for 15 min / Until 2:15pm"
    limit: { name: 'Time limit', about: 'free parking with a time limit' },
    sources: [
      { name: `CBD Parking Spaces (City of Darwin), last edited ${edited || '2025-10-27'}`, url: SOURCES.bays.item, license: 'CC BY 4.0, City of Darwin', derived: true, fetched: fetched.bays },
      { name: 'PayStay Zones (City of Darwin): the zones paid only from 3:30pm', url: SOURCES.paystay.item, license: 'CC BY 4.0, City of Darwin', derived: true, fetched: fetched.bays },
      { name: 'OpenStreetMap streets and localities (the blocks the bays are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'On-Street Parking Fees: the zones\' prices, hours and longest stays, 1/4P at all times (City of Darwin)', url: PAGES.fees, license: 'City of Darwin page', fetched: read },
      { name: 'Fees and Charges 2026/27: metered on-street car parking, "excludes public holidays" (City of Darwin)', url: PAGES.feeSchedule, license: 'City of Darwin', fetched: read },
      { name: 'City Parking Location Map: "Public holidays are FREE all day" (City of Darwin)', url: PAGES.map, license: 'City of Darwin page', fetched: read },
      { name: 'Parking Zones: loading zones, 1/4P, yellow lines and their $50 (City of Darwin)', url: PAGES.zones, license: 'City of Darwin page', fetched: read },
      { name: 'Traffic Regulations 1999 (NT), reg 49: parking infringement penalties (as in force at 28 May 2026)', url: PAGES.regulations, license: 'Law', fetched: read },
      { name: 'Traffic Regulations 1999 (NT), Schedule 3, Australian Road Rules r 179 and r 318: loading zones, signs on public holidays', url: PAGES.roadRules, license: 'Law', fetched: read },
      { name: 'NT public and regional holidays, 2026 and 2027 (NT Government)', url: PAGES.holidays, license: 'NT Government page', fetched: read },
    ],
    credit: 'Parking data: City of Darwin (CC BY 4.0). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.bays.item,
    paidNote: 'Pay at the meter (by plate, tap and go) or in the PayStay app, with the zone number on the sign · the sign shows its hours and time limit',
    paidAfterpass: 'Not paying, or staying past the time limit: a $40 fine. Free on Sundays and public holidays, and in Zones B and C on Saturdays, as the City says. The sign at the kerb wins.',
    discAfterpass: '1/4P: free for 15 minutes, at all times, public holidays too. Staying longer: a $40 fine. The sign at the kerb wins.',
    loadingAfterpass: 'Loading zone: only for goods vehicles (trucks, vans and utes) loading or unloading, 15 minutes at most, or with the City\'s permit. Any other car stopped there: a $50 fine. The sign at the kerb wins.',
    // what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs)
    covers: COVERS,
    cardNote: 'The City of Darwin\'s CBD bays: Zones A, B and C, 1/4P and loading zones',
    words: {
      title: 'Darwin Parking Map: CBD Zones A, B and C | CURB',
      what: 'parking rules',
      tagline: 'the paid zones, 1/4P bays and loading zones of the City of Darwin\'s CBD',
      owner: 'City', source: 'the City of Darwin\'s open data',
      rule: 'CURB\'s Darwin covers the City of Darwin\'s CBD, bay by bay: Zone A ($3.30 an hour, 2 hours at most, Monday to Friday 8am to 5pm, and $2.00 on Saturdays 8am to 2pm), Zone B ($2.40 an hour, 3 hours at most) and Zone C ($2.00 an hour, $10.00 a day), both Monday to Friday 8am to 5pm; free 1/4P bays, 15 minutes at all times; and loading zones. Parking is free on Sundays and public holidays.',
      afterpass: 'Paid zones and 1/4P: a $40 fine past the time limit or without paying. Loading zones: only for goods vehicles loading, 15 minutes at most; a $50 fine for any other car.',
      when: 'Zones A, B and C are paid Monday to Friday 8am to 5pm, and Zone A also on Saturdays 8am to 2pm; after 5pm, on Sundays and on public holidays parking in them is free. 1/4P bays hold at all times.',
      dataNotes: 'Every bay comes from the City of Darwin\'s CBD Parking Spaces (CC BY 4.0), the layer its own parking map draws, put on its side of the OpenStreetMap street; prices, hours and longest stays from the City\'s Fees and Charges 2026/27. The City publishes no yellow lines or no stopping zones, so the map has none: a kerb the map leaves blank is not in the data, not free. Left out: motorcycle, bus, taxi, disability and permit bays, the 30 and 15 minute bays on Harry Chan Avenue, the Zone B bays of Cavenagh and Lindsay Streets paid only from 3:30pm, the paid bays along the schools of Lindsay and Smith Streets (their drop-off hours aren\'t in the data), and four stretches whose signs name another zone than the data.',
      alerts: 'Alerts and calendar reminders run on Darwin time. Paid and 1/4P bays have none: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On the Northern Territory\'s public holidays, Picnic Day among them, parking in Zones A, B and C is free all day, as the City says, and a sign that names its days doesn\'t apply (Road Rule 318). 1/4P bays still hold. The Darwin Show Day is a regional holiday the City\'s pages don\'t name: CURB keeps its rules. CURB\'s colours already know.',
      faq: [
        ['What does CURB cover in Darwin?', 'The City of Darwin\'s CBD, bay by bay, from the City\'s own data: the paid Zones A, B and C, the free 1/4P bays and the loading zones, from the Esplanade to McMinn Street. Off-street car parks, Cullen Bay, the Waterfront and the suburbs aren\'t in it: check the signs there.'],
        ['Is parking free on public holidays in Darwin?', 'Yes, in Zones A, B and C: the City says public holidays are free all day, as are Sundays, and Zones B and C on Saturdays. 1/4P bays still hold you to 15 minutes. The Darwin Show Day is a regional holiday the City\'s pages don\'t name, so CURB keeps the zones paid that day.'],
        ['What are Darwin\'s parking zones?', 'Zone A, around Smith Street Mall, is $3.30 an hour, 2 hours at most, Monday to Friday 8am to 5pm, and $2.00 on Saturdays 8am to 2pm. Zone B is $2.40 an hour, 3 hours at most, and Zone C, at the CBD\'s edge, $2.00 an hour or $10.00 a day, both Monday to Friday 8am to 5pm. Pay at the meter or in PayStay, with the zone number on the sign.'],
        ['Does CURB show yellow lines in Darwin?', 'No. The City publishes no data on its yellow lines or no stopping zones, so the map leaves those kerbs blank. A blank kerb isn\'t free: read the signs. Stopping on a yellow line is a $50 fine.'],
      ],
    },
    og: { h1: 'Know where to<br>park in Darwin', sub: 'The City of Darwin\'s paid zones, 1/4P bays and loading zones, street by street.',
      from: 'from City of Darwin open data', no: '2P', days: 'MON – FRI', time: '8 <small>AM</small> <span class="to">–</span> 5 <small>PM</small>',
      tow: 'ZONE A', plate: '$3.30 an hour <em>to 5pm</em>' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
