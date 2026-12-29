#!/usr/bin/env node
// The street-by-street pages of the public city maps (scripts/cities/public.mjs; Boston is built by hand), GENERATED (never
// hand-edit them):
//   <id>/n/index.html   (/<id>/n)         the city's neighborhoods, each with its blocks and streets counted; a city whose
//                                          data places no block in a neighborhood gets every street here instead
//   <id>/n/<slug>.html  (/<id>/n/<slug>)  one neighborhood: every street with a rule, block by block (its cross streets and
//                                          house numbers), each side's days and hours in plain words, the fine, the map framed
//                                          on it (/<id>?bbox=, as the welcome card's links), nearby neighborhoods, the city's
//                                          own words on the rule, and the way back to the map and its about page
//   <id>/n/other-streets.html             the blocks no neighborhood holds, or one with fewer than MIN_BLOCKS of them
//   sitemap-cities.xml                    every page above, dated by its city's data (scripts/lastmod.mjs cityDataDate)
// and their rewrites in vercel.json. A page over MAX_BYTES splits by street initial: <slug> holds the first streets, then
// <slug>-d-k and so on, each linking the others. The build deletes the pages it no longer writes.
//
// The words come from the data only: each rule of data/<id>/segments.json (docs/multi-city/city-build.md) is read as its
// day, weeks of the month, hours, season (lib/city.js hoursText, seasonText), its listed dates, or, for a long list (a
// side-switching winter rule), the dates' odd or even pattern and their span; towing and holidays are marked only where a
// city's rules differ on them; the city's own sentences (city.json words.rule, words.afterpass) say the rest.
//
// Neighborhoods are each block's `h` from its city's build, credited to the source its city.json names. Los Angeles's data
// names none: its blocks take the community holding the middle of their line, from data/hoods/los-angeles.geojson
// (scripts/cities/hood-bounds.mjs): the County of Los Angeles eGIS "Cities and Communities (Statistical Areas)", under the
// LA County eGIS Terms of Use (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use). Its pages credit it.
//
// Run after city-pages.mjs: node scripts/cities/city-hoods.mjs
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import '../../lib/sweep-core.js';
import '../../lib/city.js';
import { PUBLIC, ruleTerm, jsonLd, wholeBlocks } from './public.mjs';
import { page, TOW, portalOf, day, britishOf } from './city-pages.mjs';
import { cityDataDate } from '../lastmod.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const readJSON = (f) => JSON.parse(fs.readFileSync(ROOT + f, 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => Number(n).toLocaleString('en-US');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const andList = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
const { hoursText, clockText, toHours, makeCity } = globalThis;
const { seasonText, midpoint } = makeCity({ id: 'hoods', tz: 'UTC' });   // the city map's own words for seasons

export const GENERATOR = 'scripts/cities/city-hoods.mjs';
export const MIN_BLOCKS = 5;        // a neighborhood with fewer blocks joins "Other streets" instead of a page of its own
export const MAX_BYTES = 300000;    // a page past this splits by street initial
const PART_BYTES = 200000;          // the street list a split part aims for
const LISTED = 24;                  // a rule on up to this many dates lists them; a longer list is told by its pattern

// (Danish æ and ø spelled out as Danish addresses do, "Østerbro" → "oesterbro": the accents' rule would drop them, "sterbro"; and
// German ß as "ss", "Landstraße" → "landstrasse", where it would cut the word, "landstra-e")
export const slugOf = (s) => String(s).toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/ß/g, 'ss').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- streets: sorted as people look them up ("N Clark St" under C, "rue de la Commune" under C) ------------------------------
const LEAD = /^(?:(?:N|S|E|W|NE|NW|SE|SW)\s+|(?:rue|avenue|boulevard|place|chemin|terrasse|croissant|mont[ée]e|c[ôo]te|all[ée]e|impasse|square|promenade|carr[ée]|cours|passage|ruelle|rang|voie|route)\s+(?:de la\s+|de l'|du\s+|des\s+|de\s+|d')?)(?=\S)/i;
const keyOf = (street) => street.replace(LEAD, '').normalize('NFKD').replace(/[̀-ͯ]/g, '');
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const initialOf = (key) => (/^\d/.test(key) ? '1' : key.charAt(0).toUpperCase());
const prefixOf = (key, n) => key.charAt(0).toUpperCase() + key.slice(1, n).toLowerCase();
const common = (a, b) => { let i = 0; while (i < a.length && a[i].toLowerCase() === (b[i] || '').toLowerCase()) i++; return i; };

// ---- a rule in plain words -------------------------------------------------------------------------------------------------
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULLDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ORD = ['1st', '2nd', '3rd', '4th', '5th'];
const monFirst = (d) => (d + 6) % 7;
const md = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const hours = (from, to) => (toHours(from) === 0 && toHours(to) === 24 ? 'all day' : hoursText(from, to));
const monthsOf = (mask) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((m) => mask & (1 << (m - 1)));
// "Mon to Fri", "Mon and Thu", "Every day"
function daysText(dows) {
  if (dows.length === 7) return 'Every day';
  const ds = [...dows].sort((a, b) => monFirst(a) - monFirst(b)), out = [];
  for (let i = 0; i < ds.length;) {
    let j = i;
    while (j + 1 < ds.length && monFirst(ds[j + 1]) === monFirst(ds[j]) + 1) j++;
    if (j - i >= 2) out.push(`${DAY[ds[i]]} to ${DAY[ds[j]]}`); else for (let k = i; k <= j; k++) out.push(DAY[ds[k]]);
    i = j + 1;
  }
  return andList(out);
}
// listed dates: "Apr 21 and 22, May 28 and 29, 2026"
function datesText(dates) {
  const byYear = new Map();
  for (const iso of dates) {
    const y = iso.slice(0, 4), m = iso.slice(5, 7), months = byYear.get(y) || byYear.set(y, new Map()).get(y);
    (months.get(m) || months.set(m, []).get(m)).push(+iso.slice(8, 10));
  }
  return andList([...byYear].map(([y, months]) => `${[...months].map(([m, ds]) => `${MON[+m - 1]} ${andList(ds.map(String))}`).join(', ')}, ${y}`));
}
// one day of the month, month after month (Malmö's miljöparkering, "Gäller den 24:e varje månad"): that day, else null; a month without it
// (the 30th in February) is skipped
function monthDay(dates) {
  const day = +dates[0].slice(8, 10);
  if (dates.length < 3) return null;
  for (let i = 1; i < dates.length; i++) {
    const gap = (+dates[i].slice(0, 4) - +dates[i - 1].slice(0, 4)) * 12 + +dates[i].slice(5, 7) - +dates[i - 1].slice(5, 7);
    if (+dates[i].slice(8, 10) !== day || !(gap === 1 || (gap === 2 && day > 28))) return null;
  }
  return day;
}
const nth = (d) => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th');
// the span of a long list, split where it pauses for over two weeks: "Dec 1, 2026 to Feb 28, 2027"
function spansText(dates) {
  const spans = [];
  for (const iso of dates) {
    const last = spans[spans.length - 1];
    if (last && Date.parse(iso) - Date.parse(last[1]) <= 14 * 864e5) last[1] = iso; else spans.push([iso, iso]);
  }
  return andList(spans.map(([a, b]) => (a === b ? `${md(a)}, ${a.slice(0, 4)}` : a.slice(0, 4) === b.slice(0, 4)
    ? `${md(a)} to ${md(b)}, ${a.slice(0, 4)}` : `${md(a)}, ${a.slice(0, 4)} to ${md(b)}, ${b.slice(0, 4)}`)));
}

/** One side's rules (segments.json rule arrays, named lists already expanded) in plain words, joined by "; ". */
export function sideText(rules, ctx) {
  const weekly = new Map(), monthly = new Map(), dated = new Map();
  // (rule[8]: a season's days, "11-01/05-15", when it starts or ends inside a month: Stockholm)
  for (const [dow, from, to, weeks, months, flags, dates, , days] of rules) {
    if (dow >= 0) {
      const k = [from, to, weeks || 31, months || 0, flags || 0, days || ''].join('|');
      const g = weekly.get(k) || weekly.set(k, { from, to, weeks: weeks || 31, months: months || 0, flags: flags || 0, days: days || null, dows: [] }).get(k);
      if (!g.dows.includes(dow)) g.dows.push(dow);
    } else if (Array.isArray(dates) && dates.length) {
      const day = !(flags & (4 | 8)) && monthDay(dates);
      if (day) { const k = [from, to, flags || 0].join('|'); (monthly.get(k) || monthly.set(k, { from, to, flags: flags || 0, days: new Set() }).get(k)).days.add(day); continue; }
      const k = [from, to, flags || 0, dates.length > LISTED].join('|');
      const g = dated.get(k) || dated.set(k, { from, to, flags: flags || 0, dates: new Set() }).get(k);
      for (const d of dates) g.dates.add(d);
    }
  }
  const marks = (flags) => (ctx.markHol && flags & 1 ? ', also on holidays' : '') + (ctx.markTow && flags & 2 ? ', tow-away' : '');
  const out = [];
  for (const g of [...weekly.values()].sort((a, b) => Math.min(...a.dows.map(monFirst)) - Math.min(...b.dows.map(monFirst)) || toHours(a.from) - toHours(b.from))) {
    const wk = g.weeks !== 31 ? andList(ORD.filter((_, i) => g.weeks & (1 << i))) : '';
    const one = g.dows.length === 1;
    let t = `${wk && one ? `${wk} ${DAY[g.dows[0]]}` : daysText(g.dows)} ${hours(g.from, g.to)}${wk && !one ? `, ${wk} weeks` : ''}`;
    const season = g.months ? seasonText(monthsOf(g.months), g.days) : null;
    if (season) t += `, ${season}`;
    // (a loading zone's hours, flag 1024: Perth's, as its sign says them, never a city's word for its no parking hours)
    if (g.flags & 32) t = `${g.flags & 1024 ? 'Loading zone' : 'No parking'} ${t.replace(/^Every day/, 'every day')}`;
    out.push(t + marks(g.flags));
  }
  // "8 AM to 12 PM on the 7th of every month", "… on the 7th and 20th of every month"
  for (const g of monthly.values()) out.push(`${g.flags & 32 ? 'No parking ' : ''}${hours(g.from, g.to)} on the ${andList([...g.days].sort((a, b) => a - b).map(nth))} of every month${marks(g.flags)}`);
  for (const g of dated.values()) {
    const dates = [...g.dates].sort();
    // a loading zone's hours on public holidays (flag 1024 on the city's holidays' dates: Vienna's "So. u. Feiertag" signs), so named
    if (g.flags & 1024 && ctx.holidays && dates.every((d) => ctx.holidays.has(d))) { out.push(`Loading zone ${hours(g.from, g.to)} on public holidays`); continue; }
    if (dates.length <= LISTED) { out.push(`${g.flags & 32 ? (g.flags & 1024 ? 'Loading zone ' : 'No parking ') : ''}${hours(g.from, g.to)} on ${datesText(dates)}${marks(g.flags)}`); continue; }
    // a long list of paid days that are the city's holidays, São Paulo's lines with holiday hours (two years of them; their signs:
    // "SÁB, DOM E FERIADOS"): "holidays 8 AM to 6 PM", never a long list's "No parking … on listed dates"
    if (g.flags & 128 && dates.every((d) => ctx.holidays.has(d))) { out.push(`holidays ${hours(g.from, g.to)}`); continue; }
    // a weekly rule (city.json winter.weekly: Duluth): the City's weeks it closes the side, by their name on its calendar
    const weekName = ctx.weekly && g.flags & 4 && ['odd', 'even'].find((k) => dates.every((d) => ctx.weekly[k].has(d)));
    if (weekName) { out.push(`No parking in ${weekName.toUpperCase()} weeks (Sunday ${clockText(ctx.weekly.to)} to the next Sunday ${clockText(ctx.weekly.from)})${marks(g.flags)}`); continue; }
    // a daily rule (city.json winter.daily: Syracuse): closed from 6 PM on the dates of one parity to 6 PM the next day, all year
    // or, on a side whose sign gives dates, in that season
    const dayName = ctx.daily && g.flags & 4 && ['odd', 'even'].find((k) => dates.every((d) => +d.slice(8, 10) % 2 === (k === 'odd' ? 1 : 0)));
    if (dayName) {
      const at = clockText(ctx.daily.at), season = dates.some((d, i) => i && Date.parse(d) - Date.parse(dates[i - 1]) > 31 * 864e5) ? ctx.daily.season || 'in season' : '';
      out.push(`No parking from ${at} on ${dayName.toUpperCase()} dates to ${at} the next day${season ? `, ${season}` : ''}${marks(g.flags)}`); continue;
    }
    // half weeks (city.json winter.semiweekly: Buffalo): closed from 6 PM on one switch day to 6 PM on the next, every week
    const halfDays = ctx.semiweekly && g.flags & 4 && [...new Set(dates.map((d) => new Date(d + 'T12:00:00Z').getUTCDay()))];
    if (halfDays && halfDays.length === 1) {
      const { at, days } = ctx.semiweekly, a = clockText(at), next = days[(days.indexOf(halfDays[0]) + 1) % days.length];
      out.push(`No parking from ${a} ${FULLDAY[halfDays[0]]} to ${a} ${FULLDAY[next]}${marks(g.flags)}`); continue;
    }
    // a sweep on a weekday's odd or even dates (Florence's "venerdì dispari": the Fridays with an odd date), told by its days
    const days = [...new Set(dates.map((d) => new Date(d + 'T12:00:00Z').getUTCDay()))];
    const same = ['odd', 'even'].find((k) => dates.every((d) => +d.slice(8, 10) % 2 === (k === 'odd' ? 1 : 0)));
    if (same && days.length < 7 && !(g.flags & (4 | 8 | 32))) { out.push(`${daysText(days)} on ${same} dates ${hours(g.from, g.to)}${marks(g.flags)}`); continue; }
    // a long list: a side-switching rule (odd or even dates, by the evening's date where the city names nights so) or a ban
    const nights = ctx.evening ? dates.map((d) => shift(d, -1)) : dates;
    const odd = nights.map((d) => +d.slice(8, 10) % 2);
    const parity = odd.every(Boolean) ? 'odd' : odd.every((x) => !x) ? 'even' : '';
    const span = spansText(nights);
    let t;
    const own = ctx.declared && !(toHours(g.from) === toHours(ctx.declared[0]) && toHours(g.to) === toHours(ctx.declared[1]));
    if (g.flags & 8 && ctx.declared) t = `No parking ${own ? hours(g.from, g.to) + ' ' : ''}while a snowstorm is declared (snow route, both sides), ${span}`;
    else if (g.flags & 8) t = `No parking ${hours(g.from, g.to)} (both sides), ${ctx.evening ? 'nights of ' : ''}${span}`;
    else if (parity) t = `No parking ${hours(g.from, g.to)} on ${parity} ${ctx.evening ? 'nights' : 'dates'}, ${span}`;
    else t = `No parking ${hours(g.from, g.to)} on listed ${ctx.evening ? 'nights' : 'dates'}, ${span}`;
    out.push(t + marks(g.flags));
  }
  return out.join('; ');
}

const crossOf = (b) => {
  const parts = String(b.l || '').split(' - ').map((x) => x.trim()).filter(Boolean);
  return parts.length >= 2 ? `${parts[0]} to ${parts[parts.length - 1]}` : parts.length ? `At ${parts[0]}` : '';
};
const numsOf = (b) => (Array.isArray(b.n) && b.n[1] > 0 ? (b.n[0] === b.n[1] ? `No. ${b.n[0]}` : `Nos. ${b.n[0]} to ${b.n[1]}`) : '');
const sideName = (label) => (/side$/i.test(label) ? label : `${label} side`);
// a side's words, once per distinct rule set (Milwaukee's 30,000 sides share a handful of long lists)
const listIds = new WeakMap();
let lists = 0;
const listId = (a) => listIds.get(a) || listIds.set(a, `L${++lists}`).get(a);
function sideWords(rules, ctx) {
  const key = rules.map((r) => [...r.slice(0, 6), Array.isArray(r[6]) ? (r[6].length > LISTED ? listId(r[6]) : r[6].join(',')) : '', r[8] || ''].join('|')).join(';');
  return ctx.cache.get(key) ?? ctx.cache.set(key, sideText(rules, ctx)).get(key);
}
// a side of a city of kinds of curb (city.json `kinds`), as its map says it (lib/city.js, index.html KIND): free all day, never
// open, or paid (or time limited, by the city's name for it: city.json limit.name, Geneva's "Blue Zone") in its hours; a side with
// no parking hours reads as any other
const KIND_WORDS = { free: 'Free all day', never: 'No parking, any time', nostop: 'No parking or stopping, any time' };
// (a never side whose rules are for permit holders, flag 256: Gent's residents' streets, as the map's permit kind says it; one
// whose rules are a loading zone's, flag 1024, Perth's at all times, as the map's loading kind says it)
const permitAlways = (kind, rules) => kind === 'never' && rules.length > 0 && rules.every((r) => r[5] & 256);
const loadingAlways = (kind, rules) => kind === 'never' && rules.length > 0 && rules.every((r) => r[5] & 1024);
// (a side paid in set hours and for permit holders only outside them, its paid rules beside permit ones: Valencia's orange zone,
// Lisbon's curbs paid by day and residents' at night, as the map's mixed view says it; city-page.mjs's mixed edits): "the rest of
// the time" where its permit hours fill every hour the paid ones leave (Valencia's), "every day 7 PM to 9 AM" where they are the
// same night every day, cut at midnight or not (Lisbon's), else as any side's
const paidThenPermit = (rules) => rules.some((r) => r[5] & 128) && rules.some((r) => (r[5] & 256) && !(r[5] & 128));
const everyHour = (rules) => {
  const on = new Set();
  for (const [d, f, t] of rules) if (d >= 0) for (let h = Math.floor(f); h < (t > f ? t : t + 24); h++) on.add((d * 24 + h) % 168);
  return on.size === 168;
};
function permitWords(rules, ctx) {
  if (everyHour(rules)) return 'the rest of the time';
  const res = rules.filter((r) => !(r[5] & 128)), day = (d) => res.filter((r) => r[0] === d).map((r) => [r[1], r[2]]).sort((x, y) => y[0] - x[0]);
  const w = day(0), same = res.every((r) => r[0] >= 0) && [1, 2, 3, 4, 5, 6].every((d) => JSON.stringify(day(d)) === JSON.stringify(w));
  if (same && w.length === 1) return `every day ${hoursText(w[0][0], w[0][1])}`;
  if (same && w.length === 2 && w[0][1] === 24 && w[1][0] === 0) return `every day ${hoursText(w[0][0], w[1][1])}`;
  return sideWords(res, ctx).replace(/^Every day/, 'every day');
}
// (a side paid in set hours and no parking in others, its paid rules beside no parking ones without permits: Brisbane's meters
// under a clearway in the peaks, its no parking hours as any side's, "Clearway" in its words)
const paidThenBan = (rules) => rules.some((r) => r[5] & 128) && rules.some((r) => (r[5] & 32) && !(r[5] & 384));
// (a paid window cut at midnight, its evening to 12 AM and the next day's morning from 12 AM, as one: "every day 6 PM to 2 AM", São
// Paulo's night Zona Azul, scripts/cities/sao-paulo.mjs paidRules; any other rules as they are)
function pastMidnight(rules) {
  const out = rules.map((r) => r.slice()), used = new Set();
  for (const e of out) {
    if (!(e[0] >= 0 && toHours(e[2]) === 24 && toHours(e[1]) > 0)) continue;
    const m = out.find((r) => !used.has(r) && r[0] === (e[0] + 1) % 7 && toHours(r[1]) === 0 && toHours(r[2]) < 24);
    if (m) { e[2] = m[2]; used.add(m); }
  }
  return out.filter((r) => !used.has(r));
}
const paidWords = (rules, ctx) => `Paid ${sideWords(pastMidnight(rules.filter((r) => r[5] & 128)), ctx).replace(/^Every day/, 'every day')}`;
// (a side paid in set hours and free with a time limit in others, its paid rules beside time limited ones: Perth's, owner pick
// 2026-12-16, "paid, then time limited", as the map says it, the time limit by the city's name for it)
const paidThenLimit = (rules) => rules.some((r) => r[5] & 128) && rules.some((r) => (r[5] & 512) && !(r[5] & 128));
const kindText = (kind, rules, ctx) => (paidThenPermit(rules) ? `${paidWords(rules, ctx)}; permit holders only ${permitWords(rules, ctx)}`
  : paidThenLimit(rules) ? `${paidWords(rules, ctx)}; ${ctx.limitName || 'Blue Zone'} ${sideWords(rules.filter((r) => !(r[5] & 128)), ctx).replace(/^Every day/, 'every day')}`
  : paidThenBan(rules) ? `${paidWords(rules, ctx)}; ${sideWords(rules.filter((r) => !(r[5] & 128)), ctx)}`
  : permitAlways(kind, rules) ? 'Permit holders only, any time' : loadingAlways(kind, rules) ? 'Loading zone, any time' : KIND_WORDS[kind])
  || (kind === 'paid' || kind === 'disc' ? `${kind === 'paid' ? 'Paid' : ctx.limitName || 'Blue Zone'} ${sideWords(kind === 'paid' ? pastMidnight(rules) : rules, ctx).replace(/^Every day/, 'every day')}` : sideWords(rules, ctx));
// (a city whose plates can forbid parking at hours its data doesn't carry, city.json followSign: São Paulo's, owner pick 2026-12-19,
// "Follow the plate": a paid side's other hours, where its rules leave some, are the posted sign's, as its map says)
export const kindWords = (kind, rules, ctx) => { const t = kindText(kind, rules, ctx);
  return ctx.followSign && t && (kind === 'paid' || paidThenBan(rules)) && !everyHour(rules) ? `${t}; other hours: follow the posted sign` : t; };
function blockItem(b, ctx, withHood) {
  const kinds = ctx.place && new Map(ctx.place.rowsOf(b).map((r) => [r.cnnrightleft, r.kind]));
  const texts = b.d.map(([lr, label, rules]) => [label, kinds ? kindWords(kinds.get(lr), rules, ctx) : sideWords(rules, ctx)]).filter(([, t]) => t);
  const same = texts.length === 2 && texts[0][1] === texts[1][1];
  const sides = same ? [['Both sides', texts[0][1]]] : texts.map(([label, t]) => [sideName(label), t]);
  const small = [numsOf(b), withHood && b.hood].filter(Boolean).join(' · ');
  return `<li><b>${esc(crossOf(b) || 'Cross streets not named')}</b>${small ? ` <small>${esc(small)}</small>` : ''}`
    + sides.map(([who, t]) => `<span><b>${esc(who)}:</b> ${esc(t)}</span>`).join('') + '</li>';
}

// ---- neighborhoods: the data's own, or a boundary file for a city whose data names none ----------------------------------
function inRings(rings, x, y) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function boundaries(id) {
  const file = `data/hoods/${id}.geojson`;
  if (!fs.existsSync(ROOT + file)) return null;
  const gj = readJSON(file);
  const polys = gj.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((rings) => {
    const pts = rings[0];
    return { name: f.properties.name, rings, bb: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] };
  }));
  const at = ([x, y]) => (polys.find((p) => x >= p.bb[0] && x <= p.bb[2] && y >= p.bb[1] && y <= p.bb[3] && inRings(p.rings, x, y)) || {}).name || '';
  // the one holding the middle of the block's line; on a boundary street that falls in a gap, the first of its points that has one
  return { meta: gj._meta, of: (b) => at(b.mid) || b.g.map(at).find(Boolean) || '' };
}
// the source a city's build took its neighborhoods from (city.json sources), for the pages' credit line
const HOOD_SOURCE = /neighbo|communit|district|\bwards?\b|former municipalit|borough|council|association/i;
const hoodSource = (c, bounds) => (bounds ? { name: bounds.meta.name, license: bounds.meta.license, page: bounds.meta.page || bounds.meta.url }
  : (c.sources || []).find((s) => HOOD_SOURCE.test(s.name || '')) || null);

// the map framed on a set of blocks, as the welcome card frames a neighborhood (2nd to 98th percentile of their points)
function bboxOf(blocks) {
  const pts = blocks.flatMap((b) => b.g);
  const sorted = (k) => pts.map((p) => p[k]).sort((a, b) => a - b), lo = sorted(0), la = sorted(1);
  const q = pts.length >= 20 ? 0.02 : 0, at = (v, f) => v[Math.floor(f * (v.length - 1))];
  return [at(lo, q), at(la, q), at(lo, 1 - q), at(la, 1 - q)].map((v) => v.toFixed(4)).join(',');
}
// neighborhoods that touch: their blocks' midpoints share or border a ~400 m cell; most shared first, then the nearest
function nearbyOf(areas) {
  const cell = ([x, y]) => [Math.floor(x / 0.005), Math.floor(y / 0.0036)];
  const owner = new Map();
  for (const a of areas) for (const b of a.blocks) { const [i, j] = cell(b.mid); const k = i + ',' + j; (owner.get(k) || owner.set(k, new Set()).get(k)).add(a); }
  const out = new Map();
  for (const a of areas) {
    const count = new Map();
    for (const b of a.blocks) {
      const [i, j] = cell(b.mid);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const o of owner.get(i + di + ',' + (j + dj)) || []) if (o !== a) count.set(o, (count.get(o) || 0) + 1);
    }
    const near = [...count].sort((x, y) => y[1] - x[1] || x[0].name.localeCompare(y[0].name)).map(([o]) => o);
    const dist = (o) => Math.hypot((o.center[0] - a.center[0]) * Math.cos((a.center[1] * Math.PI) / 180), o.center[1] - a.center[1]);
    const rest = areas.filter((o) => o !== a && !near.includes(o)).sort((x, y) => dist(x) - dist(y));
    out.set(a, [...near, ...rest].slice(0, 6));
  }
  return out;
}

// ---- the pages ----------------------------------------------------------------------------------------------------------------
const STYLE = `
  .hero{padding-bottom:clamp(18px,3vh,30px)}
  .hero h1{font-size:clamp(40px,6.6vw,84px);overflow-wrap:anywhere;text-wrap:balance}
  .sub,.lede,.note,.streets li span,.how p{text-wrap:pretty}
  .pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
  .pills a{font-size:13.5px;font-weight:800;color:var(--ink);text-decoration:none;border:2px solid var(--ink);border-radius:999px;padding:6px 12px;background:var(--sign);min-height:36px;display:inline-flex;align-items:center}
  .pills a:hover,.pills a[aria-current]{background:var(--ink);color:var(--paper)}
  .pills.az a{min-width:36px;justify-content:center}
  .streets{columns:2 330px;column-gap:32px;margin-top:20px}
  .streets details{break-inside:avoid;border-bottom:2px solid rgba(23,21,15,.2);padding:9px 0;scroll-margin-top:90px}
  .streets summary{font-weight:800;cursor:pointer;min-height:30px;padding-top:2px}
  .streets summary span{font-size:13px;font-weight:700;color:var(--ink-soft);margin-left:6px}
  .streets ul{list-style:none;display:grid;gap:10px;margin:8px 0 6px}
  .streets li{font-size:14.5px;line-height:1.4}
  .streets li small{font-size:12.5px;font-weight:700;color:var(--ink-soft)}
  .streets li span{display:block;color:var(--ink-soft);font-weight:600}
  .streets li span b{color:var(--ink);font-weight:700}
  .hgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:12px;margin-top:22px}
  .hgrid a{display:flex;flex-direction:column;gap:3px;border:2.5px solid var(--ink);border-radius:13px;background:var(--sign);box-shadow:3px 3px 0 var(--ink);padding:11px 14px;text-decoration:none;color:var(--ink)}
  .hgrid a:hover{transform:translateY(-1px)}
  .hgrid a b{font-weight:800;font-size:16px;line-height:1.2}
  .hgrid a span{font-size:13px;font-weight:700;color:var(--ink-soft)}
  .how{margin-top:20px;border:3px solid var(--ink);border-radius:16px;background:var(--sign);box-shadow:5px 5px 0 var(--ink);padding:clamp(16px,3vw,24px);max-width:52em}
  .how p{color:var(--ink-soft);font-weight:600}
  .how p+p{margin-top:10px}
  .how a{color:var(--ink);font-weight:800;text-underline-offset:3px}
`;

function crumbs(items) {
  return `<nav class="crumbs rise d1" aria-label="Breadcrumb">${items.map(([name, href]) => (href ? `<a href="${href}">${esc(name)}</a>` : `<span>${esc(name)}</span>`)).join('<span aria-hidden="true">›</span>')}</nav>`;
}
const breadcrumbLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `https://curb.guide${href}` })) });
// the first title that fits under 60 characters and no other page of the city has
function pickTitle(tries, taken) {
  const t = tries.find((x) => x.length < 60 && !taken.has(x)) || tries[tries.length - 1].slice(0, 59);
  taken.add(t);
  return t;
}
// the first description that fits in 160 characters as it reads: a British city's pages go through lib/i18n-gb.js as they are
// written (city-pages.mjs page), which makes them longer ("section by section", "a penalty charge notice")
const pickDesc = (tries, british) => tries.find((x) => (british ? globalThis.CURB_GB.gbHtml(x, british) : x).length <= 160) || tries[tries.length - 1];

// A city's blocks, each in its neighborhood (the data's own, or the boundary file's), and the neighborhoods that get a page:
// each with MIN_BLOCKS or more, A to Z, with its page's slug. The rest go to "Other streets", or, when no neighborhood has a
// page, every street is on /<id>/n. Shared by the pages below and the landing page's grid (hoodLinks).
function areasOf(id, c, seg) {
  const lists = seg.dates || {}, bounds = boundaries(id);
  const all = wholeBlocks(seg.b).map((b) => ({ ...b, d: b.d.map(([lr, label, rules]) => [lr, label, rules.map((r) => (typeof r[6] === 'string' ? [...r.slice(0, 6), lists[r[6]] || []] : r))]),
    mid: midpoint(b.g) }));
  for (const b of all) b.hood = bounds ? bounds.of(b) : b.h || '';
  const known = new Map((c.neighborhoods || []).map((h) => [h.name, h.bbox]));
  const byHood = new Map();
  for (const b of all) if (b.hood) (byHood.get(b.hood) || byHood.set(b.hood, []).get(b.hood)).push(b);
  const used = new Set(['other-streets', 'streets']);
  const hoods = [...byHood].filter(([, bs]) => bs.length >= MIN_BLOCKS).sort(([a], [b]) => a.localeCompare(b)).map(([hood, blocks]) => {
    let slug = slugOf(hood) || 'neighborhood';
    for (let i = 2; used.has(slug); i++) slug = `${slugOf(hood)}-${i}`;
    used.add(slug);
    const n = blocks.length, center = [blocks.reduce((s, b) => s + b.mid[0], 0) / n, blocks.reduce((s, b) => s + b.mid[1], 0) / n];
    return { kind: 'hood', name: hood, slug, blocks, center, bbox: known.get(hood) || bboxOf(blocks) };
  });
  const paged = new Set(hoods.map((h) => h.name));
  const rest = all.filter((b) => !paged.has(b.hood)), small = [...new Set(rest.map((b) => b.hood).filter(Boolean))].sort();
  return { all, bounds, hoods, rest, small };
}

/** The neighborhood pages of a public city, for its landing page (scripts/cities/city-pages.mjs): each neighborhood's
    first page with its blocks and streets, A to Z, and the page for the rest ("Other streets"), or, in a city with no
    neighborhood pages, its one page of every street. */
export function hoodLinks(id) {
  const c = readJSON(`data/${id}/city.json`), seg = readJSON(`data/${id}/segments.json`);
  const { hoods, rest } = areasOf(id, c, seg), index = `/${id}/n`;
  const count = (blocks) => ({ blocks: blocks.length, streets: new Set(blocks.map((b) => b.s)).size });
  return {
    hoods: hoods.map((h) => ({ name: h.name, path: `${index}/${h.slug}`, ...count(h.blocks) })),
    rest: !rest.length ? null : hoods.length ? { name: 'Other streets', path: `${index}/other-streets`, ...count(rest) } : { name: 'Every street', path: index, ...count(rest) },
  };
}

/** Every page of one public city: { files: Map(<id>/n/<file> → html), urls: [path], stats }. */
export function buildCity(id) {
  const c = readJSON(`data/${id}/city.json`), seg = readJSON(`data/${id}/segments.json`);
  const name = c.name, term = ruleTerm(c), Term = term.replace(/\b\w/g, (ch) => ch.toUpperCase());
  const british = britishOf(id);   // a British or Australian city: its dialect's options for lib/i18n-gb.js gbHtml, else null
  const generated = cityDataDate(id);
  // the areas: each neighborhood with MIN_BLOCKS or more, then the rest ("Other streets"), or every street when none has
  const { all, bounds, hoods, rest, small } = areasOf(id, c, seg), src = hoodSource(c, bounds);
  const flags = all.flatMap((b) => b.d.flatMap(([, , rules]) => rules.map((r) => r[5] || 0)));
  // declared: the city's window (winter.start/end), so a declared rule with its own hours (Calgary's 9 PM to 6 AM night
  // routes) says them, and one in the city's window (Toronto, Winnipeg) reads as before
  const ctx = { cache: new Map(), evening: !!(c.winter && c.winter.night === 'evening'), declared: c.winter && c.winter.declared ? [c.winter.start, c.winter.end] : null,
    markTow: flags.some((f) => f & 2) && flags.some((f) => !(f & 2)), markHol: flags.some((f) => f & 1) && flags.some((f) => !(f & 1)),
    place: c.kinds ? makeCity(c) : null,   // a city of kinds of curb: each side's kind, as its map reads it
    holidays: new Set(Object.keys(c.holidays || {})),   // its holidays' dates (a loading zone's hours on them: Vienna's; a paid rule on them is the side's holiday hours: São Paulo's `hol`)
    limitName: c.limit && c.limit.name,    // its time limited kind's name (Copenhagen's "Time limit"), else the Blue Zone's
    followSign: !!c.followSign,            // a paid side's other hours, the posted sign's (São Paulo's, kindWords)
    // a weekly rule (Duluth): the calendar's switches by the week's name, and its changeover hours
    weekly: c.winter && c.winter.weekly ? { odd: new Set(c.winter.weekly.odd), even: new Set(c.winter.weekly.even), from: c.winter.weekly.from, to: c.winter.weekly.to, end: c.winter.to } : null,
    // a daily rule (Syracuse): its switch hour and the season its seasonal signs give
    daily: c.winter && c.winter.daily ? { at: c.winter.daily.at, season: c.winter.daily.season || null } : null,
    // half weeks (Buffalo): the switch hour and days
    semiweekly: c.winter && c.winter.semiweekly ? { at: c.winter.semiweekly.at, days: [...c.winter.semiweekly.days].sort((a, b) => a - b) } : null };
  const city = { id, name, data: portalOf(c), hoods: hoods.length > 0 }, image = `https://curb.guide/og-${id}.png?v=1`, home = `/${id}`, index = `/${id}/n`;
  const ticket = c.fine ? `A ticket is ${c.fine}${TOW[c.tow] ? ', ' + TOW[c.tow] : ''}.` : '';
  // a city of kinds of curb has free sides too: its blocks are on the map, each side with its rule and hours (Austin's
  // "parking rules" made "have a parking rules rule")
  const has = c.kinds ? 'are on the map' : `have ${/^[aeiou]/i.test(term) ? 'an' : 'a'} ${esc(term)} rule`, sideHours = c.kinds ? 'rule and hours' : 'days and hours';
  const areas = hoods.length ? [...hoods, ...(rest.length ? [{ kind: 'other', name: 'Other streets', slug: 'other-streets', blocks: rest, small }] : [])]
    : [{ kind: 'every', name: 'Every street', slug: '', blocks: all }];
  const near = nearbyOf(hoods);

  const howBox = `<div class="how">
      ${c.words && c.words.rule ? `<p>${esc(c.words.rule)}</p>` : ''}
      ${c.words && c.words.afterpass ? `<p>${esc(c.words.afterpass)}</p>` : ''}
      <p><a href="${home}/about">How ${esc(c.kinds ? 'parking' : term)} works in ${esc(name)}</a>, with its holidays and every source.</p>
    </div>`;
  const sourceNote = `<p class="note">Schedules from ${esc((c.words && c.words.source) || `${name}'s open data`)}, as CURB's map has them (built ${esc(day(generated))}).`
    + (src ? ` Neighborhoods: <a href="${esc(src.page || src.url || `${home}/about#data`)}" rel="noopener">${esc(src.name)}</a>, license: ${esc(src.license || 'not stated')}${bounds ? '; each block goes to the one holding the middle of its line (on a boundary street, either side)' : ''}.` : '')
    + ` <a href="${home}/about#data">Every source</a>. <b>The posted sign always wins.</b></p>`;

  const files = new Map(), urls = [], taken = new Set(), sizes = [];
  const put = (path, html) => {
    const f = path === index ? 'index.html' : path.slice(index.length + 1) + '.html';
    if (files.has(f)) throw new Error(`${id}: two pages at ${path}`);
    files.set(f, html); urls.push(path); sizes.push([path, Buffer.byteLength(html)]);
  };

  // ---- one area (one part of it, when split) ----
  function streetsOf(blocks) {
    const by = new Map();
    for (const b of blocks) {
      const s = b.s || 'Unnamed street';   // a road its City and the street map leave without a name (Geneva's squares), in Paris's words
      (by.get(s) || by.set(s, []).get(s)).push(b);
    }
    // a street's blocks by house number, where the data has them (the rest after, in the data's order)
    const byNum = (x, y) => (x.n && x.n[1] > 0 ? x.n[0] : Infinity) - (y.n && y.n[1] > 0 ? y.n[0] : Infinity) || 0;
    return [...by].map(([street, bs]) => ({ street, key: keyOf(street), blocks: bs.sort(byNum) }))
      .sort((a, b) => natural.compare(a.key, b.key) || natural.compare(a.street, b.street));
  }
  const streetHtml = (st, id0, withHood) => `<details${id0 ? ` id="${id0}"` : ''}><summary>${esc(st.street)} <span>${plural(st.blocks.length, 'block')}</span></summary><ul>${st.blocks.map((b) => blockItem(b, ctx, withHood)).join('')}</ul></details>`;

  function renderArea(area, parts, p) {
    const part = parts[p], split = parts.length > 1, other = area.kind === 'other', every = area.kind === 'every';
    const blocks = part.streets.flatMap((s) => s.blocks), nStreets = part.streets.length;
    const nSides = blocks.reduce((s, b) => s + b.d.length, 0);
    const range = split ? (part.from === part.to ? part.from : `${part.from} to ${part.to}`) : '';
    const place = area.kind === 'hood' ? area.name : name;
    const path = part.path;
    // title, description, H1
    const r = range ? `Streets ${range}` : '';
    const tries = area.kind === 'hood'
      ? [`${place} ${Term}, ${name}${r ? `: ${r}` : ''} | CURB`, `${place} ${Term}, ${name}${r ? `: ${r}` : ''}`, `${place} ${Term}${r ? `: ${r}` : ''} | CURB`,
        `${place} ${Term}${r ? `: ${r}` : ''}`, `${place}, ${name}${r ? `: ${r}` : ''} | CURB`, `${place}${r ? `: ${r}` : ''} | CURB`, `${place}${r ? `: ${r}` : ''}`]
      : [`${name} ${Term}: ${area.name}${r ? `, ${range}` : ''} | CURB`, `${name} ${Term}: ${area.name}${r ? `, ${range}` : ''}`, `${name}: ${area.name}${r ? `, ${range}` : ''} | CURB`];
    const title = pickTitle(tries, taken);
    const where = area.kind === 'hood' ? `${place}, ${name}` : name;
    const what = every ? `Every street in ${name}` : other ? `Streets in ${name} outside its neighborhood pages` : `${cap(term)} in ${where}`;
    const lead = `${what}${range ? `, streets ${range}` : ''}: ${plural(blocks.length, 'block')} on ${plural(nStreets, 'street')}`;
    const description = pickDesc([
      `${lead}, block by block, with each side's days and hours.${c.fine ? ` A ticket is ${c.fine}.` : ''} Free map with alerts.`,
      `${lead}, block by block, with each side's days and hours. Free map with alerts.`,
      `${lead}, with each side's days and hours.`], british);
    const h1 = area.kind === 'hood' ? `${place} ${term}` : every ? `${name} ${term}, every street` : `${name} ${term}: other streets`;
    // the way here: Cities › <City> (its landing page) › Neighborhoods › <area> (› Streets D to K)
    const areaCrumb = every ? 'Every street' : area.name, up = every ? [] : [['Neighborhoods', index]], more = p > 0 ? [[`Streets ${range}`, path]] : [];
    const trail = [['Cities', '/cities'], [name, `${home}/about`], ...up, [areaCrumb, parts[0].path], ...more];
    const visible = trail.map(([n, h], i) => [n, i === trail.length - 1 ? null : h]);
    const ld = breadcrumbLd([['CURB', '/'], ['Cities', '/cities'], [name, `${home}/about`], ...up,
      [every ? `${name} ${term}, every street` : area.name, parts[0].path], ...(p > 0 ? [[`${areaCrumb}, streets ${range}`, path]] : [])]);

    const sub = other
      ? `These blocks ${has} but ${c.kinds ? 'have ' : ''}no neighborhood page${area.small.length ? `: the data places them in no neighborhood, or in one with fewer than ${MIN_BLOCKS} of them (${esc(andList(area.small))})` : ': the data places them in no neighborhood'}. Every one is below, street by street.`
      : `${plural(blocks.length, 'block')} on ${plural(nStreets, 'street')}${range ? ` (streets ${esc(range)})` : ''} in ${esc(place)} ${has}. Every one is below, street by street: the cross streets, then each side's ${sideHours}.`;
    const partsNav = split ? `<nav class="pills" aria-label="Streets by first letter">${parts.map((q, i) => `<a href="${q.path}"${i === p ? ' aria-current="page"' : ''}>Streets ${esc(q.from === q.to ? q.from : `${q.from} to ${q.to}`)}</a>`).join('')}</nav>` : '';
    const inits = [];
    const list = part.streets.map((st) => {
      const init = initialOf(st.key), first = !inits.includes(init);
      if (first) inits.push(init);
      return streetHtml(st, first ? `i-${init.toLowerCase()}` : '', other);
    }).join('\n      ');
    const az = inits.length > 3 ? `<nav class="pills az" aria-label="Jump to a letter">${inits.map((i) => `<a href="#i-${i.toLowerCase()}">${i === '1' ? '123' : i}</a>`).join('')}</nav>` : '';
    const mapHref = area.bbox ? `${home}?bbox=${area.bbox}` : home;
    const nearby = area.kind === 'hood' ? near.get(area) || [] : [];

    const body = `  <section class="wrap hero" style="grid-template-columns:1fr">
    <div>
      ${crumbs(visible)}
      <h1 class="rise d1" style="margin-top:12px">${esc(h1)}${range ? `: streets ${esc(range)}` : ''}<span class="dot">.</span></h1>
      <p class="sub rise d2" style="max-width:42em">${sub} ${esc(ticket)}</p>
      <div class="ctas rise d3">
        <a class="btn" href="${mapHref}">Open ${esc(area.kind === 'hood' ? place : name)} on the map →</a>
        <a class="btn ghost" href="${home}/about">How it works</a>
      </div>
    </div>
  </section>

  <section class="wrap">
    <div class="stats">
      <div class="stat"><b>${num(blocks.length)}</b><span>blocks ${c.kinds ? 'on the map' : 'with a rule'}</span></div>
      <div class="stat"><b>${num(nStreets)}</b><span>streets</span></div>
      <div class="stat"><b>${num(nSides)}</b><span>curb sides</span></div>
      <div class="stat"><b>${esc(c.fine || 'A ticket')}</b><span>${c.fine ? 'a ticket' : 'amount not published'}${c.tow === 'yes' ? ', and a tow' : c.tow === 'sometimes' ? ', sometimes a tow' : ', no tow'}</span></div>
    </div>
  </section>

  <section class="wrap sec" id="streets">
    <div class="k">Street by street</div>
    <h2>Every block, every side.</h2>
    <p class="lede">Open a street for its blocks: the cross streets and house numbers, then each side's days and hours, as the data gives them.${ctx.evening ? ' A night goes by its date before midnight: an odd night starts on an odd date.' : ''}${ctx.weekly ? ` The City's calendar names each week ODD or EVEN, through ${esc(day(ctx.weekly.end))}: in an EVEN week the side with odd house numbers is closed, and the other way around. Sunday ${esc(hoursText(ctx.weekly.from, ctx.weekly.to))} both sides are fine.` : ''}${ctx.daily ? ` A side closes for a day at a time: from ${esc(clockText(ctx.daily.at))} on an EVEN date to ${esc(clockText(ctx.daily.at))} the next day the side with odd house numbers is closed, and the other way around. The posted sign wins, and some give dates${ctx.daily.season ? ` (${esc(ctx.daily.season)})` : ''}.` : ''}${ctx.semiweekly ? ` Alternate parking switches sides ${esc(ctx.semiweekly.days.map((d) => FULLDAY[d]).join(' and '))} at ${esc(clockText(ctx.semiweekly.at))}; each block's side comes from the City's tickets, and the posted sign wins.` : ''}</p>
    ${partsNav}
    ${az}
    <div class="streets">
      ${list}
    </div>
    ${sourceNote}
  </section>

  <section class="wrap sec" id="how">
    <div class="k">How it works</div>
    <h2>The rule in ${esc(name)}.</h2>
    ${howBox}
  </section>
${nearby.length ? `
  <section class="wrap sec" id="nearby">
    <div class="k">Nearby</div>
    <h2>Neighborhoods around ${esc(place)}.</h2>
    <nav class="pills" aria-label="Nearby neighborhoods">${nearby.map((o) => `<a href="${index}/${o.slug}">${esc(o.name)}</a>`).join('')}</nav>
  </section>
` : ''}
  <section class="wrap sec">
    <div class="ctas">
      <a class="btn" href="${home}">Open the ${esc(name)} map →</a>
      ${every ? '' : `<a class="btn ghost" href="${index}">Every neighborhood</a>`}
      <a class="btn ghost" href="${home}/about">How it works</a>
    </div>
  </section>`;
    return page({ path, title, description, image, body, ld, city, style: STYLE, generator: GENERATOR });
  }

  // ---- split an area into parts by street initial until each page fits ----
  function partsOf(area) {
    const streets = streetsOf(area.blocks);
    const base = area.kind === 'every' ? index : `${index}/${area.slug}`, stem = area.kind === 'every' ? `${index}/streets` : base;
    // "A to C", or as many letters as tell two parts apart where one letter runs on: "Ba to Bl", "Bo to Bz"; a numbered
    // street by its whole number, "25 to 55" (Rochester's 1st to 60th streets fill five parts, which letters named "25", "6 to C")
    const numOf = (key) => (/^\d+/.exec(key) || [''])[0];
    const label = (chunks) => chunks.map((ch, i) => {
      const first = ch[0].key, last = ch[ch.length - 1].key, prev = chunks[i - 1], next = chunks[i + 1];
      const from = i === 0 ? initialOf(first) : numOf(first) || prefixOf(first, 1 + common(prev[prev.length - 1].key, first));
      const to = next ? numOf(last) || prefixOf(last, 1 + common(last, next[0].key)) : initialOf(last);
      return { from, to };
    });
    const make = (chunks) => label(chunks).map((l, i) => ({ ...l, streets: chunks[i], path: i === 0 ? base : `${stem}-${slugOf(l.from)}-${slugOf(l.to)}`.replace(/-(\w+)-\1$/, '-$1') }));
    const snap = new Set(taken), reset = () => { taken.clear(); for (const t of snap) taken.add(t); };
    let parts = make([streets]);
    const html = renderArea(area, parts, 0);
    if (Buffer.byteLength(html) <= MAX_BYTES) return [parts, [html]];
    const size = streets.map((st) => Buffer.byteLength(streetHtml(st, '', area.kind === 'other')));
    const total = size.reduce((a, b) => a + b, 0);
    const cum = size.reduce((a, x, i) => (a.push((a[i - 1] || 0) + x), a), []);   // bytes through street i
    for (let k = Math.max(2, Math.ceil(total / PART_BYTES)); k <= streets.length; k++) {
      // k contiguous chunks of about total / k each, cut where the streets on either side share the fewest first letters
      // (a new initial if one is near), so the parts read "A to Bo", "Br to D"
      const goal = total / k, cuts = [];
      for (let j = 1; j < k; j++) {
        let best = -1, score = Infinity;
        for (let i = (cuts[cuts.length - 1] || 0) + 1; i < streets.length; i++) {
          const off = Math.abs(cum[i - 1] - j * goal);
          if (cum[i - 1] < j * goal - goal * 0.2) continue;
          if (cum[i - 1] > j * goal + goal * 0.2) break;
          const sc = common(streets[i - 1].key, streets[i].key) * goal + off;
          if (sc < score) { score = sc; best = i; }
        }
        if (best < 0) best = Math.min(streets.length - 1, Math.max((cuts[cuts.length - 1] || 0) + 1, cum.findIndex((x) => x >= j * goal) + 1));
        if (best > (cuts[cuts.length - 1] || 0) && best < streets.length) cuts.push(best);
      }
      const chunks = [0, ...cuts].map((at, i) => streets.slice(at, cuts[i] ?? streets.length)).filter((ch) => ch.length);
      reset();
      parts = make(chunks);
      const htmls = parts.map((_, i) => renderArea(area, parts, i));
      if (htmls.every((h) => Buffer.byteLength(h) <= MAX_BYTES)) return [parts, htmls];
    }
    throw new Error(`${id}: ${area.name} won't fit in ${MAX_BYTES} bytes a page`);
  }

  const done = [];
  for (const area of areas) {
    const [parts, htmls] = partsOf(area);   // the titles its pages took stay taken
    parts.forEach((pt, i) => put(pt.path, htmls[i]));
    done.push({ area, parts });
  }

  // ---- the index: the neighborhoods (a city with none has every street there instead) ----
  if (hoods.length) {
    const nBlocks = all.length;
    const title = pickTitle([`${name} ${Term} by Neighborhood | CURB`, `${name} ${Term} by Neighborhood`, `${name} ${Term}: Neighborhoods | CURB`, `${name} Neighborhoods | CURB`], taken);
    const description = pickDesc([`${cap(term)} in ${name} by neighborhood: ${plural(hoods.length, 'neighborhood')}, ${num(nBlocks)} blocks, each street block by block with each side's days and hours. Free map with alerts.`,
      `${cap(term)} in ${name} by neighborhood: ${num(nBlocks)} blocks, street by street, with each side's days and hours.`], british);
    const card = ({ area, parts }) => `<a href="${parts[0].path}"><b>${esc(area.name)}</b><span>${plural(area.blocks.length, 'block')} · ${plural(new Set(area.blocks.map((b) => b.s)).size, 'street')}</span></a>`;
    const otherArea = done.find((x) => x.area.kind === 'other');
    const body = `  <section class="wrap hero" style="grid-template-columns:1fr">
    <div>
      ${crumbs([['Cities', '/cities'], [name, `${home}/about`], ['Neighborhoods', null]])}
      <h1 class="rise d1" style="margin-top:12px">${esc(name)} ${esc(term)} by neighborhood<span class="dot">.</span></h1>
      <p class="sub rise d2" style="max-width:42em">${num(nBlocks)} blocks in ${esc(name)} ${has}. Pick a neighborhood for every street in it, block by block, with each side's ${sideHours}. ${esc(ticket)}</p>
      <div class="ctas rise d3">
        <a class="btn" href="${home}">Open the map →</a>
        <a class="btn ghost" href="${home}/about">How it works</a>
      </div>
    </div>
  </section>

  <section class="wrap sec" id="neighborhoods">
    <div class="k">${plural(hoods.length, 'neighborhood')}</div>
    <h2>Find your street.</h2>
    <div class="hgrid">
      ${done.filter((x) => x.area.kind === 'hood').map(card).join('\n      ')}
    </div>
    ${otherArea ? `<p class="lede">And ${plural(otherArea.area.blocks.length, 'block')} outside these neighborhoods: <a href="${otherArea.parts[0].path}">other streets</a>.</p>` : ''}
    ${sourceNote}
  </section>

  <section class="wrap sec" id="how">
    <div class="k">How it works</div>
    <h2>The rule in ${esc(name)}.</h2>
    ${howBox}
  </section>`;
    const ld = { '@context': 'https://schema.org', '@graph': [
      breadcrumbLd([['CURB', '/'], ['Cities', '/cities'], [name, `${home}/about`], ['Neighborhoods', index]]),
      { '@type': 'ItemList', name: title.replace(/ \| CURB$/, ''), itemListElement: done.filter((x) => x.area.kind === 'hood').map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.area.name, url: `https://curb.guide${x.parts[0].path}` })) },
    ] };
    put(index, page({ path: index, title, description, image, body, ld, city, style: STYLE, generator: GENERATOR }));
  }
  return { files, urls, sizes, stats: { id, blocks: all.length, hoods: hoods.length, other: rest.length && hoods.length ? rest.length : 0, pages: urls.length } };
}

/** sitemap-cities.xml for every city's pages, each dated by its city's data. */
export function sitemapOf(built) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${built.flatMap(({ id, urls }) => { const mod = cityDataDate(id); return urls.map((u) => `  <url>
    <loc>https://curb.guide${u}</loc>${mod ? `
    <lastmod>${mod}</lastmod>` : ''}
    <changefreq>monthly</changefreq>
    <priority>${u.endsWith('/n') ? '0.6' : '0.5'}</priority>
  </url>`); }).join('\n')}
</urlset>
`;
}

// ---- write -------------------------------------------------------------------------------------------------------------------
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const built = [];
  for (const id of PUBLIC) {
    const r = buildCity(id);
    const dir = `${ROOT}${id}/n/`;
    fs.mkdirSync(dir, { recursive: true });
    for (const [f, html] of r.files) fs.writeFileSync(dir + f, html);
    const gone = fs.readdirSync(dir).filter((f) => f.endsWith('.html') && !r.files.has(f));
    for (const f of gone) fs.unlinkSync(dir + f);
    const big = r.sizes.sort((a, b) => b[1] - a[1])[0];
    console.error(`[city-hoods] ${id}: ${r.files.size} pages (${r.stats.hoods} neighborhoods${r.stats.other ? `, ${r.stats.other} other blocks` : ''}), largest ${big[0]} ${Math.round(big[1] / 1024)} KB${gone.length ? `, deleted ${gone.join(', ')}` : ''}`);
    built.push({ id, urls: r.urls });
  }
  // a city no longer public: its pages go too
  for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
    const dir = `${ROOT}${d.name}/n/`;
    if (!d.isDirectory() || PUBLIC.includes(d.name) || d.name === 'n' || !fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html') && fs.readFileSync(dir + x, 'utf8').includes(`GENERATED by ${GENERATOR}`))) {
      fs.unlinkSync(dir + f); console.error(`[city-hoods] deleted ${d.name}/n/${f}`);
    }
  }
  fs.writeFileSync(ROOT + 'sitemap-cities.xml', sitemapOf(built));
  // their routes, next to the about pages' (scripts/cities/city-pages.mjs)
  const vercel = readJSON('vercel.json');
  const want = PUBLIC.flatMap((id) => [{ source: `/${id}/n`, destination: `/${id}/n/index.html` }, { source: `/${id}/n/:slug`, destination: `/${id}/n/:slug.html` }]);
  let changed = false;
  for (const r of want) if (!vercel.rewrites.some((x) => x.source === r.source)) {
    const at = vercel.rewrites.findIndex((x) => x.source === '/tickets');
    vercel.rewrites.splice(at < 0 ? vercel.rewrites.length : at, 0, r); changed = true;
  }
  if (changed) fs.writeFileSync(ROOT + 'vercel.json', JSON.stringify(vercel, null, 2) + '\n');
  console.error(`[city-hoods] wrote sitemap-cities.xml (${built.reduce((s, b) => s + b.urls.length, 0)} urls)`);
}
