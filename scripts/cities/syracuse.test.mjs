// Syracuse, New York: City Code Sec. 15-318(a)(2) (odd/even parking, 24 hour periods from 6 PM, on signed streets) on the
// Census Bureau's streets, with the blocks from where the City's odd/even tickets stand (scripts/cities/syracuse.mjs). The
// street names and ticket locations below are as the City's parking violations and TIGER/Line 2026 write them; the signs are
// the ones read in Google Street View on 2026-12-14 (docs/multi-city/syracuse.md). The last parts check data/syracuse/ when it
// has been built, and read it the way the page does (lib/city.js).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  SWITCH, ALERT, FLAGS, HOLIDAYS, LIST_FROM, LIST_TO, SEASON, DISCLAIMER, ODBL, dayLists, ruleFor, isOddEven, stands, wall, closedParity,
  streetKey, parseLocation, signed, seasonal, nightWinter, MIN_DAYS, RECENT, compass, sidePoint,
} from './syracuse.mjs';
import '../../lib/sweep-core.js';
import '../../lib/city.js';

// local wall time stored as if it were UTC, as the City's layer does
const at = (s) => Date.parse(s + 'Z');

describe('the rule (Sec. 15-318(a)(2))', () => {
  it('24 hour periods from 6 PM, the push at 5 PM, holidays too, towable, side-switching', () => {
    expect(SWITCH).toBe(18);
    expect(ALERT).toBe(17);
    expect(FLAGS).toBe(7);
    expect(HOLIDAYS).toEqual({});
  });
  it('the odd side closes in the periods that begin on even dates (6 PM to 6 PM), the even side in the odd ones', () => {
    expect(ruleFor('odd')).toEqual([-1, 18, 24, 0, 0, 7, 'even']);
    expect(ruleFor('even')).toEqual([-1, 18, 24, 0, 0, 7, 'odd']);
    expect(ruleFor('even', true)).toEqual([-1, 18, 24, 0, 0, 7, 'winterOdd']);
  });
  it('lists every date once, by its parity, from the build to the end of next year', () => {
    const L = dayLists();
    expect(L.odd.length + L.even.length).toBe(396);   // 2026-12-01 to 2027-12-31
    expect(L.odd.every((iso) => +iso.slice(8, 10) % 2 === 1)).toBe(true);
    expect(L.even.every((iso) => +iso.slice(8, 10) % 2 === 0)).toBe(true);
    // fool's days: December 31 and January 1 are both odd, so the even side closes from 6 PM both evenings
    for (const iso of ['2026-12-31', '2027-01-01']) expect(L.odd).toContain(iso);
    expect(L.even).toContain('2027-02-28');
  });
  it('a seasonal sign\'s lists hold the periods that touch November 1 to April 1: from 6 PM October 31 to the one from April 1', () => {
    const L = dayLists();
    expect(SEASON).toEqual({ from: '10-31', to: '04-01', words: 'November 1 to April 1' });
    const all = [...L.winterOdd, ...L.winterEven];
    expect(all.every((iso) => iso.slice(5) >= '10-31' || iso.slice(5) <= '04-01')).toBe(true);
    expect(L.winterOdd).toContain('2027-04-01');
    expect(L.winterOdd).toContain('2027-10-31');
    expect(L.winterEven).not.toContain('2027-04-02');
    expect(L.winterEven).not.toContain('2027-10-30');
  });
  it('runs out on the last day it lists: rebuild for the next year a month before', () => {
    expect(LIST_FROM).toBe('2026-12-01');
    const end = Date.parse(LIST_TO + 'T00:00:00Z');
    expect(Date.now(), `the lists end ${LIST_TO}: rerun scripts/cities/syracuse.mjs with the next year`).toBeLessThan(end - 31 * 864e5);
  });
});

describe('the tickets', () => {
  it('reads the two odd/even codes, and leaves out the ones thrown out', () => {
    expect(isOddEven('ODD/EVEN PARKING APR-OCT CO15-318 (A)2')).toBe(true);
    expect(isOddEven('ODD/EVEN PARKING NOV-MAR CO15-318 (A)2')).toBe(true);
    expect(isOddEven('OVERTIME PRKNG MON-SAT 9AM-6PM CO15-383')).toBe(false);
    expect(stands('Paid In Full')).toBe(true);
    expect(stands('Collections')).toBe(true);
    for (const s of ['Adjudication Dismissed', 'Void Approved', 'Appeal Approved']) expect(stands(s)).toBe(false);
  });
  it('reads the time as Syracuse wall time, and which side the rule closes then', () => {
    // 10:40 AM Tuesday December 15, 2026: the period from 6 PM December 14 (even) allows the even side
    expect(wall(at('2026-12-15T10:40:00'))).toEqual({ iso: '2026-12-15', h: 10, mi: 40, mo: 12, dow: 2 });
    expect(closedParity(wall(at('2026-12-15T10:40:00')))).toBe(1);   // the odd side is closed
    // 6:05 PM: the period from December 15 (odd) allows the odd side
    expect(closedParity(wall(at('2026-12-15T18:05:00')))).toBe(0);
    // 5:59 PM December 15: still the period from December 14
    expect(closedParity(wall(at('2026-12-15T17:59:00')))).toBe(1);
    // fool's days: 9 AM January 1 and 9 AM January 2 both close the even side
    expect(closedParity(wall(at('2027-01-01T09:00:00')))).toBe(0);
    expect(closedParity(wall(at('2027-01-02T09:00:00')))).toBe(0);
  });
  it('reads a ticket\'s block: a hundred or a house number', () => {
    expect(parseLocation('200 WALNUT PL')).toEqual({ n: 200, street: 'WALNUT PL', hundred: true });
    expect(parseLocation('1041 LANCASTER AVE')).toEqual({ n: 1041, street: 'LANCASTER AVE', hundred: false });
    for (const bad of [' UNK', null, ' 400', '600. WALNUT AVE']) expect(parseLocation(bad)).toBe(null);
  });
  it('reads the tickets\' street names and TIGER\'s alike', () => {
    expect(streetKey('FAYETTE ST E')).toBe(streetKey('E Fayette St'));
    expect(streetKey('TOWNSEND ST N')).toBe(streetKey('N Townsend St'));
    expect(streetKey('GENESEE PK DR')).toBe(streetKey('Genesee Park Dr'));
    expect(streetKey('WENDELL TERR')).toBe(streetKey('Wendell Ter'));
    expect(streetKey('SECOND NORTH ST')).toBe(streetKey('2nd North St'));
    expect(streetKey('COLLINGWOOD AVE S')).toBe('S COLLINGWOOD AVE');
    expect(streetKey('FAYETTE ST E')).not.toBe(streetKey('W Fayette St'));
  });
});

describe('which blocks count', () => {
  it(`signed: tickets on ${MIN_DAYS} or more days, one since ${RECENT}`, () => {
    expect(signed({ days: 2, recent: 1 })).toBe(true);
    expect(signed({ days: 1, recent: 1 })).toBe(false);   // Oswego St, 700 block: one ticket stood (and it is signed: below)
    expect(signed({ days: 50, recent: 0 })).toBe(false);   // signs taken down, or enforcement stopped: not sure
  });
  it('a season only when the tickets show it: 10 or more, 95% November to March', () => {
    expect(seasonal({ n: 104, summer: 5 })).toBe(true);    // E Division St, 600 block: "NOVEMBER 1ST TO APRIL 1ST"
    expect(seasonal({ n: 9, summer: 0 })).toBe(false);
    expect(seasonal({ n: 156, summer: 11 })).toBe(false);
  });
  it('downtown\'s overnight program looks like tickets at night in winter only', () => {
    expect(nightWinter({ n: 14, night: 14, summer: 0 })).toBe(true);    // Montgomery St, 300 block
    expect(nightWinter({ n: 1028, night: 227, summer: 565 })).toBe(false);   // Lancaster Ave, 800 block
  });
});

describe('geometry', () => {
  // Lancaster Ave, 800 block (TLID 46573478), drawn north to south: the east curb is on the left
  const LANCASTER = [[-76.123168, 43.036602], [-76.122955, 43.034276]];
  it('names a side by the compass and puts its point on that side', () => {
    expect(compass(LANCASTER, 'L')).toBe('East');
    expect(compass(LANCASTER, 'R')).toBe('West');
    expect(sidePoint(LANCASTER, 'L')[0]).toBeGreaterThan(-76.1231);
  });
});

describe('the built data (data/syracuse/)', () => {
  const read = (f) => { const u = new URL(`../../data/syracuse/${f}`, import.meta.url); return fs.existsSync(u) ? JSON.parse(fs.readFileSync(u, 'utf8')) : null; };
  const data = read('segments.json'), city = read('city.json'), report = read('report.json');
  const block = (c) => data.b.find((x) => x.c === c);
  const sideOf = (b, label) => b.d.find((x) => x[1] === label);
  it.skipIf(!data)('every side has the one rule of its parity, inside Syracuse', () => {
    const names = new Set(Object.keys(data.dates));
    let sides = 0;
    for (const b of data.b) {
      expect(['L', 'R']).toContain(b.o);
      for (const [lng, lat] of b.g) { expect(lng).toBeGreaterThan(-76.21); expect(lng).toBeLessThan(-76.07); expect(lat).toBeGreaterThan(42.98); expect(lat).toBeLessThan(43.09); }
      for (const [side, label, rules] of b.d) {
        sides++;
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        const season = rules[0][6].startsWith('winter');
        expect(rules).toEqual([ruleFor(side === b.o ? 'odd' : 'even', season)]);
        expect(names.has(rules[0][6])).toBe(true);
      }
    }
    expect(data.b.length).toBeGreaterThan(1000);
    expect(sides).toBeGreaterThan(2000);
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  // the signs read in Street View, 2023 to 2025: each sits on the side the data closes on the dates it names
  const SIGNS = [
    ['46573478', 'East', 'odd', 'Lancaster Ave, 800 block'], ['46573457', 'West', 'even', 'Livingston Ave, 700 block'],
    ['658035855', 'Southeast', 'odd', 'Tompkins St, 400 block'], ['46572893', 'West', 'even', 'S Collingwood Ave, 100 block'],
    ['46572893', 'East', 'odd', 'S Collingwood Ave, 100 block'], ['46572374', 'South', 'odd', 'Fordham Rd, 100 block'],
    ['46570389', 'South', 'odd', 'Stolp Ave, 400 block'], ['46569857', 'Southeast', 'odd', 'Whittier Ave, 200 to 300 block'],
    ['46569342', 'Northwest', 'odd', 'E Division St, 600 block'],
  ];
  for (const [c, label, parity, name] of SIGNS) {
    it.skipIf(!data)(`${name}: the ${label.toLowerCase()} curb, signed for ${parity.toUpperCase()} DAYS, is the ${parity} side`, () => {
      const b = block(c);
      expect(b, name).toBeTruthy();
      const s = sideOf(b, label);
      expect(s, `${name}: ${label}`).toBeTruthy();
      expect(s[2][0][6].replace(/^winter/, '').toLowerCase()).toBe(parity === 'odd' ? 'even' : 'odd');
    });
  }
  // Oswego St, 700 block: signed (west curb, EVEN DAYS, Oct 2025) with one ticket that stood in four years: below the threshold,
  // so it is not on the map (the cost of being sure: a signed block the tickets don't show is missing, never wrong)
  it.skipIf(!data)('Oswego St, 700 block, signed but ticketed once, is left out', () => expect(block('46570191')).toBeUndefined());
  it.skipIf(!data)('E Division St, 600 block, signed "NOVEMBER 1ST TO APRIL 1ST", shows the rule November to April only', () => {
    for (const [, , rules] of block('46569342').d) for (const r of rules) expect(r[6]).toMatch(/^winter/);
    for (const [, , rules] of block('46573478').d) for (const r of rules) expect(r[6]).not.toMatch(/^winter/);   // Lancaster Ave: all year
  });
  it.skipIf(!city || !report)('city.json carries the fine, the credit the City asks for and its sources; the report the checks', () => {
    expect(city.tz).toBe('America/New_York');
    expect(city.fine).toBe('$40 to $75');
    expect(city.tow).toBe('sometimes');
    expect(city.holidays).toEqual({});
    expect(city.winter).toEqual({ from: LIST_FROM, to: LIST_TO, start: 18, end: 24, daily: { at: 18, alert: 17, season: 'November 1 to April 1' } });
    expect(city.words.what).toBe('odd/even parking');
    expect(city.credit).toContain('Open Data Syracuse');
    expect(city.credit).toContain(DISCLAIMER);
    expect(city.credit).toMatch(/© OpenStreetMap contributors$/);
    expect(city.sources[0].license).toMatch(/using the parking violations data with attribution is okay/);
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts']) expect(city.words[k]).not.toMatch(/[–—]/);
    expect(data._meta.license).toBe(ODBL);
    expect(report.rule_check.share).toBeGreaterThan(90);   // tickets with a house number on the side the rule closes
    expect(report.rule_check.bySwitchHour['18:00']).toBeGreaterThan(report.rule_check.bySwitchHour['0:00']);
  });
  it.skipIf(!data || !city)('the page reads it: a side closed from 6 PM to 6 PM the next day, the other open until 6 PM', () => {
    const P = globalThis.makeCity(city);
    P.setWinter({ state: 'on', from: LIST_FROM });
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === '46573478'))) });
    const rows = P.rowsOf(blocks[0]);
    const east = rows.find((r) => r.blockside === 'East').dates, west = rows.find((r) => r.blockside === 'West').dates;   // east: odd numbers
    // 10 AM Tuesday December 15, 2026 (EST): the period from 6 PM December 14 (even) allows the even (west) side until 6 PM
    const ten = new Date('2026-12-15T15:00:00Z');
    expect(P.weekAt(ten)).toMatchObject({ state: 'week', park: 'even', iso: '2026-12-14', change: { iso: '2026-12-15' }, next: { park: 'odd' } });
    expect(P.weekSide(east, ten).closed).toMatchObject({ iso: '2026-12-14', next: '2026-12-15', end: new Date('2026-12-15T23:00:00Z') });
    expect(P.weekSide(west, ten)).toMatchObject({ closed: null, next: { iso: '2026-12-15', start: new Date('2026-12-15T23:00:00Z'), end: new Date('2026-12-16T23:00:00Z') } });
    // the 31st and the 1st, both odd: the even (west) side closed from 6 PM December 31 to 6 PM January 2, as one closing
    expect(P.weekSide(west, new Date('2027-01-01T01:00:00Z')).closed).toMatchObject({ iso: '2026-12-31', next: '2027-01-02', end: new Date('2027-01-02T23:00:00Z') });
    expect(P.weekSide(east, new Date('2027-01-01T01:00:00Z')).next).toMatchObject({ iso: '2027-01-02' });
    // a holiday changes nothing: 10 AM Christmas Day (the period from December 24, even) closes the east side
    expect(P.weekSide(east, new Date('2026-12-25T15:00:00Z')).closed).toMatchObject({ iso: '2026-12-24' });
  });
});
