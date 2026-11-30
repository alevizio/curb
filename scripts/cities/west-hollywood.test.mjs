// West Hollywood's data build (scripts/cities/west-hollywood.mjs): the day layers' windows, the early morning days, the
// curb placement on real rows of the City's DPW/Street_Sweeping and OnlineLookups layers (2026-11-30), names, the lookup
// polygons and the holidays.
import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { parseWindow, parseSchedule, lookupHour, lookupRule, streetName, ranges, xy, HOLIDAYS } from './west-hollywood.mjs';
import { matchCurbs, keepRules, compass } from './santa-monica.mjs';

const ROOT = new URL('../../', import.meta.url);
const rule = (dow, from, to) => [dow, from, to, 31, 0, 0];

// Real rows: N Curson Ave between Romaine St and Santa Monica Blvd (Centerlines FACILITYID SEG000022) and its two curbs.
const CURSON = { id: 'SEG000022', coords: [[-118.355333, 34.088719], [-118.355346, 34.090313]],
  props: { LFROMADD: '1001', LTOADD: '1051', RFROMADD: '1000', RTOADD: '1050' } };
const WEST_CURB = { id: '1:44', Day: 'Monday', Schedule: '9am-11am', coords: [[[-118.355442, 34.090298], [-118.355435, 34.08879]]] };
const EAST_CURB = { id: '2:106', Day: 'Tuesday', Schedule: '9am-11am', coords: [[[-118.355262, 34.090296], [-118.355251, 34.088786]]] };
const curb = (c) => ({ ...c, rules: parseSchedule(c.Day, c.Schedule).rules, label: `${c.Day} ${c.Schedule}` });

describe('parseWindow: the day layers\' hours', () => {
  it('reads the windows as written', () => {
    expect(parseWindow('8am-10am')).toEqual({ from: 8, to: 10 });
    expect(parseWindow('9:30am-11am')).toEqual({ from: '9:30', to: 11 });
    expect(parseWindow('12pm-2pm')).toEqual({ from: 12, to: 14 });
    expect(parseWindow('4am-7am')).toEqual({ from: 4, to: 7 });
  });
  it('reads the typo "10am-12-pm" as 10 AM to noon, and refuses what it cannot read', () => {
    expect(parseWindow('10am-12-pm')).toEqual({ from: 10, to: 12 });
    expect(parseWindow('')).toBe(null);
    expect(parseWindow('2pm-8am')).toBe(null);
  });
});

describe('parseSchedule: residential days and the early morning routes', () => {
  it('reads one weekday a week', () => {
    expect(parseSchedule('Monday', '9am-11am').rules).toEqual([rule(1, 9, 11)]);
    expect(parseSchedule('Thursday', '12pm-2pm').rules).toEqual([rule(4, 12, 14)]);
  });
  it('reads Daily, Monday-Friday, and Tuesday-Thursday as Tuesday and Thursday (Zone D on the City\'s maps)', () => {
    expect(parseSchedule('Daily', '4am-7am').rules.map((r) => r[0])).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(parseSchedule('Monday-Friday', '4am-6am').rules).toEqual([1, 2, 3, 4, 5].map((d) => rule(d, 4, 6)));
    expect(parseSchedule('Tuesday-Thursday', '5am-7am').rules).toEqual([rule(2, 5, 7), rule(4, 5, 7)]);
  });
  it('says why a row cannot be read', () => {
    expect(parseSchedule('Someday', '8am-10am').why).toMatch(/day/);
    expect(parseSchedule('Monday', 'noon').why).toMatch(/hours/);
  });
});

describe('sides: the lines are curbs, one per side', () => {
  it('puts N Curson Ave\'s west curb (Monday) on the left and its east curb (Tuesday) on the right', () => {
    const m = matchCurbs([curb(WEST_CURB), curb(EAST_CURB)], [CURSON], { project: xy });
    expect(keepRules(m.sides.get('SEG000022|L'), 177).rules).toEqual([rule(1, 9, 11)]);
    expect(keepRules(m.sides.get('SEG000022|R'), 177).rules).toEqual([rule(2, 9, 11)]);
    expect(compass(CURSON.coords, 'L', xy)).toBe('West');
    expect(compass(CURSON.coords, 'R', xy)).toBe('East');
  });
  it('reads the house numbers, 1000 to 1051, odd on the left', () => {
    expect(ranges(CURSON.props)).toEqual({ n: [1000, 1051], odd: 'L' });
  });
  it('writes the street names for people', () => {
    expect(streetName({ PREDIRABRV: 'N', NAME: 'CURSON', SUFTYPABRV: 'AVE' })).toBe('N Curson Ave');
    expect(streetName({ PREDIRABRV: null, NAME: 'SANTA MONICA', SUFTYPABRV: 'BLVD' })).toBe('Santa Monica Blvd');
  });
});

describe('the City\'s lookup polygons (the cross-check)', () => {
  it('reads their days and hours', () => {
    expect(lookupHour('9:30 a.m.')).toBe('9:30');
    expect(lookupHour('12 p.m.')).toBe(12);
    expect(lookupRule('TUESDAY AND THURSDAY', '5 a.m.', '7 a.m.')).toEqual({ days: [2, 4], from: 5, to: 7 });
    expect(lookupRule('WEDNESDAY', '10 a.m.', '12 a.m.')).toEqual({ days: [3], from: 10, to: 12 });   // sic: noon
    expect(lookupRule('UNKNOWN', '', '')).toBe(null);
  });
});

describe('holidays: weho.org Holiday Parking Enforcement', () => {
  it('lists the 12 holidays, and both days of a weekend holiday', () => {
    expect(Object.keys(HOLIDAYS).filter((d) => d.startsWith('2026')).length).toBe(13);
    expect(HOLIDAYS['2026-07-03']).toBe('Independence Day (observed)');
    expect(HOLIDAYS['2026-07-04']).toBe('Independence Day');
    expect(HOLIDAYS['2026-10-12']).toBe("Indigenous Peoples' Day");
    expect(HOLIDAYS['2027-12-24']).toBe('Christmas Day (observed)');
  });
  it('keeps sweeping on Harvey Milk Day and the day after Thanksgiving', () => {
    expect(HOLIDAYS['2026-05-22']).toBeUndefined();
    expect(HOLIDAYS['2026-11-27']).toBeUndefined();
  });
});

describe('the built data, read by lib/city.js', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`data/west-hollywood/${f}`, ROOT), 'utf8'));
  it('skips Indigenous Peoples\' Day: N Curson Ave\'s west curb is next swept Monday Oct 19, 9 to 11 AM', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-09T19:00:00Z'));   // Friday noon in West Hollywood
    const city = globalThis.makeCity(read('city.json'));
    const curson = read('segments.json').b.find((b) => b.c === 'SEG000022');
    expect(curson.s).toBe('N Curson Ave');
    const west = city.rowsOf(curson).find((r) => r.cnnrightleft === 'L');
    const next = city.core.nextSweep(west);
    expect([next.mo, next.da, next.fromH, next.toH]).toEqual([10, 19, 9, 11]);
  });
});
