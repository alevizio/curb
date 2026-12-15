#!/usr/bin/env node
// Stockholm for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/stockholm.md).
//
// What the City publishes, and what this build reads (Stockholms stad, Trafikkontoret; "Datainnehåll i dessa tjänster får
// vidareutnyttjas fritt och tillhandahållas licensfritt om inget annat anges", openstreetgs.stockholm.se):
//
//   Servicedagar (LTF-Tolken, openparking.stockholm.se/LTF-Tolken/v1/servicedagar/all): every local traffic order that bans
//   parking on a stretch of curb for its service time (servicetid: street cleaning or snow clearing), one line each, drawn on
//   the side of the street it applies to: its weekday, hours, season (START_MONTH/DAY to END_MONTH/DAY), odd or even ISO weeks
//   (ODD_EVEN), the street, the city district and a link to the order in Transportstyrelsen's register (RDT). In the inner city
//   the service time is usually one night a week, 00:00 to 06:00; in the outer areas a weekday, 08:00 to 16:00, often from
//   1 November to 15 May. The City's page says the ban holds on public holidays and the days before them too, so no rule here
//   stops on a holiday (flag 1).
//
// The streets are OpenStreetMap's (ODbL 1.0, Overpass API): named highways, cut into blocks where another street meets them
// (as Camden's build). Each line goes on the block of its own street nearest to it, on the side it lies (left or right looking
// along the block), over the stretch of curb it covers; a line along several blocks is shared among them. A side keeps the rules
// of its lines, each kept where it covers enough of the curb (MIN_RULE_M, MIN_RULE_SHARE): a side with two service days on
// different stretches shows both, the stricter reading.
//
// A rule's season is its months (segments.json `months`) and, when it starts or ends inside a month (1 November to 15 May),
// the days too (the rule's 9th element, "MM-DD/MM-DD", after 0 for no dates and 0 for no rate: lib/city.js). Odd or even weeks are listed dates (the file's `dates`),
// and so is an order that ends (VALID_TO).
//
// Run: node scripts/cities/stockholm.mjs [--refresh]   (inputs cached in private/cache/stockholm/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compass } from './santa-monica.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/stockholm/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/stockholm/';
const log = (...a) => console.error('[stockholm]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

// The streets: named highways over the City (59.226 to 59.425 N, 17.79 to 18.2 E), from a public Overpass instance, in 16
// tiles (the whole box at once times out); overpass-api.de and the mail.ru mirror answer, others were down on 15 December
const OSM_BOX = [59.226, 17.79, 59.425, 18.2], OSM_TILES = 4;
const OSM_MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const osmQuery = (s, w, n, e) => `[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]["name"](${s},${w},${n},${e});out geom;`;
export const SOURCES = {
  service: { url: 'https://openparking.stockholm.se/LTF-Tolken/v1/servicedagar/all?outputFormat=json', file: 'servicedagar.json',
    page: 'https://openparking.stockholm.se/Home/Parking' },
  terms: 'https://openstreetgs.stockholm.se/home/',
  osm: { dir: 'osm-tiles/', page: 'https://www.openstreetmap.org/copyright' },
};
export const PAGES = {
  service: 'https://parkering.stockholm/parkeringsregler/servicetider/',
  serviceEn: 'https://parkering.stockholm/en/parking-regulations/scheduled-street-maintenance/',
  fines: 'https://parkering.stockholm/felparkering/parkeringsanmarkning/',
  move: 'https://parkering.stockholm/felparkering/fordonsflytt/',
  holidays: 'https://parkering.stockholm/parkeringsregler/parkering-pa-helger/',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
};

// ---------- a line's rule -----------------------------------------------------------------------------------------

const WEEKDAY = { söndag: 0, måndag: 1, tisdag: 2, onsdag: 3, torsdag: 4, fredag: 5, lördag: 6 };
/** "800" or 800 → 8, 830 → "8:30", 0 → 0, 2400 → 24 (city-build.md: whole hours as numbers, minutes as "H:MM"); null when unreadable */
export function hourOf(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 2400 || n % 100 > 59) return null;
  const h = Math.floor(n / 100), m = n % 100;
  return m ? `${h}:${String(m).padStart(2, '0')}` : h;
}
const DIM = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];   // days in each month (February at its longest)
const pad = (n) => String(n).padStart(2, '0');
/**
 * A line's season → { months: the bit mask of every month it touches (bit 0 = January; 0 = all year), days: "MM-DD/MM-DD" when
 * it starts or ends inside a month, else null }. 1 November to 15 May → { months: November to May, days: "11-01/05-15" }.
 */
export function seasonOf(p) {
  if (p.START_MONTH == null || p.END_MONTH == null) return { months: 0, days: null };
  const sm = +p.START_MONTH, sd = +p.START_DAY || 1, em = +p.END_MONTH, ed = +p.END_DAY || DIM[em - 1];
  if (!(sm >= 1 && sm <= 12 && em >= 1 && em <= 12)) return { months: 0, days: null };
  // the months from its first to its last, through the new year (one that ends the day before it starts touches all twelve)
  let months = 0;
  for (let m = sm, n = 0; n < 12; m = (m % 12) + 1, n++) { months |= 1 << (m - 1); if (m === em && (n > 0 || sd <= ed)) break; }
  const whole = sd === 1 && (ed === DIM[em - 1] || (em === 2 && ed === 28));
  if (whole && months === 4095) return { months: 0, days: null };   // every day of the year: all year
  return { months, days: whole ? null : `${pad(sm)}-${pad(sd)}/${pad(em)}-${pad(ed)}` };
}
/** One API line's properties → { dow, from, to, months, days, parity ('odd' | 'even' | null), until ('YYYY-MM-DD' | null) } or { why } */
export function ruleOf(p) {
  const dow = WEEKDAY[String(p.START_WEEKDAY || '').trim().toLowerCase()];
  if (dow == null) return { why: `weekday "${p.START_WEEKDAY}"` };
  const from = hourOf(p.START_TIME), to0 = hourOf(p.END_TIME);
  if (from == null || to0 == null) return { why: `hours "${p.START_TIME}-${p.END_TIME}"` };
  const to = to0 === 0 && from !== 0 ? 24 : to0;   // a window ending at midnight
  if (from === to) return { why: `empty window "${p.START_TIME}-${p.END_TIME}"` };
  const { months, days } = seasonOf(p);
  const oe = String(p.ODD_EVEN || '').toLowerCase();
  const parity = /udda/.test(oe) ? 'odd' : /jämna/.test(oe) ? 'even' : null;
  // VALID_TO: the order's last moment, midnight Stockholm time written in UTC ("2027-01-08T23:00:00Z" = 9 January 00:00): it
  // applies through the day before
  const until = p.VALID_TO ? new Date(Date.parse(p.VALID_TO) + 3 * 36e5 - 864e5).toISOString().slice(0, 10) : null;
  return { dow, from, to, months, days, parity, until };
}

// ---------- dates: ISO weeks, holidays, listed dates ---------------------------------------------------------------

const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
/** The ISO 8601 week number of a date ("2026-12-15" → 51), the week Swedish signs and calendars count. */
export function isoWeek(iso) {
  const d = new Date(iso + 'T00:00:00Z'), day = (d.getUTCDay() + 6) % 7;   // Monday 0
  d.setUTCDate(d.getUTCDate() - day + 3);                                  // that week's Thursday names its year
  return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
const inDays = (days, iso) => { if (!days) return true; const [a, b] = days.split('/'), k = iso.slice(5); return a <= b ? k >= a && k <= b : k >= a || k <= b; };
/** The dates a rule on listed dates runs, from `from` through `to` (ISO dates): its weekday, its season (months and days), its
 *  odd or even ISO weeks, until the order ends. */
export function listedDates(r, from, to) {
  const out = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) {
    const iso = isoOf(t), d = new Date(t);
    if (d.getUTCDay() !== r.dow) continue;
    if (r.months && !(r.months & (1 << d.getUTCMonth()))) continue;
    if (!inDays(r.days, iso)) continue;
    if (r.parity && (isoWeek(iso) % 2 === 1) !== (r.parity === 'odd')) continue;
    if (r.until && iso > r.until) continue;
    out.push(iso);
  }
  return out;
}
// Easter Sunday (the Gregorian computus), as "YYYY-MM-DD"
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${pad(mo)}-${pad(da)}`;
}
const shift = (iso, n) => isoOf(Date.parse(iso + 'T12:00:00Z') + n * 864e5);
const saturdayIn = (y, mo, d0) => { for (let d = d0; d < d0 + 7; d++) { const iso = `${y}-${pad(mo)}-${pad(d)}`; if (new Date(iso + 'T12:00:00Z').getUTCDay() === 6) return iso; } return null; };
/** Sweden's public holidays (helgdagar, lag 1989:253) as the City's page lists them for parking: { "2026-12-25": "Juldagen", ... }.
 *  Midsommardagen is the Saturday from 20 to 26 June, Alla helgons dag the Saturday from 31 October to 6 November. */
export function holidaysOf(years) {
  const out = {};
  for (const y of years) {
    const e = easter(y);
    Object.assign(out, {
      [`${y}-01-01`]: 'Nyårsdagen', [`${y}-01-06`]: 'Trettondedag jul', [shift(e, -2)]: 'Långfredagen', [e]: 'Påskdagen',
      [shift(e, 1)]: 'Annandag påsk', [`${y}-05-01`]: 'Första maj', [shift(e, 39)]: 'Kristi himmelsfärdsdag', [`${y}-06-06`]: 'Sveriges nationaldag',
      [saturdayIn(y, 6, 20)]: 'Midsommardagen',
      [new Date(`${y}-10-31T12:00:00Z`).getUTCDay() === 6 ? `${y}-10-31` : saturdayIn(y, 11, 1)]: 'Alla helgons dag',
      [`${y}-12-25`]: 'Juldagen', [`${y}-12-26`]: 'Annandag jul',
    });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

// ---------- geometry (metres around Stockholm) ---------------------------------------------------------------------

const LAT0 = 59.33, LON0 = 18.06, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111250;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** A point against a line: the distance to it, how far along it the nearest point is (m), and which side ('L' or 'R' looking
 *  from the line's first point to its last). */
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
/** A line's points every `step` metres (its own vertices included), parts of a MultiLineString one after the other. */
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

// ---------- streets: OpenStreetMap ways cut into blocks (as scripts/cities/camden.mjs) ---------------------------------

const RANK = { motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, unclassified: 4, residential: 3, living_street: 2, road: 2, service: 1, pedestrian: 0 };
const rankOf = (hw) => RANK[String(hw || '').replace(/_link$/, '')] ?? 0;
/** A street name to compare the City's with OpenStreetMap's: case, accents, "S:t" and "Sankt", dots and dashes left out. */
export const normName = (s) => String(s || '').toLowerCase().replace(/\bs:t\b/g, 'sankt').replace(/\bs:ta\b/g, 'sankta').replace(/æ/g, 'ae')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'.,:-]/g, ' ').replace(/\s+/g, ' ').trim();
/** Edit distance, for a name spelled a letter or two apart ("Mickelbergsvägen" and OpenStreetMap's "Mickelsbergsvägen"). */
export function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Named ways → blocks: each street from one junction to the next (a node where three way ends meet, or where the name
 *  changes), the ways of one street drawn end to end joined. → [{ id: 'o<node>-<node>', name, highway, nodes, coords, ends }] */
export function buildBlocks(ways) {
  const deg = new Map(), names = new Map();
  for (const w of ways) w.nodes.forEach((n, i) => {
    const end = i === 0 || i === w.nodes.length - 1;
    deg.set(n, (deg.get(n) || 0) + (end ? 1 : 2));
    if (!names.has(n)) names.set(n, new Map());
    const m = names.get(n); m.set(w.name, Math.max(m.get(w.name) ?? -1, rankOf(w.highway)));
  });
  const cut = (n) => deg.get(n) !== 2 || names.get(n).size > 1;
  const pieces = [];
  for (const w of ways) {
    let start = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      if (i < w.nodes.length - 1 && !cut(w.nodes[i])) continue;
      pieces.push({ name: w.name, highway: w.highway, nodes: w.nodes.slice(start, i + 1), coords: w.coords.slice(start, i + 1) });
      start = i;
    }
  }
  const at = new Map();
  pieces.forEach((p, i) => { for (const n of [p.nodes[0], p.nodes[p.nodes.length - 1]]) { if (!at.has(n)) at.set(n, []); at.get(n).push(i); } });
  const used = new Uint8Array(pieces.length), blocks = [];
  const nextAt = (n, from) => (cut(n) ? null : (at.get(n) || []).find((j) => j !== from && !used[j] && pieces[j].name === pieces[from].name) ?? null);
  const crossAt = (n, own) => [...(names.get(n) || new Map()).entries()].filter(([nm]) => nm !== own)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv'))[0]?.[0] || '';
  for (let i = 0; i < pieces.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    let nodes = pieces[i].nodes.slice(), coords = pieces[i].coords.slice(), hw = pieces[i].highway;
    for (const forward of [true, false]) {
      for (let guard = 0; guard < 500; guard++) {
        const n = forward ? nodes[nodes.length - 1] : nodes[0], j = nextAt(n, i);
        if (j == null) break;
        used[j] = 1;
        let pn = pieces[j].nodes, pc = pieces[j].coords;
        if (forward !== (pn[0] === n)) { pn = pn.slice().reverse(); pc = pc.slice().reverse(); }
        if (forward) { nodes = nodes.concat(pn.slice(1)); coords = coords.concat(pc.slice(1)); }
        else { nodes = pn.slice(0, -1).concat(nodes); coords = pc.slice(0, -1).concat(coords); }
        if (rankOf(pieces[j].highway) > rankOf(hw)) hw = pieces[j].highway;
      }
    }
    blocks.push({ name: pieces[i].name, highway: hw, nodes, coords, ends: [crossAt(nodes[0], pieces[i].name), crossAt(nodes[nodes.length - 1], pieces[i].name)] });
  }
  const seen = new Map();
  for (const b of blocks) {
    const a = b.nodes[0], z = b.nodes[b.nodes.length - 1], base = 'o' + Math.min(a, z) + '-' + Math.max(a, z);
    const k = (seen.get(base) || 0) + 1;
    seen.set(base, k);
    b.id = k === 1 ? base : base + '-' + k;
  }
  return blocks;
}
/** OpenStreetMap's ways (Overpass `out geom`, the tiles together) → [{ id, name, highway, nodes, coords }], once each, without
 *  driveways, parking aisles and other service ways no one parks along. */
export function waysOf(elements) {
  const SKIP_SERVICE = new Set(['driveway', 'parking_aisle', 'parking', 'emergency_access', 'garages', 'drive-through']);
  const seen = new Set();
  return (elements || []).filter((e) => e.type === 'way' && e.tags && e.tags.name && e.geometry && e.nodes && e.nodes.length === e.geometry.length
    && !(e.tags.highway === 'service' && SKIP_SERVICE.has(e.tags.service)) && e.tags.area !== 'yes' && !seen.has(e.id) && seen.add(e.id))
    .map((e) => ({ id: e.id, name: e.tags.name.trim(), highway: e.tags.highway, nodes: e.nodes, coords: e.geometry.map((g) => [g.lon, g.lat]) }));
}

// ---------- each line on its block side -----------------------------------------------------------------------------

export const MAX_D = 30;          // a line lies on the curb, up to about 15 m from a wide street's centerline; 30 m leaves room
export const UNNAMED_D = 8;       // a line with no street name: only a street this close (a narrow street's curb, not a car park)
/**
 * A line on the blocks of its street: each point of it (every 4 m) on the nearest block of the same name within `maxD`, inside
 * that block's length (not past its ends, around a corner); the points on one block give its side (most of them) and the
 * stretch of curb ([t0, t1], m along the block). → [{ b, side, t0, t1, d }] (one per block it runs along, 8 m or more).
 */
export function placeLine(points, blocks, maxD = MAX_D) {
  const on = new Map();
  for (const pt of points) {
    let best = null;
    for (const b of blocks) {
      const a = along(pt, b.coords);
      if (!a || a.d > maxD || a.t <= 0.5 || a.t >= b.len - 0.5) continue;
      if (!best || a.d < best.a.d) best = { b, a };
    }
    if (!best) continue;
    if (!on.has(best.b)) on.set(best.b, []);
    on.get(best.b).push(best.a);
  }
  const out = [];
  for (const [b, hits] of on) {
    const t0 = Math.min(...hits.map((h) => h.t)), t1 = Math.max(...hits.map((h) => h.t));
    if (t1 - t0 < 8 && hits.length < 3) continue;
    const L = hits.filter((h) => h.side === 'L').length, ds = hits.map((h) => h.d).sort((x, y) => x - y);
    out.push({ b, side: L * 2 >= hits.length ? 'L' : 'R', t0, t1, d: ds[Math.floor(ds.length / 2)], split: L > 0 && L < hits.length ? Math.min(L, hits.length - L) / hits.length : 0 });
  }
  return out;
}
// A rule is kept on a side where its lines cover MIN_RULE_M of curb, or MIN_RULE_SHARE of the side's (a motorcycle bay's 5 m of
// a long block is the bay's rule, not the block's)
export const MIN_RULE_M = 15, MIN_RULE_SHARE = 0.25;

// ---------- the rule tuples (docs/multi-city/city-build.md) ---------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1 };
const listName = (r) => `${['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][r.dow]}-${r.parity || 'until-' + r.until}${r.months ? '-m' + r.months : ''}${r.days ? '-' + r.days.replace(/[^0-9]/g, '') : ''}`;
/** A rule → its segments.json tuple: a weekly rule [dow, from, to, 31, months, 1] (with [0, 0, "MM-DD/MM-DD"] after it when the
 *  season starts or ends inside a month: no dates, no rate, the season's days), or a rule on listed dates [-1, from, to, 0, 0, 1, "<list>"] for odd or even weeks and an
 *  order that ends. `lists` collects the lists (name → dates). */
export function tupleOf(r, lists, from, to) {
  if (r.parity || r.until) {
    const name = listName(r);
    if (!lists[name]) lists[name] = listedDates(r, from, to);
    return [-1, r.from, r.to, 0, 0, FLAG.NOT_SUSPENDED, name];
  }
  return r.days ? [r.dow, r.from, r.to, 31, r.months, FLAG.NOT_SUSPENDED, 0, 0, r.days] : [r.dow, r.from, r.to, 31, r.months, FLAG.NOT_SUSPENDED];
}
const ruleKey = (r) => [r.dow, r.from, r.to, r.months, r.days || '', r.parity || '', r.until || ''].join('|');
/** Whether rule `a` runs only when rule `b` does: the same weekday and hours, and `b` every week all year, or in the same
 *  season every week while `a` is odd or even weeks or ends. */
export const within = (a, b) => a.dow === b.dow && String(a.from) === String(b.from) && String(a.to) === String(b.to) && !b.parity && !b.until
  && (!b.months || (b.months === a.months && (b.days || '') === (a.days || '') && (a.parity || a.until))) && ruleKey(a) !== ruleKey(b);

// ---------- the City's facts and words -------------------------------------------------------------------------------------

export const FINE = 'SEK 1,100';   // "Parkering där det inte är tillåtet att parkera": the City's table (PAGES.fines)
export function cityJson({ bounds, fetched, holidays, neighborhoods = [] }) {
  const read = '2026-12-15';
  return {
    id: 'stockholm', name: 'Stockholm', region: 'Sweden', tz: 'Europe/Stockholm',
    center: [59.3165, 18.0715], zoom: 15, bounds,   // Södermalm: inner city nights and its daytime streets
    languages: ['sv', 'en'],
    neighborhoods,
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: FINE, tow: 'sometimes', fineSource: PAGES.fines,
    fineNote: 'A car that blocks the work can also be moved: from SEK 2,750 to the City\'s pound, SEK 3,450 for a move at once',
    agency: 'Stockholms stad, Trafikkontoret', scheduleUrl: PAGES.serviceEn,
    sources: [
      { name: 'Servicedagar: the City of Stockholm\'s parking API (Trafikkontoret, LTF-Tolken)', url: SOURCES.service.page, license: 'Free to reuse, no licence (Stockholms stad)', fetched: fetched.service },
      // derived: segments.json's blocks are this source's ways, so the file is offered under its licence (its _meta.license)
      { name: 'Streets: OpenStreetMap contributors (Overpass API)', url: SOURCES.osm.page, license: 'ODbL 1.0', derived: true, fetched: fetched.osm },
      { name: 'Service time, fines and public holidays: the City\'s parking pages (parkering.stockholm)', url: PAGES.service, license: 'City page', fetched: read },
    ],
    credit: 'Service days from the City of Stockholm. Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.service.page,
    words: {
      source: 'the City of Stockholm\'s open data',
      rule: 'Each side of the street has its service time, when parking is banned for street cleaning: in the inner city one night a week, midnight to 6 AM, in the outer areas one weekday, 8 AM to 4 PM, often from November 1 to May 15.',
      afterpass: 'Service time holds on holidays too. A parked car gets a SEK 1,100 fine, and can be moved.',
      when: 'On the weekday and hours on the signs at the street, night or day; many outer streets only from November 1 to May 15. It holds on public holidays and the days before them too.',
      dataNotes: 'Service times come from the City of Stockholm\'s parking data, one line per stretch of curb on the side it applies to. Each line was put on its side of the street, from OpenStreetMap\'s streets. A night from midnight is the night before: "Tuesday night" is Wednesday 0 to 6 AM.',
      alerts: 'Alerts and calendar reminders run on Stockholm time: a service night gets one alert around 9 PM the evening before, a day gets one the evening before and one 30 minutes before.',
      holidays: 'Service time holds on public holidays and the days before them too: the City says so, and CURB\'s colors and alerts keep it.',
    },
    words_sv: {
      rule: 'Varje sida av gatan har sin servicetid, när det är parkeringsförbud för gatustädning: i innerstaden en natt i veckan, kl. 0–6, i ytterområdena en vardag, kl. 8–16, ofta från 1 november till 15 maj.',
      afterpass: 'Servicetiden gäller även på helgdagar. En parkerad bil får en felparkeringsavgift på 1 100 kr och kan flyttas.',
      when: 'Den veckodag och tid som står på vägmärkena vid gatan, natt eller dag; på många gator i ytterområdena bara 1 november–15 maj. Den gäller även på helgdagar och dagar före helgdag.',
      dataNotes: 'Servicetiderna kommer från Stockholms stads parkeringsdata, en linje per sträcka på den sida där den gäller. Varje linje är lagd på sin sida av gatan, efter OpenStreetMaps gator. En natt från midnatt räknas som natten före: ”natten mot onsdag” är onsdag kl. 0–6.',
      alerts: 'Aviseringar och kalenderpåminnelser följer Stockholmstid: en servicenatt ger en avisering runt kl. 21 kvällen före, en dag ger en kvällen före och en 30 minuter före.',
      holidays: 'Servicetiden gäller även på helgdagar och dagar före helgdag: det säger staden, och CURB:s färger och aviseringar räknar med det.',
      source: 'Stockholms stads öppna data',
      credit: 'Servicetider från Stockholms stad. Gator © OpenStreetMaps bidragsgivare (ODbL).',
      fineNote: 'En bil som står i vägen för arbetet kan också flyttas: från 2 750 kr till stadens uppställningsplats, 3 450 kr för en omgående flytt',
      // the readable pages' own words for this city's sources (scripts/cities/city-pages.mjs swedishOf)
      pages: {
        'Servicedagar: the City of Stockholm\'s parking API (Trafikkontoret, LTF-Tolken)': 'Servicedagar: Stockholms stads parkerings-API (Trafikkontoret, LTF-Tolken)',
        'Streets: OpenStreetMap contributors (Overpass API)': 'Gator: OpenStreetMaps bidragsgivare (Overpass API)',
        'Service time, fines and public holidays: the City\'s parking pages (parkering.stockholm)': 'Servicetider, felparkeringsavgifter och helgdagar: stadens parkeringssidor (parkering.stockholm)',
      },
    },
    // the share card (scripts/cities/og-city.mjs) in Swedish, as Barcelona's is in Spanish: the inner city's sign as the signs speak
    // ("natt mot onsdag", 0 to 6) and the page's verdict on the plate
    // ("kan", not "får": the ring of a capital Å runs into the line above at the card's leading)
    og: { h1: 'Vet var du<br>kan parkera i<br>Stockholm', h1Size: 62, sub: 'Servicetiden på varje sida av gatan, natt som dag, med aviseringar.',
      from: 'med data från Stockholms stad', no: 'SERVICETID', days: 'NATT MOT ONSDAG', time: '0–6', tow: '',
      plate: 'Parkera till <em>natten mot ons</em>' },
  };
}

// ---------- build ----------------------------------------------------------------------------------------------------------

async function fetchRetry(urls, opts = {}, tries = 8) {
  for (let i = 1; ; i++) {
    const url = urls[(i - 1) % urls.length];
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const text = await r.text();
      if (!/^\s*[[{]/.test(text)) throw new Error(`not JSON from ${url}: ${text.slice(0, 120)}`);
      const j = JSON.parse(text);
      if (j.remark && /error|timed out|runtime/i.test(j.remark)) throw new Error(`Overpass: ${j.remark.slice(0, 120)}`);
      return j;
    } catch (e) {
      if (i >= tries) throw e;
      log(`retry ${i} (${e.message})`);
      await new Promise((res) => setTimeout(res, 3000 * i));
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

async function main() {
  const refresh = process.argv.includes('--refresh');
  const fc = await cached(SOURCES.service.file, () => fetchRetry([SOURCES.service.url]), refresh);
  const F = fc.features || [];
  if (F.length < 10000 || !F[0].properties || !('START_WEEKDAY' in F[0].properties) || !('START_TIME' in F[0].properties) || !('CITY_DISTRICT' in F[0].properties))
    throw new Error(`servicedagar: ${F.length} lines or a missing field (the API changed)`);
  const elements = await osmTiles(refresh);
  log(`${F.length} service day lines, ${elements.length} OpenStreetMap ways`);

  // 1. the streets
  const ways = waysOf(elements), blocks = buildBlocks(ways);
  const byName = new Map();
  for (const b of blocks) { const k = normName(b.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(b); b.len = lineLen(b.coords); }
  log(`${ways.length} named ways → ${blocks.length} blocks`);

  // 2. each line on the blocks of its street: the same name; else (a spelling apart: "Haeffnersvägen", OpenStreetMap's
  // "Hæffnersvägen"; "Viktor Balcks Väg", "Victor Balcks väg") a name two letters apart or less; else, a line with no street name,
  // the streets within UNNAMED_D of it
  const today = new Date().toISOString().slice(0, 10), horizon = `${+today.slice(0, 4) + 1}-12-31`;
  const sides = new Map(), skipped = { rule: [], street: [], placed: [] }, lines = [], how = { name: 0, spelling: 0, unnamed: 0 };
  const names = [...byName.keys()], CELL = 200, grid = new Map();
  const cellOf = ([lo, la]) => { const [px, py] = xy([lo, la]); return Math.floor(px / CELL) + ',' + Math.floor(py / CELL); };
  for (const b of blocks) for (const k of new Set(b.coords.map(cellOf))) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
  const nearBlocks = (pts) => { const out = new Set();
    for (const pt of pts) { const [cx, cy] = cellOf(pt).split(',').map(Number);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grid.get((cx + i) + ',' + (cy + j)) || []) { const a = along(pt, b.coords); if (a && a.d <= UNNAMED_D) out.add(b); } }
    return [...out]; };
  for (const f of F) {
    const p = f.properties, r = ruleOf(p);
    if (r.why) { skipped.rule.push(`${p.STREET_NAME}: ${r.why}`); continue; }
    if (r.until && r.until < today) { skipped.rule.push(`${p.STREET_NAME}: order ended ${r.until}`); continue; }
    const g = f.geometry, parts = !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    const points = densify(parts), key = normName(p.STREET_NAME);
    let cands = byName.get(key) || [], by = 'name';
    if (key && !cands.length) { cands = names.filter((n) => n.length > 6 && editDistance(key, n) <= 2).flatMap((n) => byName.get(n)); by = 'spelling'; }
    if (!key) { cands = nearBlocks(points); by = 'unnamed'; }
    if (!cands.length) { skipped.street.push(`${p.STREET_NAME || '(no street name)'} (${p.CITY_DISTRICT})`); continue; }
    const placed = placeLine(points, cands, by === 'unnamed' ? UNNAMED_D : MAX_D);
    if (placed.length) how[by]++;
    if (!placed.length) { skipped.placed.push(`${p.STREET_NAME} (${p.CITY_DISTRICT}, ${p.CITATION})`); continue; }
    lines.push({ p, r, placed });
    for (const x of placed) {
      const key = x.b.id + '|' + x.side;
      if (!sides.has(key)) sides.set(key, []);
      sides.get(key).push({ t0: x.t0, t1: x.t1, r, district: p.CITY_DISTRICT || '', citation: p.CITATION, type: p.VF_PLATS_TYP || '', d: x.d, split: x.split });
    }
  }
  log(`placed ${lines.length} lines on ${sides.size} sides`, how, '; skipped', Object.fromEntries(Object.entries(skipped).map(([k, v]) => [k, v.length])));

  // 3. each side's rules: each rule kept where its lines cover enough of the curb
  const blockById = new Map(blocks.map((b) => [b.id, b])), kept = new Map(), lists = {}, dropped = [];
  let mixed = 0, subsumed = 0;
  for (const [key, ls] of sides) {
    const [id, lr] = key.split('|'), b = blockById.get(id);
    const byRule = new Map();
    for (const l of ls) { const k = ruleKey(l.r); if (!byRule.has(k)) byRule.set(k, []); byRule.get(k).push(l); }
    const total = covered(ls.map((l) => [l.t0, l.t1]), b.len);
    const all = [];
    for (const [, rl] of byRule) {
      const m = covered(rl.map((l) => [l.t0, l.t1]), b.len);
      if (m >= MIN_RULE_M || m >= MIN_RULE_SHARE * total) all.push({ r: rl[0].r, m });
      else dropped.push({ c: id, side: lr, s: b.name, m: r1(m), total: r1(total), rule: ruleKey(rl[0].r), type: rl[0].type });
    }
    // a rule another one on the side already holds says nothing more: the same night and hours in a season, odd weeks or an order
    // that ends, beside the same night all year (Floragatan: Monday night from 16 August to 14 June, and all year)
    const rules = all.filter((x) => !all.some((y) => y !== x && within(x.r, y.r)));
    subsumed += all.length - rules.length;
    if (!rules.length) continue;
    if (rules.length > 1) mixed++;
    const district = Object.entries(tally(ls, (l) => l.district)).sort((p, q) => q[1] - p[1])[0][0];
    if (!kept.has(id)) kept.set(id, { b, sides: {}, districts: {} });
    const k = kept.get(id);
    k.sides[lr] = { rules: rules.sort((x, y) => x.r.dow - y.r.dow || String(x.r.from).localeCompare(String(y.r.from), 'en', { numeric: true })), covered: total, lines: ls.length };
    k.districts[district] = (k.districts[district] || 0) + ls.length;
  }

  // 4. blocks: the street, its cross streets, its district, both sides' labels
  const out = [];
  let ruleCount = 0;
  for (const [id, { b, sides: sd, districts }] of kept) {
    const h = Object.entries(districts).sort((p, q) => q[1] - p[1])[0][0];
    const label = { L: compass(b.coords, 'L', xy) + ' side', R: compass(b.coords, 'R', xy) + ' side' };
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => {
      const rules = sd[lr].rules.map((x) => tupleOf(x.r, lists, today, horizon));
      ruleCount += rules.length;
      return [lr, label[lr], rules];
    });
    out.push({ c: id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = out.reduce((t, x) => t + x.d.length, 0);
  log(`${out.length} blocks, ${sideCount} sides (${mixed} with two rules or more; ${subsumed} rules held by another), ${ruleCount} rules, ${Object.keys(lists).length} date lists`);

  // the welcome card's neighborhoods: the City's districts (stadsdelar), framed by their blocks (2nd to 98th percentile)
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const hoods = Object.entries(byHood).filter(([, pts]) => pts.length >= 20).sort(([a], [b2]) => a.localeCompare(b2, 'sv')).map(([n, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((a, z) => a - z), atq = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: n, bbox: [atq(lo, 0.02), atq(la, 0.02), atq(lo, 0.98), atq(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // 5. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.service.page, SOURCES.osm.page],
      // the streets are OpenStreetMap's: this file is a derived database, offered under the ODbL (docs/multi-city/europe.md)
      license: 'Service days: Stockholms stad (Trafikkontoret), free to reuse without a licence. Streets: © OpenStreetMap contributors, ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/); this file is offered under the ODbL.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = OpenStreetMap end node ids; every rule a service time (flag 1: it holds on holidays); a weekly rule may carry its season\'s days as its 9th element ("11-01/05-15", after 0 for no dates and 0 for no rate); odd and even ISO weeks and orders that end are listed dates (`dates`)' },
    dates: lists,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays: holidaysOf([2026, 2027]), neighborhoods: hoods,
    fetched: { service: fetched(SOURCES.service.file), osm: fetched(`${SOURCES.osm.dir}t00.json`) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const P = F.map((f) => f.properties);
  const report = {
    generated, preview: true,
    in: { lines: F.length, districts: new Set(P.map((p) => p.CITY_DISTRICT)).size, apiTimestamp: fc.timeStamp,
      weekdays: tally(P, (p) => p.START_WEEKDAY), hours: Object.fromEntries(Object.entries(tally(P, (p) => `${p.START_TIME}-${p.END_TIME}`)).sort((a, b) => b[1] - a[1])),
      seasons: Object.fromEntries(Object.entries(tally(P, (p) => (p.START_MONTH == null ? 'all year' : `${p.START_DAY}/${p.START_MONTH} to ${p.END_DAY}/${p.END_MONTH}`))).sort((a, b) => b[1] - a[1])),
      oddEvenWeeks: tally(P.filter((p) => p.ODD_EVEN), (p) => p.ODD_EVEN), endingOrders: P.filter((p) => p.VALID_TO).length,
      placeTypes: tally(P, (p) => p.VF_PLATS_TYP || '(none)'), osmWays: elements.length, namedWays: ways.length, blocks: blocks.length },
    rule: 'Every line is a service time (servicetid): parking banned on its weekday and hours, in its season. The City: "Det gäller även om det är helgdag eller dag före helgdag", so every rule carries flag 1 (not stopped by holidays). A night from 00:00 reads as the night before on the page.',
    placement: {
      method: `Each line, a point every 4 m, on the block of its street (OpenStreetMap, the same name) nearest to it within ${MAX_D} m and inside the block's length; a line along several blocks is shared among them; on each, the side most of its points lie on and the stretch they cover.`,
      lines: { placed: lines.length, by: how, skippedRule: skipped.rule.length, noStreet: skipped.street.length, notPlaced: skipped.placed.length,
        notPlacedNote: 'Most are a few metres long (a motorcycle or reserved bay) or lie past the end of the street OpenStreetMap draws' },
      examples: { rule: skipped.rule.slice(0, 10), noStreet: skipped.street.slice(0, 20), notPlaced: skipped.placed.slice(0, 20) },
      noStreetByName: Object.entries(tally(skipped.street, (s) => s.replace(/ \(.*$/, ''))).sort((a, b) => b[1] - a[1]).slice(0, 30),
      linesOverBlocks: tally(lines, (l) => Math.min(l.placed.length, 5)),
      sideSplit: `${lines.reduce((t, l) => t + l.placed.filter((x) => x.split > 0.2).length, 0)} placements with over 20% of their points on the other side of the block's line`,
    },
    sides: { placed: sides.size, kept: sideCount, mixed, subsumed, ruleCover: `a rule is kept on a side where its lines cover ${MIN_RULE_M} m of curb or ${MIN_RULE_SHARE * 100}% of the side's lines`,
      droppedRules: dropped.length, droppedExamples: dropped.slice(0, 12).map((x) => `${x.s} (${x.c} ${x.side}): ${x.rule} over ${x.m} of ${x.total} m (${x.type})`) },
    out: { blocks: out.length, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount,
      byHours: tally(out.flatMap((x) => x.d.flatMap((d) => d[2])), (r) => `${r[1]}-${r[2]}`),
      seasonDays: out.reduce((t, x) => t + x.d.reduce((u, d) => u + d[2].filter((r) => r[8]).length, 0), 0),
      listed: out.reduce((t, x) => t + x.d.reduce((u, d) => u + d[2].filter((r) => r[0] === -1).length, 0), 0),
      dateLists: Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, `${v.length} dates, ${v[0] || '-'} to ${v[v.length - 1] || '-'}`])),
      districts: hoods.length, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, source: PAGES.holidays, rule: 'Helgdagar (Sweden\'s public holidays, as the City\'s page lists them). They stop no service time: the City\'s service time page says the ban holds on holidays and the days before them too (PAGES.service). Listed so the about page can say so.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/stockholm/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
