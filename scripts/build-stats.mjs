#!/usr/bin/env node
// Aggregate SF parking-citation history for the /tickets data story.
//   data/stats.json = { yearly, yearlySweep, byViolation, sweepHour, sweepDow,
//                       hoods, topStreets, _meta }
// Neighborhoods: `hoods`, `hoodDetail` and their streets use the analysis_neighborhood the city sets on each
// citation (99.6% of street-cleaning rows), over a rolling 24 months. Until 2 Oct 2026 they came from an
// address -> EAS join that matched ~60% of tickets (Mission ~73k of ~130k); the surge chart still uses that join.
// Server-side SoQL group-bys where possible; the neighborhood breakdown streams 24 months of
// street-cleaning rows by their analysis_neighborhood (only the surge chart joins addresses → EAS).
// Run: npm run build:stats   (Node 18+, no deps; ~6-8 min, mostly the stream)
// Hours: the feed shows every 12 AM ticket at a wrong hour; fixHour (midnight-hour.mjs) puts them back,
// except on days the feed already has right (DataSF said on 15 Oct 2026 they are looking into it).

import { sweepIndex, fixHour } from './midnight-hour.mjs';
import { SourceDown, keepSnapshot } from './source-down.mjs';

const CITES = 'https://data.sf.gov/resource/ab4h-6ztd.json';
const ADDR = 'https://data.sf.gov/resource/3mea-di5p.json';
// Rolling 24 months, from the first of the month, so "last 2 years" on the pages stays literally true.
const SINCE = (() => { const d = new Date(); return `${d.getUTCFullYear() - 2}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01T00:00:00`; })();
const log = (...a) => console.error('[stats]', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function soda(base, params, tries = 4) {
  const u = new URL(base);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'curb-stats-build' }, signal: AbortSignal.timeout(240000) });
      if (r.ok) return await r.json();
      if (r.status === 429 || r.status >= 500) throw new SourceDown(r.status);
      throw new Error(`${r.status} ${await r.text()}`);
    } catch (e) {
      if (i === tries - 1) keepSnapshot(new URL('../data/stats.json', import.meta.url), 'build:stats', e);
      log(`  retry ${i + 1}: ${e.message}`); await sleep(2000 * (i + 1));
    }
  }
}

const SWEEP_WHERE = "violation_desc in('STR CLEAN','ST CLEANIN')";
const YEARS_WHERE = "citation_issued_datetime between '2008-01-01' and '2026-12-31'";

log('yearly totals…');
const yearly = (await soda(CITES, {
  '$select': 'date_extract_y(citation_issued_datetime) as y, count(*) as n, sum(fine_amount) as rev',
  '$where': YEARS_WHERE, '$group': 'y', '$order': 'y',
})).map(r => ({ y: +r.y, n: +r.n, rev: Math.round(+r.rev) }));

log('yearly street-cleaning…');
const yearlySweep = (await soda(CITES, {
  '$select': 'date_extract_y(citation_issued_datetime) as y, count(*) as n, sum(fine_amount) as rev, avg(fine_amount) as avg',
  '$where': `${YEARS_WHERE} AND ${SWEEP_WHERE}`, '$group': 'y', '$order': 'y',
})).map(r => ({ y: +r.y, n: +r.n, rev: Math.round(+r.rev), avg: Math.round(+r.avg * 10) / 10 }));

log('violation breakdown (since 2021)…');
const byViolation = (await soda(CITES, {
  '$select': 'violation_desc as v, count(*) as n, sum(fine_amount) as rev',
  '$where': "citation_issued_datetime >= '2021-01-01'", '$group': 'v', '$order': 'n DESC', '$limit': 14,
})).map(r => ({ v: r.v || 'Other', n: +r.n, rev: Math.round(+r.rev || 0) }));

log('sweep blocks + posted windows (for the 12 AM hour fix)…');
const sweeps = sweepIndex(await soda('https://data.sf.gov/resource/yhqp-riqs.json', {
  '$select': 'cnn,weekday,fromhour,tohour,line', '$limit': 45000,
}));
// DataSF said on 15 Oct 2026 they are looking into the bug. It never leaves a ticket at 00:01 to 00:59 (only
// 00:00 keeps hour 0), so a day that has one comes from a fixed feed, and fixHour leaves that day alone.
sweeps.fixedDays = new Set((await soda(CITES, {
  '$select': 'date_trunc_ymd(citation_issued_datetime) as d', '$group': 'd', '$limit': 50000,
  '$where': `${SWEEP_WHERE} AND citation_issued_datetime >= '2024-01-01' AND `
    + 'date_extract_hh(citation_issued_datetime) = 0 AND date_extract_mm(citation_issued_datetime) > 0',
})).map(r => r.d.slice(0, 10)));
log(`  feed already right on ${sweeps.fixedDays.size} days (their hours stay as they are)`);
// citation_issued_datetime is SF local wall time (no offset): read the fields straight off the string.
const clock = (t) => {
  const m = String(t || '').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
  return m ? { hh: +m[4], mi: +m[5], dow: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay(), day: `${m[1]}-${m[2]}-${m[3]}` } : null;
};

log('sweep hour/dow histograms (since 2024)…');
const hourCount = new Map((await soda(CITES, {
  '$select': 'date_extract_hh(citation_issued_datetime) as h, count(*) as n',
  '$where': `${SWEEP_WHERE} AND citation_issued_datetime >= '2024-01-01'`, '$group': 'h', '$order': 'h',
})).map(r => [+r.h, +r.n]));
{ // move the misdated 12 AM tickets back: fetch only the lookalike times (hour = first digit of the minute)
  const HH = 'date_extract_hh(citation_issued_datetime)', MM = 'date_extract_mm(citation_issued_datetime)';
  const LOOKALIKE = `((${HH} between 1 and 5 AND ${MM} between ${HH}*10 and ${HH}*10+9) OR (${HH} between 1 and 9 AND ${MM} = ${HH}))`;
  let cur = '', moved = 0;
  for (;;) {
    const rows = await soda(CITES, {
      '$select': ':id,citation_issued_datetime,latitude,longitude',
      '$where': `${SWEEP_WHERE} AND citation_issued_datetime >= '2024-01-01' AND ${LOOKALIKE}` + (cur ? ` AND :id > '${cur}'` : ''),
      '$order': ':id', '$limit': 50000,
    });
    if (!rows.length) break;
    for (const r of rows) {
      const c = clock(r.citation_issued_datetime);
      if (!c || fixHour(sweeps, c.hh, c.mi, r.latitude, r.longitude, c.dow, c.day) !== 0) continue;
      hourCount.set(c.hh, hourCount.get(c.hh) - 1); hourCount.set(0, (hourCount.get(0) || 0) + 1); moved++;
    }
    cur = rows[rows.length - 1][':id'];
    if (rows.length < 50000) break;
  }
  log(`  ${moved} tickets moved back to 12 AM`);
}
const sweepHour = [...hourCount].filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0]).map(([h, n]) => ({ h, n }));
const sweepDow = (await soda(CITES, {
  '$select': 'date_extract_dow(citation_issued_datetime) as d, count(*) as n',
  '$where': `${SWEEP_WHERE} AND citation_issued_datetime >= '2024-01-01'`, '$group': 'd', '$order': 'd',
})).map(r => ({ d: +r.d, n: +r.n }));

// ---- neighborhood + street breakdown: stream 24 months of sweep rows (EAS is loaded for the surge chart) ----
log('loading EAS address → neighborhood map…');
const TYPES = new Set(['ST','STREET','AVE','AVENUE','BLVD','BOULEVARD','RD','ROAD','DR','DRIVE','WAY','LN','LANE',
  'CT','COURT','PL','PLACE','TER','TERRACE','HWY','HIGHWAY','PKWY','CIR','CIRCLE','ALY','ALLEY','PLZ','PLAZA','ROW']);
const stripZeros = s => String(s).replace(/^0+(?=\d)/, '');
function parseLoc(loc) {
  const m = String(loc || '').trim().toUpperCase().match(/^(\d{1,6})\s+(.+)$/);
  if (!m) return null;
  const parts = m[2].replace(/[.,#].*$/, '').replace(/[^A-Z0-9 ]/g, '').trim().split(/\s+/);
  if (parts.length > 1 && TYPES.has(parts[parts.length - 1])) parts.pop();
  const name = parts.join(' ').trim();
  return name ? { num: stripZeros(m[1]), name } : null;
}
const hoodOf = new Map();
{
  const PAGE = 50000;
  for (let offset = 0; ; offset += PAGE) {
    const rows = await soda(ADDR, { '$select': 'address_number,street_name,nhood',
      '$where': 'nhood IS NOT NULL', '$order': ':id', '$limit': PAGE, '$offset': offset });
    rows.forEach(r => hoodOf.set(`${stripZeros(r.address_number)}|${String(r.street_name).toUpperCase().trim()}`, r.nhood));
    log(`  EAS +${rows.length} (${hoodOf.size})`);
    if (rows.length < PAGE) break;
  }
}

log(`streaming street-cleaning rows since ${SINCE} for hoods/streets…`);
// hoods: citywide rollup (n, rev). hoodDetail: per-hood histograms for the neighborhood SEO
// pages (sweep hour/dow distribution, mean minute-of-day, heaviest streets IN that hood).
const hoods = new Map(), streets = new Map(), hoodDetail = new Map();
const newDetail = () => ({ n: 0, rev: 0, minSum: 0, minN: 0, hours: Array(24).fill(0), dows: Array(7).fill(0), streets: new Map() });
let cursor = '', seen = 0, latest = '';
for (;;) {
  const rows = await soda(CITES, {
    '$select': ':id,citation_location,fine_amount,citation_issued_datetime,analysis_neighborhood,latitude,longitude',
    '$where': `${SWEEP_WHERE} AND citation_issued_datetime > '${SINCE}'` + (cursor ? ` AND :id > '${cursor}'` : ''),
    '$order': ':id', '$limit': 50000,
  });
  if (!rows.length) break;
  for (const r of rows) {
    seen++;
    const p = parseLoc(r.citation_location); // null for an unparseable location: still counted in its hood
    const fine = +r.fine_amount || 0;
    const hood = r.analysis_neighborhood || null;
    if (r.citation_issued_datetime > latest) latest = r.citation_issued_datetime;
    const c = clock(r.citation_issued_datetime);
    if (hood) {
      const h = hoods.get(hood) || { n: 0, rev: 0 }; h.n++; h.rev += fine; hoods.set(hood, h);
      const d = hoodDetail.get(hood) || newDetail(); d.n++; d.rev += fine;
      if (c) {
        const hh = fixHour(sweeps, c.hh, c.mi, r.latitude, r.longitude, c.dow, c.day);
        d.hours[hh]++; d.dows[c.dow]++; d.minSum += hh * 60 + c.mi; d.minN++;
      }
      if (p) d.streets.set(p.name, (d.streets.get(p.name) || 0) + 1);
      hoodDetail.set(hood, d);
    }
    if (!p) continue;
    const s = streets.get(p.name) || { n: 0, rev: 0 }; s.n++; s.rev += fine; streets.set(p.name, s);
  }
  cursor = rows[rows.length - 1][':id'];
  log(`  ${seen} streamed (${hoods.size} hoods)`);
  if (rows.length < 50000) break;
}

// ---- neighborhood surge: same six-month window five years apart (all violation types) ----
// Mirrors SF Standard's June 2026 analysis (Dec-May 2020-21 vs 2025-26, SFMTA citations).
log('neighborhood surge: streaming two six-month windows…');
const SURGE_WINDOWS = [['2020-12-01', '2021-06-01', 'then'], ['2025-12-01', '2026-06-01', 'now']];
const surge = new Map(); // hood -> { then, now }
for (const [a, b, key] of SURGE_WINDOWS) {
  let cur = '', n = 0;
  for (;;) {
    const rows = await soda(CITES, {
      '$select': ':id,citation_location',
      '$where': `citation_issued_datetime >= '${a}' AND citation_issued_datetime < '${b}'`
        + (cur ? ` AND :id > '${cur}'` : ''),
      '$order': ':id', '$limit': 50000,
    });
    if (!rows.length) break;
    for (const r of rows) {
      n++;
      const p = parseLoc(r.citation_location); if (!p) continue;
      const hood = hoodOf.get(`${p.num}|${p.name}`); if (!hood) continue;
      const h = surge.get(hood) || { then: 0, now: 0 }; h[key]++; surge.set(hood, h);
    }
    cur = rows[rows.length - 1][':id'];
    log(`  surge ${key}: ${n}`);
    if (rows.length < 50000) break;
  }
}
const SURGE_MIN = 1000; // under this in either window the % is noise — grayed out, pct null
const hoodSurge = {
  windows: { then: 'Dec 2020 – May 2021', now: 'Dec 2025 – May 2026' }, minN: SURGE_MIN,
  rows: [...surge.entries()].map(([hood, v]) => ({ hood, then: v.then, now: v.now,
    pct: (v.then >= SURGE_MIN && v.now >= SURGE_MIN) ? Math.round((v.now - v.then) / v.then * 100) : null }))
    .sort((p, q) => (q.pct ?? -999) - (p.pct ?? -999)),
};

const out = {
  _meta: { generated: new Date().toISOString(), source: 'DataSF ab4h-6ztd (hoods by its analysis_neighborhood; surge via ⋈ 3mea-di5p)',
    note: 'rev = fines ISSUED (assessed), not collected. hoods/hoodDetail/topStreets = street-cleaning only, rolling 24 months.',
    hood_window_since: SINCE, hood_window_until: latest.slice(0, 19), hoods_source: 'analysis_neighborhood',
    window_total: seen },
  yearly, yearlySweep, byViolation, sweepHour, sweepDow, hoodSurge,
  hoods: [...hoods.entries()].map(([k, v]) => ({ hood: k, n: v.n, rev: Math.round(v.rev) }))
    .sort((a, b) => b.n - a.n),
  topStreets: [...streets.entries()].map(([k, v]) => ({ street: k, n: v.n, rev: Math.round(v.rev) }))
    .sort((a, b) => b.n - a.n).slice(0, 25),
  // Per-hood detail for the neighborhood SEO pages (scripts/build-hood-pages.mjs).
  hoodDetail: Object.fromEntries([...hoodDetail.entries()].map(([k, v]) => [k, {
    n: v.n, rev: Math.round(v.rev),
    avgMin: v.minN ? Math.round(v.minSum / v.minN) : null,
    hours: v.hours, dows: v.dows,
    topStreets: [...v.streets.entries()].map(([street, n]) => ({ street, n }))
      .sort((a, b) => b.n - a.n).slice(0, 6),
  }])),
};
const fs = await import('node:fs');
const url = new URL('../data/stats.json', import.meta.url);
fs.writeFileSync(url, JSON.stringify(out));
log(`done — ${(fs.statSync(url).size / 1024).toFixed(0)}KB, ${out.hoods.length} hoods, ${seen} rows streamed`);
