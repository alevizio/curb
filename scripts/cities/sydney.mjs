#!/usr/bin/env node
// Sydney (New South Wales, Australia) for CURB, public since 2026-12-15 (research in docs/multi-city/sydney.md), in Australian English
// (lib/i18n-gb.js, 'en-AU', as Brisbane). Builds data/sydney/ from:
//
//   1. Waverley Council's kerb data (Transport for NSW Open Data Hub, CC BY 4.0, about 2021): kerb lines with their side and the sign's
//      text ("2P 8am-6pm mon-sat permit holders excepted area 21"): time limits, meters, no stopping, unrestricted kerbs, a clearway.
//      Every side drawn from it says how old it is and that the sign wins.
//   2. Willoughby Council's street parking signs, Chatswood CBD (Transport for NSW Open Data Hub, CC BY 4.0, May 2026): poles with up
//      to four signs, their arrows and their text, among them the only street sweeping bans found in Sydney ("No Parking 4:30a - 6:30a
//      W, Street Sweeping").
//   3. Special event clearways for New Year's Eve 2026 and Australia Day 2027, typed by hand from Transport for NSW's event pages
//      (EVENTS below; never the event ArcGIS layers, which state no licence), placed on OpenStreetMap streets.
//   4. OpenStreetMap (ODbL) for the street centrelines (a block is an OSM road cut at every junction) and the suburbs' names
//      (place=suburb). data/sydney/segments.json is a derived database of OpenStreetMap (its _meta).
//
// Left out (owner pick 2026-12-15, "A"): Transport for NSW's NSW Clearways file, current as of 2018: Street View found extended
// clearways it doesn't have (Cleveland Street and Epping Road signed 6am to 7pm where it has the peaks), and the 2016 CBD loading zones.
// The rules (docs/multi-city/sydney.md): a sign that names days of the week has no effect on a public holiday unless it says so ("&
// public hols"); one with no days applies every day. Clearways tow ($251, the car moved to a nearby street) and fine $339.
//
// Run: node scripts/cities/sydney.mjs [--refresh]   (inputs cached in private/cache/sydney/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, projector, lenOf, compass, piecesOf, cacheIn, fetchRetry, OVERPASS } from './france.mjs';
import { blocksOf } from './barcelona.mjs';
import { spansOf, cutsOf, sliceLine, crossNames } from './lisbon.mjs';
import { unzip, dbf, shp } from './rochester-mn.mjs';
import { utmToLonLat } from './madrid.mjs';
import { nameKey, noStopRules, FLAG, WHOLE, SNAP } from './brisbane.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/sydney/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/sydney/';
const log = (...a) => console.error('[sydney]', ...a);
const cached = cacheIn(CACHE, log);

const HUB = 'https://opendata.transport.nsw.gov.au/data/dataset/';
export const SOURCES = {
  waverley: { file: 'waverley-bays.zip', page: HUB + 'waverley-council-data',
    url: HUB + '5a6d694f-fbbf-49d9-a147-b7d7b00c8013/resource/b3b2959c-ea26-4817-81d6-d2159f60bbe9/download/onstreetcarparkingspacesv2_3.zip' },
  chatswood: { file: 'willoughby-signs.csv', page: HUB + 'willoughby-street-parking-signs',
    url: HUB + '7e150818-58c2-43ac-89cb-529cd244b073/resource/6524a6bf-fe7e-4478-b6fa-74a52137ae8a/download/willoughby_council_street_parking_signs_data.csv' },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
// the pages behind the rules and the events (read 15 December 2026)
export const PAGES = {
  holidays: 'https://www.nsw.gov.au/about-nsw/public-holidays',
  towed: 'https://www.nsw.gov.au/driving-boating-and-transport/demerits-penalties-and-offences/offences/if-your-car-gets-towed/what-to-do',
  fines: 'https://www.revenue.nsw.gov.au/help-centre/resources-library/statistics',
  restricted: 'https://www.nsw.gov.au/driving-boating-and-transport/roads-safety-and-rules/parking/restricted-parking',
  nye: 'https://transportnsw.info/events/2026/12/sydney-new-years-eve-2026',
  holidaySigns: 'https://www.northsydney.nsw.gov.au/parking-meters/parking-meters-public-holidays',
  australiaDay: 'https://www.livetraffic.com/incident-details/294699',
};

// ---------- the councils' coordinates: GDA94 MGA zone 56 → WGS84 lon/lat (they differ by about 1.8 m in Sydney today) ----------

/** GDA94 MGA zone 56 (EPSG:28356) → [lon, lat]. */
export const mgaToLonLat = (e, n) => utmToLonLat(e, n - 10000000, 56);

// ---------- days and hours ---------------------------------------------------------------------------------------------------

const DAY = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0 };
const ALL = [0, 1, 2, 3, 4, 5, 6], MON_FRI = [1, 2, 3, 4, 5], WEEKEND = [6, 0];
const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
// ---------- Waverley's kerb rules (the sign's text, as the Council typed it) ---------------------------------------------------

/** "8.30am" → 8.5, "12noon" → 12, "12pm" → 12, "12am" → 0 (a window's end at "12am" is midnight, 24). */
function clockOf(t) {
  const m = /^(\d{1,2})(?:[.:](\d\d))?(am|pm|noon)$/.exec(t);
  if (!m) return null;
  let h = +m[1] % 12 + (m[3] === 'pm' ? 12 : 0);
  if (m[3] === 'noon') h = 12;
  return h + (+m[2] || 0) / 60;
}
const DAYW = '(?:mon|tue|wed|thu|fri|sat|sun)(?:day|days|s)?';
const dayIdx = (w) => DAY[w.slice(0, 3).toUpperCase()];
/** "mon-fri" → [1..5], "sat-sun" → [6, 0], "fri"/"fridays" → [5]; null when unread. */
function daysOfText(t) {
  const m = new RegExp(`^(${DAYW})(?:\\s*-\\s*(${DAYW}))?$`).exec(t);
  if (!m) return null;
  const a = dayIdx(m[1]);
  if (!m[2]) return [a];
  const b = dayIdx(m[2]), out = [];
  for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b) break; if (out.length > 7) return null; }
  return out;
}
/**
 * A Waverley kerb's sign text → { use, windows: [{ days, named, from, to, max, paid }], areas } or { why } (left out, with a reason).
 * use: 'disc' (a time limit: "2P 8am-10pm permit holders excepted area 4"), 'paid' ("2P meter registration 8am-10pm"), 'nostop'
 * ("no stopping", at any time, whatever vehicles it excepts), 'free' ("unrestricted"), 'clearway' ("clearway 6am-7pm mon-fri, 9am-6pm
 * sat-sun & public hols"). A side paid at some hours and only time limited at others, school days, seasons, bus, loading, truck, taxi,
 * mail and car share zones, timed no stopping or no parking: left out (the page has no view for them yet; see sydney.md).
 */
export function waverleyRule(text) {
  let s = ws(text).toLowerCase();
  if (!s) return { why: 'no rule' };
  if (s === 'unrestricted') return { use: 'free', windows: [], areas: [] };
  if (/^no stopping(?: [a-z ]+ (?:excepted|only))?$/.test(s) && !/\d/.test(s)) return { use: 'nostop', windows: [], areas: [] };
  const why = /school days/.test(s) ? 'school days' : /\b(oct|nov|apr|may|sep)[a-z]*\b|\(/.test(s) ? 'a season' : /bus zone|bus stop/.test(s) ? 'bus zone'
    : /loading zone/.test(s) ? 'loading zone' : /truck zone/.test(s) ? 'truck zone' : /taxi zone/.test(s) ? 'taxi zone' : /mail zone/.test(s) ? 'mail zone'
      : /car share|motor ?(bikes?|cycles?)|mobility|coach|beach parking|parking area|wedding|funeral|police|consular|ambulance|council|driving test|wayside|slsc|pick up|drop off/.test(s) ? 'a reserved kerb'
        : /no stopping|no parking/.test(s) && !/^clearway/.test(s) ? 'timed no stopping or no parking' : null;
  if (why) return { why };
  const clear = /^clearway\b/.test(s);
  s = s.replace(/^clearway\s*/, '').replace(/1\/2 hour parking/g, '1/2p').replace(/\b1\/([24]) p\b/g, '1/$1p').replace(/\bp\s*(\d+)\s*min(?:ute)?s?\b/g, 'p$1min')
    .replace(/(\d)(?:\.00)?(am|pm)/g, '$1$2').replace(/\s*-\s*/g, '-').replace(/&\s*public hol(?:iday)?s/g, ' ph ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const areas = [];
  s = s.replace(/permit holders excepted/g, ' phe ').replace(/\barea (\d+)(?: & (\d+))?/g, (_, a, b) => { areas.push(+a); if (b) areas.push(+b); return ' '; })
    .replace(/\s+/g, ' ').trim();
  const toks = s.split(' ');
  const windows = [];
  let max = null, paid = false, pending = [], phe = false, last = [];
  const flush = (days, named) => { last = pending.map((w) => ({ ...w, days, named })); windows.push(...last); pending = []; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t === 'phe') { phe = true; continue; }
    let m;
    if ((m = /^(\d+)(?:\/(\d+))?p$/.exec(t))) { if (pending.length) flush(ALL, false); max = Math.round((m[2] ? +m[1] / +m[2] : +m[1]) * 60); paid = false; continue; }
    if ((m = /^p(\d+)min$/.exec(t))) { if (pending.length) flush(ALL, false); max = +m[1]; paid = false; continue; }
    if (t === 'meter' && toks[i + 1] === 'registration') { paid = true; i++; continue; }
    if (t === 'ticket') { paid = true; continue; }
    if ((m = /^([\d.:]+(?:am|pm|noon))-([\d.:]+(?:am|pm|noon))$/.exec(t))) {
      const from = clockOf(m[1]); let to = clockOf(m[2]);
      if (to === 0) to = 24;
      if (from == null || to == null || !(from < to) || (!clear && !max)) return { why: `hours "${text}"` };
      pending.push({ from, to, max, paid }); continue;
    }
    // ("& public hols" after the days it joins: "9am-6pm sat-sun & public hols")
    if (t === 'ph') { if (!clear) return { why: `"${text}"` }; for (const w of pending.length ? pending : last) w.ph = true; continue; }
    const d = daysOfText(t);
    if (d && pending.length) { flush(d, true); continue; }
    return { why: `"${text}"` };
  }
  if (pending.length) flush(ALL, false);
  if (!windows.length) return { why: `no hours in "${text}"` };
  for (const d of ALL) {
    const w = windows.filter((x) => x.days.includes(d)).sort((a, b) => a.from - b.from);
    for (let k = 1; k < w.length; k++) if (w[k].from < w[k - 1].to) return { why: `overlapping hours "${text}"` };
  }
  if (clear) return { use: 'clearway', windows, areas };
  if (windows.every((w) => w.paid)) return { use: 'paid', windows, areas, phe };
  if (windows.every((w) => !w.paid)) return { use: 'disc', windows, areas, phe };
  return { why: 'paid at some hours, time limited at others' };
}
const areaLine = (areas) => (areas.length ? `Permit holders excepted: Area${areas.length > 1 ? 's' : ''} ${areas.length > 1 ? areas.slice(0, -1).join(', ') + ' and ' + areas.at(-1) : areas[0]}` : '');
/** A time limited or metered side's rules: each window on each of its days (flag 512 or 128; 1 more where the sign names no days,
 *  so a public holiday doesn't stop it), its longest stay and line in the file's `paid` table, named at rule[7] by `keyOf`. */
export function limitRules(r, keyOf, zone = areaLine(r.areas || [])) {
  const flag = r.use === 'paid' ? FLAG.PAID : 512;
  return r.windows.flatMap((w) => w.days.map((d) => [d, hh(w.from), hh(w.to), 31, 0, flag | (w.named ? 0 : FLAG.NOT_SUSPENDED), 0,
    keyOf({ max: w.max, ...(zone ? { zone } : {}) })])).sort((a, b) => (a[0] + 6) % 7 - (b[0] + 6) % 7 || parseFloat(a[1]) - parseFloat(b[1]));
}
/** A clearway read from a council's sign ("6am-7pm mon-fri, 9am-6pm sat-sun & public hols"): its windows, flag 2 | 32, and those
 *  whose days name public holidays run on them too (on a weekday one, as a rule on the holidays' dates). */
export function signClearwayRules(windows) {
  const out = [];
  for (const w of windows) {
    for (const d of w.days) out.push([d, hh(w.from), hh(w.to), 31, 0, FLAG.TOW | FLAG.NO_PARKING | (w.ph || !w.named ? FLAG.NOT_SUSPENDED : 0)]);
    if (w.ph) out.push([-1, hh(w.from), hh(w.to), 0, 0, FLAG.TOW | FLAG.NO_PARKING | FLAG.NOT_SUSPENDED, 'ph']);
  }
  return out.sort((a, b) => (a[0] + 7) % 7 - (b[0] + 7) % 7 || parseFloat(a[1]) - parseFloat(b[1]));
}

// ---------- Chatswood's signs (Willoughby Council's survey) --------------------------------------------------------------------

const CHAT_DAYS = { 'M-F': MON_FRI, 'Sa-Su': WEEKEND, Sa: [6], Su: [0], M: [1], T: [2], W: [3], Th: [4], F: [5] };
/** "8:30a" → 8.5, "6:00p" → 18. */
const chatClock = (t) => { const m = /^(\d{1,2}):(\d\d)([ap])$/.exec(t); return m ? (+m[1] % 12) + (m[3] === 'p' ? 12 : 0) + +m[2] / 60 : null; };
/**
 * One sign face (its category and description) → { use, windows, max?, areas } or { why }. Street sweeping ("4:30a - 6:30a W,
 * Street Sweeping") is a sweep; a clearway's hours ("6:00a - 7:00p M-F; 9:00a - 6:00p Sa-Su inc. Public Holidays"); metered and
 * restricted parking's longest stay ("Max Dur. 1 hour 8:30a - 6:00p M-F; Max Dur. 1 hour 8:30a - 4:30p Sa-Su"); no stopping with
 * no times (at any time); unrestricted parking. Everything else (school days, timed no parking, loading, bus, taxi zones, events)
 * is left out.
 */
export function chatswoodFace(category, description) {
  const cat = ws(category), desc = ws(description);
  if (!cat) return null;
  if (cat === 'Unrestricted Parking') return { use: 'free', windows: [] };
  if (cat === 'No Stopping' && !/\d/.test(desc)) return { use: 'nostop', windows: [] };
  const use = cat === 'No Parking' && /Street Sweeping/.test(desc) ? 'sweep' : cat === 'Clearway' ? 'clearway' : cat === 'Metered Parking' ? 'paid' : cat === 'Restricted Parking' ? 'disc' : null;
  if (!use) return { why: cat };
  if (/School Days|Special Event|Event/i.test(desc)) return { why: `${cat}: ${desc}` };
  // (each part's own days: "inc. Public Holidays" belongs to the part it is written in, "9:00a - 6:00p Sa-Su inc. Public Holidays")
  const areas = [];
  const parts = desc.replace(/,?\s*(Inferred|Street Sweeping|Taxis Prohibited|Buses Exempt)\b/g, '').replace(/,?\s*No Of (Bays|Driveways): \d+/g, '')
    .replace(/,?\s*Area Permit: (\d+)/g, (_, a) => { areas.push(+a); return ''; }).split(';').map(ws).filter(Boolean);
  const windows = [];
  for (const raw of parts) {
    const ph = /\binc\. Public Holidays\b/.test(raw), p = ws(raw.replace(/\binc\. Public Holidays\b/, ''));
    const m = /^(?:Max Dur\. (\d+) (hours?|minutes?) )?(\d{1,2}:\d\d[ap]) - (\d{1,2}:\d\d[ap])(?: (M-F|Sa-Su|Sa|Su|M|T|W|Th|F))?$/.exec(p);
    if (!m) return { why: `${cat}: ${desc}` };
    const from = chatClock(m[3]); let to = chatClock(m[4]);
    if (to === 0) to = 24;
    if (!(from < to)) return { why: `${cat}: ${desc}` };
    const max = m[1] ? +m[1] * (/hour/.test(m[2]) ? 60 : 1) : null;
    if ((use === 'paid' || use === 'disc') && !max) return { why: `${cat}: ${desc}` };
    windows.push({ from, to, days: m[5] ? CHAT_DAYS[m[5]] : ALL, named: !!m[5], ph, max, paid: use === 'paid' });
  }
  if (!windows.length) return { why: `${cat}: ${desc}` };
  // ("Inferred": the survey's guess at a clearway's hours, not read from its sign; Street View found one wrong: buildChatswood)
  return { use, windows, areas, ...(use === 'clearway' && /Inferred/.test(desc) ? { inferred: true } : {}) };
}
/** A sign's arrow along its kerb: +1 the way the block runs (its first node to its last), -1 against it, 0 both ways. A sign faces
 *  the road, so on the block's left side its left arrow points back along the block, on the right side forward (the start and end
 *  signs of Chatswood's sweeping zones on Albert Avenue point into the zone this way, and corner no stopping signs to their corner,
 *  31 of 45). */
export const arrowAlong = (lr, dir) => (dir === 'both' ? 0 : dir === 'left' ? (lr === 'L' ? -1 : 1) : dir === 'right' ? (lr === 'L' ? 1 : -1) : null);
export const CORNER = 30;   // a sign whose arrow points to the block's end with no other sign of its rule before it: its zone runs there, within 30 m
/** A rule's stretches along one side from its signs ({ t, dir }): between two signs in a row when the first points on (or both
 *  ways) and the second back (or both ways), as a zone's start, repeaters and end; from a sign to the block's end it points to when
 *  no sign of the rule stands between and the end is within CORNER m (a corner's no stopping). A sign with no arrow counts as both. */
export function signRuns(faces, len) {
  const f = faces.filter((x) => x.dir !== undefined).map((x) => ({ t: x.t, dir: x.dir ?? 0 })).sort((a, b) => a.t - b.t), out = [];
  for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[i + 1];
    if (i === 0 && a.dir === -1 && a.t <= CORNER) out.push([0, a.t]);
    if (b && a.dir >= 0 && b.dir <= 0 && b.t > a.t) out.push([a.t, b.t]);
    if (!b && a.dir === 1 && len - a.t <= CORNER) out.push([a.t, len]);
  }
  return out;
}
/** A sweep's rules: its window on its days, stopped by a public holiday where the sign names days (no flag). */
export const sweepRules = (windows) => windows.flatMap((w) => w.days.map((d) => [d, hh(w.from), hh(w.to), 31, 0, w.named ? 0 : FLAG.NOT_SUSPENDED]));

// ---------- special event clearways, typed by hand from Transport for NSW's pages ---------------------------------------------

/**
 * Each event clearway as Transport for NSW's page words it: the street (`streets` when the page names a route of two), the stretch
 * (from and to the cross streets it names, or all of it), the side ('both', or the compass word the page uses), and its window as
 * local dates and hours. Only the ones the page places precisely: "sections of" a street is left out (the maps in the page's PDFs
 * hold them; sydney.md). The window is a rule on listed dates that runs whatever the day (flag 1 | 2 | 32); one that runs past the
 * next day is cut at midnight.
 * `text` is the page's own words, kept to check against it.
 */
export const EVENTS = [
  // New Year's Eve 2026 (transportnsw.info/events/2026/12/sydney-new-years-eve-2026 and the Live Traffic NSW entries it links,
  // read 15 December 2026)
  // one route, as the page words it: Falcon Street becomes Military Road at two places, one per carriageway, 300 m apart (west of
  // the Warringah Freeway eastbound, at Neutral Bay Junction westbound)
  { event: 'nye', street: 'Falcon Street', streets: ['Falcon Street', 'Military Road'], from: 'Pacific Highway', to: 'Spit Road', side: 'both', start: '2026-12-31T15:00', end: '2027-01-01T03:00',
    text: 'Clearways will be in effect along both sides of Falcon St and Military Rd between the Pacific Hwy, Crows Nest and Spit Rd, Mosman from 3pm NYE until 3am NYD.' },
  { event: 'nye', street: 'Victoria Road', from: 'The Crescent', to: 'Westbourne Street', side: 'West', start: '2026-12-31T14:00', end: '2027-01-01T02:00',
    text: 'A special event clearway will be in effect from 2pm NYE until 2am NYD on the western side of Victoria Rd from The Crescent (Rozelle) to Westbourne St (Drummoyne).' },
  { event: 'nye', street: 'Caledonian Road', from: 'New South Head Road', to: null, side: 'both', start: '2026-12-31T08:00', end: '2027-01-01T02:00',
    text: 'Special event clearways will be in effect on both sides of Caledonian Rd from New South Head Rd in Rose Bay from 8am NYE until 2am NYD.' },
  { event: 'nye', street: 'The Strand', from: 'Oaks Avenue', to: 'Dee Why Parade', side: 'West', start: '2026-12-31T12:00', end: '2026-12-31T22:30',
    text: 'Special event clearways will be effect from 12pm to 10:30pm on a section of Howard Ave and on the western side of The Strand between Oaks Ave and Dee Why Pde.' },
  { event: 'nye', street: 'Brook Street', from: 'Dolphin Street', to: 'Alfreda Street', side: 'East', start: '2026-12-31T12:00', end: '2026-12-31T22:30',
    text: 'Special event clearways will be in effect from 12pm to 10:30pm on the eastern side of Brook St between Dolphin St and Alfreda St' },
  // Australia Day 2027 (the Live Traffic NSW entry "Australia Day in Sydney", read 15 December 2026)
  { event: 'ausday', street: 'Olympic Drive', from: 'Broughton Street', to: 'Alfred Street South', side: 'both', start: '2027-01-26T09:30', end: '2027-01-26T13:00',
    text: 'Clearways will also be in effect on Olympic Dr between Broughton St and Alfred St South in Milsons Point from 9.30am to 1pm.' },
];
const dayAfter = (iso) => new Date(Date.parse(iso + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
/** An event's window → rules on listed dates (flag 1 | 2 | 32), cut at midnight when it runs past the next morning's end. */
export function eventRules({ start, end }) {
  const [d0, t0] = start.split('T'), [d1, t1] = end.split('T'), h = (t) => { const [a, b] = t.split(':').map(Number); return a + b / 60; };
  const flags = FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING;
  if (d1 === d0) return [[-1, hh(h(t0)), hh(h(t1)), 0, 0, flags, [d0]]];
  if (d1 === dayAfter(d0) && h(t1) <= h(t0)) return [[-1, hh(h(t0)), hh(h(t1)), 0, 0, flags, [d0]]];   // across midnight, as one window
  const out = [[-1, hh(h(t0)), 24, 0, 0, flags, [d0]]];
  for (let d = dayAfter(d0); d < d1; d = dayAfter(d)) out.push([-1, 0, 24, 0, 0, flags, [d]]);
  if (h(t1) > 0) out.push([-1, 0, hh(h(t1)), 0, 0, flags, [d1]]);
  return out;
}

export const NEAR_JUNCTION = 40;   // a stretch starts (or ends) at the street's nodes within 40 m of a junction's points
export const JUNCTION_SPREAD = 150;   // a junction's points: each carriageway's, within 150 m of the one chosen
/** A street's blocks between two junctions, `JA` and `JB` (each its points in metres: one per carriageway of a divided road): the
 *  blocks on a way along the street's own blocks (`own`: { ends: [node, node], coords, len }) from one to the other, however the
 *  street bends. A block is kept when its way from JA to JB runs on, never back (the distance from JA grows along it and the one
 *  to JB shrinks), and is at most 60 m and 5% longer than the shortest: a block past either junction or up a side road of the same
 *  name goes back. → the blocks, or null when no way along the street joins the two. */
export function alongStreet(own, JA, JB, xy) {
  const at = new Map(), adj = new Map();
  for (const b of own) {
    const p = b.coords.map(xy), [u, v] = b.ends;
    at.set(u, p[0]); at.set(v, p[p.length - 1]);
    for (const [x, y] of [[u, v], [v, u]]) { if (!adj.has(x)) adj.set(x, []); adj.get(x).push([y, b.len]); }
  }
  // the distance along the street from the nodes near a junction (each starting at its own distance from the junction point)
  const from = (J) => {
    const d = new Map(), todo = [];
    for (const [n, p] of at) { const e = Math.min(...J.map((j) => Math.hypot(p[0] - j[0], p[1] - j[1]))); if (e <= NEAR_JUNCTION) { d.set(n, e); todo.push(n); } }
    while (todo.length) {
      todo.sort((a, b) => d.get(b) - d.get(a));
      const n = todo.pop();
      for (const [m, l] of adj.get(n) || []) if (d.get(n) + l < (d.get(m) ?? Infinity)) { d.set(m, d.get(n) + l); todo.push(m); }
    }
    return d;
  };
  const dA = from(JA), dB = from(JB);
  let D = Infinity;
  for (const [n, a] of dA) if (dB.has(n)) D = Math.min(D, a + dB.get(n));
  if (D === Infinity) return null;
  const slack = 60 + 0.05 * D, on = (u, v, l) => dA.has(u) && dA.has(v) && dB.has(u) && dB.has(v)
    && dA.get(u) < dA.get(v) && dB.get(v) < dB.get(u) && dA.get(u) + l + dB.get(v) <= D + slack;
  return own.filter((b) => { const [u, v] = b.ends; return on(u, v, b.len) || on(v, u, b.len); });
}

// ---------- NSW public holidays (nsw.gov.au) ----------------------------------------------------------------------------------

/** NSW's public holidays, 2026 and 2027, as nsw.gov.au lists them (Public Holidays Act 2010), typed from the page: the Bank Holiday
 *  (the first Monday in August) "is not a declared public holiday" and is left out. */
export const HOLIDAYS = {
  '2026-01-01': 'New Year\'s Day', '2026-01-26': 'Australia Day', '2026-04-03': 'Good Friday', '2026-04-04': 'Easter Saturday',
  '2026-04-05': 'Easter Sunday', '2026-04-06': 'Easter Monday', '2026-04-25': 'Anzac Day', '2026-04-27': 'Anzac Day (additional day)',
  '2026-06-08': 'King\'s Birthday', '2026-10-05': 'Labour Day', '2026-12-25': 'Christmas Day', '2026-12-26': 'Boxing Day',
  '2026-12-28': 'Boxing Day (additional day)',
  '2027-01-01': 'New Year\'s Day', '2027-01-26': 'Australia Day', '2027-03-26': 'Good Friday', '2027-03-27': 'Easter Saturday',
  '2027-03-28': 'Easter Sunday', '2027-03-29': 'Easter Monday', '2027-04-25': 'Anzac Day', '2027-04-26': 'Anzac Day (additional day)',
  '2027-06-14': 'King\'s Birthday', '2027-10-04': 'Labour Day', '2027-12-25': 'Christmas Day', '2027-12-26': 'Boxing Day',
  '2027-12-27': 'Christmas Day (additional day)', '2027-12-28': 'Boxing Day (additional day)',
};
const dowOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
/** The public holidays that fall on a weekday: the dates a clearway's "PH" hours run on in place of its weekday ones. */
export const weekdayHolidays = (h = HOLIDAYS) => Object.keys(h).filter((d) => dowOf(d) >= 1 && dowOf(d) <= 5).sort();

// ---------- placing a line on its block side ---------------------------------------------------------------------------------

/** A grid of the blocks' segments, and `near(m, dir, key, opts)`: the block whose line lies nearest the point `m` (metres), within
 *  `maxD` m for one of the street `key`, `maxOther` m for any other, running within acos(cosMin) of `dir` when given; `only(b, u)`
 *  keeps some blocks (u: the segment's unit vector there). → { b, d, t (metres along the block), off (+ left, - right), u } or null. */
export function blockIndex(xy, blocks, CELL = 50) {
  const cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const b of blocks) {
    const p = b.coords.map(xy); b.key = nameKey(b.name); b.len = lenOf(p);
    let run = 0;
    for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i], at = run;
      run += Math.hypot(x2 - x1, y2 - y1);
      for (let cx = cell(Math.min(x1, x2)) - 1; cx <= cell(Math.max(x1, x2)) + 1; cx++)
        for (let cy = cell(Math.min(y1, y2)) - 1; cy <= cell(Math.max(y1, y2)) + 1; cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, b, at]);
        }
    }
  }
  function near(m, dir, key, { maxD = 25, maxOther = 10, cosMin = 0.8, only = null } = {}) {
    let best = null;
    const reach = Math.max(maxD, maxOther), n = Math.ceil(reach / CELL);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const [x1, y1, x2, y2, b, at] of grid.get((cell(m[0]) + i) + ',' + (cell(m[1]) + j)) || []) {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const l = Math.sqrt(l2), u = [dx / l, dy / l];
      if (dir && Math.abs(u[0] * dir[0] + u[1] * dir[1]) < cosMin) continue;
      if (only && !only(b, u)) continue;
      const s = Math.max(0, Math.min(1, ((m[0] - x1) * dx + (m[1] - y1) * dy) / l2)), d = Math.hypot(m[0] - x1 - s * dx, m[1] - y1 - s * dy);
      const named = !!key && b.key === key;
      if (d > (named ? maxD : maxOther)) continue;
      const score = d + (named ? 0 : 100);
      if (!best || score < best.score) best = { score, b, d, named, u, t: at + s * l, off: (dx * (m[1] - y1) - dy * (m[0] - x1) > 0 ? 1 : -1) * d };
    }
    return best;
  }
  return { near };
}

export const MIN_SPAN = 25;   // a rule is drawn along 25 m of kerb or more (a corner's 10 m of no stopping, the road rule's own, is not)
export const MIN_SIGNED = 10;   // a sweeping zone between two of its signs (Chatswood's are 20 to 50 m): 10 m
/** Where a side's rule of one use is drawn (Brisbane's useSpans, its shortest stretch given): its stretches joined across gaps of
 *  10 m, kept where `min` m or longer, snapped to the block's ends within 10 m; all the block when they cover WHOLE of its kerb. */
export function useSpans(stretches, len, min = MIN_SPAN) {
  const kept = spansOf(stretches, len).filter(([a, b]) => b - a >= min).map(([a, b]) => [a < SNAP ? 0 : a, len - b < SNAP ? len : b]);
  const own = kept.reduce((t, [a, b]) => t + b - a, 0);
  return own && own >= WHOLE * Math.max(len - 20, len / 2) ? [[0, len]] : kept;
}
// a stricter rule wins where two meet on a kerb: no stopping at any time, then a clearway's hours, then a sweeping ban, then a meter,
// a time limit and an unrestricted kerb
export const RANK = { nostop: 6, clearway: 5, sweep: 4, paid: 3, disc: 2, free: 1 };
// what each source's sides say under their facts (city.json srcAfterpass)
export const SRC = { waverley: 'waverley', chatswood: 'chatswood', nye: 'nye', ausday: 'ausday' };

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(-33.85, 151.22);   // metres around the middle of the covered streets
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
// all roads in the inner city, the eastern suburbs and the lower north shore (Waverley, Chatswood and the event clearways), in four
// tiles, and the suburbs' names (OSM place=suburb nodes)
const ALL_TILES = ['-33.93,151.14,-33.835,151.225', '-33.93,151.225,-33.835,151.31', '-33.835,151.14,-33.74,151.225', '-33.835,151.225,-33.74,151.31'];
const allQ = (b) => `[out:json][timeout:900];(way["highway"~"^(${ROADS})$"](${b});way["highway"="service"]["name"](${b}););out body geom;`;
const placesQ = '[out:json][timeout:300];node["place"="suburb"](-33.95,151.12,-33.72,151.33);out body;';

async function overpassTile(q) {
  for (let round = 0; round < 3; round++) for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no ways`);
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  throw new Error('no Overpass instance answered');
}
const download = (src, refresh) => cached(src.file, async () => Buffer.from(await (await fetchRetry(src.url, {}, { log })).arrayBuffer()).toString('latin1'), refresh);
const buf = async (src, refresh) => { await download(src, refresh); return fs.readFileSync(CACHE + src.file); };
/** A CSV with quoted fields → rows as objects. */
function csvRows(text) {
  const rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^﻿/, ''), r[i] ?? ''])));
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const wvZip = unzip(await buf(SOURCES.waverley, refresh));
  const wvRows = dbf(wvZip['OnStreetCarParkingSpacesv2.dbf']), wvGeo = shp(wvZip['OnStreetCarParkingSpacesv2.shp']);
  await download(SOURCES.chatswood, refresh);
  const chRows = csvRows(fs.readFileSync(CACHE + SOURCES.chatswood.file, 'utf8'));
  if (wvRows.length < 9000 || !['Rules_orig', 'Street', 'Side', 'From', 'To'].every((k) => k in wvRows[0])) throw new Error(`Waverley: ${wvRows.length} kerbs, or a field is missing (the dataset changed)`);
  if (chRows.length < 1000 || !['Eastin', 'Northing', 'sign1_category', 'sign1_direction', 'sign1_description'].every((k) => k in chRows[0])) throw new Error(`Chatswood: ${chRows.length} poles, or a field is missing (the dataset changed)`);
  const ways = [];
  for (let i = 0; i < ALL_TILES.length; i++) ways.push(...JSON.parse(await cached(`osm-all${i + 1}.json`, () => overpassTile(allQ(ALL_TILES[i])), refresh)).elements);
  const seen = new Set(), uniq = ways.filter((w) => !seen.has(w.id) && seen.add(w.id));
  const wayTags = new Map(uniq.map((w) => [w.id, w.tags || {}]));
  const places = JSON.parse(await cached('osm-suburbs.json', () => overpassTile(placesQ), refresh)).elements.filter((n) => n.tags && n.tags.name).map((n) => ({ m: xy([n.lon, n.lat]), name: n.tags.name }));
  log(`${wvRows.length} Waverley kerbs, ${chRows.length} Chatswood poles, ${uniq.length} OSM ways, ${places.length} suburbs`);

  const blocks = blocksOf(uniq), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));
  // a block's one way direction: +1 along its line, -1 against it, 0 both ways
  const onewayOf = (b) => { const t = wayTags.get(b.way) || {}; return /^(yes|true|1)$/.test(t.oneway) || (t.junction === 'roundabout' && t.oneway !== 'no') ? 1 : t.oneway === '-1' ? -1 : 0; };
  // one carriageway of a divided road: a one way block with another of its street running the other way within 45 m (its only kerb
  // is on the left of its traffic; the other side is the median). → that other carriageway's block, or null. A one way street with
  // no twin (the CBD's) has kerbs on both sides.
  const twins = new Map();
  const twinOf = (b) => {
    if (twins.has(b)) return twins.get(b);
    const ow = onewayOf(b);
    let tw = null;
    if (ow && b.key) {
      const p = b.coords.map(xy), i = Math.max(1, Math.floor(p.length / 2)), u = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]], l = Math.hypot(...u) || 1;
      const mid = [(p[i][0] + p[i - 1][0]) / 2, (p[i][1] + p[i - 1][1]) / 2], dir = [ow * u[0] / l, ow * u[1] / l];
      const hit = index.near(mid, dir, b.key, { maxD: 45, maxOther: 0, cosMin: 0.8, only: (b2, u2) => b2 !== b && onewayOf(b2) && (u2[0] * dir[0] + u2[1] * dir[1]) * onewayOf(b2) < 0 });
      tw = hit ? hit.b : null;
    }
    twins.set(b, tw);
    return tw;
  };
  // a block's kerb sides: both, or the left of its traffic on a divided road's carriageway
  const kerbsOf = (b) => (twinOf(b) ? [onewayOf(b) > 0 ? 'L' : 'R'] : ['L', 'R']);

  // each side's stretches by use and rule, its suburbs, the sources of its rules
  const bySide = new Map();
  const sideOf = (id, lr) => { const k = id + '|' + lr; if (!bySide.has(k)) bySide.set(k, { uses: {}, hood: {} }); return bySide.get(k); };
  const add = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  const stretch = (id, lr, use, rk, rules, a, z, src, hood, len) => {
    const s = sideOf(id, lr);
    ((s.uses[use] ||= {})[rk] ||= { rules, src, st: [] }).st.push([a, z]);
    if (hood) add(s.hood, hood, len);
  };

  // the suburb of a point: the nearest OSM suburb's name (place=suburb), for kerbs whose data names none
  const suburbAt = (m) => { let best = null; for (const p of places) { const d = Math.hypot(p.m[0] - m[0], p.m[1] - m[1]); if (!best || d < best.d) best = { d, name: p.name }; } return best && best.d < 3000 ? best.name : ''; };

  // 1. Waverley's kerbs: each line's 5 m pieces on the nearest block of its street within 25 m, on the side it lies (the Council's
  // own side, NORTH, SOUTH…, checked against it); the time limits, meters, no stopping and unrestricted kerbs (waverleyRule)
  const wvWhy = [], paid = {}, paidKeys = new Map(), wvSideCheck = { agree: 0, differ: 0, none: 0 };
  const keyOf = (e) => { const k = JSON.stringify(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'p' + (paidKeys.size + 1)); paid['p' + paidKeys.size] = e; } return paidKeys.get(k); };
  let wvKerbs = 0, wvPlaced = 0, wvLen = 0;
  for (let i = 0; i < wvRows.length; i++) {
    const p = wvRows[i];
    if (!ws(p.Rules_orig)) continue;   // a kerb with no parking data
    wvKerbs++;
    const r = waverleyRule(p.Rules_orig);
    if (r.why) { wvWhy.push(r.why); continue; }
    if (!wvGeo[i]) { wvWhy.push('no line'); continue; }
    const rules = r.use === 'nostop' ? noStopRules() : r.use === 'free' ? [] : r.use === 'clearway' ? signClearwayRules(r.windows) : limitRules(r, keyOf);
    const rk = 'wv ' + r.use + ' ' + JSON.stringify(rules);
    for (const part of wvGeo[i]) {
      const l = part.map(([e, n]) => mgaToLonLat(e, n));
      const pl = l.map(xy), len = lenOf(pl); wvLen += len;
      const mid = pl[Math.floor(pl.length / 2)];
      const hood = suburbAt(mid);
      for (const q of piecesOf(xy, l, 5)) {
        const a = xy(q.from), z = xy(q.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], ql = Math.hypot(z[0] - a[0], z[1] - a[1]);
        const hit = index.near(m, ql ? [(z[0] - a[0]) / ql, (z[1] - a[1]) / ql] : null, nameKey(p.Street), { maxD: 25, maxOther: 0 });
        if (!hit || Math.abs(hit.off) < 1.5) continue;
        const lr = hit.off > 0 ? 'L' : 'R';
        const word = compass(xy, hit.b.coords, lr).toUpperCase(), said = ws(p.Side).toUpperCase();
        if (!/^(NORTH|SOUTH|EAST|WEST)/.test(said)) wvSideCheck.none++; else if (word.includes(said) || said.includes(word)) wvSideCheck.agree++; else wvSideCheck.differ++;
        stretch(hit.b.id, lr, r.use, rk, rules, hit.t - q.len / 2, hit.t + q.len / 2, SRC.waverley, hood, q.len);
        wvPlaced += q.len;
      }
    }
  }
  log(`Waverley: ${wvKerbs} kerbs with rules, ${Math.round(wvPlaced)} of ${Math.round(wvLen)} m placed; left out ${JSON.stringify(tally(wvWhy, (x) => (x.startsWith('"') || x.startsWith('hours') ? 'unread' : x)))}; side ${JSON.stringify(wvSideCheck)}`);

  // 2. Chatswood's signs: each pole on its side of the nearest block, each face's rule running the way its arrow points (signRuns)
  // A clearway whose hours the survey inferred (no read sign) takes the hours its street's read clearway signs give (Pacific
  // Highway's "6:00a - 7:00p M-F; 9:00a - 6:00p Sa-Su inc. Public Holidays", as Street View shows at 754 Pacific Highway where the
  // survey inferred 3 to 7pm); with none read on its street, it is left out
  const chWhy = [], chFaces = {}, chInferred = { took: 0, leftOut: 0 };
  const bySideRule = new Map(), readCw = new Map();
  const faces = [];
  for (const row of chRows) {
    const m = xy(mgaToLonLat(+row.Eastin, +row.Northing)), hit = index.near(m, null, '', { maxOther: 22 });
    for (let k = 1; k <= 4; k++) {
      const f = chatswoodFace(row[`sign${k}_category`], row[`sign${k}_description`]);
      if (!f) continue;
      if (f.why) { chWhy.push(f.why); continue; }
      if (!hit || Math.abs(hit.off) < 2) { chWhy.push('no kerb near the pole'); continue; }
      if (f.use === 'clearway' && !f.inferred && !readCw.has(hit.b.key)) readCw.set(hit.b.key, f.windows);
      faces.push({ f, hit, dir: row[`sign${k}_direction`] });
    }
  }
  for (const { f: read, hit, dir } of faces) {
    if (read.inferred && !readCw.has(hit.b.key)) { chInferred.leftOut++; continue; }
    const f = read.inferred ? { ...read, windows: readCw.get(hit.b.key) } : read;
    if (read.inferred) chInferred.took++;
    const lr = hit.off > 0 ? 'L' : 'R';
    const rules = f.use === 'nostop' ? noStopRules() : f.use === 'free' ? [] : f.use === 'sweep' ? sweepRules(f.windows) : f.use === 'clearway' ? signClearwayRules(f.windows)
      : limitRules({ use: f.use, windows: f.windows }, keyOf, f.use === 'paid' ? '' : areaLine(f.areas));
    const rk = 'ch ' + f.use + ' ' + JSON.stringify(rules), key = hit.b.id + '|' + lr + '|' + rk;
    if (!bySideRule.has(key)) bySideRule.set(key, { b: hit.b, lr, use: f.use, rk, rules, faces: [] });
    bySideRule.get(key).faces.push({ t: hit.t, dir: arrowAlong(lr, dir) });
    add(chFaces, f.use, 1);
  }
  let chRuns = 0, chNone = 0;
  for (const x of bySideRule.values()) {
    const runs = signRuns(x.faces, x.b.len);
    if (!runs.length) { chNone++; continue; }
    for (const [a, z] of runs) stretch(x.b.id, x.lr, x.use, x.rk, x.rules, a, z, SRC.chatswood, 'Chatswood', z - a);
    chRuns += runs.length;
  }
  log(`Chatswood: faces read ${JSON.stringify(chFaces)}, inferred clearways ${JSON.stringify(chInferred)}, ${chRuns} runs, ${chNone} side rules whose arrows make no stretch; left out ${JSON.stringify(tally(chWhy, (x) => x.split(':')[0]))}`);

  // 3. each side's rules along its kerb: per use, where it runs (useSpans); one rule per use, the one along most kerb
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), entries = [];
    for (const [use, byRule] of Object.entries(s.uses)) {
      for (const [rk, o] of Object.entries(byRule)) {
        const spans = useSpans(o.st, b.len, use === 'sweep' ? MIN_SIGNED : MIN_SPAN);
        if (spans.length) entries.push({ use, rk, rules: o.rules, src: o.src, spans, len: spans.reduce((t, [a, z]) => t + z - a, 0) });
        else skipped.push({ side: k, street: b.name, why: `${use} under ${MIN_SPAN} m` });
      }
    }
    const best = {};
    for (const e of entries) if (!best[e.use] || e.len > best[e.use].len) best[e.use] = e;
    const kept = Object.values(best);
    if (kept.length) sideOut.set(k, { s, kept });
  }

  // 4. the event clearways: the blocks of each street between its two cross streets (the junctions where the street meets them),
  // on the side the page names (both, or the side whose compass word it is)
  const eventLog = [], eventSides = new Map();
  const nodeAt = new Map();
  for (const b of blocks) for (const n of b.ends) { if (!nodeAt.has(n)) nodeAt.set(n, []); nodeAt.get(n).push(b); }
  // where a street (its keys: a route of two streets has both) meets a cross street: the nodes they share, or (through a
  // roundabout) their nearest points within 40 m
  const junctions = (keys, cross) => {
    const c = nameKey(cross), pts = [];
    for (const [n, bs] of nodeAt) if (bs.some((b) => keys.has(b.key)) && bs.some((b) => b.key === c)) {
      const b = bs.find((x) => keys.has(x.key)); pts.push(xy(b.ends[0] === n ? b.coords[0] : b.coords[b.coords.length - 1]));
    }
    if (pts.length) return pts;
    const A_ = blocks.filter((b) => keys.has(b.key)).flatMap((b) => b.coords.map(xy)), B_ = blocks.filter((b) => b.key === c).flatMap((b) => b.coords.map(xy));
    for (const p of A_) for (const q of B_) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 40) pts.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    return pts;
  };
  // a junction's points around the one chosen: each carriageway of a divided road meets the cross street at its own node
  const around = (pts, p) => pts.filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= JUNCTION_SPREAD);
  for (const ev of EVENTS) {
    // (never a ramp: a _link road named for the street, Military Road's at the Warringah Freeway, has no kerb)
    const names = ev.streets || [ev.street], route = names.join(' and '), keys = new Set(names.map(nameKey));
    const own = blocks.filter((b) => keys.has(b.key) && !/_link$/.test(b.highway || ''));
    // (the two junctions nearest each other: a street name can come back elsewhere in Sydney)
    const JA = junctions(keys, ev.from), JB = ev.to ? junctions(keys, ev.to) : [];
    let ja = JA[0] || null, jb = null;
    if (ev.to) { let best = Infinity; for (const p of JA) for (const q of JB) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; ja = p; jb = q; } } }
    if (!ja || (ev.to && !jb)) { eventLog.push({ event: ev.event, street: route, sides: 0, why: `no junction of ${route} with ${!JA.length ? ev.from : ev.to}` }); continue; }
    let pick, via = jb ? 'street' : 'from';
    if (jb) {
      // the street's own blocks from one junction to the other (alongStreet); a straight band between the two only when its
      // blocks don't join them (until 23 Dec 2026 the band was all there was, and it lost Military Road's blocks through
      // Neutral Bay, which bend 345 m off the line from Falcon Street to Spit Road)
      pick = alongStreet(own, around(JA, ja), around(JB, jb), xy);
      if (!pick) {
        via = 'band';
        const dx = jb[0] - ja[0], dy = jb[1] - ja[1], l2 = dx * dx + dy * dy, wide = Math.max(60, 0.1 * Math.sqrt(l2));
        pick = own.filter((b) => { const p = b.coords.map(xy), mid = p[Math.floor(p.length / 2)], s = ((mid[0] - ja[0]) * dx + (mid[1] - ja[1]) * dy) / l2;
          const d = Math.abs((mid[0] - ja[0]) * dy - (mid[1] - ja[1]) * dx) / Math.sqrt(l2); return s > 0 && s < 1 && d < wide; });
      }
    } else {
      // all of a street from its junction (Caledonian Road, from New South Head Road): its blocks joined to that junction
      const start = [...nodeAt.entries()].filter(([, bs]) => bs.some((b) => keys.has(b.key)) && bs.some((b) => b.key === nameKey(ev.from))).map(([n]) => n);
      const got = new Set(), todo = [...start];
      while (todo.length) { const n = todo.pop(); for (const b of nodeAt.get(n) || []) if (keys.has(b.key) && !got.has(b)) { got.add(b); todo.push(...b.ends); } }
      pick = [...got];
    }
    const rules = eventRules(ev);
    let placed = 0, metres = 0;
    for (const b of pick) {
      const lrs = kerbsOf(b).filter((lr) => ev.side === 'both' || compass(xy, b.coords, lr).toLowerCase().includes(ev.side.toLowerCase()));
      for (const lr of lrs) {
        const key = b.id + '|' + lr;
        if (!eventSides.has(key)) eventSides.set(key, { rules: [], src: new Set() });
        eventSides.get(key).rules.push(...rules); eventSides.get(key).src.add(ev.event);
        placed++; metres += b.len;
      }
    }
    eventLog.push({ event: ev.event, street: route, from: ev.from, to: ev.to, side: ev.side, via, blocks: pick.length, sides: placed, metres: Math.round(metres) });
  }
  log(`events: ${eventLog.map((e) => `${e.street} ${e.sides ?? 0} sides${e.why ? ' (' + e.why + ')' : ''}`).join('; ')}`);

  // 5. blocks out, cut where their sides' rules begin and end: on each piece each side takes its strictest rule covering half of it;
  // a side an event clearway holds takes its rules too, all along its block (unless it is no stopping at any time already)
  const cross = crossNames(blocks);
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  // (an event side with no other rule: its suburb by its block's middle)
  const hoodOf = (b) => { const p = b.coords.map(xy), h = suburbAt(p[Math.floor(p.length / 2)]); return h ? { [h]: b.len } : {}; };
  for (const k of eventSides.keys()) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); if (!byBlock.get(id).some(([x]) => x === lr)) byBlock.get(id).push([lr, { s: bySide.get(k) || { hood: hoodOf(blockById.get(id)) }, kept: [] }]); }
  const out = [], counts = { nostop: 0, clearway: 0, sweep: 0, paid: 0, disc: 0, free: 0, event: 0 }, bySrc = {}, sideRows = [];
  let cutBlocks = 0, nSides = 0, eventSkipped = 0, withEvent = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), [a, z] = cross.get(b);
    const hoodLen = {};
    for (const [, v] of sides) for (const [h, n] of Object.entries(v.s.hood || {})) add(hoodLen, h, n);
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.kept.flatMap((e) => e.spans)));
    const pieces = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, d: [] }));
    const over = (spans, { p, q }) => spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
    for (const x of pieces) for (const [lr, v] of sides) {
      const e = v.kept.filter((k) => 2 * over(k.spans, x) >= x.q - x.p).sort((m, n) => RANK[n.use] - RANK[m.use])[0];
      const ev = eventSides.get(id + '|' + lr);
      if (e || ev) x.d.push([lr, e || null, ev || null]);
    }
    const runs = [];
    for (const x of pieces) {
      const sig = x.d.map(([lr, e, ev]) => lr + (e ? e.use + e.rk : '') + (ev ? 'ev' : '')).join(';'), last = runs[runs.length - 1];
      if (last && last.sig === sig) last.q = x.q; else runs.push({ ...x, sig });
    }
    const drawn = runs.filter((x) => x.d.length);
    if (drawn.length !== 1 || drawn[0].p > 0 || drawn[0].q < b.len) cutBlocks++;
    const base = { s: b.name || '', l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(topOf(hoodLen) ? { h: topOf(hoodLen) } : {}) };
    if (!base.s) continue;
    let n = 0;
    for (const x of drawn) {
      const d = [];
      for (const [lr, e, ev] of x.d) {
        let rules = e ? e.rules : [], src = e ? [e.src] : [], use = e ? e.use : 'event';
        if (ev) {
          if (e && (e.use === 'nostop' || e.use === 'paid' || e.use === 'disc')) eventSkipped++;
          else { rules = [...rules, ...ev.rules]; src = [...src, ...ev.src]; if (!e || e.use === 'free') use = 'event'; }
        }
        if (use === 'event' && e && e.use === 'free') src = [...ev.src];
        if (!rules.length && use !== 'free') continue;
        d.push({ lr, rules, src, use });
      }
      if (!d.length) continue;
      const whole = drawn.length === 1 && x.p === 0 && x.q === b.len;
      const g = whole ? b.coords : sliceLine(xy, b.coords, x.p, x.q);
      const c = whole ? id : `${id}.${++n}`;
      out.push({ c, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d: d.map(({ lr, rules, src }) => [lr, compass(xy, b.coords, lr) + ' side', rules, src]) });
      for (const { lr, use, src, rules } of d) {
        nSides++; counts[use]++;
        if (rules.some((r) => Array.isArray(r[6]))) withEvent++;
        for (const s of src) add(bySrc, s, 1);
        sideRows.push({ c, street: base.s, l: base.l, h: base.h || '', side: lr, label: compass(xy, b.coords, lr) + ' side', use, src, m: Math.round(x.q - x.p), mid: g[Math.floor(g.length / 2)], rules });
      }
    }
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides: ${JSON.stringify(counts)}; by source ${JSON.stringify(bySrc)}; ${cutBlocks} blocks cut; ${eventSkipped} event sides already no stopping, metered or time limited`);

  // the welcome card's neighbourhoods: the suburbs, framed by their blocks (2nd to 98th percentile), the 24 with most kerb drawn
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const neighborhoods = Object.entries(byHood).sort(([, p], [, q]) => q.length - p.length).slice(0, 24).sort(([p], [q]) => p.localeCompare(q)).map(([nm, pts]) => {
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
    _meta: { generated, sources: [SOURCES.waverley.page, SOURCES.chatswood.page, PAGES.nye, PAGES.australiaDay, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright), of the Waverley and Willoughby councils\' parking data (Transport for NSW Open Data Hub, CC BY 4.0), and of Transport for NSW\'s special event clearways for New Year\'s Eve 2026 and Australia Day 2027 as its pages word them, placed on OpenStreetMap streets; this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); a side is [L|R, its label, its rules, its sources (city.json srcAfterpass)]: time limited sides (flag 512) and metered sides (flag 128), their longest stay and line at rule[7] in `paid`, no stopping sides (seven all-day rules, flag 1 | 2 | 32 | 64), unrestricted sides (no rules), sweeping sides, clearway sides (their hours, flag 2 | 32, 1 more where they apply on public holidays; a weekday public holiday\'s hours as rules on the dates `ph`) and event clearways (rules on their dates, flag 1 | 2 | 32); a side not listed is not in the data' },
    dates: { ph: weekdayHolidays() },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { waverley: fetched(SOURCES.waverley.file), chatswood: fetched(SOURCES.chatswood.file), osm: fetched('osm-all1.json') } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const report = {
    generated,
    in: { waverleyKerbs: wvRows.length, waverleyKerbsWithRules: wvKerbs, waverleyRules: tally(wvRows.filter((r) => ws(r.Rules_orig)), (r) => ws(r.Rules_orig)),
      chatswoodPoles: chRows.length, chatswoodFaces: chFaces, events: EVENTS.length, osmWays: uniq.length, blocks: blocks.length, suburbs: places.length },
    rules: {
      disc: 'Waverley\'s and Chatswood\'s time limits ("2P 8am-10pm permit holders excepted area 4", "Max Dur. 2 hours 8:30a - 6:00p M-F"): free up to the longest stay in their hours (flag 512, the time limit kind), the permit areas excepted in the card. A sign naming days stops on public holidays; one naming none runs on them (flag 1)',
      paid: 'Waverley\'s "meter registration" kerbs and Chatswood\'s metered parking signs: paid in their hours (flag 128), their longest stay in the card; no rates (Waverley\'s 2021 meter fees may have changed, Chatswood\'s survey has none)',
      nostop: 'Waverley\'s "no stopping" kerbs and Chatswood\'s no stopping signs with no times: no stopping at any time (seven all-day rules, flag 1 | 2 | 32 | 64)',
      free: 'Waverley\'s "unrestricted" kerbs and Chatswood\'s unrestricted parking signs',
      sweep: 'Chatswood\'s street sweeping signs ("No Parking 4:30a - 6:30a W, Street Sweeping"): no parking in the window on its day, stopped by public holidays (the sign names its day)',
      clearway: 'Chatswood\'s clearway signs and Waverley\'s one clearway kerb: no stopping in their hours, tow away (flag 2 | 32); hours that name public holidays run on them (on a weekday one, as rules on the dates `ph`)',
      events: 'Special event clearways typed from Transport for NSW\'s pages (EVENTS), each with its page\'s words: rules on their dates, flag 1 | 2 | 32, whatever the day',
      leftOut: { waverley: tally(wvWhy, (x) => (x.startsWith('"') || x.startsWith('hours') ? 'a sign text this build doesn\'t read' : x)),
        chatswood: tally(chWhy, (x) => x.split(':')[0]), chatswoodNoStretch: chNone,
        clearways: 'Transport for NSW\'s NSW Clearways (CC BY 4.0, current as of 2018): left out (owner pick 2026-12-15). Street View found clearways extended since 2018 that it has only in the peaks (Cleveland Street\'s north side signed 6am to 7pm, Epping Road\'s 6am to 7pm weekdays and 9am to 6pm weekends and public holidays), 2 of 8 clearway sides read; Waverley\'s own signs show Old South Head Road extended too',
        loadingZones: 'Transport for NSW\'s 278 CBD loading zones (2016): left out with the clearways',
        cityOfSydneyMeters: 'The City of Sydney\'s meters layer is "All rights reserved": not used. Its CC BY rate zones still show 2025-26 prices: not used',
        events: 'Event clearways on "sections of" streets (North Sydney, Mosman, Manly, Coogee, Hunters Hill, Dover Heights, Potts Point, Darling Point) and the CBD\'s and Pyrmont\'s "most roads": the pages name no stretch, the CBD\'s only on its PDF map (sydney.md)' },
    },
    placement: {
      waverley: { method: 'Each kerb line\'s 5 m pieces on the nearest block of its street within 25 m, on the side it lies; that side\'s compass word against the Council\'s Side field', placedMetres: Math.round(wvPlaced), ofMetres: Math.round(wvLen), sideCheck: wvSideCheck },
      chatswood: { method: 'Each pole on the nearest block within 22 m, on the side it stands; a face\'s rule runs the way its arrow points (signRuns): between two of its signs in a row whose arrows face each other (a start, repeaters, an end), or to a corner within 30 m. A clearway the survey marks "Inferred" takes the hours of its street\'s read clearway signs (Street View at 754 Pacific Highway: signed 6am to 7pm weekdays, 9am to 6pm weekends and public holidays, where the survey inferred 3 to 7pm), else is left out', faces: chFaces, inferredClearways: chInferred, runs: chRuns },
      events: 'Each event street\'s blocks along it from the junction with one cross street to the other (the pair nearest each other; each carriageway of a divided road from its own junction node within 150 m; through a roundabout, the streets\' nearest points within 40 m), however it bends, never a ramp (alongStreet; Falcon Street and Military Road as one route, as the page names them), on the side the page names; on a divided road only each carriageway\'s kerb',
      sides: 'A rule is drawn where it runs 25 m or more (a sweeping zone between its signs 10 m), joined across 10 m gaps, run to the block\'s end within 10 m, all the block at 80% of its kerb; on each piece of a block a side takes its strictest rule covering half of it (no stopping, a clearway, a sweep, a meter, a time limit, unrestricted)',
      suburbs: 'The nearest OpenStreetMap suburb (place=suburb) within 3 km of a kerb; Chatswood\'s signs all Chatswood',
    },
    events: eventLog,
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why) },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, withEventRules: withEvent, bySource: bySrc, eventSidesSkipped: eventSkipped,
      paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length, suburbs: neighborhoods.length, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, rule: 'NSW\'s public holidays (nsw.gov.au), the Bank Holiday left out (not a declared public holiday)' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/sydney/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

export function cityJson({ bounds, neighborhoods = [], fetched }) {
  const read = '2026-12-15';
  return {
    id: 'sydney', name: 'Sydney', region: 'Australia', tz: 'Australia/Sydney',
    center: [-33.8915, 151.2595], zoom: 15, bounds,   // Bondi Junction to Bondi Beach; the bounds frame every covered street
    languages: ['en-AU'],
    neighborhoods,
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays, holidayRule: 'all',
    // a clearway's fine (Road Rules 2014 r 176(1), Revenue NSW's 2026-27 penalty data): the sheet's fact on a clearway side
    fine: '$339', tow: 'yes', fineSource: PAGES.fines,
    // a kind's own: no stopping (r 167) as a clearway; overstaying a time limit or a meter (r 205, r 207(2)) and a no parking sign, a
    // sweeping ban (r 168(1)), $144
    kindFines: { nostop: '$339', paid: '$144', disc: '$144', sweep: '$144' },
    fineNote: 'Stopping in a clearway or a no stopping zone: $339, and a car left in a clearway is towed ($251, moved to a nearby street). Parking in a street sweeping ban, staying past a time limit or not paying a meter: $144. A loading zone: $241. Revenue NSW\'s 2026-27 amounts',
    agency: 'Waverley and Willoughby councils, Transport for NSW', scheduleUrl: PAGES.restricted,
    portal: 'https://opendata.transport.nsw.gov.au/', currency: 'AUD',
    kinds: true,   // time limited, metered, no stopping and unrestricted sides (lib/city.js)
    // the time limit kind (lib/city.js 'disc', flag 512), without a disc: "Free for 2 hours / Until 2pm"
    limit: { name: 'Time limit', about: 'free parking with a time limit' },
    sources: [
      { name: 'Waverley Council Data: on street car parking, about 2021 (Transport for NSW Open Data Hub)', url: SOURCES.waverley.page, license: 'CC BY 4.0, Waverley Council', derived: true, fetched: fetched.waverley },
      { name: 'Willoughby Street Parking Signs, Chatswood CBD, May 2026 (Transport for NSW Open Data Hub)', url: SOURCES.chatswood.page, license: 'CC BY 4.0, Willoughby City Council', derived: true, fetched: fetched.chatswood },
      { name: 'Sydney New Year\'s Eve 2026: road closures and special event clearways (Transport for NSW)', url: PAGES.nye, license: 'Transport for NSW page, typed by hand', fetched: read },
      { name: 'Australia Day in Sydney 2027: special event clearways (Live Traffic NSW, Transport for NSW)', url: PAGES.australiaDay, license: 'Transport for NSW page, typed by hand', fetched: read },
      { name: 'OpenStreetMap streets and suburbs (the blocks the kerbs are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'Restricted parking and clearways (NSW Government)', url: PAGES.restricted, license: 'NSW Government page', fetched: read },
      { name: 'If your car gets towed: the $251 tow-away charge (NSW Government)', url: PAGES.towed, license: 'NSW Government page', fetched: read },
      { name: 'Penalty notice data 2026-27: fines by offence (Revenue NSW)', url: PAGES.fines, license: 'Revenue NSW', fetched: read },
      { name: 'NSW public holidays, 2026 and 2027 (nsw.gov.au)', url: PAGES.holidays, license: 'NSW Government page', fetched: read },
      { name: 'Parking meters on public holidays: signs naming no days, or "and public holidays" (North Sydney Council)', url: PAGES.holidaySigns, license: 'Council page', fetched: read },
    ],
    credit: 'Contains Waverley Council and Willoughby City Council data from the Transport for NSW Open Data Hub (CC BY 4.0). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.waverley.page,
    paidNote: 'Pay at the meter or in the Council\'s app · the sign shows its hours and price',
    paidAfterpass: 'Not paying, or staying past the time paid: a $144 fine. On public holidays a sign that names its days doesn\'t apply.',
    discAfterpass: 'Staying longer than the sign allows: a $144 fine. Permit holders of the area on the sign are excepted. On public holidays a sign that names its days doesn\'t apply.',
    freeAfterpass: 'Unrestricted: no time limit on the sign.',
    noStopAfterpass: 'No stopping at any time, public holidays too: a $339 fine.',
    // (never "no parking": the page's phrases below make every "no parking" a clearway, and a sweeping ban isn't one)
    sweepAfterpass: 'Street sweeping: don\'t park here in its hours, a $144 fine. On public holidays a sign that names its day doesn\'t apply.',
    // each side's sources, by segments.json d[3]: where its rules come from and how old they are (city-page.mjs)
    srcAfterpass: {
      waverley: 'From Waverley Council\'s kerb data, about 2021: the sign on the street wins.',
      chatswood: 'From Willoughby Council\'s survey of the Chatswood CBD\'s signs, May 2026: the sign on the street wins.',
      nye: 'A New Year\'s Eve special event clearway, typed from Transport for NSW\'s page: look for the yellow signs.',
      ausday: 'An Australia Day special event clearway, typed from Transport for NSW\'s page: look for the yellow signs.',
    },
    // what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs): Waverley, Chatswood, New Year's Eve
    covers: ['Waverley: Bondi, Bronte', 'Chatswood CBD', 'New Year\'s Eve clearways'],
    cardNote: 'Main road clearways left out until Transport for NSW refreshes its 2018 file',
    words: {
      title: 'Sydney Parking Map: Bondi, Chatswood, NYE Clearways | CURB',
      what: 'parking rules', tagline: 'Waverley\'s kerbs (Bondi, Bronte), the Chatswood CBD and the New Year\'s Eve clearways',
      owner: 'Council', source: 'Waverley\'s and Willoughby\'s open data',
      rule: 'CURB\'s Sydney covers Waverley (Bondi, Bronte, Bondi Junction) and the Chatswood CBD kerb by kerb: time limits, meters, no stopping and Chatswood\'s street sweeping, and the New Year\'s Eve special event clearways outside the CBD. The main roads\' clearways are left out until Transport for NSW refreshes its 2018 file.',
      afterpass: 'Clearway: no stopping in its hours. A car left there is towed ($251, moved to a nearby street) and fined $339.',
      dataNotes: 'Waverley\'s kerbs come from its Council\'s data (about 2021) and the Chatswood CBD\'s from Willoughby Council\'s survey of its signs (May 2026), both on the Transport for NSW Open Data Hub, each put on its side of the OpenStreetMap street. The New Year\'s Eve and Australia Day clearways are typed by hand from Transport for NSW\'s pages, where they name a street and its stretch. Left out: the main roads\' clearways (Transport for NSW\'s file is from 2018, and Street View found newer hours), the CBD\'s event clearways (on a PDF map only), loading, bus and taxi zones and school zones. A street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Sydney time. They come before a clearway\'s or a sweeping ban\'s hours start, New Year\'s Eve\'s too. Time limited, metered and no stopping kerbs have none: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On NSW public holidays a sign that names its days doesn\'t apply unless it says public holidays: Bondi\'s Monday to Saturday time limits are off, its every-day ones and the clearways that name public holidays keep their hours. The Bank Holiday in August is not a public holiday. CURB\'s colours and alerts already know.',
      faq: [
        ['What does CURB cover in Sydney?', 'Waverley (Bondi, Bronte, Bondi Junction, Tamarama, Dover Heights) and the Chatswood CBD, kerb by kerb, from their councils\' data, and the New Year\'s Eve special event clearways outside the CBD. Sydney\'s main road clearways are left out until Transport for NSW refreshes its 2018 file: check the signs there.'],
        ['What is a special event clearway?', 'A clearway for one event, on its dates only, marked with temporary yellow signs: on New Year\'s Eve on Falcon Street and Military Road, Victoria Road and more. It applies to residents and permit holders too, and cars are towed: a $251 tow-away charge and a $339 fine.'],
        ['What does 2P mean?', 'Two hours\' parking in the hours on the sign. "Permit holders excepted area 21" lets cars with that area\'s permit stay longer. Staying past the limit is a $144 fine.'],
      ],
    },
    // Australian English (lib/i18n-gb.js 'en-AU'): Sydney's no parking windows are all clearways, the special event ones and the
    // councils' signed ones (flag 2 | 32; its sweeping bans are sweeps, worded as such, and its own sentences never say "no
    // parking", sydney.test.mjs): the page and the pushes say "Clearway"
    words_au: {
      ban: 'Clearway',
      phrases: [['No parking', 'Clearway'], ['no parking', 'clearway'], ['NO PARKING', 'CLEARWAY']],
    },
    og: { h1: 'Know where to<br>park in Sydney', sub: 'Bondi\'s and Chatswood\'s kerb rules and the New Year\'s Eve clearways, street by street, with alerts.',
      from: 'from Waverley and Willoughby open data', no: 'CLEARWAY', days: 'NEW YEAR\'S EVE', time: '3 <small>PM</small> <span class="to">–</span> 3 <small>AM</small>',
      tow: 'TOW AWAY', plate: 'Park until <em>Thu 3pm</em>' },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
