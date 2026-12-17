#!/usr/bin/env node
// The Gold Coast (the City of Gold Coast, Queensland) for CURB (research in docs/multi-city/gold-coast.md), in Australian English
// (lib/i18n-gb.js, 'en-AU', as Brisbane, Sydney and Perth). Builds data/gold-coast/ from:
//
//   1. The City's Parking Bays (its ArcGIS admin view, CC BY 4.0, credit "City of Gold Coast"): one polygon per bay, 24,299, each
//      with a parking type ("2 HOUR TIMED", "4 HOUR PAID", "LOADING ZONE", "UNRESTRICTED") and the sign's text as the City types it
//      ("2P 9AM-5PM MON-FRI, 9AM-12NOON SAT", "3P 9AM-5PM SAT, SUN & PUBLIC HOLS", "4P METER 9AM - 5PM MON - SAT"). Off-street car
//      park bays are mixed in: a bay inside the City's Parking Area polygons of class PARKING_OFFSTREET, inside an OpenStreetMap car
//      park, or on a car park's "street" ("CAREY CARPARK") is left out.
//   2. The City's Traffic Areas (CC BY 3.0 on the City's hub): the area-wide limit of each ("3P 9-5 MF") for the bays its signs leave
//      unrestricted; the event-only areas left out but Main Beach's on the Gold Coast 500's dates (`EVENT_DAYS`, typed by hand from the
//      organiser's page), and the Mermaid Beach to Burleigh Heads area left out (the Council postponed it on 22 October 2026).
//   3. The City's pages for its meters' fees by area (Southport, Surfers Paradise, Broadbeach by street, Bundall) and its parking fines
//      (Subordinate Local Law No. 2.1 (Regulated Parking) 2006, schedule 3, in penalty units at $172.70 from 1 July 2026).
//   4. OpenStreetMap (ODbL) for the street centrelines (a block is an OSM road cut at every junction) and its car parks.
//      data/gold-coast/segments.json is a derived database of OpenStreetMap (its _meta).
//
// The rules (docs/multi-city/gold-coast.md): Queensland's Road Rules s 318(3), "If information on a traffic control device ...
// indicates that it applies on a particular day of the week, the device does not have effect on a day that is a public holiday for
// the place unless information on the device states otherwise"; where the City's pages say more (meters charging on public holidays
// in its five metered areas; time limits holding on them in Surfers Paradise, Broadbeach and Burleigh Heads), the rule stays in force
// (owner, 2026-12-15: a wrong "free" costs a fine). Time zone Australia/Brisbane (no daylight saving).
//
// Run: node scripts/cities/gold-coast.mjs [--refresh]   (inputs cached in private/cache/gold-coast/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, projector, lenOf, compass, cacheIn, fetchRetry, OVERPASS, inPolys, polysOf } from './france.mjs';
import { blocksOf } from './barcelona.mjs';
import { cutsOf, sliceLine, crossNames } from './lisbon.mjs';
import { FLAG, holidaysOf, nameKey, QLD_EVENTS, QLD_EVENTS_SOURCE } from './brisbane.mjs';
import { frame, blockGrid, ringOf } from './dutch-curbs.mjs';
import { useSpans, RANK, MIN_SPAN, MIN_ROAD, LOADING } from './perth.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/gold-coast/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/gold-coast/';
const log = (...a) => console.error('[gold-coast]', ...a);
const cached = cacheIn(CACHE, log);

const ADMIN = 'https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/';
const HUB = 'https://services.arcgis.com/3vStCH7NDoBOZ5zn/arcgis/rest/services/';
export const SOURCES = {
  bays: { file: 'bays.json', layer: ADMIN + 'Parking_Bays_view/FeatureServer/0', item: 'https://www.arcgis.com/home/item.html?id=545a3e2bd27341faaa262caa62b34c09',
    page: 'https://data-goldcoast.opendata.arcgis.com/datasets/ec4cb6b6ea2a4b4d99905b029d38cade_0' },
  areas: { file: 'areas.json', layer: ADMIN + 'Parking_Area_view/FeatureServer/0' },
  traffic: { file: 'traffic-areas.json', layer: HUB + 'Traffic_Area/FeatureServer/0', page: 'https://data-goldcoast.opendata.arcgis.com/' },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
// the City's pages behind the rules, the fees and the fines (read 16 December 2026, UTC)
const GC = 'https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/';
export const PAGES = {
  metered: GC + 'Metered-parking',
  southport: GC + 'Traffic-areas/Southport-parking',
  surfers: GC + 'Traffic-areas/Surfers-Paradise-parking',
  broadbeach: GC + 'Traffic-areas/Broadbeach-parking',
  bundall: GC + 'Traffic-areas/Bundall-Chevron-Island-parking',
  burleigh: GC + 'Traffic-areas/Burleigh-Heads-parking',
  trafficAreas: GC + 'Traffic-areas',
  mainBeach: GC + 'Traffic-areas/Main-Beach-event-day-parking',
  safe: GC + 'Safe-legal-parking',
  fines: GC + 'Parking-fines',
  penaltyUnits: 'https://www.goldcoast.qld.gov.au/Services/Report-pay-apply/Appeal-an-infringement-notice/Penalty-units',
  subordinateLaw: 'https://www.goldcoast.qld.gov.au/files/sharedassets/public/v/3/pdfs/local-laws/ll-2-sub-reg-pkg-consolidated_.pdf',
  roadRules: 'https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2009-0194',
  holidays: 'https://www.qld.gov.au/recreation/travel/holidays/public',
  showHolidays: 'https://www.qld.gov.au/recreation/travel/holidays/show',
};

// ---------- the sign's text -------------------------------------------------------------------------------------------------------

const DAY = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0 };
const ORDER = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const DAYW = 'MON|TUE|WED|THU|FRI|SAT|SUN';
/** The City's sign text, made regular: upper case, "9.00am" → "9:00AM", "12 NOON" → "12PM", "MON - SAT" → "MON-SAT", "9AM -
 *  5PM" → "9AM-5PM", the City's typos ("PUBIC", "HOLSEXPECT", "EXPECT AS SIGNED"). */
export function normDesc(s) {
  return ws(String(s ?? '').replace(/[–—]/g, '-')).toUpperCase()
    .replace(/\bPUBIC\b/g, 'PUBLIC').replace(/\bDYAS\b/g, 'DAYS').replace(/\bFRID\b/g, 'FRI').replace(/\b7 (PUBLIC HOL)/g, '& $1').replace(/HOLSEXPECT/g, 'HOLS EXCEPT').replace(/\bEXPECT AS SIGNED\b/g, 'EXCEPT AS SIGNED')
    .replace(/\bMONDAY\b/g, 'MON').replace(/\bTUESDAY\b/g, 'TUE').replace(/\bWEDNESDAY\b/g, 'WED').replace(/\bTHURSDAY\b/g, 'THU')
    .replace(/\bFRIDAY\b/g, 'FRI').replace(/\bSATURDAY\b/g, 'SAT').replace(/\bSUNDAY\b/g, 'SUN').replace(/\bM-F\b/g, 'MON-FRI')
    .replace(/\b12\s*NOON\b|\bNOON\b|\b12N(?=\s|[A-Z]|$)/g, '12PM ').replace(/\bMIDNIGHT\b|\bMID\b/g, '12AM')
    .replace(/(\d)\.(\d\d)/g, '$1:$2').replace(/(\d)\s+(AM|PM)\b/g, '$1$2')
    .replace(new RegExp(`\\b(${DAYW})\\s*(?:-|TO)\\s*(${DAYW})\\b`, 'g'), '$1-$2')
    .replace(/(\d(?:AM|PM)?)\s*(?:-|TO)\s*(\d)/g, '$1-$2').replace(/(\d(?:AM|PM)?-\d{1,2}(?::\d\d)?)P\b/g, '$1PM')
    .replace(/\s+/g, ' ').trim();
}
const hourOf = (h, m, ap) => { let x = (+h % 12) + (ap === 'PM' ? 12 : 0); if (ap === 'AM' && +h === 12) x = 0; return x + (+m || 0) / 60; };
const daysOf = (a, b) => { if (!b) return [DAY[a]]; const i = ORDER.indexOf(a), j = ORDER.indexOf(b); return j < i ? null : ORDER.slice(i, j + 1).map((d) => DAY[d]); };
// the words of a sign this build reads, in the order they're tried; a word not among them leaves the sign unread
const TOKENS = [
  ['limit', /(\d+|1\/4|1\/2) ?P\b(?! ?MIN)/y], ['limitHour', /(\d+|1\/4|1\/2) HOUR PARKING\b/y], ['limitMin', /P ?(\d+) ?MIN(?:UTE)?S?\b/y], ['limitMin2', /(\d+) MINUTES? PARKING\b/y],
  ['p', /P(?= |$)/y], ['meter', /METER\b/y], ['timed', /TIMED\b/y],
  ['time', /(\d{1,2})(?::(\d\d))?(AM|PM)?-(\d{1,2})(?::(\d\d))?(AM|PM)/y],
  ['days', new RegExp(`(${DAYW})(?:-(${DAYW}))?\\b`, 'y')],
  ['all', /(?:DAILY|EVERY ?DAY|ALL DAYS|ANY DAY|AT ANY TIME|ANY TIME|ALL DAY)\b/y],
  ['hol', /(?:INCLUDING |INC |INCL )?(?:PUBLIC|PUB) HOL(?:IDAY|S)?S?\b/y],
  ['free4', /\(FIRST 4 HOURS FREE\)/y],
  ['skip', /(?:EXCEPT AS SIGNED|PARKING AREA|(?:CENTRAL |SOUTHERN |SOUTHPORT )?TRAFFIC AREA|ANGLE|PARALLEL|INCLUDING|INC|PARKING|REAR IN|FRONT IN)\b/y],
  ['sep', /(?:,|&|\.|;|-|\(|\)|AND\b)/y],
];
/**
 * A bay's sign text and parking type → its windows: [{ days, named, hol, from, to, paid, max }] (max in minutes, null where the sign
 * sets none), or { why } when a word isn't read. A clause starts at each limit ("1/4P 9AM - 5PM AND 2P 5PM - 10PM (EVERY DAY)", "4P
 * METER 9AM-5PM MON-SAT AND 1P TIMED 9AM-5PM SUN"). Within a clause, days before the first time go with the times after them ("MON-FRI
 * 9AM-5PM SAT 9AM-12PM"), days after it with the times before them ("9AM-5PM MON-FRI, 9AM-12PM SAT", "7-9AM & 2-4PM MON-FRI"); times
 * with no days run every day, not named (s 318(3) doesn't stop them); days with no times all day; no times nor days, all day every day.
 * "PUBLIC HOLS", "INCLUDING PUBLIC HOLIDAYS" mark the clause's windows as holding on public holidays. A clause is paid where it says
 * METER, or every clause where the type is a paid one and none says METER or TIMED. Its longest stay is its own ("2P") or the type's.
 */
/** A parking type's longest stay in minutes ("2 HOUR TIMED" 120, "1/4 HOUR TIMED" 15, "5 MINUTES TIMED" 5), null for "ALL DAY PAID". */
export function typeMaxOf(type) {
  const T = ws(type).toUpperCase();
  return /^(\d+) HOUR/.test(T) ? +/^(\d+)/.exec(T)[1] * 60 : /^1\/4 HOUR/.test(T) ? 15 : /^1\/2 HOUR/.test(T) ? 30 : /^(\d+) MINUTES/.test(T) ? +/^(\d+)/.exec(T)[1] : null;
}
export function windowsOf(text, type = '') {
  const s = normDesc(text), T = ws(type).toUpperCase(), typeMax = typeMaxOf(T);
  const typePaid = /PAID$/.test(T);
  const clauses = [];
  let cur = null, free4 = false;
  const open = (max, explicit) => { cur = { max, explicit, meter: false, timed: false, hol: false, items: [] }; clauses.push(cur); };
  for (let i = 0; i < s.length;) {
    if (s[i] === ' ') { i++; continue; }
    let hit = null;
    for (const [k, re] of TOKENS) { re.lastIndex = i; const m = re.exec(s); if (m) { hit = [k, m]; i = re.lastIndex; break; } }
    if (!hit) return { why: `unread "${s}"` };
    const [k, m] = hit;
    if (k === 'limit' || k === 'limitHour') open(m[1] === '1/4' ? 15 : m[1] === '1/2' ? 30 : +m[1] * 60, true);
    else if (k === 'limitMin' || k === 'limitMin2') open(+m[1], true);
    else if (k === 'p') open(null, false);
    else if (k === 'free4') free4 = true;
    else if (k === 'skip' || k === 'sep') { if (k === 'sep' && cur && m[0] !== '(' && m[0] !== ')') cur.items.push({ k: 'sep' }); }
    else {
      if (!cur) open(null, false);
      if (k === 'meter') cur.meter = true;
      else if (k === 'timed') cur.timed = true;
      else if (k === 'hol') cur.hol = true;
      else if (k === 'time') {
        let to = hourOf(m[4], m[5], m[6]), from = hourOf(m[1], m[2], m[3] || m[6]);
        if (!m[3] && from >= to && m[6] === 'PM') from = hourOf(m[1], m[2], 'AM');   // "10-2PM"
        if (to === 0) to = 24;
        if (!(from < to)) return { why: `hours "${m[0]}"` };
        cur.items.push({ k: 'time', from, to });
      } else if (k === 'days') { const d = daysOf(m[1], m[2]); if (!d) return { why: `days "${m[0]}"` }; cur.items.push({ k: 'days', days: d, named: true }); }
      else if (k === 'all') cur.items.push({ k: 'days', days: ALL, named: false });
    }
  }
  if (!clauses.length) return { why: 'no sign text' };
  const anyMeter = clauses.some((c) => c.meter), anyLimit = clauses.some((c) => c.explicit);
  const out = [];
  for (const c of clauses) {
    // days joined by a separator or nothing make one set ("SAT, SUN & PUBLIC HOLS", "SAT & SUN")
    const items = [];
    for (const it of c.items) {
      const last = items[items.length - 1];
      if (it.k === 'days' && last && last.k === 'days' && last.open) { last.days = [...new Set([...last.days, ...it.days])]; last.named = last.named && it.named; continue; }
      if (it.k === 'sep') { if (last && last.k === 'days') last.open = true; continue; }
      if (last && last.k === 'days') last.open = false;
      items.push(it.k === 'days' ? { ...it, open: true } : it);
    }
    const times = items.filter((x) => x.k === 'time'), dayItems = items.filter((x) => x.k === 'days');
    const wins = [];
    if (!times.length) {
      const d = dayItems.length ? { days: [...new Set(dayItems.flatMap((x) => x.days))], named: dayItems.every((x) => x.named) } : { days: ALL, named: false };
      wins.push({ ...d, from: 0, to: 24 });
    } else if (items[0].k === 'days') {
      let d = null;
      for (const it of items) if (it.k === 'days') d = it; else wins.push({ days: d.days, named: d.named, from: it.from, to: it.to });
    } else {
      let pend = [];
      for (const it of items) {
        if (it.k === 'time') pend.push(it);
        else { for (const t of pend) wins.push({ days: it.days, named: it.named, from: t.from, to: t.to }); pend = []; }
      }
      for (const t of pend) wins.push({ days: ALL, named: false, from: t.from, to: t.to });
    }
    const paid = c.meter || (typePaid && !anyMeter && !c.timed);
    // (a clause with no limit of its own takes the type's, unless another clause gives one: "1/2P ... & P METER ..." is paid
    // with no longest stay)
    const max = c.explicit ? c.max : anyLimit ? null : typeMax;
    for (const w of wins) out.push({ ...w, hol: c.hol, paid, max, ...(free4 && paid ? { free4: true } : {}), ...(c.explicit && typeMax && c.max !== typeMax ? { typeDiffers: true } : {}) });
  }
  for (const d of ALL) {
    const w = out.filter((x) => x.days.includes(d)).sort((a, b) => a.from - b.from);
    for (let k = 1; k < w.length; k++) if (w[k].from < w[k - 1].to) return { why: 'windows that overlap' };
  }
  return { windows: out };
}

// words that make a bay one a car can't use, or a sign this build doesn't model (left out: the kerb stays blank, not free)
const NOT_FOR_CARS = /NSAT|SCHOOL|EVENT|MARKET|TRAILER|PERMIT|ONLY|EXCEPTED|RESERVED|VISITORS|STAFF|TAXI|BUS\b|MOTOR ?(?:BIKE|CYCLE)|LIMOUSINE|DISAB|CHARGING|CARPARK|CAR PARK|SEPT|FLEXICAR|LIFEGUARD|COUNCIL|DEPOT|SHED|PATRONS|CUSTOMER|SET-?DOWN|PICK ?UP|LOWER LEVEL|SENIOR/;
const UNSIGNED = /^(?:|UNRESTRICTED|NO LIMIT|P NO LIMIT|NO SIGN|P|UNRESTRICTED PARKING)$/;
/**
 * One bay → { cat, ... }: 'limit' | 'paid' | 'paidlim' ({ windows }), 'loading' ({ windows, max }), 'free' (unrestricted: its sign
 * sets no limit, or none is typed; { signed }: a "NO LIMIT" or "P" sign rather than no text), or 'other' ({ why }: a bay a car can't
 * use, or a sign this build doesn't read).
 */
export function bayOf(p) {
  const type = ws(p.PARKING_TYPE).toUpperCase(), d = normDesc(p.DESCRIPTION);
  if (type === 'LOADING ZONE') return loadingOf(d);
  if (/^(DISABLED|BUS ZONE|MOTORCYCLE|TAXI ZONE|ELECTRIC VEHICLE|STOPPING|RESTRICTED|OTHER|ALL DAY TIMED)$/.test(type) || !type) return { cat: 'other', why: (type || 'no type').toLowerCase() };
  if (NOT_FOR_CARS.test(d)) return { cat: 'other', why: /SCHOOL/.test(d) ? 'school days' : /EVENT/.test(d) ? 'event days' : /MARKET/.test(d) ? 'market days' : /NSAT/.test(d) ? 'no stopping at some hours' : 'for some vehicles only' };
  // (signed: a "P" or "NO LIMIT" sign, which holds over a Traffic Area's limit; no text, "No Sign" or the type's own word is not one)
  if (type === 'UNRESTRICTED' && UNSIGNED.test(d)) return { cat: 'free', signed: /NO LIMIT|^P$/.test(d) };
  // a "P" sign typed with a Traffic Area's hours ("P PARALLEL PARKING - CENTRAL TRAFFIC AREA - 9AM-5PM MON-FRI" on a 3 HOUR TIMED bay):
  // Street View found Hedges Avenue's signs "P PARALLEL PARKING NO LIMIT" where the type says 3 hours; left out (gold-coast.md)
  if (/^P\b(?! ?\d)/.test(d) && /TRAFFIC AREA/.test(d)) return { cat: 'other', why: 'a "P" sign typed with a Traffic Area\'s limit (no limit on the street)' };
  if (!d) return /TIMED|PAID/.test(type) ? { cat: 'other', why: 'no sign text' } : { cat: 'free', signed: false };
  const r = windowsOf(d, type);
  if (r.why) return { cat: 'other', why: r.why };
  const kept = r.windows.filter((w) => w.paid || w.max);   // a window with neither a fee nor a limit asks nothing of a car
  if (!kept.length) return { cat: 'free', signed: true };
  const paid = kept.some((w) => w.paid), lim = kept.some((w) => !w.paid);
  return { cat: paid && lim ? 'paidlim' : paid ? 'paid' : 'limit', windows: kept };
}
/**
 * A loading zone's sign text → { cat: 'loading', windows, max } (Queensland's general loading zone: any vehicle loading or unloading,
 * 20 minutes where the sign gives no time; a commercial one 30, the Safe & legal parking page), or 'other' for a passenger zone (pick
 * up and set down), one that is a taxi or bus zone at other hours, on school or event days.
 */
export function loadingOf(d) {
  if (/PASSENGER|TAXI|BUS|NSAT|SCHOOL|EVENT|LIMOUSINE|PEDICAB|COACH/.test(d)) return { cat: 'other', why: 'a loading zone for passengers, or another use at other hours' };
  // (the City's typos too: "COMERCIAL", "VEIHCLES", "LODING ZONNE", "20 MINX", "20 MAX")
  const commercial = /\bCOMM?\w*/.test(d);
  const mm = /(\d+) ?(?:MI?N\w*|MAX)\b/.exec(d), hh2 = /(\d+) ?(?:HOUR|HR)S?\b/.exec(d);
  const max = mm ? +mm[1] : hh2 ? +hh2[1] * 60 : commercial ? 30 : 20;
  if (max <= 5) return { cat: 'other', why: 'a loading zone for passengers, or another use at other hours' };   // (2 minutes: passengers)
  const rest = d.replace(/\bLO\w*ING\b|\bZON\w*\b|\bCOMM?\w*|\bVE\w*|\bALL(?= VE)|(\d+) ?(?:MI?N\w*|MAX)\b|(\d+) ?(?:HOUR|HR)S?\b|\bMAX\w*\b|\bONLY\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!rest.replace(/[-,.&() ]/g, '')) return { cat: 'loading', max, commercial, windows: [{ days: ALL, named: false, hol: false, from: 0, to: 24 }] };
  const r = windowsOf(rest);
  if (r.why || r.windows.some((w) => w.paid || w.max)) return { cat: 'other', why: `loading zone "${d}"` };
  return { cat: 'loading', max, commercial, windows: r.windows };
}

// ---------- holidays -----------------------------------------------------------------------------------------------------------

/** Queensland's public holidays on the Gold Coast, 2026 and 2027: Brisbane's list (brisbane.mjs holidaysOf, qld.gov.au) without the
 *  Ekka (the Royal Queensland Show is Brisbane's), with the Gold Coast Show's day, a show public holiday for the City of Gold Coast
 *  (qld.gov.au's show holiday dates: Friday 28 August 2026, Friday 27 August 2027). Christmas Eve's 6 PM to midnight part day is
 *  left out, as Brisbane's: a date stops a whole day's rules, and its morning's aren't stopped. */
export const SHOW = { 2026: '2026-08-28', 2027: '2027-08-27' };
export function goldCoastHolidays(years = [2026, 2027]) {
  const out = holidaysOf(years, {});
  for (const y of years) if (SHOW[y]) out[SHOW[y]] = 'Gold Coast Show';
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
export const HOLIDAYS = goldCoastHolidays();
const dowOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
/** The holidays falling on days a window doesn't name, as a list stored once in segments.json `dates` ("hol12345": the weekday
 *  holidays, for a "SAT, SUN & PUBLIC HOLS" window). */
export const holListName = (days) => 'hol' + ALL.filter((d) => !days.includes(d)).sort().join('');
export const holList = (name) => Object.keys(HOLIDAYS).filter((iso) => name.slice(3).includes(String(dowOf(iso))));

// The City's metered areas, whose pages say meters charge on public holidays (but Anzac Day: kept paid, the stricter reading): Surfers
// Paradise, Broadbeach and Bundall ("including public holidays, excluding Anzac Day"), Southport ("parking is paid on public
// holidays, excluding Anzac Day"), Burleigh Heads (the metered page: "in Burleigh Heads, Surfers Paradise and Broadbeach, normal
// parking charges and time-limit measures apply on public holidays"). The time limits of those three hold on them too.
export const PAID_ON_HOLIDAYS = new Set(['SOUTHPORT', 'SURFERS PARADISE', 'BROADBEACH', 'BURLEIGH HEADS', 'BUNDALL']);
export const LIMITS_ON_HOLIDAYS = new Set(['SURFERS PARADISE', 'BROADBEACH', 'BURLEIGH HEADS']);

// ---------- the Traffic Areas -------------------------------------------------------------------------------------------------

/** The Traffic Areas whose limit holds on every street inside them where no sign says otherwise, as the City's pages give them (the
 *  layer's PARKING_INTERVAL agrees): 3 hours 9am to 5pm Monday to Friday in the Central and Bundall/Chevron Island areas, 2 hours in
 *  Southport, Varsity Lakes and the Health and Knowledge Precinct ("no time limits on weekends and public holidays"), 4 hours 9am to
 *  5pm every day, public holidays too, in the Southern area. Left out: Mermaid Beach to Burleigh Heads (postponed by the Council on 22
 *  October 2026: "The proposed traffic area will not be introduced at this time"), the stadium and showground areas (event days
 *  only, owner: no stadium game days), and Main Beach but on EVENT_DAYS. */
export const AREAS = {
  'CENTRAL TRAFFIC AREA': { max: 180, days: [1, 2, 3, 4, 5], from: 9, to: 17, named: true, name: 'Central Traffic Area' },
  'BUNDALL AND CHEVRON ISLAND TRAFFIC AREA': { max: 180, days: [1, 2, 3, 4, 5], from: 9, to: 17, named: true, name: 'Bundall/Chevron Island Traffic Area' },
  'SOUTHPORT TRAFFIC AREA': { max: 120, days: [1, 2, 3, 4, 5], from: 9, to: 17, named: true, name: 'Southport Traffic Area' },
  'VARSITY LAKES TRAFFIC AREA': { max: 120, days: [1, 2, 3, 4, 5], from: 9, to: 17, named: true, name: 'Varsity Lakes Traffic Area' },
  'GC HEALTH AND KNOWLEDGE PRECINCT TRAFFIC AREA': { max: 120, days: [1, 2, 3, 4, 5], from: 9, to: 17, named: true, name: 'Health and Knowledge Precinct Traffic Area' },
  'SOUTHERN TRAFFIC AREA': { max: 240, days: ALL, from: 9, to: 17, named: false, name: 'Southern Traffic Area' },
};
export const LEFT_OUT_AREAS = {
  'MERMAID BEACH TO BURLEIGH HEADS TRAFFIC AREA': 'postponed by the Council on 22 October 2026',
  'ROBINA STADIUM TRAFFIC AREA (event times only)': 'stadium event days only',
  'CARRARA STADIUM TRAFFIC AREA': 'stadium event days only',
  'MUDGEERABA SHOWGROUND TRAFFIC AREA': 'showground event days only',
  'MAIN BEACH TRAFFIC AREA (event times only)': 'event days only (the Gold Coast 500: EVENT_DAYS)',
};
/** Main Beach's Traffic Area on the Gold Coast 500's days ("two-hour Traffic Area (2P) on signed event days", the City's page), typed
 *  by hand from the organiser's calendar (Supercars, read 16 December 2026: "22 - 24 Oct, 2027 Boost Mobile Gold Coast 500, Surfers
 *  Paradise, QLD"). Neither page gives the hours: all day, the stricter reading (owner, 2026-12-15: an uncertain rule's hours stay in
 *  force). A test fails once the last date has passed, until the next event's dates are typed. */
export const EVENT_DAYS = { mainBeach: { area: 'MAIN BEACH TRAFFIC AREA (event times only)', list: 'gc500', name: 'Gold Coast 500',
  dates: ['2027-10-22', '2027-10-23', '2027-10-24'], from: 0, to: 24, max: 120, source: 'https://www.supercars.com/calendar' } };

// ---------- the meters' fees (the City's pages, read 16 December 2026) -------------------------------------------------------

const money = (v) => '$' + Number(v).toFixed(2);
/** A paid window's card entry by suburb and street, from the City's area pages: Southport ($4.20 an hour for the first 2 hours, then
 *  $6.40, Mon to Sat 9am to 5pm, $10.50 all day), Surfers Paradise ($6.20, then $9.40), Bundall ($3.20, Crombie Avenue's east end
 *  and Ouyan Street capped at $8.40 a day), Broadbeach by street (its table: Surf Parade's CBD and Albert Avenue's west end $4.50,
 *  $5.50 from 11am to 2pm; Albert Avenue's east end $3.00 for the first hour, then $5.50; Charles Avenue $4.60; the Gold Coast Highway
 *  $4.10, $4.30 from 11am to 2pm; Queensland Avenue and Old Burleigh Road $2.30). Burleigh Heads' page names no fee today: its hours
 *  and longest stay without a price. "(FIRST 4 HOURS FREE)" bays say so instead. */
export function paidEntry({ suburb, street, max, free4 }) {
  const zone = (...x) => x.filter(Boolean).join(' · ');
  const S = ws(street).toUpperCase(), sub = ws(suburb).toUpperCase(), area = sub.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase());
  const e = (rate, z) => ({ ...(rate ? { rate } : {}), ...(max ? { max } : {}), ...(z ? { zone: z } : {}) });
  if (free4) return e(null, zone(area, 'First 4 hours free'));
  // (Crombie Avenue's east end and Ouyan Street, by HOTA, are in Surfers Paradise's suburb but on the Bundall page's table)
  if (/CROMBIE|OUYAN/.test(S)) return e(money(3.2), zone('Bundall', 'up to $8.40 a day'));
  if (sub === 'SOUTHPORT') return e(!max || max > 120 ? [money(4.2), money(6.4)] : money(4.2), zone('Southport', '$4.20 an hour for the first 2 hours, then $6.40', !max && '$10.50 all day'));
  if (sub === 'SURFERS PARADISE') return e(!max || max > 120 ? [money(6.2), money(9.4)] : money(6.2), zone('Surfers Paradise', '$6.20 an hour for the first 2 hours, then $9.40'));
  if (sub === 'BUNDALL' || sub === 'BENOWA') return e(money(3.2), 'Bundall');
  if (sub === 'BROADBEACH') {
    if (/ALBERT/.test(S) && max === 240) return e([money(3), money(5.5)], zone('Broadbeach', '$3.00 for the first hour, then $5.50'));
    if (/SURF PARADE|ALBERT/.test(S)) return e([money(4.5), money(5.5)], zone('Broadbeach', '$5.50 an hour from 11am to 2pm'));
    if (/CHARLES/.test(S)) return e(money(4.6), 'Broadbeach');
    if (/GOLD COAST HIGHWAY/.test(S)) return e([money(4.1), money(4.3)], zone('Broadbeach', '$4.30 an hour from 11am to 2pm'));
    if (/QUEENSLAND AVENUE|OLD BURLEIGH/.test(S)) return e(money(2.3), 'Broadbeach');
    return e(null, 'Broadbeach');
  }
  return e(null, area);
}

// ---------- a bay's rules ----------------------------------------------------------------------------------------------------------

const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
const byDay = (a, b) => (a[0] < 0) - (b[0] < 0) || (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]) || String(a[6]).localeCompare(String(b[6]));
/**
 * A bay's windows → its rules: each window on each of its days, flag 128 paid (its card entry at rule[7]), 512 time limited (its
 * longest stay), 32 | LOADING a loading zone's (its limit); flag 1 where a public holiday doesn't stop it: a window naming no days,
 * one whose sign names public holidays, a paid one in PAID_ON_HOLIDAYS, a time limited one in LIMITS_ON_HOLIDAYS. A window that holds
 * on public holidays but names only some days takes them too as a rule on listed dates (the holidays on its other days: holListName).
 */
export function rulesOf(cat, windows, { suburb, keyOf }) {
  const S = ws(suburb).toUpperCase(), rules = [], lists = new Set();
  // (a holiday on a day the sign names takes that day's own window, flag 1; one on a day it names none takes the window whose sign
  // names public holidays, as a list of dates; two such windows of one bay that meet on those dates are unread)
  const named = new Set(windows.flatMap((w) => w.days));
  const free = ALL.filter((d) => !named.has(d));
  const holWins = free.length ? windows.filter((w) => w.hol) : [];
  for (let i = 0; i < holWins.length; i++) for (let j = i + 1; j < holWins.length; j++) if (holWins[i].from < holWins[j].to && holWins[j].from < holWins[i].to) return { why: 'public holiday windows that overlap' };
  for (const w of windows) {
    const kind = cat === 'loading' ? 'loading' : w.paid ? 'paid' : 'limit';
    const flag = kind === 'loading' ? FLAG.NO_PARKING | LOADING : kind === 'paid' ? FLAG.PAID : 512;
    // (a Traffic Area's limit, w.area, as its own page says: "no time limits on weekends and public holidays")
    const onHol = !w.named || w.hol || (!w.area && kind === 'paid' && PAID_ON_HOLIDAYS.has(S)) || (!w.area && kind === 'limit' && LIMITS_ON_HOLIDAYS.has(S));
    const key = keyOf(kind, w);
    for (const d of w.days) rules.push([d, hh(w.from), hh(w.to), 31, 0, flag | (onHol ? FLAG.NOT_SUSPENDED : 0), 0, key]);
    if (holWins.includes(w)) { const n = holListName(ALL.filter((d) => !free.includes(d))); lists.add(n); rules.push([-1, hh(w.from), hh(w.to), 0, 0, flag | FLAG.NOT_SUSPENDED, n, key]); }
  }
  return { rules: rules.sort(byDay), lists: [...lists] };
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const LAT0 = -28.0, LON0 = 153.43;
const xy = projector(LAT0, LON0);
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
const TILE = 0.1;
// a tile's roads (body: their nodes, for the junctions) and its car parks (tags and outline), in one answer
const tileQ = (box) => `[out:json][timeout:900];(way["highway"~"^(${ROADS})$"](${box});way["highway"="service"]["name"](${box}););out body geom;way["amenity"="parking"](${box});out tags geom;`;

// (overpass-api.de and its z node: the other public instances answered with errors on 16 December 2026, and the main one, at capacity,
// with 502s that a later try gets past)
const OVERPASS_GC = ['https://z.overpass-api.de/api/interpreter', OVERPASS[0]];
async function overpassQ(q) {
  for (let round = 0; round < 12; round++) for (const url of OVERPASS_GC) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements)) return t;
      log(`${url}: no elements`);
    } catch (e) { log(`${url}: ${e.message}`); }
    await new Promise((res) => setTimeout(res, 5000 * Math.min(round + 1, 6)));
  }
  throw new Error('no Overpass instance answered');
}
/** A layer's every feature, 2,000 at a time, in WGS84. */
async function fetchLayer(layer) {
  const feats = [];
  for (let off = 0; ; off += 2000) {
    const u = `${layer}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&orderByFields=OBJECTID&resultOffset=${off}&resultRecordCount=2000`;
    const j = await (await fetchRetry(u, {}, { log })).json();
    if (!Array.isArray(j.features)) throw new Error(`${layer} answered without features`);
    feats.push(...j.features);
    if (j.features.length < 2000) break;
  }
  return JSON.stringify({ type: 'FeatureCollection', features: feats });
}
const OFF_STREET = /CAR ?PARK|\bHOTA\b|\bRESERVE\b|\bDEPOT\b|BOAT RAMP/;

async function main() {
  const refresh = process.argv.includes('--refresh');
  const feats = JSON.parse(await cached(SOURCES.bays.file, () => fetchLayer(SOURCES.bays.layer), refresh)).features;
  if (feats.length < 20000 || !['PARKING_TYPE', 'DESCRIPTION', 'STREET_NAME', 'SUBURB'].every((k) => k in feats[0].properties)) throw new Error(`bays: ${feats.length} polygons, or a field is missing (the dataset changed)`);
  const areaFeats = JSON.parse(await cached(SOURCES.areas.file, () => fetchLayer(SOURCES.areas.layer), refresh)).features;
  const taFeats = JSON.parse(await cached(SOURCES.traffic.file, () => fetchLayer(SOURCES.traffic.layer), refresh)).features;
  const taName = (f) => ws(f.properties.TRAFFIC_AREA);
  for (const f of taFeats) if (!AREAS[taName(f).toUpperCase()] && !LEFT_OUT_AREAS[taName(f)] && !LEFT_OUT_AREAS[taName(f).toUpperCase()]) throw new Error(`a Traffic Area this build doesn't know: ${taName(f)}`);
  const offAreas = areaFeats.filter((f) => f.geometry && f.properties.CLASS === 'PARKING_OFFSTREET').map((f) => ({ polys: polysOf(f.geometry), bb: bboxOf(f.geometry) }));
  const traffic = taFeats.filter((f) => f.geometry).map((f) => ({ name: taName(f), rule: AREAS[taName(f).toUpperCase()] || null, polys: polysOf(f.geometry), bb: bboxOf(f.geometry) }));
  // (the admin view carries no edit date per bay: the layer's own, its editingInfo)
  const info = JSON.parse(await cached('bays-info.json', async () => (await fetchRetry(SOURCES.bays.layer + '?f=json', {}, { log })).text(), refresh));
  const edited = info.editingInfo && info.editingInfo.dataLastEditDate ? new Date(info.editingInfo.dataLastEditDate).toISOString().slice(0, 10) : null;

  // 1. each bay: its outline, its centre, off street or not, its Traffic Area
  const inBox = (c, bb) => c[0] >= bb[0] && c[0] <= bb[2] && c[1] >= bb[1] && c[1] <= bb[3];
  const bays = [], dropped = [];
  for (const f of feats) {
    if (!f.geometry) { dropped.push('no outline'); continue; }
    const pts = ringOf(f.geometry).slice(0, -1);
    if (pts.length < 3) { dropped.push('no outline'); continue; }
    const c = [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
    const p = f.properties;
    if (OFF_STREET.test(ws(p.STREET_NAME).toUpperCase())) { dropped.push('a car park (its street)'); continue; }
    if (offAreas.some((a) => inBox(c, a.bb) && inPolys(c, a.polys))) { dropped.push('a car park (the City\'s off-street parking areas)'); continue; }
    const ta = traffic.find((a) => inBox(c, a.bb) && inPolys(c, a.polys));
    bays.push({ pts, c, m: xy(c), p, ta: ta ? ta.name : '', taRule: ta ? ta.rule : null });
  }
  log(`${feats.length} bays; ${bays.length} kept; dropped ${JSON.stringify(tally(dropped, (x) => x))}`);

  // 2. OpenStreetMap: roads and car parks over the tiles that hold bays
  const tiles = [...new Set(bays.map((b) => Math.floor(b.c[1] / TILE) + ',' + Math.floor(b.c[0] / TILE)))].sort();
  const boxOf = (t) => { const [i, j] = t.split(',').map(Number); return [i * TILE - 0.003, j * TILE - 0.003, (i + 1) * TILE + 0.003, (j + 1) * TILE + 0.003].map((v) => v.toFixed(3)).join(','); };
  const ways = new Map(), lots = new Map();
  for (const t of tiles) {
    for (const e of JSON.parse(await cached(`osm-${t}.json`, () => overpassQ(tileQ(boxOf(t))), refresh)).elements) {
      if (e.type !== 'way') continue;
      if (e.tags && e.tags.amenity === 'parking') lots.set(e.id, e); else ways.set(e.id, e);
    }
  }
  // an OSM car park (not kerbside parking: parking=street_side or lane), its outline closed
  const carParks = [...lots.values()].filter((w) => w.geometry && w.geometry.length > 3 && !/^(street_side|lane|on_street)$/.test(w.tags?.parking || '')
    && w.geometry[0].lat === w.geometry[w.geometry.length - 1].lat && w.geometry[0].lon === w.geometry[w.geometry.length - 1].lon).map((w) => { const ring = w.geometry.map((g) => [g.lon, g.lat]); return { polys: [[ring]], bb: bboxOf({ type: 'Polygon', coordinates: [ring] }) }; });
  const onStreet = bays.filter((b) => { const lot = carParks.some((a) => inBox(b.c, a.bb) && inPolys(b.c, a.polys)); if (lot) dropped.push('a car park (OpenStreetMap)'); return !lot; });
  log(`${tiles.length} OSM tiles, ${ways.size} ways, ${carParks.length} car parks; ${onStreet.length} bays outside them`);

  // 3. each bay on its block side: the nearest block within 30 m that most of it lies along, favouring its own street (the City's
  // STREET_NAME) and a block its long side runs along; another street's only within 12 m
  const blocks = blocksOf([...ways.values()]), F = frame(LAT0, LON0), near = blockGrid(blocks, F), blockById = new Map(blocks.map((b) => [b.id, b]));
  for (const b of blocks) { b.len = lenOf(b.coords.map(xy)); b.key = nameKey(b.name); }
  const placed = [], unplaced = [];
  for (const bay of onStreet) {
    const ax = F.axis(bay.pts), own = nameKey(ws(bay.p.STREET_NAME));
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
    placed.push({ ...bay, blk: best.blk, side: best.p.side, t0: best.p.t0, t1: best.p.t1 });
  }
  log(`placed ${placed.length} bays; not placed ${JSON.stringify(tally(unplaced, (x) => x))}`);

  // 4. each bay's use and rules
  const paid = {}, paidKeys = new Map(), outWhy = [], useCount = {}, unread = [], typeDiffers = [];
  const keyFor = (e) => { const k = JSON.stringify(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'p' + (paidKeys.size + 1)); paid['p' + paidKeys.size] = e; } return paidKeys.get(k); };
  const keyOfBay = (bay) => (kind, w) => keyFor(kind === 'paid' ? paidEntry({ suburb: bay.p.SUBURB, street: bay.p.STREET_NAME, max: w.max, free4: w.free4 }) : { max: w.max });
  // (one place that sets a bay's use, its rules and the key its side groups it by, and counts it)
  const setUse = (bay, use, rules = null) => {
    bay.use = use; bay.rules = rules; bay.rk = rules ? use + ' ' + JSON.stringify(rules) : use;
    useCount[use] = (useCount[use] || 0) + 1;
  };
  const ev = EVENT_DAYS.mainBeach;
  let areaDefault = 0, areaTimed = 0, eventBays = 0;
  for (const bay of placed) {
    let b = bayOf(bay.p);
    // an unrestricted bay in a Traffic Area takes the area's limit (its signs set none; "Time limits apply throughout the Traffic Area,
    // including streets without parking signs")
    // (and a timed bay with no sign text whose limit is its area's: the area's hours)
    const a = bay.taRule, areaWin = a && [{ days: a.days, named: a.named, hol: false, from: a.from, to: a.to, paid: false, max: a.max, area: true }];
    if (b.cat === 'free' && !b.signed && !a && bay.ta === ev.area && ev.dates.length) {
      setUse(bay, 'limit', [[-1, ev.from, ev.to, 0, 0, 512 | FLAG.NOT_SUSPENDED, ev.list, keyFor({ max: ev.max })]]);
      eventBays++; continue;
    }
    if (b.cat === 'free' && !b.signed && a) { b = { cat: 'limit', windows: areaWin }; areaDefault++; }
    else if (b.cat === 'other' && b.why === 'no sign text' && a && /TIMED$/.test(ws(bay.p.PARKING_TYPE).toUpperCase()) && typeMaxOf(bay.p.PARKING_TYPE) === a.max) { b = { cat: 'limit', windows: areaWin }; areaTimed++; }
    if (b.cat === 'other' && /^(unread|hours|days)/.test(b.why)) unread.push(b.why);
    if (b.windows && b.windows.some((w) => w.typeDiffers)) typeDiffers.push(ws(bay.p.PARKING_TYPE) + ' | ' + normDesc(bay.p.DESCRIPTION));
    if (b.cat === 'free') { setUse(bay, 'free'); continue; }
    if (b.cat === 'other') { outWhy.push(b.why); setUse(bay, 'out'); continue; }
    const r = rulesOf(b.cat, b.windows, { suburb: bay.p.SUBURB, keyOf: b.cat === 'loading' ? () => keyFor({ max: b.max }) : keyOfBay(bay) });
    if (r.why) { outWhy.push(r.why); setUse(bay, 'out'); } else setUse(bay, b.cat, r.rules);
  }
  log(`bays by use ${JSON.stringify(useCount)} (${areaDefault} unrestricted bays and ${areaTimed} timed bays with no text given their Traffic Area's limit); out ${JSON.stringify(tally(outWhy, (x) => x))}`);

  // 5. each side's stretches by use and rule; per use, where it runs (useSpans); one rule per use, the one along most kerb
  const bySide = new Map();
  for (const bay of placed) {
    if (bay.use === 'free') continue;
    const k = bay.blk.id + '|' + bay.side;
    if (!bySide.has(k)) bySide.set(k, { uses: {}, hood: {} });
    const s = bySide.get(k);
    ((s.uses[bay.use] ||= {})[bay.rk] ||= { rules: bay.rules, st: [] }).st.push([bay.t0, bay.t1]);
    const h = ws(bay.p.SUBURB);
    if (h) s.hood[h] = (s.hood[h] || 0) + (bay.t1 - bay.t0);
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
  // (a bay a car can't use wins over the others and leaves the piece's side blank)
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { paid: 0, paidlim: 0, limit: 0, loading: 0 }, sideRows = [];
  let cutBlocks = 0, nSides = 0, blankPieces = 0;
  const titleCase = (s) => ws(s).toLowerCase().replace(/(^|[\s-])\w/g, (m) => m.toUpperCase());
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
    const hood = titleCase(topOf(hoodLen)), base = { s: b.name, l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(hood ? { h: hood } : {}) };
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

  // the welcome card's neighbourhoods: the suburbs, framed by their blocks (2nd to 98th percentile)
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
  const republished = edited;
  fs.mkdirSync(OUT, { recursive: true });
  const usedPaid = new Set(out.flatMap((x) => x.d.flatMap(([, , rs]) => rs.map((r) => r[7]).filter(Boolean))));
  const usedLists = new Set(out.flatMap((x) => x.d.flatMap(([, , rs]) => rs.map((r) => r[6]).filter((v) => typeof v === 'string'))));
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, sources: [SOURCES.bays.page, SOURCES.traffic.page, PAGES.metered, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of the City of Gold Coast\'s Parking Bays and Traffic Areas (CC BY 4.0 and CC BY 3.0, City of Gold Coast), with the meter fees of the City\'s pages; this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); metered sides (flag 128, their rate, longest stay and area at rule[7] in `paid`), time limited sides (flag 512, the time limit kind, their longest stay in `paid`), metered sides free with their time limit at other hours (paid windows flag 128, the time limited ones 512), loading zones (no parking for other cars in their hours, flag 32 | 1024, their limit in `paid`); a rule naming its days stops on public holidays (Queensland Road Rules s 318(3)) unless flag 1 (a sign with no days, one naming public holidays, or a meter or time limit the City\'s pages say holds on them); a window that holds on public holidays but names only some days takes them too as a rule on a list of `dates` ("hol12345": the holidays on the days it doesn\'t name); a side not listed is not in the data' },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    dates: Object.fromEntries([...usedLists].sort().map((n) => [n, n === EVENT_DAYS.mainBeach.list ? EVENT_DAYS.mainBeach.dates : holList(n)])),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { bays: fetched(SOURCES.bays.file), osm: fetched(`osm-${tiles[0]}.json`) }, republished });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const report = {
    generated,
    in: { bays: feats.length, edited, types: tally(feats, (f) => ws(f.properties.PARKING_TYPE)), descriptions: Object.keys(tally(feats, (f) => ws(f.properties.DESCRIPTION))).length,
      noDescription: feats.filter((f) => !ws(f.properties.DESCRIPTION)).length, trafficAreas: taFeats.map((f) => [taName(f), ws(f.properties.PARKING_INTERVAL)]),
      osmTiles: tiles.length, osmWays: ways.size, osmCarParks: carParks.length, blocks: blocks.length },
    dropped: tally(dropped, (x) => x),
    rules: {
      limit: 'A timed bay ("2P 9AM-5PM MON-FRI", "3P 9AM-5PM SAT, SUN & PUBLIC HOLS"; the type\'s limit where the text gives only hours, "9am - 5pm Mon - Sat" on a 2 HOUR TIMED bay): free up to its longest stay in its hours (flag 512, the time limit kind)',
      paid: 'A paid bay ("4P METER 9AM - 5PM MON - SAT", a PAID type\'s hours): paid in its hours (flag 128), its longest stay and its area\'s fee in the card (the City\'s pages: Southport $4.20 then $6.40, Surfers Paradise $6.20 then $9.40, Bundall $3.20, Broadbeach by street; Burleigh Heads without a price)',
      paidThenLimit: 'A bay paid at some hours and free with its time limit at others ("4P METER 9AM-5PM MON-SAT AND 1P TIMED 9AM-5PM SUN", "1/2P 9AM-5PM MON-FRI & P METER 9AM-5PM SAT & SUN"): the page\'s "paid, then time limited" view',
      loading: 'A loading zone ("LOADING ZONE ALL VEHICLES 20 MIN MAX", "Comm vehicles - 20 Minutes Max 9am - 5pm Mon - Sun"): no parking for other cars in its hours (flag 32 | 1024, worded "Loading zone"), its time (20 minutes where none is given, 30 for a commercial one: the City\'s Safe & legal parking page) in `paid`; no hours = at all times (flag 1). Passenger zones, school or event day zones and those that are a taxi or bus zone at other hours are left out',
      trafficAreas: 'An unrestricted bay (no sign, "NO LIMIT", "Unrestricted") inside a Traffic Area takes the area\'s limit, as the City\'s pages give it: Central and Bundall/Chevron Island 3 hours, Southport, Varsity Lakes and the Health and Knowledge Precinct 2 hours, 9am to 5pm Monday to Friday, not on public holidays; Southern 4 hours 9am to 5pm every day, public holidays too. Mermaid Beach to Burleigh Heads (postponed 22 October 2026), the stadium and showground areas and Main Beach (event days only) are left out',
      holidays: 'Queensland Road Rules s 318(3): a sign that names its days doesn\'t apply on a public holiday unless it says so; one with no days applies every day (flag 1). Held on them too (flag 1), the stricter reading where the City\'s pages differ from the sign\'s text: meters in Southport, Surfers Paradise, Broadbeach, Burleigh Heads and Bundall (paid on public holidays, but Anzac Day, kept paid), time limits in Surfers Paradise, Broadbeach and Burleigh Heads',
      leftOut: { bays: tally(outWhy, (x) => x), unread: tally(unread, (x) => x), unrestricted: 'Unrestricted bays outside a Traffic Area: free, not drawn (a blank kerb is not in the data, not free)' },
      typeDiffers: tally(typeDiffers, (x) => x),
    },
    placement: { method: 'Each bay on the nearest block within 30 m that most of it lies along, favouring a block of its own street (the City\'s STREET_NAME; another street only within 12 m) and one its long side runs along, on the side most of its outline lies; a bay within 2 m of the centreline is centre parking, left out. A side\'s rule of one use is drawn where its bays run 12 m or more, joined across 10 m gaps, run to the block\'s end within 10 m, all the block at 80% of its kerb; on each piece of a block a side takes its strictest rule covering half of it (a bay a car can\'t use, which leaves the piece blank, a loading zone, paid, paid then time limited, a time limit)',
      placedBays: placed.length, unplaced: tally(unplaced, (x) => x), byUse: useCount, areaDefault, areaTimed, eventBays },
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why) },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, blankPieceSides: blankPieces,
      paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length, dateLists: [...usedLists].sort(), suburbs: neighborhoods.map((x) => x.name), segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, rule: 'Queensland\'s public holidays (qld.gov.au) without the Ekka (Brisbane\'s), with the Gold Coast Show (a show public holiday for the City of Gold Coast); Christmas Eve\'s 6 PM to midnight part day left out' },
    events: { mainBeach: EVENT_DAYS.mainBeach },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/gold-coast/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}
function bboxOf(g) {
  const pts = polysOf(g).flat(2);
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

// what the map covers, by the suburbs with the most kerb drawn (city.json covers: its title, about page and /cities card)
export const COVERS = ['Surfers Paradise', 'Southport', 'Broadbeach', 'Burleigh Heads', 'Coolangatta'];
export function cityJson({ bounds, neighborhoods = [], fetched, republished }) {
  const read = '2026-12-16';
  return {
    id: 'gold-coast', name: 'Gold Coast', region: 'Australia', tz: 'Australia/Brisbane',
    center: [-28.0005, 153.4290], zoom: 15, bounds,   // Surfers Paradise: Cavill Avenue, Orchid Avenue, the Esplanade
    languages: ['en-AU'],
    neighborhoods,
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays, holidayRule: 'all',
    // staying past a time limit or not paying, the commonest: 0.67 penalty units (Subordinate Local Law No. 2.1, schedule 3: TORUM Act
    // s 106(1)(a) and (b), Road Rules s 205(1)(a)) at $172.70 from 1 July 2026, rounded down (the City's Penalty units page)
    fine: '$115', tow: 'no', fineSource: PAGES.subordinateLaw,
    // a kind's own: a loading zone's 0.8 units (s 179(1), an unauthorised vehicle)
    kindFines: { paid: '$115', disc: '$115', loading: '$138' },
    fineNote: 'Staying past the time limit, in a metered bay or not, or not paying: $115 (0.67 penalty units). Stopping in a loading zone without loading, or past its time: $138 (0.8 units). The City\'s Subordinate Local Law No. 2.1 (Regulated Parking), at $172.70 a penalty unit from 1 July 2026',
    agency: 'the City of Gold Coast', scheduleUrl: PAGES.metered,
    portal: 'https://data-goldcoast.opendata.arcgis.com/', currency: 'AUD',
    kinds: true,   // metered, time limited and loading zone sides (lib/city.js)
    // the time limit kind (lib/city.js 'disc', flag 512), without a disc: "Free for 2 hours / Until 2pm"
    limit: { name: 'Time limit', about: 'free parking with a time limit' },
    // QLDTraffic's event notices on a street's card, read live by the page (lib/qld-events.js, Brisbane's)
    suspensions: QLD_EVENTS,
    sources: [
      { name: `Parking Bays (City of Gold Coast), last edited ${republished || '2026-12-06'}`, url: SOURCES.bays.item, license: 'CC BY 4.0, City of Gold Coast', derived: true, fetched: fetched.bays },
      { name: 'Traffic Areas (City of Gold Coast)', url: SOURCES.traffic.page, license: 'CC BY 3.0, City of Gold Coast', derived: true, fetched: fetched.bays },
      { name: 'Parking Areas (City of Gold Coast): the off-street car parks left out', url: SOURCES.bays.page, license: 'CC BY 4.0, City of Gold Coast', derived: true, fetched: fetched.bays },
      { name: 'OpenStreetMap streets and car parks (the blocks the bays are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      QLD_EVENTS_SOURCE,
      { name: 'Metered parking: where, when, and public holidays (City of Gold Coast)', url: PAGES.metered, license: 'City of Gold Coast page', fetched: read },
      { name: 'Southport parking: fees and the Southport Traffic Area (City of Gold Coast)', url: PAGES.southport, license: 'City of Gold Coast page', fetched: read },
      { name: 'Surfers Paradise parking: fees and the Central Traffic Area (City of Gold Coast)', url: PAGES.surfers, license: 'City of Gold Coast page', fetched: read },
      { name: 'Broadbeach parking: fees by street (City of Gold Coast)', url: PAGES.broadbeach, license: 'City of Gold Coast page', fetched: read },
      { name: 'Bundall and Chevron Island parking: fees and the Traffic Area (City of Gold Coast)', url: PAGES.bundall, license: 'City of Gold Coast page', fetched: read },
      { name: 'Traffic areas, and the postponed Mermaid Beach to Burleigh Heads Traffic Area (City of Gold Coast)', url: PAGES.trafficAreas, license: 'City of Gold Coast page', fetched: read },
      { name: 'Main Beach event day parking (City of Gold Coast)', url: PAGES.mainBeach, license: 'City of Gold Coast page', fetched: read },
      { name: 'The 2027 Supercars calendar: the Gold Coast 500, 22 to 24 October 2027 (Supercars)', url: EVENT_DAYS.mainBeach.source, license: 'Supercars page', fetched: read },
      { name: 'Safe & legal parking: public holidays and loading zones (City of Gold Coast)', url: PAGES.safe, license: 'City of Gold Coast page', fetched: read },
      { name: 'Subordinate Local Law No. 2.1 (Regulated Parking) 2006, consolidated: schedule 3, the fines in penalty units', url: PAGES.subordinateLaw, license: 'Law', fetched: read },
      { name: 'Penalty units: $172.70 from 1 July 2026, rounded down (City of Gold Coast)', url: PAGES.penaltyUnits, license: 'City of Gold Coast page', fetched: read },
      { name: 'Queensland\'s Road Rules (Transport Operations, Road Use Management, Regulation 2009), s 318: signs on public holidays', url: PAGES.roadRules, license: 'Law', fetched: read },
      { name: 'Public holidays in Queensland, 2026 and 2027 (Queensland Government)', url: PAGES.holidays, license: 'Queensland Government page', fetched: read },
      { name: 'Show holiday dates: the Gold Coast Show (Queensland Government)', url: PAGES.showHolidays, license: 'Queensland Government page', fetched: read },
    ],
    credit: 'Parking data: City of Gold Coast (CC BY 4.0). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.bays.item,
    paidNote: 'Pay at the meter (by plate, card or cash at some) or in the EasyPark app · the sign shows its hours and time limit',
    paidAfterpass: 'Not paying, or staying past the time limit: a $115 fine, and moving to another bay in the same metered area counts. Meters charge on public holidays too (the City says not on Anzac Day). The sign at the kerb wins.',
    discAfterpass: 'Staying longer than the sign allows: a $115 fine, and moving to another bay in the same timed area counts. On public holidays a sign that names its days doesn\'t apply unless it says so; in Surfers Paradise, Broadbeach and Burleigh Heads CURB keeps the limit, as the City says. The sign at the kerb wins.',
    loadingAfterpass: 'Loading zone: in its hours only for loading or unloading goods or passengers, up to the time on its sign (20 minutes where it gives none); a commercial one only for vehicles with the City\'s permit. Any other car stopped there: a $138 fine. The sign at the kerb wins.',
    // what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs)
    covers: COVERS,
    cardNote: 'The City\'s parking bays: meters, time limits and loading zones',
    words: {
      title: 'Gold Coast Parking Map: Meters and Time Limits | CURB',
      what: 'parking rules',
      tagline: 'the meters, time limits and loading zones of the City of Gold Coast\'s parking bays',
      owner: 'City', source: 'the City of Gold Coast\'s open data',
      rule: 'CURB\'s Gold Coast covers the City of Gold Coast\'s parking bays, bay by bay: meters in Surfers Paradise, Southport, Broadbeach, Burleigh Heads and Bundall, mostly 9am to 5pm or 7pm, with their time limits; free time limits, signed or set by a Traffic Area (3 hours 9am to 5pm on weekdays in the Central Traffic Area); and loading zones. It has no clearways or no stopping zones: the City publishes none.',
      afterpass: 'Time limits: a $115 fine past the limit, and moving within the same timed area counts. Loading zones: only for loading, up to the time on the sign; a $138 fine for any other car.',
      when: 'Each bay follows its own sign. Meters mostly run 9am to 5pm Monday to Saturday in Southport and 9am to 7pm every day in Surfers Paradise, Broadbeach and Bundall; time limits mostly 9am to 5pm. On public holidays a sign that names its days doesn\'t apply unless it says so (Road Rules s 318), but meters charge on them, as the City says.',
      dataNotes: 'Every bay comes from the City of Gold Coast\'s Parking Bays (CC BY 4.0), last edited on 6 December 2026, put on its side of the OpenStreetMap street; the Traffic Areas\' limits from the City\'s Traffic Areas for the bays their signs leave unrestricted; meter fees from the City\'s pages by area. The City publishes no clearways, no stopping signs or yellow lines, so the map has none: a kerb the map leaves blank is not in the data, not free. Left out: off-street car parks, unrestricted bays outside a Traffic Area, disability, bus, taxi and motorcycle bays, permit and trailer bays, school and event day signs.',
      alerts: 'Alerts and calendar reminders run on Gold Coast time. They come before a loading zone\'s hours start. Metered and time limited bays have none: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On Queensland\'s public holidays, the Gold Coast Show among them, a sign that names its days doesn\'t apply unless it says so (Road Rules s 318). Meters still charge on them in Southport, Surfers Paradise, Broadbeach, Burleigh Heads and Bundall, and time limits hold in Surfers Paradise, Broadbeach and Burleigh Heads, as the City says. Signs with no days, and those naming public holidays, still apply. CURB\'s colours and alerts already know.',
      faq: [
        ['What does CURB cover on the Gold Coast?', 'The City of Gold Coast\'s parking bays, from its own data: meters, time limits and loading zones, from Coolangatta to Southport and inland to Nerang and Robina. Off-street car parks aren\'t in it, nor is a street the City has no bays on: check the signs there.'],
        ['Does CURB show clearways and no stopping zones on the Gold Coast?', 'No. The City publishes no data on its clearways, no stopping signs or yellow lines (the Gold Coast Highway\'s clearways are the state\'s), so the map leaves those kerbs blank. A blank kerb isn\'t free: read the signs.'],
        ['What is a Traffic Area?', 'An area where every street has a time limit, signed or not: 3 hours, 9am to 5pm on weekdays, in the Central Traffic Area (Surfers Paradise, Broadbeach, Mermaid Beach), 2 hours in Southport and Varsity Lakes, 4 hours every day in the Southern Traffic Area. Moving to another spot inside it doesn\'t restart the clock. On the Gold Coast 500\'s days Main Beach is 2 hours too.'],
        ['What does 2P mean?', 'Two hours\' parking in the hours on the sign, paid where it says METER. Staying past the limit is a $115 fine.'],
      ],
    },
    og: { h1: 'Know where to<br>park on the<br>Gold Coast', h1Size: 64, sub: 'The City of Gold Coast\'s meters, time limits and loading zones, street by street, with alerts.',
      from: 'from City of Gold Coast open data', no: '3P', days: 'MON – FRI', time: '9 <small>AM</small> <span class="to">–</span> 5 <small>PM</small>',
      tow: '', plate: 'Free for <em>3 hours</em>', sign: '#0B8FCF' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
