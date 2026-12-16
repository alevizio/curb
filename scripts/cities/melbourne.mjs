#!/usr/bin/env node
// Melbourne (the City of Melbourne, Victoria) for CURB (research in docs/multi-city/melbourne.md), in Australian English
// (lib/i18n-gb.js, 'en-AU', as Brisbane, Sydney, Perth and the Gold Coast). Builds data/melbourne/ from:
//
//   1. The City's "Sign plates located in each Parking zone" (its own portal, CC BY 4.0, credit "City of Melbourne"): 1,821 plates in
//      622 parking zones, each with its days ("Mon-Fri"), start and finish times and a code: MP2P (a 2 hour meter), 2P (2 hours free),
//      LZ30 (a loading zone, 30 minutes), QP (15 minutes), FP1P (1 hour free). Codes the City doesn't define (PP, SP, DP2P, FP15) leave
//      their zone out.
//   2. The City's "On-street Parking Bay Sensors" (CC BY 4.0): 6,324 in-ground sensors, each a point on its kerb with its parking zone.
//      They place each zone's rule on its side of the street; a zone with no sensor has no side and is left out.
//   3. The City's "Parking zones linked to street segments" (CC BY 4.0): each zone's street, to put its sensors on the right block.
//   4. The City's pages: its kerbside fees (inside the central city $7.30 an hour on weekdays before 7pm, $4.20 after and at weekends;
//      outside it $4.20 and $2.10), its parking signs and rules (the public holiday rule, and the day in lieu), its fines ($104 to $209)
//      and its towing page.
//   5. OpenStreetMap (ODbL) for the street centrelines (a block is an OSM road cut at every junction) and the localities.
//      data/melbourne/segments.json is a derived database of OpenStreetMap (its _meta).
//
// The rules (docs/multi-city/melbourne.md): the Road Safety Road Rules 2017 r 318, which the City words "If any day of the week is
// stated on the parking sign, that sign doesn't apply on a public holiday"; the City applies it on a weekend public holiday and on its
// day in lieu. A zone whose plates leave a weekday hole (a 4pm to 7pm gap, a 10am start) is left out: the City's own example is a
// "No stopping 4pm-7pm Mon-Fri" plate, and no plate of that kind (clearway, no stopping, no parking) is in the data (owner, 2026-12-15:
// a wrong "free" costs a fine or a tow). Time zone Australia/Melbourne (daylight saving, the first Sunday of October to the first
// Sunday of April).
//
// Run: node scripts/cities/melbourne.mjs [--refresh]   (inputs cached in private/cache/melbourne/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, compass, cacheIn, fetchRetry, OVERPASS, inRing } from './france.mjs';
import { blocksOf } from './barcelona.mjs';
import { cutsOf, sliceLine, crossNames } from './lisbon.mjs';
import { FLAG, nameKey } from './brisbane.mjs';
import { frame, blockGrid } from './dutch-curbs.mjs';
import { useSpans, RANK as PERTH_RANK, MIN_SPAN, MIN_ROAD, LOADING, ringsOf } from './perth.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/melbourne/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/melbourne/';
const log = (...a) => console.error('[melbourne]', ...a);
const cached = cacheIn(CACHE, log);

const PORTAL = 'https://data.melbourne.vic.gov.au/';
const API = PORTAL + 'api/explore/v2.1/catalog/datasets/';
export const SOURCES = {
  plates: { file: 'sign-plates-located-in-each-parking-zone.json', id: 'sign-plates-located-in-each-parking-zone' },
  links: { file: 'parking-zones-linked-to-street-segments.json', id: 'parking-zones-linked-to-street-segments' },
  sensors: { file: 'on-street-parking-bay-sensors.json', id: 'on-street-parking-bay-sensors' },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
export const pageOf = (id) => `${PORTAL}explore/dataset/${id}/`;
// the City's pages behind the rules, the fees and the fines (read 16 December 2026, UTC)
const COM = 'https://www.melbourne.vic.gov.au/';
export const PAGES = {
  fees: COM + 'kerbside-parking-and-fees',
  signs: COM + 'parking-signs-and-rules',
  fines: COM + 'parking-fines',
  towed: COM + 'towed-and-impounded-vehicles',
  holidays2026: 'https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2026',
  holidays2027: 'https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2027',
  roadRules: 'https://www.legislation.vic.gov.au/in-force/statutory-rules/road-safety-road-rules-2017',
  fixedPenalties: 'https://www.merri-bek.vic.gov.au/my-council/news-and-publications/news/parking-fines-refund-scheme2/',
};

// ---------- the plates' codes ------------------------------------------------------------------------------------------------------

/**
 * A plate's code → { kind: 'paid' | 'limit' | 'loading', max (minutes) } or { why }. From the City's documentation of the dataset:
 * "Restrictions_display indicates the parking period in hours, unless specific codes are used: FP1P Free Parking 1 hour, MP2P Meter
 * Parking 2 hours limit, LZ30 Loading Zone 30 minutes limit, QP Quarter Parking (15 minutes)". So MP<n>P is a meter with an n hour
 * limit and FP<n>P n hours free. A plain "2P" gives the limit only, not whether it is paid: Street View found zones typed "1P" and
 * "2P" signed "1P METER" (Leveson Street, zone 7739) and "2P METER AREA 968" (Waterfront Way, zone 7232), with free hours the plates
 * leave out, so they are left out, as is QP (15 minutes, paid or not). PP, SP and DP2P are not defined, nor FP15: left out.
 */
// a code the signs contradicted, left out until the City confirms it (owner pick 2026-12-16, "Launch without them"): Leicester Street's
// zone 7056 and Elizabeth Street's 7393, typed MP3P, are signed "2P METER" in Street View
export const UNCONFIRMED = new Set(['MP3P']);
export function codeOf(display) {
  const s = ws(display).toUpperCase();
  let m;
  if (UNCONFIRMED.has(s)) return { why: `a code the signs contradict, until the City confirms it (${s}: Leicester Street signed 2P METER)` };
  if ((m = /^MP(\d+)P$/.exec(s))) return { kind: 'paid', max: +m[1] * 60 };
  if ((m = /^FP(\d+)P$/.exec(s))) return { kind: 'limit', max: +m[1] * 60 };
  if ((m = /^LZ(\d+)$/.exec(s))) return { kind: 'loading', max: +m[1] };
  if (/^(\d+P|QP)$/.test(s)) return { why: `a time limit whose code doesn't say whether it is paid (${s})` };
  return { why: `a code the City doesn't define (${s || 'none'})` };
}
const DAYS = { 'Mon-Fri': [1, 2, 3, 4, 5], 'Mon-Sat': [1, 2, 3, 4, 5, 6], 'Mon-Sun': [1, 2, 3, 4, 5, 6, 0], 'Mon-Thu': [1, 2, 3, 4],
  'Sat-Sun': [6, 0], Sat: [6], Sun: [0], Fri: [5] };
/** A plate's days → JavaScript weekdays; a spelling this build doesn't know fails the build (the dataset changed). */
export function daysOf(s) {
  const d = DAYS[ws(s)];
  if (!d) throw new Error(`plate days "${s}": a spelling this build doesn't know`);
  return d;
}
/** "07:30:00" → 7.5; "23:59:59" → 24 (the end of the day). */
export const hourOf = (t) => { const [h, m, s] = String(t).split(':').map(Number); const v = h + (m || 0) / 60 + (s || 0) / 3600; return v > 23.99 ? 24 : Math.round(v * 60) / 60; };

// ---------- a zone's week --------------------------------------------------------------------------------------------------------

const WEEKDAYS = [1, 2, 3, 4, 5];
export const DAY_START = 7.5, DAY_END = 18.5;   // a weekday's plates must reach from 7:30am (or before) to 6:30pm (or after)
/**
 * A zone's plates → its week: { days: { dow: [{ from, to, kind, max, everyDay }] } } (each day's windows, cut where its plates begin
 * and end), or { why } when it is left out:
 *  - a plate with a code the City doesn't define (codeOf);
 *  - two plates of different kinds at once (bays of different rules in one zone: which is where, the data doesn't say); two of one
 *    kind with different limits take the shorter (the stricter, "MP2P" and "MP4P" over the same hours);
 *  - a weekday the plates leave a hole in, or start after 7:30am or end before 6:30pm, or one they leave out while naming others: a
 *    rule the data doesn't carry (a clearway, no stopping, no parking: the City's example "No stopping 4pm-7pm Mon-Fri") fills it,
 *    so a free hour there could be a fine or a tow. A hole on a weekend day too. Saturday ending at 12:30pm, or Sunday free, is the
 *    signs' usual week.
 * `everyDay`: a plate naming every day (Mon-Sun): kept in force on public holidays (flag 1), the stricter reading.
 */
export function weekOf(plates) {
  const wins = [];
  for (const p of plates) {
    const c = codeOf(p.restriction_display);
    if (c.why) return { why: c.why };
    const from = hourOf(p.time_restrictions_start), to = hourOf(p.time_restrictions_finish);
    if (!(from < to)) return { why: `hours ${p.time_restrictions_start} to ${p.time_restrictions_finish}` };
    wins.push({ days: daysOf(p.restriction_days), from, to, ...c, everyDay: ws(p.restriction_days) === 'Mon-Sun' });
  }
  const days = {};
  for (let d = 0; d < 7; d++) {
    const on = wins.filter((w) => w.days.includes(d));
    if (!on.length) continue;
    const cuts = [...new Set(on.flatMap((w) => [w.from, w.to]))].sort((a, b) => a - b), out = [];
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i], over = on.filter((w) => w.from < b && w.to > a);
      if (!over.length) continue;
      if (new Set(over.map((w) => w.kind)).size > 1) return { why: 'bays of different rules in one zone (two at once)' };
      out.push({ from: a, to: b, kind: over[0].kind, max: Math.min(...over.map((w) => w.max)), everyDay: over.some((w) => w.everyDay) });
    }
    // windows that meet and read the same, one window
    const merged = [];
    for (const w of out) { const l = merged[merged.length - 1]; if (l && l.to === w.from && l.kind === w.kind && l.max === w.max && l.everyDay === w.everyDay) l.to = w.to; else merged.push({ ...w }); }
    days[d] = merged;
  }
  for (const [d, dayWins] of Object.entries(days)) for (let i = 1; i < dayWins.length; i++) if (dayWins[i].from > dayWins[i - 1].to) return { why: 'a hole in a day (a rule the data doesn\'t carry)', day: +d };
  const named = WEEKDAYS.filter((d) => days[d]);
  if (!named.length) return { why: 'no weekday plates (a rule the data doesn\'t carry on weekdays)' };
  if (named.length < 5) return { why: 'plates on some weekdays only (a rule the data doesn\'t carry on the others)' };
  for (const d of WEEKDAYS) {
    const w = days[d];
    if (w[0].from > DAY_START) return { why: 'a weekday starting after 7:30am (a rule the data doesn\'t carry before it)' };
    if (w[w.length - 1].to < DAY_END) return { why: 'a weekday ending before 6:30pm (a rule the data doesn\'t carry after it)' };
  }
  return { days };
}
/** A week's use: 'paid', 'limit', 'loading', 'paidlim' (paid, then time limited), 'paidload' (paid, then a loading zone), or { why }
 *  for a loading zone that is time limited at other hours (no view for it yet). */
export function useOf(week) {
  const kinds = new Set(Object.values(week.days).flat().map((w) => w.kind));
  const k = [...kinds].sort().join('+');
  return { paid: 'paid', limit: 'limit', loading: 'loading', 'limit+paid': 'paidlim', 'loading+paid': 'paidload' }[k]
    || { why: k === 'limit+loading' ? 'a loading zone at some hours, time limited at others (no view for it)' : 'paid, time limited and a loading zone (no view for it)' };
}

// ---------- the fees (the City's kerbside fees page, read 16 December 2026) ------------------------------------------------------

/** Inside the central city: $7.30 an hour on weekdays before 7pm (peak), $4.20 after 7pm and at weekends (off-peak); outside it $4.20
 *  and $2.10. "Within Southbank, off-peak rates begin at 4pm on weekdays." */
export const FEES = { central: { peak: 7.3, off: 4.2 }, outside: { peak: 4.2, off: 2.1 } };
export const PEAK_END = 19, SOUTHBANK_PEAK_END = 16;
const money = (v) => '$' + v.toFixed(2);
/** The central city on the City's map ("the Hoddle Grid between Spencer and Spring streets. To the north, the area extends to Dudley,
 *  William and Victoria streets. To the south, the area extends to Clarendon Street, City Road, Southbank Boulevard and St Kilda Road.
 *  To the west, the area includes Siddeley Street in Docklands"), traced along those streets' centrelines in OpenStreetMap, the block
 *  of Batman, King and Jeffcott streets left out as the map does. [lon, lat], clockwise from Spencer and Dudley streets. */
export const CENTRAL = [[144.95000, -37.81013], [144.95495, -37.80846], [144.95368, -37.80567], [144.97070, -37.80750], [144.97290, -37.81088],
  [144.97490, -37.81528], [144.96745, -37.81750], [144.97010, -37.82329], [144.96407, -37.82260], [144.95810, -37.82765], [144.95607, -37.82345],
  [144.95160, -37.82230], [144.95521, -37.82169], [144.95507, -37.82108], [144.95094, -37.81210], [144.95343, -37.81140], [144.95294, -37.81034],
  [144.95045, -37.81103]];
export const EDGE_M = 20;   // a block this close to the central city's edge (its own streets) has no price: which rate, the map can't tell
/** Where a block lies: 'central', 'outside', or 'edge' (along the central city's boundary streets). */
export function feeAreaOf(pt, xy) {
  const [px, py] = xy(pt), ring = CENTRAL.map(xy);
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    d = Math.min(d, Math.hypot(px - ax - s * dx, py - ay - s * dy));
  }
  return d < EDGE_M ? 'edge' : inRing(pt, CENTRAL) ? 'central' : 'outside';
}
/** A paid window's card entry: its rate by area and time (the peak until 7pm on weekdays, 4pm in Southbank; a window across that
 *  hour gives both, "$4.20 to $7.30"), its longest stay, the area's line. On the central city's edge, no price. */
export function paidEntry({ area, southbank, day, from, to, max }) {
  const zone = area === 'central' ? 'Central city' : area === 'outside' ? 'Outside the central city' : '';
  if (area === 'edge') return { max, zone: 'On the central city\'s edge: the price on the meter' };
  const f = FEES[area], end = southbank ? SOUTHBANK_PEAK_END : PEAK_END, weekday = day >= 1 && day <= 5;
  const peak = weekday && from < end, off = !weekday || to > end;
  const rate = peak && off ? [money(f.off), money(f.peak)] : peak ? money(f.peak) : money(f.off);
  return { rate, max, zone: [zone, southbank ? 'Southbank: off-peak from 4pm' : ''].filter(Boolean).join(' · ') };
}
/** A week's windows cut where the rate changes (7pm on weekdays, 4pm in Southbank), so each paid rule carries its own price. */
export function cutAtRates(wins, day, southbank) {
  const end = southbank ? SOUTHBANK_PEAK_END : PEAK_END;
  if (!(day >= 1 && day <= 5)) return wins;
  return wins.flatMap((w) => (w.kind === 'paid' && w.from < end && w.to > end ? [{ ...w, to: end }, { ...w, from: end }] : [w]));
}

// ---------- holidays ---------------------------------------------------------------------------------------------------------------

/** Victoria's public holidays, 2026 and 2027, typed from Business Victoria's pages (2026 updated 21 May 2026; 2027 updated 2 December
 *  2025): the additional days it lists (Boxing Day 2026 on a Saturday, Christmas and Boxing Day 2027 on a weekend) and the weekend
 *  holidays themselves, both of which the City treats as public holidays ("Melbourne City Council has decided to apply public holiday
 *  parking rules on the public holiday and the day in lieu"). Anzac Day has no replacement day. The Friday before the 2027 AFL Grand
 *  Final is "Subject to AFL schedule": left out until it is set (its signs kept in force: the stricter reading). */
export const HOLIDAYS = {
  '2026-01-01': 'New Year\'s Day', '2026-01-26': 'Australia Day', '2026-03-09': 'Labour Day', '2026-04-03': 'Good Friday',
  '2026-04-04': 'Saturday before Easter Sunday', '2026-04-05': 'Easter Sunday', '2026-04-06': 'Easter Monday', '2026-04-25': 'Anzac Day',
  '2026-06-08': 'King\'s Birthday', '2026-09-25': 'Friday before the AFL Grand Final', '2026-11-03': 'Melbourne Cup',
  '2026-12-25': 'Christmas Day', '2026-12-26': 'Boxing Day', '2026-12-28': 'Boxing Day (additional day)',
  '2027-01-01': 'New Year\'s Day', '2027-01-26': 'Australia Day', '2027-03-08': 'Labour Day', '2027-03-26': 'Good Friday',
  '2027-03-27': 'Saturday before Easter Sunday', '2027-03-28': 'Easter Sunday', '2027-03-29': 'Easter Monday', '2027-04-25': 'Anzac Day',
  '2027-06-14': 'King\'s Birthday', '2027-11-02': 'Melbourne Cup', '2027-12-25': 'Christmas Day', '2027-12-26': 'Boxing Day',
  '2027-12-27': 'Christmas Day (additional day)', '2027-12-28': 'Boxing Day (additional day)',
};

// ---------- a zone's rules ---------------------------------------------------------------------------------------------------------

const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
const byDay = (a, b) => (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]);
/** A zone's week → its rules: each window on its day, flag 128 paid (its price at rule[7]), 512 time limited (its longest stay), 32 |
 *  LOADING a loading zone's (its limit); every plate names its days, so each stops on public holidays (r 318) but a Mon-Sun one's
 *  (flag 1). `keyOf(window, day)` gives the window's entry in segments.json `paid`. */
export function rulesOf(week, { keyOf, southbank = false }) {
  const rules = [];
  for (const [d, wins] of Object.entries(week.days)) for (const w of cutAtRates(wins, +d, southbank)) {
    const flag = w.kind === 'loading' ? FLAG.NO_PARKING | LOADING : w.kind === 'paid' ? FLAG.PAID : 512;
    rules.push([+d, hh(w.from), hh(w.to), 31, 0, flag | (w.everyDay ? FLAG.NOT_SUSPENDED : 0), 0, keyOf(w, +d)]);
  }
  return rules.sort(byDay);
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const LAT0 = -37.81, LON0 = 144.96;
const F = frame(LAT0, LON0), xy = F.xy;
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
const BOX = '-37.86,144.89,-37.77,145.00';   // the City of Melbourne, with a margin
const roadsQ = `[out:json][timeout:900];(way["highway"~"^(${ROADS})$"](${BOX});way["highway"="service"]["name"](${BOX}););out body geom;`;
const placesQ = `[out:json][timeout:300];rel["boundary"="administrative"]["admin_level"~"^(9|10)$"](${BOX});out geom;`;
export const BAY_HALF = 3;   // a sensor marks a bay's middle: its bay is 3 m either side (Melbourne's parallel bays are about 6 m)
export const MAX_D = 30, OTHER_D = 12;   // a sensor on its zone's street within 30 m, another street's within 12 m
export const ONE_WAY_D = 0.5;           // a sensor this close to a one-way carriageway's line has no side
// a sensor silent for longer than this before the newest reading is left out: the City's sensor upgrade removes bays with their
// sensors, which stay listed (Royal Parade's zone 7800: five sensors last heard in January 2025 under a kerb Street View shows
// signed "LOADING ZONE 30 MIN" and no stopping, where the plates' zone is now metered elsewhere)
export const LIVE_DAYS = 120;
// a stricter rule wins where two meet on a kerb (perth.mjs RANK): a zone left out (the kerb stays blank rather than read free), a
// loading zone, paid then a loading zone, paid, paid then time limited, a time limit
export const RANK = { ...PERTH_RANK, paidload: 6.5 };

async function overpassQ(q) {
  const urls = ['https://overpass-api.de/api/interpreter', 'https://z.overpass-api.de/api/interpreter', ...OVERPASS.slice(1)];
  for (let round = 0; round < 12; round++) for (const url of urls) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no elements`);
    } catch (e) { log(`${url}: ${e.message}`); }
    await new Promise((res) => setTimeout(res, 5000 * Math.min(round + 1, 6)));
  }
  throw new Error('no Overpass instance answered');
}
const exportOf = (id) => async () => (await fetchRetry(`${API}${id}/exports/json`, {}, { log })).text();
const metaOf = (id) => async () => (await fetchRetry(`${API}${id}`, {}, { log })).text();

async function main() {
  const refresh = process.argv.includes('--refresh');
  const plates = JSON.parse(await cached(SOURCES.plates.file, exportOf(SOURCES.plates.id), refresh));
  const links = JSON.parse(await cached(SOURCES.links.file, exportOf(SOURCES.links.id), refresh));
  const sensors = JSON.parse(await cached(SOURCES.sensors.file, exportOf(SOURCES.sensors.id), refresh));
  if (plates.length < 1500 || !['parkingzone', 'restriction_days', 'time_restrictions_start', 'time_restrictions_finish', 'restriction_display'].every((k) => k in plates[0])) throw new Error(`plates: ${plates.length}, or a field is missing (the dataset changed)`);
  if (sensors.length < 5000 || !['zone_number', 'kerbsideid', 'location'].every((k) => k in sensors[0])) throw new Error(`sensors: ${sensors.length}, or a field is missing (the dataset changed)`);
  const meta = {};
  for (const k of ['plates', 'links', 'sensors']) {
    const m = JSON.parse(await cached(`meta-${SOURCES[k].id}.json`, metaOf(SOURCES[k].id), refresh)).metas.default;
    if (!/creativecommons\.org\/licenses\/by\/4\.0/.test(m.license_url || '')) throw new Error(`${SOURCES[k].id}: licence ${m.license} ${m.license_url} (not CC BY 4.0 any more)`);
    meta[k] = { modified: (m.modified || '').slice(0, 10), processed: (m.data_processed || '').slice(0, 10), records: m.records_count };
  }
  const osmWays = JSON.parse(await cached('osm-roads.json', () => overpassQ(roadsQ), refresh)).elements;
  const rels = JSON.parse(await cached('osm-localities.json', () => overpassQ(placesQ), refresh)).elements.filter((e) => e.type === 'relation' && e.tags && e.tags.name);
  const places = rels.map((r) => ({ name: r.tags.name, rings: ringsOf(r) })).filter((p) => p.rings.length);
  const localityAt = (pt) => places.find((p) => p.rings.some((ring) => inRing(pt, ring)))?.name || '';

  // 1. each zone's week and use
  const byZone = new Map();
  for (const p of plates) { if (!byZone.has(p.parkingzone)) byZone.set(p.parkingzone, []); byZone.get(p.parkingzone).push(p); }
  const zones = new Map(), zoneOut = [];
  for (const [z, ps] of byZone) {
    const week = weekOf(ps), use = week.why ? null : useOf(week);
    const why = week.why || (use && use.why) || null;
    zones.set(z, why ? { why } : { week, use });
    if (why) zoneOut.push(why);
  }
  const codes = tally(plates, (p) => ws(p.restriction_display));
  log(`${plates.length} plates in ${byZone.size} zones; ${byZone.size - zoneOut.length} read; out ${JSON.stringify(tally(zoneOut, (x) => x))}`);

  // 2. each sensor on its block side: the nearest block within 30 m of its zone's street (the zone's links), another street's within
  // 12 m; not past the block's ends (a bay round the corner), nor within 2 m of the centreline (centre parking)
  const blocks = blocksOf(osmWays).filter((b) => b.name), near = blockGrid(blocks, F), blockById = new Map(blocks.map((b) => [b.id, b]));
  const wayTags = new Map(osmWays.map((w) => [w.id, w.tags || {}]));
  for (const b of blocks) { b.len = F.lineLen(b.coords); b.key = nameKey(b.name); b.oneway = /^(yes|-1)$/.test(wayTags.get(b.way)?.oneway || ''); }
  const zoneStreets = new Map();
  for (const l of links) { if (!zoneStreets.has(l.parkingzone)) zoneStreets.set(l.parkingzone, new Set()); zoneStreets.get(l.parkingzone).add(nameKey(l.onstreet)); }
  const placed = [], unplaced = [];
  const newest = Math.max(...sensors.map((s) => Date.parse(s.lastupdated) || 0)), live = (s) => Date.parse(s.lastupdated) >= newest - LIVE_DAYS * 864e5;
  for (const s of sensors) {
    if (!live(s)) { unplaced.push(`silent for over ${LIVE_DAYS} days (a bay that may be gone)`); continue; }
    const pt = [s.location.lon, s.location.lat], own = zoneStreets.get(s.zone_number) || new Set();
    let best = null;
    for (const b of near(pt, MAX_D)) {
      const a = F.along(pt, b.coords);
      if (!a || a.d > MAX_D || a.t < 0.5 || a.t > b.len - 0.5) continue;
      const same = own.has(b.key);
      if (!same && a.d > OTHER_D) continue;
      const score = a.d * (same ? 1 : 3);
      if (!best || score < best.score) best = { score, b, a };
    }
    if (!best) { unplaced.push('no street within 30 m'); continue; }
    // (a two-way street's centreline: centre parking; a one-way carriageway is drawn in its lane, so a bay beside it can lie closer
    // (the CBD's streets, each direction a way of its own either side of the tram tracks): its side holds from ONE_WAY_D)
    if (best.a.d < (best.b.oneway ? ONE_WAY_D : MIN_ROAD)) { unplaced.push(best.b.oneway ? 'on a one-way carriageway\'s line (no side)' : 'in the middle of the road'); continue; }
    placed.push({ zone: s.zone_number, pt, blk: best.b, side: best.a.side, t0: best.a.t - BAY_HALF, t1: best.a.t + BAY_HALF, hood: localityAt(pt) });
  }
  log(`${sensors.length} sensors; placed ${placed.length}; not placed ${JSON.stringify(tally(unplaced, (x) => x))}`);

  // 3. each side's stretches by zone: a zone with no plates or left out is 'out' (its kerb stays blank, and no neighbour's rule runs
  // over it); each zone where it runs (useSpans), its own bays kept (`st`) to tell two zones of one use apart
  const bySide = new Map();
  for (const s of placed) {
    const z = zones.get(s.zone), use = !z ? 'out' : z.why ? 'out' : z.use;
    const k = s.blk.id + '|' + s.side;
    if (!bySide.has(k)) bySide.set(k, { uses: {}, hood: {} });
    const side = bySide.get(k);
    ((side.uses[use] ||= {})[use === 'out' ? 'out' : s.zone] ||= { zone: s.zone, st: [] }).st.push([s.t0, s.t1]);
    if (s.hood) side.hood[s.hood] = (side.hood[s.hood] || 0) + 1;
  }
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), entries = [];
    for (const [use, byZ] of Object.entries(s.uses)) for (const o of Object.values(byZ)) {
      const spans = useSpans(o.st, b.len);
      if (spans.length) entries.push({ use, zone: o.zone, spans, st: o.st });
      else skipped.push({ side: k, why: `${use} under ${MIN_SPAN} m` });
    }
    if (entries.length) sideOut.set(k, { s, kept: entries });
  }

  // 4. blocks out, cut where their sides' rules begin and end: on each piece each side takes its strictest rule covering half of it
  const paid = {}, paidKeys = new Map();
  const keyFor = (e) => { const k = JSON.stringify(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'p' + (paidKeys.size + 1)); paid['p' + paidKeys.size] = e; } return paidKeys.get(k); };
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { paid: 0, paidlim: 0, paidload: 0, limit: 0, loading: 0 }, sideRows = [], areaCount = {};
  let cutBlocks = 0, nSides = 0, blankPieces = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), [a, z] = cross.get(b);
    const hoodN = {};
    for (const [, v] of sides) for (const [h, n] of Object.entries(v.s.hood)) hoodN[h] = (hoodN[h] || 0) + n;
    const hoodName = topOf(hoodN), southbank = hoodName === 'Southbank';
    const midPt = sliceLine(xy, b.coords, b.len / 2 - 0.5, b.len / 2 + 0.5)[0] || b.coords[Math.floor(b.coords.length / 2)];
    const area = feeAreaOf(midPt, xy);
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.kept.flatMap((e) => e.spans)));
    const pieces = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, d: [] }));
    const over = (spans, { p, q }) => spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
    // (the strictest use; of two zones of one use, the one whose own bays lie along more of the piece)
    for (const x of pieces) for (const [lr, v] of sides) {
      const e = v.kept.filter((k) => 2 * over(k.spans, x) >= x.q - x.p).sort((m, n) => RANK[n.use] - RANK[m.use] || over(n.st, x) - over(m.st, x))[0];
      if (e && e.use === 'out') blankPieces++;
      else if (e) x.d.push([lr, e]);
    }
    const runs = [];
    for (const x of pieces) {
      const sig = x.d.map(([lr, e]) => lr + e.zone).join(';'), last = runs[runs.length - 1];
      if (last && last.sig === sig) last.q = x.q; else runs.push({ ...x, sig });
    }
    const drawn = runs.filter((x) => x.d.length);
    if (drawn.length !== 1 || drawn[0].p > 0 || drawn[0].q < b.len) cutBlocks++;
    const hood = hoodName === 'Melbourne' ? 'Melbourne CBD' : hoodName;
    const base = { s: b.name, l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(hood ? { h: hood } : {}) };
    const rulesFor = (zone) => rulesOf(zones.get(zone).week, { southbank, keyOf: (w, d) => keyFor(w.kind === 'paid'
      ? paidEntry({ area, southbank, day: d, from: w.from, to: w.to, max: w.max }) : { max: w.max }) });
    let n = 0;
    for (const x of drawn) {
      const whole = drawn.length === 1 && x.p === 0 && x.q === b.len;
      const g = whole ? b.coords : sliceLine(xy, b.coords, x.p, x.q);
      const c = whole ? id : `${id}.${++n}`;
      const d = x.d.map(([lr, e]) => [lr, compass(xy, b.coords, lr) + ' side', rulesFor(e.zone)]);
      out.push({ c, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d });
      for (const [lr, e] of x.d) {
        nSides++; counts[e.use]++;
        if (/paid/.test(e.use)) areaCount[area] = (areaCount[area] || 0) + 1;
        sideRows.push({ c, street: base.s, l: base.l, h: base.h || '', side: lr, label: compass(xy, b.coords, lr) + ' side', use: e.use, zone: e.zone, area,
          m: Math.round(x.q - x.p), mid: g[Math.floor(g.length / 2)], plates: byZone.get(e.zone).map((p) => `${p.restriction_display} ${p.restriction_days} ${p.time_restrictions_start.slice(0, 5)}-${p.time_restrictions_finish.slice(0, 5)}`) });
      }
    }
  }
  out.sort((p, q) => p.c.localeCompare(q.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides: ${JSON.stringify(counts)}; paid sides by fee area ${JSON.stringify(areaCount)}; ${cutBlocks} blocks cut; ${blankPieces} piece sides left blank`);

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
    _meta: { generated, sources: [pageOf(SOURCES.plates.id), pageOf(SOURCES.sensors.id), pageOf(SOURCES.links.id), PAGES.fees, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of the City of Melbourne\'s sign plates, parking zones and bay sensors (CC BY 4.0, City of Melbourne), with the fees of the City\'s page; this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); a parking zone\'s rules on the kerb its bay sensors lie on: metered sides (flag 128, the hour\'s price, the longest stay and the fee area at rule[7] in `paid`), time limited sides (flag 512, the time limit kind, the longest stay in `paid`), metered sides free with their time limit at other hours (128 and 512), loading zones (no parking for other cars in their hours, flag 32 | 1024, their limit in `paid`), metered sides that are a loading zone at other hours (128 and 32 | 1024); every plate names its days, so a rule stops on public holidays (Road Safety Road Rules 2017 r 318, the City\'s weekend holiday and its day in lieu both) unless flag 1 (a plate naming Monday to Sunday, kept in force); a side not listed is not in the data' },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { plates: fetched(SOURCES.plates.file), sensors: fetched(SOURCES.sensors.file), osm: fetched('osm-roads.json') }, meta });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const zoneUse = tally([...zones.values()].filter((z) => !z.why), (z) => z.use);
  const sensorZones = new Set(sensors.map((s) => s.zone_number));
  const report = {
    generated,
    in: { plates: plates.length, zones: byZone.size, codes, days: tally(plates, (p) => ws(p.restriction_days)), links: links.length, sensors: sensors.length,
      sensorZones: sensorZones.size, platedZonesWithSensors: [...byZone.keys()].filter((z) => sensorZones.has(z)).length,
      sensorZonesWithoutPlates: [...sensorZones].filter((z) => !byZone.has(z)).length, meta,
      osmWays: osmWays.length, blocks: blocks.length, localities: places.map((p) => p.name).sort() },
    codes: {
      decoded: 'MP<n>P a meter with an n hour limit (flag 128); FP<n>P n hours free (flag 512, the time limit kind); LZ<n> a loading zone, n minutes (flag 32 | 1024): the City\'s documentation of the dataset ("Restrictions_display indicates the parking period in hours, unless specific codes are used: FP1P Free Parking 1 hour, MP2P Meter Parking 2 hours limit, LZ30 Loading Zone 30 minutes limit, QP Quarter Parking (15 minutes)")',
      leftOut: Object.fromEntries(Object.entries(codes).filter(([k]) => codeOf(k).why)),
    },
    zones: { read: byZone.size - zoneOut.length, byUse: zoneUse, out: tally(zoneOut, (x) => x),
      rule: 'A zone is left out when a plate\'s code isn\'t defined, when two plates of different kinds hold at once (bays of different rules in one zone), when a weekday\'s plates leave a hole or start after 7:30am or end before 6:30pm, or name only some weekdays (a rule the data doesn\'t carry: a clearway, no stopping, no parking), when a weekend day\'s leave a hole, and when a loading zone is time limited at other hours (no view for it)' },
    placement: { method: 'Each bay sensor of a zone that has reported in the 120 days before the newest reading (an older one may mark a bay the City has removed) on the nearest block within 30 m of its zone\'s street (the City\'s zone to segment links; another street\'s only within 12 m), not past the block\'s ends, on the side it lies; one within 2 m of a two-way street\'s centreline is centre parking, left out (within 0.5 m of a one-way carriageway\'s line: no side). A bay is 3 m either side of its sensor; a zone\'s rule is drawn where its bays run 12 m or more, joined across 10 m gaps, run to the block\'s end within 10 m, all the block at 80% of its kerb; on each piece of a block a side takes its strictest rule covering half of it (a zone left out or with no plates, which leaves the piece blank, a loading zone, paid then a loading zone, paid, paid then time limited, a time limit). A plated zone with no sensor has no side: left out',
      liveDays: LIVE_DAYS, placedSensors: placed.length, unplaced: tally(unplaced, (x) => x), platedZonesWithoutSensors: [...byZone.keys()].filter((z) => !sensorZones.has(z)).length },
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why) },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, paidByFeeArea: areaCount, blankPieceSides: blankPieces,
      paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length, localities: neighborhoods.map((x) => x.name), segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    fees: { FEES, rule: 'Central city (the City\'s map, traced: CENTRAL) $7.30 an hour on weekdays before 7pm, $4.20 after and at weekends; outside it $4.20 and $2.10; Southbank\'s off-peak from 4pm on weekdays; a block within 20 m of the central city\'s edge has no price' },
    holidays: { kept: Object.keys(HOLIDAYS).length, rule: 'Victoria\'s public holidays (Business Victoria), the weekend holidays and their additional days both (the City applies holiday rules on both); the Friday before the 2027 AFL Grand Final left out until the AFL sets it' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/melbourne/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

const LOADING_LINE = 'Loading zone: in its hours only for goods vehicles loading or unloading (trucks, G plates, couriers and delivery vans with signs), 30 minutes at most. Any other car: a $209 fine. The sign at the kerb wins.';
export const COVERS = ['Melbourne CBD', 'Carlton', 'East Melbourne', 'West Melbourne', 'Southbank'];
export function cityJson({ bounds, neighborhoods = [], fetched, meta = {} }) {
  const read = '2026-12-16';
  return {
    id: 'melbourne', name: 'Melbourne', region: 'Australia', tz: 'Australia/Melbourne',
    center: [-37.8136, 144.9631], zoom: 15, bounds,   // the CBD: Bourke Street Mall, Swanston Street
    languages: ['en-AU'],
    neighborhoods,
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays2027, holidayRule: 'all',
    fine: '$104', tow: 'no', fineSource: PAGES.fines,
    kindFines: { paid: '$104', loading: '$209' },
    fineNote: 'Staying past the time limit or not paying: $104 (half a penalty unit, the most a council may set). Stopping in a loading zone without a goods vehicle: $209 (one penalty unit, set by law). The City\'s fines run from $104 to $209 in 2026-27. A clearway (not on this map) tows: a $504.70 release fee and a $209 fine',
    agency: 'the City of Melbourne', scheduleUrl: PAGES.fees,
    portal: PORTAL, currency: 'AUD',
    kinds: true,   // metered, time limited and loading zone sides (lib/city.js)
    sources: [
      { name: `Sign plates located in each Parking zone (City of Melbourne), modified ${meta.plates?.modified || '2026-06-25'}`, url: pageOf(SOURCES.plates.id), license: 'CC BY 4.0, City of Melbourne', derived: true, fetched: fetched.plates },
      { name: 'On-street Parking Bay Sensors (City of Melbourne): where each zone\'s bays are', url: pageOf(SOURCES.sensors.id), license: 'CC BY 4.0, City of Melbourne', derived: true, fetched: fetched.sensors },
      { name: 'Parking zones linked to street segments (City of Melbourne)', url: pageOf(SOURCES.links.id), license: 'CC BY 4.0, City of Melbourne', derived: true, fetched: fetched.plates },
      { name: 'OpenStreetMap streets and localities (the blocks the zones are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'Kerbside parking and fees: the central city\'s and the other fees, the 15 free minutes (City of Melbourne)', url: PAGES.fees, license: 'City of Melbourne page', fetched: read },
      { name: 'Parking signs and rules: public holidays and the day in lieu (City of Melbourne)', url: PAGES.signs, license: 'City of Melbourne page', fetched: read },
      { name: 'Parking fines: $104 to $209 in 2026-27 (City of Melbourne)', url: PAGES.fines, license: 'City of Melbourne page', fetched: read },
      { name: 'Towed and impounded vehicles: a clearway\'s $504.70 release fee and $209 fine at 1 July 2026 (City of Melbourne)', url: PAGES.towed, license: 'City of Melbourne page', fetched: read },
      { name: 'Parking fines refund: which fines councils set (0.2 to 0.5 penalty units) and which the law fixes (Merri-bek City Council)', url: PAGES.fixedPenalties, license: 'Merri-bek City Council page', fetched: read },
      { name: 'Road Safety Road Rules 2017 (Victoria), r 318: signs on public holidays', url: PAGES.roadRules, license: 'Law', fetched: read },
      { name: 'Victorian public holidays 2026 (Business Victoria)', url: PAGES.holidays2026, license: 'Victorian Government page', fetched: read },
      { name: 'Victorian public holidays 2027 (Business Victoria)', url: PAGES.holidays2027, license: 'Victorian Government page', fetched: read },
    ],
    credit: 'Parking data: City of Melbourne (CC BY 4.0). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: pageOf(SOURCES.plates.id),
    paidNote: 'Pay at the meter (card, coins or phone wallet) or in the EasyPark app, free for up to 15 minutes in EasyPark · the sign shows its hours and time limit',
    paidAfterpass: 'Not paying, or staying past the time limit: a $104 fine. Paying doesn\'t restart the time limit. On public holidays a sign that names its days doesn\'t apply: no fee, no limit. The sign at the kerb wins.',
    loadingAfterpass: LOADING_LINE,
    // (a metered kerb that is a loading zone at other hours, the "paid, then no parking" view: its loading zone's line)
    mixedAfterpass: LOADING_LINE,
    // what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs)
    covers: COVERS,
    cardNote: 'The City of Melbourne\'s meters and loading zones where its bay sensors place them: the CBD, Carlton, East and West Melbourne',
    words: {
      title: 'Melbourne Parking Map: Meters and Loading Zones | CURB',
      what: 'parking rules',
      tagline: 'the meters and loading zones of the City of Melbourne\'s parking zones',
      owner: 'City', source: 'the City of Melbourne\'s open data',
      rule: 'CURB\'s Melbourne covers the City of Melbourne (the CBD, Southbank, Docklands, Carlton and the rest of the municipality) zone by zone where the City\'s bay sensors place them: today the CBD, Carlton, East and West Melbourne and Southbank. Its meters, mostly 2 hours, 7am to 10pm in the CBD, and its loading zones, many of them metered after 4pm. It has no clearways or no stopping zones (no open data has them), and no free time limits: the City\'s code for them doesn\'t say whether a meter applies.',
      afterpass: 'Meters: a $104 fine past the time limit or without paying. Loading zones: only for goods vehicles loading, 30 minutes at most; a $209 fine for any other car.',
      when: 'Each zone follows its own signs. Meters in the CBD mostly run 7am to 10pm every day, $7.30 an hour on weekdays before 7pm and $4.20 after and at weekends; outside the central city $4.20 and $2.10. Loading zones mostly run 7am to 4pm on weekdays. On public holidays a sign that names its days doesn\'t apply (Road Rule 318), so parking there is free and unlimited.',
      dataNotes: 'Every zone\'s rules come from the City of Melbourne\'s sign plates (CC BY 4.0), modified on 25 June 2026, put on the side of the OpenStreetMap street where the City\'s bay sensors lie; fees from the City\'s page by area. No open data has Melbourne\'s clearways or no stopping signs, so the map has none, and a zone whose signs leave a weekday hole such a sign likely fills is left out: a kerb the map leaves blank is not in the data, not free. Left out too: time limits whose code doesn\'t say whether a meter applies, zones with no sensor (no side), codes the City doesn\'t define, disability, permit, bus and taxi zones.',
      alerts: 'Alerts and calendar reminders run on Melbourne time. They come before a loading zone\'s hours start. Metered kerbs have none: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On Victoria\'s public holidays, Melbourne Cup Day and the Friday before the AFL Grand Final among them, a sign that names its days doesn\'t apply (Road Rule 318): no fee and no time limit. The City applies it on a holiday that falls on a weekend and on its day in lieu too. Signs with no days still apply. CURB\'s colours and alerts already know.',
      faq: [
        ['What does CURB cover in Melbourne?', 'The City of Melbourne\'s own streets, zone by zone where the City\'s bay sensors place them: meters and loading zones in the CBD, Carlton, East and West Melbourne and Southbank (Docklands and the rest of the municipality where sensors place a zone). Other councils (Yarra, Port Phillip, Stonnington) aren\'t in it, nor are free time limits, whose code in the City\'s data doesn\'t say whether a meter applies: check the signs there.'],
        ['Does CURB show clearways in Melbourne?', 'No. No open data has Melbourne\'s clearways or no stopping signs (Victoria\'s clearway layer is gone), so the map leaves them out, and a zone whose signs leave a peak hour hole is left out too. A blank kerb isn\'t free: read the signs. A car towed from a clearway costs a $504.70 release fee and a $209 fine.'],
        ['Is parking free on public holidays in Melbourne?', 'Where the sign names its days, yes: it doesn\'t apply on a public holiday (Road Rule 318), and the City applies that on the day in lieu of a weekend holiday too. A sign with no days applies every day.'],
        ['What does 2P Meter mean?', 'Two hours\' parking in the hours on the sign, paid at the meter or in EasyPark. Paying doesn\'t extend the limit. Staying past it, or not paying, is a $104 fine.'],
      ],
    },
    og: { h1: 'Know where to<br>park in<br>Melbourne', h1Size: 64, sub: 'The City of Melbourne\'s meters and loading zones, street by street, with alerts.',
      from: 'from City of Melbourne open data', no: '2P', days: 'METER', time: '7 <small>AM</small> <span class="to">–</span> 10 <small>PM</small>',
      tow: '', plate: '$7.30 an hour <em>to 7pm</em>' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
