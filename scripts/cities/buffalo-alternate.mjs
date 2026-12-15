#!/usr/bin/env node
// Buffalo's alternate parking, read from the City's tickets (owner pick 2026-12-14: the half-week view, option A of
// docs/multi-city/buffalo.md "Step two"). On the streets the City signs for it, one side is closed from 6 PM Monday to 6 PM
// Thursday and the other from 6 PM Thursday to 6 PM Monday (WBFO, 2011-06-27: "6:00 p.m. Monday through 6:00 p.m. Thursday";
// City Code § 307-11: "Parking prohibited on alternate days $50.00"). The City publishes no list of those streets, nor which
// side closes when, so each block's sides come from where its 2026 ALTERNATE PARKING summonses were written: a block with 5 or
// more, 90% of them on one side from Monday 6 PM to Thursday 6 PM and on the other from Thursday 6 PM to Monday 6 PM, gets
// those two half-weeks; any other block is left out (the mixed ones are listed in the file's counts).
//
// Writes data/buffalo/alternate.json only: the bus route ban (data/buffalo/segments.json, scripts/cities/buffalo.mjs) is
// untouched, and no page reads this file until the shared half-week view is wired in.
//
// Reads (cached in private/cache/buffalo/): the 2026 ALTERNATE PARKING summonses (Open Data Buffalo, yvvn-sykd, Public Domain:
// date, time, street, house number and the place the City geocoded, nothing else), the ticketed addresses grouped by street,
// number and neighborhood (as buffalo.mjs reads them), and TIGER/Line 2026 Erie County edges, address ranges and New York places.
//
// Run: node scripts/cities/buffalo-alternate.mjs [--refresh]   (after scripts/cities/buffalo.mjs has cached its inputs)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inRings, tigerOdd, housesOdd, decideOdd } from './rochester-mn.mjs';
import { SOURCES, ADDRESS_M, NOT_A_CROSS_STREET, xy, streetParts, sameStreet, compass, middle, lineGrid, along, cachedFile, cachedJson,
  soql, shapefile, minutesOf } from './buffalo.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/buffalo/';
const log = (...a) => console.error('[buffalo-alternate]', ...a);

// the tickets read: 2026 through December 10, the last day the summonses held when the pattern was first counted (14-Dec-2026)
export const TICKETS = { from: '2026-01-01', to: '2026-12-10' };
// The two half-weeks, Buffalo time: [from weekday (0 Sunday), from hour, to weekday, to hour]
export const HALF_WEEKS = { 'mon-thu': [1, 18, 4, 18], 'thu-mon': [4, 18, 1, 18] };
// A block's pattern counts when it has this many tickets, this share of them fitting one side per half-week
export const MIN_TICKETS = 5, FIT = 0.9;
// ...and when under this share of them were written on weekdays 9 AM to 4 PM: a block whose tickets all fall there has a
// posted day rule ("NO PARKING 9AM-4PM TUE & THU" on Loepere St, Street View 2026-12-14), whose days can sit on one side of
// Monday or Thursday 6 PM and pass for a half-week
export const DAY_RULE = 0.9;
// Is a ticket on the local date `iso` at `minutes` written on a weekday from 9 AM to 4 PM?
export function inDayHours(iso, minutes) {
  const wd = new Date(iso + 'T12:00:00Z').getUTCDay();
  return wd >= 1 && wd <= 5 && minutes >= 9 * 60 && minutes < 16 * 60;
}
// ...and when its switch evenings are Monday's and Thursday's: tickets cluster in the hours after a switch, so a block whose
// 6 to 10 PM tickets fall on Sundays and Wednesdays has another schedule ("NO PARKING 6PM WED TO 6PM SUN" on Choate Ave,
// Street View 2026-12-14), and one with none shows no switch at all. The evening a ticket on the local date `iso` at
// `minutes` falls on: 'mon-thu' (Monday or Thursday 6 to 10 PM), 'sun-wed' (Sunday or Wednesday), else null
export function switchEvening(iso, minutes) {
  if (minutes < 18 * 60 || minutes >= 22 * 60) return null;
  const wd = new Date(iso + 'T12:00:00Z').getUTCDay();
  return wd === 1 || wd === 4 ? 'mon-thu' : wd === 0 || wd === 3 ? 'sun-wed' : null;
}

// The half-week a ticket written on the local date `iso` at `minutes` after midnight falls in
export function halfWeekOf(iso, minutes) {
  const monday0 = (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7, h = monday0 * 1440 + minutes;
  return h >= 18 * 60 && h < 3 * 1440 + 18 * 60 ? 'mon-thu' : 'thu-mon';
}
// A block's tickets by house number parity and half-week, all four counted
const ticketsOf = (c) => c.odd['mon-thu'] + c.odd['thu-mon'] + c.even['mon-thu'] + c.even['thu-mon'];
// A block's pattern from its tickets by house number parity and half-week ({ odd: { 'mon-thu': n, 'thu-mon': n }, even: ... }):
// { odd: the half-week the odd side is closed, even: the other } when FIT of MIN_TICKETS or more agree, 'mixed', or 'few'
export function patternOf(c) {
  const n = ticketsOf(c);
  if (n < MIN_TICKETS) return 'few';
  if (c.odd['mon-thu'] + c.even['thu-mon'] >= FIT * n) return { odd: 'mon-thu', even: 'thu-mon' };
  if (c.even['mon-thu'] + c.odd['thu-mon'] >= FIT * n) return { odd: 'thu-mon', even: 'mon-thu' };
  return 'mixed';
}

async function build() {
  const places = shapefile(await cachedFile('tl_2026_36_place.zip', SOURCES.places), 'tl_2026_36_place');
  const city = places.find((p) => p.a.GEOID === '3611000');
  if (!city || !city.g) throw new Error('TIGER places: no Buffalo city (3611000)');
  const edges = shapefile(await cachedFile('tl_2026_36029_edges.zip', SOURCES.edges), 'tl_2026_36029_edges');
  const addrRows = shapefile(await cachedFile('tl_2026_36029_addrfeat.zip', SOURCES.addrfeat), 'tl_2026_36029_addrfeat');
  const ranges = new Map();
  for (const r of addrRows) { const k = String(r.a.TLID); if (!ranges.has(k)) ranges.set(k, []); ranges.get(k).push(r.a); }
  // the city's named streets, a TIGER edge a block (any vertex inside the city limits)
  const roads = edges.filter((e) => e.a.ROADFLG === 'Y' && e.a.FULLNAME && e.g && e.g[0] && e.g[0].length > 1 && e.g[0].some((p) => inRings(city.g, p)))
    .map((e) => ({ a: e.a, c: e.g[0], P: e.g[0].map(xy), parts: streetParts(e.a.FULLNAME) }));
  const near = lineGrid(roads.map((e) => e.P), ADDRESS_M, 60);
  // the edge of a street a point (an address the City placed) lies beside, within ADDRESS_M and not past an end: { i, side }
  const edgeOf = (street, p) => {
    const sp = streetParts(street);
    let best = null;
    for (const piece of near(p)) {
      if (!sameStreet(sp, roads[piece[4]].parts)) continue;
      const a = along(piece, p);
      if (!a || a.t < 0 || a.t > 1 || a.dist > ADDRESS_M) continue;
      if (!best || a.dist < best.dist) best = { i: piece[4], dist: a.dist, side: a.side };
    }
    return best;
  };

  const tickets = await cachedJson('alternate-summonses-2026.json', () => { log('fetching the 2026 alternate parking summonses…');
    return soql({ $select: 'summdt,viotime,violation_street,violation_address_number,latitude,longitude',
      $where: `viodesc = 'ALTERNATE PARKING' AND summdt >= '${TICKETS.from}T00:00:00' AND summdt <= '${TICKETS.to}T00:00:00'`, $order: 'summdt,viotime,summno' }); });
  const addresses = await cachedJson('summons-addresses.json', () => { throw new Error('run scripts/cities/buffalo.mjs first: it caches the ticketed addresses'); });
  if (tickets.length < 50000) throw new Error(`ALTERNATE PARKING summonses: ${tickets.length}, expected about 61,000`);

  // 1. each ticket on its block, by house number parity and half-week
  const per = new Map(), counts = { tickets: tickets.length, withPlace: 0, onABlock: 0 };
  for (const t of tickets) {
    const lat = +t.latitude, lon = +t.longitude, num = parseInt(String(t.violation_address_number || ''), 10), mn = minutesOf(t.viotime);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(num > 0) || mn === null) continue;
    counts.withPlace++;
    const m = edgeOf(t.violation_street, xy([lon, lat]));
    if (!m) continue;
    counts.onABlock++;
    if (!per.has(m.i)) per.set(m.i, { odd: { 'mon-thu': 0, 'thu-mon': 0 }, even: { 'mon-thu': 0, 'thu-mon': 0 }, day: 0, 'mon-thu': 0, 'sun-wed': 0 });
    const c = per.get(m.i), iso = String(t.summdt).slice(0, 10), eve = switchEvening(iso, mn);
    c[num % 2 ? 'odd' : 'even'][halfWeekOf(iso, mn)]++;
    if (inDayHours(iso, mn)) c.day++;
    if (eve) c[eve]++;
  }

  // 2. the City's addresses beside each block (any summons since 2023): the odd side, house numbers and neighborhood
  const houses = new Map(), hoodGrid = new Map(), HCELL = 150, hcell = (v) => Math.floor(v / HCELL);
  const noHouses = () => ({ L: [0, 0], R: [0, 0], nums: [], hoods: new Map() });
  for (const r of addresses) {
    const lat = +r.lat, lon = +r.lon, num = parseInt(String(r.violation_address_number || ''), 10);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(num > 0)) continue;
    const p = xy([lon, lat]);
    if (r.neighborhood && r.neighborhood !== 'UNKNOWN') { const k = hcell(p[0]) + ',' + hcell(p[1]); if (!hoodGrid.has(k)) hoodGrid.set(k, []); hoodGrid.get(k).push([p, r.neighborhood]); }
    const m = edgeOf(r.violation_street, p);
    if (!m || !per.has(m.i)) continue;
    if (!houses.has(m.i)) houses.set(m.i, noHouses());
    const h = houses.get(m.i);
    h[m.side][num % 2]++;
    h.nums.push(num);
    if (r.neighborhood && r.neighborhood !== 'UNKNOWN') h.hoods.set(r.neighborhood, (h.hoods.get(r.neighborhood) || 0) + (+r.n || 1));
  }

  // 3. cross streets: the other named street at each end most nearly at a right angle, walking on along the street (up to 6
  //    edges) where TIGER splits it with no crossing
  const nodes = new Map();
  for (const e of roads) if (!NOT_A_CROSS_STREET.has(e.a.MTFCC)) for (const n of [e.a.TNIDF, e.a.TNIDT]) { if (!nodes.has(n)) nodes.set(n, []); nodes.get(n).push(e); }
  const heading = (e, n) => { const [a, b] = e.a.TNIDF === n ? [e.P[0], e.P[1]] : [e.P[e.P.length - 1], e.P[e.P.length - 2]]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const limitsOf = (e0) => {
    const end = (n) => {
      let from = e0;
      for (let hop = 0; hop < 6; hop++) {
        const here = nodes.get(n) || [], mine = heading(from, n);
        const others = here.filter((x) => !sameStreet(x.parts, e0.parts)).map((x) => ({ name: x.a.FULLNAME, sq: Math.abs(Math.cos(heading(x, n) - mine)) }))
          .sort((x, y) => x.sq - y.sq || x.name.localeCompare(y.name));
        if (others.length) return others[0].name;
        const next = here.filter((x) => x !== from && sameStreet(x.parts, e0.parts));
        if (next.length !== 1) return '';
        from = next[0];
        n = from.a.TNIDF === n ? from.a.TNIDT : from.a.TNIDF;
      }
      return '';
    };
    const x = end(e0.a.TNIDF), y = end(e0.a.TNIDT);
    return x && y && x !== y ? `${x} - ${y}` : x || y;
  };

  // 4. the blocks with a clean pattern, each side with the half-week it is closed
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const patterns = { clean: 0, mixed: 0, few: 0, dayRule: 0, sunWed: 0, noSwitchEvening: 0, evenClosedMonThu: 0, oddClosedMonThu: 0 }, leftOut = { 'no odd side known': 0 }, oddSrc = {};
  const blocks = [];
  for (const [i, c] of per) {
    const pat = patternOf(c);
    if (typeof pat === 'string') { patterns[pat]++; continue; }
    patterns.clean++;
    const n = ticketsOf(c);
    if (c.day >= DAY_RULE * n) { patterns.dayRule++; continue; }
    if (c['sun-wed'] > c['mon-thu']) { patterns.sunWed++; continue; }
    if (!c['mon-thu']) { patterns.noSwitchEvening++; continue; }
    patterns[pat.odd === 'mon-thu' ? 'oddClosedMonThu' : 'evenClosedMonThu']++;
    const e = roads[i], h = houses.get(i) || noHouses();
    const tRows = ranges.get(String(e.a.TLID)) || [];
    const d = decideOdd(tigerOdd(tRows), housesOdd(h), h.L[0] + h.L[1] + h.R[0] + h.R[1]);
    oddSrc[d.src] = (oddSrc[d.src] || 0) + 1;
    if (!d.odd) { leftOut['no odd side known']++; continue; }
    const tNums = tRows.flatMap((a) => [a.LFROMHN, a.LTOHN, a.RFROMHN, a.RTOHN]).map((v) => parseInt(String(v ?? ''), 10)).filter((v) => v > 0);
    const nums = tNums.length ? tNums : h.nums;
    let hood = ([...h.hoods].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] || [])[0];
    if (!hood) {
      const m = middle(e.P).p;
      let best = null;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [q, name] of hoodGrid.get((hcell(m[0]) + dx) + ',' + (hcell(m[1]) + dy)) || []) {
        const dist = Math.hypot(q[0] - m[0], q[1] - m[1]);
        if (dist <= 150 && (!best || dist < best.dist)) best = { dist, name };
      }
      hood = best && best.name;
    }
    const fit = c.odd[pat.odd] + c.even[pat.even], g = e.c.map(([lo, la]) => [r6(lo), r6(la)]);
    blocks.push({ c: 'T' + e.a.TLID, s: e.a.FULLNAME, l: limitsOf(e), ...(hood ? { h: hood } : {}), ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}),
      o: d.odd, g, d: ['L', 'R'].map((sd) => [sd, compass(g, sd), sd === d.odd ? pat.odd : pat.even]), k: [n, Math.round(100 * fit / n)] });
  }
  blocks.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c));

  // the blocks the bus route ban also covers (data/buffalo/segments.json): a side there has both rules
  const bus = JSON.parse(fs.readFileSync(OUT + 'segments.json', 'utf8')).b;
  const busNear = lineGrid(bus.map((b) => b.g.map(xy)), 10);
  const onABusRoute = blocks.filter((b) => { const m = middle(b.g.map(xy)); return busNear(m.p).some((piece) => { const a = along(piece, m.p); return a && a.dist <= 10 && sameStreet(streetParts(b.s), streetParts(bus[piece[4]].s)); }); }).length;

  const today = new Date().toISOString().slice(0, 10);
  const body = JSON.stringify({
    _meta: { city: 'buffalo', time_zone: 'America/New_York', generated: new Date().toISOString(),
      rule: 'Alternate parking: on the streets the City signs for it, one side is closed from 6 PM Monday to 6 PM Thursday and the other from 6 PM Thursday to 6 PM Monday, all year (City Code § 307-11, "Parking prohibited on alternate days"). The signs on each block win.',
      sources: [{ name: 'Parking Summonses (Open Data Buffalo): 2026 ALTERNATE PARKING summonses, ' + TICKETS.from + ' to ' + TICKETS.to, url: SOURCES.summonsPage, license: 'Public Domain U.S. Government', fetched: today },
        { name: 'TIGER/Line Shapefiles 2026: Erie County edges and address ranges (U.S. Census Bureau)', url: 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html', license: 'Not copyrighted; credit the U.S. Census Bureau', fetched: today }],
      method: `a block (a TIGER edge) with ${MIN_TICKETS} or more of the year's tickets, ${FIT * 100}% of them on one side (by house number) from Monday 6 PM to Thursday 6 PM and on the other from Thursday 6 PM to Monday 6 PM, under ${DAY_RULE * 100}% of them on weekdays 9 AM to 4 PM (a posted day rule), and more of its 6 to 10 PM tickets on Monday and Thursday evenings than on Sunday and Wednesday ones, at least one`,
      counts: { ...counts, blocksWithTickets: per.size, ...patterns, published: blocks.length, leftOut, oddSide: oddSrc, onABusRoute },
      format: 'b[] = {c: "T" + TIGER TLID, s: street, l: cross streets, h: neighborhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, the half-week it is closed: "mon-thu" | "thu-mon"]], k: [tickets, % fitting]}; halfWeeks: [from weekday (0 Sunday), from hour, to weekday, to hour], Buffalo time' },
    halfWeeks: HALF_WEEKS,
    b: blocks });
  fs.writeFileSync(OUT + 'alternate.json', body);
  log(`${counts.tickets} tickets, ${counts.withPlace} with a place, ${counts.onABlock} on a block; ${per.size} blocks: ${patterns.clean} clean, of them ${patterns.dayRule} a day rule, ${patterns.sunWed} switching Sun and Wed, ${patterns.noSwitchEvening} with no switch evening, so ${blocks.length} (${patterns.evenClosedMonThu} even side closed Mon to Thu, ${patterns.oddClosedMonThu} odd); ${patterns.mixed} mixed, ${patterns.few} with under ${MIN_TICKETS}`);
  log(`odd side: ${JSON.stringify(oddSrc)}; left out ${JSON.stringify(leftOut)}; ${onABusRoute} on a bus route`);
  log(`wrote ${blocks.length} blocks; alternate.json ${Math.round(body.length / 1024)} KB (${Math.round(zlib.gzipSync(body).length / 1024)} KB gzip)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await build();
