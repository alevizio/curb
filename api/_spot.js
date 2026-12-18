// Shared spot/rule sanitizers — the single source of truth for the exact shape the cron expects.
// Imported by BOTH api/save-subscription.js (web push) and api/save-ios-subscription.js (APNs), so
// the two transports can never silently diverge on what counts as a valid forever-watch rule.
//
// Files prefixed with "_" are helpers (not routed as functions) — import-only.
//
// Side-effect import: attaches the SF time core (normDay/nextSweep/…) to globalThis so we can
// validate an incoming recurrence rule with the EXACT guards the cron's nextSweep() uses.
import '../lib/sweep-core.js';
import { normLevel, normVoice } from '../lib/notify-core.js';
import { CITIES } from '../lib/cities.js';
const normDay = globalThis.normDay, toHours = globalThis.toHours;

// A window end as the rule stores it: a whole hour exactly as before ("8"), or a time with minutes ("9:30", the
// other cities' data, docs/multi-city/city-build.md). null when unreadable.
function canonTime(v) {
  const h = toHours(v);
  if (Number.isNaN(h) || h < 0 || h > 24) return null;
  const hr = Math.floor(h), mi = Math.round((h - hr) * 60);
  return mi ? hr + ':' + String(mi).padStart(2, '0') : String(hr);
}
// A rule on listed dates (cities that publish dates, not a weekday pattern): valid dates, deduplicated, in order. Room for
// a season of side-switching nights (Madison: 62 odd dates from November 15 to March 15; Milwaukee's year-round lists, sent
// from today on, 96 closings cover about six months, past a watch's 165-day age).
export const MAX_DATES = 96;
const listedDates = (v) => (Array.isArray(v) ? [...new Set(v.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d))).map(String))].sort().slice(0, MAX_DATES) : null);

// A recurring sweep rule the cron can recompute the next occurrence from (the "forever-watch").
// Validated with nextSweep's own guards (weekday must normalize, fromhour must parse) — anything
// off returns null and the sub degrades to a pure one-shot. latlng is NEVER accepted (privacy:
// precise coords stay client-only in localStorage). A side's weekday 'Holiday' row (its posted holiday
// schedule, sweeping on minor holidays only) is a rule like any other, stored as 'holiday'.
const LABEL = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'holiday']; // index = normDay (7 = Holiday)
export function sanitizeRule(rule) {
  if (!rule || typeof rule !== 'object') return null;
  const dates = listedDates(rule.dates);
  if (dates && !dates.length) return null;
  const dow = dates ? null : normDay(rule.weekday);
  if (!dates && (dow === null || !LABEL[dow])) return null;
  const from = canonTime(rule.fromhour);
  if (from === null) return null;
  const fromH = parseInt(from, 10);
  const to = canonTime(rule.tohour);
  const bit = (v) => (String(v) === '1' ? '1' : '0');
  const out = {
    // store a canonical label (never arbitrary client text); guard above ensures a valid index
    ...(dates ? { dates } : { weekday: LABEL[dow] }),
    fromhour: from,
    // an end of 0 or none: one hour after the start, as always
    tohour: to !== null && to !== '0' ? to : String(fromH + 1),
    week1: bit(rule.week1), week2: bit(rule.week2), week3: bit(rule.week3),
    week4: bit(rule.week4), week5: bit(rule.week5),
    holidays: bit(rule.holidays),
  };
  // a rule that runs on holidays anyway (1), a side-switching rule, applied only while the City enforces it (4; lib/city.js),
  // one closing both sides (8), a City crew sweep that the City's other holidays stop too (16), a no parking rule that is
  // not a sweep (32: its night push says "no parking"), one for cars without the zone's permit (256: Camden's "permit
  // holders only", Amsterdam's "vergunninghouders", Gent's residents' bays, in its pushes), or a loading zone's (1024: Perth's,
  // "loading zone" in its pushes); absent on every San Francisco and Boston rule
  const flags = Number(rule.flags) & (61 | 256 | 1024);
  if (flags) out.flags = flags;
  // A seasonal rule's months (Boston sweeps April to November): kept only when they leave some month out, so a
  // rule swept all year, every SF rule among them, stores exactly as before.
  const months = Array.isArray(rule.months) ? [...new Set(rule.months.map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b) : [];
  if (months.length && months.length < 12) out.months = months;
  // A season that starts or ends inside a month (Stockholm's 1 November to 15 May, lib/city.js): its first and last day,
  // "MM-DD/MM-DD", beside its months. Absent on every other rule, which stores exactly as before.
  const season = typeof rule.season === 'string' ? rule.season.trim() : '';
  if (out.months && /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(season)) out.season = season;
  // A per night rule's zone (Trois-Rivières's snow removal zones, the block's `z`: "A", or "AB" along a zone line): one to three
  // capital letters, none twice, so the alert server knows which closures are this street's (lib/city.js nightApplies)
  const zone = typeof rule.zone === 'string' ? rule.zone.trim() : '';
  if (/^[A-Z]{1,3}$/.test(zone) && new Set(zone).size === zone.length) out.zone = zone;
  return out;
}

// The cities a spot can name (lib/cities.js); no city is San Francisco, and an unknown one is refused rather than
// timed as SF.
const CITY_IDS = Object.keys(CITIES).filter((id) => id !== 'sf');
const cityField = (v) => (CITY_IDS.includes(v) ? { city: v } : {});
// A block id as its city writes it: San Francisco's and Boston's are digits (kept exactly as before); the other
// cities keep their own ids, which can carry letters and dashes (San Diego "SS-018818", Oakland "395510630-1").
const blockId = (v, city) => (city !== 'boston' && CITY_IDS.includes(city)
  ? String(v || '').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 40)
  : String(v || '').replace(/[^0-9]/g, '').slice(0, 12));
const unknownCity = (v) => v != null && v !== '' && !CITY_IDS.includes(v);
// The language of the page the watch was turned on from (owner pick 2026-12-08, "Build French alerts"): French when that page
// showed French (lib/i18n-fr.js), so its pushes are worded in French (lib/notify-core.js), Spanish when it showed Spanish
// (lib/i18n-es.js, Buenos Aires), Swedish when it showed Swedish (lib/i18n-sv.js, Stockholm), Dutch when it showed Dutch
// (lib/i18n-nl.js: Amsterdam, Den Haag, Gent), Italian when it showed Italian (lib/i18n-it.js: Florence), Portuguese when it showed
// Portuguese (lib/i18n-pt.js: Lisbon, in either dialect), Danish when it showed Danish (lib/i18n-da.js: Copenhagen), German when it
// showed German (lib/i18n-de.js: Basel), Czech when it showed Czech (lib/i18n-cs.js: Prague). Only 'fr', 'es', 'sv', 'nl', 'it', 'pt',
// 'da', 'de' and 'cs' are kept: anything else, and a save from the English page, leaves no field, so an English watch stores exactly
// as before.
const LANGS = ['fr', 'es', 'sv', 'nl', 'it', 'pt', 'da', 'de', 'cs'];
export const langField = (v) => (LANGS.includes(v) ? { lang: v } : {});
// Montréal's snow loading (owner pick 2026-12-10, "Preview map + alerts"; lib/snow-ui.js on /montreal?neige=1): the watched
// side's id as the City's Info-Neige writes it (COTE_RUE_ID = the block × 10 + 1 right | 2 left), so the sender can push its
// snow loading (lib/notify-core.js snowPlan). Kept only for a Montréal side whose id names the same block; a save from the
// public page leaves no field, so its watch stores exactly as before.
const snowField = (v, city, cnn) => {
  const n = Number(v);
  return city === 'montreal' && Number.isInteger(n) && n > 10 && n < 1e10 && (n % 10 === 1 || n % 10 === 2) && String(Math.floor(n / 10)) === String(cnn)
    ? { snow: n } : {};
};

// Every rule of the curb side: a quarter of SF sides are swept on several days (or on one weekday split
// across week bits), and a single `rule` alerted on only one of them. The cron re-arms to the EARLIEST
// next sweep across all of them, the side's holiday schedule (weekday 'Holiday', ~590 blocks) included.
// Invalid rows are dropped one by one, duplicates collapse, and the list is capped — 30 real sides have
// 12 distinct weekly rules, 13 with a holiday schedule.
export const MAX_RULES = 16;
export function sanitizeRules(rules) {
  if (!Array.isArray(rules)) return [];
  const out = [], seen = new Set();
  for (const r of rules) {
    const c = sanitizeRule(r);
    if (!c) continue;
    const k = JSON.stringify(c);
    if (seen.has(k)) continue;
    seen.add(k); out.push(c);
    if (out.length >= MAX_RULES) break;
  }
  return out;
}

// The curb side a Turn off names ({ off:true, cnn, sideKey, corridor, limits, blockside } from the iOS
// bridge, or the web DELETE's `spot`), clamped exactly like sanitizeSpot so it compares equal to the
// stored spot of that side. null when it names nothing: a page from before multi-watch, whose Turn off
// means every watch on the device.
export function sanitizeSide(spot) {
  if (!spot || typeof spot !== 'object') return null;
  const t = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const side = {
    cnn: blockId(spot.cnn, spot.city),
    sideKey: t(spot.sideKey, 8),
    corridor: t(spot.corridor, 120),
    limits: t(spot.limits, 120),
    blockside: t(spot.blockside, 60),
    ...cityField(spot.city),
  };
  return side.cnn || side.corridor || side.limits || side.blockside ? side : null;
}

// A parking timer (owner pick 2026-12-01, Option B of curb-research-2026-11-30/meter-timer.md; api/_store.js saveTimer): when
// it ends, what was picked (`mins`, a length from the sheet's chips plus any +30 min, or `paid`, "Paid until __:__", which the
// push words as the person's own time), and the curb side it is for, clamped like sanitizeSide. The end must be ahead and
// within a day. Nothing else from the client is kept: `exactISO` (a booked QStash message) is the server's alone.
export const TIMER_MAX_MS = 24 * 36e5;
export function sanitizeTimer(spot, now = Date.now()) {
  if (!spot || typeof spot !== 'object' || spot.kind !== 'timer' || unknownCity(spot.city)) return null;
  const end = Date.parse(spot.endsISO);
  if (!Number.isFinite(end) || end <= now || end > now + TIMER_MAX_MS) return null;
  const side = sanitizeSide(spot);
  if (!side) return null;
  const mins = Math.round(Number(spot.mins));
  return { kind: 'timer', endsISO: new Date(end).toISOString(),
    ...(spot.paid === true || spot.paid === 1 ? { paid: 1 } : mins > 0 && mins <= 1440 ? { mins } : {}), ...side, ...langField(spot.lang) };
}

// Coerce/clamp the untrusted spot into the exact shape the cron expects, or null if unusable.
export function sanitizeSpot(spot) {
  if (!spot || typeof spot !== 'object') return null;
  if (spot.kind === 'timer') return null;   // a timer never lands in a sweep watch's slot (sanitizeTimer, saveTimer)
  const t = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const ts = Date.parse(spot.nextSweepISO);
  if (!Number.isFinite(ts)) return null; // no valid sweep time => nothing for the cron to fire on
  if (unknownCity(spot.city)) return null;
  let lead = Number(spot.leadMinutes);
  if (!Number.isFinite(lead)) lead = 30;
  // Floor at 15 (the cron interval) so the lead window can never be narrower than a tick gap and get
  // skipped; cap at 60 so it stays well under the morning-of anchor (120 min) and that window survives.
  lead = Math.min(60, Math.max(15, Math.round(lead)));
  // optional night-before push: must parse and precede the sweep itself
  const ev = Date.parse(spot.eveningISO);
  const out = {
    corridor: t(spot.corridor, 120),
    limits: t(spot.limits, 120),
    blockside: t(spot.blockside, 60),
    nextSweepISO: new Date(ts).toISOString(),
    leadMinutes: lead,
    ...cityField(spot.city),
  };
  if (Number.isFinite(ev) && ev < ts) out.eveningISO = new Date(ev).toISOString();
  // morning-of anchor for the Intense level (set client-side / by recomputeSpot); must precede sweep.
  const mn = Date.parse(spot.morningISO);
  if (Number.isFinite(mn) && mn < ts) out.morningISO = new Date(mn).toISOString();
  // notification dials: intensity (cadence) + voice (tone), both coerced to a known value.
  out.level = normLevel(spot.level);
  out.voice = normVoice(spot.voice);
  Object.assign(out, langField(spot.lang));
  // optional ticket-time flex woven into copy (e.g. "9:11am") — accept ONLY a clean time string,
  // never arbitrary client text, so nothing odd can ever land in a push body.
  const tipRaw = String(spot.tip || '').trim().slice(0, 14);
  if (/^~?\d{1,2}:\d{2}\s?[ap]\.?m\.?$/i.test(tipRaw)) out.tip = tipRaw;
  // `rule` stays for back-compat (stored watches + cached pages send only it); `rules` wins when present.
  const rule = sanitizeRule(spot.rule);
  const rules = sanitizeRules(spot.rules);
  if (rule || rules.length) {
    out.rule = rule || rules[0];
    if (rules.length) out.rules = rules;
    out.cnn = blockId(spot.cnn, spot.city);
    out.sideKey = t(spot.sideKey, 8);
    Object.assign(out, snowField(spot.snow, spot.city, out.cnn));
  }
  return out;
}
