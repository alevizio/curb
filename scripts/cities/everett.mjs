#!/usr/bin/env node
// Everett, MA for CURB (built 2026-11-30 as a preview; the spec is docs/multi-city/city-build.md, the research page
// docs/multi-city/everett.md). Builds data/everett/ from:
//
//   1. The City's street sweeping schedule, a public Google Sheet linked from the City's Street Sweeping page
//      (cityofeverett.com/resident-services/parking/street-sweeping/), read through its CSV export: 299 streets (some
//      with a stretch) in five weekday columns, under "odd side of the street: 1st and 3rd week of the month / even side
//      of the street: 2nd and 4th week of the month". No hours.
//   2. The City's ordinance, Revised General Ordinances 18-131(n): "On other streets throughout the City, parking shall
//      be prohibited from 8:00 A.M. to 12:00 P.M. on the side of the street scheduled and posted"; on seven main streets
//      (Broadway, Main St, Elm St, Ferry St, Chelsea St entire; School St from Norwood to Corey; Norwood St from Liberty
//      to Broadway) "from April 1 through November 30, between the hours of 4:00 A.M. and 7:00 A.M."; violators "pay
//      twenty-five dollars ($25.00) and will be towed". Read on ecode360 (which blocks scripts), so it is written here.
//   3. MassGIS Roads and MassGIS Master Address Points: block lines, and which side holds the odd house numbers.
//
// Season April 1 through November 30 (the City's page). No City page names holidays without sweeping.
//
// Run: node scripts/cities/everett.mjs [--refresh]   (Node 18+; downloads in private/cache/everett/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROADS, POINTS, POINT_FIELDS, MASSGIS_LICENSE, streetKey, nice, streetNet, stretchBlocks, blockRows, boundsOf, arcgisLayer, cachedText,
  htmlText, flip, monthsMask } from './revere.mjs';

export const SHEET_ID = '1pzWMCQe76RaSlMu3ibVlERNN7N2wgY7zNmSdO6rR2ss';
export const SHEET = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=0`;
export const SHEET_CSV = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=0`;
export const SWEEPING_PAGE = 'https://cityofeverett.com/resident-services/parking/street-sweeping/';
export const NEWS_2026 = 'https://cityofeverett.com/street-sweeping/';
export const ORDINANCE = 'https://ecode360.com/39554819';      // Revised General Ordinances 18-131 (n), read 2026-11-30

export const MONTHS = monthsMask(4, 11), TOW = 2;           // April 1 through November 30 (2040); towed
export const HOURS = [8, 12];                               // 18-131(n)(2)
export const ODD_WEEKS = 5, EVEN_WEEKS = 10;                // 1st and 3rd; 2nd and 4th
// 18-131(n)(1): the main streets, 4 to 7 AM. The ordinance names no days, so every day (flagged in the report).
export const MAIN_STREETS = [['BROADWAY'], ['MAIN ST'], ['ELM ST'], ['FERRY ST'], ['CHELSEA ST'], ['SCHOOL ST', 'NORWOOD', 'COREY'], ['NORWOOD ST', 'LIBERTY', 'BROADWAY']];
export const MAIN_HOURS = [4, 7];

// The sheet's spellings → MassGIS's.
export const ALIAS = { 'ALBERT PK': 'ALBERT PARK', 'BELMONT PK': 'BELMONT PARK', 'THURMAN PK': 'THURMAN PARK', 'BELLVIEW AVE': 'BELLE VIEW AVE',
  'BELLROCK ST': 'BELL ROCK ST', 'HAWTHORNE ST': 'HAWTHORN ST', 'KK TER': 'K K TER', 'LAURAL ST': 'LAUREL ST', 'IRVING AT': 'IRVING ST',
  'KENNILWORTH ST': 'KENILWORTH ST', 'PARKVIEW RD': 'PARK VIEW RD', 'NIELSON ST': 'NEILSON AVE', 'VAUGHN ST': 'VAUGHAN ST', 'SPAULDING ST': 'SPALDING ST' };
// Cross street words → MassGIS's.
export const CROSS = { 'RT 16': 'ROUTE 16', SPAULDING: 'SPALDING ST', BELLROCK: 'BELL ROCK ST', CEMETARY: 'END', CEMETERY: 'END' };

const DOW = { MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5 };
// A CSV text → rows of cells (quoted cells may hold commas and line breaks)
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
// The sheet → [{ name, stretch: [from, to] | null, dow, raw }]. Fails when the sheet changes shape or rule.
export function parseSheet(text) {
  const rows = parseCsv(text);
  const note = (rows[0] && rows[0][0] || '').replace(/\s+/g, ' ').toLowerCase();
  if (!/odd side of the street: 1st and 3rd week of the month/.test(note) || !/even side of the street ?: 2nd and 4th week of the month/.test(note))
    throw new Error(`Everett sheet: its rule line changed: "${rows[0] && rows[0][0]}"`);
  const head = (rows[1] || []).map((h) => h.trim().toUpperCase());
  const days = head.map((h) => { const m = /^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY) STREET CLEANING$/.exec(h); return m ? DOW[m[1]] : null; });
  if (days.filter((d) => d != null).length !== 5) throw new Error(`Everett sheet: its day columns changed: ${head.join(' | ')}`);
  const out = [];
  for (const r of rows.slice(2)) r.forEach((v, i) => {
    const t = String(v || '').trim();
    if (!t || days[i] == null) return;
    const m = /^(.*?)\s*(?:\((.*?)\)?)?$/.exec(t);
    const st = m[2] ? m[2].split(/\s+\bTO\b\s+/i).map((x) => x.trim()) : null;
    out.push({ name: m[1].trim(), stretch: st && st.length === 2 ? st : null, badStretch: st && st.length !== 2 ? m[2] : null, dow: days[i], raw: t });
  });
  return out;
}
// One sheet entry → its two side rules
export const entryRules = (dow) => [['odd', [dow, HOURS[0], HOURS[1], ODD_WEEKS, MONTHS, TOW]], ['even', [dow, HOURS[0], HOURS[1], EVEN_WEEKS, MONTHS, TOW]]];
export const mainRules = () => [0, 1, 2, 3, 4, 5, 6].map((d) => [d, MAIN_HOURS[0], MAIN_HOURS[1], 31, MONTHS, TOW]);

async function main() {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url));
  const OUT = ROOT + 'data/everett/', CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/everett/';
  const REFRESH = process.argv.includes('--refresh');
  const log = (...a) => console.error('[everett]', ...a);
  const UA = { 'User-Agent': 'curb-everett-build (+https://curb.guide)' };
  fs.mkdirSync(CACHE, { recursive: true });

  // 1. inputs (the sheet must be public: a sign-in page instead of CSV stops the build)
  const csv = await cachedText(SHEET_CSV, CACHE + 'sheet.csv', { refresh: REFRESH, ua: UA, log });
  if (/<html/i.test(csv.slice(0, 500))) throw new Error('Everett: the sheet did not come back as CSV (it may need a sign-in now)');
  const entries = parseSheet(csv);
  if (entries.length < 250) throw new Error(`Everett sheet: ${entries.length} streets, expected about 299`);
  const page = htmlText(await cachedText(SWEEPING_PAGE, CACHE + 'street-sweeping.html', { refresh: REFRESH, ua: UA, log })).join(' ');
  if (!/APRIL 1ST THROUGH NOVEMBER 30TH/i.test(page)) throw new Error('Everett: the sweeping page no longer says "April 1st through November 30th" (season changed?)');
  if (!page.includes(SHEET_ID)) log('note: the sweeping page text does not carry the sheet id (it is in a link)');
  const roads = await arcgisLayer({ base: ROADS, where: "MUNI_L='EVERETT' OR MUNI_R='EVERETT'", file: CACHE + 'massgis-roads.json', refresh: REFRESH, log, ua: UA });
  const points = await arcgisLayer({ base: POINTS, where: "GEOGRAPHIC_TOWN='EVERETT'", fields: POINT_FIELDS, file: CACHE + 'massgis-address-points.json', refresh: REFRESH, log, ua: UA });
  log(`${entries.length} sheet entries, ${roads.length} MassGIS road segments, ${points.length} address points`);

  const net = streetNet(roads, points, 'EVERETT', { alias: ALIAS });
  const keyOf = (name) => { const raw = streetKey(name, ALIAS); return net.byStreet.has(raw) ? raw : net.resolve(raw); };

  // 2. sheet entries → blocks (whole streets first; a stretch replaces the whole street's rules on its blocks)
  const blocks = new Map(), skipped = [];
  let placed = 0, sidesUnknown = 0, notInEverett = 0, bridged = 0;
  const add = (s, side, rule, { stretch = false, keep = false } = {}) => {
    if (!(side === 'L' ? s.inL : s.inR)) { notInEverett++; return; }
    if (!blocks.has(s.id)) blocks.set(s.id, { s, sides: new Map(), main: new Map() });
    const blk = blocks.get(s.id), m = keep ? blk.main : blk.sides;
    if (!m.has(side)) m.set(side, []);
    m.get(side).push(rule);
  };
  const sorted = [...entries].sort((x, y) => (x.stretch ? 1 : 0) - (y.stretch ? 1 : 0));
  for (const e of sorted) {
    if (e.badStretch) { skipped.push({ entry: e.raw, why: 'stretch not understood' }); continue; }
    const key = keyOf(e.name);
    if (!key) { skipped.push({ entry: e.raw, why: 'street not in MassGIS roads' }); continue; }
    let target;
    if (!e.stretch) target = net.byStreet.get(key);
    else {
      const ends = e.stretch.map((x) => { const k = streetKey(x, CROSS); return CROSS[k] || k; });
      const res = stretchBlocks(net, key, ends[0], ends[1], CROSS);
      if (res.skip) { skipped.push({ entry: e.raw, why: res.skip }); continue; }
      if (res.bridged) bridged++;
      target = res.path;
    }
    placed++;
    for (const s of target) {
      const odd = net.oddOf.get(s.id);
      if (!odd) sidesUnknown++;
      if (e.stretch) { const blk = blocks.get(s.id); if (blk && !blk.stretched) { blk.sides = new Map(); } if (blk) blk.stretched = true; }
      else if (blocks.get(s.id)?.stretched) continue;
      for (const [cls, rule] of entryRules(e.dow)) {
        // a block whose odd side is unknown: both sides get both weeks (the safe reading)
        if (!odd) { add(s, 'L', rule); add(s, 'R', rule); continue; }
        add(s, cls === 'odd' ? odd : flip(odd), rule);
      }
      if (e.stretch) blocks.get(s.id) && (blocks.get(s.id).stretched = true);
    }
  }
  // 3. the main streets' 4 to 7 AM rule, both sides, every day, on top of any sheet rule
  const mainPlaced = [];
  for (const [name, from, to] of MAIN_STREETS) {
    const key = keyOf(name);
    let target = key ? net.byStreet.get(key) : null;
    if (key && from) { const res = stretchBlocks(net, key, from, to, CROSS); target = res.skip ? null : res.path; if (res.skip) skipped.push({ entry: `${name} (${from} to ${to}), main street`, why: res.skip }); }
    if (!target) continue;
    for (const s of target) for (const side of ['L', 'R']) for (const r of mainRules()) add(s, side, r, { keep: true });
    mainPlaced.push({ street: nice(key), stretch: from ? `${nice(from)} to ${nice(to)}` : 'entire', blocks: target.length });
  }
  for (const blk of blocks.values()) for (const [side, rules] of blk.main) { if (!blk.sides.has(side)) blk.sides.set(side, []); blk.sides.get(side).push(...rules); }

  const out = blockRows(net, blocks);
  const sideCount = out.reduce((n, b) => n + b.d.length, 0), ruleCount = out.reduce((n, b) => n + b.d.reduce((m, x) => m + x[2].length, 0), 0);
  log(`entries placed ${placed}/${entries.length}, ${out.length} blocks, ${sideCount} sides, ${ruleCount} rules; ${skipped.length} skipped, ${sidesUnknown} blocks with no odd side`);

  // 4. write
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'Street Sweeping Schedule (City of Everett, Google Sheet linked from the Street Sweeping page)', url: SHEET, license: 'City of Everett public sheet (no license stated)', fetched: today },
    { name: 'Revised General Ordinances 18-131(n), street cleaning (City of Everett, on ecode360)', url: ORDINANCE, license: 'City of Everett ordinance (public law)', fetched: today },
    { name: 'MassGIS Roads (NG911 road centerlines)', url: ROADS.replace(/\/0$/, ''), license: MASSGIS_LICENSE, fetched: today },
    { name: 'MassGIS Master Address Points', url: POINTS.replace(/\/0$/, ''), license: MASSGIS_LICENSE, fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({ _meta: { city: 'everett', time_zone: 'America/New_York', generated: new Date().toISOString(), sources,
    blocks: out.length, sides: sideCount, format: 'b[] = {c: MassGIS road centerline id (RCL_UNQ_ID), s: street, l: cross streets, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; rule = [jsDow, fromH, toH, weeksMask (bit i = week i+1), monthsMask (bit m-1), flags (2 = towable)]' }, b: out }));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({
    id: 'everett', name: 'Everett', region: 'Massachusetts', tz: 'America/New_York',
    center: [42.4084, -71.0537], zoom: 15, bounds: boundsOf(out),
    holidays: {}, holidaysSource: null, holidayRule: 'all',
    fine: '$25', tow: 'yes', fineSource: ORDINANCE,
    agency: 'Everett Department of Public Works', scheduleUrl: SWEEPING_PAGE,
    sources,
    words: {
      rule: 'The odd side is swept on the 1st and 3rd of its weekday each month and the even side on the 2nd and 4th, 8 AM to noon; main streets have no parking 4 to 7 AM for sweeping.',
      afterpass: 'April 1 through November 30. $25 ticket, and the car is towed. The City names no sweeping holidays, so a sweep on a holiday still shows.',
      dataNotes: "Days come from the City's street sweeping sheet, placed on MassGIS street centerlines; MassGIS address points tell which side of each block is odd. Hours and the main streets come from the City's ordinance (18-131), which gives the main streets no days, so they show every day.",
    },
  }, null, 1));
  const reasons = [...new Set(skipped.map((x) => x.why))].map((why) => ({ why, count: skipped.filter((x) => x.why === why).length, entries: skipped.filter((x) => x.why === why).map((x) => x.entry) }));
  const kinds = {};
  for (const b of out) for (const [, , rules] of b.d) for (const r of rules) { const k = `${r[3] === 31 ? 'daily' : r[3] === 5 ? 'odd weeks' : 'even weeks'} ${r[1]}-${r[2]}`; kinds[k] = (kinds[k] || 0) + 1; }
  fs.writeFileSync(OUT + 'report.json', JSON.stringify({
    generated: new Date().toISOString(),
    inputs: { sheetEntries: entries.length, sheetDays: Object.fromEntries(Object.entries(DOW).map(([d, n]) => [d, entries.filter((e) => e.dow === n).length])),
      massgisRoadSegments: roads.length, addressPoints: points.length, uniqueAddressPlaces: net.addressPlaces },
    output: { entriesPlaced: placed, entriesSkipped: skipped.length, blocks: out.length, sides: sideCount, rules: ruleCount, rulesByKind: kinds,
      blocksWithNoOddSideGivenBothWeeksOnBothSides: sidesUnknown, sidesOutsideEverett: notInEverett, stretchesAcrossABreak: bridged, sizeBytes: fs.statSync(OUT + 'segments.json').size },
    skipped: reasons,
    season: 'April 1 through November 30 (months mask 2040): the City\'s page ("STREET SWEEPING SEASON: APRIL 1ST THROUGH NOVEMBER 30TH") and ordinance 18-131(n)(1). The 2026 season began Wednesday, April 1 (the City\'s news of March 12, 2026).',
    sides: { rule: 'The sheet: "odd side of the street: 1st and 3rd week of the month, even side of the street: 2nd and 4th week of the month". Read as the 1st and 3rd (2nd and 4th) time the column\'s weekday falls in the month, as the other cities\' signs say; a 5th weekday has no sweep.',
      oddSide: { ...net.oddCheck, method: 'Address points of the same street within 45 m of a block, by side: odd decided when at least 2 points and 3 to 1 agree; else MassGIS PARITY_L/PARITY_R; else the next block of the same street. A block whose odd side is still unknown gets both weeks on both sides.' } },
    hours: 'Ordinance 18-131(n)(2): 8 AM to noon "on the side of the street scheduled and posted". The sheet has no hours.',
    mainStreets: { what: 'Ordinance 18-131(n)(1): "Parking shall be prohibited from April 1 through November 30, between the hours of 4:00 A.M. and 7:00 A.M. for the purpose of cleaning the roadway on the following main streets". It names no days, so the map shows every day, both sides (the safe reading). Unsure: the posted signs may name days.', placed: mainPlaced },
    tow: 'Ordinance 18-131(n)(3): "Vehicles found in violation pay twenty-five dollars ($25.00) and will be towed at the expense of the owner." The City\'s page: "ticketed and towed".',
    holidays: { rule: 'none', note: 'No City page or ordinance names a holiday without sweeping, and Everett has no reminder tool to check. The map shows sweeps on holidays (the safe reading).' },
    crossCheck: 'none: Everett publishes no parking tickets and no sweeping map. The Tufts student curb inventory (Curb_Data, 2026) marks street cleaning signs without days, so it cannot check the days.',
    ticketCheck: 'none: Everett publishes no parking tickets.',
  }, null, 1));
  log(`wrote data/everett/segments.json (${Math.round(fs.statSync(OUT + 'segments.json').size / 1024)} KB), city.json, report.json`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
