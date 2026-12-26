#!/usr/bin/env node
// Prague (Praha), Czech Republic: TSK's block cleaning (blokové čištění) and the paid parking zones (zóny placeného stání, ZPS),
// on OpenStreetMap streets, as docs/multi-city/city-build.md describes. Writes data/prague/{segments,city,report}.json.
//
// Block cleaning: TSK (Technická správa komunikací hl. m. Prahy, a.s.) serves its summer maintenance program, LUK, from a public
// ArcGIS MapServer: 431 block outlines, 13,377 street segments between two crossings (the street, its number in TSK's street
// network, the two crossings' ids) and each block's dates. TSK by email, 18 December 2026: the data is public data about a public
// service and needs no consent (credit "Technická správa komunikací hl. m. Prahy, a.s." with a link to the LUK map app); the ban
// is 8:00 to 15:00 at every block; the 2027 dates go in in February or March 2027. A segment has no side: the portable signs
// ("Zákaz zastavení", the plate "ČIŠTĚNÍ KOMUNIKACE") close the whole street, so both sides carry the rule. Each segment is
// found in TSK's own street network (the LUK app's "Uliční síť" layer, the same crossing ids) and placed on the OpenStreetMap
// blocks of its street that it runs along; TSK's network geometry is read only to place it, never published.
//
// Paid zones: Golemio (Operátor ICT, the City's data platform) serves TSK's ZPS sections (`/v3/parking`, primary source tsk_v2:
// each section's zone colour, blue, violet or orange, its tariff, its outline and its bays, `space`: one polygon per stretch of
// marked parking, with its number of spaces) and the tariffs (`/v3/parking-tariffs`: the paid hours by weekday, on and off public
// holidays, the price a minute and the longest stay). The catalogue's terms of use for the Parkování API (lkod.cz, Prague's open
// data catalogue): no copyrighted work, not a protected database, no personal data, free to reuse. Each bay is placed on the
// OpenStreetMap block side it lies along. A section's outline is no curb: it is the section's share of the street, building line
// to building line or to the next section's, across the carriageway (78% of them lie on both sides of their street, 28 m wide in
// the middle), so read as a curb it put zones on sides with no parking (Street View, 18 December 2026); a bay drawn along the
// middle of its street can't tell its side and is left out. The key is read from the macOS Keychain inside this process
// (security find-generic-password -s golemio-api-key) and sent only as the X-Access-Token header: never printed, logged or written.
//
// A side whose bays of one zone and tariff cover 40% of its curb is a paid side: its tariff's hours as paid rules (flag 128,
// rule[7] its rate, longest stay and zone). The page has no view yet for a paid side with a cleaning day, so a paid side carries no
// cleaning rule; its cleaning dates are counted in the report (docs/multi-city/prague.md, the open questions). Every other side a
// LUK segment covers carries the cleaning rule: a rule on listed dates, 8 to 15, flags 1 (TSK's own dates: a holiday never stops
// one) | 2 (a car left in the way can be removed at its operator's cost, zákon 13/1997 Sb. § 19b).
//
// Run: node scripts/cities/prague.mjs [--refresh]   (inputs cached in private/cache/prague/, gitignored)
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compass } from './santa-monica.mjs';
import { buildBlocks, waysOf, editDistance } from './stockholm.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/prague/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/prague/';
const log = (...a) => console.error('[prague]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const TSK = 'https://tskarcgis.westeurope.cloudapp.azure.com/server/rest/services';
export const SOURCES = {
  luk: { url: `${TSK}/LUK/LUK/MapServer`, app: 'https://tskarcgis.westeurope.cloudapp.azure.com/luk/' },
  net: { url: `${TSK}/OBECNE/ULICE_STABIL/MapServer/2` },
  golemio: { url: 'https://api.golemio.cz/v3/parking?primarySource[]=tsk_v2', tariffs: 'https://api.golemio.cz/v3/parking-tariffs?primarySource[]=tsk_v2',
    docs: 'https://api.golemio.cz/docs/public-openapi/',
    catalog: 'https://lkod.cz/catalog/praha/datasets/https%3A%2F%2Fapi.lkod.cz%2Flod%2F03bdf7d6-a255-4e22-83f9-4b17b6822602%2Fcatalog%2F5c93758e-3f50-4293-afd9-cf11c12ba01d' },
  // the same sections, published by IPR Praha under CC BY 4.0 (not read: Golemio's carry the tariffs)
  ipr: 'https://lkod.cz/catalog/praha/datasets/https%3A%2F%2Fapi.lkod.cz%2Flod%2F03bdf7d6-a255-4e22-83f9-4b17b6822602%2Fcatalog%2Fe2b1b059-1d95-4d56-b360-8217018c2534',
  osm: { dir: 'osm-tiles/', admin: 'osm-districts.json', page: 'https://www.openstreetmap.org/copyright' },
};
export const PAGES = {
  tskApps: 'https://www.tsk-praha.cz/mapove-aplikace/',
  tskSigns: 'https://praha9.cz/sites/default/files/200324_tsk_tz_jarni_blokove_cisteni_prahy_udelame_rucne.pdf',
  zones: 'https://parking.praha.eu/cs/moznosti-parkovani-v-praze/parkovani-v-zonach/',
  fines: 'https://www.e-sbirka.cz/eli/cz/sb/2000/361',
  finesText: 'https://www.zakonyprolidi.cz/cs/2000-361#p125c',
  removal: 'https://www.zakonyprolidi.cz/cs/1997-13#p19b',
  holidays: 'https://www.zakonyprolidi.cz/cs/2000-245',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
};

// ---------- geometry (metres around Prague) ----------------------------------------------------------------------------

const LAT0 = 50.08, LON0 = 14.43, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111250;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** A point against a line: the distance to it, how far along it the nearest point is (m), and its side ('L' or 'R' looking from
 *  the line's first point to its last). */
export function along(pt, coords) {
  const [px, py] = xy(pt);
  let best = null, run = 0;
  for (let k = 1; k < coords.length; k++) {
    const [ax, ay] = xy(coords[k - 1]), [bx, by] = xy(coords[k]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    if (l2) {
      const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
      if (!best || d < best.d) best = { d, t: run + s * l, side: dx * (py - ay) - dy * (px - ax) > 0 ? 'L' : 'R' };
    }
    run += l;
  }
  return best;
}
/** The points of lines (each [[lon, lat], ...]) every `step` metres, their vertices included. */
export function densify(parts, step = 4) {
  const out = [];
  for (const c of parts) for (let i = 0; i < c.length; i++) {
    out.push(c[i]);
    if (i + 1 < c.length) {
      const [ax, ay] = xy(c[i]), [bx, by] = xy(c[i + 1]), n = Math.floor(Math.hypot(bx - ax, by - ay) / step);
      for (let k = 1; k < n; k++) out.push([c[i][0] + (c[i + 1][0] - c[i][0]) * k / n, c[i][1] + (c[i + 1][1] - c[i][1]) * k / n]);
    }
  }
  return out;
}
/** The length of the union of [t0, t1] stretches, clipped to [0, len]. */
export function covered(stretches, len) {
  const s = stretches.map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let sum = 0, cur = null;
  for (const [a, b] of s) { if (!cur || a > cur[1]) { if (cur) sum += cur[1] - cur[0]; cur = [a, b]; } else cur[1] = Math.max(cur[1], b); }
  return sum + (cur ? cur[1] - cur[0] : 0);
}
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------- street names ---------------------------------------------------------------------------------------------------

// TSK writes most names in capitals and some with abbreviations ("NÁM. MÍRU", "NÁBŘ. KPT. JAROŠE"); OpenStreetMap spells them out
// ("náměstí Míru", "nábřeží Kapitána Jaroše"). Compared without case, accents, dots and the usual abbreviations.
const ABBR = [[/\bnam\b/g, 'namesti'], [/\bnabr\b/g, 'nabrezi'], [/\btr\b/g, 'trida'], [/\bkpt\b/g, 'kapitana'], [/\bgen\b/g, 'generala'],
  [/\bplk\b/g, 'plukovnika'], [/\bsv\b/g, 'svateho'], [/\bprof\b/g, 'profesora'], [/\bdr\b/g, 'doktora'], [/\bul\b/g, 'ulice']];
export function normName(s) {
  let k = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'".,:()-]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, w] of ABBR) k = k.replace(re, w);
  return k;
}
/** TSK's capitals as the street signs write them: "GENERÁLA PÍKY" → "Generála Píky", "NA PAHOUBCE" → "Na Pahoubce". */
const LOWER = new Set(['a', 'v', 've', 'u', 'na', 'nad', 'pod', 'k', 'ke', 'z', 'ze', 's', 'se', 'do', 'od', 'za', 'před', 'při', 'mezi', 'o']);
export function titleCase(s) {
  return String(s || '').toLowerCase().split(' ').map((w, i) => (i && LOWER.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}
export const unnamed = (name) => /^NN\s*\d+$/i.test(String(name || '').trim());

// ---------- block cleaning (LUK) -----------------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, TOW: 2, PAID: 128 };
export const CLEAN = { from: 8, to: 15 };   // TSK, 18 December 2026: 8:00 to 15:00 at every block
/** A LUK block's dates (Termíny údržby rows) → sorted unique "YYYY-MM-DD". */
export function blockDates(rows) {
  return [...new Set(rows.map((r) => String(r.DAY_STRING || '').trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
}
/** The cleaning rule a side of a block in LUK block `id` carries: listed dates (the file's `dates`, "luk<id>"), 8 to 15. */
export const cleanRule = (id) => [-1, CLEAN.from, CLEAN.to, 0, 0, FLAG.NOT_SUSPENDED | FLAG.TOW, 'luk' + id];

/** TSK's street network → a finder for a LUK segment's line: the network segment with its street and both crossings, else the
 *  network segments of its street that join one crossing to the other (up to 8 of them). → [[lon, lat], ...][] or null */
export function segmentFinder(net) {
  const key = (s, a, b) => s + '|' + Math.min(a, b) + '|' + Math.max(a, b), exact = new Map(), byStreet = new Map();
  for (const n of net) {
    if (!n.paths || !n.paths.length) continue;
    exact.set(key(n.STREETNUMBER, n.CROSSING1, n.CROSSING2), n);
    if (!byStreet.has(n.STREETNUMBER)) byStreet.set(n.STREETNUMBER, []);
    byStreet.get(n.STREETNUMBER).push(n);
  }
  return (seg) => {
    const hit = exact.get(key(seg.STREETNUMBER, seg.CROSSING1, seg.CROSSING2));
    if (hit) return { how: 'exact', paths: hit.paths };
    const pieces = byStreet.get(seg.STREETNUMBER) || [], adj = new Map();
    for (const p of pieces) for (const [a, b] of [[p.CROSSING1, p.CROSSING2], [p.CROSSING2, p.CROSSING1]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push([b, p]); }
    const prev = new Map([[seg.CROSSING1, null]]), queue = [[seg.CROSSING1, 0]];
    while (queue.length) {
      const [c, depth] = queue.shift();
      if (c === seg.CROSSING2) break;
      if (depth >= 8) continue;
      for (const [nb, p] of adj.get(c) || []) if (!prev.has(nb)) { prev.set(nb, [c, p]); queue.push([nb, depth + 1]); }
    }
    if (!prev.has(seg.CROSSING2) || seg.CROSSING1 === seg.CROSSING2) return null;
    const paths = [];
    for (let c = seg.CROSSING2; prev.get(c); c = prev.get(c)[0]) paths.push(...prev.get(c)[1].paths);
    return { how: 'path', paths };
  };
}

// ---------- paid zones (ZPS) ------------------------------------------------------------------------------------------------

const DOW = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
/** "08:00:00" → 8, "05:59:00" (an end) → 6, "07:29:00" → "7:30", "23:59:00" → 24 (city-build.md: whole hours as numbers, minutes
 *  as "H:MM"). */
export function hourOf(t, end = false) {
  const [h, m] = String(t).split(':').map(Number);
  let mins = h * 60 + m + (end && m % 30 === 29 ? 1 : 0);
  if (end && mins === 0) mins = 24 * 60;
  return mins % 60 ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}` : mins / 60;
}
const num = (v) => (typeof v === 'number' ? v : +String(v).split(':')[0] + (String(v).includes(':') ? +String(v).split(':')[1] / 60 : 0));
/** A tariff's charge band in force `at` → { windows: [{ dow, from, to, rate, hol }], max } or { why } when CURB can't show it:
 *  `rate` CZK an hour, `hol` true where the same window is paid on a public holiday too (a PH_only period beside the PH_off one,
 *  or a period with no holiday mark), `max` the longest stay in minutes (0: none). */
export function tariffWindows(tariff, at) {
  const t = Date.parse(at), live = (x) => Date.parse(x.valid_from) <= t && Date.parse(x.valid_to) > t;
  const bands = (tariff && tariff.charge_bands || []).filter(live);
  if (bands.length !== 1) return { why: `${bands.length} charge bands in force` };
  const b = bands[0];
  if (b.free_of_charge) return { why: 'free of charge' };
  const off = new Map(), on = new Map();
  for (const c of b.charges.filter((x) => x.charge_type === 'other' && live(x))) {
    if (!(c.charge_interval > 0)) return { why: 'a charge with no interval' };
    const rate = Math.round(+c.charge / c.charge_interval * 3600 * 100) / 100;
    if (!(rate > 0)) return { why: 'a free period inside the paid hours' };
    for (const p of c.periods_of_time) {
      if (!(p.day_in_week in DOW)) return { why: `a period on "${p.day_in_week}"` };
      const k = `${DOW[p.day_in_week]}|${hourOf(p.start)}|${hourOf(p.end, true)}`;
      if (p.ph !== 'PH_only') off.set(k, rate);
      if (p.ph !== 'PH_off') on.set(k, rate);
    }
  }
  if (!off.size) return { why: 'no paid hours on ordinary days' };
  // windows that meet at the same rate are one ("08:00-19:59" and "20:00-23:59" → 8 to 24)
  const list = [...off.entries()].map(([k, rate]) => { const [d, f, to] = k.split('|'); return { dow: +d, from: isNaN(+f) ? f : +f, to: isNaN(+to) ? to : +to, rate, hol: on.get(k) === rate }; })
    .sort((a, b2) => a.dow - b2.dow || num(a.from) - num(b2.from));
  const windows = [];
  for (const w of list) {
    const p = windows[windows.length - 1];
    if (p && p.dow === w.dow && num(p.to) === num(w.from) && p.rate === w.rate && p.hol === w.hol) p.to = w.to; else windows.push({ ...w });
  }
  return { windows, max: Math.round((b.maximum_duration || 0) / 60) };
}
// A zone's line on the paid card, as parking.praha.eu says who parks in it. The violet zone's signs say "Po-Pá 08-20 h nebo s platným
// parkovacím oprávněním": in its hours a car pays at the meter or online, or holds a permit for the area; out of them anyone parks
// free. CURB's paid kind is that (paid rules in the hours, nothing outside them), and the line names the permit holders.
export const ZONE = {
  blue: { line: 'Blue zone: long-term parking permit holders park with no time limit; visitors pay online for a short stay' },
  violet: { line: 'Violet zone: long-term parking permit holders park with no time limit; anyone else pays at the meter or online, for no longer than the sign allows' },
  orange: { line: 'Orange zone: anyone can pay to park for the time the sign allows, online or at the meter; long-term permits don\'t apply' },
};
export const ZONE_CS = {
  [ZONE.blue.line]: 'Modrá zóna: držitelé dlouhodobého parkovacího oprávnění parkují bez časového omezení; návštěvníci platí online za krátkodobé stání',
  [ZONE.violet.line]: 'Fialová zóna: držitelé dlouhodobého parkovacího oprávnění parkují bez časového omezení; ostatní platí u automatu nebo online, nejdéle na dobu uvedenou na dopravní značce',
  [ZONE.orange.line]: 'Oranžová zóna: zaparkovat může každý na dobu uvedenou na dopravní značce, po zaplacení online nebo u automatu; dlouhodobé parkovací oprávnění zde neplatí',
};
const money = (n) => 'CZK ' + (Number.isInteger(n) ? String(n) : n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** A paid side's rules from its zone and tariff: one rule a window, flag 128 (| 1 where its holidays are paid too), rule[7] the
 *  key of its entry in segments.json `paid` ({ rate, max, zone }), added to `paid` when new. */
export function paidRules(color, tw, paid) {
  return tw.windows.map((w) => {
    const key = `${color[0]}${String(w.rate).replace('.', '_')}-${tw.max}`;
    if (!paid[key]) paid[key] = { rate: money(w.rate), ...(tw.max ? { max: tw.max } : {}), zone: ZONE[color].line };
    return [w.dow, w.from, w.to, 31, 0, FLAG.PAID | (w.hol ? FLAG.NOT_SUSPENDED : 0), 0, key];
  });
}
/** A section's street: its name after the section number ("P10-0105; Vršovická" → "Vršovická"), else its address's. */
export function sectionStreet(p) {
  const m = /^[^;]+;\s*(.+)$/.exec(String(p.name || ''));
  // ("P10-0423; Vinohradská (NN4558)": the unnamed street it runs beside, in brackets, left out)
  return ((m && m[1]) || (p.address && p.address.street_address) || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

// ---------- holidays (zákon č. 245/2000 Sb.: státní svátky and ostatní svátky) ------------------------------------------------

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** The Czech Republic's public holidays (state holidays and other holidays), in English as the page shows them. */
export function holidaysOf(years) {
  const out = {};
  for (const y of years) {
    const e = easter(y);
    Object.assign(out, {
      [`${y}-01-01`]: 'New Year\'s Day', [shift(e, -2)]: 'Good Friday', [shift(e, 1)]: 'Easter Monday', [`${y}-05-01`]: 'Labour Day',
      [`${y}-05-08`]: 'Victory Day', [`${y}-07-05`]: 'Saints Cyril and Methodius Day', [`${y}-07-06`]: 'Jan Hus Day',
      [`${y}-09-28`]: 'Czech Statehood Day', [`${y}-10-28`]: 'Independent Czechoslovak State Day',
      [`${y}-11-17`]: 'Struggle for Freedom and Democracy Day', [`${y}-12-24`]: 'Christmas Eve', [`${y}-12-25`]: 'Christmas Day',
      [`${y}-12-26`]: 'St Stephen\'s Day',
    });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// ---------- the City's facts and words -------------------------------------------------------------------------------------

export const FINE = 'CZK 1,500';   // zákon č. 361/2000 Sb. § 125c odst. 1 písm. k), odst. 7 písm. a): on the spot, up to CZK 1,500
export const CREDIT = 'Block cleaning: Technická správa komunikací hl. m. Prahy, a.s. Paid zones: TSK via Golemio (Operátor ICT). Streets: © OpenStreetMap contributors (ODbL).';
export function cityJson({ bounds, fetched, holidays, neighborhoods = [] }) {
  const read = '2026-12-18';
  return {
    id: 'prague', name: 'Prague', region: 'Czech Republic', tz: 'Europe/Prague', currency: 'CZK',
    center: [50.0755, 14.4378], zoom: 15, bounds,
    languages: ['cs', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: FINE, tow: 'sometimes', fineSource: PAGES.fines,
    fineNote: 'Up to CZK 1,500 on the spot; CZK 2,000 to 5,000 when the City\'s office decides (Act 361/2000 Coll., § 125c). A car left where the street is closed for cleaning can be moved at its owner\'s cost (Act 13/1997 Coll., § 19b)',
    agency: 'Technická správa komunikací hl. m. Prahy (TSK)', scheduleUrl: SOURCES.luk.app,
    kinds: true,
    sources: [
      { name: 'Letní údržba komunikací (LUK): the block cleaning program\'s blocks, street segments and dates (Technická správa komunikací hl. m. Prahy, a.s.)', url: SOURCES.luk.url, page: SOURCES.luk.app,
        license: 'Public data about a public service: free to use with credit (TSK, by email, 18 December 2026)', fetched: fetched.luk },
      { name: 'Uliční síť: TSK\'s street network, read only to find each cleaning segment (Technická správa komunikací hl. m. Prahy, a.s.)', url: SOURCES.net.url,
        license: 'Used only to place the segments on OpenStreetMap\'s streets', fetched: fetched.net },
      { name: 'Parkování API: the paid zones\' sections and tariffs (TSK, served by Golemio, Operátor ICT)', url: SOURCES.golemio.docs, page: SOURCES.golemio.catalog,
        license: 'Terms of use in Prague\'s open data catalogue: no copyrighted work, not a protected database, no personal data', licenseUrl: SOURCES.golemio.catalog, fetched: fetched.golemio },
      { name: 'Streets: OpenStreetMap contributors (Overpass API)', url: SOURCES.osm.page, license: 'ODbL 1.0', derived: true, fetched: fetched.osm },
      { name: 'Parking in the zones: who parks in each colour (parking.praha.eu)', url: PAGES.zones, license: 'City page', fetched: read },
      { name: 'Block cleaning signs: TSK\'s press release of 24 March 2020', url: PAGES.tskSigns, license: 'TSK page', fetched: read },
      { name: 'Fines: Act 361/2000 Coll. on road traffic, § 125c', url: PAGES.fines, license: 'Law', fetched: read },
      { name: 'Moving a car out of a cleaning: Act 13/1997 Coll. on roads, § 19b', url: PAGES.removal, license: 'Law', fetched: read },
      { name: 'Public holidays: Act 245/2000 Coll.', url: PAGES.holidays, license: 'Law', fetched: read },
    ],
    credit: CREDIT, creditUrl: SOURCES.luk.app,
    // the share card, in Czech (scripts/cities/og-city.mjs, at launch): the block cleaning's portable sign
    og: { h1: 'Víte, kde<br>smíte parkovat<br>v Praze', h1Size: 62, sub: 'Blokové čištění a zóny placeného stání v každé ulici,\u00a0s\u00a0upozorněním.',
      from: 'z dat TSK a hl. m. Prahy', no: 'ZÁKAZ<br>ZASTAVENÍ', days: 'ČIŠTĚNÍ KOMUNIKACE', time: '8 <span class="to">–</span> 15', tow: '',
      plate: 'Blokové čištění <em>8:00–15:00</em>' },
    paidNote: 'Pay at the meter or online with the City\'s virtual parking meter (parking.praha.eu), for no longer than the sign allows',
    paidAfterpass: 'Not paying: a fine of up to CZK 1,500 on the spot.',
    words: {
      what: 'parking rules',
      tagline: 'the block cleaning days and paid zones of every street',
      source: 'TSK\'s and the City\'s open data',
      rule: 'Twice a year, in spring and in autumn, TSK cleans each block\'s streets on its own day, 8:00 to 15:00, with no stopping on both sides; the paid zones (blue, violet, orange) charge visitors in their hours.',
      when: 'On the day TSK sets for each block, 8:00 to 15:00, on the portable signs put up about a week before ("Zákaz zastavení", "Čištění komunikace" and the date). The 2026 cleaning ran from April to October; TSK posts the 2027 dates in February or March.',
      afterpass: 'Portable signs go up about a week before. A car left there gets a fine of up to CZK 1,500 and can be moved at its owner\'s cost.',
      dataNotes: 'Block cleaning days are TSK\'s summer maintenance program (LUK), one day a block in spring and one in autumn, on both sides of each street: a segment has no side. Paid zones are TSK\'s sections, served by Golemio, placed on OpenStreetMap streets. A street with both shows its paid zone.',
      alerts: 'Alerts and calendar reminders run on Prague time: a cleaning day gets one alert the evening before and one 30 minutes before 8:00.',
      holidays: 'Block cleaning runs on the dates TSK sets, holidays or not. Most paid zones are free on public holidays; the violet and orange zones charge on them too where their tariffs say so.',
    },
    words_cs: {
      name: 'Praha', nameGen: 'Prahy', nameLoc: 'Praze',   // its genitive, "mapa Prahy", and locative, "v Praze" (city-page.mjs)
      // (the City's and TSK's words: blokové čištění, dodatková tabulka, odtah, provozovatel vozidla, virtuální parkovací hodiny,
      // svátky, never "státní svátky", which leave out Easter and Christmas; a no-break space between thousands, "1 500 Kč")
      tagline: 'dny blokového čištění a zóny placeného stání v každé ulici',
      rule: 'Dvakrát do roka, na jaře a na podzim, čistí TSK ulice po blocích, každý blok ve svůj den od 8:00 do 15:00. Po obou stranách ulice tehdy platí zákaz zastavení. V zónách placeného stání (modrá, fialová, oranžová) parkují návštěvníci ve stanovených hodinách za poplatek.',
      when: 'V den, který TSK určí pro každý blok, od 8:00 do 15:00. Přenosné značky „Zákaz zastavení“ s dodatkovou tabulkou „Čištění komunikace“ a datem se staví zhruba týden předem. Čištění v roce 2026 probíhalo od dubna do října; termíny na rok 2027 zveřejní TSK v únoru nebo v březnu.',
      afterpass: 'Přenosné značky se staví zhruba týden předem. Za auto, které tam zůstane, hrozí pokuta až 1\u00a0500\u00a0Kč a odtah na náklady provozovatele.',
      dataNotes: 'Dny blokového čištění pocházejí z programu letní údržby komunikací TSK (LUK): každý blok má jeden den na jaře a jeden na podzim, vždy pro obě strany ulice, protože úseky TSK strany nerozlišují. Zóny placeného stání jsou úseky TSK z platformy Golemio, umístěné na ulice z OpenStreetMap. Kde platí obojí, mapa ukazuje placenou zónu.',
      alerts: 'Upozornění a připomínky v kalendáři se řídí pražským časem: na den čištění přijde jedno upozornění večer předem a druhé 30 minut před 8:00.',
      holidays: 'Blokové čištění probíhá v termínech, které stanoví TSK, bez ohledu na svátky. Většina zón placeného stání je ve svátky zdarma; ve fialové a oranžové zóně se tam, kde to stanoví tarif, platí i tehdy.',
      source: 'otevřená data TSK a hlavního města Prahy',
      credit: 'Blokové čištění: Technická správa komunikací hl. m. Prahy, a.s. Zóny placeného stání: TSK přes Golemio (Operátor ICT). Ulice: © přispěvatelé OpenStreetMap (ODbL).',
      fineNote: 'Až 1\u00a0500\u00a0Kč na místě; 2\u00a0000 až 5\u00a0000\u00a0Kč ve správním řízení (zákon č. 361/2000 Sb., § 125c). Auto ponechané v ulici uzavřené kvůli čištění může být odtaženo na náklady provozovatele (zákon č. 13/1997 Sb., § 19b)',
      paidNote: 'Plaťte u parkovacího automatu nebo online ve virtuálních parkovacích hodinách (parking.praha.eu), nejdéle na dobu uvedenou na značce',
      paidAfterpass: 'Za nezaplacené stání hrozí pokuta až 1\u00a0500\u00a0Kč na místě.',
      zones: ZONE_CS,
      pages: {
        'Letní údržba komunikací (LUK): the block cleaning program\'s blocks, street segments and dates (Technická správa komunikací hl. m. Prahy, a.s.)': 'Letní údržba komunikací (LUK): bloky, uliční úseky a termíny blokového čištění (Technická správa komunikací hl. m. Prahy, a.s.)',
        'Uliční síť: TSK\'s street network, read only to find each cleaning segment (Technická správa komunikací hl. m. Prahy, a.s.)': 'Uliční síť: uliční síť TSK, použitá jen k nalezení úseků čištění (Technická správa komunikací hl. m. Prahy, a.s.)',
        'Parkování API: the paid zones\' sections and tariffs (TSK, served by Golemio, Operátor ICT)': 'Parkování API: úseky a tarify zón placeného stání (TSK, z Golemia, Operátor ICT)',
        'Streets: OpenStreetMap contributors (Overpass API)': 'Ulice: přispěvatelé OpenStreetMap (Overpass API)',
        'Parking in the zones: who parks in each colour (parking.praha.eu)': 'Parkování v zónách: kdo smí parkovat ve které zóně (parking.praha.eu)',
        'Block cleaning signs: TSK\'s press release of 24 March 2020': 'Značení blokového čištění: tisková zpráva TSK z 24. března 2020',
        'Fines: Act 361/2000 Coll. on road traffic, § 125c': 'Pokuty: zákon č. 361/2000 Sb., o provozu na pozemních komunikacích, § 125c',
        'Moving a car out of a cleaning: Act 13/1997 Coll. on roads, § 19b': 'Odstranění vozidla kvůli čištění: zákon č. 13/1997 Sb., o pozemních komunikacích, § 19b',
        'Public holidays: Act 245/2000 Coll.': 'Svátky: zákon č. 245/2000 Sb.',
        // (a licence, after "Licence:")
        'Public data about a public service: free to use with credit (TSK, by email, 18 December 2026)': 'veřejná data o veřejné službě, volně k užití s uvedením zdroje (TSK, e-mailem 18. prosince 2026)',
        'Used only to place the segments on OpenStreetMap\'s streets': 'použito jen k umístění úseků na ulice z OpenStreetMap',
        'Terms of use in Prague\'s open data catalogue: no copyrighted work, not a protected database, no personal data': 'podmínky užití v katalogu otevřených dat Prahy: neobsahuje autorská díla, není chráněnou databází, neobsahuje osobní údaje',
      },
    },
  };
}

// ---------- build ----------------------------------------------------------------------------------------------------------

const OSM_BOX = [49.9419, 14.2244, 50.1773, 14.7068], OSM_TILES = 5;
const OSM_MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://z.overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter'];
const osmQuery = (s, w, n, e) => `[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]["name"](${s},${w},${n},${e});out geom;`;

async function fetchRetry(urls, opts = {}, tries = 30) {
  for (let i = 1; ; i++) {
    const url = urls[(i - 1) % urls.length];
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url.split('?')[0]}`);
      const text = await r.text();
      if (!/^\s*[[{]/.test(text)) throw new Error(`not JSON from ${url.split('?')[0]}`);
      const j = JSON.parse(text);
      if (j.remark && /error|timed out|runtime/i.test(j.remark)) throw new Error(`Overpass: ${j.remark.slice(0, 120)}`);
      if (j.error) throw new Error(`ArcGIS: ${JSON.stringify(j.error).slice(0, 120)}`);
      return j;
    } catch (e) {
      if (i >= tries) throw e;
      const wait = Math.min(120, 5 * i);
      log(`retry ${i} (${e.message}), ${wait} s`);
      await new Promise((res) => setTimeout(res, wait * 1000));
    }
  }
}
async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(f.replace(/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
/** An ArcGIS layer or table, every row (paged), geometry in WGS 84 where it has one. TSK's services are in S-JTSK (EPSG:5514), and
 *  the server's default transformation to WGS 84 puts them 9 m south-west of where they are (of OpenStreetMap's streets, fitted over
 *  10,351 points: 4.8 m east, 8.0 m north); ESRI's S_JTSK_To_WGS_1984_1 (1623) brings them to within a metre. */
export const DATUM = 1623;
async function arcgisAll(url, fields = '*', geometry = false) {
  const rows = [];
  for (let off = 0; ; off += 1000) {
    const u = `${url}/query?where=1%3D1&outFields=${fields}&orderByFields=OBJECTID&resultOffset=${off}&resultRecordCount=1000&returnGeometry=${geometry}${geometry ? `&outSR=4326&datumTransformation=${DATUM}` : ''}&f=json`;
    const j = await fetchRetry([u]);
    rows.push(...j.features.map((f) => ({ ...f.attributes, ...(f.geometry ? { geometry: f.geometry } : {}) })));
    if (!j.exceededTransferLimit && j.features.length < 1000) return rows;
  }
}
/** Golemio, with the key from the Keychain (only ever in the X-Access-Token header). */
function golemioKey() {
  const k = execFileSync('security', ['find-generic-password', '-a', os.userInfo().username, '-s', 'golemio-api-key', '-w'], { encoding: 'utf8' }).trim();
  if (!k) throw new Error('no golemio-api-key in the Keychain');
  return k;
}
async function golemioAll(url, key) {
  const out = [];
  for (let off = 0; ; off += 5000) {
    const j = await fetchRetry([`${url}&limit=5000&offset=${off}`], { headers: { 'X-Access-Token': key } }, 5);
    const list = Array.isArray(j) ? j : j.features;
    out.push(...list);
    if (list.length < 5000) return out;
  }
}
async function osmTiles(refresh) {
  const [S, W, N, E] = OSM_BOX, els = [];
  for (let la = 0; la < OSM_TILES; la++) for (let lo = 0; lo < OSM_TILES; lo++) {
    const r = (v) => Math.round(v * 1e4) / 1e4;
    const s = r(S + (N - S) * la / OSM_TILES), n = r(S + (N - S) * (la + 1) / OSM_TILES), w = r(W + (E - W) * lo / OSM_TILES), e = r(W + (E - W) * (lo + 1) / OSM_TILES);
    const j = await cached(`${SOURCES.osm.dir}t${la}${lo}.json`, () => fetchRetry(OSM_MIRRORS, { method: 'POST', body: new URLSearchParams({ data: osmQuery(s, w, n, e) }) }), refresh);
    els.push(...(j.elements || []));
  }
  return els;
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r1 = (v) => Math.round(v * 10) / 10;

// placement thresholds
export const LUK_D = 15;          // TSK's centerline and OpenStreetMap's: a few metres apart; 15 m keeps a parallel street out
export const ZPS_D = 22;          // a bay lies along the curb, up to about 12 m from a wide street's centerline, or set back from it
export const LUK_COVER = 0.5;     // a block takes a cleaning list when its segments run along half of it
export const ZPS_COVER = 0.4;     // a side is a zone's when its bays cover 40% of its curb (Camden's MIN_COVER)
export const zpsCover = (m, len) => m / Math.max(len - 20, len / 2);   // the corners have no parking: 10 m at each end
// a bay lies on the side of its street its middle is on; one whose middle is under half a metre from the centreline is drawn along
// the middle of the street, and its side can't be told (where OpenStreetMap tags a side's parking, it agrees with the bay's side
// 91% of the time from 0.5 to 1 m off, 93% from 2 to 5 m; nearer, 1 time in 2)
export const BAY_D = 0.5;

/** A point's nearest block of a list (each with `coords` and `len`), within `maxD` m and inside its length (not past an end,
 *  around a corner): { b, a: along(pt, b.coords) } or null. */
export function nearestBlock(pt, list, maxD) {
  let best = null;
  for (const b of list) { const a = along(pt, b.coords); if (a && a.d <= maxD && a.t > 0.5 && a.t < b.len - 0.5 && (!best || a.d < best.a.d)) best = { b, a }; }
  return best;
}
/** A bay (its polygon's ring) on the blocks of its street: a point every metre of its outline on the nearest block within ZPS_D,
 *  and per block the side its points lie on, on average (L or R looking along the block), and the stretch of curb they span (2 m
 *  or more). → { on: [{ b, side, t0, t1 }], centre: [b] }, `centre` the blocks it lies along the middle of (within BAY_D). */
export function baySides(ring, list) {
  const by = new Map();
  for (const pt of densify([ring], 1)) {
    const h = nearestBlock(pt, list, ZPS_D);
    if (!h) continue;
    if (!by.has(h.b)) by.set(h.b, []);
    by.get(h.b).push(h.a);
  }
  const on = [], centre = [];
  for (const [b, as] of by) {
    const ts = as.map((a) => a.t), t0 = Math.min(...ts), t1 = Math.max(...ts);
    if (as.length < 3 || t1 - t0 < 2) continue;
    const mean = as.reduce((s, a) => s + (a.side === 'L' ? a.d : -a.d), 0) / as.length;
    if (Math.abs(mean) < BAY_D) centre.push(b); else on.push({ b, side: mean > 0 ? 'L' : 'R', t0, t1 });
  }
  return { on, centre };
}

async function main() {
  const refresh = process.argv.includes('--refresh'), now = new Date().toISOString();
  // 1. the inputs
  const dates = await cached('luk-dates.json', () => arcgisAll(`${SOURCES.luk.url}/0`, 'ID,DAY,DAY_STRING,last_edited_date'), refresh);
  const segs = await cached('luk-segments.json', () => arcgisAll(`${SOURCES.luk.url}/1`, 'ID,CROSSING1,CROSSING2,LAPNAME,STREETNUMBER,STREETNAME,last_edited_date'), refresh);
  const lukBlocks = await cached('luk-blocks.json', () => arcgisAll(`${SOURCES.luk.url}/2`, 'ID,OZNACENI,MESTCAST,NUMBER,last_edited_date', true), refresh);
  const net = await cached('streetnet.json', async () => (await arcgisAll(SOURCES.net.url, 'STREETNUMBER,CROSSING1,CROSSING2,STREETLAPNAME', true))
    .map((r) => ({ STREETNUMBER: r.STREETNUMBER, CROSSING1: r.CROSSING1, CROSSING2: r.CROSSING2, paths: r.geometry && r.geometry.paths })), refresh);
  let zps = null, tariffs = null;
  if (refresh || !fs.existsSync(CACHE + 'golemio-parking.json') || !fs.existsSync(CACHE + 'golemio-tariffs.json')) {
    const key = golemioKey();
    zps = await cached('golemio-parking.json', () => golemioAll(SOURCES.golemio.url, key), true);
    tariffs = await cached('golemio-tariffs.json', () => golemioAll(SOURCES.golemio.tariffs, key), true);
  } else {
    zps = JSON.parse(fs.readFileSync(CACHE + 'golemio-parking.json', 'utf8'));
    tariffs = JSON.parse(fs.readFileSync(CACHE + 'golemio-tariffs.json', 'utf8'));
  }
  if (dates.length < 300 || !('DAY_STRING' in dates[0]) || segs.length < 5000 || !('CROSSING1' in segs[0]) || lukBlocks.length < 300 || net.length < 30000)
    throw new Error(`LUK: ${dates.length} dates, ${segs.length} segments, ${lukBlocks.length} blocks, ${net.length} network segments (the service changed?)`);
  if (zps.length < 3000 || !zps[0].properties || !('filter' in zps[0].properties) || tariffs.length < 50)
    throw new Error(`Golemio: ${zps.length} sections, ${tariffs.length} tariffs (the API changed?)`);
  const elements = await osmTiles(refresh);
  // the city districts (městské části: Praha 1 to 22 and the 35 others, OpenStreetMap's admin level 9 inside the City)
  const [S0, W0, N0, E0] = OSM_BOX;
  const admin = await cached(SOURCES.osm.admin, () => fetchRetry(OSM_MIRRORS, { method: 'POST',
    body: new URLSearchParams({ data: `[out:json][timeout:180];relation["boundary"="administrative"]["admin_level"="9"](${S0},${W0},${N0},${E0});out geom;` }) }), refresh);
  log(`LUK ${lukBlocks.length} blocks, ${segs.length} segments, ${dates.length} dates; ${net.length} network segments; ${zps.length} ZPS sections, ${tariffs.length} tariffs; ${elements.length} OpenStreetMap ways`);

  // 2. the streets
  const ways = waysOf(elements), blocks = buildBlocks(ways);
  const byName = new Map();
  for (const b of blocks) { const k = normName(b.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(b); b.len = lineLen(b.coords); }
  const names = [...byName.keys()];
  const candidates = (name) => {
    const k = normName(name);
    const exact = byName.get(k);
    if (exact) return { by: 'name', list: exact };
    const near = k.length > 6 ? names.filter((n) => n.length > 6 && editDistance(k, n) <= 2) : [];
    return { by: near.length ? 'spelling' : 'none', list: near.flatMap((n) => byName.get(n)) };
  };
  log(`${ways.length} named ways → ${blocks.length} blocks`);

  // 3. block cleaning: each segment's line from TSK's network, on the blocks of its street
  const datesOf = new Map();
  for (const r of dates) { if (!datesOf.has(r.ID)) datesOf.set(r.ID, []); datesOf.get(r.ID).push(r); }
  const lists = {}, lukById = new Map(lukBlocks.map((b) => [b.ID, b]));
  for (const [id, rows] of datesOf) lists['luk' + id] = blockDates(rows);
  const find = segmentFinder(net);
  const lukOn = new Map(), lukSkip = { unnamed: [], noLine: [], noStreet: [], notPlaced: [], noDates: [] }, lukHow = { exact: 0, path: 0, name: 0, spelling: 0 };
  for (const s of segs) {
    if (unnamed(s.STREETNAME)) { lukSkip.unnamed.push(`${s.STREETNAME} (${s.LAPNAME})`); continue; }
    if (!lists['luk' + s.ID]) { lukSkip.noDates.push(`${s.STREETNAME} (block ${s.ID})`); continue; }
    const line = find(s);
    if (!line) { lukSkip.noLine.push(`${titleCase(s.STREETNAME)} (${s.LAPNAME})`); continue; }
    const c = candidates(s.STREETNAME);
    if (!c.list.length) { lukSkip.noStreet.push(`${titleCase(s.STREETNAME)} (${s.LAPNAME})`); continue; }
    const hits = new Map();
    for (const pt of densify(line.paths, 4)) {
      const h = nearestBlock(pt, c.list, LUK_D);
      if (!h) continue;
      if (!hits.has(h.b)) hits.set(h.b, []);
      hits.get(h.b).push(h.a.t);
    }
    let placed = 0;
    for (const [b, ts] of hits) {
      if (ts.length < 3) continue;
      if (!lukOn.has(b.id)) lukOn.set(b.id, new Map());
      const m = lukOn.get(b.id);
      if (!m.has(s.ID)) m.set(s.ID, []);
      m.get(s.ID).push([Math.min(...ts), Math.max(...ts)]);
      placed++;
    }
    if (!placed) { lukSkip.notPlaced.push(`${titleCase(s.STREETNAME)} (${s.LAPNAME})`); continue; }
    lukHow[line.how]++; lukHow[c.by]++;
  }
  const blockById = new Map(blocks.map((b) => [b.id, b])), cleanOf = new Map();
  let lukPartial = 0;
  for (const [bid, m] of lukOn) {
    const b = blockById.get(bid), ids = [];
    for (const [id, st] of m) { if (covered(st, b.len) >= LUK_COVER * b.len) ids.push(id); else lukPartial++; }
    if (ids.length) cleanOf.set(bid, ids.sort((a, z) => a - z));
  }
  log(`cleaning: ${cleanOf.size} blocks from ${segs.length - Object.values(lukSkip).reduce((t, v) => t + v.length, 0)} placed segments`, lukHow,
    '; skipped', Object.fromEntries(Object.entries(lukSkip).map(([k, v]) => [k, v.length])), `; ${lukPartial} list placements under half a block`);

  // 4. paid zones: each section's bays on the block sides of its street (its outline, the section's share of the street on both
  // sides, tells no side)
  const tariffById = new Map(tariffs.map((t) => [t.id, t])), twCache = new Map();
  const zpsSkip = { bus: [], tariff: [], noStreet: [], alongCentre: [], notPlaced: [] };
  const bays = { all: 0, reserved: 0, empty: 0, placed: 0, alongCentre: 0, notPlaced: 0 };
  const zpsOn = new Map();   // "<block>|<L|R>" → [{ cls, color, tw, t0, t1 }]
  for (const f of zps) {
    const p = f.properties || {};
    if (/^BUS-/i.test(p.name || '')) { zpsSkip.bus.push(p.name); continue; }
    if (!ZONE[p.filter]) { zpsSkip.tariff.push(`${p.name}: zone "${p.filter}"`); continue; }
    if (!twCache.has(p.tariff)) twCache.set(p.tariff, tariffById.has(p.tariff) ? tariffWindows(tariffById.get(p.tariff), now) : { why: 'no tariff' });
    const tw = twCache.get(p.tariff);
    if (tw.why) { zpsSkip.tariff.push(`${p.name}: ${tw.why}`); continue; }
    const street = sectionStreet(p), c = candidates(street);
    if (!c.list.length) { zpsSkip.noStreet.push(`${p.name}`); continue; }
    let placed = 0, centre = 0;
    for (const s of (p.space && p.space.features) || []) {
      const sp = s.properties || {}, g = s.geometry;
      bays.all++;
      if (sp.access_dedicated_to) { bays.reserved++; continue; }   // disabled drivers' and coaches' bays: not the zone's
      if (!(sp.capacity > 0)) { bays.empty++; continue; }          // a bay with no spaces
      const r = g && g.type === 'Polygon' ? baySides(g.coordinates[0], c.list) : { on: [], centre: [] };
      for (const x of r.on) {
        const k = x.b.id + '|' + x.side;
        if (!zpsOn.has(k)) zpsOn.set(k, []);
        zpsOn.get(k).push({ cls: `${p.filter}|${p.tariff}`, color: p.filter, tw, t0: x.t0, t1: x.t1, name: p.name });
      }
      if (r.on.length) { bays.placed++; placed++; } else if (r.centre.length) { bays.alongCentre++; centre++; } else bays.notPlaced++;
    }
    if (!placed) (centre ? zpsSkip.alongCentre : zpsSkip.notPlaced).push(p.name);
  }
  const paid = {}, paidOf = new Map();
  let zpsThin = 0, zpsMixed = 0;
  for (const [k, list] of zpsOn) {
    const b = blockById.get(k.split('|')[0]), by = new Map();
    for (const x of list) { if (!by.has(x.cls)) by.set(x.cls, []); by.get(x.cls).push(x); }
    const ranked = [...by.values()].map((xs) => ({ xs, m: covered(xs.map((x) => [x.t0, x.t1]), b.len) })).sort((p, q) => q.m - p.m);
    if (zpsCover(ranked[0].m, b.len) < ZPS_COVER) { zpsThin++; continue; }
    if (ranked[1] && zpsCover(ranked[1].m, b.len) >= 0.25) zpsMixed++;
    const top = ranked[0].xs[0];
    paidOf.set(k, { color: top.color, rules: paidRules(top.color, top.tw, paid) });
  }
  log(`zones: ${paidOf.size} paid sides (${zpsThin} sides under ${ZPS_COVER * 100}% of their curb left out, ${zpsMixed} with a second zone or tariff on a quarter of it)`,
    '; bays', bays, '; sections skipped', Object.fromEntries(Object.entries(zpsSkip).map(([k, v]) => [k, v.length])));

  // 5. the sides: a paid side its zone's rules, every other side of a cleaned block the cleaning
  const hoodPolys = admin ? (admin.elements || []).filter((e) => e.type === 'relation' && e.tags && e.tags.name).map((e) => ({ name: e.tags.name,
    rings: (e.members || []).filter((m) => m.type === 'way' && m.role === 'outer' && m.geometry).map((m) => m.geometry.map((q) => [q.lon, q.lat])) })) : [];
  for (const h of hoodPolys) h.ring = joinRings(h.rings);   // a district's outer ways, end to end, as closed rings
  const hoodAt = (pt) => (hoodPolys.find((h) => h.ring.some((r) => inRing(pt, r))) || {}).name || '';
  const out = [], paidWithClean = { sides: 0, blocks: new Set() };
  const ids = new Set([...cleanOf.keys(), ...[...paidOf.keys()].map((k) => k.split('|')[0])]);
  let ruleCount = 0;
  for (const id of ids) {
    const b = blockById.get(id), clean = cleanOf.get(id) || [], d = [];
    for (const lr of ['L', 'R']) {
      const pz = paidOf.get(id + '|' + lr);
      if (pz) { d.push([lr, compass(b.coords, lr, xy) + ' side', pz.rules]); if (clean.length) { paidWithClean.sides++; paidWithClean.blocks.add(id); } continue; }
      if (clean.length) d.push([lr, compass(b.coords, lr, xy) + ' side', clean.map(cleanRule)]);
    }
    if (!d.length) continue;
    ruleCount += d.reduce((t, x) => t + x[2].length, 0);
    const mid = b.coords[Math.floor(b.coords.length / 2)], h = hoodAt(mid);
    out.push({ c: id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const usedLists = new Set(out.flatMap((x) => x.d.flatMap((s) => s[2].filter((r) => r[0] === -1).map((r) => r[6]))));
  for (const k of Object.keys(lists)) if (!usedLists.has(k)) delete lists[k];
  const sideCount = out.reduce((t, x) => t + x.d.length, 0);
  const kindOfSide = (rules) => (rules.every((r) => r[5] & FLAG.PAID) ? 'paid' : 'cleaning');
  const byKind = tally(out.flatMap((x) => x.d), (s) => kindOfSide(s[2]));
  log(`${out.length} blocks, ${sideCount} sides`, byKind, `, ${ruleCount} rules, ${Object.keys(lists).length} date lists`);

  // the welcome card's neighborhoods: the city districts (městské části), framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const hoods = Object.entries(byHood).filter(([, pts]) => pts.length >= 20).sort(([a], [z]) => a.localeCompare(z, 'cs', { numeric: true })).map(([n, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((a, z) => a - z), atq = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: n, bbox: [atq(lo, 0.02), atq(la, 0.02), atq(lo, 0.98), atq(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // 6. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.luk.app, SOURCES.golemio.catalog, SOURCES.osm.page],
      // the streets are OpenStreetMap's: this file is a derived database, offered under the ODbL (docs/multi-city/europe.md)
      license: 'Block cleaning: Technická správa komunikací hl. m. Prahy, a.s. (public data about a public service, credited). Paid zones: TSK via Golemio, Operátor ICT (Prague\'s open data catalogue: no copyrighted work, not a protected database). Streets: © OpenStreetMap contributors, ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/); this file is offered under the ODbL.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = OpenStreetMap end node ids; a cleaning side has one rule on listed dates (`dates`, "luk<TSK block id>"), 8 to 15, flags 1 | 2; a paid side its zone\'s paid hours, flag 128 (| 1 where they hold on holidays), rule[7] a key of `paid`' },
    dates: lists, paid, b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays: holidaysOf([2026, 2027]), neighborhoods: hoods,
    fetched: { luk: fetched('luk-dates.json'), net: fetched('streetnet.json'), golemio: fetched('golemio-parking.json'), osm: fetched(`${SOURCES.osm.dir}t00.json`) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const allDates = Object.values(lists).flat().sort();
  const report = {
    generated, preview: true,
    in: { lukBlocks: lukBlocks.length, lukBlockIds: lukById.size, segments: segs.length, dateRows: dates.length, blocksWithDates: datesOf.size,
      dateRange: [dates.map((r) => r.DAY_STRING).sort()[0], dates.map((r) => r.DAY_STRING).sort().pop()],
      lukEdited: new Date(Math.max(...[...dates, ...segs].map((r) => r.last_edited_date || 0))).toISOString().slice(0, 10),
      networkSegments: net.length, zpsSections: zps.length, zpsByColour: tally(zps, (f) => f.properties.filter), tariffs: tariffs.length,
      osmWays: elements.length, namedWays: ways.length, osmBlocks: blocks.length, districts: hoodPolys.length },
    cleaning: {
      rule: 'TSK, 18 December 2026: no stopping 8:00 to 15:00 on each block\'s dates, both sides (a segment has no side). Every rule carries flags 1 (TSK\'s own dates: a holiday never stops one) and 2 (a car in the way can be removed, Act 13/1997 Coll. § 19b).',
      placement: `Each segment's line from TSK's street network (its street and both crossings; else the network segments of its street joining them), a point every 4 m on the OpenStreetMap block of its street nearest within ${LUK_D} m; a block takes a LUK block's dates where its segments run along ${LUK_COVER * 100}% of it, on both sides.`,
      segments: { placed: lukHow, skipped: Object.fromEntries(Object.entries(lukSkip).map(([k, v]) => [k, v.length])),
        unnamedNote: 'NN streets are TSK\'s unnamed streets (housing estates\' access roads): OpenStreetMap has no name to match them to',
        examples: Object.fromEntries(Object.entries(lukSkip).map(([k, v]) => [k, v.slice(0, 12)])) },
      listsUnderHalfABlock: lukPartial, blocks: cleanOf.size, upcoming: allDates.filter((x) => x >= now.slice(0, 10)).length,
      lastDate: allDates[allDates.length - 1] || null,
      onPaidSides: { sides: paidWithClean.sides, blocks: paidWithClean.blocks.size, note: 'A paid side carries its zone\'s rules only: the page has no view for a paid side with a cleaning day (prague.md, open questions)' },
    },
    zones: {
      placement: `Each section's bays (its parking spaces, a polygon per stretch of curb; not its outline, the section's share of the street across both sides), a point every metre of each, on the OpenStreetMap block of its street (the section's name) nearest within ${ZPS_D} m, on the side where its points lie on average; a bay whose middle is under ${BAY_D} m from the centreline is drawn along the middle of the street and left out; a side is a zone's where the bays of one zone and tariff cover ${ZPS_COVER * 100}% of its curb (its length less 20 m). Bays for disabled drivers or coaches, and bays with no spaces, are not the zone's.`,
      bays,
      skipped: Object.fromEntries(Object.entries(zpsSkip).map(([k, v]) => [k, v.length])), examples: Object.fromEntries(Object.entries(zpsSkip).map(([k, v]) => [k, v.slice(0, 12)])),
      sidesUnderCover: zpsThin, sidesWithSecondZone: zpsMixed, paidSides: paidOf.size, byColour: tally([...paidOf.values()], (x) => x.color),
      paidEntries: Object.keys(paid).length,
      tariffsNotShown: [...twCache.entries()].filter(([, v]) => v.why).map(([k, v]) => `${k}: ${v.why}`),
    },
    out: { blocks: out.length, sides: sideCount, byKind, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount, dateLists: Object.keys(lists).length,
      neighborhoods: hoods.length, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, source: PAGES.holidays, rule: 'Czech public holidays (Act 245/2000 Coll.). They never stop block cleaning (TSK sets its dates); a zone\'s paid hours stop on them unless its tariff charges on public holidays too (flag 1).' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/prague/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

/** Outer ways of a boundary → closed rings: ways joined end to end where they meet. */
export function joinRings(ways) {
  const left = ways.map((w) => w.slice()), rings = [];
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  while (left.length) {
    let ring = left.shift();
    for (let guard = 0; guard < 5000 && !same(ring[0], ring[ring.length - 1]); guard++) {
      const end = ring[ring.length - 1], i = left.findIndex((w) => same(w[0], end) || same(w[w.length - 1], end));
      if (i < 0) break;
      const w = left.splice(i, 1)[0];
      ring = ring.concat((same(w[0], end) ? w : w.slice().reverse()).slice(1));
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
