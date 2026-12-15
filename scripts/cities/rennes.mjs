#!/usr/bin/env node
// Rennes (Ville de Rennes, Rennes Métropole, France) for CURB: the paid curbs, red and green zones, side by side (research in
// docs/multi-city/rennes.md). Builds data/rennes/ from:
//
//   1. "Stationnement payant sur Rennes Métropole" (data.rennesmetropole.fr stationnement_payant_rennes, ODbL): each paid street
//      as a line along its axis, with its zone (Rouge, Verte), the current list (26 November 2026, the 16 November 2026
//      extension to Thabor and Saint-Martin included). Its places by side are filled on 16 lines of 429, so the side comes from:
//   2. "Emprises de stationnement sur le secteur payant de Rennes" (emprise_stationnement_rennes, ODbL, 16 December 2024): each
//      paid bay's outline and street. A block whose bays are known takes the sides they lie on; a block a paid line covers
//      with no bay in that file (the streets made paid since) takes both sides.
//   3. OpenStreetMap (ODbL) for the street centerlines: a block is an OSM road cut at every junction, its id the OSM nodes at
//      its two ends. data/rennes/segments.json is a derived database of OpenStreetMap and of Rennes Métropole's ODbL data,
//      offered under the ODbL (its _meta says so).
//   4. France's public holidays, computed (scripts/cities/france.mjs).
//
// The rules, from the City's pages (read 15 December 2026; docs/multi-city/rennes.md): « payant du lundi au samedi, de 9h à 12h
// et de 14h à 19h », « gratuit les dimanches et jours fériés »; the red zone 4 hours at most, the green 8; the rates by the slice.
//
// Run: node scripts/cities/rennes.mjs [--refresh]   (inputs cached in private/cache/rennes/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FLAG, ws, r6, tally, frenchHolidays, nameKey, projector, compass, piecesOf, blocksOf, crossNames, blockIndex,
  perHour, cacheIn, fetchRetry, overpass } from './france.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/rennes/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/rennes/';
const log = (...a) => console.error('[rennes]', ...a);
const cached = cacheIn(CACHE, log);

const PORTAL = 'https://data.rennesmetropole.fr/';
const API = PORTAL + 'api/explore/v2.1/catalog/datasets/';
const OSM_BOX = '48.085,-1.72,48.14,-1.645';   // the paid lines (48.093 to 48.131, -1.708 to -1.655), a little wider
export const SOURCES = {
  lines: { url: API + 'stationnement_payant_rennes/exports/geojson', page: PORTAL + 'explore/dataset/stationnement_payant_rennes/', file: 'lines.geojson' },
  bays: { url: API + 'emprise_stationnement_rennes/exports/geojson', page: PORTAL + 'explore/dataset/emprise_stationnement_rennes/', file: 'bays.geojson' },
  osm: { file: 'osm-ways.json' },
};
// The City's pages behind the rules (read 15 December 2026)
export const PAGES = {
  pay: 'https://transport.metropole.rennes.fr/payer-son-stationnement/',
  zones: 'https://transport.metropole.rennes.fr/stationnement-rennes/',
  extension: 'https://ici.rennes.fr/actualites/2026-11-12-rennes-un-nouveau-perimetre-pour-le-stationnement-payant/',
  july: 'https://ici.rennes.fr/actualites/2026-07-15-stationnement-a-rennes-ce-qui-change-au-15-juillet/',
  holidays: 'https://www.service-public.fr/particuliers/vosdroits/F2405',
};

// ---------- rules -------------------------------------------------------------------------------------------------------------

const MON_SAT = [1, 2, 3, 4, 5, 6];
// « payant du lundi au samedi, de 9h à 12h et de 14h à 19h », free on Sundays and holidays: two windows a day
export const PAID_WINDOWS = [[9, 12], [14, 19]];
export const paidRules = (zone) => MON_SAT.flatMap((d) => PAID_WINDOWS.map(([f, t]) => [d, f, t, 31, 0, FLAG.PAID, 0, zone]));
/**
 * The rates (« en vigueur à partir du 15/07/2026 »), by the slice: the red zone « 0,20 € par tranche de 5 minutes, pour une durée
 * de 0 à 1 h 20 », then « 1,20 € par tranche de 5 minutes » to 4 hours; the green zone 0,20 € a 9 minute slice to 2h15, 0,20 € a
 * 5 minute slice to 3 hours, then 1 € a 14 minute slice to 8 hours. The card says the span an hour, the first slice's to the dearest.
 */
export const RATES = {
  rouge: { slices: [[0.2, 5], [1.2, 5]], max: 240, zone: 'Red zone', fps: '€41.60' },
  verte: { slices: [[0.2, 9], [0.2, 5], [1, 14]], max: 480, zone: 'Green zone', fps: '€26.20' },
};
const euro = (v) => '€' + v.toFixed(2);
export function paidEntry(colour) {
  const r = RATES[colour], hourly = r.slices.map(([e, m]) => perHour(e, m));
  return { rate: [euro(hourly[0]), euro(Math.max(...hourly))], max: r.max, zone: r.zone };
}
export const colourOf = (s) => ({ rouge: 'rouge', verte: 'verte', 'payant zone rouge': 'rouge', 'payant zone verte': 'verte' }[ws(s).toLowerCase()] || null);

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(48.111, -1.68);   // metres around the Place de la République

/** A bay's outline → its middle, its direction (its longest edge, along the curb) and its length along the curb. */
function bayOf(poly) {
  const ring = poly[0].map((p) => [p[0], p[1]]);
  let best = null;
  for (let i = 1; i < ring.length; i++) {
    const a = xy(ring[i - 1]), b = xy(ring[i]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!best || d > best.d) best = { d, dir: d ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : null };
  }
  const pts = ring.map(xy), n = pts.length - 1 || 1;
  const m = pts.slice(0, n).reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  return { m, dir: best && best.dir, len: best ? best.d : 0 };
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const lines = JSON.parse(await cached(SOURCES.lines.file, async () => (await fetchRetry(SOURCES.lines.url, {}, { log })).text(), refresh)).features;
  const bays = JSON.parse(await cached(SOURCES.bays.file, async () => (await fetchRetry(SOURCES.bays.url, {}, { log })).text(), refresh)).features;
  const osm = JSON.parse(await cached(SOURCES.osm.file, () => overpass(OSM_BOX, log), refresh));
  if (lines.length < 400 || !('zone_tarif' in lines[0].properties)) throw new Error(`lines: ${lines.length}, or no zone_tarif (the dataset changed)`);
  if (bays.length < 4000 || !('type' in bays[0].properties)) throw new Error(`bays: ${bays.length}, or no type (the dataset changed)`);
  const zonesSeen = tally(lines, (f) => ws(f.properties.zone_tarif));
  for (const z of Object.keys(zonesSeen)) if (!colourOf(z)) throw new Error(`lines: zone "${z}" unknown (the City's zones changed: check RATES)`);
  log(`${lines.length} paid lines, ${bays.length} bays, ${osm.elements.length} OSM ways`);

  const blocks = blocksOf(osm.elements), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));

  // 1. the paid lines: the blocks they run along (a piece of about 10 m on the nearest block running its way, within 12 m)
  const covered = new Map(), lineStats = { pieces: 0, placed: 0, noGeometry: 0, sideCounts: 0 };
  for (const f of lines) {
    if (ws(f.properties.etat) !== 'Actif') continue;
    if (f.properties.nb_places_pair != null || f.properties.nb_places_impair != null) lineStats.sideCounts++;
    if (!f.geometry) { lineStats.noGeometry++; continue; }
    const colour = colourOf(f.properties.zone_tarif), parts = f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates];
    for (const part of parts) for (const pc of piecesOf(xy, part)) {
      lineStats.pieces++;
      const a = xy(pc.from), z = xy(pc.to), L = Math.hypot(z[0] - a[0], z[1] - a[1]);
      const hit = index.near([(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], L ? [(z[0] - a[0]) / L, (z[1] - a[1]) / L] : null, '', { maxD: 12, maxOther: 12, cosMin: 0.9 });
      if (!hit) continue;
      lineStats.placed++;
      if (!covered.has(hit.b.id)) covered.set(hit.b.id, {});
      covered.get(hit.b.id)[colour] = (covered.get(hit.b.id)[colour] || 0) + pc.len;
    }
  }

  // 2. the paid bays (2024): each on the side of its street's block it lies along
  const bySide = new Map(), bayStats = { paid: 0, placed: 0, unplaced: [] };
  for (const f of bays) {
    const colour = colourOf(f.properties.type);
    if (!colour || !f.geometry || f.geometry.type !== 'Polygon') continue;
    bayStats.paid++;
    const bay = bayOf(f.geometry.coordinates), len = +f.properties.longueur || bay.len;
    const hit = index.near(bay.m, bay.dir, nameKey(f.properties.nom_voie), { maxD: 25, maxOther: 8, cosMin: 0.85 });
    if (!hit) { bayStats.unplaced.push(ws(f.properties.nom_voie)); continue; }
    bayStats.placed++;
    const k = hit.b.id + '|' + (hit.off > 0 ? 'L' : 'R');
    if (!bySide.has(k)) bySide.set(k, {});
    bySide.get(k)[colour] = (bySide.get(k)[colour] || 0) + len;
  }

  // 3. sides: those a 2024 paid bay backs (owner, 15 December 2026, after Street View: a paid line says a street is paid, not which
  // side has parking, and both sides of a line with no bay read a quay's river side and a garden gate as paid). The zone is the
  // line's where a line covers half the block (or 30 m), else the bays'. A street paid since the bays file stays blank.
  const sides = new Map(), how = { zoneFromLine: 0, zoneFromBays: 0, lineOnlyBlocksLeftOut: 0 };
  const colourOfLen = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
  const total = (o) => Object.values(o).reduce((s, v) => s + v, 0);
  const lineZone = (id) => {
    const c = covered.get(id);
    return c && total(c) >= Math.min(30, 0.5 * blockById.get(id).len) ? colourOfLen(c) : null;
  };
  for (const [k, byColour] of bySide) {
    if (total(byColour) < 5) continue;
    const zone = lineZone(k.split('|')[0]);
    sides.set(k, zone || colourOfLen(byColour)); how[zone ? 'zoneFromLine' : 'zoneFromBays']++;
  }
  for (const id of covered.keys()) if (lineZone(id) && !bySide.has(id + '|L') && !bySide.has(id + '|R')) how.lineOnlyBlocksLeftOut++;

  // 4. blocks out
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, colour] of sides) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, colour]); }
  const out = [], byColour = {};
  let noName = 0;
  for (const [id, list] of byBlock) {
    const b = blockById.get(id);
    if (!b.name) noName++;
    const [a, z] = cross.get(b);
    out.push({ c: id, s: b.name || 'Unnamed street', l: [a, z].filter(Boolean).join(' - '), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: list.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, colour]) => { byColour[colour] = (byColour[colour] || 0) + 1; return [lr, compass(xy, b.coords, lr) + ' side', paidRules(colour)]; }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const paid = Object.fromEntries(Object.keys(RATES).map((c) => [c, paidEntry(c)]));
  const holidays = frenchHolidays([2026, 2027]);
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString(), fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const nSides = out.reduce((n, x) => n + x.d.length, 0);
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides (flag 128, the rate named by rule[7] in `paid`), Monday to Saturday 9 to 12 and 14 to 19; a side not listed is unknown',
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright) and of Rennes Métropole\'s paid parking data (data.rennesmetropole.fr, ODbL 1.0)',
      sources: [SOURCES.lines.page, SOURCES.bays.page, 'https://www.openstreetmap.org/copyright'] },
    paid,
    b: out,
  };
  const city = {
    id: 'rennes', name: 'Rennes', region: 'France', tz: 'Europe/Paris',
    center: [48.1113, -1.6800], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    tow: 'sometimes', fineSource: PAGES.pay,
    // the about page's answer to "What does a ticket cost?" (a kinds city's fineNote is its whole list of fines)
    fineNote: 'Not paying at a paid curb: a forfait post-stationnement (FPS) of €41.60 in the red zone and €26.20 in the green zone, less what you paid',
    agency: 'Ville de Rennes and Rennes Métropole', scheduleUrl: PAGES.zones,
    portal: PORTAL, currency: 'EUR',
    kinds: true,   // paid sides (lib/city.js, index.html KIND)
    languages: ['fr-FR', 'en'],
    sources: [
      { name: 'Stationnement payant sur Rennes Métropole (data.rennesmetropole.fr)', url: SOURCES.lines.page, license: 'ODbL 1.0, Rennes Métropole; data/rennes/segments.json is offered under the ODbL', derived: true, fetched: fetched(SOURCES.lines.file) },
      { name: 'Emprises de stationnement sur le secteur payant de Rennes (data.rennesmetropole.fr)', url: SOURCES.bays.page, license: 'ODbL 1.0, Rennes Métropole', derived: true, fetched: fetched(SOURCES.bays.file) },
      { name: 'OpenStreetMap streets (the blocks the lines and bays are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched(SOURCES.osm.file) },
      { name: 'Payer son stationnement: rates and the forfait post-stationnement (Rennes Métropole)', url: PAGES.pay, license: 'City page', fetched: '2026-12-15' },
      { name: 'Le stationnement à Rennes: hours and zones (Rennes Métropole)', url: PAGES.zones, license: 'City page', fetched: '2026-12-15' },
      { name: 'Jours fériés (service-public.fr)', url: PAGES.holidays, license: 'Licence Ouverte 2.0', fetched: '2026-12-15' },
    ],
    credit: 'Data: Rennes Métropole (ODbL). Streets: © OpenStreetMap contributors (ODbL)',
    creditUrl: SOURCES.lines.page,
    paidNote: 'Pay at the meter with your plate number or in the EasyPark app · free from noon to 2 PM',
    paidAfterpass: 'Not paying: a forfait post-stationnement (FPS) of €41.60 in the red zone, €26.20 in the green zone, less what you paid.',
    words: {
      what: 'parking rules', tagline: 'the paid curbs',
      rule: 'Rennes\'s paid parking runs Monday to Saturday, 9 AM to noon and 2 PM to 7 PM, in two zones: red in the center (4 hours at most) and green around it (8 hours). It\'s free from noon to 2 PM, on Sundays and on public holidays.',
      afterpass: 'The posted sign wins.',
      dataNotes: 'The paid streets come from Rennes Métropole\'s paid parking lines and bays (data.rennesmetropole.fr), placed on OpenStreetMap streets: a side is paid where the City\'s 2024 bays lie. A street made paid since, or one the map leaves blank, is not in the data, not free.',
      alerts: 'Paid sides have no alerts. The map and calendar run on Rennes time.',
      holidays: 'Paid parking is free on France\'s public holidays.',
    },
    og: { h1: 'Sachez où<br>vous garer à<br>Rennes', h1Size: 64, sub: 'Les rues payantes, zone rouge et zone verte, avec leurs horaires et leurs tarifs.',
      from: 'avec les données de Rennes Métropole', no: 'PAYANT', days: 'LUNDI AU SAMEDI', time: '9–12 <span class="to">·</span> 14–19 <small>H</small>', tow: '',
      plate: 'Payant <em>jusqu’à 12 h</em>' },
    words_fr: {
      rule: 'À Rennes, le stationnement est payant du lundi au samedi, 9 h–12 h et 14 h–19 h, en deux zones : rouge au centre (4 heures au plus) et verte autour (8 heures). Il est gratuit de 12 h à 14 h, le dimanche et les jours fériés.',
      afterpass: 'Le panneau sur place a raison.',
      paidAfterpass: 'Sans paiement : forfait post-stationnement (FPS) de 41,60 € en zone rouge, 26,20 € en zone verte, moins ce que vous avez payé.',
      paidNote: 'Payez à l’horodateur avec votre plaque d’immatriculation ou avec l’app EasyPark · gratuit de 12 h à 14 h',
      dataNotes: 'Les rues payantes viennent des lignes et des emplacements de stationnement payant de Rennes Métropole (data.rennesmetropole.fr), placés sur les rues d’OpenStreetMap : un côté est payant là où se trouvent les emplacements de 2024. Une rue devenue payante depuis, ou que la carte laisse en blanc, n’est pas dans les données : elle n’est pas gratuite pour autant.',
      alerts: 'Les côtés payants n’ont pas d’alertes. La carte et le calendrier suivent l’heure de Rennes.',
      tagline: 'les rues payantes',
      credit: 'Données : Rennes Métropole (ODbL). Rues : © les contributeurs d’OpenStreetMap (ODbL)',
      zones: { 'Red zone': 'Zone rouge', 'Green zone': 'Zone verte' },
    },
  };
  const report = {
    generated,
    in: { lines: lines.length, linesByZone: zonesSeen, linesWithSideCounts: lineStats.sideCounts, linesNoGeometry: lineStats.noGeometry,
      extension2026: lines.filter((f) => /16\/11\/2026/.test(f.properties.commentaire || '')).length,
      bays: bays.length, baysByType: tally(bays, (f) => ws(f.properties.type)), osmWays: osm.elements.length, blocks: blocks.length },
    placement: { linePieces: lineStats.pieces, linePiecesPlaced: lineStats.placed, blocksCovered: covered.size,
      paidBays: bayStats.paid, paidBaysPlaced: bayStats.placed, paidBaysUnplaced: bayStats.unplaced.length,
      unplacedStreets: Object.entries(tally(bayStats.unplaced, (s) => s)).sort((a, b) => b[1] - a[1]).slice(0, 10) },
    sides: { drawn: nSides, how, byZone: byColour },
    out: { blocks: out.length, sides: nSides, bothSides: out.filter((x) => x.d.length === 2).length, noStreetName: noName },
    rates: Object.fromEntries(Object.entries(paid).map(([k, v]) => [k, `${v.rate.join(' to ')} an hour (the first slice, the dearest), ${v.max / 60} h at most; FPS ${RATES[k].fps}`])),
    holidays: { count: Object.keys(holidays).length },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${nSides} sides (${Object.entries(byColour).map(([k, v]) => `${k} ${v}`).join(', ')}; ${JSON.stringify(how)}), segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
