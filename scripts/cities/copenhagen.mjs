#!/usr/bin/env node
// Copenhagen (København, Denmark) for CURB, public since 2026-12-15 (research in docs/multi-city/copenhagen.md), CURB's first
// city in Danish (lib/i18n-da.js).
//
// What the Kommune publishes, and what this build reads (data.kk.dk, its WFS wfs-kbhkort.kk.dk; CC BY 4.0 on opendata.dk, with the
// Kommune's own terms: "Indeholder data fra data.kk.dk"):
//   1. Parkeringspladser (p_pladser, refreshed daily): every stretch of legal street parking, about 29,700, each a line on its side
//      of the street ("Lige husnr." / "Ulige husnr.") with its street (vejkode, vejnavn), its scheme (p_ordning: one of the four
//      paid zones, a 3 hour zone, a bay for disabled drivers, car sharing, electric cars, taxis, motorcycles, embassies, a private
//      scheme, or none) and a restriction (restriktionstype, restriktionstekst: the sign's hours as Danish signs write them).
//   2. Betalingszoner: the four paid zones (red, green, blue, yellow) with their prices an hour by day (8 to 18), evening (18 to
//      23) and night (23 to 8), the same as kk.dk's price table for 2026.
//   3. Beboerzoner and prikgader (Parkeringszoner information): the residents' licence zones, and the streets where a licence
//      doesn't park on weekdays 10 to 17.
//   4. Vejmidter: the Kommune's street centerlines, with the same street codes as the stretches, cut at every junction into blocks.
//
// The hours on a Danish sign (bekendtgørelse om færdselstavler; FDM): plain hours are weekdays, Monday to Friday; hours in
// brackets, "(8-17)", Saturdays; red hours Sundays and public holidays, which the data writes "(07-24 søndag)" or "[søndag: 7-19]".
// A sign with no hours holds at every hour. So a weekday or Saturday rule stops on a public holiday (holidayRule 'all'), and a
// rule in red hours holds on Sundays and on holidays (listed dates). The paid zones charge every day and every hour, holidays too
// (kk.dk: "Du skal betale for parkering alle ugens dage i byens fire betalingszoner").
//
// A side takes the rule of most of its stretches' kerb, quarter hour by quarter hour, for a car without a residents' licence
// (scripts/cities/dutch-curbs.mjs): paid in its zone (flag 128 | 1, the paid card's price a span from the night's rate to the
// day's), no parking at set hours (32: a no parking or no stopping sign, a bay reserved for commercial vehicles), never (a bay for
// disabled drivers, car sharing, electric cars, taxis: 1 | 32 at every hour), free (no scheme, no restriction), or time limited:
// a 3 hour zone (the scheme "3 timers restriktion": free with a parking disc on weekdays 8 to 19 or 22, residents' licence exempt;
// Den Hvide Kødby's 1 hour zone in it too), flag 512 in its hours, the card's entry naming its longest stay, the disc and the zone
// (5. below). A posted time limit outside the zones stays out, as before. A text the parser can't read is left out too, never
// guessed (report.json).
//
// Run: node scripts/cities/copenhagen.mjs [--refresh] [--as-of YYYY-MM-DD]   (inputs cached in private/cache/copenhagen/; the prices
// are that day's year's, PRICES below: default today)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ST, FLAG, SLOTS, windowSlots, weekRules, frame, inPolygon, bboxOf, covered, cover, MIN_COVER, blocksOf, placeBays, sideWeek,
  limitRules, limitAt, pricedRules, priceTable, sideLabel, easter, shiftDay, fetchText, r6, r1, tally, normName } from './dutch-curbs.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/copenhagen/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/copenhagen/';
const log = (...a) => console.error('[copenhagen]', ...a);

const WFS = 'https://wfs-kbhkort.kk.dk/k101/ows?service=WFS&version=1.0.0&request=GetFeature&outputFormat=json&SRSNAME=EPSG:4326&typeName=k101:';
export const LICENSE = 'CC BY 4.0 (Københavns Kommune)';
export const CREDIT = 'Indeholder data fra data.kk.dk';
export const SOURCES = {
  stretches: { name: 'Parkeringspladser (Københavns Kommune)', url: WFS + 'p_pladser', file: 'p_pladser.json', page: 'https://www.opendata.dk/city-of-copenhagen/parkeringspladser' },
  paid: { name: 'Betalingszoner: the paid zones and their prices (Københavns Kommune)', url: WFS + 'betalingszone', file: 'betalingszone.json', page: 'https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information' },
  licence: { name: 'Beboerzoner: the residents\' licence zones (Københavns Kommune)', url: WFS + 'beboerzone', file: 'beboerzone.json', page: 'https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information' },
  prik: { name: 'Prikgader: streets where a residents\' licence doesn\'t park on weekdays 10 to 17 (Københavns Kommune)', url: WFS + 'beboerlicens_gader', file: 'beboerlicens_gader.json', page: 'https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information' },
  timed: { name: 'Zoner med tidsrestriktion: the time limited zones and their residents\' licence zones (Københavns Kommune)', url: WFS + 'p_zoner_kbh', file: 'p_zoner_kbh.json', page: 'https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information' },
  streets: { name: 'Vejmidter: the Kommune\'s street centerlines (Københavns Kommune)', url: WFS + 'vejmidte_geodk_labels', file: 'vejmidter.json', page: 'https://www.opendata.dk/city-of-copenhagen/vejmidter' },
};
export const PAGES = {
  prices: 'https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/priser-og-parkeringszoner',
  timed: 'https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/priser-og-parkeringszoner/tidsbegraensede-parkeringszoner',
  licence: 'https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/her-maa-du-parkere-med-din-beboerlicens',
  fine: 'https://www.borger.dk/transport-trafik-rejser/biler-og-koerekort/biler/parkering',
  terms: 'https://admin.opendata.dk/dataset/314992c9-0b2d-4aa1-88d7-fdeb8664bfba/resource/c9b3b4f7-57e1-419c-9285-ad966e12eb20/download/vilkar-parkeringspladser.pdf',
  signs: 'https://fdm.dk/alt-om-biler/love-regler/parkering/saadan-laeser-du-et-p-skilt-andre-faerdselstavler',
  disc: 'https://fdm.dk/alt-om-biler/love-regler/parkering/stil-din-p-skive-rigtigt',
  removal: 'https://www.retsinformation.dk/eli/lta/2020/2142',
};

// ---------- the sign's hours: restriktionstekst ----------------------------------------------------------------------------

const WEEKDAYS = [1, 2, 3, 4, 5], SAT = [6], SUN = [0], WEEK = [0, 1, 2, 3, 4, 5, 6];
const DAYNAME = { mandag: 1, man: 1, tirsdag: 2, tirs: 2, onsdag: 3, ons: 3, torsdag: 4, tors: 4, fredag: 5, fre: 5, 'lørdag': 6, 'lør': 6, 'søndag': 0, 'søn': 0 };
const DAYS_RE = Object.keys(DAYNAME).sort((a, b) => b.length - a.length).join('|');
// a time as the signs and the data write it: "7", "07", "7.30", "7:30"
const TIME = '(\\d{1,2})(?:[.:](\\d{2}))?';
const RANGE = `${TIME}\\s*-\\s*${TIME}`;
const RANGES = `${RANGE}(?:\\s*,?\\s+${RANGE})*`;
const minutes = (h, m) => +h * 60 + +(m || 0);
// "7-9 15-18" → [{ from: 420, to: 540 }, { from: 900, to: 1080 }]; null on an hour that isn't one ("25-26")
function rangesOf(s) {
  const out = [];
  for (const m of s.matchAll(new RegExp(RANGE, 'g'))) {
    const from = minutes(m[1], m[2]), to = minutes(m[3], m[4]);
    if (+m[1] > 24 || +m[3] > 24 || (m[2] && +m[2] > 59) || (m[4] && +m[4] > 59) || from === to || from >= 1440) return null;
    out.push({ from, to });
  }
  return out;
}
// The words a stretch's restriction is made of, after the data's typos ("Standingsforbud", "St.-forbud", "miin.", "gulle"):
// the kind of restriction, and phrases that change nothing for a parked car (stopping to let people in or out, loading, buses
// and lorries exempt)
const TYPO = [[/standingsforbud|standsningsforforbud|standsningforbud|st\.-forbud/g, 'standsningsforbud'], [/\bp-fobud\b/g, 'p-forbud'], [/p-forbud(?=\d)/g, 'p-forbud '],
  [/\bmiin\./g, 'min.'], [/\b3 tomer\b/g, '3 timer'], [/erhverskøretøjer|erhvervskøretæjer/g, 'erhvervskøretøjer'], [/\bgulle\b/g, 'gule'], [/nummerpladser/g, 'nummerplader'],
  [/(?:^|\s)\d+ pladser,? /g, ' '], [/,\s*,/g, ','], [/\s+/g, ' ']];
const RESERVED_RE = /(?:reserveret (?:til )?erhvervskøretøjer på gule nummerplader|forbeholdt køreprøver)/;
// (an exemption for others changes nothing for a car without it: a residents' licence, a school bus, a delivery; an exemption
// followed by its own hours, "VB-licens undtaget 17-07", is a form the parser leaves out)
const BENIGN = [/,? ?(?:ud- og indstigning|ud- og afstigning) tilladt/, /,? ?af- og p(?:å|a|æ)l(?:æ|)sning tilladt/, /,? ?(?:skole)?bus undtaget/, /,? ?lastbiler undtaget/,
  /,? ?varelevering og bogbus undtaget/, /,? ?undtaget københavns sightseeing busser/, /,? ?[a-zæøå]{2}-licens undtaget(?=\s*(?:,|$))/,
  /,? ?(?:beboerlicens [a-zæøå]{2}|[a-zæøå]{2} beboerlicens) undtaget(?: for)?(?: tidsbegrænsningen)?(?=\s*(?:,|$))/];
const OTHERWISE_PAID = /[,.]? ?(?:øvrig|øvrige) tid p-betalingszone/;
const KIND_WORDS = [['standsningsforbud', 'nostop'], ['p-forbud', 'nopark'], ['parkeringsforbud', 'nopark'], ['tidsbegrænsning', 'limit']];
const TYPE_KIND = { 'Tidsbegrænsning': 'limit', 'Standsningsforbud': 'nostop', 'Parkeringsforbud': 'nopark', 'Erhvervspladser, nye': 'reserved',
  'Erhvervspladser, gamle': 'reserved', 'El-delebilspladser med pose': 'reserved', 'Forbeholdt busser': 'reserved', 'Forbeholdt turistbusser': 'reserved' };

/**
 * One clause of a sign ("Standsningsforbud 7-9 15-18", "1 time 9-18 (9-13)", "P-forbud mandag og torsdag 12-18", "15 min.") →
 * { kind, mins?, windows: [{ days, from, to }], holiday: [{ from, to }] (the red hours, which hold on holidays too) } or null.
 * `kind` is the clause's own word, else the stretch's type's.
 */
export function parseClause(text, typeKind) {
  let s = ` ${text.trim()} `, kind = null;
  for (const [w, k] of KIND_WORDS) if (s.includes(` ${w} `)) { kind = k; s = s.replace(` ${w} `, ' '); }
  if (RESERVED_RE.test(s)) { kind = 'reserved'; s = s.replace(RESERVED_RE, ' '); }
  // a time limit: "3 timer", "1 time", "15 min.", "30 min"
  let mins = 0;
  s = s.replace(/ (\d{1,2}) (timer|time|min\.?)(?= |,)/, (_, n, u) => { mins = /^tim/.test(u) ? +n * 60 : +n; return ' '; });
  if (mins && !kind) kind = 'limit';
  kind = kind || typeKind;
  if (!kind) return null;
  // red hours (Sundays and holidays): "(07-24 søndag)", "(søndag 7-18)", "[søndag: 7-19]", "(10-22[søndag])"
  let red = [];
  s = s.replace(new RegExp(`\\((${RANGES}) ?søndag\\)|\\(søndag (${RANGES})\\)|\\[søndag: ?(${RANGES})\\]|\\((${RANGES}) ?\\[søndag\\]\\)`), (m) => {
    const r = rangesOf(m.replace(/søndag/g, ''));
    if (!r) return m;
    red = r; return ' ';
  });
  // Saturday's hours, in brackets: "(8-17)", "(7-9 11.30-13)"
  let sat = [];
  s = s.replace(new RegExp(`\\((${RANGES})\\)`), (m) => { const r = rangesOf(m); if (!r) return m; sat = r; return ' '; });
  // the days: "mandag og torsdag", "tirsdag, onsdag og fredag", "mandag-tirsdag", "man-fre", "alle dage"
  let days = null;
  s = s.replace(new RegExp(`(?:^| )(${DAYS_RE})(?: ?- ?(${DAYS_RE}))?((?:(?:, | og )(?:${DAYS_RE}))*)(?= |$)`), (m, a, b, more) => {
    if (b) { const x = DAYNAME[a], y = DAYNAME[b], out = []; for (let d = x; ; d = (d + 1) % 7) { out.push(d); if (d === y) break; if (out.length > 7) break; } days = out; }
    else days = [DAYNAME[a], ...(more ? more.split(/, | og /).filter(Boolean).map((w) => DAYNAME[w]) : [])];
    return ' ';
  });
  if (/ alle dage /.test(s)) { days = WEEK; s = s.replace(' alle dage ', ' '); }
  // the weekday hours: "7-9 15-18", "7-9, 15-18", "8-22"
  let plain = [];
  s = s.replace(new RegExp(` (${RANGES})(?= |$)`), (m) => { const r = rangesOf(m); if (!r) return m; plain = r; return ' '; });
  if (s.replace(/[\s,.]/g, '') !== '') return null;   // a word the parser doesn't know: never guessed
  const windows = [];
  if (!plain.length && !sat.length && !red.length) {
    // no hours: the sign holds at every hour of its days (all week when it names none)
    for (const d of days || WEEK) windows.push({ days: [d], from: 0, to: 1440 });
    return { kind, mins, windows, holiday: days ? [] : [{ from: 0, to: 1440 }] };
  }
  for (const r of plain) windows.push({ days: days || WEEKDAYS, ...r });
  if (sat.length && days) return null;   // named days and Saturday's own hours: not a form the data uses
  for (const r of sat) windows.push({ days: SAT, ...r });
  for (const r of red) windows.push({ days: SUN, ...r });
  return { kind, mins, windows, holiday: red };
}

/**
 * A stretch's whole restriction → { ok: true, clauses, otherwisePaid } or { ok: false, why }. Clauses are split at a comma
 * before a kind word or a time limit ("Standsningsforbud 7-9 15-18, P-forbud 9-12"; "1 time 9-18, 3 timer 8-22").
 */
export function parseRestriction(type, text) {
  let s = ` ${String(text || '').toLowerCase()} `;
  for (const [re, w] of TYPO) s = s.replace(re, w);
  for (const re of BENIGN) s = s.replace(re, ' ');
  let otherwisePaid = false;
  if (OTHERWISE_PAID.test(s)) { otherwisePaid = true; s = s.replace(OTHERWISE_PAID, ' '); }
  s = s.trim();
  const typeKind = TYPE_KIND[type] || null;
  if (!s) return typeKind === 'reserved' ? { ok: true, clauses: [{ kind: 'reserved', mins: 0, windows: WEEK.map((d) => ({ days: [d], from: 0, to: 1440 })), holiday: [{ from: 0, to: 1440 }] }], otherwisePaid }
    : { ok: false, why: type ? `a ${type} with no text` : 'no restriction' };
  // "Tidsbegrænsning 3 timer 8-22" and "3 timer 8-19 3 timer 8-19" (a text written twice) read as one
  s = s.replace(/^(.+?)\1$/, '$1').replace(/(\d)\.(?=\d+ timer)/, '$1. ');
  const parts = s.split(new RegExp(`[,.] ?(?=(?:standsningsforbud|p-forbud|parkeringsforbud|tidsbegrænsning|\\d{1,2} (?:timer|time|min)))`));
  const clauses = [];
  for (const p of parts) {
    const c = parseClause(p, typeKind);
    if (!c) return { ok: false, why: 'words the parser doesn\'t read' };
    clauses.push(c);
  }
  return { ok: true, clauses, otherwisePaid };
}

// ---------- a stretch's week ---------------------------------------------------------------------------------------------

// What each scheme (p_ordning) is for a car without a residents' licence, a disabled card, a car share or an electric car:
// paid (a zone), time (the 3 hour zones: free with a parking disc on weekdays), free (no scheme), no (a bay reserved for others),
// other (a private scheme, whose rules the data doesn't give)
export const SCHEME = {
  'Rød betalingszone': 'paid', 'Grøn betalingszone': 'paid', 'Blå betalingszone': 'paid', 'Gul betalingszone': 'paid',
  '3 timers restriktion': 'time',
  'Handicap parkering': 'no', 'Besøgsplads': 'no',   // a bay for any car with a disabled parking card (the Kommune's "besøgsplads")
  'Delebil parkering med fast stamplads': 'no', 'El-delebilspladser': 'no', 'Elbil-plads med ladestandere': 'no', 'Elbil-plads uden ladestandere': 'no',
  'Motorcykel parkering': 'no', 'Taxiholdeplads': 'no', 'El-taxiholdeplads': 'no', 'Ambassade parkering': 'no', 'Turistbus plads': 'no',
  'Privat ordning, privat fællesvej': 'other', 'Besøgsplads, privat ordning, privat fællesvej': 'other', 'Handicap parkering, privat ordning, privat fællesvej': 'no',
  'Off. reguleret, privat grund': 'other', 'Privat ordning, diverse': 'other',
};
export const ZONE_OF = { 'Rød betalingszone': 'Rød', 'Grøn betalingszone': 'Grøn', 'Blå betalingszone': 'Blå', 'Gul betalingszone': 'Gul' };

// kk.dk's price table (PAGES.prices) by year: it names the next year's rates before the map layer carries them (read 29 December 2026,
// the layer still at 2026's). A year not typed here takes the layer's.
export const PRICES = {
  2027: { 'Rød': { day: 47, evening: 18, night: 6 }, 'Grøn': { day: 47, evening: 18, night: 6 }, 'Blå': { day: 27, evening: 18, night: 6 }, 'Gul': { day: 17, evening: 18, night: 6 } },
};

/** A paid zone's prices by the quarter hour, from its rates by day (8 to 18), evening (18 to 23) and night (23 to 8). */
export function zonePrices({ day, evening, night }) {
  const price = new Float32Array(SLOTS);
  for (let i = 0; i < SLOTS; i++) { const m = (i % 96) * 15; price[i] = m >= 480 && m < 1080 ? day : m >= 1080 && m < 1380 ? evening : night; }
  return price;
}
const NO_MAX = new Int16Array(SLOTS);
/** A 3 hour zone's own hours. A ban in one written with them is the zone's hours typed into the ban (3 stretches): Hessensgade's
 *  sign reads "6-18 (6-12)" where the data says "Standsningsforbud 8-22" (the Street View check), so those are left out. */
const ZONE_HOURS = '8-22';
/** A 3 hour zone's longest stay where its stretch's text gives only the hours ("8-22", 6,000 of them): three hours, kk.dk's "Op til
 *  tre-timers parkering på hverdage". */
export const ZONE_MAX = 180;

/**
 * A stretch's week for a car without a licence: { slots (Uint8Array of ST), use, why, zone?, price?, max?, lim?, red: [{ from, to }]
 * (no parking hours that also hold on holidays) }. `zones` maps a zone's name to its prices by the quarter hour; `inPaid` says
 * whether the stretch lies inside a paid zone (a stretch with no scheme inside one is left to the sign, not read as free). `lim`:
 * a 3 hour zone's longest stay in minutes, by the quarter hour, where it is time limited (the shorter where two limits meet: "1 time
 * 9-18, 3 timer 8-22"); a time limit outside the zones gets none, so its side stays out.
 */
export function stretchWeek(p, { zones, inPaid = false } = {}) {
  const scheme = p.p_ordning || '', use0 = scheme ? SCHEME[scheme] : 'free';
  const slots = new Uint8Array(SLOTS);
  if (!use0) return { slots: slots.fill(ST.OTHER), use: 'other', why: `scheme "${scheme}"` };
  if (use0 === 'other') return { slots: slots.fill(ST.OTHER), use: 'other', why: 'a private scheme' };
  if (use0 === 'free' && inPaid) return { slots: slots.fill(ST.OTHER), use: 'other', why: 'no scheme inside a paid zone' };
  const zone = ZONE_OF[scheme] || '';
  const base = use0 === 'paid' ? ST.PAID : use0 === 'no' ? ST.NO : ST.FREE;
  slots.fill(base);
  let max = NO_MAX;
  const type = p.restriktionstype || '', text = String(p.restriktionstekst || '').trim();
  const restricted = !!(type || text);
  const out = { use: use0, zone, price: zone ? zones[zone] : undefined };
  if (use0 === 'time' && !restricted) return { ...out, slots: slots.fill(ST.OTHER), use: 'other', why: 'a 3 hour zone with no hours' };
  if (use0 === 'time' && /forbud/i.test(type) && text === ZONE_HOURS) return { ...out, slots: slots.fill(ST.OTHER), use: 'other', why: 'a ban with its zone\'s hours', text };
  if (!restricted || use0 === 'no') return { ...out, slots, max, red: [] };   // a reserved bay is reserved, whatever else its sign says
  const r = parseRestriction(type, text);
  if (!r.ok) return { slots: slots.fill(ST.OTHER), use: 'other', why: `restriction not read: ${r.why}`, text };
  if (r.otherwisePaid && use0 !== 'paid') return { slots: slots.fill(ST.OTHER), use: 'other', why: 'paid otherwise, outside a paid zone', text };
  const red = [], lim = use0 === 'time' ? new Int16Array(SLOTS) : undefined;
  // a 3 hour zone's limit holds outside the hours of a ban its stretch's sign adds (the stretch's text names only the ban)
  const clauses = use0 === 'time' && !r.clauses.some((c) => c.kind === 'limit') ? [...parseRestriction('Tidsbegrænsning', ZONE_HOURS).clauses, ...r.clauses] : r.clauses;
  // time limits first, then the bans over them: a ban is stricter at the hours it holds
  for (const c of [...clauses].sort((a, b) => (a.kind === 'limit' ? 0 : 1) - (b.kind === 'limit' ? 0 : 1))) {
    for (const w of c.windows) for (const i of windowSlots(w)) {
      if (c.kind === 'limit') {
        if (slots[i] === ST.PAID) { if (max === NO_MAX) max = new Int16Array(SLOTS); max[i] = max[i] ? Math.min(max[i], c.mins) : c.mins; }
        else if (slots[i] === ST.FREE || slots[i] === ST.LIMITED) {
          slots[i] = ST.LIMITED;
          if (lim) { const m = c.mins || ZONE_MAX; lim[i] = lim[i] ? Math.min(lim[i], m) : m; }
        }
      } else slots[i] = ST.NO;
    }
    if (c.kind !== 'limit') red.push(...c.holiday);
  }
  return { ...out, slots, max, ...(lim ? { lim } : {}), red, text };
}

// ---------- the side's rules ---------------------------------------------------------------------------------------------

/** The most of a side's kerb that is in one of `states` at any quarter hour: a side drawn free or paid must be that along its
 *  kerb, so one where a 3 hour zone begins mid-block (Amagerbrogade at no. 225, the Street View check) is left out from MIXED,
 *  never drawn free where a parking disc is due. */
export const MIXED = 0.15;
export function mixedShare(stretches, states) {
  const total = stretches.reduce((s, x) => s + x.len, 0);
  if (!total) return 0;
  let worst = 0;
  for (let i = 0; i < SLOTS; i++) { let n = 0; for (const x of stretches) if (states.includes(x.slots[i])) n += x.len; if (n > worst) worst = n; }
  return worst / total;
}

/**
 * A side's CURB rules (dutch-curbs.mjs sideWeek's kind and week), with Denmark's holidays: paid runs hold every day, holidays too
 * (128 | 1); a no parking run Monday to Saturday stops on a holiday (32), a Sunday run holds on holidays too (32 | 1) and its
 * hours come back on each holiday as a rule on listed dates (`holidays`: the name of the file's `dates` list); a never side is
 * seven all-day rules that hold on holidays too (1 | 32); a free side has none.
 */
export function rulesOf({ kind, week }, { holidays = 'holidays', redOnHolidays = true } = {}) {
  if (kind === 'free') return [];
  if (kind === 'never') return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]);
  if (kind === 'paid') return weekRules(week, ST.PAID, FLAG.PAID | FLAG.NOT_SUSPENDED);
  const runs = weekRules(week, ST.NO, FLAG.NO_PARKING).map((r) => (r[0] === 0 ? [r[0], r[1], r[2], r[3], r[4], r[5] | FLAG.NOT_SUSPENDED] : r));
  if (redOnHolidays) for (const r of runs.filter((x) => x[0] === 0)) runs.push([-1, r[1], r[2], 0, 0, FLAG.NO_PARKING | FLAG.NOT_SUSPENDED, holidays]);
  return runs.sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
}

// The paid card's entry (segments.json `paid`, rule[7]): the rates an hour the rule's hours have, in kroner as English writes
// money, the sign first ("DKK 45"; a span where the rate varies, the night's to the day's), the longest stay when it holds the
// whole window, and the zone's words.
export const dkk = (v) => 'DKK ' + (Number.isInteger(v) ? String(v) : v.toFixed(2));
export function krEntry(rates, maxes, zone) {
  const r = [...new Set(rates)].filter((v) => v > 0).sort((a, b) => a - b), m = [...new Set(maxes)];
  if (!r.length) return null;
  return { rate: r.length === 1 ? dkk(r[0]) : [dkk(r[0]), dkk(r[r.length - 1])], ...(m.length === 1 && m[0] > 0 ? { max: m[0] } : {}), ...(zone ? { zone } : {}) };
}
export const sideKr = (stretches, zone) => (slots) => {
  const rates = [], maxes = [];
  for (const x of stretches) if (x.price) for (const i of slots) if (x.slots[i] === ST.PAID && x.price[i] > 0) { rates.push(Math.round(x.price[i] * 100) / 100); maxes.push(x.max ? x.max[i] : 0); }
  return krEntry(rates, maxes, zone);
};

// The paid card's zone line, in English and in Danish: the zone, its rates by day, evening and night, and the residents' licence
// that parks there without paying (and the prikgade hours it doesn't). → [english, danish]
const COLOR_EN = { 'Rød': 'Red', 'Grøn': 'Green', 'Blå': 'Blue', 'Gul': 'Yellow' };
export function zoneWords(zone, rates, licence, prik) {
  const en = [`${COLOR_EN[zone]} zone: DKK ${rates.day} 8 AM to 6 PM, DKK ${rates.evening} to 11 PM, DKK ${rates.night} at night`];
  const da = [`${zone} zone: ${rates.day} kr. kl. 8–18, ${rates.evening} kr. til 23, ${rates.night} kr. om natten`];
  if (licence) {
    en.push(`no charge with a residents' licence for ${licence.name} (${licence.code})${prik ? ', except weekdays 10 AM to 5 PM' : ''}`);
    da.push(`gratis med beboerlicens til ${licence.name} (${licence.code})${prik ? ', dog ikke hverdage kl. 10–17' : ''}`);
  }
  return [en.join(' · '), da.join(' · ')];
}
// A time limited side's zone line, in English and in Danish: its zone (the Kommune's "Zone med 3-timers restriktion Valby Syd",
// code VS) and the residents' licence that lifts the limit there (kk.dk: "en gratis beboerlicens, som fritager dem fra
// tidsbegrænsningen i licenszonen"). → [english, danish]
export const timedZoneWords = ({ code, name }) => [`Zone ${name} (${code}): no time limit with the zone's residents' licence`,
  `Zone ${name} (${code}): ingen tidsbegrænsning med zonens beboerlicens`];
// a time limited zone's outline (p_zoner_kbh, kategori "Zone med tidsrestriktion"; a former one, "Tidligere …", left out) → its code
// and name ("Zone med 3-timers restriktion Valby Syd" → "Valby Syd")
export const timedZone = (p) => (p.kategori === 'Zone med tidsrestriktion' ? { code: p.navn, name: String(p.beskrivelse || '').replace(/^Zone med \d+-time(?:rs|s)? restriktion /, '').trim() } : null);

// ---------- streets: the Kommune's centerlines, cut at every junction ------------------------------------------------------

// A street's rank, for the cross street named at a junction (the bigger road wins)
const RANK = { Gennemfartsrute: 7, Hovedrute: 6, Fordelingsrute: 5, 'Stor vej': 4, 'Mellem vej': 3, 'Lille vej': 2 };
const PATHS = new Set(['Mindre sti', 'Hovedsti']);
export const KK = '0101';   // Københavns Kommune's code

/**
 * The centerlines (one or a few lines a street, as the Kommune draws its map labels) → road segments from one junction to the
 * next, as dutch-curbs.mjs blocksOf reads them: a street is cut where another one meets or crosses it, and the cut points become
 * shared nodes (ends within 2.5 m are one). The label lines often stop 10 m short of the street they meet (2,476 of 15,222 ends,
 * most of the rest touching): an end within `reach` m of another street, its last stretch pointing at it, is drawn on to it.
 * Paths are left out: a footpath meeting a street makes no block. → [{ id, name, code, kom, coords, a, z, rank }]
 */
export function streetSegments(features, F, { tol = 1.5, reach = 10.6 } = {}) {
  const lines = [];
  for (const f of features) {
    const p = f.properties || {}, g = f.geometry;
    if (!g || PATHS.has(p.vejkategori) || !p.vejnavn || /^unavngiven$/i.test(p.vejnavn)) continue;
    const parts = g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
    parts.forEach((c0, k) => {
      const c = c0.filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
      if (c.length < 2) return;
      const xy = c.map(F.xy), cum = [0];
      for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
      if (cum[cum.length - 1] < 1) return;
      lines.push({ id: `${p.id}.${k}`, name: p.vejnavn.trim(), code: String(+p.vejkode), kom: p.kommunekode, rank: RANK[p.vejkategori] || 1, c, xy, cum, cuts: [] });
    });
  }
  // a grid of every segment, 50 m cells
  const CELL = 50, grid = new Map(), key = (i, j) => i + ',' + j;
  lines.forEach((L, li) => {
    for (let k = 1; k < L.xy.length; k++) {
      const [ax, ay] = L.xy[k - 1], [bx, by] = L.xy[k];
      for (let i = Math.floor((Math.min(ax, bx) - reach) / CELL); i <= Math.floor((Math.max(ax, bx) + reach) / CELL); i++)
        for (let j = Math.floor((Math.min(ay, by) - reach) / CELL); j <= Math.floor((Math.max(ay, by) + reach) / CELL); j++) {
          const kk = key(i, j); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push([li, k]);
        }
    }
  });
  const project = (L, k, [px, py]) => {
    const [ax, ay] = L.xy[k - 1], [bx, by] = L.xy[k], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const s = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    return { d: Math.hypot(px - ax - s * dx, py - ay - s * dy), t: L.cum[k - 1] + s * Math.sqrt(l2), xy: [ax + s * dx, ay + s * dy],
      ll: [L.c[k - 1][0] + s * (L.c[k][0] - L.c[k - 1][0]), L.c[k - 1][1] + s * (L.c[k][1] - L.c[k - 1][1])] };
  };
  const seen = new Set();
  for (const cell of grid.values()) {
    for (let x = 0; x < cell.length; x++) for (let y = x + 1; y < cell.length; y++) {
      const [li, k] = cell[x], [lj, m] = cell[y];
      if (li === lj) continue;
      const pk = li < lj ? `${li}:${k}|${lj}:${m}` : `${lj}:${m}|${li}:${k}`;
      if (seen.has(pk)) continue;
      seen.add(pk);
      const A = lines[li], B = lines[lj];
      // a crossing
      const [ax, ay] = A.xy[k - 1], [bx, by] = A.xy[k], [cx, cy] = B.xy[m - 1], [dx, dy] = B.xy[m];
      const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
      if (den) {
        const s = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
        if (s >= 0 && s <= 1 && u >= 0 && u <= 1) {
          const pt = [ax + s * (bx - ax), ay + s * (by - ay)];
          A.cuts.push({ t: A.cum[k - 1] + s * Math.hypot(bx - ax, by - ay), pt });
          B.cuts.push({ t: B.cum[m - 1] + u * Math.hypot(dx - cx, dy - cy), pt });
        }
      }
      // an end of one street on the other: touching it (a T junction), or stopping short of it with its last stretch pointing
      // at it (the label lines' 10 m), the nearest such street for each end
      for (const [P, Q, q] of [[A, B, m], [B, A, k]]) for (const e of [0, P.xy.length - 1]) {
        if ((e === 0 && (P === A ? k : m) !== 1) || (e > 0 && (P === A ? k : m) !== P.xy.length - 1)) continue;
        const hit = project(Q, q, P.xy[e]);
        if (hit.d <= tol) { Q.cuts.push({ t: hit.t }); P.cuts.push({ t: e ? P.cum[e] : 0 }); continue; }
        if (hit.d > reach) continue;
        const prev = P.xy[e === 0 ? 1 : e - 1], end = P.xy[e], ux = end[0] - prev[0], uy = end[1] - prev[1], ul = Math.hypot(ux, uy);
        if (!ul || (ux * (hit.xy[0] - end[0]) + uy * (hit.xy[1] - end[1])) / (ul * hit.d) < 0.7) continue;
        const ek = e === 0 ? 'ext0' : 'ext1';
        if (!P[ek] || hit.d < P[ek].d) P[ek] = { d: hit.d, Q, t: hit.t, ll: hit.ll };
      }
    }
  }
  for (const P of lines) for (const ek of ['ext0', 'ext1']) if (P[ek]) P[ek].Q.cuts.push({ t: P[ek].t });
  // cut each line at its points (closer than 2 m: one), then name every piece's ends by a shared node
  const pieces = [];
  for (const L of lines) {
    const len = L.cum[L.cum.length - 1];
    const ts = [...L.cuts.map((c) => c.t), 0, len].sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > 2);
    if (len - ts[ts.length - 1] > 0 && len - ts[ts.length - 1] <= 2) ts[ts.length - 1] = len; else if (ts[ts.length - 1] !== len) ts.push(len);
    for (let n = 1; n < ts.length; n++) {
      const a = ts[n - 1], b = ts[n];
      if (b - a < 0.5) continue;
      const coords = sub(L, a, b);
      // an end drawn on to the street it stops short of
      if (n === 1 && L.ext0) coords.unshift(L.ext0.ll);
      if (n === ts.length - 1 && L.ext1) coords.push(L.ext1.ll);
      pieces.push({ L, n, coords });
    }
  }
  // nodes: piece ends within 2.5 m are one node (a grid of 2.5 m cells and its neighbours)
  const ends = [], NODE = 2.5, ng = new Map();
  for (const pc of pieces) for (const end of [pc.coords[0], pc.coords[pc.coords.length - 1]]) ends.push(F.xy(end));
  const parent = ends.map((_, i) => i), find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  ends.forEach(([x, y], i) => {
    const gi = Math.floor(x / NODE), gj = Math.floor(y / NODE);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const o of ng.get(key(gi + di, gj + dj)) || []) {
      if (Math.hypot(ends[o][0] - x, ends[o][1] - y) <= NODE) parent[find(o)] = find(i);
    }
    const kk = key(gi, gj); if (!ng.has(kk)) ng.set(kk, []); ng.get(kk).push(i);
  });
  return pieces.map((pc, i) => ({ id: `${pc.L.id}.${pc.n}`, name: `${pc.L.name}\u0000${pc.L.kom}`, street: pc.L.name, code: pc.L.code, kom: pc.L.kom,
    coords: pc.coords, a: 'n' + find(2 * i), z: 'n' + find(2 * i + 1), rank: pc.L.rank }));
}
// the part of a line from `a` to `b` metres along it, as [lon, lat] points
function sub(L, a, b) {
  const at = (t) => {
    let k = 1; while (k < L.cum.length - 1 && L.cum[k] < t) k++;
    const f = (t - L.cum[k - 1]) / ((L.cum[k] - L.cum[k - 1]) || 1), p = L.c[k - 1], q = L.c[k];
    return [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
  };
  const out = [at(a)];
  for (let k = 0; k < L.cum.length; k++) if (L.cum[k] > a + 0.01 && L.cum[k] < b - 0.01) out.push(L.c[k]);
  out.push(at(b));
  return out;
}

/** A line's points every `step` m (a stretch's line, for its place along a block). */
export function densify(coords, F, step = 4) {
  const out = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = F.xy(coords[i - 1]), [bx, by] = F.xy(coords[i]), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([coords[i - 1][0] + ((coords[i][0] - coords[i - 1][0]) * k) / n, coords[i - 1][1] + ((coords[i][1] - coords[i - 1][1]) * k) / n]);
  }
  return out;
}

// ---------- holidays ---------------------------------------------------------------------------------------------------

/** Denmark's public holidays (helligdage) of a year, as kk.dk lists them for parking: Store bededag is one no more (since 2024);
 *  Grundlovsdag, 5 June, and 24 December are ordinary days on the signs. In English: lib/i18n-da.js names them in Danish. */
export function holidaysDK(y) {
  const E = easter(y);
  return { [`${y}-01-01`]: "New Year's Day", [shiftDay(E, -3)]: 'Maundy Thursday', [shiftDay(E, -2)]: 'Good Friday', [E]: 'Easter Sunday',
    [shiftDay(E, 1)]: 'Easter Monday', [shiftDay(E, 39)]: 'Ascension Day', [shiftDay(E, 49)]: 'Whit Sunday', [shiftDay(E, 50)]: 'Whit Monday',
    [`${y}-12-25`]: 'Christmas Day', [`${y}-12-26`]: 'Boxing Day' };
}

// ---------- the Kommune's facts and words --------------------------------------------------------------------------------

export const FINE = 'DKK 510';   // a parkeringsafgift, 2026 (borger.dk): DKK 1,020 in a disabled bay or before a driveway
export function cityJson({ bounds, fetched, holidays, neighborhoods = [], rates }) {
  const R = rates, read = fetched.read;
  return {
    id: 'copenhagen', name: 'Copenhagen', region: 'Denmark', tz: 'Europe/Copenhagen',
    center: [55.6786, 12.5737], zoom: 15, bounds,   // the centre by Nørreport: the red, green and blue zones meet
    languages: ['da', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    // Denmark's public holidays as kk.dk lists them for parking (no Store bededag since 2024; Grundlovsdag and 24 December are
    // ordinary days): a sign's weekday and Saturday hours stop on them, its red hours hold, and the paid zones charge
    holidays, holidaysSource: PAGES.prices, holidayRule: 'all',
    // the time limited kind (rule flag 512: city-page.mjs words it from here): its name, the readable pages' words for it
    limit: { name: 'Time limit', about: 'free parking with a time limit' },
    fine: FINE, tow: 'sometimes', fineSource: PAGES.fine,
    fineNote: 'A parking fine (parkeringsafgift) is DKK 510, DKK 1,020 in a disabled bay or in front of a driveway, DKK 2,040 for a vehicle over 3,500 kg (2026). The police, and the City after three fines for the same offence, can have a car removed',
    agency: 'Københavns Kommune, Parkering', scheduleUrl: PAGES.prices,
    kinds: true,
    currency: 'DKK',   // the JSON-LD's price currency (scripts/cities/city-page.mjs)
    sources: [
      { name: SOURCES.stretches.name, url: SOURCES.stretches.page, license: LICENSE, fetched: fetched.stretches },
      { name: SOURCES.paid.name, url: SOURCES.paid.page, license: LICENSE, fetched: fetched.paid },
      { name: SOURCES.licence.name, url: SOURCES.licence.page, license: LICENSE, fetched: fetched.licence },
      { name: SOURCES.prik.name, url: SOURCES.prik.page, license: LICENSE, fetched: fetched.prik },
      { name: SOURCES.timed.name, url: SOURCES.timed.page, license: LICENSE, fetched: fetched.timed },
      { name: SOURCES.streets.name, url: SOURCES.streets.page, license: LICENSE, fetched: fetched.streets },
      { name: 'Prices, paid hours and holidays: the City\'s parking pages (kk.dk)', url: PAGES.prices, license: 'City page', fetched: read },
      { name: 'The 3 hour zones: their hours, the parking disc and the residents\' licence (kk.dk)', url: PAGES.timed, license: 'City page', fetched: read },
      { name: 'Setting the parking disc: to the next quarter hour (FDM)', url: PAGES.disc, license: 'Motoring association page', fetched: read },
      { name: 'Parking fines: borger.dk', url: PAGES.fine, license: 'Official page', fetched: read },
    ],
    credit: 'Contains data from data.kk.dk (CC BY 4.0).',
    creditUrl: SOURCES.stretches.page,
    paidNote: 'Pay in a parking app, at the meter or on 33 66 18 18, even for a few minutes. The first hour of your first parking is free from Saturday 5 PM to Monday 8 AM and on public holidays',
    paidAfterpass: 'Not paying: a DKK 510 parking fine (parkeringsafgift).',
    // a time limited side's own line (city-page.mjs: under its facts)
    discAfterpass: 'In a 3 hour zone, on weekdays in its hours (8 AM to 7 PM or 10 PM, as its sign says), set the parking disc (P-skive) to the next quarter hour when you park: then it\'s free for up to 3 hours (1 hour, Monday to Saturday 8 AM to 5 PM, in Den Hvide Kødby). Weekends and public holidays have no limit. The zone\'s free residents\' licence lifts the limit. No disc, or staying longer: a DKK 510 parking fine.',
    words: {
      what: 'parking rules', tagline: 'the paid zones, 3 hour zones, no parking hours and reserved bays of every street',
      source: 'the City of Copenhagen\'s open data',
      rule: `Copenhagen's four paid zones charge every hour of every day: by day DKK ${R['Rød'].day} an hour in red and green, DKK ${R['Blå'].day} in blue and DKK ${R.Gul.day} in yellow, then DKK ${R['Rød'].evening} in the evening and DKK ${R['Rød'].night} at night. A residents' licence parks free in its own zone. Much of the rest is in 3 hour zones: free for up to 3 hours with a parking disc on weekdays.`,
      afterpass: 'No parking or stopping in the sign\'s hours, or a bay kept for others: a DKK 510 parking fine, DKK 1,020 in a disabled bay.',
      dataNotes: 'The stretches come from the City of Copenhagen\'s parking data, each a line on its side of the street; each was put on its block, and a side shows the rule of most of its kerb, hour by hour. Prices are the paid zones\'; the 3 hour zones show their longest stay. A time limit posted outside those zones isn\'t drawn yet. A street the map leaves blank is missing from the data, not free.',
      alerts: 'Alerts and calendar reminders run on Copenhagen time. They come before a side\'s no parking hours start. Paid, free and time limited sides have none; the parking timer can ping you before your time is up.',
      holidays: 'The paid zones charge on public holidays too, but the first hour of your first parking is free on them. A sign\'s weekday and Saturday hours don\'t apply on a holiday; its red hours do. The 3 hour zones have no limit on holidays. CURB\'s colors and alerts already know.',
    },
    // the share card (scripts/cities/og-city.mjs) in Danish: a paid zone, every hour of every day
    og: { h1: 'Ved hvor du<br>må parkere<br>i København', h1Size: 62, sub: 'Betalingszoner, parkeringsforbud og reserverede pladser, for hver side af gaden, med påmindelser.',
      from: 'med data fra Københavns Kommune', no: 'BETALINGS-<br>PARKERING', days: 'ALLE DAGE', time: '0 <span class="to">–</span> 24', tow: '',
      plate: 'Betaling <em>hele døgnet</em>' },
    words_da: {
      name: 'København',
      tagline: 'betalingszoner, 3-timers zoner, tider med parkeringsforbud og reserverede pladser i hver gade',   // the rule's words in the copy's description (city-page.mjs headPairs)
      rule: `Københavns fire betalingszoner koster penge hele døgnet, alle ugens dage: om dagen ${R['Rød'].day} kr. i timen i rød og grøn zone, ${R['Blå'].day} kr. i blå og ${R.Gul.day} kr. i gul, om aftenen ${R['Rød'].evening} kr. og om natten ${R['Rød'].night} kr. Med beboerlicens parkerer du gratis i din egen zone. Meget af resten er 3-timerszoner: gratis i op til 3 timer med P-skive på hverdage.`,
      afterpass: 'Parkerings- eller standsningsforbud i skiltets tidsrum, eller en plads forbeholdt andre: en parkeringsafgift på 510 kr., 1.020 kr. på en handicapplads.',
      credit: 'Indeholder data fra data.kk.dk (CC BY 4.0).',
      dataNotes: 'Strækningerne kommer fra Københavns Kommunes parkeringsdata, hver en linje på sin side af gaden; hver er lagt på sin vejstrækning, og en side viser reglen for det meste af kantstenen, time for time. Priserne er betalingszonernes; 3-timerszonerne viser deres længste parkeringstid. En tidsbegrænsning skiltet uden for de zoner er ikke tegnet endnu. En gade, kortet lader stå tom, mangler i data og er ikke gratis.',
      alerts: 'Påmindelser og kalenderpåmindelser følger dansk tid. De kommer, før en sides parkeringsforbud begynder. Betalingssider, gratis sider og sider med tidsbegrænsning får ingen; parkeringsuret kan give dig besked, før din tid er gået.',
      paidNote: 'Betal i en parkeringsapp, i automaten eller på 33 66 18 18, også for få minutter. Første time af din første parkering er gratis fra lørdag kl. 17 til mandag kl. 8 og på helligdage',
      paidAfterpass: 'Ingen betaling: en parkeringsafgift på 510 kr.',
      discAfterpass: 'I en 3-timerszone skal du på hverdage i zonens tider (kl. 8–19 eller 8–22, som skiltet viser) stille P-skiven frem til nærmeste kvarter, når du parkerer: så er det gratis i op til 3 timer (1 time, mandag–lørdag kl. 8–17, i Den Hvide Kødby). Weekender og helligdage er uden tidsbegrænsning. Zonens gratis beboerlicens fritager for tidsbegrænsningen. Uden P-skive, eller over tiden: en parkeringsafgift på 510 kr.',
      holidays: 'Betalingszonerne koster også penge på helligdage, men første time af din første parkering er gratis. Skiltets tider for hverdage og lørdage gælder ikke på en helligdag; de røde tider gør. 3-timerszonerne er uden tidsbegrænsning på helligdage. CURBs farver og påmindelser ved det allerede.',
      fineNote: 'En parkeringsafgift er på 510 kr., 1.020 kr. på en handicapplads eller foran en indkørsel, 2.040 kr. for et køretøj over 3.500 kg (2026). Politiet, og kommunen efter tre afgifter for samme overtrædelse, kan lade en bil fjerne',
      agency: 'Københavns Kommune, Parkering',
      source: 'Københavns Kommunes åbne data',
      // the readable pages' own phrases: the sources' names, in the order of `sources`
      pages: {
        [SOURCES.stretches.name]: 'Parkeringspladser (Københavns Kommune)',
        [SOURCES.paid.name]: 'Betalingszoner: zonerne og deres priser (Københavns Kommune)',
        [SOURCES.licence.name]: 'Beboerzoner: zonerne for beboerlicens (Københavns Kommune)',
        [SOURCES.prik.name]: 'Prikgader: gader, hvor en beboerlicens ikke gælder på hverdage kl. 10–17 (Københavns Kommune)',
        [SOURCES.timed.name]: 'Zoner med tidsrestriktion: zonerne og deres beboerlicens (Københavns Kommune)',
        [SOURCES.streets.name]: 'Vejmidter: kommunens vejmidter (Københavns Kommune)',
        'Prices, paid hours and holidays: the City\'s parking pages (kk.dk)': 'Priser, betalingstider og helligdage: kommunens sider om parkering (kk.dk)',
        'The 3 hour zones: their hours, the parking disc and the residents\' licence (kk.dk)': 'Tidsbegrænsede parkeringszoner: tiderne, P-skiven og beboerlicensen (kk.dk)',
        'Setting the parking disc: to the next quarter hour (FDM)': 'Stil din P-skive rigtigt: frem til nærmeste kvarter (FDM)',
        'Parking fines: borger.dk': 'Parkeringsafgifter: borger.dk',
        'Official page': 'Officiel side', 'City page': 'Kommunens side', 'Motoring association page': 'FDM\'s side',
      },
    },
  };
}

// ---------- build --------------------------------------------------------------------------------------------------

async function cached(name, url, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const t = await fetchText(url);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, t);
  return JSON.parse(t);
}
const mid = (c) => c[Math.floor(c.length / 2)];
const majority = (xs) => Object.entries(tally(xs.filter((x) => x != null && x !== ''), (x) => x)).sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0]))[0]?.[0] || '';

async function main() {
  const refresh = process.argv.includes('--refresh'), i = process.argv.indexOf('--as-of');
  const asOf = i > 0 ? process.argv[i + 1] : new Date().toISOString().slice(0, 10);
  const pp = await cached(SOURCES.stretches.file, SOURCES.stretches.url, refresh);
  if ((pp.features || []).length < 25000 || !('p_ordning' in pp.features[0].properties) || !('restriktionstekst' in pp.features[0].properties)) throw new Error('p_pladser: the dataset changed');
  const paidFc = await cached(SOURCES.paid.file, SOURCES.paid.url, refresh);
  const licFc = await cached(SOURCES.licence.file, SOURCES.licence.url, refresh);
  const prikFc = await cached(SOURCES.prik.file, SOURCES.prik.url, refresh);
  const timedFc = await cached(SOURCES.timed.file, SOURCES.timed.url, refresh);
  const vm = await cached(SOURCES.streets.file, SOURCES.streets.url, refresh);
  log(`${pp.features.length} stretches, ${paidFc.features.length} paid zone outlines, ${licFc.features.length} licence zone outlines, ${prikFc.features.length} prikgader, ${timedFc.features.length} zone outlines, ${vm.features.length} centerlines`);
  const F = frame(55.68, 12.57);

  // 1. the paid zones' prices, one set a zone (its outlines must agree)
  const rates = {};
  for (const f of paidFc.features) {
    const p = f.properties, r = { day: +p.ptakst_dag, evening: +p.ptakst_aften, night: +p.ptakst_nat };
    if (!ZONE_OF[p.zone_navn + ' betalingszone'] || !(r.day > 0 && r.evening > 0 && r.night > 0)) throw new Error(`betalingszone: ${JSON.stringify(p)}`);
    if (rates[p.zone_navn] && JSON.stringify(rates[p.zone_navn]) !== JSON.stringify(r)) throw new Error(`betalingszone: two prices for ${p.zone_navn}`);
    rates[p.zone_navn] = r;
  }
  for (const z of Object.values(ZONE_OF)) if (!rates[z]) throw new Error(`betalingszone: no ${z} zone`);
  Object.assign(rates, PRICES[asOf.slice(0, 4)]);
  const zones = Object.fromEntries(Object.entries(rates).map(([z, r]) => [z, zonePrices(r)]));
  const paidOutlines = paidFc.features.map((f) => ({ g: f.geometry, bb: bboxOf(f.geometry) }));
  const licOutlines = licFc.features.map((f) => ({ code: f.properties.zone_kode, name: f.properties.zone_navn, g: f.geometry, bb: bboxOf(f.geometry) }));
  const prikOutlines = prikFc.features.map((f) => ({ street: normName(f.properties.vejnavn), from: +f.properties.fra_tid, to: +f.properties.til_tid, g: f.geometry, bb: bboxOf(f.geometry) }));
  const timedOutlines = timedFc.features.map((f) => ({ zone: timedZone(f.properties), g: f.geometry })).filter((o) => o.zone && o.g).map((o) => ({ ...o, bb: bboxOf(o.g) }));
  if (timedOutlines.length < 15) throw new Error(`p_zoner_kbh: ${timedOutlines.length} time limited zones (the layer changed)`);
  const inside = (pt, o) => pt[0] >= o.bb[0] && pt[0] <= o.bb[2] && pt[1] >= o.bb[1] && pt[1] <= o.bb[3] && inPolygon(pt, o.g);

  // 2. the streets: the centerlines cut at their junctions, then joined into blocks (Copenhagen's own: Frederiksberg's and the
  //    neighbours' only name the cross streets at the border)
  const segs = streetSegments(vm.features, F), segOf = new Map(segs.map((x) => [x.id, x]));
  const blocks = blocksOf(segs).filter((b) => b.segs.every((id) => segOf.get(id).kom === KK)), byCode = new Map();
  for (const b of blocks) {
    b.len = F.lineLen(b.coords);
    b.street = segOf.get(b.segs[0]).street;
    b.ends = b.ends.map((e) => e.split('\u0000')[0]).map((e) => (e === b.street ? '' : e));
    for (const code of new Set(b.segs.map((s) => segOf.get(s).code))) { if (!byCode.has(code)) byCode.set(code, []); byCode.get(code).push(b); }
  }
  log(`${segs.length} street segments → ${blocks.length} Copenhagen blocks`);

  // 3. each stretch's week, then its block side (its own street's blocks, by the street code)
  const stretches = [], out0 = {}, notRead = [];
  const skipStretch = (why) => { out0[why] = (out0[why] || 0) + 1; };
  const today = new Date().toISOString().slice(0, 10);
  for (const f of pp.features) {
    const p = f.properties, parts = f.geometry ? (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]).filter((c) => c && c.length > 1) : [];
    if (!parts.length) { skipStretch('no line'); continue; }
    if (p.vejside !== 'Lige husnr.' && p.vejside !== 'Ulige husnr.') { skipStretch(p.vejside === 'Midt i gaden' ? 'in the middle of the street' : p.vejside ? 'a parking area' : 'no side'); continue; }
    const closed = p.p_status === 'midlertidigt nedlagt' && (!p.startdato_midlertidigt_nedlagt || p.startdato_midlertidigt_nedlagt.slice(0, 10) <= today) && (!p.slutdato_midlertidigt_nedlagt || p.slutdato_midlertidigt_nedlagt.slice(0, 10) >= today);
    if (closed) { skipStretch('closed for now'); continue; }
    const at = mid(parts[0]);
    const inPaid = paidOutlines.some((o) => inside(at, o));
    const w = p.restriktionstype === 'El-delebilspladser med pose'
      ? { slots: new Uint8Array(SLOTS).fill(ST.OTHER), use: 'other', why: 'a car share bay whose sign is still bagged' }
      : stretchWeek(p, { zones, inPaid });
    if (w.why && /^restriction not read/.test(w.why)) notRead.push({ type: p.restriktionstype || '', text: w.text || '' });
    const lic = w.zone ? licOutlines.find((o) => inside(at, o)) : null;
    const prik = lic ? prikOutlines.some((o) => o.street === normName(p.vejnavn) && inside(at, o)) : false;
    // a 3 hour zone's stretch: the zone it lies in, for its residents' licence on the card
    const tz = w.lim ? (timedOutlines.find((o) => inside(at, o)) || {}).zone : null;
    for (const c of parts) stretches.push({ points: densify(c, F), slots: w.slots, use: w.use, why: w.why || '', zone: w.zone || '', price: w.price, max: w.max, lim: w.lim,
      tzone: tz ? `${tz.code}|${tz.name}` : '', code: String(+p.vejkode), name: p.vejnavn, odd: p.vejside === 'Ulige husnr.', hood: p.bydel || '', spaces: +p.antal_pladser || 0,
      lic: lic ? lic.code : '', licName: lic ? lic.name : '', prik, text: String(p.restriktionstekst || '').trim(), type: p.restriktionstype || '', scheme: p.p_ordning || '' });
  }
  const { sides, out: noBlock } = placeBays(stretches, (s) => byCode.get(s.code) || [], F, { maxD: 25 });
  log(`${stretches.length} stretches placed on ${sides.size} sides; no block ${noBlock.length}; not used`, out0);

  // 4. each side's rule; a paid side's card: its zone's prices, a span from the night's rate to the day's, and its licence; a time
  //    limited side's: its longest stay, the parking disc and its zone
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const kept = new Map(), skipped = [], lens = { paid: 0, limit: 0, never: 0, timed: 0, free: 0 }, paidFacts = [], limitFacts = [], prices = priceTable(), zoneDa = {};
  for (const [key, bs] of sides) {
    const [id, lr] = key.split('|'), b = blockById.get(id), cv = cover(covered(bs.map((x) => [x.t0, x.t1]), b.len), b.len);
    let r = cv < MIN_COVER ? { skip: `stretches cover under ${MIN_COVER * 100}% of its kerb` } : sideWeek(bs, { limited: true });
    // a time limited side: a 3 hour zone's longest stay at every limited quarter hour (a posted limit outside the zones has none in
    // the data, so its side stays out), and no private scheme on 15% of its kerb (its rules unknown)
    if (!r.skip && r.kind === 'limit') {
      if (r.week.some((s, i) => s === ST.LIMITED && !limitAt(bs, i))) r = { skip: 'a time limit outside the 3 hour zones' };
      else if (mixedShare(bs, [ST.OTHER]) >= MIXED) r = { skip: 'part of it a private scheme' };
    } else if (!r.skip && mixedShare(bs, r.kind === 'free' ? [ST.LIMITED, ST.OTHER] : [ST.LIMITED]) >= MIXED) r = { skip: r.kind === 'free' ? 'part of it a time limit or a private scheme' : 'part of it a time limit' };
    if (r.skip) { skipped.push({ c: id, side: lr, s: b.street, why: r.skip, cover: r1(cv * 100), hood: majority(bs.map((x) => x.hood)), uses: Object.keys(tally(bs, (x) => x.why || x.scheme || x.use)) }); continue; }
    let rules;
    if (r.kind === 'limit') {
      // its zone, where most of its time limited kerb lies (the card's line and the zone's residents' licence)
      const tz = majority(bs.map((x) => x.tzone)), [code, name] = tz.split('|');
      const [en, da] = tz ? timedZoneWords({ code, name }) : [];
      if (en) zoneDa[en] = da;
      rules = limitRules(r.week, (i) => limitAt(bs, i), (max) => ({ max, disc: true, ...(en ? { zone: en } : {}) }), prices);
      limitFacts.push({ c: id, side: lr, zone: code || '', max: [...new Set(rules.map((x) => prices.paid[x[7]].max))].join(',') });
    } else rules = rulesOf(r);
    if (r.kind === 'paid') {
      const paid = bs.filter((x) => x.zone), zone = majority(paid.map((x) => x.zone)), code = majority(paid.map((x) => x.lic));
      const lic = code ? { code, name: paid.find((x) => x.lic === code).licName } : null, prik = paid.filter((x) => x.prik).length * 2 > paid.length;
      const [en, da] = zoneWords(zone, rates[zone], lic, prik);
      zoneDa[en] = da;
      rules = pricedRules(rules, sideKr(bs, en), prices);
      paidFacts.push({ c: id, side: lr, zone, lic: code, prik });
    }
    lens[r.kind] += Math.min(bs.reduce((s, x) => s + x.len, 0), b.len);
    if (!kept.has(id)) kept.set(id, { b, sides: {} });
    kept.get(id).sides[lr] = { rules, kind: r.kind, odd: bs.filter((x) => x.odd).length * 2 > bs.length, hood: majority(bs.map((x) => x.hood)),
      top: majority(bs.map((x) => x.scheme || (x.type ? x.type : 'no scheme'))) };
  }

  // 5. blocks: the odd side (the house numbers the stretches give), the side labels the Kommune's data uses, the bydel
  const out = [], kinds = { paid: 0, limit: 0, never: 0, timed: 0, free: 0 }, mainUse = {};
  let ruleCount = 0;
  for (const [id, { b, sides: sd }] of kept) {
    const lrs = ['L', 'R'].filter((lr) => sd[lr]);
    const oddLr = lrs.find((lr) => sd[lr].odd), evenLr = lrs.find((lr) => !sd[lr].odd);
    const o = oddLr ? oddLr : evenLr ? (evenLr === 'L' ? 'R' : 'L') : null;
    const sameParity = lrs.length === 2 && sd.L.odd === sd.R.odd;   // both sides odd (or even): the compass names them
    const d = lrs.map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length;
      const uses = (mainUse[sd[lr].kind] ||= {}); uses[sd[lr].top] = (uses[sd[lr].top] || 0) + 1;
      return [lr, sd[lr].odd ? 'Odd side' : 'Even side', sd[lr].rules]; });
    if (sameParity) d.forEach((x) => { x[1] = sideLabel(b.coords, x[0], F); });
    const h = majority(lrs.map((lr) => sd[lr].hood));
    // (the id's numbers joined by dashes: one ending in ".N" is a piece of a block, which the readable pages join: wholeBlocks)
    out.push({ c: 'k' + b.id.replace(/\./g, '-'), s: b.street, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), ...(o && !sameParity ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${out.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 6. write
  const holidays = Object.fromEntries(Object.entries({ ...holidaysDK(2026), ...holidaysDK(2027) }).sort());
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, asOf, preview: true, sources: [SOURCES.stretches.page, SOURCES.paid.page, SOURCES.streets.page, PAGES.prices],
      license: `Parking stretches, zones and street centerlines: Københavns Kommune, ${LICENSE}; "${CREDIT}." This file is derived from them.`,
      format: 'CURB city segments (docs/multi-city/city-build.md): c = "k" + the block\'s first street piece (the Kommune\'s centerline id, its part and piece, joined by dashes); paid sides (flag 129: paid every hour, holidays too; the paid card\'s price at rule[7]), time limited sides (flag 512 in a 3 hour zone\'s hours, weekdays: free with a parking disc up to the longest stay of the entry at rule[7]), no parking hours (32; a Sunday\'s red hours 33, and again on each holiday from `dates.holidays`), never sides (1 | 32, all week), free sides with no rules; a side not listed is not in the data' },
    dates: { holidays: Object.keys(holidays) },
    paid: prices.paid,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const hoods = [...new Set(out.map((x) => x.h).filter(Boolean))].sort();
  const neighborhoods = hoods.map((name) => {
    const pts = out.filter((x) => x.h === name).flatMap((x) => x.g);
    if (pts.length < 20) return null;
    const s = (k) => pts.map((q) => q[k]).sort((a, c) => a - c), at = (v, q) => v[Math.floor(q * (v.length - 1))], lo = s(0), la = s(1);
    return { name, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  }).filter(Boolean);
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays, neighborhoods, rates,
    fetched: { stretches: fetched(SOURCES.stretches.file), paid: fetched(SOURCES.paid.file), licence: fetched(SOURCES.licence.file), prik: fetched(SOURCES.prik.file),
      timed: fetched(SOURCES.timed.file), streets: fetched(SOURCES.streets.file), read: '2026-12-15' } });
  city.words_da.zones = Object.fromEntries(Object.entries(zoneDa).sort());
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const restricted = pp.features.filter((f) => f.properties.restriktionstype || String(f.properties.restriktionstekst || '').trim());
  const bagged = restricted.filter((f) => f.properties.restriktionstype === 'El-delebilspladser med pose').length;
  const report = {
    generated, preview: true,
    in: { stretches: pp.features.length, spaces: pp.features.reduce((s, f) => s + (+f.properties.antal_pladser || 0), 0),
      schemes: tally(pp.features, (x) => x.properties.p_ordning || '(none)'), sides: tally(pp.features, (x) => x.properties.vejside || '(none)'),
      restrictionTypes: tally(pp.features, (x) => x.properties.restriktionstype || '(none)'), centerlines: vm.features.length, streetSegments: segs.length, blocks: blocks.length },
    rates: { zones: rates, source: PAGES.prices, note: 'kk.dk, Priser 2027: red and green DKK 47 an hour by day (8 to 18), blue 27, yellow 17; every zone DKK 18 in the evening (18 to 23) and DKK 6 at night (23 to 8). Priser 2026: red and green 45, blue 26.' },
    hoursText: { meaning: 'Danish signs: plain hours Monday to Friday, hours in brackets Saturdays, red hours (the data\'s "søndag") Sundays and public holidays; a sign with no hours holds at every hour.',
      restricted: restricted.length, read: restricted.length - notRead.length - bagged, notRead: notRead.length, bagged,
      notReadTexts: Object.entries(tally(notRead, (x) => `${x.type} | ${x.text}`)).sort((p, q) => q[1] - p[1]).map(([t, n]) => `${n} × ${t}`) },
    meaning: 'A stretch for a car without a residents\' licence, a disabled card, a car share or an electric car: a paid zone paid every hour (its time limits, where the sign gives one, the card\'s longest stay); a 3 hour zone free with a time limit with a parking disc in its hours, weekdays (its stretch\'s text, "8-22", the hours; three hours unless the text gives another limit: Den Hvide Kødby\'s "1 time 8-17 (8-17)"), free otherwise; no scheme free; a bay for disabled drivers (and the Kommune\'s "besøgsplads", for any disabled card), car sharing, electric cars, motorcycles, taxis, embassies or coaches no parking at any hour; a private scheme unknown (not drawn). The restriction\'s hours over that: no parking, no stopping and commercial vehicles only are no parking in their hours; a time limit is the paid card\'s longest stay in a paid zone, the 3 hour zone\'s own limit in one (the shorter where two meet), and a time limit the data gives no stay for (not drawn) elsewhere.',
    placement: { method: 'Each stretch (a point every 4 m along its line) on the block of its own street (the Kommune\'s centerlines with the same street code) nearest to it within 25 m, along it (not past its ends); its side is where most of its points lie.',
      used: stretches.length, notUsed: out0, noBlock: noBlock.length, noBlockExamples: noBlock.slice(0, 10).map((x) => `${x.name} (${x.code}) ${x.scheme}`) },
    sides: { placed: sides.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedByHood: Object.fromEntries(Object.entries(tally(skipped, (x) => x.hood || '(none)')).sort()),
      drawnByHood: Object.fromEntries(Object.entries(tally(out.flatMap((x) => x.d.map(() => x.h || '(none)')), (h) => h)).sort()),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 8)
        .map((x) => `${x.s} (${x.c} ${x.side}, ${x.cover}% of its kerb): ${x.uses.join(', ')}`)])),
      coverRule: `A side is drawn when its stretches cover ${MIN_COVER * 100}% or more of its kerb (the block less 10 m at each end)` },
    out: { blocks: out.length, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount, byKind: kinds,
      km: Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, km(v)])), mainUse, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    paidFacts: { sides: paidFacts.length, zones: tally(paidFacts, (x) => x.zone), licences: tally(paidFacts, (x) => x.lic || '(none)'), prikgader: paidFacts.filter((x) => x.prik).length,
      entries: prices.paid, examples: paidFacts.slice(0, 8) },
    limitFacts: { sides: limitFacts.length, zones: tally(limitFacts, (x) => x.zone || '(none)'), longestStays: tally(limitFacts, (x) => x.max), examples: limitFacts.slice(0, 8) },
    holidays: { kept: holidays, rule: 'Denmark\'s public holidays as kk.dk lists them (no Store bededag since 2024; Grundlovsdag and 24 December are ordinary days): a sign\'s weekday and Saturday hours stop on them (holidayRule all), the 3 hour zones\' too ("Weekender og helligdage er undtaget af 3-timers tidsbegrænsningen"), its red hours hold on them (flag 1, and as rules on the holidays\' dates); the paid zones charge on them (flag 1), the first hour free.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/copenhagen/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
