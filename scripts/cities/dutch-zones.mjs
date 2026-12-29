// What the Rotterdam and Utrecht builds share (scripts/cities/rotterdam.mjs, utrecht.mjs; docs/multi-city/rotterdam.md, utrecht.md).
// Neither City publishes its parking bays with their rules, as Amsterdam and Den Haag do, so each kerb takes the rule of the paid
// area it lies in: the national parking register (RDW Open Data Parkeren, CC0), which the parking apps charge by, gives each paid
// area's outline, its hours and its price. A kerb is drawn only where there is parking along it: Rijkswaterstaat's road features
// database (Wegkenmerkendatabase, WKD, CC0) lists the parking surfaces of the national large-scale topography (BGT, which each City
// keeps) along each side of every national road file segment (NWB), as stretches of that segment. Each stretch is a "bay" of
// scripts/cities/dutch-curbs.mjs: a side takes the rule of most of its parking kerb, quarter hour by quarter hour, and is drawn
// where that kerb covers 40% of the side. A kerb outside every paid area is left out, never drawn as free: the register doesn't
// say what holds there (a parking disc zone, a permit area, a free street).
import fs from 'node:fs';
import { ST, FLAG, SLOTS, windowSlots, frame, inPolygon, bboxOf, covered, cover, MIN_COVER, blocksOf, blockGrid, sideWeek, rulesOf,
  pricedRules, priceTable, sidePrices, sideLabel, fetchText, fetchJson, fetchNwb, r6, r1, tally } from './dutch-curbs.mjs';
import { nwbSegments, wkt } from './amsterdam.mjs';

// ---------- the parking surfaces along the streets (WKD parkeervlakken) ----------------------------------------------------

export const WKD_WFS = 'https://geo.rijkswaterstaat.nl/services/ogc/gdr/wkd_wegkenmerkendatabase/ows';
export const WKD_PAGE = 'https://data.overheid.nl/dataset/73736-wegkenmerkendatabase-voor-parkeervlakken';

/** The part of a line ([[lon, lat]]) from `from` to `to` metres along it (F: dutch-curbs.mjs frame), its ends interpolated. */
export function subLine(coords, from, to, F) {
  const out = [];
  let run = 0;
  const at = (a, b, s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = F.xy(coords[i - 1]), [bx, by] = F.xy(coords[i]), l = Math.hypot(bx - ax, by - ay);
    if (l && run + l >= from && run <= to) {
      if (!out.length) out.push(at(coords[i - 1], coords[i], Math.max(0, (from - run) / l)));
      out.push(run + l <= to ? coords[i] : at(coords[i - 1], coords[i], (to - run) / l));
    }
    run += l;
    if (run > to) break;
  }
  return out.length >= 2 ? out : null;
}

/**
 * One WKD feature → a stretch of parking kerb: { id, w (its NWB segment), side ('L' | 'R', looking along the segment as the national
 * file draws it: "links", "rechts"), len (m), a (m² of parking surface), g (the stretch of the segment's centreline it runs along) },
 * or null when it can't be read. `van` and `tot` are metres along the segment, whose line the feature carries.
 */
export function wkdStretch(f, F) {
  const p = f.properties || {}, from = +p.van, to = +p.tot, side = p.zijde === 'links' ? 'L' : p.zijde === 'rechts' ? 'R' : null;
  const c = f.geometry && f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry && f.geometry.type === 'MultiLineString' ? f.geometry.coordinates.flat() : null;
  if (!side || !c || !(to >= from) || !(from >= 0)) return null;
  const g = subLine(c, from, Math.max(to, from + 1), F);
  return g && { id: String(f.id), w: String(p.wvk_id), side, len: Math.max(1, to - from), a: +p.oppervlak || 0, g: g.map(([lo, la]) => [r6(lo), r6(la)]) };
}

/** Every WKD stretch in a box [w, s, e, n], 10,000 a page: [stretch] (wkdStretch, framed at the box's centre). */
export async function fetchWkd([w, s, e, n]) {
  const F = frame((s + n) / 2, (w + e) / 2);
  const base = `${WKD_WFS}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=parkeervlakken&SRSNAME=EPSG:4326&BBOX=${s},${w},${n},${e},urn:ogc:def:crs:EPSG::4326`;
  const hits = +(/numberMatched="(\d+)"/.exec(await fetchText(base + '&RESULTTYPE=hits')) || [])[1];
  if (!(hits > 1000)) throw new Error(`WKD: ${hits} parking surfaces in ${[w, s, e, n]} (the service changed)`);
  const out = new Map();
  for (let start = 0; start < hits; start += 10000) {
    const j = await fetchJson(`${base}&OUTPUTFORMAT=application%2Fjson&COUNT=10000&STARTINDEX=${start}`);
    for (const f of j.features || []) { const x = wkdStretch(f, F); if (x) out.set(x.id, x); }
  }
  if (out.size < hits * 0.98) throw new Error(`WKD: ${out.size} of ${hits} parking surfaces read`);
  return [...out.values()];
}

/** A stretch deeper than this (m² of surface a metre of kerb) is a car park reaching the street, not kerb parking. */
export const MAX_DEPTH = 15;

/**
 * Each stretch on the block side it runs along: the block (the current national file's, joined end to end: blocksOf) whose line
 * passes within 4 m of the stretch's middle in the same direction (the stretches follow an older edition of the same lines, so
 * they are matched by place, not by segment id), its side turned where the block runs the other way. → { sides: Map('<block id>|L'
 * → [{ t0, t1, len, mid, pt (5 m off the centreline on its side, to find its paid area) }]), out: { why: n } }
 */
export function placeStretches(stretches, blocks, F, { near = blockGrid(blocks, F) } = {}) {
  const sides = new Map(), out = {}, lonlat = unxy(F);
  const skip = (why) => { out[why] = (out[why] || 0) + 1; };
  for (const x of stretches) {
    if (x.a / x.len > MAX_DEPTH) { skip('a car park reaching the street'); continue; }
    const mid = pointAt(x.g, F), d0 = dirAt(x.g, F);
    let hit = null;
    for (const b of near(mid, 6)) {
      const p = F.along(mid, b.coords);
      if (!p || p.d > 4) continue;
      const dot = d0[0] * p.dir[0] + d0[1] * p.dir[1];
      if (Math.abs(dot) < 0.9) continue;
      if (!hit || p.d < hit.p.d) hit = { b, p, dot };
    }
    if (!hit) { skip('no block of the City\'s streets along it'); continue; }
    const t = [F.along(x.g[0], hit.b.coords).t, F.along(x.g[x.g.length - 1], hit.b.coords).t], lr = hit.dot > 0 ? x.side : x.side === 'L' ? 'R' : 'L';
    const [nx, ny] = lr === 'L' ? [-hit.p.dir[1], hit.p.dir[0]] : [hit.p.dir[1], -hit.p.dir[0]], [mx, my] = F.xy(mid);
    const key = hit.b.id + '|' + lr;
    if (!sides.has(key)) sides.set(key, []);
    sides.get(key).push({ id: x.id, t0: Math.min(...t), t1: Math.max(...t), len: Math.max(1, Math.abs(t[1] - t[0])), mid, pt: lonlat([mx + nx * 5, my + ny * 5]) });
  }
  return { sides, out };
}
/** The way back from a frame's metres to [lon, lat] (dutch-curbs.mjs frame is a linear map, so two points give it). */
function unxy(F) {
  const [x0, y0] = F.xy([0, 0]), [x1, y1] = F.xy([1, 1]), kx = x1 - x0, ky = y1 - y0;
  return ([x, y]) => [(x - x0) / kx, (y - y0) / ky];
}
function pointAt(g, F) {
  const half = F.lineLen(g) / 2;
  let run = 0;
  for (let i = 1; i < g.length; i++) {
    const [ax, ay] = F.xy(g[i - 1]), [bx, by] = F.xy(g[i]), l = Math.hypot(bx - ax, by - ay);
    if (run + l >= half && l) { const s = (half - run) / l; return [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * s, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * s]; }
    run += l;
  }
  return g[0];
}
function dirAt(g, F) {
  const [ax, ay] = F.xy(g[0]), [bx, by] = F.xy(g[g.length - 1]), l = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / l, (by - ay) / l];
}

// ---------- the paid areas (RDW Open Data Parkeren) --------------------------------------------------------------------------

const DAYS = { ZONDAG: 0, MAANDAG: 1, DINSDAG: 2, WOENSDAG: 3, DONDERDAG: 4, VRIJDAG: 5, ZATERDAG: 6 };
const live = (from, to, day) => String(from).slice(0, 8) <= day && day < String(to || '29991231').slice(0, 8);
const hhmm = (v) => { const n = +v; return Math.floor(n / 100) * 60 + (n % 100); };
/**
 * A fare code's price an hour (TARIEFDEEL, euros) and its first part where it has one: { rate, intro: null | { mins, amount } (one
 * charge for the first minutes: Rotterdam's Stop & Shop, €0.20 the first half hour) | { mins, rate } (a lower rate an hour for the
 * first minutes: its Stop & Sport, the first 3 hours) }. `rate` is what an hour costs from then on, the card's price. null for a fare
 * with more parts, whose hour has no one price.
 */
export function fareOf(parts) {
  const ps = (parts || []).slice().sort((a, b) => +a.startdurationfarepart - +b.startdurationfarepart);
  const hour = (p) => (+p.stepsizefarepart ? Math.round(((+p.amountfarepart * 60) / +p.stepsizefarepart) * 100) / 100 : null);
  if (ps.length === 1 && +ps[0].startdurationfarepart === 0) return { rate: hour(ps[0]), intro: null };
  const [a, b] = ps, mins = a ? +a.enddurationfarepart : 0;
  if (ps.length === 2 && +a.startdurationfarepart === 0 && +b.startdurationfarepart === mins && +b.enddurationfarepart >= 99999 && hour(b))
    return { rate: hour(b), intro: +a.stepsizefarepart === mins ? { mins, amount: +a.amountfarepart } : { mins, rate: hour(a) } };
  return null;
}
const money = (v) => '€' + v.toFixed(2);
/** An intro's words for the paid card's zone line, in English and Dutch: "Stop & Shop: €0.20 the first half hour". */
export function introWords(name, x) {
  const span = x.mins === 30 ? ['the first half hour', 'het eerste half uur'] : x.mins === 60 ? ['the first hour', 'het eerste uur']
    : x.mins % 60 ? [`the first ${x.mins} minutes`, `de eerste ${x.mins} minuten`] : [`the first ${x.mins / 60} hours`, `de eerste ${x.mins / 60} uur`];
  const nl = (v) => '€ ' + v.toFixed(2).replace('.', ',');
  return x.amount != null ? [`${name}: ${money(x.amount)} ${span[0]}`, `${name}: ${nl(x.amount)} ${span[1]}`]
    : [`${name}: ${money(x.rate)} an hour ${span[0]}`, `${name}: ${nl(x.rate)} per uur ${span[1]}`];
}
/**
 * Every paid area (GEBIED REGELING usage BETAALDP) in force on `day` ("YYYYMMDD"), with its outlines (GEOMETRIE GEBIED), its week
 * (TIJDVAK: a quarter hour is paid where a right to park can be claimed at a price, its base regulation's weekday windows) and each
 * quarter hour's price an hour and longest stay (TARIEFDEEL, maxdurationright). Left out: a regulation that sells a product rather
 * than hours (a day or evening card: its description names a "kaart"), the register's holiday and event day types (each City's own
 * list of holidays is read instead), and an area with no paid hour at all (an enforcement placeholder).
 * A fare with a first part (fareOf's intro) charges its later rate on the card, and the first part is a note for the card's zone
 * line where every paid hour of the area has the same one and its regulation names it ("Stop en Shop": `intro`).
 * → [{ id, shapes, bb, week (Uint8Array: 1 paid, 0 not), price (Float32Array, 0: no one price), max (Int16Array, minutes),
 *      rates: [euros], regs, fares, multi (a fare it can't read), intro: [english, dutch] | null }]
 */
export function paidAreas({ areas, shapes, regulations, hours, fares }, day) {
  const desc = new Map((regulations || []).map((r) => [r.regulationid, String(r.regulationdesc || '')]));
  const parts = {};
  for (const f of fares) if (live(f.startdatefarepart, f.enddatefarepart, day)) (parts[f.farecalculationcode] ||= []).push(f);
  const byReg = new Map();
  for (const t of hours) {
    if (!live(t.startdatetimeframe, t.enddatetimeframe, day) || !(t.daytimeframe in DAYS) || /kaart/i.test(desc.get(t.regulationid) || '')) continue;
    if (t.claimrightpossible === 'N') throw new Error(`RDW: ${t.regulationid} has a window with no right to park (${t.daytimeframe} ${t.starttimetimeframe}); read it before drawing it`);
    const code = t.farecalculationcode, fp = parts[code];
    if (!code || !fp || !fp.some((x) => +x.amountfarepart > 0)) continue;   // a free code, or none: not a paid hour
    const from = hhmm(t.starttimetimeframe), to = hhmm(t.endtimetimeframe);
    if (to <= from) continue;
    if (!byReg.has(t.regulationid)) byReg.set(t.regulationid, { week: new Uint8Array(SLOTS), price: new Float32Array(SLOTS), max: new Int16Array(SLOTS),
      intro: new Array(SLOTS).fill(''), rates: new Set(), fares: new Set(), multi: false });
    const r = byReg.get(t.regulationid), f = fareOf(fp), rate = f && f.rate;
    const named = /stop (en|&) (shop|sport)/i.exec(desc.get(t.regulationid) || ''), intro = f && f.intro && named ? introWords(`Stop & ${named[2][0].toUpperCase()}${named[2].slice(1).toLowerCase()}`, f.intro).join('\n') : '';
    for (const i of windowSlots({ days: [DAYS[t.daytimeframe]], from, to })) {
      r.week[i] = 1;
      if ((rate || 0) >= r.price[i]) { r.price[i] = rate || 0; r.max[i] = +t.maxdurationright > 0 ? +t.maxdurationright : 0; r.intro[i] = intro; }
    }
    if (rate) r.rates.add(rate); else r.multi = true;
    r.fares.add(code);
  }
  const shapeOf = new Map(), iso = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`;
  for (const s of shapes) {
    if (String(s.startdatearea || '').slice(0, 10) > iso || String(s.enddatearea || '9999').slice(0, 10) <= iso) continue;
    try { const g = wkt(s.areageometryastext); if (!shapeOf.has(s.areaid)) shapeOf.set(s.areaid, []); shapeOf.get(s.areaid).push(g); } catch { /* unreadable */ }
  }
  const by = new Map();
  for (const a of areas) {
    if (a.usageid !== 'BETAALDP' || !live(a.startdatearearegulation, a.enddatearearegulation, day) || !byReg.has(a.regulationid) || !shapeOf.has(a.areaid)) continue;
    const sh = shapeOf.get(a.areaid);
    if (!by.has(a.areaid)) by.set(a.areaid, { id: a.areaid, shapes: sh, bb: sh.map(bboxOf).reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]),
      week: new Uint8Array(SLOTS), price: new Float32Array(SLOTS), max: new Int16Array(SLOTS), intros: new Array(SLOTS).fill(''), rates: new Set(), regs: [], fares: new Set(), multi: false });
    const x = by.get(a.areaid), r = byReg.get(a.regulationid);
    for (let i = 0; i < SLOTS; i++) if (r.week[i]) { x.week[i] = 1; if (r.price[i] >= x.price[i]) { x.price[i] = r.price[i]; x.max[i] = r.max[i]; x.intros[i] = r.intro[i]; } }
    for (const v of r.rates) x.rates.add(v);
    for (const v of r.fares) x.fares.add(v);
    x.multi ||= r.multi;
    x.regs.push(a.regulationid);
  }
  return [...by.values()].filter((x) => x.week.some(Boolean)).map(({ intros, ...x }) => {
    // the first part's note, where every paid hour of the area has the same named one
    const seen = new Set(intros.filter((s, i) => x.week[i]));
    const one = seen.size === 1 ? [...seen][0] : '';
    return { ...x, rates: [...x.rates].sort((p, q) => p - q), fares: [...x.fares].sort(), intro: one ? one.split('\n') : null };
  });
}
/** The paid areas holding a point (an area's street section exception, "_U01", over its area), one shared answer per combination:
 *  { week, price, max, areas, rates, fares, multi } or null outside every one. */
export function paidAtFor(areas) {
  const memo = new Map();
  return (pt) => {
    let hit = areas.filter((a) => pt[0] >= a.bb[0] && pt[0] <= a.bb[2] && pt[1] >= a.bb[1] && pt[1] <= a.bb[3] && a.shapes.some((g) => inPolygon(pt, g)));
    if (hit.some((a) => /_U\d{2}$/.test(a.id))) hit = hit.filter((a) => /_U\d{2}$/.test(a.id));
    if (!hit.length) return null;
    const key = hit.map((a) => a.id).sort().join('+');
    if (memo.has(key)) return memo.get(key);
    const week = new Uint8Array(SLOTS), price = new Float32Array(SLOTS), max = new Int16Array(SLOTS);
    for (const a of hit) for (let i = 0; i < SLOTS; i++) if (a.week[i]) { week[i] = 1; if (a.price[i] >= price[i]) { price[i] = a.price[i]; max[i] = a.max[i]; } }
    const intros = new Set(hit.map((a) => (a.intro ? a.intro.join('\n') : '')));
    const out = { week, price, max, areas: hit.map((a) => a.id).sort(), rates: [...new Set(hit.flatMap((a) => a.rates))].sort((p, q) => p - q),
      fares: [...new Set(hit.flatMap((a) => a.fares))].sort(), multi: hit.some((a) => a.multi), intro: intros.size === 1 && hit[0].intro ? hit[0].intro : null };
    memo.set(key, out);
    return out;
  };
}

/** The paid card's zone line from a first part every one of a side's paid areas shares (Rotterdam's Stop & Shop), else ''. */
export const introZone = (ps) => (ps.length && ps.every((p) => p.intro && p.intro[0] === ps[0].intro[0]) ? ps[0].intro[0] : '');
/** The card's zone lines in Dutch, for city.json words_nl.zones: { english: dutch } for every area's first part. */
export const introZonesNl = (areas) => Object.fromEntries(areas.filter((a) => a.intro).map((a) => a.intro));

// ---------- a side's rule ------------------------------------------------------------------------------------------------------

/** A stretch's week for a car without a permit: paid in its paid area's hours, free outside them; outside every paid area unknown
 *  (the register says nothing about it: sideWeek leaves a side out where such kerb is half of it). */
export function stretchWeek(paid) {
  const w = new Uint8Array(SLOTS);
  for (let i = 0; i < SLOTS; i++) w[i] = !paid ? ST.UNKNOWN : paid.week[i] ? ST.PAID : ST.FREE;
  return w;
}

/**
 * A City's weekly markets (its market decree: scripts/cities/rotterdam.mjs MARKETS, utrecht.mjs MARKETS) → a function from a block to
 * the market on its stretch, or null. Parking is banned on a market's stretch around the market (Breedstraat's sign in Utrecht: Friday
 * 7 PM to Saturday 4 PM, with towing), hours the register still prices as paid, so sideRules leaves its sides out, never drawn
 * (Amsterdam's rule for its market streets). A block is on a market when it bears the market's street or square name (`streets`) and
 * comes within `within` metres of `at` ([lon, lat]: the market's square, or the City's address for it). A square's kerbs can bear other
 * streets' names (the Visserijplein's in Rotterdam): those are the market's `kerbs`, 'n<block> <L or R>', typed from its signs.
 */
export function marketOf(markets, F) {
  const dist = (a, b) => { const [ax, ay] = F.xy(a), [bx, by] = F.xy(b); return Math.hypot(ax - bx, ay - by); };
  return (b, lr) => markets.find((m) => (m.kerbs || []).includes(`n${b.id} ${lr}`)
    || (m.streets.includes(b.name) && b.coords.some((c) => dist(c, m.at) <= m.within))) || null;
}
export const MARKET_WHY = 'the stretch of a weekly market';

/**
 * Every side with parking along it → its CURB rules, or why it was left out. `paidAt` (paidAtFor), `zoneOf(stretches)` the card's
 * zone words for a side (or ''), `holidays`: { sundays: [ISO dates priced as a Sunday], sundaysName, runOnHolidays (paid hours
 * charge on holidays too: flag 1) }, `marketOf(block, side)` the weekly market on a side's stretch (marketOf above), whose sides are left
 * out. → { kept: Map(block id → { b, sides: { L|R: { rules, kind, areas, rates, fares, multi } } }),
 *   skipped: [{ c, side, s, why, cover, market? }], prices (the file's `paid` table), lens (m of kerb by kind) }
 */
export function sideRules(sides, blocks, paidAt, { zoneOf = () => '', sundays = [], sundaysName = '', runOnHolidays = false, marketOf = () => null } = {}) {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const kept = new Map(), skipped = [], prices = priceTable(), lens = { paid: 0, free: 0 };
  for (const [key, xs] of sides) {
    const [id, lr] = key.split('|'), b = byId.get(id), cv = cover(covered(xs.map((x) => [x.t0, x.t1]), b.len), b.len);
    const skip = (why, market) => skipped.push({ c: id, side: lr, s: b.name, why, cover: r1(cv * 100), ...(market ? { market: market.name } : {}) });
    if (cv < MIN_COVER) { skip(`parking along under ${MIN_COVER * 100}% of its kerb`); continue; }
    const bays = xs.map((x) => { const p = paidAt(x.pt); return { len: x.len, slots: stretchWeek(p), price: p && p.price, max: p && p.max, p }; });
    if (bays.every((x) => !x.p)) { skip('outside every paid area'); continue; }
    const r = sideWeek(bays);
    if (r.skip) { skip(r.skip === 'bays of an unknown rule' ? 'half of it or more outside every paid area' : r.skip); continue; }
    // a side that would be drawn, on a market's stretch: left out, so the count of those is the count the market costs
    const market = marketOf(b, lr);
    if (market) { skip(MARKET_WHY, market); continue; }
    let rules = rulesOf(r, { sundays, sundaysName });
    if (runOnHolidays) rules = rules.map((x) => (x[5] & FLAG.PAID ? [...x.slice(0, 5), x[5] | FLAG.NOT_SUSPENDED, ...x.slice(6)] : x));
    const inside = bays.filter((x) => x.p);
    rules = pricedRules(rules, sidePrices(inside, zoneOf(inside.map((x) => x.p))), prices);
    lens[r.kind] = (lens[r.kind] || 0) + Math.min(covered(xs.map((x) => [x.t0, x.t1]), b.len), b.len);
    if (!kept.has(id)) kept.set(id, { b, sides: {} });
    kept.get(id).sides[lr] = { rules, kind: r.kind, areas: [...new Set(inside.flatMap((x) => x.p.areas))].sort(),
      rates: [...new Set(inside.flatMap((x) => x.p.rates))].sort((p, q) => p - q), fares: [...new Set(inside.flatMap((x) => x.p.fares))].sort(), multi: inside.some((x) => x.p.multi) };
  }
  return { kept, skipped, prices: prices.paid, lens };
}

// ---------- neighbourhoods (CBS wijken en buurten, through PDOK) -----------------------------------------------------------------

export const CBS_WFS = 'https://service.pdok.nl/cbs/wijkenbuurten/2025/wfs/v1_0';
export const CBS_PAGE = 'https://www.pdok.nl/introductie/-/article/cbs-wijken-en-buurten';
/** A municipality's neighbourhoods (buurten), CC0: [{ name, g (GeoJSON), bb }] */
export async function fetchBuurten(gme) {
  const filter = `<Filter xmlns="http://www.opengis.net/fes/2.0"><PropertyIsEqualTo><ValueReference>gemeentenaam</ValueReference><Literal>${gme}</Literal></PropertyIsEqualTo></Filter>`;
  const j = await fetchJson(`${CBS_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=buurten&outputFormat=application/json&srsName=EPSG:4326&count=1000&FILTER=${encodeURIComponent(filter)}`);
  const out = (j.features || []).filter((f) => f.geometry && f.properties.buurtnaam && f.properties.water !== 'JA')
    .map((f) => ({ name: String(f.properties.buurtnaam).trim(), code: f.properties.buurtcode, g: f.geometry }));
  if (out.length < 20) throw new Error(`CBS: ${out.length} neighbourhoods for ${gme} (the service changed)`);
  return out;
}
export function hoodFinder(buurten) {
  const hs = buurten.map((h) => ({ ...h, bb: bboxOf(h.g) }));
  return (pt) => (hs.find((h) => pt[0] >= h.bb[0] && pt[0] <= h.bb[2] && pt[1] >= h.bb[1] && pt[1] <= h.bb[3] && inPolygon(pt, h.g)) || {}).name || '';
}

// ---------- the build ------------------------------------------------------------------------------------------------------------

/**
 * The whole build for one City: blocks from the national road file, the parking kerb along them, each side's rule from its paid
 * areas. → { out (segments.json's blocks), kinds, skipped, stats, prices, paidFacts }
 */
export function buildSides({ nwb, gme, wkd, areas, buurten, F, zoneOf, sundays, sundaysName, runOnHolidays, markets = [] }) {
  const segs = nwbSegments(nwb, gme), blocks = blocksOf(segs);
  for (const b of blocks) b.len = F.lineLen(b.coords);
  const placed = placeStretches(wkd, blocks, F);
  const paidAt = paidAtFor(areas), hoodAt = hoodFinder(buurten);
  const { kept, skipped, prices, lens } = sideRules(placed.sides, blocks, paidAt, { zoneOf, sundays, sundaysName, runOnHolidays, marketOf: marketOf(markets, F) });
  const out = [], kinds = {}, paidFacts = [];
  let rules = 0;
  for (const [id, { b, sides }] of kept) {
    const d = ['L', 'R'].filter((lr) => sides[lr]).map((lr) => {
      const s = sides[lr];
      kinds[s.kind] = (kinds[s.kind] || 0) + 1; rules += s.rules.length;
      if (s.kind === 'paid') paidFacts.push({ c: 'n' + id, side: lr, areas: s.areas, rates: s.rates, fares: s.fares, multi: s.multi });
      return [lr, sideLabel(b.coords, lr, F), s.rules];
    });
    const mid = b.coords[Math.floor(b.coords.length / 2)], h = hoodAt(mid);
    out.push({ c: 'n' + id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), ...(b.n ? { n: b.n } : {}), ...(b.o ? { o: b.o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const placedN = [...placed.sides.values()].reduce((t, xs) => t + xs.length, 0);
  return { out, kinds, rules, skipped, prices, paidFacts, lens,
    stats: { nwbSegments: nwb.length, carSegments: segs.length, blocks: blocks.length, wkdStretches: wkd.length, placed: placedN, notPlaced: placed.out, sidesWithParking: placed.sides.size } };
}

// ---------- one City's run: fetch (cached), build, write data/<id>/ -----------------------------------------------------------

const RDW_TABLES = { areas: 'qtex-qwd8', shapes: 'nsk3-v9n7', regulations: 'yefi-qfiq', hours: 'ixf8-gtwq', fares: '534e-5vdg', days: 'hpi4-mynq' };
export const RDW_PAGE = 'https://opendata.rdw.nl/browse?category=Parkeren';
export const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `node scripts/cities/<id>.mjs [--refresh] [--as-of YYYY-MM-DD]`: the register's hours and prices in force on that day (default:
 * today; Rotterdam's and Utrecht's 2027 rules start on 1 January, so the preview was built as of then: docs/multi-city/<id>.md).
 * `cfg`: { id, gme (the national road file's municipality), am (RDW area manager), lat, lon (the frame's centre), holidays (city.json's
 * list), sundays (the dates priced as a Sunday), runOnHolidays, zoneOf, zonesNl (the card's zone words in Dutch), markets (the weekly
 * markets, marketOf) and marketsSources (their decree and the City's page), cityJson(facts), report(extra facts) }
 */
export async function runCity(cfg, root) {
  const { id, gme, am } = cfg, log = (...a) => console.error(`[${id}]`, ...a);
  const OUT = `${root}data/${id}/`, CACHE = process.env.CURB_CACHE_DIR || `${root}private/cache/${id}/`;
  const argv = process.argv, refresh = argv.includes('--refresh'), i = argv.indexOf('--as-of');
  const asOf = i > 0 ? argv[i + 1] : new Date().toISOString().slice(0, 10);
  if (!ISO_DAY.test(asOf)) throw new Error(`--as-of ${asOf}: a day as YYYY-MM-DD`);
  const cached = async (file, fetcher) => {
    const f = CACHE + file;
    if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
    log('fetching', file, '…');
    const v = await fetcher();
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(f, JSON.stringify(v));
    return v;
  };
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const nwb = await cached('nwb.json', () => fetchNwb(gme));
  const rdw = {};
  for (const [k, t] of Object.entries(RDW_TABLES)) rdw[k] = await cached(`rdw-${k}.json`, () => fetchJson(`https://opendata.rdw.nl/resource/${t}.json?$limit=50000&$where=areamanagerid='${am}'`));
  for (const k of Object.keys(RDW_TABLES)) if (!rdw[k].length || rdw[k].length >= 50000) throw new Error(`RDW ${k}: ${rdw[k].length} rows for area manager ${am} (none, or past one page)`);
  const box = bboxOf({ type: 'MultiLineString', coordinates: nwb.map((x) => (x.g && x.g.type === 'LineString' ? x.g.coordinates : (x.g && x.g.coordinates || []).flat())) });
  const wkd = await cached('wkd.json', () => fetchWkd(box));
  const buurten = await cached('buurten.json', () => fetchBuurten(gme));
  log(`${nwb.length} NWB segments, ${wkd.length} parking surface stretches, ${buurten.length} neighbourhoods; RDW: ${rdw.areas.length} area regulations, ${rdw.hours.length} windows, ${rdw.fares.length} fare parts`);

  const day = asOf.replace(/-/g, ''), areas = paidAreas(rdw, day), F = frame(cfg.lat, cfg.lon);
  const sundays = (cfg.sundays || []).filter((d) => d >= asOf).sort();   // the days still to come: a past one only lengthens every street's line
  const r = buildSides({ nwb, gme, wkd, areas, buurten, F, zoneOf: cfg.zoneOf || (() => ''), sundays, sundaysName: sundays.length ? 'sundays' : '', runOnHolidays: !!cfg.runOnHolidays, markets: cfg.markets });
  const sideCount = Object.values(r.kinds).reduce((t, v) => t + v, 0);
  log(`${areas.length} paid areas as of ${asOf}; ${r.out.length} blocks, ${sideCount} sides`, r.kinds, `${r.rules} rules; skipped`, tally(r.skipped, (x) => x.why));

  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, asOf, preview: true, sources: [RDW_PAGE, WKD_PAGE, 'https://www.pdok.nl/introductie/-/article/nationaal-wegen-bestand-nwb-', CBS_PAGE],
      license: 'Paid areas, hours and prices: RDW Open Data Parkeren, public domain (CC0 1.0). Parking surfaces: Wegkenmerkendatabase parkeervlakken (Rijkswaterstaat), CC0 1.0. Streets: NWB Wegen (Rijkswaterstaat), CC0 1.0. Neighbourhoods: CBS Wijken en Buurten 2025 (via PDOK), CC0 1.0. This file, derived from them: CC0 1.0.',
      format: `CURB city segments (docs/multi-city/city-build.md): c = "n" + the block's first NWB wegvak id; paid sides only (flag 128${cfg.runOnHolidays ? ' | 1: paid on holidays too' : ''}${sundays.length ? '; the dates priced as a Sunday, `dates.sundays`, as listed rules, flag 129' : ''}; the paid card's price at rule[7]), each the hours of the RDW paid area its parking kerb lies in; a weekly market's stretch left out; a side not listed is not in the data, not free` },
    ...(sundays.length ? { dates: { sundays } } : {}),
    paid: r.prices,
    b: r.out }));
  const lats = r.out.flatMap((x) => x.g.map((q) => q[1])), lngs = r.out.flatMap((x) => x.g.map((q) => q[0]));
  const bounds = [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4)));
  const used = new Set(r.out.map((b) => b.h).filter(Boolean));
  const neighborhoods = [...used].sort((a, b) => a.localeCompare(b, 'nl')).map((name) => {
    const bb = buurten.filter((h) => h.name === name).map((h) => bboxOf(h.g)).reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]);
    return { name, bbox: bb.map((v) => v.toFixed(4)).join(',') };
  });
  const city = cfg.cityJson({ bounds, neighborhoods, areas, prices: r.prices, fetched: { nwb: fetched('nwb.json'), rdw: fetched('rdw-areas.json'), wkd: fetched('wkd.json'), cbs: fetched('buurten.json') } });
  city.holidays = Object.fromEntries(Object.entries(city.holidays).filter(([d]) => d >= asOf));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const report = {
    generated, asOf, preview: true,
    in: { nwbSegments: r.stats.nwbSegments, carSegments: r.stats.carSegments, blocks: r.stats.blocks, wkdStretches: r.stats.wkdStretches, neighbourhoods: buurten.length,
      rdw: Object.fromEntries(Object.keys(RDW_TABLES).map((k) => [k, rdw[k].length])), paidAreas: areas.length },
    meaning: 'A stretch of parking kerb (WKD) for a car without a permit: paid in the hours of the RDW paid area it lies in (5 m off the centreline on its side), free outside them; outside every paid area the register says nothing, so a side mostly there is left out. Signed bays (loading, permit holders, disabled drivers, car sharing, charging) are not in these data.',
    paidAreas: areas.map((a) => ({ id: a.id, regs: a.regs.join(', '), fares: a.fares.join(', '), rates: a.rates.map((v) => '€' + v.toFixed(2)), fareChangesWithStay: a.multi || undefined })),
    placement: { method: `Each WKD stretch (the parking surface along one side of an NWB segment, from its "van" to its "tot" metre) on the block (current NWB, joined end to end) whose line passes within 4 m of its middle in the same direction; its side turned where the block runs the other way. Left out: stretches deeper than ${MAX_DEPTH} m² of surface a metre of kerb (a car park reaching the street).`,
      placed: r.stats.placed, notPlaced: r.stats.notPlaced, sidesWithParking: r.stats.sidesWithParking },
    sides: { drawn: sideCount, skipped: r.skipped.length, skippedWhy: tally(r.skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(r.skipped, (x) => x.why)).map((why) => [why, r.skipped.filter((x) => x.why === why).slice(0, 6).map((x) => `${x.s} (n${x.c} ${x.side}, ${x.cover}% of its kerb)`)])),
      coverRule: `A side is drawn when its parking stretches cover ${MIN_COVER * 100}% or more of its kerb (the block less 10 m at each end)` },
    out: { blocks: r.out.length, sides: sideCount, bothSides: r.out.filter((x) => x.d.length === 2).length, rules: r.rules, byKind: r.kinds,
      km: Object.fromEntries(Object.entries(r.lens).map(([k, v]) => [k, km(v)])), neighbourhoods: used.size, noNeighbourhood: r.out.filter((x) => !x.h).length,
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    paidFacts: { sides: r.paidFacts.length, rates: tally(r.paidFacts, (x) => x.rates.map((v) => '€' + v.toFixed(2)).join(' / ') || '(a fare that changes with the stay)'),
      entries: r.prices, examples: r.paidFacts.slice(0, 6) },
    ...(cfg.markets ? { markets: { rule: 'A side that would be drawn on a weekly market\'s stretch (a block named after the market\'s street or square, within its radius of the market) is left out, never drawn: parking is banned there around the market, hours the register prices as paid (Breedstraat\'s sign in Utrecht: no parking Friday 7 PM to Saturday 4 PM, towing).',
      sources: cfg.marketsSources, leftOut: cfg.markets.map((m) => ({ market: m.name, when: m.when, sides: r.skipped.filter((x) => x.market === m.name).map((x) => `${x.s} (n${x.c} ${x.side})`) })) } } : {}),
    ...(cfg.report ? cfg.report({ rdw, asOf }) : {}),
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/${id}/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

