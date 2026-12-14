// Duluth, Minnesota: City Code Sec. 33-97.8 (alternate side parking by the City's weekly calendar, Sunday 4 to 8 PM
// changeover) on the Census Bureau's streets (scripts/cities/duluth.mjs). The calendar rows are the City's, typed from its
// page; the TIGER/Line rows below are real (TIGER/Line 2026, St. Louis County, read 2026-12-14), trimmed to the fields the
// build reads. The last parts check data/duluth/ when it has been built, and read it the way the page does (lib/city.js).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  CALENDAR, CHANGE, FLAGS, HOLIDAYS, MATCH_M, MIN_BLOCK_M, ODBL, rulesFor, calendarDays, calendarWeeks, weekLists, winterOf, designation,
  samples, compass, sidePoint, lineLength,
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
  it('lists the switches: each Sunday a week begins on (at 8 PM), by the week\'s name', () => {
    const L = weekLists(weeks, days);
    expect(Object.keys(L)).toEqual(['odd', 'even']);
    expect(L.even).toContain('2026-12-13');   // "14th-20th: EVEN Parking" begins Sunday Dec 13 at 8 PM
    expect(L.odd).toContain('2026-12-20');    // "21st-27th: ODD Parking"
    expect([...L.odd, ...L.even].every((iso) => weekdayOf(iso) === 0)).toBe(true);
    // the Memorial Day week: the EVEN week begins at 8 PM on Sunday May 30 (the row "24th-31st: ODD" read by the code's Sunday switch)
    expect(L.even).toContain('2027-05-30');
    expect(L.odd).not.toContain('2027-05-30');
    // only the calendar's own dates: the first switch is Sunday November 1 (the EVEN week of the 2nd), the last October 24
    expect(L.even[0]).toBe('2026-11-01');
    expect(L.odd[0]).toBe('2026-11-08');
    expect([...L.odd, ...L.even].sort().at(-1)).toBe('2027-10-24');
    expect(L.odd.length + L.even.length).toBe(52);
    expect([...L.odd, ...L.even].every((iso) => days.has(iso))).toBe(true);
    // they alternate, a week apart
    const all = [...L.odd.map((d) => [d, 'odd']), ...L.even.map((d) => [d, 'even'])].sort(([a], [b]) => a.localeCompare(b));
    for (let i = 1; i < all.length; i++) { expect(all[i][0]).toBe(shift(all[i - 1][0], 7)); expect(all[i][1]).not.toBe(all[i - 1][1]); }
  });
  it('gives city.json its weekly mode: the changeover, the alert\'s hour and the switches', () => {
    expect(winterOf()).toEqual({ from: '2026-11-01', to: '2027-10-31', start: 20, end: 24, weekly: { from: 16, to: 20, alert: 15, ...weekLists() } });
  });
});
describe('the rule (Sec. 33-97.8)', () => {
  it('closes a side from 8 PM Sunday to 4 PM the next Sunday, holidays too, towable, a side-switching rule', () => {
    expect(CHANGE).toEqual({ from: 16, to: 20, alert: 15 });
    expect(FLAGS).toBe(7);
    expect(HOLIDAYS).toEqual({});
    // the odd side closes in EVEN weeks, the even side in ODD ones; [20, 24] is each closing's first evening
    expect(rulesFor('odd')).toEqual([[-1, 20, 24, 0, 0, 7, 'even']]);
    expect(rulesFor('even')).toEqual([[-1, 20, 24, 0, 0, 7, 'odd']]);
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
  const data = read('segments.json'), city = read('city.json'), report = read('report.json'), sw = read('winter.json');
  it.skipIf(!data)('segments.json holds the week rules on the two lists, inside Duluth', () => {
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
  it.skipIf(!city || !report || !sw)('city.json carries the fine, the tow, the weekly mode and the sources; the switch is on; report.json each block\'s parity source', () => {
    expect(city.tz).toBe('America/Chicago');
    expect(city.fine).toBe('$36');
    expect(city.tow).toBe('sometimes');
    expect(city.holidays).toEqual({});
    expect(city.winter).toEqual(winterOf());
    expect(city.winter.weekly.odd).toEqual(data.dates.odd);
    expect(city.winter.weekly.even).toEqual(data.dates.even);
    expect(sw).toMatchObject({ state: 'on', from: '2026-11-01' });
    expect(city.sources.find((s) => /TIGER/.test(s.name)).license).toMatch(/Census Bureau/);
    expect(city.sources.find((s) => /One_Way_Street_Map/.test(s.name)).license).toMatch(/No license stated/);
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts']) expect(city.words[k]).not.toMatch(/[–—]/);
    const published = Object.values(report.parity.sources).flat();
    expect(published.length).toBe(data.b.length);
    expect(new Set(published)).toEqual(new Set(data.b.map((b) => b.c)));
    expect(report.calendar.disagreements.map((d) => d.date)).toEqual(['2027-05-31']);
  });
  it.skipIf(!data || !city || !report)('credits OpenStreetMap, and says the parity data derived from it is under the ODbL (owner, 2026-12-14)', () => {
    expect(city.sources.find((s) => /^OpenStreetMap/.test(s.name)).license).toBe('ODbL 1.0, © OpenStreetMap contributors');
    expect(city.credit).toMatch(/; some odd and even sides © OpenStreetMap contributors$/);
    expect(ODBL).toMatch(/derived from OpenStreetMap address points, © OpenStreetMap contributors, and that parity data is available under the Open Database License/);
    expect(data._meta.license).toBe(ODBL);
    expect(report.parity.license).toBe(ODBL);
  });
  it.skipIf(!data || !city || !sw)('the page reads it: a side closed all week, the other until Sunday 8 PM, both free 4 to 8 PM', () => {
    const P = globalThis.makeCity(city);
    P.setWinter(sw);
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === '163212434'))) });
    const rows = P.rowsOf(blocks[0]), side = (lr) => rows.find((r) => r.cnnrightleft === lr);
    const iso = (d) => d && d.toISOString();
    // 10 AM Monday December 14, 2026 (CST): an EVEN week, so the uphill odd side (L) is closed until 4 PM Sunday December 20
    let w = P.weekSide(side('L').dates, new Date('2026-12-14T16:00:00Z'));
    expect([iso(w.closed.start), iso(w.closed.end)]).toEqual(['2026-12-14T02:00:00.000Z', '2026-12-20T22:00:00.000Z']);
    expect(P.weekAt(new Date('2026-12-14T16:00:00Z'))).toMatchObject({ state: 'week', park: 'even', iso: '2026-12-13' });
    // the even side (R) is legal until 8 PM Sunday December 20, where its alert and calendar arm (its rule's next window)
    w = P.weekSide(side('R').dates, new Date('2026-12-14T16:00:00Z'));
    expect([w.closed, iso(w.next.start)]).toEqual([null, '2026-12-21T02:00:00.000Z']);
    expect(iso(P.core.nextSweep(side('R'), new Date('2026-12-14T16:00:00Z')).start)).toBe('2026-12-21T02:00:00.000Z');
    // 5 PM Sunday December 20, the changeover: both sides legal; the odd side next closes in two weeks, the even side tonight
    expect(P.weekAt(new Date('2026-12-20T23:00:00Z'))).toMatchObject({ state: 'change', next: { park: 'odd', iso: '2026-12-20' } });
    expect(P.weekSide(side('L').dates, new Date('2026-12-20T23:00:00Z'))).toMatchObject({ closed: null, next: { iso: '2026-12-27' } });
    // Christmas, in an ODD week: the even side is closed all the same
    expect(P.weekSide(side('R').dates, new Date('2026-12-25T18:00:00Z')).closed).toMatchObject({ iso: '2026-12-20', next: '2026-12-27' });
    // March 14, 2027, the Sunday clocks spring forward: the odd side opens at 4 PM CDT, the even side closes at 8 PM CDT
    expect(iso(P.weekSide(side('L').dates, new Date('2027-03-14T18:00:00Z')).closed.end)).toBe('2027-03-14T21:00:00.000Z');
    expect(iso(P.weekSide(side('R').dates, new Date('2027-03-14T18:00:00Z')).next.start)).toBe('2027-03-15T01:00:00.000Z');
  });
});
