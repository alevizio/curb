#!/usr/bin/env node
// Geneva (République et canton de Genève, Switzerland) for CURB, public since 2026-12-15: the blue zone, paid, free and no parking
// curbs, side by side (research in docs/multi-city/geneva.md). Builds data/geneva/ from:
//
//   1. "Stationnement sur la voie publique" (SITG OTC_STATIONNEMENT_V_PUBLIQUE, Office cantonal des transports; access level A,
//      "Accès libre"): a line along each run of marked spaces on the public road in the canton's urban communes, with its type
//      ("Gratuit 60 min", "Payant 90 min", "Gratuit jaune", "Cases 2 roues", ...), its spaces and its street. Read through the
//      layer's FeatureServer in WGS84. The SITG's terms of use (19 May 2026) allow any use, commercial included, with the source,
//      its date and the processing named (art. 4.1.1, 5.3): city.json credit.
//   2. "Communes genevoises" (SITG CAD_COMMUNE, access level A): the 44 communes and the Ville de Genève's four sections, for the
//      paid tariff (CHF 2.80 an hour in the Ville de Genève, CHF 1.50 elsewhere) and a block's neighborhood.
//   3. "Zones de parcage avec macaron" (SITG OTC_MACARON, access level A): the 53 zones whose residents' and businesses' macaron lifts
//      the Blue Zone's limit, named on each Blue Zone side's card.
//   4. OpenStreetMap (ODbL) for the street centerlines the lines are placed on: the canton's roads (motorways and unnamed service
//      ways left out), each cut at every junction, its id the OSM nodes at its two ends; data/geneva/segments.json is then a
//      derived database of OpenStreetMap, offered under the ODbL (its _meta says so).
//   5. The canton's nine public holidays (ge.ch, "Jours fériés officiels"), computed from Easter here.
//
// The rules (read 15 December 2026, docs/multi-city/geneva.md): the blue zone is one hour with the parking disc on working days,
// Monday to Saturday 8 to 19 (OSR art. 48a al. 2 a; geneve-parking.ch), holidays counted as Sundays, no limit with the sector's
// macaron; paid white zones ("horodateurs") are CHF 2.80 an hour in the Ville de Genève and CHF 1.50 elsewhere (RaLCR art. 5), up
// to their posted stay, Monday to Saturday 8 to 19; yellow spaces are no parking day and night for a car, whether a loading box or
// line with crosses (stopping to load allowed, ge.ch, OSR art. 79a) or a bay reserved to the users its sign names (OSR art. 79 al. 4). Free white zones limited "2 heures, 3 heures ou 15 heures" with the disc hold at
// any hour of any day (OSR art. 48a al. 2 b): a view the page doesn't have, so those sides are left out, as is everything reserved.
//
// Run: node scripts/cities/geneva.mjs [--refresh]   (inputs cached in private/cache/geneva/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, easter, nameKey, projector, compass, piecesOf, polysOf, inPolys, blocksOf, crossNames, blockIndex, cacheIn,
  fetchRetry, OVERPASS } from './france.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/geneva/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/geneva/';
const log = (...a) => console.error('[geneva]', ...a);
const cached = cacheIn(CACHE, log);

const SERVICES = 'https://vector.sitg.ge.ch/arcgis/rest/services/';
export const SOURCES = {
  lines: { layer: SERVICES + 'OTC_STATIONNEMENT_V_PUBLIQUE/FeatureServer/0', page: 'https://sitg.ge.ch/donnees/otc-stationnement-v-publique', file: 'lines.json' },
  communes: { layer: SERVICES + 'CAD_COMMUNE/FeatureServer/0', page: 'https://sitg.ge.ch/donnees/cad-commune', file: 'communes.json' },
  macaron: { layer: SERVICES + 'OTC_MACARON/FeatureServer/0', page: 'https://sitg.ge.ch/jeudonnees/otc-macaron', file: 'macaron.json' },
  osm: { file: 'osm-ways.json' },
};
// The Canton's, the Ville de Genève's and the Fondation des Parkings' pages behind the rules (read 15 December 2026)
export const PAGES = {
  terms: 'https://sitg.ge.ch/ressources/conditions-utilisation-donnees',
  canton: 'https://www.ge.ch/stationner-geneve',
  zones: 'https://www.geneve-parking.ch/fr/zones-blanches-et-zones-bleues',
  city: 'https://www.geneve.ch/themes/mobilite-transport/stationnement-places-parking-geneve',
  tariff: 'https://silgeneve.ch/legis/program/books/rsg/htm/rsg_h1_05p01.htm',
  osr: 'https://www.fedlex.admin.ch/eli/cc/1979/1961_1961_1961/fr',
  fines: 'https://www.fedlex.admin.ch/eli/cc/2019/93/fr',
  holidays: 'https://www.ge.ch/vacances-scolaires-jours-feries/jours-feries-officiels',
};

// ---------- rules -------------------------------------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128, DISC: 512 };
const MON_SAT = [1, 2, 3, 4, 5, 6], ALL = [0, 1, 2, 3, 4, 5, 6];
/**
 * A line's type (TYPE_STATIONNEMENT) as CURB reads it: what a car without a macaron may do there. → { use, max } with use
 * 'blue' (the blue zone, one hour with the disc), 'white' (free, its limit with the disc at any hour), 'paid' (its posted stay in
 * minutes, null when "illimité"), 'free', 'yellow' (no parking at any time for a car: yellow boxes, lines and reserved bays) or 'other' (reserved: two
 * wheels, bikes, coaches, police, car sharing, charging, residents at night ...).
 */
export function useOf(type) {
  const t = ws(type);
  if (t === 'Gratuit 60 min') return { use: 'blue', max: 60 };
  if (t === 'Gratuit illimité') return { use: 'free', max: null };
  if (t === 'Gratuit jaune' || t === 'Stationnement interdit') return { use: 'yellow', max: null };
  const m = /^(Gratuit|Payant) (\d+) (min|heures)$/.exec(t);
  if (m) return { use: m[1] === 'Payant' ? 'paid' : 'white', max: +m[2] * (m[3] === 'heures' ? 60 : 1) };
  if (t === 'Payant illimité') return { use: 'paid', max: null };
  return { use: 'other', max: null };
}
// the blue zone: working days, Monday to Saturday 8 to 19 (a holiday counts as a Sunday: no flag 1), one hour with the disc; rule[7]
// names its card, by the macaron zone it lies in ("ZBK": zone K, Grand-Pré; "ZB" outside every zone)
export const discRules = (key = 'ZB') => MON_SAT.map((d) => [d, 8, 19, 31, 0, FLAG.DISC, 0, key]);
// a paid white zone: Monday to Saturday 8 to 19, holidays off, its tariff and posted stay named by rule[7]
export const paidRules = (key) => MON_SAT.map((d) => [d, 8, 19, 31, 0, FLAG.PAID, 0, key]);
// a yellow space (a loading box or line, a reserved bay): no parking at any hour of any day, holidays too
export const neverRules = () => ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]);
// RaLCR art. 5: CHF 2.80 an hour inside the Ville de Genève's streets (its four sections here, as the Fondation des Parkings
// words it), CHF 1.50 in the rest of the canton
export const TARIFF = { GE: { rate: 'CHF 2.80', zone: 'Ville de Genève' }, CT: { rate: 'CHF 1.50', zone: 'Outside the Ville de Genève' } };
export const inCity = (commune) => /^Genève-/.test(ws(commune));
/** The paid card's key for a tariff area and a posted stay: "GE90", "CT30", "GEU" (no longest stay). */
export const paidKey = (area, max) => area + (max || 'U');
export const paidEntry = (key) => { const area = key.slice(0, 2), max = +key.slice(2) || 0;
  return { rate: TARIFF[area].rate, ...(max ? { max } : {}), zone: TARIFF[area].zone }; };
/** A Blue Zone card for a macaron zone (OTC_MACARON's ZONE_MACARON and NOM_SECTEUR), or for none: its key, and its words in English
 *  and French (city.json words_fr.zones). The macaron lifts the limit in its own zone only (RaLCR art. 7A, the Ville de Genève). */
export function discEntry(zone) {
  if (!zone) return { key: 'ZB', entry: { max: 60, zone: 'Blue Zone' }, fr: 'Zone bleue' };
  const id = ws(zone.id), name = ws(zone.name);
  return { key: 'ZB' + id, entry: { max: 60, zone: `Blue Zone, macaron zone ${id} (${name}): no time limit with that macaron` },
    fr: `Zone bleue, zone macaron ${id} (${name}) : sans limite de temps avec ce macaron` };
}

export const ON_AXIS_M = 1;   // a piece this close to the street's centerline has no side
export const MIN_M = 5;    // a side needs at least one car's length of the curb it shows
export const OWN_M = 20;   // ... and half as much as its reserved spaces (corners, mostly), unless it has 20 m of its own
/**
 * A side's lengths by use ({ blue, white, paid, free, yellow, other } in metres; paid also by posted stay, `stays`) and its tariff
 * area ('GE' or 'CT') → its rule: { use, rules, key? } or { skip }. The use with the most curb among those a car may use or must
 * keep clear, with at least MIN_M m and either half as much as the reserved spaces or OWN_M m. A paid side takes the posted stay of
 * most of its paid curb.
 */
export function sideRule(len, stays = {}, area = 'CT', disc = 'ZB') {
  const L = (k) => len[k] || 0;
  const use = ['blue', 'paid', 'free', 'white', 'yellow'].sort((a, b) => L(b) - L(a))[0], own = L(use);
  if (own < MIN_M) return { skip: 'no space a car may use' };
  if (own * 2 < L('other') && own < OWN_M) return { skip: 'reserved spaces are most of the curb' };
  if (use === 'white') return { skip: 'free with a disc limit that holds at any hour (a view the page lacks)' };
  if (use === 'blue') return { use, key: disc, rules: discRules(disc) };
  if (use === 'yellow') return { use, rules: neverRules() };
  if (use === 'paid') {
    const stay = Object.entries(stays).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];   // minutes, or 'null'
    const key = paidKey(area, +stay || null);
    return { use, key, rules: paidRules(key) };
  }
  return { use, rules: [] };
}

// ---------- the canton's public holidays (ge.ch: nine) ------------------------------------------------------------------------

const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const shift = (y, mo, d, n) => { const t = new Date(Date.UTC(y, mo - 1, d + n)); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
/** The Jeûne genevois: the Thursday after the first Sunday of September. */
export function jeune(y) {
  const sep1 = new Date(Date.UTC(y, 8, 1)).getUTCDay(), firstSunday = 1 + ((7 - sep1) % 7);
  return iso(y, 9, firstSunday + 4);
}
/** The canton's nine public holidays of each year, by the names ge.ch gives them, in date order. */
export function genevaHolidays(years) {
  const out = {};
  for (const y of years) {
    const [em, ed] = easter(y);
    for (const [d, n] of [[iso(y, 1, 1), 'Nouvel An'], [shift(y, em, ed, -2), 'Vendredi-Saint'], [shift(y, em, ed, 1), 'Lundi de Pâques'],
      [shift(y, em, ed, 39), 'Jeudi de l\'Ascension'], [shift(y, em, ed, 50), 'Lundi de Pentecôte'], [iso(y, 8, 1), 'Fête nationale'],
      [jeune(y), 'Jeûne genevois'], [iso(y, 12, 25), 'Noël'], [iso(y, 12, 31), 'Restauration de la République']]) out[d] = n;
  }
  return Object.fromEntries(Object.entries(out).sort());
}

// ---------- fetching ----------------------------------------------------------------------------------------------------------

/** Every feature of an ArcGIS layer in WGS84, page by page in `orderBy`'s order (a layer without OBJECTID names its own id field);
 *  `maxAllowableOffset` thins a polygon's outline, in degrees. */
async function layer(url, { maxAllowableOffset, orderBy = 'OBJECTID' } = {}) {
  const out = [];
  for (let offset = 0; ; offset += 2000) {
    const q = new URLSearchParams({ where: '1=1', outFields: '*', outSR: '4326', f: 'geojson', orderByFields: orderBy,
      resultOffset: String(offset), resultRecordCount: '2000', ...(maxAllowableOffset ? { maxAllowableOffset: String(maxAllowableOffset) } : {}) });
    const j = await (await fetchRetry(`${url}/query?${q}`, {}, { log })).json();
    if (!Array.isArray(j.features)) throw new Error(`${url}: no features (${JSON.stringify(j).slice(0, 200)})`);
    out.push(...j.features);
    if (!j.exceededTransferLimit && !j.properties?.exceededTransferLimit) return out;
  }
}
// the canton's roads: motorways (no curb) and unnamed service ways (driveways, parking aisles a line would fall on) left out
const ROADS = 'motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
export const roadsQuery = () => `[out:json][timeout:240];area["ISO3166-2"="CH-GE"][admin_level=4]->.ge;(way["highway"~"^(${ROADS})$"](area.ge);way["highway"="service"]["name"](area.ge););out body geom;`;
async function overpassCanton() {
  for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: roadsQuery() }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length > 10000) return t;
      log(`${url}: ${j.elements ? j.elements.length : 'no'} ways`);
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  throw new Error('no Overpass instance answered');
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(46.2017, 6.1466);   // metres around the Place du Molard
// the city's name in each language, in the page's sentences that carry it (the French layer's rules then word the rest)
const NAME = { en: 'Geneva', fr: 'Genève' };
// SITG writes a family name in capitals ("Rue Philippe-PLANTAMOUR"): the name as the street plates write it
export const streetName = (s) => ws(s).replace(/\p{Lu}{2,}[\p{Lu}'’]*/gu, (w) => w.charAt(0) + w.slice(1).toLowerCase());

async function main() {
  const refresh = process.argv.includes('--refresh');
  const lines = JSON.parse(await cached(SOURCES.lines.file, async () => JSON.stringify(await layer(SOURCES.lines.layer)), refresh));
  const communes = JSON.parse(await cached(SOURCES.communes.file, async () => JSON.stringify(await layer(SOURCES.communes.layer, { maxAllowableOffset: 0.00002 })), refresh));
  const macaron = JSON.parse(await cached(SOURCES.macaron.file, async () => JSON.stringify(await layer(SOURCES.macaron.layer, { maxAllowableOffset: 0.00002, orderBy: 'SITG_ADM.OTC_MACARON.FID' })), refresh));
  const osm = JSON.parse(await cached(SOURCES.osm.file, overpassCanton, refresh));
  if (lines.length < 12000 || !lines[0].properties || !('TYPE_STATIONNEMENT' in lines[0].properties) || !('NOM_RUES' in lines[0].properties))
    throw new Error(`lines: ${lines.length}, or no TYPE_STATIONNEMENT/NOM_RUES (the layer changed)`);
  if (communes.length !== 48) throw new Error(`communes: ${communes.length}, the SITG lists 44 communes and 4 sections (the layer changed)`);
  if (macaron.length < 40 || !('ZONE_MACARON' in macaron[0].properties)) throw new Error(`macaron: ${macaron.length} zones, or no ZONE_MACARON (the layer changed)`);
  const known = new Set(['Gratuit 60 min', 'Gratuit illimité', 'Gratuit jaune', 'Stationnement interdit', 'Payant illimité', 'Gratuit jaune spécial', 'Habitant / nuit',
    'Cases 2 roues', 'Vélos', 'Vélo cargo', 'Moto', 'Police', 'Ambulance', 'Cars', 'Electrique', 'Mobility', 'Autre', '']);
  const unknown = [...new Set(lines.map((f) => ws(f.properties.TYPE_STATIONNEMENT)))].filter((t) => !known.has(t) && !/^(Gratuit|Payant) \d+ (min|heures)$/.test(t));
  if (unknown.length) throw new Error(`lines: types CURB doesn't read yet: ${unknown.join(', ')} (check useOf)`);
  log(`${lines.length} lines, ${communes.length} communes, ${osm.elements.length} OSM ways`);
  const communePolys = communes.map((c) => ({ name: ws(c.properties.COMMUNE), polys: polysOf(c.geometry) }));
  const communeAt = (pt) => communePolys.find((c) => inPolys(pt, c.polys))?.name || null;
  const macaronPolys = macaron.map((z) => ({ id: z.properties.ZONE_MACARON, name: z.properties.NOM_SECTEUR, polys: polysOf(z.geometry) }));
  const macaronAt = (pt) => macaronPolys.find((z) => inPolys(pt, z.polys)) || null;
  const discCards = new Map();   // key -> discEntry

  // 1. the lines, cut into pieces of about 10 m
  const pieces = [], dropped = { noGeometry: 0 };
  for (const f of lines) {
    const p = f.properties;
    if (!f.geometry || !f.geometry.coordinates) { dropped.noGeometry++; continue; }
    const parts = f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates];
    const { use, max } = useOf(p.TYPE_STATIONNEMENT), street = streetName(p.NOM_RUES), key = nameKey(street);
    for (const part of parts) for (const pc of piecesOf(xy, part)) pieces.push({ use, max, key, street, ...pc });
  }

  // 2. blocks from OSM, each piece on the block whose line runs beside it, its side by which side of the line it lies
  const blocks = blocksOf(osm.elements), index = blockIndex(xy, blocks);
  const bySide = new Map(), unplaced = [];
  let onOwn = 0;
  for (const pc of pieces) {
    const a = xy(pc.from), z = xy(pc.to), L = Math.hypot(z[0] - a[0], z[1] - a[1]), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
    const hit = index.near(m, L ? [(z[0] - a[0]) / L, (z[1] - a[1]) / L] : null, pc.key, { maxD: 25, maxOther: 8, cosMin: 0.85 });
    // a piece within a metre of the centerline can't say its side (the lines run 2 to 6 m off it)
    if (!hit || Math.abs(hit.off) < ON_AXIS_M) { unplaced.push(pc); continue; }
    if (hit.named) onOwn++;
    const k = hit.b.id + '|' + (hit.off > 0 ? 'L' : 'R');
    if (!bySide.has(k)) bySide.set(k, { block: hit.b, len: {}, stays: {}, areas: {}, street: pc.street });
    const s = bySide.get(k);
    s.len[pc.use] = (s.len[pc.use] || 0) + pc.len;
    if (pc.use === 'paid') {
      s.stays[pc.max] = (s.stays[pc.max] || 0) + pc.len;
      const area = inCity(communeAt([(pc.from[0] + pc.to[0]) / 2, (pc.from[1] + pc.to[1]) / 2])) ? 'GE' : 'CT';
      s.areas[area] = (s.areas[area] || 0) + pc.len;
    }
  }

  // 3. each side's rule
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const ge = s.areas.GE || 0, area = ge && ge >= (s.areas.CT || 0) ? 'GE' : 'CT';
    const card = discEntry(macaronAt(s.block.coords[Math.floor(s.block.coords.length / 2)]));
    discCards.set(card.key, card);
    const r = sideRule(s.len, s.stays, area, card.key);
    if (r.skip) { skipped.push({ side: k, street: s.block.name || s.street, why: r.skip }); continue; }
    sideOut.set(k, { ...r, s });
  }

  // 4. blocks out, each with its commune (the Ville de Genève's section) as its neighborhood
  const cross = crossNames(blocks), blockById = new Map(blocks.map((b) => [b.id, b]));
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { blue: 0, paid: 0, free: 0, yellow: 0 }, byKey = {}, byDisc = {};
  let noName = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), mid = b.coords[Math.floor(b.coords.length / 2)];
    const name = b.name || sides[0][1].s.street;
    if (!b.name) noName++;
    const [a, z] = cross.get(b), h = communeAt(mid);
    out.push({ c: id, s: name, l: [a, z].filter(Boolean).join(' - '), ...(h ? { h } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: sides.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, v]) => {
        counts[v.use]++; if (v.use === 'paid') byKey[v.key] = (byKey[v.key] || 0) + 1; else if (v.use === 'blue') byDisc[v.key] = (byDisc[v.key] || 0) + 1;
        return [lr, compass(xy, b.coords, lr) + ' side', v.rules];
      }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const discUsed = Object.keys(byDisc).sort().map((k) => discCards.get(k));
  const paid = { ...Object.fromEntries(discUsed.map((d) => [d.key, d.entry])), ...Object.fromEntries(Object.keys(byKey).sort().map((k) => [k, paidEntry(k)])) };

  const holidays = genevaHolidays([2026, 2027]);
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const extracted = fetched(SOURCES.lines.file), dmy = extracted.split('-').reverse().join('.');
  const sides = out.reduce((n, x) => n + x.d.length, 0);
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); Blue Zone sides (flag 512, Monday to Saturday 8 to 19, `paid` ZB and its macaron zone: ZBK), paid sides (flag 128, the tariff and posted stay named by rule[7] in `paid`), free sides (no rules) and yellow space sides (never: no parking at any time, flags 1 and 32); a side not listed is unknown, not free',
      license: `ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright), the blocks and their lines; the parking rules are made from data of the Portail des données SITG (État de Genève), extracted on ${dmy} (SITG terms of use, access level A)`,
      sources: [SOURCES.lines.page, SOURCES.communes.page, 'https://www.openstreetmap.org/copyright'] },
    paid,
    b: out,
  };
  const credit = `Map made from data of the Portail des données SITG (État de Genève), extracted on ${dmy}. Streets: © OpenStreetMap contributors (ODbL)`;
  const creditFr = `Carte réalisée sur la base de données du Portail des données SITG (État de Genève), extraites le ${dmy}. Rues : © les contributeurs d’OpenStreetMap (ODbL)`;
  const words = {
    what: 'parking rules', tagline: 'the Blue Zone, paid, free and no parking curbs', hood: 'commune',
    // the Canton's data and holidays, never the City's (the page's description, menu link and manifest; the readable pages)
    source: 'the Canton of Geneva\'s open data (SITG)', owner: 'Canton',
    rule: 'Most of Geneva\'s street parking is the Blue Zone: one hour with the parking disc, Monday to Saturday 8 AM to 7 PM, free at night, on Sundays and on public holidays, and no limit with the macaron for its sector. Paid white zones cost CHF 2.80 an hour in the Ville de Genève and CHF 1.50 elsewhere, Monday to Saturday 8 AM to 7 PM, up to their posted stay. Yellow spaces are reserved, for loading or for the users their sign names.',
    afterpass: 'Yellow spaces are reserved: for loading (a yellow box or a yellow line with crosses, where stopping to load or to let passengers out is allowed) or for the users their sign names. A car may not park there, day or night: a CHF 40 fixed fine.',
    dataNotes: 'The curbs come from the Canton\'s map of public street parking (SITG, Office cantonal des transports), each line placed on the side of the OpenStreetMap street it runs along; a side shows the type of most of its curb. Free white zones whose disc limit holds at any hour, reserved spaces (two wheels, coaches, car sharing, charging, residents at night) and anything else are left out, and a street the map leaves blank is not in the data, not free.',
    alerts: 'The Blue Zone, paid and yellow space sides have no alerts. The parking timer pings you about 10 minutes before your disc or ticket runs out, on Geneva time.',
    holidays: 'The Blue Zone and the paid white zones are free on the canton\'s nine public holidays, as on a Sunday. Yellow spaces hold every day.',
  };
  const city = {
    id: 'geneva', name: 'Geneva', region: 'Switzerland', tz: 'Europe/Zurich',
    center: [46.2017, 6.1466], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: 'CHF 40', tow: 'sometimes', fineSource: PAGES.fines,
    // the about page's answer to "What does a ticket cost?" (a kinds city's fineNote is its whole list of fines): Ordonnance sur
    // les amendes d'ordre, annex 1, items 200, 202.1, 203.3 and 256
    fineNote: 'No parking disc, the meter not paid, or parked in a yellow space: a CHF 40 fixed fine (amende d\'ordre). Overstaying: CHF 40 up to 2 hours over, CHF 60 up to 4, CHF 100 up to 10',
    // the Canton, whose holidays and parking page the readable pages link (the curbs' office, the OCT, is in the sources)
    agency: 'État de Genève', scheduleUrl: PAGES.canton,
    portal: SOURCES.lines.page, currency: 'CHF',
    kinds: true,   // blue zone, paid, free and never sides (lib/city.js, index.html KIND)
    languages: ['fr-CH', 'en'],
    sources: [
      { name: 'Stationnement sur la voie publique (SITG, Office cantonal des transports)', url: SOURCES.lines.page, license: `SITG terms of use, access level A (free use, commercial included, with the source): map made from data of the Portail des données SITG (État de Genève), extracted on ${dmy}`, fetched: extracted },
      { name: 'Communes genevoises (SITG)', url: SOURCES.communes.page, license: 'SITG terms of use, access level A', fetched: fetched(SOURCES.communes.file) },
      { name: 'Zones de parcage avec macaron (SITG, Office cantonal des transports)', url: SOURCES.macaron.page, license: 'SITG terms of use, access level A', fetched: fetched(SOURCES.macaron.file) },
      { name: 'OpenStreetMap streets (the blocks the lines are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors; data/geneva/segments.json is offered under the ODbL', derived: true, fetched: fetched(SOURCES.osm.file) },
      { name: 'Zones blanches et zones bleues: hours, tariffs and the disc (Fondation des Parkings)', url: PAGES.zones, license: 'Foundation page', fetched: '2026-12-15' },
      { name: 'Stationnement et places de parking à Genève (Ville de Genève)', url: PAGES.city, license: 'City page', fetched: '2026-12-15' },
      { name: 'Stationner à Genève: yellow boxes (ge.ch)', url: PAGES.canton, license: 'Canton page', fetched: '2026-12-15' },
      { name: 'RaLCR (rsGE H 1 05.01), art. 5: the hourly tariff', url: PAGES.tariff, license: 'Cantonal law', fetched: '2026-12-15' },
      { name: 'Ordonnance sur la signalisation routière (OSR), art. 48a: the Blue Zone and the disc', url: PAGES.osr, license: 'Federal law', fetched: '2026-12-15' },
      { name: 'Ordonnance sur les amendes d\'ordre (OAO), annex 1: the fixed fines', url: PAGES.fines, license: 'Federal law', fetched: '2026-12-15' },
      { name: 'Jours fériés officiels (ge.ch)', url: PAGES.holidays, license: 'Canton page', fetched: '2026-12-15' },
    ],
    credit, creditUrl: PAGES.terms,
    paidNote: 'Pay at the meter with your plate number (francs, euros or card), or by phone (zone code 1200 in the Ville de Genève)',
    paidAfterpass: 'Not paying: a CHF 40 fixed fine. Staying past the posted stay: CHF 40 up to 2 hours over, CHF 60 up to 4, CHF 100 up to 10.',
    discAfterpass: 'Blue Zone, Monday to Saturday 8 AM to 7 PM: set the parking disc to the mark after your arrival, then you have one hour; arrive between 11:30 AM and 1:30 PM and you can stay until 2:30 PM. From 7 PM, no disc if you leave by 8 AM. No disc or overstaying: a CHF 40 fixed fine.',
    freeAfterpass: 'Free, with no time limit in the Canton\'s data: the sign on the street wins. Most free white zones with a disc limit are left off this map.',
    words,
    og: { h1: 'Sachez où<br>vous parquer<br>à Genève', h1Size: 60, sub: 'La zone bleue, les places payantes, gratuites et les cases jaunes de chaque rue, avec leurs horaires et leurs tarifs.',
      from: 'avec les données du Canton (SITG)', no: 'ZONE BLEUE', days: 'LUNDI AU SAMEDI', time: '8 <span class="to">–</span> 19 <small>H</small>', tow: '',
      plate: 'Disque <em>1 heure</em>',
      // the sign in the Blue Zone's cerulean, as on the map (city-page.mjs --disc; owner pick 2026-12-15, "Launch with blue")
      sign: '#0B8FCF' },
    words_fr: {
      name: 'Genève',   // the city's name in French, and its source (words.source), for the copy's head (city-page.mjs headPairs)
      source: 'les données ouvertes du canton de Genève (SITG)',
      rule: 'À Genève, la plupart des places sur la voie publique sont en zone bleue : une heure avec le disque de stationnement, du lundi au samedi de 8h à 19h, gratuit la nuit, le dimanche et les jours fériés, et sans limite avec le macaron de son secteur. Les zones blanches payantes coûtent CHF 2.80 l’heure en Ville de Genève et CHF 1.50 ailleurs, du lundi au samedi de 8h à 19h, jusqu’à la durée affichée. Les cases jaunes sont réservées, aux livraisons ou aux usagers qu’indique le panneau.',
      afterpass: 'Les cases jaunes sont réservées : aux livraisons (case jaune ou ligne jaune avec des croix, où l’arrêt pour charger, décharger ou laisser descendre des passagers est permis) ou aux usagers qu’indique le panneau. Une voiture ne peut pas y stationner, de jour comme de nuit : amende d’ordre de CHF 40.',
      paidAfterpass: 'Sans paiement : amende d’ordre de CHF 40. Durée affichée dépassée : CHF 40 jusqu’à 2 heures, CHF 60 jusqu’à 4, CHF 100 jusqu’à 10.',
      discAfterpass: 'Zone bleue, du lundi au samedi de 8h à 19h : placez la flèche du disque sur le trait qui suit l’heure d’arrivée, puis vous avez une heure ; en arrivant entre 11h30 et 13h30, vous pouvez rester jusqu’à 14h30. Dès 19h, pas de disque si vous repartez avant 8h. Sans disque ou durée dépassée : amende d’ordre de CHF 40.',
      freeAfterpass: 'Gratuit, sans limite de durée dans les données du Canton : le panneau sur place a raison. La plupart des zones blanches gratuites limitées au disque ne figurent pas sur cette carte.',
      paidNote: 'Payez à l’horodateur avec votre numéro de plaque (francs, euros ou carte), ou par mobile (code 1200 en Ville de Genève)',
      dataNotes: 'Les rues viennent de la carte cantonale du stationnement sur la voie publique (SITG, Office cantonal des transports), chaque ligne placée du côté de la rue OpenStreetMap qu’elle longe ; chaque côté montre le type de la plus grande partie de sa bordure. Les zones blanches gratuites dont la limite au disque vaut à toute heure, les places réservées (deux-roues, cars, autopartage, recharge, habitants la nuit) et le reste ne sont pas inclus, et une rue que la carte laisse en blanc n’est pas dans les données : elle n’est pas gratuite pour autant.',
      alerts: 'Les côtés en zone bleue, payants ou en cases jaunes n’ont pas d’alertes. Le minuteur de stationnement vous prévient environ 10 minutes avant la fin de votre disque ou de votre ticket, à l’heure de Genève.',
      tagline: 'la zone bleue, les places payantes, gratuites et interdites',
      credit: creditFr,
      fineNote: 'Sans disque, sans paiement à l’horodateur, ou garé dans une case jaune : amende d’ordre de CHF 40. Durée dépassée : CHF 40 jusqu’à 2 heures, CHF 60 jusqu’à 4, CHF 100 jusqu’à 10',
      holidays: 'La zone bleue et les zones blanches payantes sont gratuites les neuf jours fériés officiels du canton, comme un dimanche. Les cases jaunes valent tous les jours.',
      zones: { 'Ville de Genève': 'Ville de Genève', 'Outside the Ville de Genève': 'Hors de la Ville de Genève', ...Object.fromEntries(discUsed.map((d) => [d.entry.zone, d.fr])) },
      phrases: [
        // the sentences city-page.mjs writes with the city's name, in the same English (they come first, so they win), and the
        // others with the name swapped, for the French layer's rules to word ("Vous êtes hors de Genève, …")
        [`You're on ${NAME.en}'s map.`, `Vous êtes sur la carte de ${NAME.fr}.`], [`${NAME.en} communes`, `Les communes de ${NAME.fr}`],
        [`Parking rules by ${NAME.en} commune`, `Le stationnement à ${NAME.fr}, par commune`],
        [`You're on ${NAME.en}'s map,`, `You're on ${NAME.fr}'s map,`], [`outside ${NAME.en},`, `outside ${NAME.fr},`], [`only covers ${NAME.en}.`, `only covers ${NAME.fr}.`],
        [`No matching ${NAME.en} street`, `No matching ${NAME.fr} street`], [`${NAME.en} parking rules map`, `${NAME.fr} parking rules map`],
        [`${NAME.en} parking map`, `${NAME.fr} parking map`], [`${NAME.en}'s rules & data sources`, `${NAME.fr}'s rules & data sources`],
        // the menu's link to the data (words.source, its first letter capitalized)
        ['The Canton of Geneva\'s open data (SITG)', 'Les données ouvertes du Canton de Genève (SITG)'],
      ],
    },
  };
  const dist = (k) => tally(pieces, (p) => p[k]);
  const report = {
    generated,
    in: { lines: lines.length, byType: tally(lines, (f) => ws(f.properties.TYPE_STATIONNEMENT) || '(none)'), dropped, communes: communes.length,
      osmWays: osm.elements.length, blocks: blocks.length },
    placement: { pieces: pieces.length, byUse: dist('use'), placed: pieces.length - unplaced.length, onTheirOwnStreet: onOwn, unplaced: unplaced.length,
      unplacedByUse: tally(unplaced, (p) => p.use), unplacedStreets: Object.entries(tally(unplaced, (p) => p.street || '(no name)')).sort((a, b) => b[1] - a[1]).slice(0, 12) },
    sides: { withLines: bySide.size, drawn: sideOut.size, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why), skippedExamples: skipped.slice(0, 12),
      byUse: counts, paidByKey: byKey, blueByMacaronZone: byDisc },
    out: { blocks: out.length, sides, bothSides: out.filter((x) => x.d.length === 2).length, noStreetName: noName,
      byNeighborhood: tally(out, (x) => x.h || '(none)') },
    rates: Object.fromEntries(Object.entries(paid).map(([k, v]) => [k, [v.rate && v.rate + ' an hour', v.max && v.max + ' min at most', v.zone].filter(Boolean).join(', ')])),
    holidays: { count: Object.keys(holidays).length },
    terms: { source: PAGES.terms, level: 'A - Accès libre', mention: `Portail des données SITG (État de Genève), extracted on ${dmy}`, version: '19 May 2026' },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), ${pieces.length - unplaced.length} of ${pieces.length} pieces placed,`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
