// scripts/cities/stockholm.mjs: the City's service day lines (Servicedagar, LTF-Tolken) read into CURB's rules, real rows.
import { describe, it, expect } from 'vitest';
import { hourOf, seasonOf, ruleOf, isoWeek, listedDates, holidaysOf, tupleOf, within, normName, editDistance, placeLine, densify, lineLen, FINE } from './stockholm.mjs';

// LTFR_SERVICEDAG.83379, Asplundsvägen (Äppelviken): Tuesday 08:00 to 16:00, 1 November to 15 May
const ASPLUNDS = { START_WEEKDAY: 'tisdag', START_TIME: 800, END_TIME: 1600, START_MONTH: 11, START_DAY: 1, END_MONTH: 5, END_DAY: 15, CITATION: '0180 2025-04644' };
// Tavastgatan (Södermalm), 0180 2017:04113: "Parkering är dock förbjuden onsdag klockan 09.00 - 14.00", all year
const TAVAST = { START_WEEKDAY: 'onsdag', START_TIME: 900, END_TIME: 1400, CITATION: '0180 2017-04113' };
// Bellmansgatan: Thursday 00:00 to 06:00 (the night into Thursday)
const BELLMAN = { START_WEEKDAY: 'torsdag', START_TIME: 0, END_TIME: 600 };

describe('a line\'s rule', () => {
  it('reads the hours: "800" → 8, "0" → 0, "830" → "8:30", midnight as an end → 24', () => {
    expect(hourOf(800)).toBe(8); expect(hourOf(0)).toBe(0); expect(hourOf('1600')).toBe(16); expect(hourOf(830)).toBe('8:30');
    expect(hourOf(2460)).toBeNull(); expect(hourOf('x')).toBeNull();
    expect(ruleOf({ ...TAVAST, START_TIME: 1900, END_TIME: 0 })).toMatchObject({ from: 19, to: 24 });
  });
  it('reads the season: months touched, and the days when it starts or ends inside a month', () => {
    expect(seasonOf(ASPLUNDS)).toEqual({ months: 0b110000011111, days: '11-01/05-15' });   // November to May, 1/11 to 15/5
    expect(seasonOf({ START_MONTH: 11, START_DAY: 1, END_MONTH: 4, END_DAY: 30 })).toEqual({ months: 0b110000001111, days: null });   // whole months
    expect(seasonOf({ START_MONTH: 8, START_DAY: 16, END_MONTH: 6, END_DAY: 14 })).toEqual({ months: 0b111110111111, days: '08-16/06-14' });   // all but July
    expect(seasonOf(TAVAST)).toEqual({ months: 0, days: null });   // all year
    expect(seasonOf({ START_MONTH: 1, START_DAY: 1, END_MONTH: 12, END_DAY: 31 })).toEqual({ months: 0, days: null });
    expect(seasonOf({ START_MONTH: 6, START_DAY: 15, END_MONTH: 6, END_DAY: 14 })).toEqual({ months: 4095, days: '06-15/06-14' });
    expect(seasonOf({ START_MONTH: 5, START_DAY: 1, END_MONTH: 5, END_DAY: 15 })).toEqual({ months: 1 << 4, days: '05-01/05-15' });
  });
  it('reads real lines', () => {
    expect(ruleOf(ASPLUNDS)).toEqual({ dow: 2, from: 8, to: 16, months: 0b110000011111, days: '11-01/05-15', parity: null, until: null });
    expect(ruleOf(TAVAST)).toMatchObject({ dow: 3, from: 9, to: 14, months: 0, days: null });
    expect(ruleOf(BELLMAN)).toMatchObject({ dow: 4, from: 0, to: 6 });
    expect(ruleOf({ ...BELLMAN, ODD_EVEN: 'udda veckor' }).parity).toBe('odd');
    expect(ruleOf({ ...BELLMAN, ODD_EVEN: 'jämna veckor' }).parity).toBe('even');
    // an order that ends: its VALID_TO is midnight Stockholm time in UTC, the day after its last
    expect(ruleOf({ ...BELLMAN, VALID_TO: '2027-01-08T23:00:00Z' }).until).toBe('2027-01-08');
    expect(ruleOf({ ...BELLMAN, VALID_TO: '2027-09-30T22:00:00Z' }).until).toBe('2027-09-30');
    expect(ruleOf({ ...BELLMAN, START_WEEKDAY: 'helgdag' }).why).toMatch(/weekday/);
  });
});

describe('dates', () => {
  it('counts ISO weeks, as Swedish calendars and the signs\' "udda veckor" do', () => {
    expect(isoWeek('2026-12-15')).toBe(51); expect(isoWeek('2027-01-01')).toBe(53); expect(isoWeek('2027-01-04')).toBe(1); expect(isoWeek('2027-05-04')).toBe(18);
    expect(isoWeek('2026-01-01')).toBe(1); expect(isoWeek('2025-12-29')).toBe(1); expect(isoWeek('2027-12-31')).toBe(52);
  });
  it('lists a rule\'s dates: its weekday in its season, odd or even weeks, until its order ends', () => {
    const odd = listedDates({ dow: 4, months: 0b000111110000, days: null, parity: 'odd' }, '2026-12-15', '2027-06-30');   // May to September
    expect(odd.slice(0, 3)).toEqual(['2027-05-13', '2027-05-27', '2027-06-10']);   // weeks 19, 21, 23
    expect(odd.every((d) => isoWeek(d) % 2 === 1 && new Date(d + 'T12:00:00Z').getUTCDay() === 4)).toBe(true);
    const ending = listedDates({ dow: 5, months: 0, days: null, parity: null, until: '2027-01-08' }, '2026-12-15', '2027-12-31');
    expect(ending).toEqual(['2026-12-18', '2026-12-25', '2027-01-01', '2027-01-08']);
  });
  it('knows Sweden\'s public holidays, as the City\'s page lists them', () => {
    const h = holidaysOf([2026, 2027]);
    expect(h).toMatchObject({ '2026-04-03': 'Långfredagen', '2026-04-06': 'Annandag påsk', '2026-05-14': 'Kristi himmelsfärdsdag',
      '2026-06-20': 'Midsommardagen', '2026-10-31': 'Alla helgons dag', '2026-12-25': 'Juldagen', '2026-12-26': 'Annandag jul',
      '2027-03-26': 'Långfredagen', '2027-03-29': 'Annandag påsk', '2027-05-06': 'Kristi himmelsfärdsdag', '2027-06-26': 'Midsommardagen',
      '2027-11-06': 'Alla helgons dag', '2027-01-06': 'Trettondedag jul' });
    expect(Object.keys(h)).toHaveLength(24);
  });
});

describe('rules in segments.json', () => {
  it('writes a weekly rule, its season\'s days as the 9th element, and a list for odd weeks or an ending order (flag 1: it holds on holidays)', () => {
    const lists = {};
    expect(tupleOf(ruleOf(TAVAST), lists, '2026-12-15', '2027-12-31')).toEqual([3, 9, 14, 31, 0, 1]);
    expect(tupleOf(ruleOf(ASPLUNDS), lists, '2026-12-15', '2027-12-31')).toEqual([2, 8, 16, 31, 0b110000011111, 1, 0, 0, '11-01/05-15']);
    const t = tupleOf(ruleOf({ ...BELLMAN, ODD_EVEN: 'udda veckor' }), lists, '2026-12-15', '2027-12-31');
    expect(t.slice(0, 6)).toEqual([-1, 0, 6, 0, 0, 1]);
    expect(lists[t[6]].every((d) => isoWeek(d) % 2 === 1)).toBe(true);
  });
  it('drops a rule another on the side already holds: the same night all year holds it in a season or odd weeks', () => {
    const all = ruleOf(BELLMAN), summer = ruleOf({ ...BELLMAN, START_MONTH: 8, START_DAY: 16, END_MONTH: 6, END_DAY: 14 }), odd = ruleOf({ ...BELLMAN, ODD_EVEN: 'udda veckor' });
    expect(within(summer, all)).toBe(true); expect(within(odd, all)).toBe(true); expect(within(all, summer)).toBe(false);
    expect(within(ruleOf(TAVAST), all)).toBe(false);   // another night
  });
  it('writes the fine the English way, sign first', () => { expect(FINE).toBe('SEK 1,100'); });
});

describe('names and places', () => {
  it('matches the City\'s street names with OpenStreetMap\'s', () => {
    expect(normName('S:t Eriksgatan')).toBe(normName('Sankt Eriksgatan'));
    expect(normName('Haeffnersvägen')).toBe(normName('Hæffnersvägen'));
    expect(editDistance(normName('Mickelbergsvägen'), normName('Mickelsbergsvägen'))).toBe(1);
    expect(editDistance(normName('Bergsgatan'), normName('Bergsvägen'))).toBeGreaterThan(2);
  });
  it('puts a line on its side of the block, over the stretch it covers', () => {
    // a block running east (Tavastgatan between Skolgränd and Blecktornsgränd, about 59.3199 N), and a line 4 m north of it
    const b = { coords: [[18.0600, 59.3199], [18.0620, 59.3199]] };
    b.len = lineLen(b.coords);
    const north = densify([[[18.0605, 59.31994], [18.0615, 59.31994]]]), south = densify([[[18.0605, 59.31986], [18.0615, 59.31986]]]);
    const [n] = placeLine(north, [b]), [s] = placeLine(south, [b]);
    expect(n.side).toBe('L'); expect(s.side).toBe('R');   // left looking east is north
    expect(Math.round(n.t1 - n.t0)).toBeGreaterThan(50);
    expect(placeLine(densify([[[18.0630, 59.31994], [18.0640, 59.31994]]]), [b])).toEqual([]);   // past the block's end
  });
});
