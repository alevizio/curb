#!/usr/bin/env node
// Strasbourg (Ville et Eurométropole de Strasbourg, France) for CURB: paid, free and delivery curbs, side by side (research in
// docs/multi-city/strasbourg.md). Builds data/strasbourg/ from:
//
//   1. "Le stationnement des véhicules" (data.strasbourg.eu vo_st_stationmnt_vehi, Licence Ouverte 2.0): a line along each row
//      of marked parking in the Eurométropole, with its use (occupation: payant, gratuit, livraison, zone bleue, PMR, …), its
//      spaces and its street. The city of Strasbourg's rows only (the paid zones are the city's).
//   2. "Zones de stationnement payant" (stationnement-payant, Licence Ouverte 2.0): the 19 visitor zones, each red, orange or
//      green, with its tariff grid ("0h30 = gratuit / 0h45 = 2€ / 1h = 3€ / … / 3h = 17€", from 4 January 2027).
//   3. OpenStreetMap (ODbL) for the street centerlines the rows are placed on: a block is an OSM road cut at every junction,
//      its id the OSM nodes at its two ends; data/strasbourg/segments.json is then a derived database of OpenStreetMap,
//      offered under the ODbL (its _meta says so).
//   4. France's public holidays and Alsace-Moselle's two more (Good Friday, 26 December), computed (scripts/cities/france.mjs).
//
// The rules, from the City's pages (read 15 December 2026, the prices 29 December; docs/multi-city/strasbourg.md): paid "tous les
// jours, sauf les dimanches et jours fériés, de 9h à 19h" in every zone, at most 3 hours in the red zone, 4 in the orange, 5 in the
// green, 1h30 on a violet space, the first 30 minutes free once a day per vehicle; delivery bays "réservées à l'arrêt de tout
// véhicule, les jours ouvrables entre 7h00 et 19h00", open to any car outside those hours. A side takes the use of most of its curb
// that a car may use or must keep clear (paid, violet, free, delivery); a side of reserved spaces (disabled, motorbikes, car
// sharing, taxis …) or of blue zone (its time limit is on each sign) is left out.
//
// Run: node scripts/cities/strasbourg.mjs [--refresh]   (inputs cached in private/cache/strasbourg/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FLAG, ws, r6, tally, frenchHolidays, nameKey, projector, compass, piecesOf, polysOf, inPolys,
  blocksOf, crossNames, blockIndex, gridEntry, cacheIn, fetchRetry, overpass } from './france.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/strasbourg/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/strasbourg/';
const log = (...a) => console.error('[strasbourg]', ...a);
const cached = cacheIn(CACHE, log);

const PORTAL = 'https://data.strasbourg.eu/';
const API = PORTAL + 'api/explore/v2.1/catalog/datasets/';
const OSM_BOX = '48.515,7.68,48.635,7.815';   // the city's rows (48.523 to 48.627, 7.689 to 7.805), a little wider
export const SOURCES = {
  rows: { url: API + 'vo_st_stationmnt_vehi/exports/geojson', page: PORTAL + 'explore/dataset/vo_st_stationmnt_vehi/', file: 'rows.geojson' },
  zones: { url: API + 'stationnement-payant/exports/geojson', page: PORTAL + 'explore/dataset/stationnement-payant/', file: 'zones.geojson' },
  osm: { file: 'osm-ways.json' },
};
// The City's and the State's pages behind the rules (read 15 December 2026; the visitors' page and the order again on 29 December)
export const PAGES = {
  visitors: 'https://www.strasbourg.eu/fr/stationnement-visiteur',
  order: 'https://www.strasbourg.eu/documents/976405/1084289/2024_09_STATIONNEMENT+PAYANT+-+ARRETE+MODIFICATIF+GENERAL+TOUS+SECTEURS.pdf/658c3a69-20d6-08ef-4c2e-6e04863595f8',
  residents: 'https://www.strasbourg.eu/fr/stationnement-resident',
  delivery: 'https://www.strasbourg.eu/aires-livraison-utilisation-reglementee',
  blue: 'https://www.strasbourg.eu/zones-bleues',
  fines: 'https://www.service-public.fr/particuliers/vosdroits/F34212',
  holidays: 'https://www.service-public.fr/particuliers/vosdroits/F2405',
  market: 'https://www.strasbourg.eu/-/foire-aux-questions-marche-de-noel-2026',
};

// ---------- rules -------------------------------------------------------------------------------------------------------------

const MON_SAT = [1, 2, 3, 4, 5, 6];
// the City's order (arrêté P2024-106: « Le barème tarifaire est applicable tous les jours, sauf les dimanches et jours fériés, de 9h
// à 19h », the violet spaces' too): paid 9 to 19 every day but Sundays and holidays
export const PAID_HOURS = { days: MON_SAT, from: 9, to: 19 };
// delivery bays: "les jours ouvrables entre 7h00 et 19h00" (Monday to Saturday but holidays), open to any car outside them
export const DELIVERY_HOURS = { days: MON_SAT, from: 7, to: 19 };
// The Grande-Île: the red polygons of residents' zones 2 and 3 (visitor zones 17 and 14, whose numbers the City's data dropped by 29
// December 2026; zone 3's other two are orange). Its delivery bays are for deliveries 6 to 11:30 and paid parking 11:30 to 19
// (strasbourg.eu, stationnement visiteur), a side paid at some hours and closed at others: left out
export const isGrandeIle = (z) => z.colour === 'rouge' && [2, 3].includes(z.resident);
// The Christmas market (strasbourg.eu, FAQ marché de Noël 2026): « Du vendredi 27 novembre au jeudi 24 décembre 2026 », parking
// « Interdit en voirie sur l'ensemble de la Grande-Île 24h/24 et 7j/7 », and « Tout véhicule présent sur la voie publique sans
// autorisation dans le périmètre de la Grande-Île pourra être mis en fourrière ». The FAQ's measures name the Grande-Île's residents'
// zones, 2 and 3. Built on or before its last day, every Grande-Île side the map draws (and those left out for their delivery hours)
// gets a no parking rule on each of its days instead of its own (flags 1|2|32: every day, holidays too, towable), the dates stored
// once in segments.json `dates.market`; a build after gives them their own rule back, and a test fails from 25 December until the
// data is rebuilt (strasbourg.test.mjs).
export const MARKET = { from: '2026-11-27', to: '2026-12-24' };
export function marketDates() {
  const out = [];
  for (let t = Date.parse(MARKET.from + 'T12:00:00Z'); t <= Date.parse(MARKET.to + 'T12:00:00Z'); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
export const marketRules = () => [[-1, 0, 24, 0, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING, 'market']];
/** Each row's use (occupation) as CURB reads it: what a car without a permit may do there. */
export const USE = { payant: 'paid', 'place violette': 'violet', gratuit: 'free', livraison: 'delivery', 'zone bleue': 'blue' };
export const useOf = (occupation) => USE[ws(occupation)] || 'other';
/**
 * The longest stay and tariff grid by zone colour from 4 January 2027: red, orange and green as the City's data writes them (checked
 * against the build's data), violet (single spaces near shops, inside the other zones: its rows, « place violette ») as the City's
 * page does (strasbourg.eu, stationnement visiteur, read 29 December 2026: the same table for all four).
 */
export const GRIDS = {
  rouge: { max: 180, text: '0h30 = gratuit / 0h45 = 2€ / 1h = 3€ / 1h30 = 5€ / 2h = 8€ / 2h30 = 12€ / 3h = 17€', zone: ['Red zone', 'Zone rouge'] },
  orange: { max: 240, text: '0h30 = gratuit / 1h = 2€ / 1h30 = 3€ / 2h = 4.50€ / 2h30 = 6.50€ / 3h = 10€ / 3h30 = 14€ / 4h = 17€', zone: ['Orange zone', 'Zone orange'] },
  vert: { max: 300, text: '0h30 = gratuit / 1h = 0.80€ / 1h30 = 1.20€ / 2h = 2€ / 2h30 = 3.20€ / 3h = 4.5€ / 3h30 = 6.50€ / 4h = 10€ / 4h30 = 14€ / 5h = 17€', zone: ['Green zone', 'Zone verte'] },
  violet: { max: 90, text: '0h30 = gratuit / 0h45 = 0.50€ / 1h = 1€ / 1h15 = 1.50€ / 1h30 = 2€', zone: ['Violet zone', 'Zone violette'] },
};
/** A tariff string ("0h30 = gratuit / 1h = 3€ / 1h30 = 5€") → [[minutes, euros], ...]. */
export function parseTariff(t) {
  return ws(t).split('/').map((s) => {
    const m = /^(\d+)h(\d{2})?\s*=\s*(?:(\d+(?:[.,]\d+)?)\s*€|gratuit)$/.exec(ws(s));
    if (!m) throw new Error(`tariff: can't read "${s}"`);
    return [+m[1] * 60 + (+m[2] || 0), m[3] ? +m[3].replace(',', '.') : 0];
  });
}
/** The minutes a grid gives free at its start (its last step at no charge), once a day per vehicle in Strasbourg. */
export const freeMinutes = (grid) => Math.max(0, ...grid.filter(([, e]) => !e).map(([m]) => m));
/** A colour's line on the paid card, [English, French]: its zone and the minutes its grid gives free. */
export function zoneLine({ text, zone: [en, fr] }) {
  const n = freeMinutes(parseTariff(text));
  return [`${en}, first ${n} minutes free once a day`, `${fr}, ${n} premières minutes gratuites une fois par jour`];
}
/** A paid side's rules: Monday to Saturday 9 to 19, flag 128, naming its zone's rate (rule[7]). */
export const paidRules = (colour) => PAID_HOURS.days.map((d) => [d, PAID_HOURS.from, PAID_HOURS.to, 31, 0, FLAG.PAID, 0, colour]);
/** A delivery side's: no parking Monday to Saturday 7 to 19, holidays off (flag 32). */
export const deliveryRules = () => DELIVERY_HOURS.days.map((d) => [d, DELIVERY_HOURS.from, DELIVERY_HOURS.to, 31, 0, FLAG.NO_PARKING]);

export const MIN_M = 5;    // a side needs at least one car's length of the curb it shows
export const OWN_M = 20;   // ... and half as much as its reserved spaces (corners, mostly), unless it has 20 m of its own
/**
 * A side's lengths by use ({ paid, violet, free, delivery, blue, other } in metres) → its rule: { use, rules } or { skip }. The use
 * with the most curb among paid, violet, free, delivery and blue, with at least MIN_M m and either half as much as the reserved
 * spaces or OWN_M m; a violet side is paid at violet's own grid, whatever its zone; a blue zone side is left out (its time limit is
 * on each sign, not in the data).
 */
export function sideRule(len, colour) {
  const use = ['paid', 'violet', 'free', 'delivery', 'blue'].sort((a, b) => (len[b] || 0) - (len[a] || 0))[0], own = len[use] || 0;
  if (own < MIN_M) return { skip: 'no space a car may use' };
  if (own * 2 < (len.other || 0) && own < OWN_M) return { skip: 'reserved spaces are most of the curb' };
  if (use === 'blue') return { skip: 'blue zone: its time limit is on each sign' };
  if (use === 'violet') return { use: 'paid', rules: paidRules('violet'), colour: 'violet' };
  if (use === 'paid') return colour ? { use, rules: paidRules(colour), colour } : { skip: 'paid, outside every paid zone' };
  if (use === 'delivery') return { use, rules: deliveryRules() };
  return { use, rules: [] };
}

// ---------- build ------------------------------------------------------------------------------------------------------------

const xy = projector(48.5833, 7.7458);   // metres around Place Kléber
const streetOf = (rue) => ws(String(rue || '').replace(/^\d+\s*-\s*/, ''));   // "4175 - RUE DE LA REPUBLIQUE" → the street
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Du|Des|La|Le|Les|D'|L'|Et|Aux?)\b/g, (w) => w.toLowerCase());

async function main() {
  const refresh = process.argv.includes('--refresh');
  const rows = JSON.parse(await cached(SOURCES.rows.file, async () => (await fetchRetry(SOURCES.rows.url, {}, { log })).text(), refresh)).features;
  const zones = JSON.parse(await cached(SOURCES.zones.file, async () => (await fetchRetry(SOURCES.zones.url, {}, { log })).text(), refresh)).features;
  const osm = JSON.parse(await cached(SOURCES.osm.file, () => overpass(OSM_BOX, log), refresh));
  if (rows.length < 20000 || !rows[0].properties || !('occupation' in rows[0].properties) || !('rue' in rows[0].properties)) throw new Error(`rows: ${rows.length}, or no occupation/rue (the dataset changed)`);
  if (zones.length !== 19) throw new Error(`zones: ${zones.length}, the City lists 19 (the dataset changed)`);
  log(`${rows.length} rows, ${zones.length} paid zones, ${osm.elements.length} OSM ways`);

  // the zones' tariffs must be the grids the card was written from
  for (const z of zones) {
    const c = ws(z.properties.couleur), g = GRIDS[c];
    if (!g) throw new Error(`zones: colour "${c}" unknown`);
    if (ws(z.properties.tarif) !== g.text) throw new Error(`zones: the ${c} tariff now reads "${ws(z.properties.tarif)}": check GRIDS`);
  }
  const paid = {};
  for (const [c, g] of Object.entries(GRIDS)) {
    paid[c] = gridEntry(parseTariff(g.text), zoneLine(g)[0]);
    if (paid[c].max !== g.max) throw new Error(`the ${c} grid ends at ${paid[c].max} min, not ${g.max}`);
  }
  const zonePolys = zones.map((z) => ({ colour: ws(z.properties.couleur), resident: +z.properties.numero_zone_resident, polys: polysOf(z.geometry) }));
  const islandZones = zonePolys.filter(isGrandeIle).length;
  if (islandZones !== 2) throw new Error(`zones: ${islandZones} on the Grande-Île, not 2 (the dataset changed)`);
  const zoneAt = (pt) => zonePolys.find((z) => inPolys(pt, z.polys)) || null;

  // 1. the city's rows, cut into pieces of about 10 m
  const mine = rows.filter((f) => ws(f.properties.commune) === 'Strasbourg');
  const pieces = [], dropped = { noGeometry: 0, private: 0 };
  for (const f of mine) {
    const p = f.properties;
    if (!f.geometry) { dropped.noGeometry++; continue; }
    if (ws(p.domanialite) && ws(p.domanialite) !== 'public') { dropped.private++; continue; }
    const lines = f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates];
    const use = useOf(p.occupation), key = nameKey(streetOf(p.rue));
    for (const line of lines) for (const pc of piecesOf(xy, line)) pieces.push({ use, key, street: streetOf(p.rue), ...pc });
  }

  // 2. blocks from OSM, each piece on the block whose line runs beside it, its side by which side of the line it lies
  const blocks = blocksOf(osm.elements), index = blockIndex(xy, blocks);
  const bySide = new Map(), unplaced = [];
  let onOwn = 0;
  for (const pc of pieces) {
    const a = xy(pc.from), z = xy(pc.to), L = Math.hypot(z[0] - a[0], z[1] - a[1]), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
    const hit = index.near(m, L ? [(z[0] - a[0]) / L, (z[1] - a[1]) / L] : null, pc.key, { maxD: 25, maxOther: 8, cosMin: 0.85 });
    if (!hit) { unplaced.push(pc); continue; }
    if (hit.named) onOwn++;
    const k = hit.b.id + '|' + (hit.off > 0 ? 'L' : 'R');
    if (!bySide.has(k)) bySide.set(k, { block: hit.b, len: {}, colours: {}, street: pc.street });
    const s = bySide.get(k);
    s.len[pc.use] = (s.len[pc.use] || 0) + pc.len;
    const zone = zoneAt([(pc.from[0] + pc.to[0]) / 2, (pc.from[1] + pc.to[1]) / 2]), island = !!zone && isGrandeIle(zone);
    if (zone && pc.use === 'paid') s.colours[zone.colour] = (s.colours[zone.colour] || 0) + pc.len;
    if (island && pc.use === 'delivery') s.island = (s.island || 0) + pc.len;
    s.all = (s.all || 0) + pc.len; if (island) s.onIsland = (s.onIsland || 0) + pc.len;
  }

  // 3. each side's rule; during the Christmas market, the Grande-Île's
  const marketOn = new Date().toISOString().slice(0, 10) <= MARKET.to;
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const colour = Object.entries(s.colours).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
    const own = sideRule(s.len, colour);
    let r = own.use === 'delivery' && (s.island || 0) * 2 >= s.len.delivery
      ? { skip: 'a Grande-Île delivery bay: deliveries 6 to 11:30, then paid, a side CURB can\'t show yet' } : own;
    // the market's ban on a side cars use whose curb lies mostly on the Grande-Île, its delivery bays among them
    if (marketOn && own.use && (s.onIsland || 0) * 2 >= s.all) r = { use: 'market', rules: marketRules() };
    if (r.skip) { skipped.push({ side: k, street: s.block.name, why: r.skip }); continue; }
    sideOut.set(k, { ...r, s });
  }

  // 4. blocks out
  const cross = crossNames(blocks), blockById = new Map(blocks.map((b) => [b.id, b]));
  const byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { paid: 0, free: 0, delivery: 0, market: 0 }, byColour = {};
  let noName = 0;
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id);
    const name = b.name || titleCase(sides[0][1].s.street || '');
    if (!b.name) noName++;
    const [a, z] = cross.get(b);
    out.push({ c: id, s: name, l: [a, z].filter(Boolean).join(' - '),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: sides.sort((x, y) => x[0].localeCompare(y[0])).map(([lr, v]) => {
        counts[v.use]++; if (v.colour) byColour[v.colour] = (byColour[v.colour] || 0) + 1;
        return [lr, compass(xy, b.coords, lr) + ' side', v.rules];
      }) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  const holidays = frenchHolidays([2026, 2027], { alsace: true });
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString();
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const sides = out.reduce((n, x) => n + x.d.length, 0);
  const seg = {
    _meta: { generated, format: 'CURB city segments (docs/multi-city/city-build.md); paid sides (flag 128, the rate named by rule[7] in `paid`), free sides (no rules) and delivery sides (no parking, flag 32)'
      + (counts.market ? '; during the Christmas market, the Grande-Île\'s sides: no parking all day on each of `dates.market` (flags 1, 2, 32)' : '') + '; a side not listed is unknown',
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright), the blocks and their lines; the parking rules are the Ville et Eurométropole de Strasbourg\'s (data.strasbourg.eu, Licence Ouverte 2.0)',
      sources: [SOURCES.rows.page, SOURCES.zones.page, 'https://www.openstreetmap.org/copyright'] },
    paid,
    ...(counts.market ? { dates: { market: marketDates() } } : {}),
    b: out,
  };
  const words = {
    what: 'parking rules', tagline: 'the paid, free and delivery curbs',
    rule: 'Strasbourg\'s paid parking runs Monday to Saturday, 9 AM to 7 PM, in three zones: red (3 hours at most), orange (4 hours) and green (5 hours), with violet spaces near shops for up to 90 minutes. The first 30 minutes are free once a day for each car, with a ticket, and an hour\'s stay costs €3 in the red zone, €2 in the orange, €0.80 in the green and €1 on a violet space. Parking is free on Sundays and public holidays, Good Friday and 26 December included. Outside the paid zones most marked spaces are free, and delivery bays are for deliveries on working days, 7 AM to 7 PM.',
    afterpass: 'Delivery bay: for deliveries on working days, 7 AM to 7 PM; any car may park outside those hours. Parking there in them is a €35 fine (stationnement gênant), and the car can be towed.',
    dataNotes: 'The curbs come from the City\'s parking rows (data.strasbourg.eu), each placed on the side of the OpenStreetMap street it runs along; a side shows the use of most of its curb. Disabled, motorbike, car sharing and other reserved spaces and the blue zones are left out, and a street the map leaves blank is not in the data, not free.',
    alerts: 'Alerts and calendar reminders run on Strasbourg time. They come before a delivery bay\'s hours start. Paid and free sides have none.',
    holidays: 'Paid parking and delivery bays are free on France\'s public holidays and on Alsace-Moselle\'s two more, Good Friday and 26 December.',
  };
  const city = {
    id: 'strasbourg', name: 'Strasbourg', region: 'France', tz: 'Europe/Paris',
    center: [48.5833, 7.7458], zoom: 15,
    bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map(r6)),
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    fine: '€35', tow: 'sometimes', fineSource: PAGES.fines,
    // the about page's answer to "What does a ticket cost?" (a kinds city's fineNote is its whole list of fines)
    fineNote: 'Not paying at a paid curb: a forfait post-stationnement (FPS) of €35, €17 if paid within the time on the notice. Parking in a delivery bay in its hours: a €35 fine, and the car can be towed',
    agency: 'Ville et Eurométropole de Strasbourg', scheduleUrl: PAGES.visitors,
    portal: PORTAL, currency: 'EUR',
    kinds: true,   // paid, free and delivery sides (lib/city.js, index.html KIND)
    languages: ['fr-FR', 'en'],
    sources: [
      { name: 'Le stationnement des véhicules (data.strasbourg.eu)', url: SOURCES.rows.page, license: 'Licence Ouverte 2.0, Ville et Eurométropole de Strasbourg', fetched: fetched(SOURCES.rows.file) },
      { name: 'Zones de stationnement payant (data.strasbourg.eu)', url: SOURCES.zones.page, license: 'Licence Ouverte 2.0, Ville et Eurométropole de Strasbourg', fetched: fetched(SOURCES.zones.file) },
      { name: 'OpenStreetMap streets (the blocks the rows are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors; data/strasbourg/segments.json is offered under the ODbL', derived: true, fetched: fetched(SOURCES.osm.file) },
      { name: 'Stationnement visiteur: hours, tariffs and the forfait post-stationnement (strasbourg.eu)', url: PAGES.visitors, license: 'City page', fetched: '2026-12-29' },
      { name: 'Arrêté P2024-106, stationnement payant, tous secteurs', url: PAGES.order, license: 'City order', fetched: '2026-12-29' },
      { name: 'Aires de livraison: utilisation réglementée (strasbourg.eu)', url: PAGES.delivery, license: 'City page', fetched: '2026-12-15' },
      { name: 'Jours fériés, Alsace-Moselle included (service-public.fr)', url: PAGES.holidays, license: 'Licence Ouverte 2.0', fetched: '2026-12-15' },
    ],
    credit: 'Data: Ville et Eurométropole de Strasbourg (Licence Ouverte 2.0). Streets: © OpenStreetMap contributors (ODbL)',
    creditUrl: SOURCES.rows.page,
    paidNote: 'Take a ticket for the free minutes too, at the meter or in the Parcus +, EasyPark or Indigo Neo app · the longest stay costs €17 (violet: €2)',
    paidAfterpass: 'Not paying: a forfait post-stationnement (FPS) of €35, €17 if paid within the time on the notice.',
    // the Christmas market's line under a Grande-Île side, in the City's words, while the build gives them its dated rule
    ...(counts.market ? { datedAfterpass: 'Christmas market: no parking on the street anywhere on the Grande-Île, 24 hours a day, 7 days a week, until Thursday 24 December. A car parked there can be towed.' } : {}),
    words,
    og: { h1: 'Sachez où<br>vous garer à<br>Strasbourg', h1Size: 60, sub: 'Les places payantes, gratuites et de livraison de chaque rue, avec leurs horaires et leurs tarifs.',
      from: 'avec les données de la Ville', no: 'PAYANT', days: 'LUNDI AU SAMEDI', time: '9 <span class="to">–</span> 19 <small>H</small>', tow: '',
      plate: 'Payant <em>jusqu’à 19 h</em>' },
    words_fr: {
      rule: 'À Strasbourg, le stationnement est payant du lundi au samedi, 9 h–19 h, en trois zones : rouge (3 heures au plus), orange (4 heures) et verte (5 heures), avec des places violettes près des commerces pour 1 h 30 au plus. Les 30 premières minutes sont gratuites une fois par jour et par véhicule, avec un ticket, et une heure coûte 3 € en zone rouge, 2 € en zone orange, 0,80 € en zone verte et 1 € sur une place violette. Le stationnement est gratuit le dimanche et les jours fériés, Vendredi saint et 26 décembre compris. Hors des zones payantes, la plupart des places marquées sont gratuites, et les aires de livraison sont réservées aux livraisons les jours ouvrables, 7 h–19 h.',
      afterpass: 'Aire de livraison : réservée aux livraisons les jours ouvrables, 7 h–19 h ; en dehors, toute voiture peut s’y garer. S’y garer pendant ces heures : amende de 35 € (stationnement gênant) et mise en fourrière possible.',
      paidAfterpass: 'Sans paiement : forfait post-stationnement (FPS) de 35 €, ou 17 € s’il est payé dans le délai indiqué sur l’avis.',
      ...(counts.market ? { datedAfterpass: 'Marché de Noël : stationnement interdit en voirie sur l’ensemble de la Grande-Île, 24 h/24 et 7 j/7, jusqu’au jeudi 24 décembre. Tout véhicule présent pourra être mis en fourrière.' } : {}),
      paidNote: 'Prenez un ticket même pour les minutes gratuites, à l’horodateur ou avec l’app Parcus +, EasyPark ou Indigo Neo\u00a0· la durée maximale coûte 17 € (violet : 2 €)',
      dataNotes: 'Les rues viennent des rangées de stationnement de la Ville (data.strasbourg.eu), chacune placée du côté de la rue OpenStreetMap qu’elle longe ; chaque côté montre l’usage de la plus grande partie de sa bordure. Les places réservées (personnes handicapées, deux-roues, autopartage…) et les zones bleues ne sont pas incluses, et une rue que la carte laisse en blanc n’est pas dans les données : elle n’est pas gratuite pour autant.',
      alerts: 'Les alertes et les rappels du calendrier suivent l’heure de Strasbourg. Elles arrivent avant les heures d’une aire de livraison. Les côtés payants et gratuits n’en ont pas.',
      tagline: 'les places payantes, gratuites et de livraison',
      credit: 'Données : Ville et Eurométropole de Strasbourg (Licence Ouverte 2.0). Rues : © les contributeurs d’OpenStreetMap (ODbL)',
      zones: Object.fromEntries(Object.values(GRIDS).map(zoneLine)),
      phrases: [[' · 1½ hours max', ' · 1 h 30 maximum']],   // violet's longest stay, as the page words it (city-page.mjs)
    },
  };
  const dist = (k) => tally(pieces, (p) => p[k]);
  const report = {
    generated,
    in: { rows: rows.length, cityRows: mine.length, byOccupation: tally(mine, (f) => ws(f.properties.occupation) || '(none)'), dropped,
      zones: zones.length, osmWays: osm.elements.length, blocks: blocks.length },
    placement: { pieces: pieces.length, byUse: dist('use'), placed: pieces.length - unplaced.length, onTheirOwnStreet: onOwn, unplaced: unplaced.length,
      unplacedByUse: tally(unplaced, (p) => p.use), unplacedStreets: Object.entries(tally(unplaced, (p) => p.street)).sort((a, b) => b[1] - a[1]).slice(0, 12) },
    sides: { withRows: bySide.size, drawn: sideOut.size, skipped: skipped.length, skippedWhy: tally(skipped, (s) => s.why), skippedExamples: skipped.slice(0, 12),
      byUse: counts, paidByColour: byColour },
    out: { blocks: out.length, sides, bothSides: out.filter((x) => x.d.length === 2).length, noStreetName: noName },
    rates: Object.fromEntries(Object.entries(paid).map(([k, v]) => [k, `${Array.isArray(v.rate) ? v.rate.join(' to ') : v.rate} an hour (the first hour, the dearest), ${v.max / 60} h at most`])),
    holidays: { count: Object.keys(holidays).length, alsaceMoselle: ['Vendredi saint', 'Saint-Étienne'] },
    christmasMarket: { dates: `${MARKET.from} to ${MARKET.to}`, sides: counts.market, source: PAGES.market,
      note: counts.market ? 'built during the market: every Grande-Île side reads no parking each day through its last day (dates.market), its own rule back at the first build after' : 'built after the market: the Grande-Île has its own rules' },
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify(seg));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  log(`${out.length} blocks, ${sides} sides (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), ${pieces.length - unplaced.length} of ${pieces.length} pieces placed,`,
    `segments.json ${(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
