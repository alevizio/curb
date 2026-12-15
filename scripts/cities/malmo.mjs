#!/usr/bin/env node
// Malmö for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/malmo.md).
//
// What the City publishes, and what this build reads (Malmö stad, Fastighets- och gatukontoret; the open data portal's licence
// is CC0, "Datan är fri att återanvändas, modifieras och delas"):
//
//   Miljöparkering ("Environmental parking", opendata.malmo.se/@malmo/miljoparkering): every stretch of curb where the City bans
//   parking a few hours once a month so the street can be cleaned (miljöparkering), one line each, drawn along the curb it
//   applies to: the day of the month (`day`, 1 to 30), the window (`tid`: "0800 - 1200", "1200 - 1600" or "1800 - 2200"), the
//   order's wording (`copy_value`, "Parkering förbjuden klockan 12.00 - 16.00 den 7:e i månaden.") and the kind of space it
//   stands on (`value`: "Parkering, service, avgift"). No street name, no side label. The City's page: the ban holds the whole
//   window shown on the sign, "även helger och röda dagar" (weekends and public holidays too), so no rule here stops on a
//   holiday (flag 1), and a date that falls on a Saturday or Sunday keeps it.
//
// The streets are OpenStreetMap's (ODbL 1.0, Overpass API): named highways cut into blocks where another street meets them
// (Stockholm's build). Each line is put on the street it runs along, every 4 m of it on the nearest block line within MAX_D
// that runs its way (santa-monica.mjs matchCurbs), on the side of it the line lies; a line along a road with no name (a car park
// aisle, a service road) lands there and is left out. A side keeps a day where its lines cover enough of its curb (keepRules).
//
// A rule is the day of the month at its hours, written as listed dates (the file's `dates`: "d7", every 7th from the first of
// the build's month to the end of next year), as the page reads Chicago's and Stockholm's odd weeks.
//
// Run: node scripts/cities/malmo.mjs [--refresh]   (inputs cached in private/cache/malmo/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compass, matchCurbs, keepRules } from './santa-monica.mjs';
import { buildBlocks, holidaysOf } from './stockholm.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/malmo/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/malmo/';
const log = (...a) => console.error('[malmo]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const PORTAL = 'https://opendata-api.malmo.se/dataset/';
export const SOURCES = {
  miljo: { url: PORTAL + 'c3f1cdfd-fd67-4b3f-ba96-d97c00339b6a/resource/73490f00-0d71-4b17-903c-f77ab7664a53/download/miljoparkeringar.geojson',
    file: 'miljoparkeringar.geojson', page: 'https://opendata.malmo.se/@malmo/miljoparkering' },
  areas: { url: PORTAL + 'fa574631-e811-48c7-afa6-fd402815b4eb/resource/b8959339-aef8-40dc-bffd-0e91b7cbbb34/download/delomraden_epsg4326.json',
    file: 'delomraden.json', page: 'https://opendata.malmo.se/@malmo/delomraden' },
  osm: { dir: 'osm-tiles/', page: 'https://www.openstreetmap.org/copyright' },
};
export const PAGES = {
  miljo: 'https://malmo.se/Bo-och-leva/Stadsmiljo-och-trafik/Parkering/Miljoparkering.html',
  fines: 'https://malmo.se/Bo-och-leva/Stadsmiljo-och-trafik/Parkering/Parkeringsanmarkning.html',
  move: 'https://malmo.se/Bo-och-leva/Stadsmiljo-och-trafik/Parkering/Flytt-av-felparkerade-fordon.html',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
};

// The streets: every highway over the lines (55.56 to 55.616 N, 12.922 to 13.083 E) and a margin, from a public Overpass
// instance, in nine tiles; overpass-api.de answered on 15 December (the mail.ru mirror timed out, two others were down)
const OSM_BOX = [55.552, 12.91, 55.624, 13.095], OSM_TILES = 3;
const OSM_MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const osmQuery = (s, w, n, e) => `[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](${s},${w},${n},${e});out geom;`;

// ---------- a line's rule ---------------------------------------------------------------------------------------------

/** "0800" → 8, "1630" → "16:30", "2400" → 24 (city-build.md: whole hours as numbers, minutes as "H:MM"); null when unreadable */
export function hourOf(v) {
  const s = String(v ?? '').trim();
  if (!/^\d{3,4}$/.test(s)) return null;
  const n = +s, h = Math.floor(n / 100), m = n % 100;
  if (h > 24 || m > 59 || (h === 24 && m)) return null;
  return m ? `${h}:${String(m).padStart(2, '0')}` : h;
}
/** One line's properties → { day (1 to 31), from, to } or { why }: `tid` "0800 - 1200" and `day` "7", the City's own fields. */
export function ruleOf(p) {
  const m = /^\s*(\d{3,4})\s*-\s*(\d{3,4})\s*$/.exec(String(p.tid ?? ''));
  const from = m && hourOf(m[1]), to = m && hourOf(m[2]), day = Number(p.day);
  if (!m || from == null || to == null || from === to) return { why: `hours "${p.tid}"` };
  if (!Number.isInteger(day) || day < 1 || day > 31) return { why: `day "${p.day}"` };
  return { day, from, to };
}
/** The order's own words for the day and hours ("klockan 12.00 - 16.00 den 7:e i månaden", "16:e dagen i månaden klockan …"),
 *  → { day, from, to } when it gives one day and one window, else null: a check on the City's fields. */
export function wordsOf(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ');
  const days = [...t.matchAll(/(\d{1,2}):[ae] (?:dagen )?i månaden/g)].map((x) => +x[1]);
  const hours = [...t.matchAll(/(\d{2})\.(\d{2}) ?- ?(\d{2})\.(\d{2})/g)].map((x) => [hourOf(x[1] + x[2]), hourOf(x[3] + x[4])]);
  if (new Set(days).size !== 1 || new Set(hours.map(String)).size !== 1) return null;
  return { day: days[0], from: hours[0][0], to: hours[0][1] };
}
// One order giving each side its own day ("den 11:e i månaden på den södra sidan markerade sträckan klockan 12.00 - 16.00 den 12:e
// i månaden på den norra sidan markerade sträckan": Bennets väg): the City's field gives the first day to both sides' lines, and the
// north side's sign reads the 12th (Street View, June 2022). → { South: 11, North: 12 } (the compass word a side label holds), else null
const SIDE_WORD = { norra: 'North', södra: 'South', östra: 'East', västra: 'West' };
export function sideDays(text) {
  const out = {};
  for (const m of String(text ?? '').replace(/\s+/g, ' ').matchAll(/den (\d{1,2}):[ae] i månaden på den (norra|södra|östra|västra) sidan/g)) out[SIDE_WORD[m[2]]] = +m[1];
  return Object.keys(out).length > 1 ? out : null;
}

// ---------- dates --------------------------------------------------------------------------------------------------------

const pad = (n) => String(n).padStart(2, '0');
/** Every date with day `day` of the month from `from` through `to` (ISO dates): the 7th of each month; a month without it
 *  (the 30th in February) has none. */
export function monthDates(day, from, to) {
  const out = [];
  for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) for (let mo = 1; mo <= 12; mo++) {
    const iso = `${y}-${pad(mo)}-${pad(day)}`;
    if (new Date(Date.UTC(y, mo - 1, day)).getUTCDate() !== day) continue;
    if (iso >= from && iso <= to) out.push(iso);
  }
  return out;
}
export const FLAG = { NOT_SUSPENDED: 1 };
/** A rule → its segments.json tuple, a rule on listed dates: [-1, from, to, 0, 0, 1, "d7"] (flag 1: it holds on holidays and
 *  weekends); `lists` collects the lists (name → dates). */
export function tupleOf(r, lists, from, to) {
  const name = 'd' + r.day;
  if (!lists[name]) lists[name] = monthDates(r.day, from, to);
  return [-1, r.from, r.to, 0, 0, FLAG.NOT_SUSPENDED, name];
}

// ---------- geometry (metres around Malmö) -------------------------------------------------------------------------------

const LAT0 = 55.6, LON0 = 13.0, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111250;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
// point in polygon ([lng, lat] rings)
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The City's delområden (TopoJSON, quantized arcs) → [{ name, polys: [[outer, ...holes], ...] }]. */
export function areasOf(topo) {
  const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
  const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
  const ring = (ids) => ids.flatMap((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return k ? a.slice(1) : a; });
  const obj = Object.values(topo.objects)[0];
  return obj.geometries.map((g) => ({ name: areaName(g.properties.delomr),
    polys: g.type === 'Polygon' ? [g.arcs.map(ring)] : g.type === 'MultiPolygon' ? g.arcs.map((p) => p.map(ring)) : [] }));
}
export const areaAt = (pt, areas) => (areas.find((a) => a.polys.some(([outer, ...holes]) => inRing(pt, outer) && !holes.some((h) => inRing(pt, h)))) || {}).name || '';
// a delområde's name as Malmö writes it ("MÖLLEVÅNGEN" → "Möllevången", "GAMLA STADEN" → "Gamla staden", "NORRA SOFIELUND" →
// "Norra Sofielund"): the first word capitalized, a later one too unless it is a common word (staden, hamnen, industriområde)
const COMMON = new Set(['staden', 'hamnen', 'sjukhuset', 'industriområde', 'industriomr.', 'hamnområde', 'kyrkby', 'by', 'vång', 'villastad', 'centrum', 'kyrkogården']);
export function areaName(s) {
  return String(s || '').trim().toLowerCase().split(/\s+/).map((w, i) => (i && COMMON.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ').replace(/ industriomr\.$/, ' industriområde');
}

// ---------- streets: OpenStreetMap ways cut into blocks (stockholm.mjs buildBlocks) -------------------------------------

// service ways no one parks along as a street: their lines (a car park's aisle) are left out, not put on the street beside them
const SKIP_SERVICE = new Set(['driveway', 'parking_aisle', 'parking', 'emergency_access', 'garages', 'drive-through']);
/** OpenStreetMap's ways (Overpass `out geom`, the tiles together), once each → { streets: the named ones a car parks along,
 *  others: every other road (no name, a car park's aisle), where a line along it lands and is left out }. */
export function waysOf(elements) {
  const seen = new Set(), streets = [], others = [];
  for (const e of elements || []) {
    if (e.type !== 'way' || !e.tags || !e.geometry || !e.nodes || e.nodes.length !== e.geometry.length || e.nodes.length < 2) continue;
    if (e.tags.area === 'yes' || seen.has(e.id)) continue;
    seen.add(e.id);
    const w = { id: e.id, name: String(e.tags.name || '').trim(), highway: e.tags.highway, nodes: e.nodes, coords: e.geometry.map((g) => [g.lon, g.lat]) };
    (w.name && !(e.tags.highway === 'service' && SKIP_SERVICE.has(e.tags.service)) ? streets : others).push(w);
  }
  return { streets, others };
}

// ---------- each line on its block side ------------------------------------------------------------------------------------

// A line lies on the curb, up to about 12 m from a wide street's centerline; 20 m leaves room, and a line only goes to a block
// running its way (within ~37°: cosMin 0.8), so a corner's few metres don't go to the cross street
export const MAX_D = 20, COS_MIN = 0.8, STEP = 4;
// A side keeps a day where its lines cover 15 m of its curb, or 15% of the block (a short block: 60% of it)
export const MIN_M = 15, MIN_SHARE = 0.15;

// a motorcycle bay is no car's curb: its lines are left out (two, 4 m each)
export const SKIP_VALUES = new Set(['Parkering, motorcykel']);

// ---------- the City's facts and words -------------------------------------------------------------------------------------

export const FINE = 'SEK 800';   // "Lokal trafikföreskrift, parkeringsförbud", 10 kap 1 § trafikförordningen: the City's table (PAGES.fines)
// The Swedish layer's words for this city: miljöparkering where Stockholm says servicetid (lib/i18n-sv.js, lib/notify-core.js)
export const TERMS_SV = { servicetid: 'miljöparkering', servicetiden: 'miljöparkeringen', servicetider: 'miljöparkeringar',
  servicetiderna: 'miljöparkeringen', servicedag: 'städdag' };
export function cityJson({ bounds, fetched, holidays, neighborhoods = [] }) {
  const read = '2026-12-15';
  return {
    id: 'malmo', name: 'Malmö', region: 'Sweden', tz: 'Europe/Stockholm',
    center: [55.5935, 13.0035], zoom: 15, bounds,   // Möllevången and Södra Innerstaden: the most blocks with a cleaning day
    languages: ['sv', 'en'],
    neighborhoods,
    holidays, holidaysSource: PAGES.miljo, holidayRule: 'all',
    fine: FINE, tow: 'no', fineSource: PAGES.fines,
    agency: 'Malmö stad, Fastighets- och gatukontoret', scheduleUrl: PAGES.miljo,
    sources: [
      { name: 'Miljöparkering: the City of Malmö\'s open data (Fastighets- och gatukontoret)', url: SOURCES.miljo.page, license: 'CC0 1.0 (Malmö stad)', fetched: fetched.miljo },
      // derived: segments.json's blocks are this source's ways, so the file is offered under its licence (its _meta.license)
      { name: 'Streets: OpenStreetMap contributors (Overpass API)', url: SOURCES.osm.page, license: 'ODbL 1.0', derived: true, fetched: fetched.osm },
      { name: 'Delområden: the City of Malmö\'s open data (Stadsbyggnadskontoret)', url: SOURCES.areas.page, license: 'CC0 1.0 (Malmö stad)', fetched: fetched.areas },
      { name: 'Miljöparkering, fines and towing: the City\'s parking pages (malmo.se)', url: PAGES.miljo, license: 'City page', fetched: read },
    ],
    credit: 'Cleaning days: Malmö stad. Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.miljo.page,
    words: {
      source: 'the City of Malmö\'s open data',
      rule: 'Once a month each side of the street has a few hours of no parking for street cleaning (miljöparkering): the date and hours on its sign, 8 AM to 12 PM, 12 to 4 PM or 6 to 10 PM.',
      afterpass: 'Miljöparkering holds on weekends and holidays too. A parked car gets a SEK 800 fine.',
      when: 'Once a month, on the date and hours on the sign at the street ("the 24th of every month, 8 AM to 12 PM"). It holds on weekends and public holidays too.',
      dataNotes: 'Cleaning days come from the City of Malmö\'s open data (Miljöparkering), one line per stretch of curb on the side it applies to. Each line was put on its side of the street, from OpenStreetMap\'s streets.',
      alerts: 'Alerts and calendar reminders run on Malmö time: a cleaning day gets one alert the evening before and one 30 minutes before.',
      holidays: 'Miljöparkering holds on public holidays and weekends too: the City says so, and CURB\'s colors and alerts keep it.',
    },
    words_sv: {
      rule: 'En gång i månaden har varje sida av gatan några timmar med parkeringsförbud så att gatan kan städas (miljöparkering): det datum och den tid som står på skylten, kl. 8–12, 12–16 eller 18–22.',
      afterpass: 'Miljöparkeringen gäller även på helger och röda dagar. En parkerad bil får en felparkeringsavgift på 800 kr.',
      when: 'En gång i månaden, det datum och den tid som står på vägmärket vid gatan (”8–12 Gäller den 24:e varje månad”). Den gäller även på helger och röda dagar.',
      dataNotes: 'Städdagarna kommer från Malmö stads öppna data (Miljöparkering), en linje per sträcka på den sida där den gäller. Varje linje är lagd på sin sida av gatan, efter OpenStreetMaps gator.',
      alerts: 'Aviseringar och kalenderpåminnelser följer svensk tid: en städdag ger en avisering kvällen före och en 30 minuter före.',
      holidays: 'Miljöparkeringen gäller även på röda dagar och helger: det säger staden, och CURB:s färger och aviseringar räknar med det.',
      source: 'Malmö stads öppna data',
      credit: 'Städdagar: Malmö stad. Gator © OpenStreetMaps bidragsgivare (ODbL).',
      terms: TERMS_SV,
      fact: 'Städning',   // the card's fact label: "Miljöparkering" doesn't fit its column
      // the readable pages' own words for this city's sources (scripts/cities/city-pages.mjs swedishOf)
      pages: {
        'Miljöparkering: the City of Malmö\'s open data (Fastighets- och gatukontoret)': 'Miljöparkering: Malmö stads öppna data (Fastighets- och gatukontoret)',
        'Streets: OpenStreetMap contributors (Overpass API)': 'Gator: OpenStreetMaps bidragsgivare (Overpass API)',
        'Delområden: the City of Malmö\'s open data (Stadsbyggnadskontoret)': 'Delområden: Malmö stads öppna data (Stadsbyggnadskontoret)',
        'Miljöparkering, fines and towing: the City\'s parking pages (malmo.se)': 'Miljöparkering, felparkeringsavgifter och flytt av fordon: stadens parkeringssidor (malmo.se)',
      },
    },
    // the share card (scripts/cities/og-city.mjs) in Swedish, as Stockholm's: the plate as Malmö's signs write it ("8-12 Gäller den
    // 24:e varje månad", Street View) and the page's verdict
    og: { h1: 'Vet var du<br>kan parkera i<br>Malmö', h1Size: 62, sub: 'Miljöparkeringen på varje sida av gatan, varje månad, med aviseringar.',
      from: 'med data från Malmö stad', no: 'MILJÖPARKERING', days: 'DEN 24:E VARJE MÅNAD', time: '8–12', tow: '',
      plate: 'Parkera till <em>den 24:e kl. 8</em>' },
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
  const fc = await cached(SOURCES.miljo.file, () => fetchRetry([SOURCES.miljo.url]), refresh);
  const F = fc.features || [];
  if (F.length < 1000 || !F[0].properties || !('tid' in F[0].properties) || !('day' in F[0].properties))
    throw new Error(`miljoparkeringar: ${F.length} lines or a missing field (the data changed)`);
  const topo = await cached(SOURCES.areas.file, () => fetchRetry([SOURCES.areas.url]), refresh);
  const areas = areasOf(topo);
  const elements = await osmTiles(refresh);
  log(`${F.length} miljöparkering lines, ${areas.length} delområden, ${elements.length} OpenStreetMap ways`);

  // 1. the streets, and the other roads a line may run along
  const { streets, others } = waysOf(elements);
  const blocks = buildBlocks(streets), sinks = buildBlocks(others).map((b) => ({ ...b, id: 'u' + b.id }));
  for (const b of blocks) b.len = lineLen(b.coords);
  log(`${streets.length} named ways → ${blocks.length} blocks; ${others.length} other roads`);

  // 2. each line's rule (the City's fields, checked against the order's own words), then the lines on the blocks' sides
  const skipped = [], curbs = [], check = { agree: 0, differ: [], noWords: [] }, perSide = new Map(), bySide = [];
  for (const f of F) {
    const p = f.properties, r = ruleOf(p);
    if (r.why) { skipped.push(`${p.gid}: ${r.why}`); continue; }
    if (SKIP_VALUES.has(p.value)) { skipped.push(`${p.gid}: ${p.value}`); continue; }
    const w = wordsOf(p.copy_value), text = String(p.copy_value ?? '').replace(/\s+/g, ' ').trim();
    if (!w) check.noWords.push(`${p.gid}: "${text.slice(0, 160)}"`);
    else if (w.day === r.day && w.from === r.from && w.to === r.to) check.agree++;
    else check.differ.push(`${p.gid}: fields ${r.day} ${r.from}-${r.to}, words "${text.slice(0, 160)}"`);
    const g = f.geometry, parts = !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    // a line whose order gives each side its day takes its side's, once placed (below)
    const per = sideDays(p.copy_value), label = per ? `sides|${p.gid}` : `${r.day}|${r.from}|${r.to}`;
    if (per) perSide.set(label, per);
    curbs.push({ id: p.gid, coords: parts, rules: [r], label });
  }
  const m = matchCurbs(curbs, [...blocks, ...sinks], { maxD: MAX_D, cosMin: COS_MIN, step: STEP, project: xy });
  log(`placed ${Math.round(m.placed)} of ${Math.round(m.sampled)} m of curb; ${m.unassigned.length} lines mostly unplaced`);

  // 3. each side's days: each kept where its lines cover enough of the curb. The lists start on this month's 1st, so a date
  // already past this month still counts as swept: a side whose next date is in January is not "off season" in December
  const today = new Date().toISOString().slice(0, 10), from = today.slice(0, 8) + '01', horizon = `${+today.slice(0, 4) + 1}-12-31`;
  const blockById = new Map(blocks.map((b) => [b.id, b])), kept = new Map(), lists = {}, dropped = [];
  let onOthers = 0, mixed = 0, dist = 0, distLen = 0;
  for (const [key, side] of m.sides) {
    const [id, lr] = key.split('|');
    if (id.startsWith('u')) { onOthers += side.len; continue; }
    const b = blockById.get(id), scheds = new Map(), word = compass(b.coords, lr, xy);
    for (const [label, s] of side.scheds) {
      const per = perSide.get(label), k = per && Object.keys(per).find((w) => word.includes(w));
      const rs = k ? s.rules.map((r) => ({ ...r, day: per[k] })) : s.rules;
      if (k) bySide.push(`${label.slice(6)} on ${b.name}'s ${word.toLowerCase()} side: day ${per[k]} of the month (the City's field: day ${s.rules[0].day})`);
      scheds.set(label, { rules: rs.map((r) => tupleOf(r, lists, from, horizon)), len: s.len });
    }
    const keep = (sc) => keepRules({ scheds: sc }, b.len, { minM: MIN_M, share: MIN_SHARE });
    const { rules, kept: n } = keep(scheds);
    for (const [label, s] of scheds) if (!keep(new Map([[label, s]])).kept) dropped.push({ c: id, side: lr, s: b.name, label, m: r1(s.len), block: r1(b.len) });
    if (!n) continue;
    if (n > 1) mixed++;
    dist += side.dist; distLen += side.len;
    if (!kept.has(id)) kept.set(id, { b, sides: {} });
    kept.get(id).sides[lr] = rules;
  }

  // 4. blocks: the street, its cross streets, its delområde, both sides' labels
  const out = [];
  let ruleCount = 0;
  for (const [id, { b, sides: sd }] of kept) {
    const h = areaAt(b.coords[Math.floor(b.coords.length / 2)], areas);
    const label = { L: compass(b.coords, 'L', xy) + ' side', R: compass(b.coords, 'R', xy) + ' side' };
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { ruleCount += sd[lr].length; return [lr, label[lr], sd[lr]]; });
    out.push({ c: id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = out.reduce((t, x) => t + x.d.length, 0);
  log(`${out.length} blocks, ${sideCount} sides (${mixed} with two days or more), ${ruleCount} rules, ${Object.keys(lists).length} date lists; lines ${r1(dist / distLen)} m from the block line on average`);

  // the welcome card's neighborhoods: the City's delområden, framed by their blocks (2nd to 98th percentile)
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
  const usedLists = Object.fromEntries(Object.entries(lists).sort(([a], [b2]) => +a.slice(1) - +b2.slice(1)));
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.miljo.page, SOURCES.osm.page],
      // the streets are OpenStreetMap's: this file is a derived database, offered under the ODbL (docs/multi-city/europe.md)
      license: 'Cleaning days: Malmö stad (Fastighets- och gatukontoret), CC0 1.0. Streets: © OpenStreetMap contributors, ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/); this file is offered under the ODbL.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = OpenStreetMap end node ids; every rule a monthly cleaning ban (miljöparkering) on a day of the month, a rule on listed dates (`dates`: "d7", every 7th), flag 1: it holds on holidays and weekends' },
    dates: usedLists,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays: holidaysOf([2026, 2027]), neighborhoods: hoods,
    fetched: { miljo: fetched(SOURCES.miljo.file), osm: fetched(`${SOURCES.osm.dir}t00.json`), areas: fetched(SOURCES.areas.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const P = F.map((f) => f.properties);
  const report = {
    generated, preview: true,
    in: { lines: F.length, timestamp: [...new Set(P.map((p) => p.timestamp))], windows: tally(P, (p) => p.tid),
      days: Object.fromEntries(Object.entries(tally(P, (p) => p.day)).sort((a, b) => +a[0] - +b[0])), kinds: tally(P, (p) => p.value),
      inForceSince: Object.fromEntries(Object.entries(tally(P, (p) => String(p.ikraftadanadedatum || '').slice(0, 4) || '(none)')).sort()),
      osmWays: elements.length, namedWays: streets.length, otherRoads: others.length, blocks: blocks.length },
    rule: 'Every line is a miljöparkering: parking banned on its day of the month (1 to 30) at its hours. The City: "Miljöparkering gäller även helger och röda dagar på platser där det aktuella vägmärket är uppsatt", so every rule carries flag 1 (not stopped by holidays) and holds on weekends.',
    words: { agree: check.agree, differ: check.differ.length, differExamples: check.differ.slice(0, 10), noOneDay: check.noWords.length, noOneDayExamples: check.noWords, bySide,
      note: 'The City\'s fields (day, tid) against the order\'s own words (copy_value): a line whose words give one day and one window agrees or differs; some words give none (another paragraph of the order, or two days for two sides)' },
    placement: {
      method: `Each line, every ${STEP} m of it, on the nearest block line within ${MAX_D} m that runs its way (within acos(${COS_MIN}), santa-monica.mjs matchCurbs), on the side of it the line lies; named OpenStreetMap streets, and roads with no name or a car park's aisles, where a line lands and is left out.`,
      metres: { sampled: Math.round(m.sampled), placed: Math.round(m.placed), onOtherRoads: Math.round(onOthers) },
      linesMostlyUnplaced: m.unassigned.length, unplacedExamples: m.unassigned.slice(0, 10),
      meanDistance: `${r1(dist / distLen)} m from the block line, length weighted (the lines lie on the curb)`,
      skipped: skipped.length, skippedExamples: skipped.slice(0, 10),
    },
    sides: { kept: sideCount, mixed, ruleCover: `a side keeps a day where its lines cover ${MIN_M} m of curb or ${MIN_SHARE * 100}% of the block (60% of a short one)`,
      droppedDays: dropped.length, droppedExamples: dropped.slice(0, 12).map((x) => `${x.s} (${x.c} ${x.side}): day ${x.label} over ${x.m} of ${x.block} m`) },
    out: { blocks: out.length, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount,
      byHours: tally(out.flatMap((x) => x.d.flatMap((d) => d[2])), (r) => `${r[1]}-${r[2]}`),
      dateLists: Object.fromEntries(Object.entries(usedLists).map(([k, v]) => [k, `${v.length} dates, ${v[0] || '-'} to ${v[v.length - 1] || '-'}`])),
      neighborhoods: hoods.length, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(city.holidays).length, source: PAGES.miljo, rule: 'Helgdagar (Sweden\'s public holidays). They stop no miljöparkering: the City\'s page says it holds on weekends and red days too. Listed so the about page can say so.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/malmo/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
