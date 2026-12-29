// What the three Dutch-language builds share (scripts/cities/amsterdam.mjs, den-haag.mjs, gent.mjs; docs/multi-city/amsterdam.md):
// the City's parking bays put on the sides of the street they lie along, and each side's rule read from its bays quarter hour
// by quarter hour, as Camden's build does (build/camden, docs/multi-city/camden.md). What differs from Camden: the streets are
// the road segments the countries publish themselves (the Dutch NWB, Rijkswaterstaat, CC0; Gent's own Wegsegmenten), never
// OpenStreetMap, so the data files keep the Cities' licences; and a paid bay follows its area's hours, which on a holiday
// can be the Sunday's (Amsterdam's "ZONDAG" special days).
//
// A bay's week is 672 quarter hours (scripts/cities/austin.mjs SLOT), each a state for a car without a permit (ST): free,
// paid, permit holders only, no parking (loading, a bay for disabled drivers, electric cars, car sharing, taxis), a time
// limit (free up to a longest stay, often with a parking disc: drawn where a build asks sideWeek for it), or unknown.
import { compass } from './santa-monica.mjs';
import { SLOT, SLOTS, windowSlots, weekRules } from './austin.mjs';

export { SLOT, SLOTS, windowSlots, weekRules, compass };

export const ST = { UNKNOWN: 0, FREE: 1, PAID: 2, PERMIT: 3, NO: 4, LIMITED: 5, OTHER: 6 };
// flags (docs/multi-city/city-build.md): 1 runs on holidays too, 32 a no parking rule, 128 paid, 256 permit holders only, 512 free
// up to a time limit (lib/city.js's kind 'disc', Geneva's Blue Zone first)
export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128, PERMIT: 256, LIMIT: 512 };

// ---------- geometry: metres around the city -------------------------------------------------------------------

/** A local frame around [lat0, lon0]: xy, line length, a point against a line, a bay against a block. */
export function frame(lat0, lon0) {
  const KX = Math.cos((lat0 * Math.PI) / 180) * 111320, KY = 111250;
  const xy = ([lon, lat]) => [(lon - lon0) * KX, (lat - lat0) * KY];
  const lineLen = (c) => { let s = 0; for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
  /** A point against a line: its distance, how far along the line the nearest point is (m), the side ('L' | 'R', looking
   *  from the first point to the last) and the line's direction there (a unit vector). */
  function along(pt, coords) {
    const [px, py] = xy(pt);
    let best = null, run = 0;
    for (let k = 1; k < coords.length; k++) {
      const [ax, ay] = xy(coords[k - 1]), [bx, by] = xy(coords[k]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
      if (l2) {
        const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
        if (!best || d < best.d) best = { d, t: run + s * l, side: dx * (py - ay) - dy * (px - ax) > 0 ? 'L' : 'R', dir: [dx / l, dy / l] };
      }
      run += l;
    }
    return best;
  }
  /**
   * A bay (its outline's points) on a block: { d (m from the line, the median of its points), side ('L' | 'R', most of its
   * points), t0, t1 (the stretch of kerb it covers, m along the block), dir (the block's direction there) } or null when most
   * of it lies past the block's ends (around the corner, or on a part of the street the block doesn't reach).
   */
  function placeBay(points, coords) {
    const hits = points.map((p) => along(p, coords)).filter(Boolean);
    if (!hits.length) return null;
    const len = lineLen(coords), inside = hits.filter((h) => h.t > 0.5 && h.t < len - 0.5).length;
    if (inside * 2 < hits.length) return null;
    const ds = hits.map((h) => h.d).sort((a, b) => a - b), L = hits.filter((h) => h.side === 'L').length;
    const mid = hits[Math.floor(hits.length / 2)];
    return { d: ds[Math.floor(ds.length / 2)], side: L * 2 >= hits.length ? 'L' : 'R', t0: Math.min(...hits.map((h) => h.t)), t1: Math.max(...hits.map((h) => h.t)), dir: mid.dir };
  }
  /** A bay's long axis: the direction of its outline's longest edge (a unit vector), for its orientation against the street. */
  function axis(points) {
    let best = null;
    for (let i = 1; i < points.length; i++) {
      const a = xy(points[i - 1]), b = xy(points[i]), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!best || l > best.l) best = { l, v: [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)] };
    }
    return best ? best.v : null;
  }
  return { xy, lineLen, along, placeBay, axis };
}

/** Every [lon, lat] of a GeoJSON geometry. */
export function pointsOf(g) {
  const out = [];
  const walk = (c) => { if (typeof c[0] === 'number') out.push(c); else for (const x of c) walk(x); };
  if (!g) return out;
  if (g.type === 'GeometryCollection') for (const x of g.geometries || []) out.push(...pointsOf(x));
  else if (g.coordinates) walk(g.coordinates);
  return out;
}
/** A polygon's outline as [lon, lat] points (its first ring; a multipolygon's first part). */
export const ringOf = (g) => (!g ? [] : g.type === 'Polygon' ? g.coordinates[0] || [] : g.type === 'MultiPolygon' ? (g.coordinates[0] || [])[0] || [] : pointsOf(g));
/** Is [lon, lat] inside a GeoJSON Polygon or MultiPolygon (even-odd over every ring)? */
export function inPolygon([x, y], g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  for (const rings of polys) {
    let inside = false;
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
/** The bounding box [w, s, e, n] of a GeoJSON geometry. */
export function bboxOf(g) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [lo, la] of pointsOf(g)) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < s) s = la; if (la > n) n = la; }
  return [w, s, e, n];
}
/** The length of the union of [t0, t1] stretches, clipped to [0, len]. */
export function covered(stretches, len) {
  const s = stretches.map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let sum = 0, cur = null;
  for (const [a, b] of s) { if (!cur || a > cur[1]) { if (cur) sum += cur[1] - cur[0]; cur = [a, b]; } else cur[1] = Math.max(cur[1], b); }
  return sum + (cur ? cur[1] - cur[0] : 0);
}
/** How much of a side's kerb its bays cover: the block less 10 m at each end (no parking that close to a junction). A side is
 *  drawn from MIN_COVER: below it, most of its kerb is something the bay data doesn't list (driveways, yellow lines, kerb with
 *  no bays), so the side's rule can't be told from its few bays. */
export const MIN_COVER = 0.4;
export const cover = (bayM, blockM) => bayM / Math.max(blockM - 20, blockM / 2);

// ---------- streets: road segments into blocks ----------------------------------------------------------------

/** A street name to compare two sources' spellings: "Sint-Pietersplein" = "Sint Pietersplein", "'s-Gravenzandelaan" = "s gravenzandelaan". */
export const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'.,]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Road segments → blocks: a street from one junction to the next, segments of one street meeting at a node no other road
 * touches joined end to end (the national file also splits a street where a cycle path or a footpath meets it, which the build
 * leaves out first). `segs` = [{ id, name, coords: [[lon, lat]], a, z (node keys at the first and last point), rank (bigger
 * road, bigger number), nums?: { L: { lo, hi, parity }, R: {...} } (house numbers on each side, looking along the segment) }].
 * → [{ id, name, coords, ends: [cross street at the first point, at the last], segs: [segment ids], n?: [lo, hi], o?: 'L' | 'R' }]
 * A block's id is its first segment's (the smallest id), stable while that segment is.
 */
export function blocksOf(segs, idOf = (s) => s.id) {
  const at = new Map(), names = new Map();
  for (const s of segs) for (const n of [s.a, s.z]) {
    if (!at.has(n)) at.set(n, []);
    at.get(n).push(s);
    if (!names.has(n)) names.set(n, new Map());
    const m = names.get(n); m.set(s.name, Math.max(m.get(s.name) ?? -1, s.rank || 0));
  }
  // a node to walk through: two segment ends, one street (a loop's own end is never one)
  const through = (n) => { const x = at.get(n) || []; return x.length === 2 && x[0] !== x[1] && x[0].name === x[1].name && names.get(n).size === 1; };
  const crossAt = (n, own) => [...(names.get(n) || new Map()).entries()].filter(([nm]) => nm && nm !== own)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
  const used = new Set(), blocks = [];
  for (const s0 of segs) {
    if (used.has(s0)) continue;
    used.add(s0);
    // parts: [segment, reversed?] in order along the block
    const parts = [[s0, false]];
    let first = s0.a, last = s0.z;
    for (const forward of [true, false]) {
      for (let guard = 0; guard < 400; guard++) {
        const n = forward ? last : first;
        if (!through(n)) break;
        const nx = at.get(n).find((x) => !used.has(x));
        if (!nx) break;
        used.add(nx);
        const startsHere = nx.a === n;
        if (forward) { parts.push([nx, !startsHere]); last = startsHere ? nx.z : nx.a; }
        else { parts.unshift([nx, startsHere]); first = startsHere ? nx.z : nx.a; }
      }
    }
    const coords = [];
    for (const [s, rev] of parts) { const c = rev ? s.coords.slice().reverse() : s.coords; coords.push(...(coords.length ? c.slice(1) : c)); }
    // house numbers along the block: each side's range and which side has the odd numbers (a reversed segment's left is the block's right)
    const nums = { L: [], R: [] };
    for (const [s, rev] of parts) for (const lr of ['L', 'R']) { const h = s.nums && s.nums[rev ? (lr === 'L' ? 'R' : 'L') : lr]; if (h && h.lo > 0) nums[lr].push(h); }
    const all = [...nums.L, ...nums.R], par = (lr) => { const p = new Set(nums[lr].map((h) => h.parity)); return p.size === 1 ? [...p][0] : null; };
    const o = par('L') === 'O' && par('R') !== 'O' ? 'L' : par('R') === 'O' && par('L') !== 'O' ? 'R' : null;
    const ids = parts.map(([s]) => idOf(s));
    blocks.push({ id: ids.slice().sort()[0], name: s0.name, coords, ends: [crossAt(first, s0.name), crossAt(last, s0.name)], segs: ids,
      ...(all.length ? { n: [Math.min(...all.map((h) => h.lo)), Math.max(...all.map((h) => h.hi))] } : {}), ...(o ? { o } : {}) });
  }
  return blocks;
}

/** A spatial index of blocks: the ones whose line passes within `r` m of a point. */
export function blockGrid(blocks, F, cell = 100) {
  const grid = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
  for (const b of blocks) {
    const cells = new Set();
    for (let i = 0; i < b.coords.length; i++) {
      const [x, y] = F.xy(b.coords[i]);
      cells.add(key(x, y));
      if (i) { const [px, py] = F.xy(b.coords[i - 1]), n = Math.ceil(Math.hypot(x - px, y - py) / (cell / 2)); for (let k = 1; k < n; k++) cells.add(key(px + ((x - px) * k) / n, py + ((y - py) * k) / n)); }
    }
    for (const k of cells) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
  }
  return (pt, r = 30) => {
    const [x, y] = F.xy(pt), out = new Set();
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((y - r) / cell); j <= Math.floor((y + r) / cell); j++) for (const b of grid.get(i + ',' + j) || []) out.add(b);
    return [...out];
  };
}

/**
 * Each bay on a block side. `bays` = [{ points, slots, use, name?, orient? ('along' | 'across' | ''), ...facts }], `candidates(bay)`
 * the blocks it may lie on (its own street's, else every block near it). The nearest one within `maxD` m, along it (not past
 * its ends); a bay whose outline runs along the street (parallel parking) must lie along the block, one across it (bays at a
 * right angle) across it, so a bay near a corner goes on its own street. → { sides: Map('<block id>|L' → [bay...]), out: [why...] }
 */
export function placeBays(bays, candidates, F, { maxD = 30 } = {}) {
  const sides = new Map(), out = [];
  for (const bay of bays) {
    let hit = null;
    const ax = bay.orient ? F.axis(bay.points) : null;
    for (const b of candidates(bay)) {
      const p = F.placeBay(bay.points, b.coords);
      if (!p || p.d > maxD) continue;
      if (ax && p.dir) {
        const c = Math.abs(ax[0] * p.dir[0] + ax[1] * p.dir[1]);
        if ((bay.orient === 'along' && c < 0.7) || (bay.orient === 'across' && c > 0.7)) continue;
      }
      if (!hit || p.d < hit.p.d) hit = { b, p };
    }
    if (!hit) { out.push(bay); continue; }
    const key = hit.b.id + '|' + hit.p.side;
    if (!sides.has(key)) sides.set(key, []);
    sides.get(key).push({ ...bay, points: undefined, len: Math.max(hit.p.t1 - hit.p.t0, 1), t0: hit.p.t0, t1: hit.p.t1 });
  }
  return { sides, out };
}

// ---------- a side's rule ---------------------------------------------------------------------------------------

/**
 * A block side's rule from its bays (`bays` = [{ len (m of kerb), slots }]), quarter hour by quarter hour: restricted where
 * more than half the bays' kerb is (permit holders, or no parking: the larger names it), else paid or free as most of the kerb
 * open to parking is (a tie: paid). A side is left out where bays with a time limit or an unknown rule cover half its kerb, and
 * where it is paid at some hours and restricted at others (CURB draws one kind a side: Austin's and Camden's rule).
 * `limited`: a time limit is a use of its own, as paid is (Copenhagen's 3 hour zones, Brussels's blue zones): a quarter hour where
 * most of the open kerb has one is time limited, and a side time limited in its hours and free outside them is of the 'limit' kind;
 * one time limited beside paid or restricted hours is left out.
 * → { kind: 'free' | 'paid' | 'limit' | 'never' | 'timed', week: Uint8Array(672) } or { skip: why }.
 */
export function sideWeek(bays, { limited = false } = {}) {
  const total = bays.reduce((s, b) => s + b.len, 0), week = new Uint8Array(SLOTS);
  if (!total) return { skip: 'no kerb' };
  for (let i = 0; i < SLOTS; i++) {
    const by = [0, 0, 0, 0, 0, 0, 0];
    for (const b of bays) by[b.slots[i]] += b.len;
    if (!limited && by[ST.LIMITED] >= total / 2) return { skip: 'a time limit (parking disc)' };
    if (by[ST.OTHER] + by[ST.UNKNOWN] >= total / 2) return { skip: 'bays of an unknown rule' };
    if (by[ST.PERMIT] + by[ST.NO] > total / 2) { week[i] = by[ST.PERMIT] >= by[ST.NO] ? ST.PERMIT : ST.NO; continue; }
    if (limited && by[ST.LIMITED] > 0 && by[ST.LIMITED] >= by[ST.PAID] && by[ST.LIMITED] >= by[ST.FREE]) { week[i] = ST.LIMITED; continue; }
    week[i] = by[ST.PAID] >= by[ST.FREE] && by[ST.PAID] > 0 ? ST.PAID : ST.FREE;
  }
  const has = (s) => week.includes(s), shut = has(ST.PERMIT) || has(ST.NO);
  if (has(ST.PAID) && shut) return { skip: 'paid and restricted' };
  if (has(ST.LIMITED) && (shut || has(ST.PAID))) return { skip: 'a time limit beside paid or restricted hours' };
  const kind = has(ST.LIMITED) ? 'limit' : has(ST.PAID) ? 'paid' : !shut ? 'free' : week.every((s) => s === ST.PERMIT || s === ST.NO) ? 'never' : 'timed';
  return { kind, week };
}

/**
 * A time limited side's rules (sideWeek's 'limit' kind): its time limited hours as runs flagged 512 (and `flags`: 1 where the
 * limit holds on holidays too), cut where the longest stay changes (`maxAt(i)`: the side's, in minutes, at quarter hour i), each
 * naming its entry in the file's `paid` table at rule[7] (`entryFor(max)`: { max, disc, zone }, the card's words; `table` as
 * priceTable's). Lib/city.js reads such a side as one row of the 'disc' kind, its rules as its hours.
 */
export function limitRules(week, maxAt, entryFor, table, flags = 0) {
  const byMax = new Map();
  for (let i = 0; i < SLOTS; i++) if (week[i] === ST.LIMITED) {
    const m = maxAt(i);
    if (!byMax.has(m)) byMax.set(m, new Uint8Array(SLOTS));
    byMax.get(m)[i] = ST.LIMITED;
  }
  const rules = [];
  for (const [m, w] of byMax) {
    const e = entryFor(m), json = JSON.stringify(e);
    if (!table.keys.has(json)) { const k = 'p' + (table.keys.size + 1); table.keys.set(json, k); table.paid[k] = e; }
    for (const r of weekRules(w, ST.LIMITED, FLAG.LIMIT | flags)) rules.push([...r, 0, table.keys.get(json)]);
  }
  return rules.sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
}
/** The longest stay most of a side's time limited kerb has at quarter hour i (`bays`: { len, slots, lim (minutes by the quarter
 *  hour) }; a tie: the shorter), or 0 where most of it has none the data gives. */
export function limitAt(bays, i) {
  const by = new Map();
  for (const b of bays) if (b.slots[i] === ST.LIMITED) { const m = b.lim?.[i] || 0; by.set(m, (by.get(m) || 0) + b.len); }
  return [...by].sort((p, q) => q[1] - p[1] || (p[0] || Infinity) - (q[0] || Infinity))[0]?.[0] || 0;
}

/**
 * A side's CURB rules: paid runs (flag 128), permit runs (32 | 256) and other no parking runs (32), seven all-day rules for a
 * side restricted at every hour (the never kind: 1 | 32; 1 | 32 | 256 where it is for permit holders at every hour, Gent's
 * residents' streets, so the page says "Permit holders only, any time"), none for a free side. Holidays (city.json holidayRule
 * 'all') stop the paid hours; the permit and no parking hours are traffic signs, which run on holidays too (flag 1). On a holiday
 * the City prices as a Sunday (`sundays`: those dates, Amsterdam's "ZONDAG" days), a paid side gets its Sunday hours on those dates
 * as listed rules (flag 1, so the holiday doesn't stop them): `[-1, from, to, 0, 0, 129, [dates]]`.
 */
export function rulesOf({ kind, week }, { sundays = [], sundaysName = '' } = {}) {
  if (kind === 'free') return [];
  if (kind === 'never') {
    const flags = FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | (week.every((s) => s === ST.PERMIT) ? FLAG.PERMIT : 0);
    return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, flags]);
  }
  if (kind === 'paid') {
    const rules = weekRules(week, ST.PAID, FLAG.PAID);
    // (the dates themselves, or the name of the file's list of them: segments.json `dates`, as Madison's winter sides do)
    if (sundays.length) for (const r of rules.filter((x) => x[0] === 0)) rules.push([-1, r[1], r[2], 0, 0, FLAG.PAID | FLAG.NOT_SUSPENDED, sundaysName || [...sundays].sort()]);
    return rules;
  }
  return [...weekRules(week, ST.PERMIT, FLAG.NO_PARKING | FLAG.PERMIT | FLAG.NOT_SUSPENDED), ...weekRules(week, ST.NO, FLAG.NO_PARKING | FLAG.NOT_SUSPENDED)]
    .sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
}

// ---------- the paid card's prices (index.html paidCard: segments.json `paid`, rule[7]) -----------------------------------

const euro = (v) => '€' + v.toFixed(2);
const minutesOf = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h)); return m ? +m[1] * 60 + +m[2] : +h * 60; };
/** A paid rule's entry for the card: the rates an hour its window has ("€6.98", or ["€2.20", "€4.60"] where the rate varies), the
 *  longest stay in minutes when the whole window has one, and the zone's words. null without a rate. */
export function paidEntry(rates, maxes, zone) {
  const r = [...new Set(rates)].filter((v) => v > 0).sort((a, b) => a - b), m = [...new Set(maxes)];
  if (!r.length) return null;
  return { rate: r.length === 1 ? euro(r[0]) : [euro(r[0]), euro(r[r.length - 1])], ...(m.length === 1 && m[0] > 0 ? { max: m[0] } : {}), ...(zone ? { zone } : {}) };
}
/**
 * A side's paid rules with their prices: `entryFor(slots)` gives the card's entry for the quarter hours a rule covers (a listed
 * rule, Amsterdam's holidays priced as a Sunday, covers Sunday's), and `table` keeps one key per distinct entry for the file's
 * top level `paid`. → the rules, each paid one carrying its key at rule[7] (and 0 at rule[6] when it lists no dates).
 */
export function pricedRules(rules, entryFor, table) {
  return rules.map((r) => {
    if (!(r[5] & FLAG.PAID)) return r;
    const e = entryFor(windowSlots({ days: [r[0] >= 0 ? r[0] : 0], from: minutesOf(r[1]), to: minutesOf(r[2]) }));
    if (!e) return r;
    const json = JSON.stringify(e);
    if (!table.keys.has(json)) { const k = 'p' + (table.keys.size + 1); table.keys.set(json, k); table.paid[k] = e; }
    return [r[0], r[1], r[2], r[3], r[4], r[5], r[6] ?? 0, table.keys.get(json)];
  });
}
export const priceTable = () => ({ keys: new Map(), paid: {} });
/** `entryFor` of pricedRules for one side: the rates an hour and longest stays its paid bays (each with `price` and `max` by the
 *  quarter hour) have in the rule's quarter hours, and the zone's words. */
export const sidePrices = (bays, zone) => (slots) => {
  const rates = [], maxes = [];
  for (const x of bays) if (x.price) for (const i of slots) if (x.slots[i] === ST.PAID && x.price[i] > 0) { rates.push(Math.round(x.price[i] * 100) / 100); maxes.push(x.max[i]); }
  return paidEntry(rates, maxes, zone);
};

/** A week of one state, with `windows` ([{ days: [0..6], from, to }] in minutes) set to another: a bay's week. */
export function weekOf(base, windows = [], st = base) {
  const w = new Uint8Array(SLOTS).fill(base);
  for (const win of windows) for (const i of windowSlots(win)) w[i] = st;
  return w;
}

// ---------- the side labels and the block's words ----------------------------------------------------------------

/** "North side", "Southeast side": the compass word of each side of a block (lib/i18n-nl.js says them in Dutch). */
export const sideLabel = (coords, lr, F) => compass(coords, lr, F.xy) + ' side';

// ---------- holidays ---------------------------------------------------------------------------------------------

/** Easter Sunday of a year (the Gregorian computus), as "YYYY-MM-DD". */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export const shiftDay = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

/** The Netherlands' public holidays of a year (Algemene termijnenwet art. 3, with Good Friday as employers and most Cities
 *  list it; Liberation Day every year), in English: lib/i18n-nl.js names them in Dutch. King's Day moves to the 26th when the
 *  27th is a Sunday. */
export function holidaysNL(y) {
  const E = easter(y), kings = dow(`${y}-04-27`) === 0 ? `${y}-04-26` : `${y}-04-27`;
  return { [`${y}-01-01`]: "New Year's Day", [shiftDay(E, -2)]: 'Good Friday', [E]: 'Easter Sunday', [shiftDay(E, 1)]: 'Easter Monday', [kings]: "King's Day",
    [`${y}-05-05`]: 'Liberation Day', [shiftDay(E, 39)]: 'Ascension Day', [shiftDay(E, 49)]: 'Whit Sunday', [shiftDay(E, 50)]: 'Whit Monday',
    [`${y}-12-25`]: 'Christmas Day', [`${y}-12-26`]: 'Boxing Day' };
}
/** Belgium's ten legal public holidays of a year (wettelijke feestdagen), in English. */
export function holidaysBE(y) {
  const E = easter(y);
  return { [`${y}-01-01`]: "New Year's Day", [shiftDay(E, 1)]: 'Easter Monday', [`${y}-05-01`]: 'Labour Day', [shiftDay(E, 39)]: 'Ascension Day',
    [shiftDay(E, 50)]: 'Whit Monday', [`${y}-07-21`]: 'Belgian National Day', [`${y}-08-15`]: 'Assumption Day', [`${y}-11-01`]: "All Saints' Day",
    [`${y}-11-11`]: 'Armistice Day', [`${y}-12-25`]: 'Christmas Day' };
}

// ---------- fetching, with the network's hiccups ---------------------------------------------------------------------

const UA = 'curb-city-build (+https://curb.guide)';
export async function fetchText(url, opts = {}, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return await r.text();
    } catch (e) {
      if (i >= tries) throw e;
      console.error(`[dutch-curbs] retry ${i} (${e.message})`);
      await new Promise((res) => setTimeout(res, 3000 * i));
    }
  }
}
export const fetchJson = async (url, opts) => JSON.parse(await fetchText(url, opts));

/** The national road file's segments (NWB Wegen, Rijkswaterstaat, CC0) of one municipality, without cycle paths and footpaths,
 *  from PDOK's WFS a thousand at a time (it pages no further than 50,000): [{ p: properties, g: geometry (WGS84) }] */
export const NWB_WFS = 'https://service.pdok.nl/rws/nwbwegen/wfs/v1_0';
export async function fetchNwb(gme) {
  const filter = '<Filter xmlns="http://www.opengis.net/fes/2.0"><And>'
    + `<PropertyIsEqualTo><ValueReference>gmeNaam</ValueReference><Literal>${gme.replace(/&/g, '&amp;').replace(/'/g, '&apos;')}</Literal></PropertyIsEqualTo>`
    + ['FP', 'VP', 'BUS'].map((b) => `<PropertyIsNotEqualTo><ValueReference>bstCode</ValueReference><Literal>${b}</Literal></PropertyIsNotEqualTo>`).join('')
    + '</And></Filter>';
  const W = `${NWB_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=wegvakken&FILTER=${encodeURIComponent(filter)}`;
  const hits = +(/numberMatched="(\d+)"/.exec(await fetchText(`${W}&resultType=hits`)) || [])[1];
  if (!(hits > 0) || hits > 50000) throw new Error(`NWB: ${hits} segments for ${gme} (the WFS pages up to 50,000)`);
  const out = new Map();
  for (let start = 0; start < hits; start += 1000) {
    const j = await fetchJson(`${W}&outputFormat=application/json&srsName=EPSG:4326&count=1000&startIndex=${start}`);
    for (const f of j.features || []) out.set(f.properties.wvkId, { p: f.properties, g: f.geometry });
  }
  if (out.size < hits * 0.98) throw new Error(`NWB: ${out.size} of ${hits} segments for ${gme}`);
  return [...out.values()];
}

/** The day a build is for, `--as-of YYYY-MM-DD` (default: today): a register or a price list can already hold the next year's rules. */
export function asOfArg(argv = process.argv) {
  const i = argv.indexOf('--as-of'), day = i > 0 ? argv[i + 1] : new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`--as-of ${day}: a day as YYYY-MM-DD`);
  return day;
}

export const r6 = (v) => Math.round(v * 1e6) / 1e6;
export const r5 = (v) => Math.round(v * 1e5) / 1e5;   // about a metre: Amsterdam's line points, to keep its file under 6 MB
export const r1 = (v) => Math.round(v * 10) / 10;
export const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
