// scripts/cities/minneapolis.mjs: reading the City's curb side days and its snow emergency banner, placing the curb side polygons on
// the centerline, and the built data/minneapolis/ (each side's day of a snow emergency, applied only while the City declares one).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { closedDays, streetName, placeName, snowNotices, emergencyAt, polyIndex, placeSides, seasonLists, sideRules, DAY_AT, compass,
  notStreet, SEQUENCE, SEASON, FLAGS, BOTH } from './minneapolis.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));
const fixture = (f) => fs.readFileSync(new URL(`fixtures/winter/${f}`, import.meta.url), 'utf8');

// Metres to degrees around Minneapolis (44.98 N), for drawing test streets and curbs
const KX = Math.cos(44.98 * Math.PI / 180) * 111320, KY = 111132;
const at = (x, y) => [-93.27 + x / KX, 44.98 + y / KY];
const rect = (x0, y0, x1, y1) => [[at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), at(x0, y0)]];
const poly = (id, days, rings) => ({ type: 'Feature', properties: { OBJECTID: id, DAY1: days[0], DAY2: days[1], DAY3: days[2] }, geometry: { type: 'Polygon', coordinates: rings } });

describe('the City\'s words', () => {
  it('reads a curb side\'s days: 0 is no parking that day', () => {
    expect(closedDays({ DAY1: 0, DAY2: 1, DAY3: 1 })).toEqual([1]);   // a snow emergency route
    expect(closedDays({ DAY1: 1, DAY2: 0, DAY3: 1 })).toEqual([2]);   // the even side, or a parkway
    expect(closedDays({ DAY1: 1, DAY2: 1, DAY3: 0 })).toEqual([3]);   // the odd side
    expect(closedDays({ DAY1: 1, DAY2: 0, DAY3: 0 })).toEqual([2, 3]);
    expect(() => closedDays({ DAY1: 2, DAY2: 1, DAY3: 1 })).toThrow(/changed shape/);
    expect(() => closedDays({ DAY1: 1, DAY2: null, DAY3: 1 })).toThrow(/changed shape/);
  });
  it('writes a street as people do', () => {
    expect(streetName('41ST AVE S')).toBe('41st Ave S');
    expect(streetName('EAST MINNEHAHA PKWY')).toBe('East Minnehaha Pkwy');
    expect(streetName('7 1/2 ST S')).toBe('7 1/2 St S');
    expect(streetName('THE MALL')).toBe('The Mall');
    expect(streetName('MCKINLEY ST NE')).toBe('McKinley St NE');
    expect(streetName('WEST LAKE OF THE ISLES PKWY')).toBe('West Lake of the Isles Pkwy');
    expect(streetName('')).toBe('');
    expect(placeName('Longfellow')).toBe('Longfellow');
    expect(placeName('Cedar - Isles - Dean')).toBe('Cedar-Isles-Dean');
    expect(placeName('Bryn - Mawr')).toBe('Bryn Mawr');
    expect(placeName('Near - North')).toBe('Near North');
  });
  it('leaves out the centerline\'s freeways, ramps, private drives and connectors', () => {
    expect(notStreet({ F_CLASS: 'A10', STREETALL: 'INTERSTATE 35W' })).toBe(true);
    expect(notStreet({ F_CLASS: 'A63', STREETALL: 'EB I394 TO PENN AVE S' })).toBe(true);
    expect(notStreet({ F_CLASS: 'A25', STREETALL: 'HIGHWAY 62' })).toBe(true);
    expect(notStreet({ F_CLASS: 'A40', STREETALL: '12TH ST N TO 11TH ST N' })).toBe(true);
    expect(notStreet({ F_CLASS: 'A25', STREETALL: 'OLSON MEMORIAL HWY' })).toBe(false);
    expect(notStreet({ F_CLASS: 'A40', STREETALL: 'TOWNES RD' })).toBe(false);
  });
});

describe('the City\'s snow emergency banner (the switch\'s source)', () => {
  const dec2020 = snowNotices(fixture('minneapolis-notices-2020-12-23.json'));
  const today = snowNotices(fixture('minneapolis-notices-2026-12-14.json'));
  const ct = (s) => Date.parse(s + '-06:00');   // Central time, winter
  it('reads each snow-emergency entry: its window, its words and the day it names', () => {
    expect(today).toEqual([expect.objectContaining({ text: 'A snow emergency is not currently in effect. Normal parking rules apply.', day: 0, declared: false })]);
    expect(dec2020.map((n) => [n.day, n.declared])).toEqual([[1, true], [1, false], [2, false], [2, false], [3, false]]);
    expect(dec2020[0]).toMatchObject({ publish: ct('2020-12-23T14:58:00'), expire: ct('2020-12-23T21:00:00'), text: 'The City has declared a Snow Emergency. Day 1 rules begin at 9 p.m. tonight.' });
    expect(snowNotices('not json')).toEqual([]);
    expect(snowNotices({ notices: [{ id: 'alert-40917', html: '<p>Spring street sweeping is underway.</p>' }] })).toEqual([]);
  });
  it('says on from Day 1 while the entries run, none once they have run out or say so', () => {
    expect(emergencyAt(today, ct('2026-12-14T23:00:00'))).toEqual({ state: 'none', text: 'A snow emergency is not currently in effect. Normal parking rules apply.' });
    for (const t of ['2020-12-23T15:00:00', '2020-12-23T22:00:00', '2020-12-24T09:00:00', '2020-12-24T21:00:00', '2020-12-25T19:59:00'])
      expect(emergencyAt(dec2020, ct(t)), t).toMatchObject({ state: 'on', from: '2020-12-23' });
    expect(emergencyAt(dec2020, ct('2020-12-24T09:00:00')).text).toMatch(/^Snow Emergency Day 2 rules are in effect/);
    expect(emergencyAt(dec2020, ct('2020-12-25T20:01:00'))).toMatchObject({ state: 'none', ended: true });
    // before the first entry is shown: nothing to read
    expect(emergencyAt(dec2020, ct('2020-12-23T14:00:00')).state).toBe(null);
  });
  it('tells Day 1 from any of the entries, a declaration for a later day included', () => {
    const only = (n) => [n];
    const decl = { publish: ct('2026-03-14T14:00:00'), expire: ct('2026-03-15T21:00:00'), day: null, declared: true, text: 'The City has declared a Snow Emergency. Parking rules begin at 9 p.m. Sunday.' };
    expect(emergencyAt(only(decl), ct('2026-03-14T15:00:00'))).toMatchObject({ state: 'on', from: '2026-03-15' });
    expect(emergencyAt(only({ ...decl, text: 'The City has declared a Snow Emergency. Rules begin at 9 p.m. tomorrow.' }), ct('2026-03-14T15:00:00')).from).toBe('2026-03-15');
    expect(emergencyAt(only({ ...decl, text: 'The City has declared a Snow Emergency.' }), ct('2026-03-14T15:00:00')).state).toBe(null);   // can't tell its day
    // a Day 1 entry that says its rules begin expires when they do
    expect(emergencyAt(only({ ...decl, day: 1, text: 'Day 1 rules begin at 9 p.m.' }), ct('2026-03-14T15:00:00')).from).toBe('2026-03-15');
    // only Day 2's entry: Day 1 was the day before
    expect(emergencyAt(only({ publish: ct('2026-03-16T08:00:00'), expire: ct('2026-03-16T20:00:00'), day: 2, declared: false, text: 'Snow Emergency Day 2 rules are in effect.' }), ct('2026-03-16T09:00:00')).from).toBe('2026-03-15');
    expect(emergencyAt([], Date.now()).state).toBe(null);
  });
});

describe('placing the curb sides', () => {
  // an east-west street along y = 0 from x = 0 to 100, its north curb (left of the line) Day 2, its south curb Day 3
  const north = poly(1, [1, 0, 1], rect(-5, 0.5, 105, 8)), south = poly(2, [1, 1, 0], rect(-5, -8, 105, -0.5));
  const index = polyIndex([north, south]);
  const line = [at(0, 0), at(100, 0)];
  it('takes each side\'s days from the polygon beside it, left and right of the line as drawn', () => {
    const s = placeSides(line, index);
    expect(s.L).toMatchObject({ days: [2], polys: [1] });
    expect(s.R).toMatchObject({ days: [3], polys: [2] });
    const back = placeSides([...line].reverse(), index);
    expect(back.L.days).toEqual([3]);
    expect(back.R.days).toEqual([2]);
    expect(compass(line, 'L')).toBe('North');
    expect(compass(line, 'R')).toBe('South');
  });
  it('leaves out a side with no polygon, or with polygons that disagree', () => {
    expect(placeSides(line, polyIndex([north])).R.days).toBe(null);
    const split = polyIndex([poly(1, [1, 0, 1], rect(-5, 0.5, 50, 8)), poly(3, [0, 1, 1], rect(50, 0.5, 105, 8)), south]);
    expect(placeSides(line, split).L).toMatchObject({ days: null, mixed: true });
  });
});

describe('the rules', () => {
  it('lists the season in two lists under the 96 dates a saved alert keeps, through Day 3 of a declaration on its last day', () => {
    const { s1, s2 } = seasonLists();
    expect(s1[0]).toBe(SEASON.from);
    expect(s2[0]).toBe(SEASON.split);
    expect(s2.at(-1)).toBe('2027-05-02');
    expect(s1.length).toBeLessThanOrEqual(96);
    expect(s2.length).toBeLessThanOrEqual(96);
  });
  it('gives a side its day twice, once per list, closing both sides on a snow emergency route', () => {
    expect(sideRules([1], [1])).toEqual([[-1, 21, 8, 0, 0, FLAGS | BOTH, 's1', 0, 0, 1], [-1, 21, 8, 0, 0, FLAGS | BOTH, 's2', 0, 0, 1]]);
    expect(sideRules([2], [])).toEqual([[-1, 8, 20, 0, 0, FLAGS, 's1', 0, 0, 2], [-1, 8, 20, 0, 0, FLAGS, 's2', 0, 0, 2]]);
    expect(SEQUENCE.map((s) => [s.from, s.to])).toEqual([[21, 8], [8, 20], [8, 20]]);
  });
});

// the data, once built (data/minneapolis/ is committed when the city goes public)
const built = fs.existsSync(new URL('data/minneapolis/segments.json', ROOT));
describe.skipIf(!built)('the built data', () => {
  const seg = built && read('data/minneapolis/segments.json'), city = built && read('data/minneapolis/city.json'), report = built && read('data/minneapolis/report.json');
  it('carries every side\'s day, both sides on a route or parkway, the even side Day 2 and the odd side Day 3', () => {
    expect(seg.b.length).toBeGreaterThan(11000);
    const ids = new Set();
    for (const b of seg.b) {
      expect(ids.has(b.c), b.c).toBe(false); ids.add(b.c);
      expect(b.g.length).toBeGreaterThanOrEqual(2);
      for (const [lr, label, rules] of b.d) {
        expect(['L', 'R']).toContain(lr);
        expect(label).toMatch(/^(North|South|East|West)(east|west)?$/);
        for (const r of rules) {
          expect(r.length).toBe(DAY_AT + 1);
          expect([1, 2, 3]).toContain(r[DAY_AT]);
          expect([r[1], r[2]]).toEqual([SEQUENCE[r[DAY_AT] - 1].from, SEQUENCE[r[DAY_AT] - 1].to]);
          expect(r[5] & FLAGS).toBe(FLAGS);
          const other = b.d.find((s) => s[0] !== lr);
          expect(Boolean(r[5] & BOTH), `${b.c} ${lr}`).toBe(!!other && other[2].some((x) => x[DAY_AT] === r[DAY_AT]));
        }
        // a side closing Day 2 only or Day 3 only is the even or the odd side (o: the odd side's L or R)
        const days = [...new Set(rules.map((r) => r[DAY_AT]))];
        const other = b.d.find((s) => s[0] !== lr), odays = other ? [...new Set(other[2].map((r) => r[DAY_AT]))] : [];
        if (days.join() === '3' && odays.join() === '2') expect(b.o).toBe(lr);
        if (days.join() === '2' && odays.join() === '3') expect(b.o).not.toBe(lr);
      }
    }
    expect(Object.keys(seg.dates)).toEqual(['s1', 's2']);
  });
  it('agrees with the City\'s addresses and tickets, and with its Public Works route flag', () => {
    expect(report.checks.addresses.oddSideAgrees).toBeGreaterThan(99);
    expect(report.checks.addresses.dayAgrees.pct).toBeGreaterThan(98);
    for (const e of report.checks.tags.emergencies.filter((x) => /^2025/.test(x.declared))) for (const d of ['1', '2', '3']) expect(e.byDay[d].onTheBlock, `${e.name} day ${d}`).toBeGreaterThan(95);
    expect(report.snowEmergencyRoutes.flagY / report.snowEmergencyRoutes.blocks).toBeGreaterThan(0.95);
  });
  it('is a declared sequence of days in city.json, credited and dated', () => {
    expect(city.winter).toMatchObject({ declared: true, from: SEASON.from, to: SEASON.to, alert: 20, sequence: SEQUENCE });
    expect(city.credit).toMatch(/City of Minneapolis/);
    expect(city.sources[0].license).toMatch(/CC0|waived all copyright/);
    expect(read('data/minneapolis/winter.json').state).toMatch(/^(waiting|on|paused)$/);
  });
});
