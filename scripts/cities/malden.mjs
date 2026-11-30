#!/usr/bin/env node
// Malden, MA for CURB (built 2026-11-30 as a preview; the spec is docs/multi-city/city-build.md, the research page
// docs/multi-city/malden.md). Builds data/malden/ from:
//
//   1. The City's Traffic Regulations, Schedule A "Street Sweeping" (the Traffic Commission's schedules workbook, linked
//      from the Parking Department's Rules and Regulations page; the regulations are "with updates through 09/01/2026"):
//      595 rows of street (some with a stretch), the side and day ("ODD SIDE - 1st Monday of Month; EVEN SIDE - 3rd
//      Monday of Month") and the hours ("7:30 A.M.- NOON", "5:00-7:30 A.M."). Section 5.1(p) makes them no parking;
//      the fine schedule gives $25 (B20).
//   2. MassGIS Roads and MassGIS Master Address Points: block lines, and which side holds the odd house numbers.
//
// Checked against (never used to build): the City's street sweeping page (cityofmalden.org/262, the same lists by group),
// the City's 2022 street sweeping map (ArcGIS, "Street Sweeping", 765 whole-street lines with CleanOn) and the City's
// reminder tool (ReCollect, per address and side) at a few addresses.
//
// The rule: on neighborhood streets the odd side is swept on the 1st or 2nd of its weekday and the even side on the 3rd
// or 4th, 7:30 AM to noon; commercial streets 5 to 7:30 AM daily or weekly. May 1 through November 1. $25.
//
// Run: node scripts/cities/malden.mjs [--refresh] [--spot-check]   (Node 18+; downloads in private/cache/malden/)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROADS, POINTS, POINT_FIELDS, MASSGIS_LICENSE, streetKey, baseName, nice, nodeId, streetNet, stretchBlocks, blockRows, boundsOf, arcgisLayer, cachedText,
  htmlText, xy, flip, distTo, datesOf, monthsMask, sideOfPoint } from './revere.mjs';

export const SCHEDULES = 'https://www.cityofmalden.org/DocumentCenter/View/12034/Traffic-Regulations-All-Schedules';
export const REGULATIONS = 'https://www.cityofmalden.org/DocumentCenter/View/9411/TRAFFIC-REGULATIONS';
export const RULES_PAGE = 'https://www.cityofmalden.org/1148/Rules-and-Regulations';
export const SWEEPING_PAGE = 'https://www.cityofmalden.org/262/Street-Sweeping';
export const MAP_LAYER = 'https://services2.arcgis.com/MtnqIKHuMcAgIo2K/arcgis/rest/services/Street_Sweeping/FeatureServer/33';
export const RECOLLECT = 'https://api.recollect.net/api';
export const TOWNS = 'https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/Census2020_Towns/FeatureServer/2';   // MassGIS, Census 2020 towns

export const MONTHS = monthsMask(5, 10);   // May to October (1008); November 1 is added as a listed date (seasonEnd)
export const TOW = 2;

// ---------- the workbook (an .xlsx is a zip of XML files) -------------------------------------------------------------

// The files of a zip archive: { name: Buffer }
export function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28),
      xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const lh = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const data = buf.subarray(lh, lh + csize);
    out[name] = method === 0 ? data : method === 8 ? zlib.inflateRawSync(data) : null;
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
const xmlText = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// One sheet of an .xlsx as rows of trimmed strings, by its tab name.
export function xlsxSheet(buf, tab) {
  const z = unzip(buf), s = (n) => (z[n] ? z[n].toString('utf8') : '');
  const shared = [...s('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join(''));
  const sheets = [...s('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g)].map((m) => ({ name: xmlText(m[1]), rid: m[2] }));
  const rels = Object.fromEntries([...s('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*Id="([^"]*)"[^>]*Target="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const sh = sheets.find((x) => x.name === tab);
  if (!sh) throw new Error(`no sheet "${tab}" (sheets: ${sheets.map((x) => x.name).join(', ')})`);
  const xml = s('xl/' + rels[sh.rid].replace(/^\/?xl\//, ''));
  const rows = [];
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = [...c[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1, attrs = c[2], body = c[3] || '';
      const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
      let val = '';
      if (/t="s"/.test(attrs)) val = shared[+v] ?? '';
      else if (/t="inlineStr"/.test(attrs)) val = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join('');
      else if (v != null) val = xmlText(v);
      row[col] = val.replace(/\s+/g, ' ').trim();
    }
    const clean = Array.from(row, (x) => x || '');
    while (clean.length && !clean[clean.length - 1]) clean.pop();
    if (clean.length) rows.push(clean);
  }
  return rows;
}

// ---------- Schedule A ------------------------------------------------------------------------------------------------

const DOW = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6, FIRDAY: 5 };
const NTH = { '1ST': 1, '2ND': 2, '3RD': 3, '4TH': 4 };
// "7:30 A.M.- NOON" → ["7:30", 12]; "5:00-7:30 A.M." → [5, "7:30"]
export function parseHours(s) {
  const t = String(s || '').toUpperCase().replace(/\s+/g, '');
  const m = /^(\d{1,2})(?::(\d\d))?(A\.?M\.?|P\.?M\.?)?-(\d{1,2}|NOON)(?::(\d\d))?(A\.?M\.?|P\.?M\.?)?$/.exec(t);
  if (!m) return null;
  const h = (hh, mm, ap) => { const v = (+hh % 12) + (/^P/.test(ap || '') ? 12 : 0); return mm && +mm ? `${v}:${mm}` : v; };
  const to = m[4] === 'NOON' ? 12 : h(m[4], m[5], m[6]);
  return [h(m[1], m[2], m[3] || m[6]), to];
}
// The street column: "ADAMS STREET (FELLSWAY TO HIGHLAND)" → { name, stretches: [[from, to]], raw }. Two stretches can
// share a row ("HOLDEN ST. TO BROADWAY & WESCOTT TO BEACH ST."); a closing parenthesis may be missing.
export function parseStreet(s) {
  const m = /^(.*?)\s*(?:\((.*?)\)?)?\s*$/.exec(String(s || '').trim());
  const stretches = m[2] ? m[2].split(/\s+&\s+/).map((x) => x.split(/\s*\bTO\b\s*/i).map((y) => y.trim().replace(/\.$/, ''))) : [];
  for (const st of stretches) if (st.length !== 2 || !st[0] || !st[1]) throw new Error(`Malden: stretch not understood: "${s}"`);
  return { name: m[1].trim(), stretches, raw: s };
}
// "ODD SIDE- 1st Monday of Month; EVEN SIDE- 3rd Monday of Month" + hours → [{ side, dow, weeks, hours }]
export function parseProhibited(text, hoursText) {
  const hours = parseHours(hoursText);
  const out = [];
  for (const part0 of String(text || '').split(/;/)) {
    const part = part0.trim();
    if (!part) continue;
    const up = part.toUpperCase();
    const side = /^ODD\s*SIDE/.test(up) ? 'odd' : /^EVEN\s*SIDE/.test(up) ? 'even' : 'both';
    const own = /(\d{1,2}(?::\d\d)?\s*A\.?M\.?\s*-\s*(?:NOON|\d{1,2}(?::\d\d)?\s*[AP]\.?M\.?))/.exec(up);
    const h = own ? parseHours(own[1]) : hours;
    if (!h) return null;
    let m = /\b(1ST|2ND|3RD|4TH)\s+(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|FIRDAY|SATURDAY)\b/.exec(up);
    if (m) { out.push({ side, dow: DOW[m[2]], weeks: 1 << (NTH[m[1]] - 1), hours: h }); continue; }
    m = /\b(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY)\s*-\s*(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY)\b/.exec(up);
    if (m && /EVERY WEEK/.test(up)) { for (let d = DOW[m[1]]; d <= DOW[m[2]]; d++) out.push({ side, dow: d, weeks: 31, hours: h, daily: true }); continue; }
    m = /\b(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY)\b/.exec(up);
    if (m && /EVERY WEEK/.test(up)) { out.push({ side, dow: DOW[m[1]], weeks: 31, hours: h }); continue; }
    return null;
  }
  return out.length ? out : null;
}
// The rule for one side, with the season; the daily commercial sweeps (Monday to Friday) are towable (the City's page,
// under them: "All violators subject to fines and/or towing"), the others are a ticket.
export function ruleOf(r) {
  return [r.dow, r.hours[0], r.hours[1], r.weeks, MONTHS, r.daily ? TOW : 0];
}
// November 1 (the season's last day) as a listed date, for the rules whose weekday and week it is.
export function seasonEnd(rule, years = [2026, 2027]) {
  const out = [];
  for (const y of years) {
    const d = new Date(Date.UTC(y, 10, 1)).getUTCDay();
    if (rule[0] === d && (rule[3] & 1)) out.push(`${y}-11-01`);
  }
  return out.length ? [-1, rule[1], rule[2], 0, 0, rule[5], out] : null;
}

// Schedule A's spellings → MassGIS's.
export const ALIAS = { 'BELLROCK ST': 'BELL ROCK ST', 'ERICSON ST': 'ERICKSON ST', 'GLENROCK AVE': 'GLEN ROCK AVE', 'GLENROCK CIR': 'GLEN ROCK CIR',
  'GLENROCK RD': 'GLEN ROCK RD', 'NANAPASHMENT AVE': 'NANAPASHAMET AVE', 'STANDTON ST': 'STANTON ST', 'SUMMITT ST': 'SUMMIT ST',
  'ELLIOT STREETA': 'ELLIOTT ST', 'CRESCENT LANE @ LEBANON': 'CRESCENT LN', 'RT 60': 'ROUTE 60', 'MAPLEWOOD': 'MAPLEWOOD ST', 'OLIVE AVENUE EXT': 'OLIVE AVE' };
// Cross street words → MassGIS's: "MT. AVE." is Mountain Ave, Government Center is 215 Pleasant St.
export const CROSS = { 'MOUNT AVE': 'MOUNTAIN AVE', 'MOUNT VERNON': 'MOUNT VERNON ST', LEBAN0N: 'LEBANON ST', 'RT 60': 'ROUTE 60', 'GOVERNMENT CENTER': '#215' };

async function main() {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url));
  const OUT = ROOT + 'data/malden/', CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/malden/';
  const REFRESH = process.argv.includes('--refresh'), SPOT = process.argv.includes('--spot-check');
  const log = (...a) => console.error('[malden]', ...a);
  const UA = { 'User-Agent': 'curb-malden-build (+https://curb.guide)' };
  fs.mkdirSync(CACHE, { recursive: true });

  // 1. inputs
  const xf = CACHE + 'traffic-schedules.xlsx';
  if (REFRESH || !fs.existsSync(xf)) {
    log('fetching the Traffic Regulations schedules…');
    const r = await fetch(SCHEDULES, { headers: UA });
    if (!r.ok) throw new Error(`${SCHEDULES}: HTTP ${r.status}`);
    fs.writeFileSync(xf, Buffer.from(await r.arrayBuffer()));
  }
  const sheet = xlsxSheet(fs.readFileSync(xf), 'A- Street Sweeping');
  if (sheet[0].join('|') !== 'STREET|PARKING PROHIBITED|HOURS' || sheet.length < 500) throw new Error(`Malden Schedule A changed shape (${sheet.length} rows, header ${sheet[0].join('|')})`);
  const rowsA = sheet.slice(1).filter((r) => r[0]);
  const pageHtml = await cachedText(SWEEPING_PAGE, CACHE + 'street-sweeping.html', { refresh: REFRESH, ua: UA, log });
  const pageText = htmlText(pageHtml).join(' ');
  if (!/May 1st through November 1st/i.test(pageText)) throw new Error('Malden: the sweeping page no longer says "May 1st through November 1st" (season changed?)');
  const mapLines = await arcgisLayer({ base: MAP_LAYER, file: CACHE + 'map-2022.json', fields: 'OBJECTID,ST_NAME,CleanOn,Note', refresh: REFRESH, log, ua: UA });
  const roads = await arcgisLayer({ base: ROADS, where: "MUNI_L='MALDEN' OR MUNI_R='MALDEN'", file: CACHE + 'massgis-roads.json', refresh: REFRESH, log, ua: UA });
  const points = await arcgisLayer({ base: POINTS, where: "GEOGRAPHIC_TOWN='MALDEN'", fields: POINT_FIELDS, file: CACHE + 'massgis-address-points.json', refresh: REFRESH, log, ua: UA });
  log(`${rowsA.length} Schedule A rows, ${mapLines.length} lines on the 2022 map, ${roads.length} MassGIS road segments, ${points.length} address points`);

  const net = streetNet(roads, points, 'MALDEN', { alias: ALIAS });
  // a "#215" end: the street's graph node nearest that address point
  const numberNode = (key, n) => {
    const pt = (net.ptsByStreet.get(key) || []).find((p) => p.n === n);
    if (!pt) return [];
    let best = null;
    for (const node of net.adjacency(key).keys()) { const [x1, y1] = xy(net.nodeAt.get(node)), [x2, y2] = xy(pt.pt), d = Math.hypot(x2 - x1, y2 - y1); if (!best || d < best.d) best = { node, d }; }
    return best ? [best.node] : [];
  };

  // the same streets beyond the town line (Medford, Melrose…), for stretches that end at "MEDFORD LINE"
  const lineNames = new Set();
  for (const r of rowsA) if (/\bLINE\b/i.test(r[0])) { const k0 = streetKey(parseStreet(r[0]).name, ALIAS), k = net.byStreet.has(k0) ? k0 : net.resolve(k0); for (const s of net.byStreet.get(k) || []) lineNames.add(s.p.ST_NAME_STD); }
  const NEXT = ['MEDFORD', 'MELROSE', 'EVERETT', 'REVERE', 'SAUGUS', 'STONEHAM'].map((t) => `'${t}'`).join(',');
  const beyond = lineNames.size ? await arcgisLayer({ base: ROADS, file: CACHE + 'massgis-roads-beyond.json', refresh: REFRESH, log, ua: UA, fields: 'OBJECTID,ST_NAME_STD,MUNI_L,MUNI_R',
    where: `ST_NAME_STD IN (${[...lineNames].sort().map((n) => `'${n.replace(/'/g, "''")}'`).join(',')}) AND (MUNI_L IN (${NEXT}) OR MUNI_R IN (${NEXT})) AND MUNI_L <> 'MALDEN' AND MUNI_R <> 'MALDEN'` }) : [];
  const lineNodes = new Set(beyond.flatMap((f) => { const c = f.geometry && f.geometry.paths && f.geometry.paths[0]; return c ? [nodeId(c[0]), nodeId(c[c.length - 1])] : []; }));
  // and, where the street changes name across the line (Devir St), its ends within 90 m of the town's boundary (Census lines, drawn loosely)
  const town = await arcgisLayer({ base: TOWNS, where: "TOWN20='MALDEN'", fields: 'OBJECTID,TOWN20', file: CACHE + 'town-boundary.json', refresh: REFRESH, log, ua: UA });
  const ring = town[0] && town[0].geometry.rings.reduce((a, r) => (r.length > a.length ? r : a), []);
  if (ring) for (const k of new Set([...lineNames].map((n) => streetKey(n, ALIAS)))) for (const n of net.streetEnds(k)) if (distTo(ring, net.nodeAt.get(n)) <= 90) lineNodes.add(n);

  // 2. Schedule A rows → blocks. Whole streets first, then stretches, which replace whole-street rules on their blocks.
  const parsedRows = [], skipped = [], fixes = [];
  for (const r of rowsA) {
    let st;
    try { st = parseStreet(r[0]); } catch (e) { skipped.push({ row: r.join(' | '), why: e.message }); continue; }
    const rules = parseProhibited(r[1], r[2]);
    if (!rules) { skipped.push({ row: r.join(' | '), why: 'side, day or hours not understood' }); continue; }
    const fix = fixSameWeek(rules);
    if (fix) fixes.push({ street: r[0], scheduleA: r[1], used: fix });
    parsedRows.push({ st, rules, row: r });
  }
  parsedRows.sort((x, y) => (x.st.stretches.length ? 1 : 0) - (y.st.stretches.length ? 1 : 0));
  const blocks = new Map();
  let placed = 0, sidesUnknown = 0, notInMalden = 0;
  for (const { st, rules, row } of parsedRows) {
    const raw = streetKey(st.name, ALIAS), key = net.byStreet.has(raw) ? raw : net.resolve(raw);
    if (!key) { skipped.push({ row: row.join(' | '), why: 'street not in MassGIS roads' }); continue; }
    let target = [];
    if (!st.stretches.length) target = net.byStreet.get(key);
    else {
      let bad = null;
      for (const [from, to] of st.stretches) {
        const ends = (x) => { const k = streetKey(x, CROSS); const c = CROSS[k] || k; return /^#\d+$/.test(c) ? { num: +c.slice(1) } : c; };
        const a = ends(from), b = ends(to);
        let res;
        if (a.num || b.num) {
          const A = a.num ? numberNode(key, a.num) : net.crossNodes(key, a, CROSS), B = b.num ? numberNode(key, b.num) : net.crossNodes(key, b, CROSS);
          const w = A.length && B.length && net.walk(key, A, B);
          res = w ? { path: w.path } : { skip: `"${from}" to "${to}" not found` };
        } else res = stretchBlocks(net, key, a, b, CROSS, lineNodes);
        if (res.skip) { bad = res.skip; break; }
        target.push(...res.path);
      }
      if (bad) { skipped.push({ row: row.join(' | '), why: bad }); continue; }
    }
    if (!target || !target.length) { skipped.push({ row: row.join(' | '), why: 'no blocks' }); continue; }
    placed++;
    placeRules(target, rules, st.stretches.length > 0);
  }
  function placeRules(target, rules, stretch) {
    for (const s of target) {
      const odd = net.oddOf.get(s.id);
      if (!odd && rules.some((r) => r.side !== 'both')) sidesUnknown++;
      if (!blocks.has(s.id)) blocks.set(s.id, { s, sides: new Map() });
      const blk = blocks.get(s.id);
      if (stretch && !blk.stretched) { blk.sides = new Map(); blk.stretched = true; }   // a stretch replaces the whole street's rules
      if (!stretch && blk.stretched) continue;
      for (const r of rules) {
        // a block whose odd side is unknown: both sides get the street's sweeps (the safe reading)
        const sides = r.side === 'both' || !odd ? ['L', 'R'] : [r.side === 'odd' ? odd : flip(odd)];
        for (const side of sides) {
          if (!(side === 'L' ? s.inL : s.inR)) { notInMalden++; continue; }
          if (!blk.sides.has(side)) blk.sides.set(side, []);
          const rule = ruleOf(r);
          blk.sides.get(side).push(rule);
          const end = seasonEnd(rule);
          if (end) blk.sides.get(side).push(end);
        }
      }
    }
  }
  // Streets on the City's page that Schedule A does not name at all (Wyllis Ave, Fermont St…): the page's group, whole
  // street, 7:30 AM to noon (the page's hours for every group)
  const pageGroups = pageLists(pageHtml);
  const namedInA = new Set(parsedRows.map((x) => { const k = streetKey(x.st.name, ALIAS); return net.byStreet.has(k) ? k : net.resolve(k) || k; }));
  const fromPage = [];
  for (const g of pageGroups) for (const name of g.streets) {
    let st;
    try { st = parseStreet(name.toUpperCase()); } catch { continue; }
    const raw = streetKey(st.name, ALIAS), key = net.byStreet.has(raw) ? raw : net.resolve(raw);
    if (!key || namedInA.has(key) || st.stretches.length) continue;
    const rules = [{ side: 'odd', dow: g.dow, weeks: 1 << (g.odd - 1), hours: ['7:30', 12] }, { side: 'even', dow: g.dow, weeks: 1 << (g.even - 1), hours: ['7:30', 12] }];
    placeRules(net.byStreet.get(key), rules, false);
    fromPage.push(name);
    namedInA.add(key);
  }
  const out = blockRows(net, blocks);
  const sideCount = out.reduce((n, b) => n + b.d.length, 0), ruleCount = out.reduce((n, b) => n + b.d.reduce((m, x) => m + x[2].length, 0), 0);
  log(`rows placed ${placed}/${rowsA.length}, ${out.length} blocks, ${sideCount} sides, ${ruleCount} rules; ${skipped.length} rows skipped, ${sidesUnknown} block rows with no odd side`);

  // 3. cross checks: the City's page and its 2022 map, street by street (neighborhood days only)
  const scheduleBy = new Map();
  for (const { st, rules } of parsedRows) {
    const k = rowKey(st);
    const set = scheduleBy.get(k) || new Set();
    for (const r of rules) if (r.weeks !== 31) set.add(`${r.side} ${r.weeks} ${r.dow}`);
    scheduleBy.set(k, set);
  }
  const pageCheck = { streets: 0, agree: 0, differ: [], notInScheduleA: [] };
  for (const g of pageGroups) for (const name of g.streets) {
    let st;
    try { st = parseStreet(name.toUpperCase()); } catch { pageCheck.notInScheduleA.push(name); continue; }
    const have = scheduleBy.get(rowKey(st));
    if (!have) { pageCheck.notInScheduleA.push(name); continue; }
    pageCheck.streets++;
    const want = [`odd ${1 << (g.odd - 1)} ${g.dow}`, `even ${1 << (g.even - 1)} ${g.dow}`];
    if (want.every((w) => have.has(w))) pageCheck.agree++;
    else pageCheck.differ.push({ street: name, page: `odd ${g.odd} / even ${g.even} ${DAYW[g.dow]}`, scheduleA: [...have].map(ruleWords).join(', ') || 'weekly only' });
  }
  const mapCheck = { lines: 0, streets: 0, agree: 0, differ: [], noSchedule: 0 };
  const mapBy = new Map();
  for (const f of mapLines) {
    const a = f.attributes, c = String(a.CleanOn || '');
    const mm = /^Odd (1st|2nd) (\w+) \/ Even (3rd|4th) (\w+)$/i.exec(c.trim());
    mapCheck.lines++;
    if (!mm) { if (/^none$/i.test(c.trim()) || !c) mapCheck.noSchedule++; continue; }
    const day = DOW[mm[2].toUpperCase()];
    const k = streetKey(a.ST_NAME, ALIAS);
    if (!mapBy.has(k)) mapBy.set(k, new Set());
    mapBy.get(k).add(`odd ${1 << (NTH[mm[1].toUpperCase()] - 1)} ${day}`).add(`even ${1 << (NTH[mm[3].toUpperCase()] - 1)} ${day}`);
  }
  for (const [k, want] of mapBy) {
    const have = new Set([...scheduleBy.entries()].filter(([kk]) => kk === k || kk.startsWith(k + ' (')).flatMap(([, v]) => [...v]));
    if (!have.size) continue;
    mapCheck.streets++;
    if ([...want].every((w) => have.has(w))) mapCheck.agree++;
    else mapCheck.differ.push({ street: nice(k), map2022: [...want].map(ruleWords).join(', '), scheduleA: [...have].map(ruleWords).join(', ') });
  }

  // 4. spot check: the City's reminder tool (ReCollect) at a few addresses, by side, cached; --spot-check asks it again
  const spot = await spotCheck({ CACHE, SPOT, UA, net, out });

  // 5. write
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'Traffic Regulations, Schedule A: Street Sweeping (City of Malden Traffic Commission)', url: SCHEDULES, license: 'City of Malden public regulation (no license stated)', fetched: today },
    { name: 'MassGIS Roads (NG911 road centerlines)', url: ROADS.replace(/\/0$/, ''), license: MASSGIS_LICENSE, fetched: today },
    { name: 'MassGIS Master Address Points', url: POINTS.replace(/\/0$/, ''), license: MASSGIS_LICENSE, fetched: today },
  ];
  const holidays = maldenHolidays();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({ _meta: { city: 'malden', time_zone: 'America/New_York', generated: new Date().toISOString(), sources,
    blocks: out.length, sides: sideCount, format: 'b[] = {c: MassGIS road centerline id (RCL_UNQ_ID), s: street, l: cross streets, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; rule = [jsDow, fromH, toH, weeksMask (bit i = week i+1), monthsMask (bit m-1), flags (2 = towable)] or [-1, fromH, toH, 0, 0, flags, [dates]] (November 1, the season\'s last day)' }, b: out }));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({
    id: 'malden', name: 'Malden', region: 'Massachusetts', tz: 'America/New_York',
    center: [42.4265, -71.0660], zoom: 15, bounds: boundsOf(out),
    holidays, holidaysSource: REGULATIONS, holidayRule: 'all',
    fine: '$25', tow: 'sometimes', fineSource: REGULATIONS,
    agency: 'Malden Department of Public Works', scheduleUrl: SWEEPING_PAGE,
    sources,
    words: {
      rule: 'On neighborhood streets the odd side is swept on the 1st or 2nd of its weekday each month and the even side on the 3rd or 4th, 7:30 AM to noon; commercial streets are swept 5 to 7:30 AM, daily or weekly.',
      afterpass: 'May 1 through November 1. $25 ticket; on streets swept daily the car can also be towed. No sweeping on City holidays.',
      dataNotes: "Days, sides and hours come from Schedule A of the City's Traffic Regulations (updated through September 2026), placed on MassGIS street centerlines; MassGIS address points tell which side of each block is odd. Where Schedule A puts both sides of the 2nd and 4th Friday route on the 2nd Friday, the map follows the City's sweeping page, its 2022 map and its reminder tool: the even side on the 4th.",
    },
  }, null, 1));
  const reasons = [...new Set(skipped.map((x) => x.why))].map((why) => ({ why, count: skipped.filter((x) => x.why === why).length, rows: skipped.filter((x) => x.why === why).slice(0, 12).map((x) => x.row) }));
  const kinds = {};
  for (const b of out) for (const [, , rules] of b.d) for (const r of rules) { const k = r[0] === -1 ? 'November 1' : `${r[3] === 31 ? 'weekly' : 'monthly'} ${r[1]}-${r[2]}`; kinds[k] = (kinds[k] || 0) + 1; }
  fs.writeFileSync(OUT + 'report.json', JSON.stringify({
    generated: new Date().toISOString(),
    inputs: { scheduleARows: rowsA.length, map2022Lines: mapLines.length, massgisRoadSegments: roads.length, addressPoints: points.length, uniqueAddressPlaces: net.addressPlaces },
    output: { rowsPlaced: placed, rowsSkipped: skipped.length, blocks: out.length, sides: sideCount, rules: ruleCount, rulesByKind: kinds, blockRowsWithNoOddSide: sidesUnknown,
      sidesOutsideMalden: notInMalden, sizeBytes: fs.statSync(OUT + 'segments.json').size },
    skipped: reasons,
    season: 'May 1 through November 1 (the City\'s page: "Malden\'s street sweeping program runs from May 1st through November 1st"): months May to October (mask 1008), plus November 1 as a listed date on the rules whose weekday and week it is (Monday November 1, 2027).',
    sides: { rule: 'Schedule A names the side of every neighborhood row ("ODD SIDE- 1st Monday of Month; EVEN SIDE- 3rd Monday of Month"). Rows with no side ("BOTH SIDES", or none named) cover both sides.',
      sameWeekFixes: { what: 'Schedule A rows that put both sides on the same day ("ODD SIDE - 2nd Friday of Month; EVEN SIDE - 2nd Friday of Month"): the even side is moved two weeks later, as the City\'s page lists the route ("Even side of streets listed swept on 4th Friday of month"), its 2022 map has it, and its reminder tool shows it at Como St and Lake St.', count: fixes.length, rows: fixes },
      oddSide: { ...net.oddCheck, method: 'Address points of the same street within 45 m of a block, by side: odd decided when at least 2 points and 3 to 1 agree; else MassGIS PARITY_L/PARITY_R; else the next block of the same street. A block whose odd side is still unknown gets both sides\' sweeps on both sides.' } },
    stretches: 'Stretches ("ADAMS STREET (FELLSWAY TO HIGHLAND)") walk MassGIS Roads between the two cross streets (a corner drawn up to 35 m off the cross street counts, and a walk may cross a 150 m break in its street). "MEDFORD LINE" and "MELROSE LINE" walk to where the street leaves town (the same street\'s segments in the next town, else an end within 90 m of the Census town boundary); "DEAD END", "END" and "CUL-DE-SAC" to the nearest dead end that is not a town line; "GOVERNMENT CENTER" is 215 Pleasant St; "#142" is the street\'s corner nearest that house. A stretch replaces the whole street\'s rules on its blocks.',
    tow: 'The Traffic Regulations list street cleaning at $25 (B20, Sec. 5.1(p)) and no sweeping tow zones (Schedule B). The City\'s page, under the commercial daily sweeps: "All violators subject to fines and/or towing". So the daily (Monday to Friday) 5 to 7:30 AM rules are towable (flag 2); the weekly commercial and the neighborhood rules are not (a ticket).',
    holidays: { rule: 'all', source: REGULATIONS, note: 'The Traffic Regulations\' holidays (Section 1.1 G: New Year\'s Day, Martin Luther King Jr. Day, Presidents\' Day, Patriots\' Day, Memorial Day, Independence Day (July 4), Labor Day, Columbus Day, Veterans\' Day, Thanksgiving, Christmas). The definition is written for resident parking and meters; the City\'s reminder tool drops the sweeps on Memorial Day and Columbus Day 2026 at the addresses checked, and keeps those on Juneteenth and Friday July 3, which are not on the list. Labor Day 2026: the tool shows a sweep that day on one street (a 2nd Monday street, on the 1st Monday), so unsure.' },
    fromThePageOnly: { what: "Streets the City's sweeping page lists that Schedule A does not name: placed whole, with the page's group and hours.", streets: fromPage },
    pageCheck: { what: "The City's sweeping page lists the neighborhood streets by group (\"1st & 3rd Monday Sweeping\": odd 1st, even 3rd): the same side and weeks in Schedule A? notInScheduleA: page entries with no Schedule A row of the same name and stretch (another spelling, another stretch, or not in Schedule A).", ...pageCheck },
    mapCheck: { what: "The City's 2022 street sweeping map (CleanOn, whole streets): the same odd and even weeks in Schedule A (any stretch of the street)?", ...mapCheck },
    spotCheck: spot,
    ticketCheck: 'none: Malden publishes no parking tickets.',
  }, null, 1));
  log(`wrote data/malden/segments.json (${Math.round(fs.statSync(OUT + 'segments.json').size / 1024)} KB), city.json, report.json`);
}
const DAYW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ruleWords = (k) => { const [side, w, d] = k.split(' '); return `${side} ${[1, 2, 3, 4, 5].filter((i) => +w & (1 << (i - 1))).join('&')} ${DAYW[+d]}`; };

// A row's street and stretch as one key, its ends by name alone ("SALEM TO EASTERN AVENUE" = "Salem to Eastern Ave")
export const rowKey = (st) => streetKey(st.name, ALIAS) + (st.stretches.length ? ' (' + st.stretches.map((x) => x.map((e) => baseName(streetKey(e, CROSS))).join(' TO ')).join(' & ') + ')' : '');

// Schedule A rows that put both sides on the same week ("ODD SIDE - 2nd Friday of Month; EVEN SIDE - 2nd Friday of
// Month", 40 streets of the 2nd and 4th Friday route): the even side goes two weeks after the odd side, as the City's
// page, its 2022 map and its reminder tool all say (Como St and Lake St: even side on the 4th Friday).
export function fixSameWeek(rules) {
  const odd = rules.filter((r) => r.side === 'odd' && r.weeks !== 31), even = rules.filter((r) => r.side === 'even' && r.weeks !== 31);
  if (odd.length !== 1 || even.length !== 1 || odd[0].weeks !== even[0].weeks || odd[0].dow !== even[0].dow || odd[0].weeks > 2) return null;
  even[0].weeks = odd[0].weeks << 2;
  return `even side moved to the ${odd[0].weeks === 1 ? '3rd' : '4th'} ${DAYW[even[0].dow]}`;
}

// The City's holidays (Traffic Regulations 1.1 G), 2026 and 2027: the date itself, as the regulations name them.
export function maldenHolidays() {
  const nth = (y, m, dow, n) => { const f = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return `${y}-${String(m).padStart(2, '0')}-${String(1 + ((dow - f + 7) % 7) + 7 * (n - 1)).padStart(2, '0')}`; };
  const last = (y, m, dow) => { const d = new Date(Date.UTC(y, m, 0)); const back = (d.getUTCDay() - dow + 7) % 7; return `${y}-${String(m).padStart(2, '0')}-${String(d.getUTCDate() - back).padStart(2, '0')}`; };
  const out = {};
  for (const y of [2026, 2027]) {
    Object.assign(out, { [`${y}-01-01`]: "New Year's Day", [nth(y, 1, 1, 3)]: 'Martin Luther King Jr. Day', [nth(y, 2, 1, 3)]: "Presidents' Day",
      [nth(y, 4, 1, 3)]: "Patriots' Day", [last(y, 5, 1)]: 'Memorial Day', [`${y}-07-04`]: 'Independence Day', [nth(y, 9, 1, 1)]: 'Labor Day',
      [nth(y, 10, 1, 2)]: 'Columbus Day', [`${y}-11-11`]: "Veterans' Day", [nth(y, 11, 4, 4)]: 'Thanksgiving', [`${y}-12-25`]: 'Christmas Day' });
  }
  return Object.fromEntries(Object.entries(out).sort());
}

// The City's page: its tables of street lists, one column per group ("1st & 3rd Monday Sweeping"). Monthly groups only.
export function pageLists(html) {
  const out = [];
  for (const td of String(html).matchAll(/<td[^>]*data-th="([^"]*)"[^>]*>([\s\S]*?)<\/td>/g)) {
    const head = htmlText(td[1]).join(' ');
    const m = /^(1st|2nd) & (3rd|4th) (\w+) Sweeping$/i.exec(head);
    if (!m) continue;
    const names = htmlText(td[2].replace(/<(div|br|p)\b[^>]*>/gi, '\n')).filter((x) => !/swept on|sweeping occurs/i.test(x));
    if (!names.length) continue;
    let g = out.find((x) => x.head === head);
    if (!g) out.push(g = { head, odd: +m[1][0], even: +m[2][0], dow: DOW[m[3].toUpperCase()], streets: [] });
    g.streets.push(...names);
  }
  return out;
}

// The City's reminder tool at a few addresses (one per street): its odd and even side dates against the map's for that
// block, May to November 2026.
export const SPOT_ADDRESSES = ['16 Alpine St', '12 Albion St', '10 Acorn St', '20 Bartlett St', '15 Barnes Ave', '22 Appleton St', '20 Como St', '15 Lake St'];
async function spotCheck({ CACHE, SPOT, UA, net, out }) {
  const dir = CACHE + 'recollect/';
  fs.mkdirSync(dir, { recursive: true });
  const results = [];
  for (const addr of SPOT_ADDRESSES) {
    const file = dir + addr.replace(/\W+/g, '-') + '.json';
    let ev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
    if (!ev && SPOT) {
      const sug = await (await fetch(`${RECOLLECT}/areas/Malden/services/sweeping/address-suggest?q=${encodeURIComponent(addr)}&locale=en-US`, { headers: UA })).json();
      await new Promise((r) => setTimeout(r, 2000));
      const hit = sug.find((x) => x.area_name === 'Malden');
      if (hit) {
        const e = await (await fetch(`${RECOLLECT}/places/${hit.place_id}/services/${hit.service_id}/events?nomerge=1&hide=reminder_only&after=2026-04-01&before=2026-12-31&locale=en-US`, { headers: UA })).json();
        fs.writeFileSync(file, JSON.stringify({ events: e.events.map((x) => ({ day: x.day, flags: x.flags.map((f) => f.name) })) }));
        ev = JSON.parse(fs.readFileSync(file, 'utf8'));
        await new Promise((r) => setTimeout(r, 2000));
      } else { fs.writeFileSync(file, JSON.stringify({ events: null })); ev = { events: null }; }
    }
    if (!ev) { results.push({ address: addr.replace(/^\d+ /, ''), result: 'not asked (run with --spot-check)' }); continue; }
    if (!ev.events) { results.push({ address: addr.replace(/^\d+ /, ''), result: 'the tool found no such address' }); continue; }
    const tool = { odd: [], even: [] };
    for (const e of ev.events) for (const f of e.flags) { if (/odd/i.test(f)) tool.odd.push(e.day); if (/even/i.test(f)) tool.even.push(e.day); }
    const [num, ...st] = addr.split(' '), key = streetKey(st.join(' '), ALIAS);
    const pt = (net.ptsByStreet.get(key) || []).find((p) => p.n === +num);
    let blk = null;
    if (pt) for (const b of out) { if (streetKey(b.s) !== key) continue; const d = distTo(b.g, pt.pt); if (d < 60 && (!blk || d < blk.d)) blk = { b, d }; }
    if (!blk) { results.push({ address: addr.replace(/^\d+ /, ''), result: 'no block on the map' }); continue; }
    const oddSide = blk.b.o, sideOf = (s) => (blk.b.d.find((x) => x[0] === s) || [, , []])[2];
    const mapOdd = oddSide ? datesOf(sideOf(oddSide), '2026-04-01', '2026-12-30') : null, mapEven = oddSide ? datesOf(sideOf(flip(oddSide)), '2026-04-01', '2026-12-30') : null;
    const hol = maldenHolidays(), drop = (l) => l.filter((d) => !hol[d]);
    const same = (a, b) => a && a.length === b.length && a.every((d, i) => d === b[i]);
    // the address's own side, from its point: odd numbers should sit on the block's odd side
    const own = sideOfPoint(blk.b.g, pt.pt).side;
    results.push({ address: addr.replace(/^\d+ /, ''), block: blk.b.c, addressOnOddSide: (+num % 2 === 1) === (own === oddSide),
      oddAgree: same(drop(mapOdd || []), tool.odd.sort()), evenAgree: same(drop(mapEven || []), tool.even.sort()),
      tool: { odd: tool.odd.length, even: tool.even.length }, map: { odd: mapOdd ? drop(mapOdd).length : null, even: mapEven ? drop(mapEven).length : null },
      onlyTool: [...tool.odd.filter((d) => !(mapOdd || []).includes(d)), ...tool.even.filter((d) => !(mapEven || []).includes(d))],
      onlyMap: [...drop(mapOdd || []).filter((d) => !tool.odd.includes(d)), ...drop(mapEven || []).filter((d) => !tool.even.includes(d))] });
  }
  return { what: "The City's reminder tool (ReCollect, the sign-up on the sweeping page) at a few addresses, by side, April to December 2026, against the map's dates for that block (City holidays left out). Answers cached, asked again only with --spot-check. House numbers left out.", results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
