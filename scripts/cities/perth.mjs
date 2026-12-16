#!/usr/bin/env node
// Perth (the City of Perth, Western Australia) for CURB, public since 2026-12-16 (research in docs/multi-city/perth.md), in Australian English (lib/i18n-gb.js,
// 'en-AU', as Brisbane and Sydney). Builds data/perth/ from:
//
//   1. The City of Perth's Parking Bays Restrictions (data.wa.gov.au / the City's GeoHub, CC BY 4.0, credit "City of Perth"): every
//      on-street bay "exploded" into one polygon per restriction (8,679 polygons, about 7,800 bays), each with its code, its type, a
//      fee yes or no and the sign's text ("MOTOR VEHICLE 3 HOUR MON-FRI 8AM-6PM", "CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM", "NO
//      STANDING AT ALL TIMES RESIDENT PERMITS EXCEPTED AREA 1"). A bay's polygons share its outline, so they are joined back into the
//      bay; the duplicates the City warns of are dropped.
//   2. The City of Perth Parking fee schedule (2025-26, from 30 March 2026, updated 1 October 2026): the kerbside rate an hour by
//      area (Central City $7.00, Northbridge $6.00, West Perth and East Perth $5.40, Crawley / Nedlands $3.00), typed from its PDF.
//   3. OpenStreetMap (ODbL) for the street centrelines (a block is an OSM road cut at every junction) and the localities' boundaries
//      (the fee areas and the neighbourhoods). data/perth/segments.json is a derived database of OpenStreetMap (its _meta).
//
// The rules (docs/multi-city/perth.md): the Road Traffic Code 2000 r 303, "Where a traffic sign indicates that an instruction applies
// on any particular day or days of the week, then that instruction does not apply on a day appointed to be observed as a public
// holiday ... unless the sign specifically indicates that it applies on public holidays" (a clearway, a loading zone and a permissive
// parking sign are all parking control signs, traffic signs under the Code); the City of Perth Parking Local Law 2017 (amended 2023)
// for the fines; Main Roads WA tows from the CBD's clearways ("These are the only zones in the CBD where towing applies").
//
// Run: node scripts/cities/perth.mjs [--refresh]   (inputs cached in private/cache/perth/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, projector, lenOf, compass, cacheIn, fetchRetry, OVERPASS, inRing } from './france.mjs';
import { blocksOf } from './barcelona.mjs';
import { spansOf, cutsOf, sliceLine, crossNames } from './lisbon.mjs';
import { FLAG, WHOLE, SNAP } from './brisbane.mjs';
import { frame, blockGrid, ringOf } from './dutch-curbs.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/perth/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/perth/';
const log = (...a) => console.error('[perth]', ...a);
const cached = cacheIn(CACHE, log);

const LAYER = 'https://services7.arcgis.com/v8XBa2naYNQGOjlG/arcgis/rest/services/PS_AST_PARKINGBAYSEXPLODED_PV/FeatureServer/0';
export const SOURCES = {
  bays: { file: 'bays.json', page: 'https://catalogue.data.wa.gov.au/dataset/perth-parking-bays-restrictions', layer: LAYER },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
// the pages behind the rules, the prices and the fines (read 15 December 2026)
export const PAGES = {
  fees: 'https://www.cityofperthparking.com.au/parking-fees',
  feeSchedule: 'https://cityofperthparking.com.au/cdn/ff/QqVHiODNk_er40RyDCsojix4lVsIYK-Hki9_cUi30nA/1790820553/public/2026-10/City%20of%20Perth%20Parking%20Fee%20Schedule%202025-26_30%20March%202026_OCM%2024.02.2026_update%2001.10.2026.pdf',
  localLaw: 'https://www.legislation.wa.gov.au/legislation/prod/gazettestore.nsf/FileURL/gg2017_048.pdf/$FILE/Gg2017_048.pdf',
  localLaw2023: 'https://www.legislation.wa.gov.au/legislation/prod/gazettestore.nsf/FileURL/gg2023_167.pdf/$FILE/Gg2023_167.pdf',
  roadTrafficCode: 'https://www.legislation.wa.gov.au/legislation/prod/filestore.nsf/FileURL/mrdoc_43926.pdf/$FILE/Road%20Traffic%20Code%202000%20-%20%5B05-u0-00%5D.pdf',
  towing: 'https://www.mainroads.wa.gov.au/about-main-roads/what-we-manage/towing/',
  towingMap: 'https://www.mainroads.wa.gov.au/globalassets/about-us/what-we-manage/towing/towing-and-clearways-map.pdf',
  holidays: 'https://www.wa.gov.au/service/employment/workplace-arrangements/public-holidays-western-australia',
  faqs: 'https://www.cityofperthparking.com.au/parking-faqs',
};

// ---------- the sign's text ----------------------------------------------------------------------------------------------------

const DAY = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0 };
const ORDER = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
/** The City's sign text, made regular: "MON - FR" → "MON-FRI", "7.30AM" → "7:30AM", "12NOON" → "12PM", "3HOUR" → "3 HOUR". */
export function normDesc(s) {
  return ws(s).toUpperCase().replace(/MOTORCYLCE/g, 'MOTORCYCLE').replace(/(\d)\s*(HOUR|HR)S?\b/g, '$1 HOUR').replace(/\b(\d+)\s*MINS?\b/g, '$1 MIN')
    .replace(/\b(?:12\s*)?NOON\b/g, '12PM').replace(/(\d)\.(\d\d)/g, '$1:$2')
    .replace(/\b(MON|TUE|WED|THU|FRI|SAT|SUN)\s*-\s*(MON|TUE|WED|THU|FR|FRI|SAT|SUN)\b/g, (_, a, b) => `${a}-${b === 'FR' ? 'FRI' : b}`)
    .replace(/(\d)\s*(AM|PM)?\s*(?:-|TO)\s*(\d)/g, '$1$2-$3').replace(/\(\s*/g, '(').replace(/\s*\)/g, ')').replace(/\s+/g, ' ').trim();
}
const hourOf = (h, m, ap) => { let x = (+h % 12) + (ap === 'PM' ? 12 : 0); if (ap === 'AM' && +h === 12) x = 0; return x + (+m || 0) / 60; };
const TIME = /(\d{1,2})(?::(\d\d))?(AM|PM)?-(\d{1,2})(?::(\d\d))?(AM|PM)/y;
const DAYS = /(MON|TUE|WED|THU|FRI|SAT|SUN)(?:-(MON|TUE|WED|THU|FRI|SAT|SUN))?\b/y;
const FEE = /(\(NO FEE\)|\(FEE\)|NO FEE PAYABLE|NO FEE|FEE PAYABLE|FEE)(?![A-Z])/y;
const daysOf = (a, b) => { if (!b) return [DAY[a]]; const i = ORDER.indexOf(a), j = ORDER.indexOf(b); return j < i ? null : ORDER.slice(i, j + 1).map((d) => DAY[d]); };
/**
 * A sign's days, hours and fees as the City types them (days first: "MON-SAT 8AM-6PM, SUN 12-6PM", "MON-FRI 7:30AM-9AM, 4:15PM-6PM",
 * "MON-FRI 8AM-6PM (FEE), SAT-SUN 9AM-9PM(NO FEE)", "FEE PAYABLE, MON-SAT 8AM-6PM, SUN 12PM-6PM NO FEE", "NO FEE MON-FRI", "AT ALL
 * TIMES") → [{ days, named, from, to, fee }] or null when a word isn't read. Hours with no days written after a window take its days
 * ("4:15PM-6PM" after "MON-FRI 7:30AM-9AM"); days with no hours are all day; "AT ALL TIMES" and "DAILY" are every day, not named
 * (a public holiday doesn't stop them: Road Traffic Code r 303). A fee word right before a window marks it and those after it; one
 * after a window (before a comma or the end) marks that window. `fee` is null where the text says nothing. Windows that overlap on
 * a day are unread.
 */
export function windowsOf(text) {
  const s = normDesc(text), out = [];
  let i = 0, pend = null, last = null, fwd = null;
  const push = (days, named, from, to) => { out.push({ days, named, from, to, fee: fwd }); };
  while (i < s.length) {
    if (/[\s,]/.test(s[i])) { i++; continue; }
    FEE.lastIndex = i; let m = FEE.exec(s);
    if (m) {
      const v = !/NO FEE/.test(m[1]); i = FEE.lastIndex;
      if (/^\s*(\d|MON|TUE|WED|THU|FRI|SAT|SUN|DAILY|AT ALL)/.test(s.slice(i)) || !out.length) fwd = v;
      else out[out.length - 1].fee = v;
      continue;
    }
    if (s.startsWith('AT ALL TIMES', i)) { if (pend) push(pend.days, pend.named, 0, 24); pend = { days: ALL, named: false }; i += 12; continue; }
    if (s.startsWith('DAILY', i)) { if (pend) push(pend.days, pend.named, 0, 24); pend = { days: ALL, named: false }; i += 5; continue; }
    DAYS.lastIndex = i; m = DAYS.exec(s);
    if (m) { const d = daysOf(m[1], m[2]); if (!d) return null; if (pend) push(pend.days, pend.named, 0, 24); pend = { days: d, named: true }; i = DAYS.lastIndex; continue; }
    TIME.lastIndex = i; m = TIME.exec(s);
    if (m) {
      let to = hourOf(m[4], m[5], m[6]), from = hourOf(m[1], m[2], m[3] || m[6]);
      if (!m[3] && from >= to && m[6] === 'PM') from = hourOf(m[1], m[2], 'AM');   // "10-2PM"
      if (to === 0) to = 24;
      if (!(from < to)) return null;
      const d = pend || last || { days: ALL, named: false };
      push(d.days, d.named, from, to); last = d; pend = null; i = TIME.lastIndex; continue;
    }
    return null;
  }
  if (pend) push(pend.days, pend.named, 0, 24);
  if (!out.length) return null;
  for (const d of ALL) {
    const w = out.filter((x) => x.days.includes(d)).sort((a, b) => a.from - b.from);
    for (let k = 1; k < w.length; k++) if (w[k].from < w[k - 1].to) return null;
  }
  return out;
}

/**
 * One restriction polygon → { cat, ... }: 'mv' (a motor vehicle bay: { max: minutes or null, windows }, each window paid or not by
 * the row's FEE and the text's fee words), 'clearway' ({ windows }), 'loading' (a loading zone: { max: minutes, windows }), 'permit'
 * (no standing at all times, resident permits excepted: { area }), 'nostop' (no standing at all times, only some vehicles excepted),
 * or 'other' ({ why }: a bay a car may not use, a no parking area, a sign this build doesn't read). A few rows have their type and
 * code swapped ('TC 15M', 'CHARTER VEHICLE').
 */
export function restrictionOf(p) {
  const type = ws(p.RESTRICT_TYPE).toUpperCase(), code = ws(p.RESTRICT_CODE).toUpperCase(), d = normDesc(p.RESTRICT_DESC), fee = ws(p.FEE).toUpperCase() === 'Y';
  if (/^CLEARWAY/.test(type)) {
    const w = windowsOf(d.replace(/^CLEARWAY\s*/, ''));
    return w && w.every((x) => x.named) ? { cat: 'clearway', windows: w } : { cat: 'other', why: `clearway "${d}"` };
  }
  if (/^(ELECTRIC )?MOTOR VEHICLE/.test(type)) {
    if (/ELECTRIC|ONLY|EXCEPTED|PERMIT|USERS/.test(d)) return { cat: 'other', why: 'a motor vehicle bay for some cars only' };
    const m = /^MOTOR VEHICLE (?:(\d+) HOUR|(\d+) MIN|(NO TIME LIMIT))\s*(.*)$/.exec(d);
    if (!m) return { cat: 'other', why: `motor vehicle "${d}"` };
    const w = windowsOf(m[4]);
    if (!w || /AT ALL TIMES/.test(m[4])) return { cat: 'other', why: `motor vehicle "${d}"` };
    const max = m[1] ? +m[1] * 60 : m[2] ? +m[2] : null;
    // (a Sunday window the text doesn't mark "NO FEE" stays paid where the row says FEE, the stricter reading of an uncertain fee:
    // the fee schedule charges kerbside "Mon-Sat 8 a.m. - 6 p.m. except where otherwise stated", and Newcastle Street's sign, typed "2
    // HOUR MON-FRI 9AM-4.15PM, SAT 8AM-6PM, SUN 12PM-6PM", says "NO FEE PAYABLE 12-6 SUN": the page says paid where the sign may ask
    // nothing, its time limit right either way, and its paid line says so; perth.md)
    return { cat: 'mv', max, windows: w.map((x) => ({ ...x, fee: fee && x.fee !== false })) };
  }
  if (/^NO STANDING/.test(type)) {
    const r = /^NO STANDING AT ALL TIMES RESIDENT PERMITS EXCEPTED AREA (\d+)$/.exec(d);
    if (r) return { cat: 'permit', area: +r[1] };
    if (/^NO STANDING AT ALL TIMES(?: (?:[A-Z ]+ )?VEHICLES EXCEPTED)?$/.test(d)) return { cat: 'nostop' };
    return { cat: 'other', why: 'timed no standing' };
  }
  if (/^NO PARKING/.test(type)) return { cat: 'other', why: 'no parking' };
  // a loading zone ("LOADING ZONE 30 MIN MON-SAT 8AM-6PM"): for a commercial vehicle loading or unloading goods, up to its time, in its
  // hours (local law 2.8); no parking for any other car then
  if (/LOADING/.test(type)) {
    const m = /^LOADING ZONE (?:(\d+) MIN|(\d+) HOUR)\s*(.*)$/.exec(d), w = m && windowsOf(m[3]);
    return w ? { cat: 'loading', max: m[1] ? +m[1] : +m[2] * 60, windows: w } : { cat: 'other', why: `loading zone "${d}"` };
  }
  const kind = /BUS|CAT/.test(type) ? 'bus zone' : /TAXI/.test(type) ? 'taxi zone' : /PICK ?UP/.test(type) ? 'pick up and set down'
    : /CHARTER|^TC/.test(type + ' ' + code) ? 'charter vehicles' : /ACROD/.test(type) ? 'ACROD (disability) bay' : /MOTORCYCLE/.test(type) ? 'motorcycle bay'
      : /AUTHORISED/.test(type) ? 'authorised vehicles' : /WORK/.test(type) ? 'work zone' : type.toLowerCase();
  return { cat: 'other', why: kind };
}

// ---------- a bay's rules --------------------------------------------------------------------------------------------------------

const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
// a span of hours [from, to] less the windows `cut` ({ from, to })
const less = (span, cut) => cut.reduce((left, c) => left.flatMap(([a, z]) => [[a, Math.min(z, c.from)], [Math.max(a, c.to), z]].filter(([p, q]) => q > p)), [span]);
const byDay = (a, b) => (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]);
// a window's holiday flag: a sign naming its days stops on a public holiday (Road Traffic Code r 303), one naming none doesn't
const hol = (w) => (w.named ? 0 : FLAG.NOT_SUSPENDED);
// a loading zone's rules (flag 32 | LOADING): no parking for other cars in its hours, worded as a loading zone (city-page.mjs, the
// street pages, the pushes), its limit at rule[7]
export const LOADING = 1024;
/**
 * A bay's restrictions → its use and its rules (the build's kinds), or { use: 'out', why } when a car can't use it at some hours or
 * the page has no view for it:
 *   paid ('mv' windows with a fee: flag 128, its entry in `paid` by `keyOf(max)`); limit ('mv' windows with no fee and a limit:
 *   flag 512, the time limit kind); paidlim (paid at some hours and free with its limit at others: the page's "paid, then time
 *   limited" view, owner pick 2026-12-16); clearway (flag 2 | 32: Main Roads tows); paidcw (paid around a clearway: Brisbane's "paid,
 *   then clearway"); loading (a loading zone in its hours, flag 32 | LOADING, owner pick 2026-12-16, with a clearway's hours where
 *   it has them); permit (no standing at all times, resident permits excepted: seven all-day rules, 1 | 32 | 256); nostop (no
 *   standing at all times: 1 | 32 | 64). A bay time limited around a clearway is left out: the clearway alone would read free between
 *   the peaks (St Georges Terrace's signs: "1P FEE PAYABLE 9-4:15 MON-FRI, 8-6 SAT, NO FEE PAYABLE 12-6 SUN" between its clearways,
 *   where the data says no fee); so is a loading zone beside a parking restriction (none in the data).
 */
export function bayUse(rs, keyOf) {
  const other = rs.find((r) => r.cat === 'other');
  if (other) return { use: 'out', why: other.why };
  const cats = new Set(rs.map((r) => r.cat));
  if (cats.has('permit')) return cats.size === 1 ? { use: 'permit', area: rs[0].area, rules: ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | 256]) } : { use: 'out', why: 'resident permits beside another rule' };
  if (cats.has('nostop')) return cats.size === 1 ? { use: 'nostop', rules: ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.NO_STOPPING]) } : { use: 'out', why: 'no standing beside another rule' };
  const cw = rs.filter((r) => r.cat === 'clearway').flatMap((r) => r.windows);
  const mv = rs.filter((r) => r.cat === 'mv').flatMap((r) => r.windows.map((w) => ({ ...w, max: r.max })));
  const ld = rs.filter((r) => r.cat === 'loading').flatMap((r) => r.windows.map((w) => ({ ...w, max: r.max })));
  const paid = mv.filter((w) => w.fee), lim = mv.filter((w) => !w.fee && w.max);
  // (two parking restrictions, or two clearways, of one bay whose windows meet on a day: unread; a clearway over a parking window
  // cuts it)
  for (const set of [mv, cw, ld]) for (const d of ALL) {
    const w = set.filter((x) => x.days.includes(d)).sort((a, b) => a.from - b.from);
    for (let k = 1; k < w.length; k++) if (w[k].from < w[k - 1].to) return { use: 'out', why: 'windows that overlap' };
  }
  const cwRules = cw.flatMap((w) => w.days.map((d) => [d, hh(w.from), hh(w.to), 31, 0, FLAG.TOW | FLAG.NO_PARKING | hol(w)]));
  // a window's rules on each of its days, cut around the clearway's hours
  const cut = (w, flag, key) => w.days.flatMap((d) => less([w.from, w.to], cw.filter((c) => c.days.includes(d)))
    .map(([a, z]) => [d, hh(a), hh(z), 31, 0, flag | hol(w), 0, key]));
  if (ld.length) {
    if (mv.length) return { use: 'out', why: 'a loading zone beside a parking restriction' };
    return { use: 'loading', rules: [...ld.flatMap((w) => cut(w, FLAG.NO_PARKING | LOADING, keyOf('loading', w.max))), ...cwRules].sort(byDay) };
  }
  if (paid.length && lim.length) {
    if (cw.length) return { use: 'out', why: 'paid, time limited and a clearway' };
    return { use: 'paidlim', rules: [...paid.flatMap((w) => cut(w, FLAG.PAID, keyOf('paid', w.max))), ...lim.flatMap((w) => cut(w, 512, keyOf('limit', w.max)))].sort(byDay) };
  }
  if (paid.length) {
    const rules = paid.flatMap((w) => cut(w, FLAG.PAID, keyOf('paid', w.max)));
    if (!rules.length) return { use: 'out', why: 'paid only in its clearway\'s hours' };
    return cw.length ? { use: 'paidcw', rules: [...rules, ...cwRules].sort(byDay) } : { use: 'paid', rules: rules.sort(byDay) };
  }
  if (cw.length && lim.length) return { use: 'out', why: 'time limited around a clearway' };
  if (cw.length) return { use: 'clearway', rules: cwRules.sort(byDay) };
  if (lim.length) return { use: 'limit', rules: lim.flatMap((w) => w.days.map((d) => [d, hh(w.from), hh(w.to), 31, 0, 512 | hol(w), 0, keyOf('limit', w.max)])).sort(byDay) };
  return { use: 'out', why: 'no rule a car keeps to' };
}

// ---------- the City's kerbside fees (the fee schedule, 2025-26, from 30 March 2026, updated 1 October 2026) ------------------

/** The kerbside rate an hour by fee area: the localities OpenStreetMap draws (Perth is the schedule's "Central City (CBD)"). The
 *  schedule's Claisebrook is in East Perth, at East Perth's $5.40, but for Brown Street between Jewell Lane and Mardalup car park
 *  ($4.50, capped at $15 a day: `BROWN`). Crawley and Nedlands' $3.00 has a day rate, $16 for 10 hours. Every area adds a $2
 *  minimum. A paid bay outside them shows its hours and longest stay without a price. */
export const AREAS = {
  'Perth': { rate: 7, zone: 'Central City (CBD)' },
  'Northbridge': { rate: 6, zone: 'Northbridge' },
  'West Perth': { rate: 5.4, zone: 'West Perth' },
  'East Perth': { rate: 5.4, zone: 'East Perth' },
  'Crawley': { rate: 3, zone: 'Crawley / Nedlands', extra: '$16 for 10 hours' },
  'Nedlands': { rate: 3, zone: 'Crawley / Nedlands', extra: '$16 for 10 hours' },
};
export const BROWN = { rate: 4.5, zone: 'Claisebrook, Brown Street', extra: 'capped at $15 a day' };
const money = (v) => '$' + Number(v).toFixed(2);
/** The paid card's entry for a paid window: its rate, its longest stay and its area's line. */
export const paidEntry = (area, max) => ({ ...(area ? { rate: money(area.rate) } : {}), ...(max ? { max } : {}),
  ...(area ? { zone: [area.zone, area.extra, '$2 minimum'].filter(Boolean).join(' · ') } : {}) });

// ---------- OpenStreetMap localities --------------------------------------------------------------------------------------------

/** A relation's outer ways (Overpass `out geom`) joined end to end into rings of [lon, lat]. */
export function ringsOf(rel) {
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const segs = (rel.members || []).filter((m) => m.type === 'way' && m.role !== 'inner' && Array.isArray(m.geometry)).map((m) => m.geometry.map((g) => [g.lon, g.lat]));
  const rings = [];
  while (segs.length) {
    let ring = segs.shift();
    for (let guard = 0; !same(ring[0], ring[ring.length - 1]) && guard < 5000; guard++) {
      const end = ring[ring.length - 1], k = segs.findIndex((s) => same(s[0], end) || same(s[s.length - 1], end));
      if (k < 0) break;
      const s = segs.splice(k, 1)[0];
      ring = ring.concat(same(s[0], end) ? s.slice(1) : s.slice().reverse().slice(1));
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

// ---------- WA's public holidays (wa.gov.au, page updated 5 November 2026) ------------------------------------------------------

/** Western Australia's public holidays, 2026 and 2027, typed from the WA Government's page (the Public and Bank Holiday Act 1972):
 *  the substitute Mondays and Tuesdays it lists among them, Western Australia Day on the first Monday of June (7 June in 2027), the
 *  King's Birthday on the last Monday of September (the metropolitan date). Easter Saturday is a public holiday only from 2028. */
export const HOLIDAYS = {
  '2026-01-01': 'New Year\'s Day', '2026-01-26': 'Australia Day', '2026-03-02': 'Labour Day', '2026-04-03': 'Good Friday',
  '2026-04-05': 'Easter Sunday', '2026-04-06': 'Easter Monday', '2026-04-25': 'Anzac Day', '2026-04-27': 'Anzac Day (additional day)',
  '2026-06-01': 'Western Australia Day', '2026-09-28': 'King\'s Birthday', '2026-12-25': 'Christmas Day', '2026-12-26': 'Boxing Day',
  '2026-12-28': 'Boxing Day (additional day)',
  '2027-01-01': 'New Year\'s Day', '2027-01-26': 'Australia Day', '2027-03-01': 'Labour Day', '2027-03-26': 'Good Friday',
  '2027-03-28': 'Easter Sunday', '2027-03-29': 'Easter Monday', '2027-04-25': 'Anzac Day', '2027-04-26': 'Anzac Day (additional day)',
  '2027-06-07': 'Western Australia Day', '2027-09-27': 'King\'s Birthday', '2027-12-25': 'Christmas Day', '2027-12-26': 'Boxing Day',
  '2027-12-27': 'Christmas Day (additional day)', '2027-12-28': 'Boxing Day (additional day)',
};

// ---------- placing a bay on its block side --------------------------------------------------------------------------------------

export const MIN_SPAN = 12;   // a rule is drawn along 12 m of kerb or more (two bays); one bay of another rule among others is not
export const MIN_ROAD = 2;    // a bay this close to the centreline is in the middle of the road (centre parking): no side
// a stricter rule wins where two meet on a kerb: no stopping, then permit holders only, then a bay a car can't use (left out: the
// kerb stays blank rather than read free), then a loading zone, paid around a clearway, a clearway, paid, paid then time limited, a
// time limit
export const RANK = { nostop: 10, permit: 9, out: 8, loading: 7, paidcw: 6, clearway: 5, paid: 4, paidlim: 3, limit: 2 };
/** Where a side's rule of one use is drawn: its stretches joined across gaps of 10 m, kept where MIN_SPAN m or longer, snapped to the
 *  block's ends within SNAP m; all the block when they cover WHOLE of its kerb (less 20 m of corners). */
export function useSpans(stretches, len, min = MIN_SPAN) {
  const kept = spansOf(stretches, len).filter(([a, b]) => b - a >= min).map(([a, b]) => [a < SNAP ? 0 : a, len - b < SNAP ? len : b]);
  const own = kept.reduce((t, [a, b]) => t + b - a, 0);
  return own && own >= WHOLE * Math.max(len - 20, len / 2) ? [[0, len]] : kept;
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const LAT0 = -31.955, LON0 = 115.86;
const xy = projector(LAT0, LON0);
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
const BOX = '-31.99,115.80,-31.925,115.90';   // the City of Perth's bays, with a margin
const roadsQ = `[out:json][timeout:600];(way["highway"~"^(${ROADS})$"](${BOX});way["highway"="service"]["name"](${BOX}););out body geom;`;
const placesQ = `[out:json][timeout:300];rel["boundary"="administrative"]["admin_level"="9"](${BOX});out geom;`;

async function overpassQ(q) {
  for (let round = 0; round < 3; round++) for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no elements`);
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  throw new Error('no Overpass instance answered');
}
/** The layer's every polygon, 2,000 at a time, in WGS84. */
async function fetchBays() {
  const feats = [];
  for (let off = 0; ; off += 2000) {
    const u = `${LAYER}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&orderByFields=OBJECTID&resultOffset=${off}&resultRecordCount=2000`;
    const j = await (await fetchRetry(u, {}, { log })).json();
    if (!Array.isArray(j.features)) throw new Error('the bays layer answered without features');
    feats.push(...j.features);
    if (j.features.length < 2000) break;
  }
  return JSON.stringify({ type: 'FeatureCollection', features: feats });
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const feats = JSON.parse(await cached(SOURCES.bays.file, fetchBays, refresh)).features;
  if (feats.length < 8000 || !['RESTRICT_CODE', 'RESTRICT_TYPE', 'FEE', 'RESTRICT_DESC', 'EditDate'].every((k) => k in feats[0].properties)) throw new Error(`bays: ${feats.length} polygons, or a field is missing (the dataset changed)`);
  const ways = JSON.parse(await cached('osm-roads.json', () => overpassQ(roadsQ), refresh)).elements;
  const rels = JSON.parse(await cached('osm-localities.json', () => overpassQ(placesQ), refresh)).elements.filter((e) => e.type === 'relation' && e.tags && e.tags.name);
  const places = rels.map((r) => ({ name: r.tags.name, rings: ringsOf(r) })).filter((p) => p.rings.length);
  const localityAt = (pt) => places.find((p) => p.rings.some((ring) => inRing(pt, ring)))?.name || '';
  log(`${feats.length} polygons, ${ways.length} OSM ways, ${places.length} localities (${places.map((p) => p.name).join(', ')})`);
  const edited = tally(feats, (f) => new Date(f.properties.EditDate).toISOString().slice(0, 10));

  // 1. the polygons joined back into bays (one outline, its restrictions); the exact duplicates dropped, and a bay drawn twice (two
  // outlines within 1.5 m with the same restrictions) kept once
  const ringKey = (g) => ringOf(g).slice(0, -1).map(([a, b]) => a.toFixed(7) + ',' + b.toFixed(7)).sort().join(';');
  const byRing = new Map();
  let dupRows = 0;
  for (const f of feats) {
    if (!f.geometry) continue;
    const k = ringKey(f.geometry);
    if (!byRing.has(k)) byRing.set(k, { g: f.geometry, rows: [], seen: new Set() });
    const b = byRing.get(k), sig = [ws(f.properties.RESTRICT_TYPE), ws(f.properties.FEE), ws(f.properties.RESTRICT_DESC)].join('|');
    if (b.seen.has(sig)) { dupRows++; continue; }
    b.seen.add(sig); b.rows.push(f.properties);
  }
  const bays = [];
  for (const b of byRing.values()) {
    const pts = ringOf(b.g).slice(0, -1);
    const c = [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
    bays.push({ pts, c, m: xy(c), rows: b.rows, sig: [...b.seen].sort().join('§') });
  }
  const grid = new Map(), kept = [];
  let twice = 0;
  for (const b of bays) {
    const cx = Math.floor(b.m[0] / 5), cy = Math.floor(b.m[1] / 5);
    const around = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => grid.get((cx + i) + ',' + (cy + j)) || []));
    if (around.some((o) => o.sig === b.sig && Math.hypot(o.m[0] - b.m[0], o.m[1] - b.m[1]) < 1.5)) { twice++; continue; }
    if (!grid.has(cx + ',' + cy)) grid.set(cx + ',' + cy, []);
    grid.get(cx + ',' + cy).push(b); kept.push(b);
  }
  log(`${bays.length} bays (${dupRows} duplicate rows dropped), ${twice} bays drawn twice kept once: ${kept.length}`);

  // 2. each bay on its block side: the nearest block within 30 m whose line most of it lies along, favouring a block its long side
  // runs along (a parallel bay near a corner belongs to its own street, not the cross street a few metres off)
  const blocks = blocksOf(ways), F = frame(LAT0, LON0), near = blockGrid(blocks, F), blockById = new Map(blocks.map((b) => [b.id, b]));
  for (const b of blocks) b.len = lenOf(b.coords.map(xy));
  const placed = [], unplaced = [];
  for (const bay of kept) {
    const ax = F.axis(bay.pts);
    let best = null;
    for (const blk of near(bay.c, 30)) {
      const p = F.placeBay(bay.pts, blk.coords);
      if (!p || p.d > 30) continue;
      const along = ax && p.dir ? Math.abs(ax[0] * p.dir[0] + ax[1] * p.dir[1]) : 1, score = p.d / Math.max(along, 0.3);
      if (!best || score < best.score) best = { score, blk, p };
    }
    if (!best) { unplaced.push('no street within 30 m'); continue; }
    if (best.p.d < MIN_ROAD) { unplaced.push('in the middle of the road'); continue; }
    placed.push({ ...bay, blk: best.blk, side: best.p.side, t0: best.p.t0, t1: best.p.t1, hood: localityAt(bay.c) });
  }
  log(`placed ${placed.length} bays; not placed ${JSON.stringify(tally(unplaced, (x) => x))}`);

  // 3. each bay's use and rules, its price by its area (Brown Street's in East Perth its own)
  const paid = {}, paidKeys = new Map(), outWhy = [], useCount = {};
  const keyFor = (e) => { const k = JSON.stringify(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'p' + (paidKeys.size + 1)); paid['p' + paidKeys.size] = e; } return paidKeys.get(k); };
  const unread = [];
  for (const bay of placed) {
    const rs = bay.rows.map(restrictionOf);
    for (const r of rs) if (r.cat === 'other' && /"/.test(r.why)) unread.push(r.why);
    const area = bay.hood === 'East Perth' && /^Brown Street$/i.test(bay.blk.name) ? BROWN : AREAS[bay.hood] || null;
    let u = bayUse(rs, (kind, max) => keyFor(kind === 'paid' ? paidEntry(area, max) : { max }));
    // (St Georges Terrace's clearways stay out, its loading zones' among them: Street View found its data wrong between them, perth.md;
    // owner, 2026-12-16: keep them out)
    if (u.use === 'loading' && /^St Georges Terrace$/i.test(bay.blk.name) && u.rules.some((r) => r[5] & FLAG.TOW)) u = { use: 'out', why: 'St Georges Terrace\'s clearways' };
    bay.use = u.use; bay.rules = u.rules || null; bay.rk = u.use === 'out' ? 'out' : u.use + ' ' + JSON.stringify(u.rules);
    if (u.use === 'out') outWhy.push(u.why);
    useCount[u.use] = (useCount[u.use] || 0) + 1;
  }
  log(`bays by use ${JSON.stringify(useCount)}; out ${JSON.stringify(tally(outWhy, (x) => x))}`);

  // 4. each side's stretches by use and rule; per use, where it runs (useSpans); one rule per use, the one along most kerb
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

  // 5. blocks out, cut where their sides' rules begin and end: on each piece each side takes its strictest rule covering half of it
  // (a bay a car can't use wins over the others and leaves the piece's side blank)
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { paid: 0, paidcw: 0, paidlim: 0, clearway: 0, limit: 0, loading: 0, permit: 0, nostop: 0 }, sideRows = [];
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
    const hood = topOf(hoodLen), base = { s: b.name, l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(hood ? { h: hood === 'Perth' ? 'Perth CBD' : hood } : {}) };
    let n = 0;
    for (const x of drawn) {
      const whole = drawn.length === 1 && x.p === 0 && x.q === b.len;
      const g = whole ? b.coords : sliceLine(xy, b.coords, x.p, x.q);
      const c = whole ? id : `${id}.${++n}`;
      out.push({ c, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d: x.d.map(([lr, e]) => [lr, compass(xy, b.coords, lr) + ' side', e.rules]) });
      for (const [lr, e] of x.d) {
        nSides++; counts[e.use]++;
        sideRows.push({ c, street: base.s, l: base.l, h: base.h || '', side: lr, label: compass(xy, b.coords, lr) + ' side', use: e.use, m: Math.round(x.q - x.p), mid: g[Math.floor(g.length / 2)], rules: e.rules });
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
  const republished = Object.keys(edited).sort().pop();
  fs.mkdirSync(OUT, { recursive: true });
  const usedPaid = new Set(out.flatMap((x) => x.d.flatMap(([, , rs]) => rs.map((r) => r[7]).filter(Boolean))));
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, sources: [SOURCES.bays.page, PAGES.fees, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of the City of Perth\'s Parking Bays Restrictions (data.wa.gov.au, CC BY 4.0, City of Perth), with the kerbside rates of the City of Perth Parking fee schedule; this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); metered sides (flag 128, their rate, longest stay and area at rule[7] in `paid`), time limited sides (flag 512, the time limit kind, their longest stay in `paid`), clearway sides (their hours, flag 2 | 32), metered sides under a clearway in the peaks (paid around the clearway, then the clearway), metered sides free with their time limit at other hours (paid windows flag 128, the time limited ones 512, their longest stay in `paid`), loading zones (no parking for other cars in their hours, flag 32 | 1024, their limit in `paid`, a clearway\'s hours beside where they have one), sides for resident permit holders only at all times (seven all-day rules, flag 1 | 32 | 256), no standing sides (seven all-day rules, flag 1 | 32 | 64); a rule naming its days stops on public holidays (Road Traffic Code r 303), one naming none has flag 1; a side not listed is not in the data' },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { bays: fetched(SOURCES.bays.file), osm: fetched('osm-roads.json') }, republished });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const report = {
    generated,
    in: { polygons: feats.length, edited, duplicateRows: dupRows, baysDrawnTwice: twice, bays: kept.length,
      types: tally(feats, (f) => ws(f.properties.RESTRICT_TYPE)), descriptions: Object.keys(tally(feats, (f) => ws(f.properties.RESTRICT_DESC))).length,
      osmWays: ways.length, blocks: blocks.length, localities: places.map((p) => p.name).sort() },
    rules: {
      paid: 'A motor vehicle bay with a fee ("MOTOR VEHICLE 3 HOUR MON-FRI 8AM-6PM", FEE Y): paid in its hours (flag 128), its longest stay and its area\'s rate in the card (the City of Perth Parking fee schedule, 2025-26: Central City $7.00, Northbridge $6.00, West Perth and East Perth $5.40, Brown Street in Claisebrook $4.50 capped at $15 a day, Crawley / Nedlands $3.00 or $16 for 10 hours; a $2 minimum). A Sunday window the text doesn\'t mark no fee stays paid, the stricter reading of an uncertain fee (the schedule charges Mon-Sat, and Newcastle Street\'s sign says no fee payable on Sunday afternoons where the data doesn\'t), its time limit right either way',
      limit: 'A motor vehicle bay with no fee and a limit ("MOTOR VEHICLE 2 HOUR NO FEE MON-FRI 8AM-5PM"): free up to its longest stay in its hours (flag 512, the time limit kind)',
      clearway: 'A clearway ("CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM"): no stopping in its hours, tow away (flag 2 | 32): Main Roads WA tows from the CBD\'s clearways. A bay time limited between them is left out (no view yet)',
      paidThenClearway: 'A metered bay that is a clearway in the peaks (its two polygons, "MOTOR VEHICLE 1 HOUR MON-FRI 9AM-4.15PM, SAT 8AM-6PM" and the clearway\'s): paid around the clearway (flag 128), the clearway in its hours (flag 2 | 32): Brisbane\'s "paid, then clearway" view',
      paidThenLimit: 'A metered bay free with its time limit at other hours ("MOTOR VEHICLE 3 HOUR MON-FRI 8AM-6PM (FEE), SAT-SUN 9AM-9PM(NO FEE)", "MOTOR VEHICLE 1 HOUR FEE PAYABLE, MON-SAT 8AM-6PM, SUN 12PM-6PM NO FEE"): paid in its paid windows (flag 128, the card), free up to its longest stay in the others (flag 512): the page\'s "paid, then time limited" view (owner pick 2026-12-16)',
      loading: 'A loading zone ("LOADING ZONE 30 MIN MON-SAT 8AM-6PM"): for a commercial vehicle loading or unloading goods, up to its time, in its hours (local law 2.8): no parking for any other car then (flag 32 | 1024, worded "Loading zone", its limit in `paid`); a clearway\'s hours beside it where the bay has them; "AT ALL TIMES" every day, public holidays too (flag 1). A loading zone that is a taxi, pick up or charter zone at other hours is left out (owner pick 2026-12-16)',
      permit: '"NO STANDING AT ALL TIMES RESIDENT PERMITS EXCEPTED AREA 1": for permit holders only at all hours (seven all-day rules, flag 1 | 32 | 256)',
      nostop: '"NO STANDING AT ALL TIMES" (police, ambulances or other vehicles excepted): no stopping at any time (seven all-day rules, flag 1 | 32 | 64)',
      holidays: 'Road Traffic Code 2000 r 303: a sign that names its days doesn\'t apply on a public holiday unless it says so; one with no days ("AT ALL TIMES") applies every day (flag 1). No Perth sign in the data names public holidays',
      leftOut: { bays: tally(outWhy, (x) => x), unread: tally(unread, (x) => x),
        paidLimitClearway: 'Bays paid at some hours, time limited at others and a clearway in the peaks (Beaufort, Francis and Milligan Streets: "MOTOR VEHICLE 2 HOUR MON-FRI 9AM-6PM, SAT 8AM-6PM, NO FEE SUN 12PM-6PM" under "CLEARWAY MON-FRI 6:30AM-9AM"): three rules on one kerb, no view yet (perth.md)' },
    },
    placement: { method: 'Each bay (its polygons joined back by outline) on the nearest block within 30 m that most of it lies along, favouring a block its long side runs along, on the side most of its outline lies; a bay within 2 m of the centreline is centre parking, left out. A side\'s rule of one use is drawn where its bays run 12 m or more, joined across 10 m gaps, run to the block\'s end within 10 m, all the block at 80% of its kerb; on each piece of a block a side takes its strictest rule covering half of it (no standing, permit holders, a bay a car can\'t use, which leaves the piece blank, a loading zone, paid around a clearway, a clearway, paid, paid then time limited, a time limit)',
      placedBays: placed.length, unplaced: tally(unplaced, (x) => x), byUse: useCount },
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why) },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, blankPieceSides: blankPieces,
      paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length, localities: neighborhoods.map((x) => x.name), segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, rule: 'Western Australia\'s public holidays, 2026 and 2027 (wa.gov.au), the substitute days among them; Road Traffic Code r 303 stops a sign that names its days' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/perth/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

export function cityJson({ bounds, neighborhoods = [], fetched, republished }) {
  const read = '2026-12-15';
  return {
    id: 'perth', name: 'Perth', region: 'Australia', tz: 'Australia/Perth',
    center: [-31.9545, 115.8585], zoom: 15, bounds,   // the CBD: Hay Street and Murray Street malls, the Terrace
    languages: ['en-AU'],
    neighborhoods,
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays, holidayRule: 'all',
    // stopping in a clearway in its hours (the local law's "prohibited period", item 3 of the 2023 schedule): the sheet's fact on a
    // clearway side
    fine: '$200', tow: 'yes', fineSource: PAGES.localLaw2023,
    // a kind's own: no standing $200 (a prohibited period), staying past a limit or not paying $60; a loading zone's, $100 for a car
    // that isn't a commercial vehicle loading (2.8(1)(a))
    kindFines: { nostop: '$200', paid: '$60', disc: '$60', loading: '$100' },
    fineNote: 'Stopping in a clearway in its hours: $200, and Main Roads WA tows the car (call 138 138; its compound is at 57 John Street, Northbridge). No standing: $200. Staying past the time limit or not paying: $60. A bay for permit holders without a permit: $120. A loading zone in its hours without a commercial vehicle loading: $100. The City of Perth Parking Local Law, 2023 amounts',
    agency: 'the City of Perth', scheduleUrl: PAGES.fees,
    portal: 'https://catalogue.data.wa.gov.au/organization/city-of-perth', currency: 'AUD',
    kinds: true,   // metered, time limited, permit holders only and no standing sides (lib/city.js)
    // the time limit kind (lib/city.js 'disc', flag 512), without a disc: "Free for 2 hours / Until 2pm"
    limit: { name: 'Time limit', about: 'free parking with a time limit' },
    sources: [
      { name: `Parking Bays Restrictions (City of Perth), republished ${republished || '2026-12-14'}`, url: SOURCES.bays.page, license: 'CC BY 4.0, City of Perth', derived: true, fetched: fetched.bays },
      { name: 'OpenStreetMap streets and localities (the blocks the bays are placed on, the fee areas)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'Parking fees: kerbside rates by area, from 30 March 2026 (City of Perth Parking)', url: PAGES.fees, license: 'City of Perth page', fetched: read },
      { name: 'City of Perth Parking 2025/2026 Fee Schedule, updated 1 October 2026', url: PAGES.feeSchedule, license: 'City of Perth', fetched: read },
      { name: 'City of Perth Parking Local Law 2017 (Government Gazette, 28 February 2017)', url: PAGES.localLaw, license: 'Law', fetched: read },
      { name: 'City of Perth Parking Amendment Local Law 2023: the modified penalties (Government Gazette, 15 December 2023)', url: PAGES.localLaw2023, license: 'Law', fetched: read },
      { name: 'Road Traffic Code 2000, r 303: signs on public holidays (as at 23 June 2021)', url: PAGES.roadTrafficCode, license: 'Law', fetched: read },
      { name: 'Towing in Perth: clearways, bus lanes and no stopping zones (Main Roads WA)', url: PAGES.towing, license: 'Main Roads WA page', fetched: read },
      { name: 'Public holidays in Western Australia, 2026 and 2027 (WA Government)', url: PAGES.holidays, license: 'WA Government page', fetched: read },
    ],
    credit: 'Parking data: City of Perth (CC BY 4.0). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.bays.page,
    paidNote: 'Pay at the meter (by plate, card or phone) or in the EasyPark app · the sign shows its hours and time limit',
    paidAfterpass: 'Not paying, or staying past the time limit: a $60 fine. Where the sign says no fee on Sundays, its time limit still holds. On public holidays a sign that names its days doesn\'t apply.',
    discAfterpass: 'Staying longer than the sign allows: a $60 fine, and coming back to the same stretch within an hour counts. On public holidays a sign that names its days doesn\'t apply.',
    // the line of a metered kerb under a clearway in the peaks (paid, then clearway: city-page.mjs's mixed edits), after paidAfterpass
    // in its paid hours
    mixedAfterpass: 'Clearway: no stopping in its hours. Main Roads WA tows a car left there, and the City fines it $200.',
    // the line under a no standing side's facts
    noStopAfterpass: 'No standing at any time, public holidays too: a $200 fine.',
    // the line under a loading zone's facts (city-page.mjs: a side whose rule then is a loading zone's, flag 1024)
    loadingAfterpass: 'Loading zone: in its hours only for a commercial vehicle loading or unloading goods, up to the time on its sign. Any other car stopped there: a $100 fine. On public holidays a sign that names its days doesn\'t apply.',
    // what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs)
    covers: ['Perth CBD', 'Northbridge', 'East and West Perth'],
    cardNote: 'The City of Perth\'s own streets, mostly the CBD',
    words: {
      title: 'Perth Parking Map: CBD Clearways, Meters, Time Limits | CURB',
      what: 'parking rules', tagline: 'the clearways, meters and time limits of the City of Perth\'s streets, mostly the CBD',
      owner: 'City', source: 'the City of Perth\'s open data',
      rule: 'CURB\'s Perth covers the City of Perth\'s own streets, mostly the CBD, bay by bay: clearways in the peaks, usually 7:30 to 9am and 4:15 to 6pm on weekdays, where Main Roads WA tows; meters, mostly 8am to 6pm Monday to Saturday at $7.00 an hour in the CBD, with their time limits, many free with the limit at weekends or on Sunday afternoons; free time limits; loading zones; and resident permit zones.',
      // (the line under a resident permit side's facts, the one kind of side without its own: every clearway here is a metered
      // kerb's, which reads mixedAfterpass; and the street pages' sentence on their rules)
      afterpass: 'Resident permit zones: no standing at any time for a car without the area\'s permit, a $120 fine. Clearways: no stopping in their hours; Main Roads WA tows (call 138 138) and the City fines $200.',
      when: 'Each kerb follows its own sign. Clearways run in the weekday peaks; meters, time limits and loading zones mostly 8am to 6pm Monday to Saturday, some into the evening or on Sundays. On public holidays a sign that names its days doesn\'t apply (Road Traffic Code r 303).',
      dataNotes: 'Every bay comes from the City of Perth\'s Parking Bays Restrictions (CC BY 4.0), as republished on 15 December 2026, put on its side of the OpenStreetMap street; prices from the City\'s fee schedule by area. Left out: bus and taxi zones, motorcycle and ACROD bays, loading zones that are taxi or pick up zones at other hours, Main Roads\' clearways outside the City\'s bays, and streets outside the City of Perth. A street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Perth time. They come before a clearway\'s or a loading zone\'s hours start. Metered and time limited kerbs have none: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On Western Australia\'s public holidays a sign that names its days doesn\'t apply unless it says so (Road Traffic Code r 303): weekday clearways, meters, time limits and loading zones are off. Signs with no days, like resident permit zones, still apply. CURB\'s colours and alerts already know.',
      faq: [
        ['What does CURB cover in Perth?', 'The City of Perth\'s own streets, bay by bay, from the City\'s data: the CBD, Northbridge, East Perth, West Perth and the streets around the University of Western Australia. Main Roads\' highways and the other councils (Vincent, Subiaco, South Perth) aren\'t in it: check the signs there.'],
        ['What is a clearway?', 'A stretch of road where you can\'t stop in the hours on its signs, usually 7:30 to 9am and 4:15 to 6pm on weekdays in the CBD. Main Roads WA tows a car left in one to its compound at 57 John Street, Northbridge (call 138 138), and the City fines it $200.'],
        ['What does 2P mean?', 'Two hours\' parking in the hours on the sign, paid or free as the sign says. Coming back to the same stretch of road within an hour counts as staying. Staying past the limit is a $60 fine.'],
      ],
    },
    // Australian English (lib/i18n-gb.js 'en-AU'): Perth's no parking windows are its clearways (flag 2 | 32): the page and the pushes
    // say so. Its loading zones (flag 32 | 1024) are worded "Loading zone" by the page and the pushes themselves, never "Clearway".
    words_au: {
      ban: 'Clearway',
      phrases: [['No parking', 'Clearway'], ['no parking', 'clearway'], ['NO PARKING', 'CLEARWAY']],
    },
    og: { h1: 'Know where to<br>park in Perth', sub: 'The City of Perth\'s clearways, meters and time limits, street by street, with alerts.',
      from: 'from City of Perth open data', no: 'CLEARWAY', days: 'MON – FRI', time: '7:30 <small>AM</small> <span class="to">–</span> 9 <small>AM</small>',
      tow: 'TOW AWAY', plate: 'Park until <em>Wed 7:30am</em>' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
