#!/usr/bin/env node
// Sanity-checks the built data/*.json assets BEFORE they're committed by the monthly
// refresh Action. The point is to fail LOUDLY if a Socrata (or ArcGIS) source changes
// shape — a renamed column or an empty page silently produces a tiny/garbage file, and
// without this guard the cron would happily commit it and break the live map.
//
// Bounds are deliberately wide (~±50% of the 2026-06 baseline) — they catch
// catastrophe (empty / 10x duplicated / structurally wrong), not normal drift.
//
// Run: npm run validate:data   (exits non-zero on any failure)

import { readFileSync, statSync } from 'node:fs';

const here = new URL('../data/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name, here), 'utf8'));

const errors = [];
const check = (file, label, value, min, max) => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    errors.push(`${file}: ${label} is not a number (got ${JSON.stringify(value)}) — source shape changed?`);
  } else if (value < min || value > max) {
    errors.push(`${file}: ${label} = ${value} outside sane bounds [${min}, ${max}]`);
  } else {
    console.error(`  ok  ${file}: ${label} = ${value} (in [${min}, ${max}])`);
  }
};

try {
  // enforcement.json — object keyed by cnn, counts live in _meta
  const enf = load('enforcement.json');
  check('enforcement.json', 'meta.blocks', enf._meta?.blocks, 5000, 20000);
  check('enforcement.json', 'meta.side_days', enf._meta?.side_days, 8000, 40000);
  check('enforcement.json', 'keyed entries', Object.keys(enf).filter((k) => k !== '_meta').length, 5000, 20000);

  // overview.json — { _meta, b:[...] }
  const ov = load('overview.json');
  check('overview.json', 'b[] length', Array.isArray(ov.b) ? ov.b.length : NaN, 8000, 20000);
  check('overview.json', 'meta.blocks', ov._meta?.blocks, 8000, 20000);

  // zones.json — { _meta, meters:[...], zones:[...] }
  const zones = load('zones.json');
  check('zones.json', 'meters[] length', Array.isArray(zones.meters) ? zones.meters.length : NaN, 25000, 60000);
  check('zones.json', 'zones[] length', Array.isArray(zones.zones) ? zones.zones.length : NaN, 2500, 12000);

  // white-zones.json — { _meta, zones:[...] }
  const white = load('white-zones.json');
  check('white-zones.json', 'zones[] length', Array.isArray(white.zones) ? white.zones.length : NaN, 800, 6000);

  // stats.json — several small aggregate arrays
  const stats = load('stats.json');
  check('stats.json', 'hoods[] length', Array.isArray(stats.hoods) ? stats.hoods.length : NaN, 30, 60);
  check('stats.json', 'topStreets[] length', Array.isArray(stats.topStreets) ? stats.topStreets.length : NaN, 15, 50);
  check('stats.json', 'sweepDow[] length', Array.isArray(stats.sweepDow) ? stats.sweepDow.length : NaN, 7, 7);
  check('stats.json', 'sweepHour[] length', Array.isArray(stats.sweepHour) ? stats.sweepHour.length : NaN, 18, 26);
  // Per-hood totals come from the city's own analysis_neighborhood on each citation (build-stats.mjs). Until
  // 2 Oct 2026 an address join matched only ~60% of tickets: fail if the totals stop covering the window.
  if (stats._meta?.hoods_source !== 'analysis_neighborhood') errors.push(`stats.json: hoods are not from analysis_neighborhood (got ${JSON.stringify(stats._meta?.hoods_source)})`);
  const hoodSum = (stats.hoods || []).reduce((a, h) => a + (+h.n || 0), 0);
  check('stats.json', 'hoods[] share of street-cleaning tickets in the window (%)', stats._meta?.window_total ? Math.round(hoodSum / stats._meta.window_total * 100) : NaN, 95, 100);

  // schedules.json — every swept block baked for the /b/ pages + /n/ block lists (build:schedules);
  // a short DataSF page or a moved column shrinks it, and /b/ pages would start 404ing
  const sch = load('schedules.json');
  check('schedules.json', 'meta.rows', sch._meta?.rows, 25000, 60000);
  check('schedules.json', 'keyed entries', Object.keys(sch.b || {}).length, 8000, 20000);
  check('schedules.json', 'entries with a neighborhood', Object.values(sch.b || {}).filter((e) => e[3] >= 0).length, 8000, 20000);
  check('schedules.json', 'neighborhoods with a page', (sch.hoods || []).filter((h) => h[2]).length, 25, 60);
  check('schedules.json', 'entries with a house-number range', Object.values(sch.b || {}).filter((e) => e[9] && e[9].length).length, 8000, 20000);
  // sweep-fallback.json — the City's rows as published, for the map when DataSF fails (same pull as schedules.json)
  const fb = load('sweep-fallback.json');
  const fbBlocks = Array.isArray(fb.b) ? fb.b : [];
  check('sweep-fallback.json', 'meta.rows', fb._meta?.rows, 25000, 60000);
  check('sweep-fallback.json', 'blocks', fbBlocks.length, 8000, 20000);
  check('sweep-fallback.json', 'blocks with a line', fbBlocks.filter((x) => x[3].length >= 2).length, 8000, 20000);
  check('sweep-fallback.json', 'rows', fbBlocks.reduce((n, x) => n + x[4].length, 0), 25000, 60000);
  // the posted holiday schedules (DataSF weekday 'Holiday', baked as dow 7; 590 blocks on 2026-10-05): without
  // them the map, /b/ pages and alerts would call every holiday-schedule block unswept on minor holidays
  check('schedules.json', 'entries with a holiday schedule', Object.values(sch.b || {}).filter((e) => (e[4] || []).some((r) => r[1] === 7)).length, 300, 1200);

  // sweeps.json — sweeper-GPS pass times keyed by cnn (#26-5451), counts live in _meta
  const sw = load('sweeps.json');
  check('sweeps.json', 'meta.blocks', sw._meta?.blocks, 50, 400);
  check('sweeps.json', 'keyed entries', Object.keys(sw).filter((k) => k !== '_meta').length, 50, 400);

  // tickets.json — each block's tickets in the last 12 months (build:blocktickets): ~1.24M curb tickets, 98% keyed by address on
  // 2026-12-01; a renamed column, a short page or a join that stops matching shrinks it, and the sheet strip, /b/ and /n/ go quiet
  const tix = load('tickets.json');
  check('tickets.json', 'meta.tickets', tix._meta?.tickets, 800000, 2000000);
  check('tickets.json', 'meta.keyed_pct', tix._meta?.keyed_pct, 85, 100);
  check('tickets.json', 'meta.on_curb_blocks_pct', tix._meta?.on_curb_blocks_pct, 75, 100);
  check('tickets.json', 'keyed entries', Object.keys(tix.b || {}).length, 8000, 14000);
  check('tickets.json', 'entries with an hour grid', Object.values(tix.b || {}).filter((e) => e[3]).length, 3000, 9000);
  // the curb side by house number parity: on street cleaning tickets where one side was being swept, how often it is that side
  check('tickets.json', 'meta.side_check.parity_pct', tix._meta?.side_check?.parity_pct, 90, 100);

  // grades.json — how steep each swept block is, for the hill reminder (scripts/build-grades.mjs, a local build)
  const gr = load('grades.json');
  check('grades.json', 'blocks at the minimum grade', Object.keys(gr.b || {}).length, 6500, 8500);

  // curb-limits.json — San Francisco's time limits and meters per curb side, for the parking timer (build:curblimits). The joins
  // are by geometry (the Digital Curb's side_of_street is only E or W): a moved column or a reprojected line drops them.
  const cl = load('curb-limits.json');
  check('curb-limits.json', 'blocks', Object.keys(cl.b || {}).length, 3000, 9000);
  check('curb-limits.json', 'meta.sides', cl._meta?.sides, 5000, 14000);
  check('curb-limits.json', 'rules', Array.isArray(cl.r) ? cl.r.length : NaN, 1000, 8000);
  check('curb-limits.json', 'time-limit zones joined to a side (%)', cl._meta?.zone_join_pct, 90, 100);
  check('curb-limits.json', 'meters joined to a side (%)', cl._meta?.post_join_pct, 90, 100);
  check('curb-limits.json', 'meter sides agreeing with their parity digit (%)', cl._meta?.parity_agree_pct, 95, 100);
  check('curb-limits.json', 'size (KB, loaded on the car\'s sheet)', Math.round(statSync(new URL('curb-limits.json', here)).size / 1024), 200, 1200);
} catch (e) {
  errors.push(`failed to read/parse a data file: ${e.message}`);
}

if (errors.length) {
  console.error('\n✗ data validation FAILED:');
  for (const e of errors) console.error('  - ' + e);
  console.error('\nA source likely changed shape. Inspect the build output before committing.');
  process.exit(1);
}
console.error('\n✓ all data assets within sane bounds');
