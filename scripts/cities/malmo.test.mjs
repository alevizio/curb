// scripts/cities/malmo.mjs: the City's miljöparkering lines (opendata.malmo.se, Miljöparkering) read into CURB's rules, real rows.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { hourOf, ruleOf, wordsOf, sideDays, monthDates, tupleOf, areaName, areasOf, areaAt, waysOf, xy, FINE, TERMS_SV, MAX_D, COS_MIN, STEP } from './malmo.mjs';
import { matchCurbs } from './santa-monica.mjs';
import { buildBlocks } from './stockholm.mjs';

// gid 3938509 (in force 5 December 2016): a parking ban sign's line, the 7th of every month, 12 to 4 PM
const ROW_7 = { gid: 3938509, value: 'Förbud mot att parkera fordon', copy_value: 'Parkering  förbjuden  klockan 12.00 - 16.00  den 7:e i månaden.', tid: '1200 - 1600', day: '7' };
// an evening one, on a paid street: the 22nd, 6 to 10 PM
const ROW_22 = { value: 'Parkering, service, avgift', copy_value: 'Parkering  förbjuden klockan 18.00 - 22.00  den 22:a i månaden.', tid: '1800 - 2200', day: '22' };
// Bennets väg (gid 3938520 and 3938521): one order for both sides, the 11th on the south side and the 12th on the north
const BENNETS = 'Parkering förbjuden klockan 12.00 - 16.00 den 11:e i månaden på den södra sidan markerade sträckan klockan 12.00 - 16.00 den 12:e i månaden på den norra sidan markerade sträckan.';

describe('a line\'s rule', () => {
  it('reads the City\'s fields: "1200 - 1600" and "7"', () => {
    expect(hourOf('0800')).toBe(8); expect(hourOf('1630')).toBe('16:30'); expect(hourOf('2400')).toBe(24);
    expect(hourOf('2460')).toBeNull(); expect(hourOf('8')).toBeNull(); expect(hourOf('')).toBeNull();
    expect(ruleOf(ROW_7)).toEqual({ day: 7, from: 12, to: 16 });
    expect(ruleOf(ROW_22)).toEqual({ day: 22, from: 18, to: 22 });
    expect(ruleOf({ ...ROW_7, tid: '1200' }).why).toMatch(/hours/);
    expect(ruleOf({ ...ROW_7, day: '32' }).why).toMatch(/day/);
    expect(ruleOf({ ...ROW_7, day: '' }).why).toMatch(/day/);
  });
  it('reads the order\'s own words, to check the fields: one day and one window, else nothing', () => {
    expect(wordsOf(ROW_7.copy_value)).toEqual({ day: 7, from: 12, to: 16 });
    expect(wordsOf(ROW_22.copy_value)).toEqual({ day: 22, from: 18, to: 22 });
    expect(wordsOf('Parkering förbjuden 16:e dagen i månaden klockan 12.00 - 16.00.')).toEqual({ day: 16, from: 12, to: 16 });
    expect(wordsOf(BENNETS)).toBeNull();   // two days, one for each side
    expect(wordsOf('Parkering förbjuden klockan 08.00 - 12.00 den 16:e oktober.')).toBeNull();
    expect(wordsOf('Parkering förbjuden vardag före sön- helgdag klockan 08.00 - 15.00')).toBeNull();
  });
});

describe('dates', () => {
  it('lists a day of the month, month after month, from the build day; a month without it has none', () => {
    expect(monthDates(7, '2026-12-15', '2027-03-31')).toEqual(['2027-01-07', '2027-02-07', '2027-03-07']);
    expect(monthDates(20, '2026-12-15', '2027-02-28')).toEqual(['2026-12-20', '2027-01-20', '2027-02-20']);
    expect(monthDates(15, '2026-12-15', '2027-01-31')).toEqual(['2026-12-15', '2027-01-15']);   // today's, its window may still come
    expect(monthDates(30, '2027-01-01', '2027-04-30')).toEqual(['2027-01-30', '2027-03-30', '2027-04-30']);   // no 30 February
    expect(monthDates(29, '2028-01-01', '2028-03-31')).toEqual(['2028-01-29', '2028-02-29', '2028-03-29']);   // a leap year
  });
  it('writes a rule on listed dates, held on holidays and weekends (flag 1), its list stored once', () => {
    const lists = {};
    expect(tupleOf(ruleOf(ROW_7), lists, '2026-12-15', '2027-12-31')).toEqual([-1, 12, 16, 0, 0, 1, 'd7']);
    expect(tupleOf(ruleOf({ ...ROW_7, tid: '0800 - 1200' }), lists, '2026-12-15', '2027-12-31')).toEqual([-1, 8, 12, 0, 0, 1, 'd7']);
    expect(Object.keys(lists)).toEqual(['d7']);
    expect(lists.d7).toHaveLength(12);
  });
});

describe('places and names', () => {
  it('writes a delområde\'s name as Malmö does', () => {
    expect(areaName('MÖLLEVÅNGEN')).toBe('Möllevången');
    expect(areaName('GAMLA STADEN')).toBe('Gamla staden');
    expect(areaName('NORRA SOFIELUND')).toBe('Norra Sofielund');
    expect(areaName('VÄSTRA HAMNEN')).toBe('Västra hamnen');
    expect(areaName('SOFIELUNDS INDUSTRIOMR.')).toBe('Sofielunds industriområde');
    expect(areaName('ROSENGÅRD CENTRUM')).toBe('Rosengård centrum');
  });
  it('reads the City\'s delområden (TopoJSON) and finds a point\'s', () => {
    // a square of one arc, quantized: (0,0) to (10,10) in units of 0.001°, from 13.0 E, 55.6 N
    const topo = { type: 'Topology', transform: { scale: [0.001, 0.001], translate: [13.0, 55.6] }, arcs: [[[0, 0], [10, 0], [0, 10], [-10, 0], [0, -10]]],
      objects: { d: { type: 'GeometryCollection', geometries: [{ type: 'Polygon', arcs: [[0]], properties: { delomr: 'DAVIDSHALL' } }] } } };
    const areas = areasOf(topo);
    expect(areas[0].name).toBe('Davidshall');
    expect(areaAt([13.005, 55.605], areas)).toBe('Davidshall');
    expect(areaAt([13.02, 55.605], areas)).toBe('');
  });
  it('keeps named streets apart from a car park\'s aisles and roads with no name', () => {
    const way = (id, tags, nodes) => ({ type: 'way', id, tags, nodes, geometry: nodes.map((n) => ({ lon: 13 + n / 1e4, lat: 55.6 })) });
    const { streets, others } = waysOf([way(1, { highway: 'residential', name: 'Bergsgatan' }, [1, 2]), way(2, { highway: 'service', service: 'parking_aisle', name: 'P-hus' }, [3, 4]),
      way(3, { highway: 'service' }, [5, 6]), way(1, { highway: 'residential', name: 'Bergsgatan' }, [1, 2])]);
    expect(streets.map((w) => w.name)).toEqual(['Bergsgatan']);
    expect(others.map((w) => w.id)).toEqual([2, 3]);
  });
  it('puts a line on its side of the street, and leaves one along a road with no name there', () => {
    // a street running east along 55.6 N (Bergsgatan), a car park aisle 30 m south of it, and a line 4 m north of the street
    const ways = [{ id: 1, name: 'Bergsgatan', highway: 'residential', nodes: [1, 2], coords: [[13.0, 55.6], [13.002, 55.6]] }];
    const aisle = [{ id: 2, name: '', highway: 'service', nodes: [3, 4], coords: [[13.0, 55.59973], [13.002, 55.59973]] }];
    const blocks = [...buildBlocks(ways), ...buildBlocks(aisle).map((b) => ({ ...b, id: 'u' + b.id }))];
    const north = { id: 'n', coords: [[[13.0005, 55.600036], [13.0015, 55.600036]]], rules: [ruleOf(ROW_7)], label: 'n' };
    const lot = { id: 'p', coords: [[[13.0005, 55.59976], [13.0015, 55.59976]]], rules: [ruleOf(ROW_7)], label: 'p' };
    const m = matchCurbs([north, lot], blocks, { maxD: MAX_D, cosMin: COS_MIN, step: STEP, project: xy });
    expect([...m.sides.keys()].sort()).toEqual(['o1-2|L', 'uo3-4|L']);   // left looking east is north; the lot's line stays on the aisle
    expect(m.sides.get('o1-2|L').len).toBeGreaterThan(55);
  });
});

describe('the City\'s facts', () => {
  it('writes the fine the English way, sign first, and Malmö\'s word for the rule in Swedish', () => {
    expect(FINE).toBe('SEK 800');
    expect(TERMS_SV).toMatchObject({ servicetid: 'miljöparkering', servicetiden: 'miljöparkeringen', servicetider: 'miljöparkeringar' });
  });
});

describe('an order that gives each side its day', () => {
  it('reads each side\'s day from the order\'s words: Bennets väg, the 11th south and the 12th north (its sign, June 2022)', () => {
    expect(sideDays(BENNETS)).toEqual({ South: 11, North: 12 });
    expect(sideDays(ROW_7.copy_value)).toBeNull();
  });
});

// The page's time core (lib/city.js) on Malmö's monthly dates: a side swept on the 9th, read on 15 December, comes next on 9 January.
// Its list starts on the build month's 1st, so December counts as swept: a countdown, not "No sweeping until January" (a list
// starting on the build day left December and November without a date, two months in a row: off season, 623 sides)
describe('the page on a day of the month', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('keeps the countdown to next month\'s date, never off season, through February\'s missing 30th', async () => {
    await import('../../lib/sweep-core.js'); await import('../../lib/city.js');
    const city = globalThis.makeCity({ id: 'testmo', tz: 'Europe/Stockholm', center: [55.6, 13.0], zoom: 15, bounds: [[55.55, 12.9], [55.62, 13.09]], holidays: {}, holidayRule: 'all' });
    const lists = {}, rule = (day) => tupleOf({ day, from: 8, to: 12 }, lists, '2026-12-01', '2027-12-31');
    const block = { c: 'o1-2', s: 'Kapellgatan', l: 'A - B', g: [[13.0, 55.6], [13.001, 55.6]], d: [['L', 'East side', [rule(9)]], ['R', 'West side', [rule(30)]]] };
    for (const r of block.d.flatMap((d) => d[2])) r[6] = lists[r[6]];
    const [d9, d30] = city.rowsOf(block);
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
    let n = city.core.nextSweep(d9);
    expect([n.y, n.mo, n.da, n.fromH]).toEqual([2027, 1, 9, 8]);
    expect(city.core.offSeason([d9], n)).toBeNull();
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
    n = city.core.nextSweep(d30);
    expect([n.mo, n.da]).toEqual([3, 30]);
    expect(city.core.offSeason([d30], n)).toBeNull();
  });
});
