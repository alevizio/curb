// The baked copy of the City's schedule the map reads when DataSF fails: scripts/build-schedules.mjs packs the rows
// (packFallback), index.html expands them back (bakedRows) into rows shaped exactly like DataSF's JSON, picks a view's
// blocks under the cap (bakedRowsIn) and words the one notice (BAKED_NOTICE).
import { describe, it, expect } from 'vitest';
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
      expect(fn(name), name).toMatch(/sweepFallback\(\)|sweepOrBaked\(/);
    }
    expect(fn('async function loadViewport(')).toContain('bakedNotice(baked)');
    expect(PAGE).toMatch(/const r=await fetchRetry\(url, \(\)=>my===fetchTok\);/);   // the live request still comes first, retried
  });
});
