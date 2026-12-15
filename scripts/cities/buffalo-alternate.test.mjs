// Buffalo's alternate parking, read from the City's 2026 tickets (scripts/cities/buffalo-alternate.mjs): the two half-weeks, the
// pattern a block needs, and the two filters for blocks under another posted rule. The last part checks data/buffalo/alternate.json
// when it has been built, against the signs read in Street View on 2026-12-14 (docs/multi-city/buffalo.md).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { HALF_WEEKS, MIN_TICKETS, FIT, DAY_RULE, halfWeekOf, patternOf, inDayHours, switchEvening } from './buffalo-alternate.mjs';

const at = (h, m = 0) => h * 60 + m;
// the week of Monday December 14, 2026
const MON = '2026-12-14', TUE = '2026-12-15', WED = '2026-12-16', THU = '2026-12-17', FRI = '2026-12-18', SAT = '2026-12-19', SUN = '2026-12-20';

describe('the half-weeks', () => {
  it('switch at 6 PM Monday and 6 PM Thursday', () => {
    expect(HALF_WEEKS).toEqual({ 'mon-thu': [1, 18, 4, 18], 'thu-mon': [4, 18, 1, 18] });
    expect(halfWeekOf(MON, at(17, 59))).toBe('thu-mon');
    expect(halfWeekOf(MON, at(18))).toBe('mon-thu');
    for (const d of [TUE, WED]) for (const t of [0, at(12), at(23, 59)]) expect(halfWeekOf(d, t)).toBe('mon-thu');
    expect(halfWeekOf(THU, at(17, 59))).toBe('mon-thu');
    expect(halfWeekOf(THU, at(18))).toBe('thu-mon');
    for (const d of [FRI, SAT, SUN]) for (const t of [0, at(12), at(23, 59)]) expect(halfWeekOf(d, t)).toBe('thu-mon');
  });
});

describe('a block\'s pattern', () => {
  const tickets = (oddMonThu, oddThuMon, evenMonThu, evenThuMon) =>
    ({ odd: { 'mon-thu': oddMonThu, 'thu-mon': oddThuMon }, even: { 'mon-thu': evenMonThu, 'thu-mon': evenThuMon } });
  it('needs 5 tickets or more, 90% of them on one side per half-week', () => {
    expect([MIN_TICKETS, FIT]).toEqual([5, 0.9]);
    expect(patternOf(tickets(2, 0, 0, 2))).toBe('few');
    expect(patternOf(tickets(9, 0, 0, 1))).toEqual({ odd: 'mon-thu', even: 'thu-mon' });
    expect(patternOf(tickets(0, 4, 5, 1))).toEqual({ odd: 'thu-mon', even: 'mon-thu' });   // 9 of 10: just enough
    expect(patternOf(tickets(0, 4, 4, 2))).toBe('mixed');                                   // 8 of 10
    expect(patternOf(tickets(5, 5, 5, 5))).toBe('mixed');
  });
});

describe('blocks under another posted rule', () => {
  it('a day rule: tickets on weekdays from 9 AM to 4 PM ("NO PARKING 9AM-4PM TUE & THU" on Loepere St)', () => {
    expect(DAY_RULE).toBe(0.9);
    expect(inDayHours(TUE, at(9))).toBe(true);
    expect(inDayHours(THU, at(15, 59))).toBe(true);
    expect(inDayHours(TUE, at(8, 59))).toBe(false);
    expect(inDayHours(TUE, at(16))).toBe(false);
    expect(inDayHours(SAT, at(10))).toBe(false);
    expect(inDayHours(SUN, at(10))).toBe(false);
  });
  it('the evenings after a switch: Monday and Thursday 6 to 10 PM, or Sunday and Wednesday ("6PM WED TO 6PM SUN" on Choate Ave)', () => {
    expect(switchEvening(MON, at(18))).toBe('mon-thu');
    expect(switchEvening(THU, at(21, 59))).toBe('mon-thu');
    expect(switchEvening(SUN, at(19))).toBe('sun-wed');
    expect(switchEvening(WED, at(20))).toBe('sun-wed');
    expect(switchEvening(MON, at(17, 59))).toBe(null);
    expect(switchEvening(MON, at(22))).toBe(null);
    for (const d of [TUE, FRI, SAT]) expect(switchEvening(d, at(19))).toBe(null);
  });
});

describe('data/buffalo/alternate.json', () => {
  const u = new URL('../../data/buffalo/alternate.json', import.meta.url);
  const data = fs.existsSync(u) ? JSON.parse(fs.readFileSync(u, 'utf8')) : null;
  it.skipIf(!data)('closes each side of a block in one half-week, the other side in the other, inside Buffalo', () => {
    expect(data.halfWeeks).toEqual(HALF_WEEKS);
    for (const b of data.b) {
      expect(b.c).toMatch(/^T\d+$/);
      for (const [lng, lat] of b.g) { expect(lng).toBeGreaterThan(-78.93); expect(lng).toBeLessThan(-78.79); expect(lat).toBeGreaterThan(42.82); expect(lat).toBeLessThan(42.97); }
      expect(['L', 'R']).toContain(b.o);
      expect(b.d.map((x) => x[0])).toEqual(['L', 'R']);
      for (const [, label] of b.d) expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
      expect(b.d.map((x) => x[2]).sort()).toEqual(['mon-thu', 'thu-mon']);
      expect(b.k[0]).toBeGreaterThanOrEqual(MIN_TICKETS);
      expect(b.k[1]).toBeGreaterThanOrEqual(FIT * 100);
    }
    expect(data.b.length).toBeGreaterThan(800);
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
    const n = data._meta.counts;
    expect(n.published).toBe(data.b.length);
    expect(n.clean).toBe(n.dayRule + n.sunWed + n.noSwitchEvening + n.published + n.leftOut['no odd side known']);
  });
  // [block, the side's compass name, the half-week its sign closes it]
  const SIGNS = [
    ['T48289416', 'North', 'mon-thu'],       // Delham Ave, Delaware Ave to Edge Park Ave
    ['T48302885', 'Southeast', 'mon-thu'],   // Columbus Ave, McKinley Pkwy to Abbott Rd
    ['T48303013', 'South', 'mon-thu'],       // Arbour Ln
    ['T48302240', 'South', 'mon-thu'],       // Eden St
    ['T48302856', 'North', 'thu-mon'],       // Choate Ave, S Park Ave to Ithaca St
    ['T48289413', 'North', 'mon-thu'],       // Rand Ave
    ['T48289411', 'South', 'thu-mon'],       // Knox Ave
    ['T48289567', 'East', 'thu-mon'],        // Wellington Rd
    ['T48289016', 'North', 'mon-thu'],       // W Utica St
    ['T48288926', 'Southeast', 'thu-mon'],   // Massachusetts Ave
    ['T48289265', 'South', 'thu-mon'],       // Cleveland Ave
    ['T48289729', 'North', 'mon-thu'],       // Lafayette Ave
    ['T48296846', 'North', 'mon-thu'],       // Lisbon Ave
    ['T48297605', 'West', 'mon-thu'],        // Hagen St
  ];
  it.skipIf(!data)('agrees with the signs read in Street View, and leaves out the day rule and the Sunday to Wednesday blocks', () => {
    for (const [c, side, closed] of SIGNS) expect(data.b.find((b) => b.c === c).d.find((x) => x[1] === side)[2], c).toBe(closed);
    expect(data.b.find((b) => b.c === 'T48300578')).toBeUndefined();   // Loepere St: "NO PARKING 9AM-4PM TUE & THU"
    expect(data.b.find((b) => b.c === 'T48327616')).toBeUndefined();   // Choate Ave at 276: "NO PARKING 6PM WED TO 6PM SUN"
  });
});
