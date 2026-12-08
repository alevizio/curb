// scripts/cities/winter-refresh-check.mjs: the private email when the night parking refresh stops.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { cronMonths, scheduled, utc, refreshProblems, refreshEmail, LATE_MIN } from './winter-refresh-check.mjs';

const NOW = Date.parse('2026-12-08T17:10:00Z');
const ago = (min) => new Date(NOW - min * 6e4).toISOString();
const NAMES = { ottawa: 'Ottawa', sherbrooke: 'Sherbrooke', 'trois-rivieres': 'Trois-Rivières' };
// a run record as api/_winter.js refreshAll writes it
const run = (at, cities) => ({ at, cities });
const OK = (min) => ({ at: ago(min), ok: true, fails: 0, lastOk: ago(min), nights: 1 });

describe('when the refresh is due', () => {
  const vercel = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  it('reads the months from vercel.json, November to April', () => {
    expect(cronMonths(vercel)).toEqual([11, 12, 1, 2, 3, 4]);
    expect(cronMonths({ crons: [] })).toEqual([]);
  });
  it('checks only while scheduled, and not in the season\'s first hour', () => {
    const m = [11, 12, 1, 2, 3, 4];
    expect(scheduled(NOW, m)).toBe(true);
    expect(scheduled(Date.parse('2026-05-01T12:00:00Z'), m)).toBe(false);
    expect(scheduled(Date.parse('2026-11-01T00:30:00Z'), m)).toBe(false);
    expect(scheduled(Date.parse('2026-11-01T01:30:00Z'), m)).toBe(true);
    expect(scheduled(Date.parse('2027-01-01T00:10:00Z'), m)).toBe(true);   // December runs on into January
  });
});

describe('what counts as stopped', () => {
  it('all well: a run within the hour, every source read within the hour (or off season)', () => {
    const w = run(ago(5), { ottawa: OK(5), sherbrooke: { ...OK(5), ok: false, fails: 2, error: 'HTTP 503', lastOk: ago(35) },
      'trois-rivieres': { at: ago(5), ok: true, skipped: 'off season', fails: 0 } });
    expect(refreshProblems(w, NOW, NAMES)).toEqual([]);
  });
  it('no run for an hour, or none on record', () => {
    expect(refreshProblems(null, NOW)).toEqual([{ key: 'run', text: 'The night parking refresh has no run on record.' }]);
    const p = refreshProblems(run(ago(LATE_MIN + 5), { ottawa: OK(LATE_MIN + 5) }), NOW, NAMES);
    expect(p.map((x) => x.key)).toEqual(['run']);
    expect(p[0].text).toContain('last ran Dec 8, 4:05 PM UTC');
  });
  it('a source unread for an hour, with its error, its tries and its last good read', () => {
    const w = run(ago(5), { ottawa: { at: ago(5), ok: false, fails: 5, error: 'bluesky: HTTP 502', lastOk: ago(80) }, sherbrooke: OK(5) });
    const p = refreshProblems(w, NOW, NAMES);
    expect(p.map((x) => x.key)).toEqual(['source:ottawa']);
    expect(p[0].text).toContain('Ottawa: the City\'s source hasn\'t been read since Dec 8, 3:50 PM UTC (5 tries in a row; the last said: bluesky: HTTP 502)');
    expect(refreshProblems(run(ago(5), { ottawa: { at: ago(5), ok: false, fails: 9, error: 'x' } }), NOW, NAMES)[0].text).toContain('hasn\'t been read yet');
  });
});

describe('the email', () => {
  const STOPPED = [{ key: 'run', text: 'The night parking refresh last ran Dec 8, 4:05 PM UTC.' }];
  it('once when a problem starts, nothing while it lasts, once when it clears', () => {
    const first = refreshEmail(STOPPED, {});
    expect(first.subject).toBe('CURB night parking refresh stopped');
    expect(refreshEmail(STOPPED, { run: ago(30) })).toBe(null);
    const back = refreshEmail([], { run: ago(30), 'source:ottawa': ago(30) }, NAMES);
    expect(back.subject).toBe('CURB night parking refresh is back');
    expect(back.text).toContain('The night parking refresh runs again.');
    expect(back.text).toContain('Ottawa: the City\'s source is read again.');
    expect(refreshEmail([], {})).toBe(null);
  });
  it('names a source problem, and never uses dashes', () => {
    const p = refreshProblems(run(ago(5), { 'trois-rivieres': { at: ago(5), ok: false, fails: 5, error: 'no box', lastOk: ago(90) } }), NOW, NAMES);
    const m = refreshEmail(p, {});
    expect(m.subject).toBe('CURB night parking refresh: a City\'s source is unread');
    expect(m.text).toContain('Trois-Rivières');
    expect((m.text + m.html).replace(/https?:\S+/g, '').replace(/[\w-]+\.(md|js)\b/g, '')).not.toMatch(/[—–]| - /);
  });
  it('times read as people say them', () => {
    expect(utc('2026-12-08T00:05:00Z')).toBe('Dec 8, 12:05 AM UTC');
    expect(utc('2026-12-08T13:00:00Z')).toBe('Dec 8, 1:00 PM UTC');
  });
});

describe('the job', () => {
  const yml = fs.readFileSync(new URL('../../.github/workflows/winter-watch.yml', import.meta.url), 'utf8');
  it('runs in the winter watch, with the status secret, on the half hour schedule, even after another city\'s step fails', () => {
    expect(yml).toMatch(/node scripts\/cities\/winter-refresh-check\.mjs --seen \.winter-watch\/seen-refresh\.json \$FLAGS/);
    expect(yml).toMatch(/CRON_SECRET: \$\{\{ secrets\.CRON_SECRET \}\}/);
    expect(yml).toMatch(/!cancelled\(\) && \(github\.event\.schedule == '22,52 \* \* 10,11,12,1,2,3,4,5 \*'/);
  });
});
