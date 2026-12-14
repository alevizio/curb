// Duluth, Minnesota: City Code Sec. 33-97.8 (alternate side parking by the City's weekly calendar, Sunday 4 to 8 PM
// changeover) on the Census Bureau's streets (scripts/cities/duluth.mjs). The calendar rows are the City's, typed from its
// page; the TIGER/Line rows below are real (TIGER/Line 2026, St. Louis County, read 2026-12-14), trimmed to the fields the
// build reads. The last parts check data/duluth/ when it has been built, and read it the way the page does (lib/city.js).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  CALENDAR, CHANGE, FLAGS, HOLIDAYS, MATCH_M, MIN_BLOCK_M, rulesFor, calendarDays, calendarWeeks, weekLists, designation, samples,
  compass, sidePoint, lineLength,
} from './duluth.mjs';
import { tigerOdd } from './rochester-mn.mjs';
import '../../lib/sweep-core.js';
import '../../lib/city.js';

// E 5th St, N 16th Ave E to N 17th Ave E (TLID 163212434): drawn southwest to northeast, odd numbers on the left (uphill)
const FIFTH = { rows: [{ TLID: 163212434, FULLNAME: 'E 5th St', LFROMHN: '1601', LTOHN: '1699', RFROMHN: '1600', RTOHN: '1698' }],
  g: [[-92.083831, 46.805584], [-92.082498, 46.806475]] };
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekdayOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

describe('the City\'s calendar', () => {
  const days = calendarDays(), { weeks, disagreements } = calendarWeeks(days);
  it('lists every date from November 1, 2026 to October 31, 2027 once', () => {
    expect(days.size).toBe(365);
    expect([...days.keys()][0]).toBe('2026-11-01');
    expect([...days.keys()].pop()).toBe('2027-10-31');
  });
  it('still has a month to run: type the City\'s next calendar into CALENDAR before this fails', () => {
    const last = [...days.keys()].pop(), today = new Date().toISOString().slice(0, 10);
    expect(today < shift(last, -30), `the calendar runs out on ${last}: type the City's next rows from its Alternate Side Parking page`).toBe(true);
  });
  it('names Monday to Sunday weeks that alternate, as the rows say', () => {
    expect(weeks.length).toBe(53);
    const at = (monday) => weeks.find((w) => w.monday === monday).park;
    expect(at('2026-12-14')).toBe('EVEN');   // "14th-20th: EVEN Parking"
    expect(at('2026-12-21')).toBe('ODD');
    expect(at('2026-12-28')).toBe('EVEN');   // "28th-31st" and January "1st-3rd: EVEN Parking"
    expect(at('2027-01-25')).toBe('EVEN');
    expect(at('2027-02-01')).toBe('ODD');
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].park).not.toBe(weeks[i - 1].park);
    expect(weeks.every((w) => weekdayOf(w.monday) === 1 && weekdayOf(w.sunday) === 0)).toBe(true);
  });
  it('reads May 31, 2027 by its week: the row "24th-31st: ODD" runs Monday to Monday', () => {
    expect(CALENDAR['2027-05'].at(-1)).toEqual([24, 31, 'ODD']);
    expect(disagreements).toEqual([{ date: '2027-05-31', calendar: 'ODD', week: 'EVEN', weekOf: '2027-05-31' }]);
  });
  it('fails on a calendar whose weeks don\'t alternate or whose days repeat', () => {
    expect(() => calendarWeeks(calendarDays({ '2026-12': [[1, 6, 'EVEN'], [7, 13, 'EVEN'], [14, 31, 'ODD']] }))).toThrow(/both EVEN/);
    expect(() => calendarDays({ '2026-12': [[1, 6, 'EVEN'], [6, 31, 'ODD']] })).toThrow(/twice/);
    expect(() => calendarDays({ '2026-12': [[1, 6, 'EVEN'], [8, 31, 'ODD']] })).toThrow(/gap/);
  });
  it('lists each week as its Sunday before (from 8 PM), Monday to Saturday, and its Sunday (to 4 PM)', () => {
    const L = weekLists(weeks, days);
    expect(L.evenWeekEve).toContain('2026-12-13');
    for (let d = 14; d <= 19; d++) expect(L.evenWeek).toContain(`2026-12-${d}`);
    expect(L.evenWeekEnd).toContain('2026-12-20');
    expect(L.oddWeekEve).toContain('2026-12-20');
    expect(L.evenWeek).not.toContain('2026-12-20');
    // the Memorial Day week: the EVEN week starts at 8 PM on Sunday May 30
    expect(L.evenWeekEve).toContain('2027-05-30');
    expect(L.oddWeekEnd).toContain('2027-05-30');
    expect(L.evenWeek).toContain('2027-05-31');
    // only the calendar's own dates: the first Sunday ends an ODD week, the last one too
    expect(L.oddWeekEnd[0]).toBe('2026-11-01');
    expect(L.oddWeekEnd.at(-1)).toBe('2027-10-31');
    expect(Object.values(L).flat().every((iso) => days.has(iso))).toBe(true);
  });
});
describe('the rule (Sec. 33-97.8)', () => {
  it('closes a side from 8 PM Sunday to 4 PM the next Sunday, holidays too, towable, a no parking rule', () => {
    expect(CHANGE).toEqual({ from: 16, to: 20 });
    expect(FLAGS).toBe(35);
    expect(HOLIDAYS).toEqual({});
    expect(rulesFor('odd')).toEqual([[-1, 20, 24, 0, 0, 35, 'evenWeekEve'], [-1, 0, 24, 0, 0, 35, 'evenWeek'], [-1, 0, 16, 0, 0, 35, 'evenWeekEnd']]);
    expect(rulesFor('even').map((r) => r[6])).toEqual(['oddWeekEve', 'oddWeek', 'oddWeekEnd']);
  });
});

describe('streets', () => {
  it('a block takes the City\'s designation half of its samples share', () => {
    expect(designation(['Y', 'Y', 'N'])).toBe('Y');
    expect(designation(['none', 'none', 'Y', null])).toBe('none');
    expect(designation(['Y', null, null, null])).toBe(null);   // mostly no City street within reach
    expect(designation(['Y', 'N'])).toBe(null);                 // a tie
    expect(designation([])).toBe(null);
    expect(MATCH_M).toBe(15);
  });
  it('TIGER\'s rows: E 5th St has its odd numbers on the left', () => {
    expect(tigerOdd(FIFTH.rows)).toBe('L');
  });
  it('labels the sides of a block drawn southwest to northeast: left Northwest, right Southeast', () => {
    expect(compass(FIFTH.g, 'L')).toBe('Northwest');
    expect(compass(FIFTH.g, 'R')).toBe('Southeast');
    const [lng, lat] = sidePoint(FIFTH.g, 'L');
    expect(lat).toBeGreaterThan(46.80603);   // uphill of the street's middle
    expect(lng).toBeLessThan(-92.08316);
    expect(Math.round(lineLength(FIFTH.g))).toBe(142);
    expect(lineLength(FIFTH.g)).toBeGreaterThan(MIN_BLOCK_M);
  });
  it('samples a line every 5 m inside its ends, or its middle when short', () => {
    expect(samples(FIFTH.g).length).toBe(27);
    expect(samples([[-92.08, 46.8], [-92.08, 46.80005]]).length).toBe(1);
  });
});

describe('data/duluth/', () => {
  const read = (f) => { const u = new URL(`../../data/duluth/${f}`, import.meta.url); return fs.existsSync(u) ? JSON.parse(fs.readFileSync(u, 'utf8')) : null; };
  const data = read('segments.json'), city = read('city.json'), report = read('report.json');
  it.skipIf(!data)('segments.json holds the week rules on the six lists, inside Duluth', () => {
    expect(data.dates).toEqual(weekLists());
    let sides = 0;
    for (const b of data.b) {
      expect(['L', 'R']).toContain(b.o);
      for (const [lng, lat] of b.g) { expect(lng).toBeGreaterThan(-92.32); expect(lng).toBeLessThan(-91.9); expect(lat).toBeGreaterThan(46.63); expect(lat).toBeLessThan(46.9); }
      for (const [side, label, rules] of b.d) {
        sides++;
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        expect(rules).toEqual(rulesFor(side === b.o ? 'odd' : 'even'));
      }
    }
    expect(data.b.length).toBeGreaterThan(2500);
    expect(sides).toBeGreaterThan(5000);
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  it.skipIf(!data)('E 5th St, N 16th Ave E to N 17th Ave E: the uphill (odd) curb closes in EVEN weeks', () => {
    const b = data.b.find((x) => x.c === '163212434');
    expect(b).toMatchObject({ s: 'E 5th St', l: 'N 16th Ave E - N 17th Ave E', n: [1600, 1699], o: 'L' });
    expect(b.d.map(([s, label]) => [s, label])).toEqual([['L', 'Northwest'], ['R', 'Southeast']]);
  });
  it.skipIf(!city || !report)('city.json carries the fine, the tow and the sources; report.json each block\'s parity source', () => {
    expect(city.tz).toBe('America/Chicago');
    expect(city.fine).toBe('$36');
    expect(city.tow).toBe('sometimes');
    expect(city.holidays).toEqual({});
    expect(city.winter).toBeUndefined();
    expect(city.sources.find((s) => /TIGER/.test(s.name)).license).toMatch(/Census Bureau/);
    expect(city.sources.find((s) => /One_Way_Street_Map/.test(s.name)).license).toMatch(/No license stated/);
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts']) expect(city.words[k]).not.toMatch(/[–—]/);
    const published = Object.values(report.parity.sources).flat();
    expect(published.length).toBe(data.b.length);
    expect(new Set(published)).toEqual(new Set(data.b.map((b) => b.c)));
    expect(report.calendar.disagreements.map((d) => d.date)).toEqual(['2027-05-31']);
  });
  it.skipIf(!data || !city)('the page reads it: a side closed all week, the other until Sunday 8 PM, both free 4 to 8 PM', () => {
    const P = globalThis.makeCity(city);
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === '163212434'))) });
    const rows = P.rowsOf(blocks[0]), side = (lr) => rows.filter((r) => r.cnnrightleft === lr);
    const next = (lr, at) => side(lr).map((r) => P.core.nextSweep(r, new Date(at))).filter(Boolean).sort((a, b) => a.start - b.start)[0];
    const iso = (d) => d.toISOString();
    // 10 AM Monday December 14, 2026 (CST): an EVEN week, so the uphill odd side is closed today (and all week)
    let n = next('L', '2026-12-14T16:00:00Z');
    expect([iso(n.start), iso(n.end)]).toEqual(['2026-12-14T06:00:00.000Z', '2026-12-15T06:00:00.000Z']);
    // the even side is legal until 8 PM Sunday December 20
    n = next('R', '2026-12-14T16:00:00Z');
    expect(iso(n.start)).toBe('2026-12-21T02:00:00.000Z');
    // Sunday December 20, 3 PM: the odd side is still closed until 4 PM
    n = next('L', '2026-12-20T21:00:00Z');
    expect(iso(n.end)).toBe('2026-12-20T22:00:00.000Z');
    // 5 PM, the changeover: the odd side's next closing is the next EVEN week's (from 8 PM Sunday December 27), the even side's tonight
    expect(iso(next('L', '2026-12-20T23:00:00Z').start)).toBe('2026-12-28T02:00:00.000Z');
    expect(iso(next('R', '2026-12-20T23:00:00Z').start)).toBe('2026-12-21T02:00:00.000Z');
    // Christmas, in an ODD week: the even side is closed all day all the same
    n = next('R', '2026-12-25T18:00:00Z');
    expect([iso(n.start), iso(n.end)]).toEqual(['2026-12-25T06:00:00.000Z', '2026-12-26T06:00:00.000Z']);
    // March 14, 2027, the Sunday clocks spring forward: the odd side opens at 4 PM CDT, the even side closes at 8 PM CDT
    expect(iso(next('L', '2027-03-14T18:00:00Z').end)).toBe('2027-03-14T21:00:00.000Z');
    expect(iso(next('R', '2027-03-14T18:00:00Z').start)).toBe('2027-03-15T01:00:00.000Z');
  });
});
