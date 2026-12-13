#!/usr/bin/env node
// Córdoba (Ciudad de Córdoba, Argentina) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/cordoba.md).
// The City publishes no curb rule layer. Three rules can still be drawn:
//
//   1. The left side rule. The Traffic Code (Ordenanza 9981, art. 75 and art. 76 f) says park on the right side of the
//      roadway, relative to the direction of traffic, and bans parking on its left flank unless a sign says otherwise;
//      left side parking can only be signed where the roadway is wider than 9 m. It applies to every street: on a one way
//      street the left curb is never allowed, on a two way street each curb is the right side of its own lane. The
//      direction of traffic comes from OpenStreetMap (`oneway`), because the City's street layer has none (ODbL, credited).
//   2. Paid parking (Ordenanza 10425 as changed by Ordenanza 13645 of May 2026): Monday to Friday 8 to 20, Saturday 8 to
//      14, free on Sundays and holidays. The paid block sides come from the City's own map on its parking page
//      (cordoba.gob.ar/constatadores-urbanos), layer "Trazas" (TRANSPORTE_MOVILIDAD:vt_efectores_municipales_zonas_scem):
//      one line per paid curb side, drawn off the centerline, for the central SEMM zone and the cooperatives' zones. Event
//      only sides (tipo EVENTO) and motorcycle bays are left out.
//   3. The same map's "Zona Prohibido Estacionar" (vt_zonas_prohibido_estacionar, "arterias de estacionamiento prohibido"):
//      street corridors in the center where parking is not allowed. A block mostly inside one is never, on both sides.
//
// Sides follow the Buenos Aires pattern (city.json `kinds`): a side with no rules is free all day; paid is its paid windows
// flagged 128; never is seven all-day rules flagged 1|2|32 (towable: art. 80 a). The map covers the central districts
// only (BOX below): the whole city is about 48,000 street segments, too big for one segments.json.
//
// Run: node scripts/cities/cordoba.mjs [--refresh]   (inputs cached in private/cache/cordoba/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { limits, hoodAt, compass } from './santa-monica.mjs';
import { FLAG, kindOf, derivedHolidays } from './buenos-aires.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/cordoba/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/cordoba/';
const log = (...a) => console.error('[cordoba]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

// The central districts: Centro, Nueva Córdoba, Güemes, Alberdi, Alta Córdoba, General Paz, San Vicente and the barrios
// between them; it holds the whole SEMM zone and the cooperatives' zones nearest to it. [west, south, east, north]
export const BOX = [-64.225, -31.445, -64.150, -31.380];
// OpenStreetMap streets, fetched from Overpass in tiles that cover BOX (one big query times out)
const OSM_TILES = [[-31.47, -64.29, -31.395, -64.20], [-31.47, -64.20, -31.395, -64.11], [-31.395, -64.29, -31.32, -64.20],
  [-31.395, -64.20, -31.37, -64.155], [-31.395, -64.155, -31.32, -64.11]];
const OVERPASS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter'];
const HIGHWAYS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street';
const GEO = 'https://geoportal.cordoba.gob.ar/api/v1/geoserver/wfs/proxy?service=WFS&version=1.1.0&request=GetFeature'
  + '&outputFormat=application/json&typename=TRANSPORTE_MOVILIDAD:';
const GIS = 'https://gis.cordoba.gob.ar/server/rest/services/Catastro/Catastro_capas_v3/FeatureServer/52/query?where=1%3D1'
  + '&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=nombre&outSR=4326&f=geojson&geometry=';
export const SOURCES = {
  traces: { url: GEO + 'vt_efectores_municipales_zonas_scem', file: 'vt_efectores_municipales_zonas_scem.json',
    page: 'https://cordoba.gob.ar/constatadores-urbanos/' },
  banned: { url: GEO + 'vt_zonas_prohibido_estacionar', file: 'vt_zonas_prohibido_estacionar.json',
    page: 'https://cordoba.gob.ar/constatadores-urbanos/' },
  barrios: { url: GIS + encodeURIComponent('-64.24,-31.46,-64.13,-31.36'), file: 'barrios.json' },
  // the City's street centerlines (Catastro "Calles"): no direction of traffic, used only to tell which side of the street
  // each paid trace is drawn on (the traces are drawn about 4.5 m off these lines, not off OpenStreetMap's)
  streets: { url: GIS.replace('/52/query', '/43/query').replace('outFields=nombre', 'outFields=objectid,nombrecalle&orderByFields=objectid')
    + encodeURIComponent('-64.23,-31.45,-64.145,-31.375'), file: 'calles.json' },
  holidays: { url: 'https://www.argentina.gob.ar/sites/default/files/holidays-2026-es.json', file: 'holidays-2026.json' },
};
const osmFile = ([s, w, n, e]) => `osm/${s}_${w}_${n}_${e}.json`;

const LAT0 = -31.42, LON0 = -64.19, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
// Avenues and boulevards are left out of the left side rule (neither side drawn from it; their paid traces and the
// corridors still are). Street View of Av. Colón downtown (January 2024): traffic runs east, cars park along the left
// (north) curb and the right curb is painted yellow and empty, the bus side. Ordenanza 9981 art. 75 allows signed left
// parking on roadways over 9 m, and the City's left-only paid traces are mostly on avenues, so on them the rule guesses
// both sides wrong too often to draw.
export const AVENUE = /^(avenida|bulevar|boulevard)\b/i;

export function len(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}

// ---------- rules ----------------------------------------------------------------------------------

// Never: every day, all day, holidays too, towable (art. 80 a: "estacionado en lugar prohibido"), a no parking rule.
export const NEVER_RULES = [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING]);
// Paid (Ordenanza 10425 art. 3, as changed by Ordenanza 13645): Monday to Friday 8 to 20, Saturday 8 to 14, free on
// Sundays and holidays (suspended on holidays: no flag 1). Not towable as such (art. 80 k: only after 5 hours unpaid).
export const PAID_RULES = [1, 2, 3, 4, 5].map((d) => [d, 8, 20, 31, 0, FLAG.PAID]).concat([[6, 8, 14, 31, 0, FLAG.PAID]]);

/** OSM tags → the direction of traffic along the way: 1 (its drawing direction), -1 (against it), 0 (both), or null when
 *  the way can't be used ('reversible', 'alternating'). `tagged` says whether OSM states it (no tag: two way by default). */
export function direction(tags = {}) {
  const v = String(tags.oneway ?? '').trim().toLowerCase();
  if (tags.junction === 'roundabout' || tags.junction === 'circular') return { dir: v === '-1' ? -1 : 1, tagged: true };
  if (v === 'yes' || v === 'true' || v === '1') return { dir: 1, tagged: true };
  if (v === '-1' || v === 'reverse') return { dir: -1, tagged: true };
  if (v === 'no' || v === 'false' || v === '0') return { dir: 0, tagged: true };
  if (!v) return { dir: 0, tagged: false };
  return { dir: null, tagged: true };
}

/** Why a street way is left off the map, or '' to keep it. Kept: streets with curbs where the general rule applies. */
export function skipWay(tags = {}) {
  const hw = tags.highway;
  if (!/^(primary|secondary|tertiary|unclassified|residential)$/.test(hw || '')) return 'class ' + hw;   // ramps, the ring road, living streets
  if (tags.junction === 'roundabout' || tags.junction === 'circular') return 'roundabout';   // art. 76 b: no parking in rotondas
  if (tags.area === 'yes') return 'area';
  if (tags.bridge && tags.bridge !== 'no') return 'bridge';
  if (tags.tunnel && tags.tunnel !== 'no') return 'tunnel';
  if (/^(private|no)$/.test(tags.access || '')) return 'private';
  if (direction(tags).dir === null) return 'oneway ' + tags.oneway;
  if (!tags.name) return 'no name';
  return '';
}

/** A block's two sides from its direction, its geometry already drawn in the direction of traffic when one way: on a one
 *  way street L is the left of traffic (never) and R its right (free); on a two way street both curbs are free. */
export function baseSides(dir, coords) {
  if (dir) return [['L', 'Left side', NEVER_RULES], ['R', 'Right side', []]];
  return [['L', compass(coords, 'L', xy) + ' side', []], ['R', compass(coords, 'R', xy) + ' side', []]];
}

/** A paid trace's properties → why it is left out, or '' to keep it as a paid side. */
export function skipTrace(p = {}) {
  if (p.tipo !== 'SEMM' && p.tipo !== 'COOPERATIVA') return 'tipo ' + p.tipo;   // EVENTO: only during mass events
  if (p.tipo_zona === 'MOTO') return 'motorcycles';
  return '';
}

/**
 * OSM street ways → blocks: each way cut at every node it shares with another street (`shared`: node id → how many ways
 * use it), pieces shorter than `minM` left out. A one way piece drawn against the traffic is turned round, so that its
 * first point to its last is the direction of traffic. Returns [{ id, name, dir, tagged, coords, way }].
 */
export function splitWays(ways, shared, { minM = 8 } = {}) {
  const out = [];
  for (const w of ways) {
    const { dir, tagged } = direction(w.tags), g = w.geometry, nodes = w.nodes;
    let start = 0;
    for (let i = 1; i < nodes.length; i++) {
      if (i < nodes.length - 1 && (shared.get(nodes[i]) || 0) < 2) continue;
      let coords = g.slice(start, i + 1).map((p) => [p.lon, p.lat]);
      const id = `${w.id}.${nodes[start]}`;
      start = i;
      if (len(coords) < minM) continue;
      if (dir === -1) coords = coords.reverse();
      out.push({ id, name: w.tags.name, dir: dir === 0 ? 0 : 1, tagged, coords, way: w.id });
    }
  }
  return out;
}

// ---------- names, neighborhoods, holidays --------------------------------------------------------------

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'al', 'en']);
// the catastro writes barrios in capitals without accents; the common words get theirs back
const ACCENT = { CORDOBA: 'Córdoba', GUEMES: 'Güemes', VELEZ: 'Vélez', MARTIN: 'Martín', JOSE: 'José', PARANA: 'Paraná',
  AMERICA: 'América', JARDIN: 'Jardín', AMPLIACION: 'Ampliación', SANTISIMA: 'Santísima', MAXIMO: 'Máximo', TRANSITO: 'Tránsito' };
/** "ALTA CORDOBA" → "Alta Córdoba", "1RA. JUNTA" → "1ra. Junta", "JUAN B. JUSTO" → "Juan B. Justo". */
export function barrioName(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').split(' ').map((w, i) => {
    const up = w.toUpperCase().replace(/[^A-Z]/g, '');
    if (ACCENT[up] && up === w.toUpperCase()) return ACCENT[up];
    const lo = w.toLowerCase();
    if (i && SMALL.has(lo)) return lo;
    return lo.replace(/(^|[-'’(.])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
  }).join(' ');
}

// Paid parking is free on "feriados" (Ordenanza 13645 art. 3). National holidays (inamovible, trasladable) and the
// holidays the national list names for Córdoba ("especial" ... "Córdoba") count; days the list calls "no laborable"
// (the tourist ones included) are not feriados and stay paid. Provincial or municipal days off (the City's own
// anniversary on 6 July, San Jerónimo on 30 September) are not in the list and are not used: unverified.
export function holidaysCordoba(file) {
  const items = (file?.mainEntity?.itemListElement || []).map((x) => x.item).filter(Boolean);
  if (items.length < 20) throw new Error(`holidays: ${items.length} items, expected the year's list`);
  const out = {};
  for (const i of items) {
    const kind = i.additionalProperty?.value, d = i.startDate, name = String(i.name || '').replace(/\s+/g, ' ').trim();
    const here = kind === 'especial' && /Córdoba/i.test(name);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(kind === 'inamovible' || kind === 'trasladable' || here)) continue;
    out[d] = out[d] || name.replace(/\s*feriado en .*$/i, '').replace(/\s*\(\d+\/\d+\)$/, '');
  }
  return out;
}

// ---------- geometry helpers ----------------------------------------------------------------------------

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polysOf = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
export const inPolys = (pt, polys) => polys.some((rings) => inRing(pt, rings[0]) && !rings.slice(1).some((h) => inRing(pt, h)));
/** The share of a line's length inside the polygons, sampled every `step` m. */
export function shareInside(coords, polys, step = 5) {
  let n = 0, hit = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i], [ax, ay] = xy(a), [bx, by] = xy(b), k = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k, p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      n++; if (inPolys(p, polys)) hit++;
    }
  }
  return n ? hit / n : 0;
}
const inBox = (c, [w, s, e, n]) => c.some(([lo, la]) => lo >= w && lo <= e && la >= s && la <= n);

/** Lines → a lookup of the nearest segment within `maxD` m whose direction is within ~37° of a given one (either way):
 *  near([x, y], [ux, uy]) → { line, d, ax, ay, dx, dy, s } in projected metres, or null. */
export function segGrid(lines, maxD = 15) {
  const CELL = 50, cell = (v) => Math.floor(v / CELL), grid = new Map();
  for (const line of lines) {
    const pts = line.coords.map(xy);
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      for (let cx = cell(Math.min(x1, x2) - maxD); cx <= cell(Math.max(x1, x2) + maxD); cx++)
        for (let cy = cell(Math.min(y1, y2) - maxD); cy <= cell(Math.max(y1, y2) + maxD); cy++) {
          const k = cx + ',' + cy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([x1, y1, x2, y2, line]);
        }
    }
  }
  return ([px, py], [ux, uy], cosMin = 0.8) => {
    let best = null;
    for (const [ax, ay, bx, by, line] of grid.get(cell(px) + ',' + cell(py)) || []) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      if (!l2 || Math.abs(dx * ux + dy * uy) / Math.sqrt(l2) < cosMin) continue;
      const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
      if (d <= maxD && (!best || d < best.d)) best = { line, d, ax, ay, dx, dy, s };
    }
    return best;
  };
}

/**
 * Paid traces → block sides. Every 5 m of trace goes to the nearest block (OpenStreetMap centerline) within 15 m whose
 * direction is within ~37° of the trace's. The side is read from the City's own centerline, which the traces are drawn
 * about 4.5 m off: the vector from that centerline to the trace points to the curb, and the block's side is the one
 * that vector points to. Where no City centerline is near, or the trace sits on it (under 1 m), the side is where the
 * trace lies relative to the block's centerline (`osm`). Returns { sides: Map("blockId|L" → { len }), unassigned,
 * sampled, placed, by: { city, osm } } (lengths in m).
 */
export function placeTraces(curbs, blocks, streets, { maxD = 15, step = 5 } = {}) {
  const nearBlock = segGrid(blocks, maxD), nearStreet = segGrid(streets, maxD);
  const sides = new Map(), unassigned = [], by = { city: 0, osm: 0 };
  let sampled = 0, placed = 0;
  for (const curb of curbs) {
    let cLen = 0, cPlaced = 0;
    for (const part of curb.coords) {
      const pts = part.map(xy);
      for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], L = Math.hypot(x2 - x1, y2 - y1);
        if (!L) continue;
        const n = Math.max(1, Math.round(L / step)), w = L / n, u = [(x2 - x1) / L, (y2 - y1) / L];
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n, p = [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
          cLen += w;
          const b = nearBlock(p, u);
          if (!b) continue;
          const c = nearStreet(p, u);
          let vx = p[0] - b.ax, vy = p[1] - b.ay, how = 'osm';
          if (c && c.d >= 1) { vx = p[0] - (c.ax + c.s * c.dx); vy = p[1] - (c.ay + c.s * c.dy); how = 'city'; }
          const side = b.dx * vy - b.dy * vx > 0 ? 'L' : 'R', key = b.line.id + '|' + side;
          if (!sides.has(key)) sides.set(key, { len: 0 });
          sides.get(key).len += w;
          cPlaced += w; by[how] += w;
        }
      }
    }
    sampled += cLen; placed += cPlaced;
    if (cPlaced < cLen / 2) unassigned.push({ id: curb.id, len: Math.round(cLen) });
  }
  return { sides, unassigned, sampled, placed, by };
}
function midpoint(c) {
  let half = len(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const d = len([c[i - 1], c[i]]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]; }
    half -= d;
  }
  return c[c.length - 1];
}

// ---------- build -----------------------------------------------------------------------------------

const r6 = (v) => Math.round(v * 1e6) / 1e6;

async function getJSON(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${url.slice(0, 120)}: HTTP ${r.status}`);
  return r.json();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The cached copy of `file`, else `fetchIt()`'s answer, kept for next time
async function cached(file, refresh, fetchIt) {
  const f = CACHE + file;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', file, '…');
  const v = await fetchIt();
  fs.mkdirSync(f.replace(/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
// an ArcGIS layer, page by page (2,000 features a page)
async function paged(url) {
  const features = [];
  for (let offset = 0; ; offset += 2000) {
    const v = await getJSON(`${url}&resultOffset=${offset}&resultRecordCount=2000`);
    features.push(...(v.features || []));
    if (!(v.features || []).length || !(v.exceededTransferLimit || v.properties?.exceededTransferLimit)) break;
    await sleep(500);
  }
  return { type: 'FeatureCollection', features };
}
// Overpass's public servers turn big queries away at busy times: small tiles, a pause, a few tries, two servers
async function osmTile([s, w, n, e]) {
  const q = `[out:json][timeout:180];way["highway"~"^(${HIGHWAYS})$"](${s},${w},${n},${e});out body geom;`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const server = OVERPASS[attempt % OVERPASS.length];
    try {
      return await getJSON(server, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    } catch (err) { log(new URL(server).host, String(err.message || err)); await sleep(20000 * (attempt + 1)); }
  }
  throw new Error(`OpenStreetMap tile ${s},${w},${n},${e}: every try failed`);
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const get = ({ file, url, page }) => cached(file, refresh, () => getJSON(url, page ? { headers: { Referer: page } } : {}));
  const traces = (await get(SOURCES.traces)).features;
  const banned = (await get(SOURCES.banned)).features;
  const barrios = (await get(SOURCES.barrios)).features;
  const cityStreets = (await cached(SOURCES.streets.file, refresh, () => paged(SOURCES.streets.url))).features;
  const holidays2026 = await get(SOURCES.holidays);
  const ways = new Map();
  let osmBase = '';
  for (const tile of OSM_TILES) {
    const v = await cached(osmFile(tile), refresh, () => osmTile(tile));
    osmBase = osmBase || v.osm3s?.timestamp_osm_base || '';
    for (const w of v.elements || []) if (w.type === 'way' && w.geometry) ways.set(w.id, w);
  }
  if (traces.length < 1000) throw new Error(`paid traces: ${traces.length}, expected about 1,960 (the layer changed)`);
  const tp = traces[0].properties || {};
  for (const k of ['tipo', 'nombre_calle', 'lado_tramo', 'paridad', 'rango_altura', 'codigo_scem', 'tipo_zona'])
    if (!(k in tp)) throw new Error(`paid traces: no field ${k} (the layer changed)`);
  if (banned.length < 1) throw new Error('no parking corridors: empty layer');
  if (barrios.length < 100) throw new Error(`barrios: ${barrios.length}, expected about 260`);
  if (cityStreets.length < 10000) throw new Error(`City streets: ${cityStreets.length}, expected about 14,000`);
  if (ways.size < 10000) throw new Error(`OpenStreetMap: ${ways.size} ways, expected about 18,000`);
  log(`${traces.length} paid traces, ${banned.length} no parking zone, ${barrios.length} barrios, ${ways.size} OSM ways (${osmBase})`);

  // 1. blocks: every street way that touches BOX, cut at intersections. The node counts use every downloaded way, so a
  //    street is also cut where a ramp or a ring road meets it.
  const shared = new Map();
  for (const w of ways.values()) for (const n of new Set(w.nodes)) shared.set(n, (shared.get(n) || 0) + 1);
  const kept = [], skipped = {};
  for (const w of ways.values()) {
    if (!inBox(w.geometry.map((p) => [p.lon, p.lat]), BOX)) continue;
    const why = skipWay(w.tags);
    if (why) { const k = why.replace(/^class .*/, 'class ' + w.tags.highway); skipped[k] = (skipped[k] || 0) + 1; continue; }
    kept.push(w);
  }
  const pieces = splitWays(kept, shared).filter((p) => inBox([midpoint(p.coords)], BOX));
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const ends = limits(pieces, { project: xy });

  // 2. the paid traces → block sides, by geometry (they are drawn about 4.5 m off the City's centerline, on their side)
  const linesOf = (g) => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
  const traceSkip = {}, paidCurbs = [];
  for (const f of traces) {
    const p = f.properties || {}, why = skipTrace(p);
    if (why) { traceSkip[why] = (traceSkip[why] || 0) + 1; continue; }
    const parts = linesOf(f.geometry);
    if (parts.length) paidCurbs.push({ id: p.codigo_scem, coords: parts, tipo: p.tipo });
  }
  const streetLines = cityStreets.flatMap((f) => linesOf(f.geometry).map((coords) => ({ id: f.properties?.objectid, coords })));
  const m = placeTraces(paidCurbs, pieces, streetLines);
  const paidSides = new Set(), weakPaid = { sides: 0, m: 0 };
  for (const [key, side] of m.sides) {
    const [id] = key.split('|'), b = byId.get(id), blockLen = len(b.coords);
    const need = Math.max(Math.min(15, 0.6 * blockLen), 0.3 * blockLen) - 0.5;
    if (side.len >= need) paidSides.add(key); else { weakPaid.sides++; weakPaid.m += side.len; }
  }
  const outsideBox = paidCurbs.filter((c) => !c.coords.some((part) => inBox(part, BOX))).length;

  // 3. the no parking corridors in the center
  const bannedPolys = banned.flatMap((f) => polysOf(f.geometry));

  // 4. sides
  const counts = { free: 0, paid: 0, never: 0 }, why = { leftRule: 0, corridor: 0, paidOnLeft: 0, paidInCorridor: 0, paidOnTwoWay: 0, avenueLeftOut: 0 };
  const lengthBy = { oneWay: 0, twoWayTagged: 0, twoWayUntagged: 0 }, out = [];
  // a block OSM leaves untagged on a street it tags one way elsewhere is probably one way too: its left side would read
  // free where the rule bans parking. Left out (neither side from the rule) until the City sends directions; Street View
  // checks in docs/multi-city/cordoba.md.
  const oneWayNames = new Set(pieces.filter((p) => p.dir && p.name).map((p) => p.name));
  const gaps = { leftOut: 0, sides: 0, samples: [] };
  for (const p of pieces) {
    const gap = !p.tagged && !!p.name && oneWayNames.has(p.name) && !AVENUE.test(p.name);   // avenues are left out already
    if (gap) { gaps.leftOut++; const m = midpoint(p.coords); gaps.samples.push({ s: p.name, l: (ends.get(p) || []).join(' - '), at: [r6(m[1]), r6(m[0])], d: Math.hypot(m[0] + 64.1855, m[1] + 31.4165) }); }   // degrees from the center, to sort the samples
    const L = len(p.coords);
    lengthBy[p.dir ? 'oneWay' : p.tagged ? 'twoWayTagged' : 'twoWayUntagged'] += L;
    const corridor = bannedPolys.length && shareInside(p.coords, bannedPolys) >= 0.6;
    const d = baseSides(p.dir, p.coords).map(([lr, label, rules]) => {
      const paid = paidSides.has(p.id + '|' + lr);
      if (paid) {
        if (corridor) why.paidInCorridor++;
        if (p.dir && lr === 'L') why.paidOnLeft++;
        if (!p.dir) why.paidOnTwoWay++;
        return [lr, label, PAID_RULES];
      }
      if (corridor) { why.corridor++; return [lr, label, NEVER_RULES]; }
      if (AVENUE.test(p.name)) { why.avenueLeftOut++; return null; }
      if (gap) { gaps.sides++; return null; }
      if (rules.length) why.leftRule++;
      return [lr, label, rules];
    }).filter(Boolean);
    if (!d.length) continue;
    for (const [, , rules] of d) counts[kindOf(rules)]++;
    const [a, z] = ends.get(p) || ['', ''];
    const hood = barrioName(hoodAt(midpoint(p.coords), barrios, 'nombre'));
    out.push({ c: p.id, s: p.name, l: [a, z].filter(Boolean).join(' - '), ...(hood ? { h: hood } : {}),
      g: p.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  const holidays = { ...holidaysCordoba(holidays2026), ...derivedHolidays(2027) };
  const lats = out.flatMap((b) => b.g.map((pt) => pt[1])), lngs = out.flatMap((b) => b.g.map((pt) => pt[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((s, b) => s + b.d.length, 0);
  const seg = {
    _meta: { generated, preview: true, format: 'CURB city segments (docs/multi-city/city-build.md); a side with no rules is free all day',
      sources: [SOURCES.traces.url, SOURCES.banned.url, 'OpenStreetMap (© OpenStreetMap contributors, ODbL), ' + osmBase, SOURCES.barrios.url] },
    b: out,
  };
  const city = {
    id: 'cordoba', name: 'Córdoba', region: 'Argentina', tz: 'America/Argentina/Cordoba',
    center: [-31.4165, -64.1855], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((pt) => pt.map(r6)),
    holidays, holidaysSource: 'https://www.argentina.gob.ar/feriados', holidayRule: 'all',
    fine: '5 to 15 UEM', tow: 'yes',
    fineSource: 'https://fiscalizacionycontrol.cordoba.gob.ar/wp-content/uploads/sites/40/2026/03/CODIGO-DE-CONVIVENCIA-0912026.pdf',
    agency: 'Municipalidad de Córdoba',
    scheduleUrl: 'https://cordoba.gob.ar/constatadores-urbanos/',
    portal: 'https://cordoba.gob.ar/constatadores-urbanos/',
    kinds: true,   // free, paid and never sides are kept and drawn (lib/city.js, index.html KIND)
    languages: ['es', 'en'],
    // the line under the paid card's hours (index.html; the hours come from each side's rules)
    paidNote: 'Free on Sundays and holidays · pay in the SEMM Cba app or with the QR code on the block\'s sign',
    sources: [
      { name: 'Zonas de estacionamiento medido y controlado, trazas (Municipalidad de Córdoba, geoportal map on its parking page)',
        url: SOURCES.traces.url, page: SOURCES.traces.page,
        license: 'None stated. Published on the City\'s parking page; permission asked, not public until the City answers',
        fetched: fetched(SOURCES.traces.file) },
      { name: 'Zona prohibido estacionar (the same map)', url: SOURCES.banned.url, page: SOURCES.banned.page,
        license: 'None stated (as above)', fetched: fetched(SOURCES.banned.file) },
      { name: 'OpenStreetMap streets and direction of traffic (oneway)', url: 'https://www.openstreetmap.org/copyright',
        license: 'ODbL 1.0, © OpenStreetMap contributors', fetched: osmBase.slice(0, 10) },
      { name: 'Barrios (Catastro, Municipalidad de Córdoba)', url: SOURCES.barrios.url, license: 'None stated', fetched: fetched(SOURCES.barrios.file) },
      { name: 'Feriados nacionales 2026', url: SOURCES.holidays.url, license: 'argentina.gob.ar', fetched: fetched(SOURCES.holidays.file) },
    ],
    credit: '© OpenStreetMap contributors', creditUrl: 'https://www.openstreetmap.org/copyright',
    words: {
      what: 'parking rules', tagline: 'the rule of every curb side', source: 'the City\'s parking map and the Traffic Code',
      rule: 'Park on the right side of the street, as traffic flows. On a one way street the left side is no parking unless a sign allows it. Paid parking downtown: Monday to Friday 8 to 20, Saturday 8 to 14.',
      afterpass: 'Fine: 5 to 15 UEM for parking where it is not allowed, and you can be towed. Unpaid parking in a paid zone: 2 to 4 UEM.',
      dataNotes: 'Paid sides and the downtown no parking streets come from the City\'s parking map; every other side follows the Traffic Code\'s left side rule, with the direction of traffic from OpenStreetMap. Corners, bus stops, garage entrances and signed exceptions are not in the data: the posted sign always has the final word.',
    },
    // the share card (scripts/cities/og-city.mjs): in Spanish, with the left side rule's sign
    og: { h1: 'Sabé dónde<br>estacionar en<br>Córdoba', h1Size: 62, sub: 'La regla de cada cuadra, mano por mano, con alertas antes de que empiece el estacionamiento pago.',
      from: 'con el Código de Tránsito y el mapa de la Municipalidad', no: 'PROHIBIDO<br>ESTACIONAR', days: 'MANO IZQUIERDA', time: '', tow: '',
      plate: 'Estacioná a la <em>derecha</em>' },
    words_es: {
      paidNote: 'Gratis domingos y feriados · pagás con la app SEMM Cba o con el QR del cartel de la cuadra',
      rule: 'Se estaciona del lado derecho, según el sentido de circulación. En una calle de una sola mano, la mano izquierda es prohibido estacionar salvo que un cartel lo permita. Estacionamiento medido en el centro: lunes a viernes de 8 a 20 h y sábados de 8 a 14 h.',
      afterpass: 'Multa: de 5 a 15 UEM si estacionás donde no se puede, y te puede llevar la grúa. Sin pagar en zona de estacionamiento medido: de 2 a 4 UEM.',
      dataNotes: 'Las manos pagas y las calles del centro donde no se puede estacionar salen del mapa de la Municipalidad; el resto sigue la regla de la mano izquierda del Código de Tránsito, con el sentido de circulación de OpenStreetMap. Las esquinas, las paradas de colectivo, las entradas de garaje y los carteles especiales no están en los datos: siempre manda el cartel.',
    },
  };
  const km = (v) => Math.round(v / 100) / 10;
  const report = {
    generated, preview: true, box: BOX,
    in: { osmWays: ways.size, osmBase, paidTraces: traces.length, noParkingPolygons: bannedPolys.length, barrios: barrios.length },
    osm: { keptWays: kept.length, skippedWays: skipped, blocks: pieces.length,
      km: { oneWay: km(lengthBy.oneWay), twoWayTagged: km(lengthBy.twoWayTagged), twoWayUntagged: km(lengthBy.twoWayUntagged) },
      note: 'Untagged ways are two way by OpenStreetMap\'s default; a one way street missing its tag would show its left side free.' },
    paid: { kept: paidCurbs.length, skipped: traceSkip, outsideBox,
      placement: { sampledKm: km(m.sampled), placedKm: km(m.placed),
        sideFrom: { cityCenterlineKm: km(m.by.city), osmCenterlineKm: km(m.by.osm) }, unassignedTraces: m.unassigned.length,
        unassignedExamples: m.unassigned.slice(0, 8), weakSides: { sides: weakPaid.sides, m: Math.round(weakPaid.m) } },
      sides: paidSides.size, onLeftOfOneWay: why.paidOnLeft, onTwoWay: why.paidOnTwoWay, inNoParkingCorridor: why.paidInCorridor,
      hours: 'Monday to Friday 8 to 20, Saturday 8 to 14, free on Sundays and holidays (Ordenanza 13645 art. 3)' },
    out: { blocks: out.length, sides, byKind: counts, neverBy: { leftSideRule: why.leftRule, noParkingCorridor: why.corridor }, avenueSidesLeftOut: why.avenueLeftOut,
      oneWayGaps: { blocks: gaps.leftOut, sidesLeftOut: gaps.sides, nearestCenter: gaps.samples.sort((x, y) => x.d - y.d).slice(0, 15).map(({ d, ...x }) => x) } },
    holidays: { kept: Object.keys(holidays).length, rule: 'inamovible, trasladable and "especial" naming Córdoba; no laborable and tourist days stay paid', derived2027: true },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}),`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(1)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
