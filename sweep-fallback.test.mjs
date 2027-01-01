// The baked copy of the City's schedule the map reads when DataSF fails: scripts/build-schedules.mjs packs the rows
// (packFallback), index.html expands them back (bakedRows) into rows shaped exactly like DataSF's JSON, picks a view's
// blocks under the cap (bakedRowsIn) and words the one notice (BAKED_NOTICE).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { packFallback } from './scripts/build-schedules.mjs';

const PAGE = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const fn = (name) => { const a = PAGE.indexOf(name); return PAGE.slice(a, PAGE.indexOf('\n}\n', a) + 3); };
const g = { SEG_CAP: 2500 };
vm.createContext(g);
vm.runInContext([fn('function bakedRows('), fn('function bakedRowsIn('), PAGE.match(/const BAKED_NOTICE=.*\n/)[0], PAGE.match(/const bakedDate=.*\n/)[0]].join('\n'), g);
Object.assign(g, vm.runInContext('({ BAKED_NOTICE, bakedDate })', g));   // a script's top-level const stays lexical: read it back

const LINE = { type: 'LineString', coordinates: [[-122.416291701103, 37.777493843394], [-122.417501462483, 37.776540893509]] };
const row = (o) => ({ cnn: '8753101', corridor: 'Market St', limits: 'Larkin St  -  Polk St', blockside: 'SouthEast', cnnrightleft: 'L', weekday: 'Tues',
  fromhour: '5', tohour: '6', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', line: LINE, ...o });
const RAW = [
  row({ ':id': 'row-1' }),
  row({ ':id': 'row-2', blockside: 'NorthWest', cnnrightleft: 'R', weekday: 'Holiday', fromhour: '13', tohour: '15', week2: '0', week4: '0', holidays: '1' }),
  row({ ':id': 'row-3', cnn: '397000', corridor: '08th Ave', limits: 'Judah St  -  Kirkham St', blockside: 'East', weekday: 'Wed', fromhour: '8', tohour: '10', week2: '0', week4: '0', week5: '0',
    line: { type: 'LineString', coordinates: [[-122.465114853877, 37.762221793442], [-122.464981054237, 37.760358460146]] } }),
  // the ~840 rows DataSF publishes without a side carry no blockside key at all; 22 rows have no line
  (() => { const r = row({ ':id': 'row-4', cnn: '123000', corridor: 'Nowhere Aly', limits: 'A St  -  B St', cnnrightleft: 'R' }); delete r.blockside; delete r.line; return r; })(),
];
const strip = (r) => { const { ':id': _, ...rest } = r; return rest; };
const rounded = (r) => r.line ? { ...r, line: { type: 'LineString', coordinates: r.line.coordinates.map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5]) } } : r;

describe('the baked copy of the City\'s schedule (DataSF down)', () => {
  it('packs every row by block, small, and the page expands them back into DataSF\'s own shape', () => {
    const packed = packFallback(RAW);
    expect(packed.map((b) => b[0])).toEqual(['123000', '397000', '8753101']);
    expect(packed[2][4]).toEqual([['SouthEast', 'L', 'Tues', 5, 6, 31, 0], ['NorthWest', 'R', 'Holiday', 13, 15, 21, 1]]);
    expect(packed[0][3]).toEqual([]);                      // no line: nothing to draw, the rows still serve the alerts panel
    expect(packed[2][3][0]).toEqual([-122.41629, 37.77749]);
    const fb = g.bakedRows({ _meta: { generated: '2026-12-02T09:17:00.000Z' }, b: JSON.parse(JSON.stringify(packed)) });
    expect(fb.generated).toBe('2026-12-02T09:17:00.000Z');
    const back = [...fb.by['8753101'], ...fb.by['397000'], ...fb.by['123000']];
    expect(back).toEqual(RAW.map(strip).map(rounded));    // strings where DataSF sends strings, no key for a missing side or line
    expect('blockside' in fb.by['123000'][0]).toBe(false);
    expect('line' in fb.by['123000'][0]).toBe(false);
    expect(fb.blocks).toHaveLength(2);                     // only blocks with a line are drawn
  });

  it('keeps duplicate rows: a fix in lib/sf-fixes.js matches a side\'s rows exactly, duplicates included', () => {
    const twice = packFallback([row({}), row({})]);
    expect(twice[0][4]).toHaveLength(2);
  });

  it('gives a view the rows of the blocks whose line reaches into it, or null past the cap', () => {
    const fb = g.bakedRows({ _meta: { generated: '2026-12-02T09:17:00.000Z' }, b: packFallback(RAW) });
    const market = g.bakedRowsIn(fb, -122.4180, 37.7760, -122.4160, 37.7780);
    expect(market.map((r) => r.cnn)).toEqual(['8753101', '8753101']);
    expect(g.bakedRowsIn(fb, -122.47, 37.75, -122.40, 37.80).map((r) => r.cnn)).toEqual(['397000', '8753101', '8753101']);
    expect(g.bakedRowsIn(fb, -122.30, 37.70, -122.29, 37.71)).toEqual([]);
    g.SEG_CAP = 2;
    expect(g.bakedRowsIn(fb, -122.47, 37.75, -122.40, 37.80)).toBeNull();
    g.SEG_CAP = 2500;
  });

  it('words the notice from one constant, with the bake\'s day in San Francisco\'s time', () => {
    expect(g.BAKED_NOTICE).toBe("The city's data isn't answering, so the map shows CURB's saved rules from {date}.");
    expect(g.bakedDate('2026-12-02T09:17:00.000Z')).toBe('Dec 2');
    expect(g.bakedDate('2026-12-03T05:30:00.000Z')).toBe('Dec 2');   // 9:30 PM the 2nd in San Francisco
  });

  it('stands in for DataSF on the map, the alerts panel, the little car and a shared link', () => {
    for (const name of ['async function loadViewport(', 'async function alertSides(', 'async function carRows(', 'async function openCurb(']) {
      expect(fn(name), name).toMatch(/standIn\(\)|sweepOrBaked\(/);
    }
    expect(fn('async function loadViewport(')).toContain('bakedNotice(baked)');
    expect(PAGE).toMatch(/const r=await cityFetch\(url, \(\)=>my===fetchTok\);/);   // the live request still comes first, retried
  });

  it('answers street search, and its suggestions, from the same copy', () => {
    expect(fn('async function doSearch(')).toContain('sweepOrBaked(');
    expect(fn('async function ensureCorridors(')).toContain('sweepOrBaked(');
  });
});

// 31-Dec-2026: DataSF took 10 to 23 s to fail, three requests in a row, so the baked copy came after 30 s of empty map
describe('a slow DataSF', () => {
  afterEach(() => vi.useRealTimers());
  const page = (city) => {
    vi.useFakeTimers({ now: Date.parse('2027-01-01T04:40:00Z') });
    const asked = [], ctx = { Date, setTimeout, clearTimeout, Promise, Error, asked,
      fetch: (url) => { asked.push(url); return url.startsWith('data/') ? Promise.resolve({ ok: ctx.fileOk, status: ctx.fileOk ? 200 : 503, json: async () => ({ _meta: { generated: '2026-12-21T20:47:40Z' }, b: packFallback(RAW) }) }) : city(asked); }, fileOk: true };
    vm.createContext(ctx);
    vm.runInContext([fn('async function fetchRetry('), fn('function bakedRows('), 'let bakedLoad=null;', fn('function sweepFallback('), PAGE.match(/const CITY_WAIT=.*\n/)[0], 'let cityRestUntil=0;',
      fn('async function cityFetch('), fn('async function standIn('), fn('async function sweepOrBaked(')].join('\n'), ctx);
    return ctx;
  };
  const ask = async (ctx, ms) => {
    let rows; const t0 = Date.now(); let took;
    const p = vm.runInContext("sweepOrBaked('https://city/x', fb => fb.by['397000'])", ctx).then((r) => r.json()).then((r) => { rows = r; took = Date.now() - t0; }, (e) => { rows = e; took = Date.now() - t0; });
    await vi.advanceTimersByTimeAsync(ms); return { rows, took, p };
  };
  const live = { ok: true, status: 200, json: async () => ['live'] };

  it('gets five seconds, then the baked copy answers', async () => {
    const r = await ask(page(() => new Promise(() => {})), 6000);
    expect(r.rows.map((x) => x.corridor)).toEqual(['08th Ave']);
    expect(r.took).toBe(5000);
  });

  it('that fails at once is still asked twice first', async () => {
    const ctx = page(() => Promise.resolve({ ok: false, status: 503 })), r = await ask(ctx, 3000);
    expect(r.rows).toHaveLength(1); expect(r.took).toBe(1200);
    expect(ctx.asked.filter((u) => u.startsWith('https'))).toHaveLength(2);
  });

  it('is left alone for two minutes once the copy has stood in, then asked again', async () => {
    let up = false; const ctx = page(() => (up ? Promise.resolve(live) : new Promise(() => {})));
    await ask(ctx, 6000); up = true;
    expect((await ask(ctx, 10)).took).toBe(0);
    expect(ctx.asked.filter((u) => u.startsWith('https'))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(120000);
    expect((await ask(ctx, 10)).rows).toEqual(['live']);
  });

  it('is asked again at once when the copy can\'t load either (the phone is offline)', async () => {
    const ctx = page(() => Promise.resolve({ ok: false, status: 503 })); ctx.fileOk = false;
    expect((await ask(ctx, 3000)).rows).toBeInstanceOf(Error);
    await ask(ctx, 3000);
    expect(ctx.asked.filter((u) => u.startsWith('https'))).toHaveLength(4);
  });

  it('that answers is the one the map reads', async () => {
    const ctx = page(() => Promise.resolve(live));
    expect((await ask(ctx, 10)).rows).toEqual(['live']);
    expect(ctx.asked).toEqual(['https://city/x']);
  });
});
