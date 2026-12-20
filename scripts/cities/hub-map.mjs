#!/usr/bin/env node
// The outlines behind curb.guide/cities and under every map's zoomed out view, a set per continent (CONTINENTS below),
// drawn from Natural Earth (public domain, naturalearthdata.com), self-hosted: no tile service.
//   basemap/<continent>.svg   a /cities map (scripts/cities/city-pages.mjs puts a pin on it per city there): land, lakes,
//                             country and state lines in the parchment style, an Albers projection framed on the cities
//   basemap/<continent>.json  the same outlines in longitude and latitude, simplified, for the maps' zoomed out view
//                             (index.html CONTINENTS loads a continent's once a map is zoomed out past its city and a map or
//                             a "soon" pin is on that continent)
//   basemap/world.json        every country at 1:110m, outside the continents' windows and inside each (worldGeo below), so
//                             the zoomed out view is the whole world (owner, 2026-12-16); rebuilt when a window changes
// north-america: the contiguous US and southern Canada, and the Americas for the zoomed out view. europe (owner, 2026-12-14:
// "/cities gets a map per continent"): western Europe, shown on /cities and drawn under the maps from its first public city.
// oceania (owner, 2026-12-15, for Brisbane, the first city outside Europe and the Americas): Australia and New Zealand, the same way.
// The Natural Earth files are cached in private/cache/natural-earth/ (gitignored): fetched when missing, again with --refresh.
// Run: node scripts/cities/hub-map.mjs [continent ... | world] [--refresh] (every continent and the world by default), then
// scripts/cities/city-pages.mjs (the hub's ?v= follows the SVG).
// When a <continent>.json or world.json changes, bump its ?v= in index.html (basemap/ is cached for 30 days) and rebuild the
// city pages.
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CACHE = ROOT + 'private/cache/natural-earth/';
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const FILES = { land: 'ne_50m_admin_0_countries_lakes', states: 'ne_50m_admin_1_states_provinces_lines', world: 'ne_110m_admin_0_countries_lakes' };

// ---- a /cities map: Albers equal area, framed so every point of a box of longitude and latitude, projected, fits ----
const D = Math.PI / 180;
export const W = 1000;
/** A picture W pixels wide: its height H and project(lng, lat), a point in its pixels (0..W, 0..H; north is up).
 *  p1, p2: the standard parallels; lat0, lng0: the origin (lng0 is the meridian drawn straight up). */
function albersMap({ p1, p2, lat0, lng0, box }) {
  const P1 = p1 * D, P2 = p2 * D, LAT0 = lat0 * D, LNG0 = lng0 * D;
  const N = (Math.sin(P1) + Math.sin(P2)) / 2, C = Math.cos(P1) ** 2 + 2 * N * Math.sin(P1), RHO0 = Math.sqrt(C - 2 * N * Math.sin(LAT0)) / N;
  const albers = (lng, lat) => {
    const rho = Math.sqrt(C - 2 * N * Math.sin(lat * D)) / N, t = N * (lng * D - LNG0);
    return [rho * Math.sin(t), RHO0 - rho * Math.cos(t)];
  };
  const edge = [];
  for (let i = 0; i <= 60; i++) {
    const lng = box.west + ((box.east - box.west) * i) / 60, lat = box.south + ((box.north - box.south) * i) / 60;
    edge.push(albers(lng, box.south), albers(lng, box.north), albers(box.west, lat), albers(box.east, lat));
  }
  const X0 = Math.min(...edge.map((p) => p[0])), X1 = Math.max(...edge.map((p) => p[0]));
  const Y0 = Math.min(...edge.map((p) => p[1])), Y1 = Math.max(...edge.map((p) => p[1]));
  const K = W / (X1 - X0), H = Math.round((Y1 - Y0) * K);
  return { H, project: (lng, lat) => { const [x, y] = albers(lng, lat); return [(x - X0) * K, H - (y - Y0) * K]; } };
}

/* The continents. `map`: the /cities picture. North America: the USGS parallels, framed on the contiguous US and southern
   Canada (north to 54.5 since 2026-12-08, when Edmonton, 53.5, went public: at 50.5 its pin fell off the top). Europe: the
   parallels a sixth of the frame in from its edges, the middle meridian straight up, framed on western Europe from Lisbon
   to Stockholm (north to 61 since 2026-12-15, for Stockholm, 59.3, and the Nordic cities queued after it, Gothenburg, Malmö
   and Copenhagen: at 57 Stockholm's pin fell off the top and Gothenburg's sat on it; Warsaw would need it wider east). Italy
   is inside it to Sicily and Puglia (Florence, 2026-12-15), Portugal from Cape St Vincent to the Minho (Lisbon, 2026-12-15).
   `main`: the countries CURB maps there (Natural Earth's ADM0_A3), drawn a shade lighter than their neighbors, with their
   state and province lines (Natural Earth's 1:50m lines cover none of Europe's: europe.json's `states` is empty).
   `win`: what the zoomed out view's outlines cover, [west, south, east, north] (index.html CONTINENTS: the same windows),
   and `skip` the countries left to another file's outlines (Greenland is the Americas' and, past their window, world.json's). */
export const CONTINENTS = {
  'north-america': {
    map: albersMap({ p1: 29.5, p2: 45.5, lat0: 37.5, lng0: -96, box: { west: -125.5, east: -65.5, south: 23.5, north: 54.5 } }),
    main: ['USA', 'CAN', 'ARG'],
    // the Americas and their seas (South America since 2026-12-13, for the Argentine cities in progress); the file keeps
    // its name, north-america.json
    win: [-140, -57, -30, 66], skip: [],
    alt: 'A map of the United States and southern Canada with a pin on every city CURB maps.',
  },
  europe: {
    map: albersMap({ p1: 39.3, p2: 56.7, lat0: 48, lng0: 4.5, box: { west: -11, east: 20, south: 35, north: 61 } }),
    main: ['ESP', 'GBR', 'FRA', 'SWE', 'DNK', 'ITA', 'PRT', 'CHE', 'CZE', 'NLD', 'BEL', 'AUT'],
    // Iceland to the Urals' foothills, the Canary Islands to the North Cape
    win: [-25, 27, 45, 72], skip: ['GRL'],
    alt: 'A map of western Europe with a pin on every city CURB maps there.',
  },
  // Australia's own parallels (the Geoscience Australia Albers, -18 and -36), framed on Australia and New Zealand from Cape York
  // to Stewart Island; Australia in `main`, with its state lines. The zoomed out view's outlines run to the antimeridian.
  oceania: {
    map: albersMap({ p1: -18, p2: -36, lat0: -27, lng0: 147, box: { west: 112, east: 179, south: -47.5, north: -10 } }),
    main: ['AUS'],
    win: [105, -50, 180, -5], skip: [],
    alt: 'A map of Australia and New Zealand with a pin on every city CURB maps there.',
  },
};
/* /cities pictures for a continent whose zoomed out outlines another file already draws: South America's (São Paulo, CURB's first
   city there), inside the Americas' window (north-america.json), so no outlines file and no window of its own (index.html's
   CONTINENTS and world.json stay as they are). Framed on Brazil and Argentina from the equator to Mar del Plata, with the South
   America Albers parallels (-5 and -42); Brazil in `main`, with its state lines. `box`: where a city goes on this picture rather
   than on North America's. Run: node scripts/cities/hub-map.mjs south-america (its SVG alone). */
export const PICTURES = {
  'south-america': {
    map: albersMap({ p1: -5, p2: -42, lat0: -23, lng0: -54, box: { west: -75, east: -34, south: -40, north: 2 } }),
    main: ['BRA'], box: [-82, -57, -30, 13],
    alt: 'A map of Brazil and its neighbors with a pin on every city CURB maps there.',
  },
};
/** The continent a point is on, for its /cities picture: the one whose window holds it, else North America. */
export function continentOf(lng, lat) {
  return Object.keys(CONTINENTS).find((k) => { const [w, s, e, n] = CONTINENTS[k].win; return lng >= w && lng <= e && lat >= s && lat <= n; })
    || 'north-america';
}
/** The /cities picture a point goes on: a picture's own (South America's), else its continent's. */
export function pictureOf(lng, lat) {
  return Object.keys(PICTURES).find((k) => { const [w, s, e, n] = PICTURES[k].box; return lng >= w && lng <= e && lat >= s && lat <= n; })
    || continentOf(lng, lat);
}
// North America's picture, as city-pages.mjs and its tests have always read it
export const { H, project } = CONTINENTS['north-america'].map;

// ---- geometry helpers ----------------------------------------------------------------------------------------------
// Douglas-Peucker on [x, y] points (any units), keeping both ends.
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]], t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let far = -1, fd = t2;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      const u = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
      const d = (px - ax - u * dx) ** 2 + (py - ay - u * dy) ** 2;
      if (d > fd) { fd = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// A closed ring clipped to the rectangle [x0, y0, x1, y1] (Sutherland-Hodgman: right for any ring, the window is convex).
export function clipRing(ring, [x0, y0, x1, y1]) {
  let out = ring;
  const sides = [[(p) => p[0] >= x0, (a, b) => cut(a, b, 0, x0)], [(p) => p[0] <= x1, (a, b) => cut(a, b, 0, x1)],
    [(p) => p[1] >= y0, (a, b) => cut(a, b, 1, y0)], [(p) => p[1] <= y1, (a, b) => cut(a, b, 1, y1)]];
  for (const [inside, at] of sides) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const cur = src[i], prev = src[(i + src.length - 1) % src.length];
      if (inside(cur)) { if (!inside(prev)) out.push(at(prev, cur)); out.push(cur); }
      else if (inside(prev)) out.push(at(prev, cur));
    }
    if (!out.length) return [];
  }
  return out;
}
function cut(a, b, k, v) { const t = (v - a[k]) / (b[k] - a[k]); return k === 0 ? [v, a[1] + t * (b[1] - a[1])] : [a[0] + t * (b[0] - a[0]), v]; }
const area = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; s += x1 * y2 - x2 * y1; } return s / 2; };
// A line clipped to a rectangle: the runs of points inside it (each run keeps one point past each end, so it reaches the edge).
function clipLine(pts, [x0, y0, x1, y1]) {
  const inside = (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  const runs = []; let run = null;
  pts.forEach((p, i) => {
    if (inside(p)) { if (!run) { run = i ? [pts[i - 1]] : []; runs.push(run); } run.push(p); }
    else if (run) { run.push(p); run = null; }
  });
  return runs.filter((r) => r.length > 1);
}
const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

async function load(name, refresh) {
  const file = CACHE + name + '.geojson';
  if (refresh || !fs.existsSync(file)) {
    const r = await fetch(NE + name + '.geojson');
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// ---- the parchment style: the map's own colors (an <img> can't read the page's CSS) ---------------------------------
const STYLE = { water: '#E3D8C2', land: '#FBF7EF', other: '#F3EDE0', coast: 'rgba(23,21,15,.5)', state: 'rgba(23,21,15,.2)' };

/** A continent's /cities map as an SVG document (North America's by default). */
export function mapSvg(land, states, continent = 'north-america') {
  const { map: { H, project }, main } = CONTINENTS[continent] || PICTURES[continent], MAIN = new Set(main);
  const win = [-4, -4, W + 4, H + 4], fmt = (v) => Math.round(v * 10) / 10;
  // relative steps between the ROUNDED points, so rounding never adds up along a long coastline
  const path = (rs, closed) => rs.map((r) => 'M' + r.map(([x, y], i) => {
    if (!i) return fmt(x) + ' ' + fmt(y);
    const [px, py] = r[i - 1];
    return 'l' + fmt(fmt(x) - fmt(px)) + ' ' + fmt(fmt(y) - fmt(py));
  }).join('') + (closed ? 'z' : '')).join('');
  const groups = { main: [], other: [] };
  for (const f of land.features) {
    const own = MAIN.has(f.properties.ADM0_A3) ? 'main' : 'other';
    for (const poly of rings(f.geometry)) for (const ring of poly) {
      const r = simplify(clipRing(ring.map(([lo, la]) => project(lo, la)), win), 0.45);
      if (r.length > 2 && Math.abs(area(r)) > 1.5) groups[own].push(r);
    }
  }
  const stateRuns = [];
  for (const f of states.features) {
    if (!MAIN.has(f.properties.ADM0_A3)) continue;
    for (const l of lines(f.geometry)) for (const run of clipLine(l.map(([lo, la]) => project(lo, la)), win)) {
      const r = simplify(run, 0.45);
      if (r.length > 1) stateRuns.push(r);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<!-- GENERATED by scripts/cities/hub-map.mjs from Natural Earth (public domain). Do not edit. -->
<rect width="${W}" height="${H}" fill="${STYLE.water}"/>
<path d="${path(groups.other, true)}" fill="${STYLE.other}" fill-rule="evenodd" stroke="${STYLE.coast}" stroke-width="1" stroke-linejoin="round"/>
<path d="${path(groups.main, true)}" fill="${STYLE.land}" fill-rule="evenodd" stroke="${STYLE.coast}" stroke-width="1.2" stroke-linejoin="round"/>
<path d="${path(stateRuns, false)}" fill="none" stroke="${STYLE.state}" stroke-width="1" stroke-linejoin="round" stroke-linecap="round"/>
</svg>
`;
}

// ---- the maps' zoomed out view: longitude and latitude, rounded, simplified -----------------------------------------
// Each continent's window (CONTINENTS `win`), and how far a simplified line may stray: 0.02° is about 2 px at zoom 7, the
// closest the view is drawn.
const GEO_TOL = 0.02;
/** { land: [[ring, hole...], ...], states: [line, ...] } with [lng, lat] rounded to 3 decimals (North America's by default). */
export function mapGeo(land, states, continent = 'north-america') {
  const { win: GEO_WIN, main, skip } = CONTINENTS[continent], MAIN = new Set(main);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const fix = (r) => r.map(([x, y]) => [r3(x), r3(y)]);
  const out = { land: [], states: [] };
  for (const f of land.features) {
    if (skip.includes(f.properties.ADM0_A3)) continue;
    for (const poly of rings(f.geometry)) {
      const kept = [];
      for (const ring of poly) {
        const r = simplify(clipRing(ring.map((p) => [p[0], p[1]]), GEO_WIN), GEO_TOL);
        if (r.length > 2 && Math.abs(area(r)) > 0.02) kept.push(fix(r));
        else if (!kept.length) break;   // an outer ring too small (or outside) takes its holes with it
      }
      if (kept.length) out.land.push(kept);
    }
  }
  for (const f of states.features) {
    if (!MAIN.has(f.properties.ADM0_A3)) continue;
    for (const l of lines(f.geometry)) for (const run of clipLine(l, GEO_WIN)) {
      const r = simplify(run, GEO_TOL);
      if (r.length > 1) out.states.push(fix(r));
    }
  }
  return out;
}

// ---- the rest of the world, under the zoomed out view (owner, 2026-12-16: "the whole world reads as one map") -------
// basemap/world.json: every country at Natural Earth's 1:110m, in two parts. `land`: outside every continent's window, drawn
// always. `windows[<continent>]`: inside that window, drawn while the continent's own file isn't (zoomed far out, or no map
// there). A country a continent skips stays in `land` across its window (Greenland in Europe's).
/** The world, [-180, -90, 180, 90], less the given windows (side by side, never overlapping): rectangles, in strips between
 *  the windows' edges. */
export function outside(wins) {
  const xs = [...new Set([-180, 180, ...wins.flatMap(([w, , e]) => [w, e])])].sort((a, b) => a - b), out = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    let y = -90;
    for (const [, s, , n] of wins.filter(([w, , e]) => w <= x0 && e >= x1).sort((a, b) => a[1] - b[1])) {
      if (s > y) out.push([x0, y, x1, s]);
      y = Math.max(y, n);
    }
    if (y < 90) out.push([x0, y, x1, 90]);
  }
  return out;
}
/** { land: [[ring, hole...], ...], windows: { <continent>: [[ring, hole...], ...] } }, [lng, lat] rounded to 2 decimals. */
export function worldGeo(land) {
  const ids = Object.keys(CONTINENTS), r2 = (v) => Math.round(v * 100) / 100;
  const out = { land: [], windows: Object.fromEntries(ids.map((k) => [k, []])) };
  for (const f of land.features) {
    const takers = ids.filter((k) => !CONTINENTS[k].skip.includes(f.properties.ADM0_A3));
    const cells = [...outside(takers.map((k) => CONTINENTS[k].win)).map((c) => [c, out.land]), ...takers.map((k) => [CONTINENTS[k].win, out.windows[k]])];
    for (const poly of rings(f.geometry)) for (const [cell, into] of cells) {
      const kept = [];
      for (const ring of poly) {
        const r = simplify(clipRing(ring, cell), GEO_TOL).map(([x, y]) => [r2(x), r2(y)]);
        if (r.length > 2 && Math.abs(area(r)) > 0.02) kept.push(r);
        else if (!kept.length) break;   // as in mapGeo: an outer ring too small (or outside) takes its holes with it
      }
      if (kept.length) into.push(kept);
    }
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const refresh = process.argv.includes('--refresh');
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const todo = Object.keys(CONTINENTS).filter((x) => !only.length || only.includes(x)), pics = Object.keys(PICTURES).filter((x) => !only.length || only.includes(x));
  const land = (todo.length || pics.length) && await load(FILES.land, refresh), states = (todo.length || pics.length) && await load(FILES.states, refresh);
  for (const k of pics) {
    const svg = mapSvg(land, states, k);
    fs.writeFileSync(`${ROOT}basemap/${k}.svg`, svg);
    console.error(`[hub-map] wrote basemap/${k}.svg (${W}x${PICTURES[k].map.H}, ${Math.round(svg.length / 1024)} KB), a picture alone`);
  }
  for (const k of todo) {
    const svg = mapSvg(land, states, k), geo = mapGeo(land, states, k);
    fs.writeFileSync(`${ROOT}basemap/${k}.svg`, svg);
    fs.writeFileSync(`${ROOT}basemap/${k}.json`, JSON.stringify({
      _meta: { source: 'Natural Earth 1:50m (public domain): admin 0 countries without boundary lakes, admin 1 state and province lines', by: 'scripts/cities/hub-map.mjs' },
      ...geo }) + '\n');
    console.error(`[hub-map] wrote basemap/${k}.svg (${W}x${CONTINENTS[k].map.H}, ${Math.round(svg.length / 1024)} KB) and basemap/${k}.json (${Math.round(fs.statSync(`${ROOT}basemap/${k}.json`).size / 1024)} KB)`);
  }
  if (!only.length || only.includes('world')) {
    fs.writeFileSync(`${ROOT}basemap/world.json`, JSON.stringify({
      _meta: { source: 'Natural Earth 1:110m (public domain): admin 0 countries without boundary lakes', by: 'scripts/cities/hub-map.mjs' },
      ...worldGeo(await load(FILES.world, refresh)) }) + '\n');
    console.error(`[hub-map] wrote basemap/world.json (${Math.round(fs.statSync(`${ROOT}basemap/world.json`).size / 1024)} KB)`);
  }
}
