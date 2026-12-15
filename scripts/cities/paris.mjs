#!/usr/bin/env node
// Paris (Ville de Paris, France) for CURB: paid, free and delivery curbs, side by side (research in docs/multi-city/paris.md).
// Builds data/paris/ from:
//
//   1. "Stationnement sur voie publique - emplacements" (opendata.paris.fr, ODbL, Direction de la Voirie et des Déplacements):
//      every parking placement, a point on the street with its rule (regpri, regpar: PAYANT MIXTE, PAYANT ROTATIF, LIVRAISON
//      ZL périodique or permanente, GRATUIT, …), its length, its street and the side of the street by house numbers (parite).
//   2. OpenStreetMap (ODbL) for the street centerlines: a block is an OSM road cut at every junction, its id the OSM nodes at
//      its two ends. data/paris/segments.json is a derived database of OpenStreetMap and of the City's ODbL data, offered under
//      the ODbL (its _meta says so).
//   3. France's public holidays, computed (scripts/cities/france.mjs).
//
// The rules, from paris.fr (read 15 December 2026; docs/multi-city/paris.md): paid « du lundi au samedi de 9h à 20h, hors
// dimanches et jours fériés, y compris au mois d'août », « limité à 6 heures consécutives »; zone 1 (Centre, 5e to 11e) and zone
// 2 (12e to 20e); residents at their rate on « voies mixtes » only, never on rotatif streets; periodic delivery bays open to
// parking « entre 20h et 7h » and on Sundays and holidays, permanent ones never. A side takes the rule of most of its curb a car
// may use or must keep clear; reserved spaces (motorbikes, disabled, car sharing, …), central medians and market bays (no
// parking on market days, their days not in this file) are left out.
//
// Run: node scripts/cities/paris.mjs [--refresh]   (inputs cached in private/cache/paris/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FLAG, ws, r6, tally, frenchHolidays, nameKey, projector, compass, blocksOf, crossNames, blockIndex, gridEntry,
  cacheIn, fetchRetry, overpass } from './france.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/paris/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/paris/';
const log = (...a) => console.error('[paris]', ...a);
const cached = cacheIn(CACHE, log);

const PORTAL = 'https://opendata.paris.fr/';
const OSM_BOX = '48.812,2.22,48.905,2.475';   // the placements (48.816 to 48.902, 2.227 to 2.462), a little wider
export const SOURCES = {
  placements: { url: PORTAL + 'api/explore/v2.1/catalog/datasets/stationnement-voie-publique-emplacements/exports/json',
    page: PORTAL + 'explore/dataset/stationnement-voie-publique-emplacements/', file: 'placements.json' },
  osm: { file: 'osm-ways.json' },
};
// The City's and the State's pages behind the rules (read 15 December 2026)
export const PAGES = {
  pay: 'https://www.paris.fr/pages/payer-son-stationnement-2129',
  fps: 'https://www.paris.fr/pages/forfait-post-stationnement-et-recours-administratif-prealable-obligatoire-5260',
  residents: 'https://www.paris.fr/pages/stationnement-residentiel-mode-d-emploi-2078',
  faq: 'https://www.paris.fr/pages/stationnement-foire-aux-questions-7571',
  heavy: 'https://www.paris.fr/pages/tarifs-suv-modalites-de-controle-ce-qui-change-avec-la-reforme-du-stationnement-2024-27224',
  delivery: 'https://www.paris.fr/pages/logistique-marchandises-livraisons-4738',
  fines: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34212',
  holidays: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2405',
  grid: 'https://cdn.paris.fr/paris/2024/05/06/dvd-43-pj-NAS9.PDF',
};

// ---------- rules -------------------------------------------------------------------------------------------------------------

const MON_SAT = [1, 2, 3, 4, 5, 6], ALL = [0, 1, 2, 3, 4, 5, 6];
/** Each placement's rule as CURB reads it (regpri | regpar): what a car without a permit may do there. */
export function useOf(regpri, regpar) {
  const p = ws(regpri), q = ws(regpar);
  if (/March/i.test(q)) return 'market';   // Mixte Marché, Rotatif Marché, Marché, Gratuit Marché: no parking on market days
  if (p === 'PAYANT MIXTE' && q === 'Mixte') return 'mixed';
  if (p === 'PAYANT ROTATIF' && q === 'Rotatif') return 'rotation';
  if (p === 'LIVRAISON') return q === 'ZL permanente' ? 'deliveryAlways' : q === 'ZL périodique' ? 'delivery' : 'other';
  if (p === 'GRATUIT') return 'free';
  return 'other';
}
// central medians and islands are no curb side
export const MEDIAN = new Set(['Lincoln', 'Faux lincoln', 'Demi lincoln', 'Terre plein', 'Contre terre plein', 'Place', 'Autre']);
/** The arrondissement's tariff zone: zone 1 « arrondissement Centre, 5e, 6e, 7e, 8e, 9e, 10e, 11e », zone 2 the 12e to 20e. */
export const zoneOf = (arrond) => (+arrond >= 1 && +arrond <= 11 ? 1 : +arrond >= 12 && +arrond <= 20 ? 2 : null);
/** The visitor grid of a car up to 1.6 t (2024 DVD 43-1, unchanged since 2021): the total for 1 to 6 hours. */
export const GRIDS = {
  1: [[60, 6], [120, 12], [180, 24], [240, 39], [300, 57], [360, 75]],
  2: [[60, 4], [120, 8], [180, 16], [240, 26], [300, 38], [360, 50]],
};
const ZONE_WORDS = { M: 'mixed: residents\' rate too', R: 'visitors\' rate only' };
export const paidTable = () => Object.fromEntries([1, 2].flatMap((z) => ['M', 'R'].map((t) => [`Z${z}${t}`, gridEntry(GRIDS[z], `Zone ${z}, ${ZONE_WORDS[t]}`)])));
export const paidRules = (key) => MON_SAT.map((d) => [d, 9, 20, 31, 0, FLAG.PAID, 0, key]);
// a periodic delivery bay: deliveries only Monday to Saturday 7 to 20 (holidays off); a permanent one at all times
export const deliveryRules = () => MON_SAT.map((d) => [d, 7, 20, 31, 0, FLAG.NO_PARKING]);
export const alwaysRules = () => ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]);

export const MIN_M = 5, OWN_M = 20;
/**
 * A side's lengths by use → its rule: the use with the most curb among paid (mixed and rotation together), free, delivery and
 * permanent delivery, with at least MIN_M m and half as much as its reserved spaces or OWN_M m; a side of market bays is left out.
 */
export function sideRule(len, zone) {
  const L = (k) => len[k] || 0, paid = L('mixed') + L('rotation');
  const cand = { paid, free: L('free'), delivery: L('delivery'), deliveryAlways: L('deliveryAlways'), market: L('market') };
  const use = Object.keys(cand).sort((a, b) => cand[b] - cand[a])[0], own = cand[use];
  if (own < MIN_M) return { skip: 'no space a car may use' };
  if (own * 2 < L('other') && own < OWN_M) return { skip: 'reserved spaces are most of the curb' };
  if (use === 'market') return { skip: 'market bays: no parking on market days, which this file doesn\'t give' };
  if (use === 'paid') {
    if (!zone) return { skip: 'paid, outside the 20 arrondissements' };
    const key = `Z${zone}${L('mixed') >= L('rotation') ? 'M' : 'R'}`;
    return { use, key, rules: paidRules(key) };
  }
  if (use === 'delivery') return { use, rules: deliveryRules() };
  if (use === 'deliveryAlways') return { use, rules: alwaysRules() };
  return { use, rules: [] };
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(48.8566, 2.3522);   // metres around the Hôtel de Ville
// (the placements number the Bois de Vincennes 21 and the Bois de Boulogne 22: they are in the 12e and the 16e)
const ARR = (n) => { const a = { 21: 12, 22: 16 }[n] || n; return `${a}${a === 1 ? 'er' : 'e'} arrondissement`; };

async function main() {
  const refresh = process.argv.includes('--refresh');
  const rows = JSON.parse(await cached(SOURCES.placements.file, async () => (await fetchRetry(SOURCES.placements.url, {}, { log })).text(), refresh));
  const osm = JSON.parse(await cached(SOURCES.osm.file, () => overpass(OSM_BOX, log), refresh));
  if (rows.length < 60000 || !['regpri', 'regpar', 'parite', 'nomvoie', 'lon', 'geo_point_2d'].every((k) => k in rows[0])) throw new Error(`placements: ${rows.length}, or a field is missing (the dataset changed)`);
  log(`${rows.length} placements, ${osm.elements.length} OSM ways`);

  const blocks = blocksOf(osm.elements), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));

  // 1. each placement on its street's block, its side by which side of the line it lies
  const placed = [], unplaced = [], median = [];
  for (const r of rows) {
    const use = useOf(r.regpri, r.regpar), p = r.geo_point_2d;
    if (!p) { unplaced.push({ use, why: 'no point' }); continue; }
    if (MEDIAN.has(ws(r.locsta))) { median.push(use); continue; }
    const street = ws(`${r.typevoie || ''} ${r.nomvoie || ''}`), key = nameKey(street);
    const hit = index.near(xy([p.lon, p.lat]), null, key, { maxD: 35, maxOther: 8 });
    if (!hit) { unplaced.push({ use, street, why: 'no block of its street within 35 m' }); continue; }
    const len = +r.lon > 0 ? +r.lon : (+r.plarel || 1) * 5;
    placed.push({ use, block: hit.b, off: hit.off, named: hit.named, len, parity: ws(r.parite).toLowerCase(), number: +r.numvoie || null, arrond: +r.arrond || null });
  }
  // the odd side of each block from the placements well off its line (75% of their length agreeing); one near the line takes
  // its parity's side
  const votes = new Map();
  for (const x of placed) {
    if (Math.abs(x.off) < 2 || !/^(pair|impair)$/.test(x.parity)) continue;
    const side = x.off > 0 ? 'L' : 'R', oddSide = x.parity === 'impair' ? side : side === 'L' ? 'R' : 'L';
    if (!votes.has(x.block.id)) votes.set(x.block.id, { L: 0, R: 0 });
    votes.get(x.block.id)[oddSide] += x.len;
  }
  const oddOf = (id) => { const v = votes.get(id); if (!v) return null; const t = v.L + v.R; return v.L >= 0.75 * t ? 'L' : v.R >= 0.75 * t ? 'R' : null; };
  const bySide = new Map();
  let byParity = 0;
  for (const x of placed) {
    let side = x.off > 0 ? 'L' : 'R';
    const o = oddOf(x.block.id);
    if (o && /^(pair|impair)$/.test(x.parity) && Math.abs(x.off) < 2) { const want = x.parity === 'impair' ? o : o === 'L' ? 'R' : 'L'; if (want !== side) { side = want; byParity++; } }
    const k = x.block.id + '|' + side;
    if (!bySide.has(k)) bySide.set(k, { len: {}, arr: {}, numbers: [] });
    const s = bySide.get(k);
    s.len[x.use] = (s.len[x.use] || 0) + x.len;
    if (x.arrond) s.arr[x.arrond] = (s.arr[x.arrond] || 0) + x.len;
    if (x.number) s.numbers.push(x.number);
  }

  // 2. each side's rule
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const arrond = +(Object.entries(s.arr).sort((a, b) => b[1] - a[1])[0] || [0])[0];
    const r = sideRule(s.len, zoneOf(arrond));
    if (r.skip) { skipped.push({ side: k, why: r.skip }); continue; }
    sideOut.set(k, { ...r, s, arrond });
  }

  // 3. blocks out: names, cross streets, house numbers and the odd side, the arrondissement
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { paid: 0, free: 0, delivery: 0, deliveryAlways: 0 }, byKey = {};
  let noName = 0, noParity = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), o = oddOf(id);
    if (!b.name) noName++;
    if (!o) noParity++;
    const [a, z] = cross.get(b), nums = sides.flatMap(([, v]) => v.s.numbers);
    const arr = Object.entries(sides.reduce((m, [, v]) => { m[v.arrond] = (m[v.arrond] || 0) + 1; return m; }, {})).sort((x, y) => y[1] - x[1])[0][0];
    out.push({ c: id, s: b.name || 'Unnamed street', l: [a, z].filter(Boolean).join(' - '), ...(+arr ? { h: ARR(+arr) } : {}),
      ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: sides.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, v]) => {
        counts[v.use]++; if (v.key) byKey[v.key] = (byKey[v.key] || 0) + 1;
        return [lr, o ? (lr === o ? 'Odd side' : 'Even side') : compass(xy, b.coords, lr) + ' side', v.rules];
      }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  const paid = paidTable();
  const holidays = frenchHolidays([2026, 2027]);
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString(), fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const nSides = out.reduce((n, x) => n + x.d.length, 0);
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides (flag 128, the rate named by rule[7] in `paid`), free sides (no rules), periodic delivery sides (no parking, flag 32) and permanent ones (never); a side not listed is unknown',
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright) and of the Ville de Paris\'s parking placements (opendata.paris.fr, ODbL 1.0)',
      sources: [SOURCES.placements.page, 'https://www.openstreetmap.org/copyright'] },
    paid,
    b: out,
  };
  const city = {
    id: 'paris', name: 'Paris', region: 'France', tz: 'Europe/Paris',
    center: [48.8606, 2.3376], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: '€35', tow: 'sometimes', fineSource: PAGES.fines,
    // the about page's answer to "What does a ticket cost?" (a kinds city's fineNote is its whole list of fines)
    fineNote: 'Not paying at a paid curb: a forfait post-stationnement (FPS) of €75 in zone 1 and €50 in zone 2 (€225 and €150 for cars over 1.6 t, 2 t electric), 30% less if paid within 9 days. Parking in a delivery bay in its hours: a €35 fine, and the car can be towed',
    agency: 'Ville de Paris', scheduleUrl: PAGES.pay,
    portal: PORTAL, currency: 'EUR',
    kinds: true,   // paid, free and delivery sides (lib/city.js, index.html KIND)
    languages: ['fr-FR', 'en'],
    // when the rules were last read against the City's pages, and what the 2026 DVD 114 vote (15 to 18 December 2026) did to them:
    // null until someone checks; a test fails from 1 March 2027 while it is (paris.test.mjs)
    rulesChecked: { on: '2026-12-15', dvd114: null },
    sources: [
      { name: 'Stationnement sur voie publique - emplacements (opendata.paris.fr)', url: SOURCES.placements.page, license: 'ODbL 1.0, Ville de Paris; data/paris/segments.json is offered under the ODbL', derived: true, fetched: fetched(SOURCES.placements.file) },
      { name: 'OpenStreetMap streets (the blocks the placements are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched(SOURCES.osm.file) },
      { name: 'Payer son stationnement: hours, zones and the 6 hour limit (paris.fr)', url: PAGES.pay, license: 'City page', fetched: '2026-12-15' },
      { name: 'Le forfait post-stationnement (paris.fr)', url: PAGES.fps, license: 'City page', fetched: '2026-12-15' },
      { name: 'Le stationnement résidentiel (paris.fr)', url: PAGES.residents, license: 'City page', fetched: '2026-12-15' },
      { name: 'Livraisons: the delivery bays (paris.fr)', url: PAGES.delivery, license: 'City page', fetched: '2026-12-15' },
      { name: 'Délibération 2024 DVD 43-1: the visitor grid by zone and weight', url: PAGES.grid, license: 'City council', fetched: '2026-12-15' },
      { name: 'Jours fériés (service-public.gouv.fr)', url: PAGES.holidays, license: 'Licence Ouverte 2.0', fetched: '2026-12-15' },
    ],
    credit: 'Data: Ville de Paris (ODbL). Streets: © OpenStreetMap contributors (ODbL)',
    creditUrl: SOURCES.placements.page,
    paidNote: 'Pay at the meter or in the PayByPhone, EasyPark or Indigo Neo app · cars over 1.6 t (2 t electric) pay three times as much',
    paidAfterpass: 'Not paying: a forfait post-stationnement (FPS) of €75 in arrondissements 1 to 11, €50 in 12 to 20, 30% less if paid within 9 days.',
    words: {
      what: 'parking rules', tagline: 'the paid, free and delivery curbs',
      rule: 'Paris\'s street parking is paid Monday to Saturday, 9 AM to 8 PM, August included, 6 hours at most in one place; it\'s free on Sundays and public holidays. Zone 1 (the Centre and the 5th to the 11th arrondissements) costs more than zone 2 (the 12th to the 20th). Delivery bays are for deliveries Monday to Saturday, 7 AM to 8 PM.',
      afterpass: 'Delivery bay: for deliveries Monday to Saturday, 7 AM to 8 PM, any car may park outside those hours; a bay marked with a double yellow line is for deliveries at all times. Parking there is a €35 fine, and the car can be towed.',
      dataNotes: 'The curbs come from the City\'s parking placements (opendata.paris.fr), each placed on the side of the OpenStreetMap street it lies along, by its house numbers where it sits near the middle; a side shows the rule of most of its curb. Motorbike, disabled, car sharing and other reserved spaces, central medians and market bays are left out, and a street the map leaves blank is not in the data, not free.',
      alerts: 'Alerts and calendar reminders run on Paris time. They come before a delivery bay\'s hours start. Paid and free sides have none.',
      holidays: 'Paid parking is free on France\'s 11 public holidays, and so are the periodic delivery bays.',
    },
    og: { h1: 'Sachez où<br>vous garer à<br>Paris', h1Size: 66, sub: 'Les places payantes, gratuites et de livraison de chaque rue, avec leurs horaires et leurs tarifs.',
      from: 'avec les données de la Ville de Paris', no: 'PAYANT', days: 'LUNDI AU SAMEDI', time: '9 <span class="to">–</span> 20 <small>H</small>', tow: '',
      plate: 'Payant <em>jusqu’à 20 h</em>' },
    words_fr: {
      rule: 'À Paris, le stationnement est payant du lundi au samedi, 9 h–20 h, août compris, 6 heures au plus au même endroit ; il est gratuit le dimanche et les jours fériés. La zone 1 (le Centre et les 5e à 11e arrondissements) coûte plus cher que la zone 2 (12e à 20e). Les aires de livraison sont réservées aux livraisons du lundi au samedi, 7 h–20 h.',
      afterpass: 'Aire de livraison : réservée aux livraisons du lundi au samedi, 7 h–20 h, toute voiture peut s’y garer en dehors ; une aire marquée d’une double ligne jaune est réservée en permanence. S’y garer : amende de 35 € et mise en fourrière possible.',
      paidAfterpass: 'Sans paiement : forfait post-stationnement (FPS) de 75 € dans les arrondissements 1 à 11, 50 € dans les 12 à 20, 30 % de moins s’il est payé sous 9 jours.',
      paidNote: 'Payez à l’horodateur ou avec PayByPhone, EasyPark ou Indigo Neo · plus de 1,6 t (2 t en électrique) : tarif triple',
      dataNotes: 'Les rues viennent des emplacements de stationnement de la Ville (opendata.paris.fr), chacun placé du côté de la rue OpenStreetMap qu’il longe, selon ses numéros quand il est près du milieu ; chaque côté montre la règle de la plus grande partie de sa bordure. Les places deux-roues, handicapées, d’autopartage et les autres places réservées, les terre-pleins et les emplacements de marché ne sont pas inclus, et une rue que la carte laisse en blanc n’est pas dans les données : elle n’est pas gratuite pour autant.',
      alerts: 'Les alertes et les rappels du calendrier suivent l’heure de Paris. Elles arrivent avant les heures d’une aire de livraison. Les côtés payants et gratuits n’en ont pas.',
      tagline: 'les places payantes, gratuites et de livraison',
      credit: 'Données : Ville de Paris (ODbL). Rues : © les contributeurs d’OpenStreetMap (ODbL)',
      zones: { 'Zone 1, mixed: residents\' rate too': 'Zone 1, mixte : tarif résidentiel aussi', 'Zone 1, visitors\' rate only': 'Zone 1, rotatif : tarif visiteur seulement',
        'Zone 2, mixed: residents\' rate too': 'Zone 2, mixte : tarif résidentiel aussi', 'Zone 2, visitors\' rate only': 'Zone 2, rotatif : tarif visiteur seulement' },
    },
  };
  const report = {
    generated,
    in: { placements: rows.length, byUse: tally(rows, (r) => useOf(r.regpri, r.regpar)), osmWays: osm.elements.length, blocks: blocks.length },
    placement: { placed: placed.length, onTheirOwnStreet: placed.filter((x) => x.named).length, medians: median.length, mediansByUse: tally(median, (u) => u),
      unplaced: unplaced.length, unplacedByUse: tally(unplaced, (u) => u.use),
      unplacedStreets: Object.entries(tally(unplaced.filter((u) => u.street), (u) => u.street)).sort((a, b) => b[1] - a[1]).slice(0, 12), sidedByTheirNumber: byParity },
    sides: { withPlacements: bySide.size, drawn: sideOut.size, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why), byUse: counts, paidByKey: byKey },
    out: { blocks: out.length, sides: nSides, bothSides: out.filter((x) => x.d.length === 2).length, noStreetName: noName, noParity },
    rates: Object.fromEntries(Object.entries(paid).map(([k, v]) => [k, `${v.rate.join(' to ')} an hour (the first hour, the dearest), ${v.max / 60} h at most, ${v.zone}`])),
    holidays: { count: Object.keys(holidays).length },
    pending: 'Draft deliberation 2026 DVD 114, before the Conseil de Paris on 15 to 18 December 2026: from 5 April 2027 a 4 hour limit and a new grid; from 1 July 2027 paid from 8 AM. Not built in.',
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${nSides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
