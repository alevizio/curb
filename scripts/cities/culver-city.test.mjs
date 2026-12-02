// Culver City's data build (scripts/cities/culver-city.mjs): the City's windows with no AM or PM, the corrected DAY___TIME
// field, the old 4 hour windows, the curb placement on real rows of the City's Street Sweeping layer and LA County's CAMS
// centerlines (2026-12-02), names, house numbers and the holidays.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { clockHour, parseWindow, parseSchedule, oldWindow, dropReplaced, streetName, numbers, xy, HOLIDAYS } from './culver-city.mjs';
import { matchCurbs, keepRules, compass } from './santa-monica.mjs';

const ROOT = new URL('../../', import.meta.url);
const rule = (dow, from, to) => [dow, from, to, 31, 0, 0];

// Real rows: Colonial Ave between Washington Pl and Washington Blvd (CAMS SourceID 003A35C1-…) and the two curb lines that
// run along it (FID 68 on its northeast side, FID 7 on its southwest side; both go on past the block).
const COLONIAL = { id: '003A35C1-D121-48E6-A22C-EF84065158DE', coords: [[-118.429864, 33.997262], [-118.42959, 33.996884]] };
const COLONIAL_PROPS = { FullName: 'Colonial Ave', From_L: 4082, To_L: 4098, From_R: 4083, To_R: 4099, Parity_L: 'Even', Parity_R: 'Odd' };
const NE_CURB = { id: '68', dayTime: 'Monday 8-10', coords: [[[-118.431012, 33.998869], [-118.429636, 33.997059]]] };
const SW_CURB = { id: '7', dayTime: 'Tuesday 8-10', coords: [[[-118.429839, 33.997069], [-118.431146, 33.998785]]] };
const curb = (c) => ({ ...c, rules: parseSchedule(c.dayTime).rules, label: c.dayTime });

describe('clockHour and parseWindow: hours with no AM or PM', () => {
  it('reads 6 to 11 as the morning, 12 as noon and 1 to 5 as the afternoon', () => {
    expect([6, 8, 11, 12, 1, 3, 5].map(clockHour)).toEqual([6, 8, 11, 12, 13, 15, 17]);
    expect([0, 7.5, 13, 'x'].map(clockHour)).toEqual([null, null, null, null]);
  });
  it('reads every window in the layer', () => {
    expect(parseWindow('8-10')).toEqual({ from: 8, to: 10 });
    expect(parseWindow('11-1')).toEqual({ from: 11, to: 13 });
    expect(parseWindow('12-2')).toEqual({ from: 12, to: 14 });
    expect(parseWindow('1-3')).toEqual({ from: 13, to: 15 });
    expect(parseWindow('6-7')).toEqual({ from: 6, to: 7 });
    expect(parseWindow('10-2')).toEqual({ from: 10, to: 14 });
    expect(parseWindow('8-12')).toEqual({ from: 8, to: 12 });
  });
  it('refuses what it cannot read', () => {
    expect(parseWindow('')).toBe(null);
    expect(parseWindow('3-1')).toBe(null);
    expect(parseWindow('8am-10am')).toBe(null);
  });
});

describe('parseSchedule: DAY___TIME', () => {
  it('gives one weekly rule for the day and window', () => {
    expect(parseSchedule('Tuesday 8-10')).toEqual({ rules: [rule(2, 8, 10)] });
    expect(parseSchedule('Wednesday 11-1')).toEqual({ rules: [rule(3, 11, 13)] });
    expect(parseSchedule('Thursday 1-3')).toEqual({ rules: [rule(4, 13, 15)] });
    expect(parseSchedule('Monday  9-11')).toEqual({ rules: [rule(1, 9, 11)] });   // two spaces, as in the layer's DAY_
  });
  it('says why it skips a row', () => {
    expect(parseSchedule('Someday 8-10')).toEqual({ rules: [], why: 'day "Someday 8-10"' });
    expect(parseSchedule('Friday 8am')).toEqual({ rules: [], why: 'hours "Friday 8am"' });
    expect(parseSchedule(null).rules).toEqual([]);
  });
});

describe('the old 4 hour windows', () => {
  it('knows a window over two hours', () => {
    expect(oldWindow(rule(1, 8, 12))).toBe(true);
    expect(oldWindow(rule(1, 8, 10))).toBe(false);
    expect(oldWindow(rule(2, 6, 7))).toBe(false);
  });
  it('drops an old window only where the side has a 2 hour window the same weekday', () => {
    expect(dropReplaced([rule(1, 8, 10), rule(1, 8, 12)])).toEqual([rule(1, 8, 10)]);       // Buckingham Pkwy
    expect(dropReplaced([rule(1, 8, 12), rule(2, 9, 11)])).toEqual([rule(1, 8, 12), rule(2, 9, 11)]);   // Globe Ave: kept
    expect(dropReplaced([rule(3, 8, 12)])).toEqual([rule(3, 8, 12)]);
  });
});

describe('placement on real rows: Colonial Ave', () => {
  it('puts each curb on its own side of the County\'s centerline', () => {
    const m = matchCurbs([curb(NE_CURB), curb(SW_CURB)], [COLONIAL], { project: xy });
    const L = m.sides.get(`${COLONIAL.id}|L`), R = m.sides.get(`${COLONIAL.id}|R`);
    expect(keepRules(L, 47).rules).toEqual([rule(1, 8, 10)]);
    expect(keepRules(R, 47).rules).toEqual([rule(2, 8, 10)]);
    expect(compass(COLONIAL.coords, 'L', xy)).toBe('Northeast');
    expect(compass(COLONIAL.coords, 'R', xy)).toBe('Southwest');
  });
  it('reads the name, the house numbers and the odd side from CAMS', () => {
    expect(streetName(COLONIAL_PROPS)).toBe('Colonial Ave');
    expect(streetName({ FullName: 'W Washington Boulevard' })).toBe('W Washington Blvd');
    expect(streetName({ FullName: null })).toBe('');
    expect(numbers(COLONIAL_PROPS)).toEqual({ n: [4082, 4099], o: 'R' });
    expect(numbers({ Parity_L: 'Even', Parity_R: 'Unknown', From_L: 10000, To_L: 10098 })).toEqual({ n: [10000, 10098], o: null });
  });
});

describe('holidays and the built data', () => {
  it('lists the City\'s six no sweeping holidays for 2026 and 2027, and not the ones swept as usual', () => {
    const names = Object.values(HOLIDAYS);
    expect(names.length).toBe(12);
    for (const n of ["New Year's Day", 'Memorial Day', 'Independence Day', 'Labor Day', 'Thanksgiving Day', 'Christmas Day'])
      expect(names.filter((x) => x === n).length).toBe(2);
    expect(names.some((x) => /King|Presidents|Veterans/.test(x))).toBe(false);
    expect(HOLIDAYS['2026-11-26']).toBe('Thanksgiving Day');
    expect(HOLIDAYS['2027-05-31']).toBe('Memorial Day');
  });
  it('wrote segments every page can read', () => {
    const seg = JSON.parse(fs.readFileSync(new URL('data/culver-city/segments.json', ROOT), 'utf8'));
    expect(seg.b.length).toBeGreaterThan(800);
    for (const b of seg.b) {
      expect(b.s).toBeTruthy();
      expect(b.g.length).toBeGreaterThan(1);
      for (const [lr, , rules] of b.d) {
        expect(['L', 'R']).toContain(lr);
        for (const r of rules) { expect(r[3]).toBe(31); expect(r[2]).toBeGreaterThan(r[1]); expect(r[1]).toBeGreaterThanOrEqual(6); expect(r[2]).toBeLessThanOrEqual(15); }
      }
    }
    const colonial = seg.b.find((b) => b.c === COLONIAL.id);
    expect(colonial.d.map(([lr, , rs]) => [lr, rs])).toEqual([['L', [rule(1, 8, 10)]], ['R', [rule(2, 8, 10)]]]);
  });
});
