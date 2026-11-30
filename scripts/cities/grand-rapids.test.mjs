// Grand Rapids: the City's odd/even curb signs into CURB rules (scripts/cities/grand-rapids.mjs). Rows below are real curb
// lines and centerlines from the City's map server (fetched 2026-11-30), trimmed to the fields the build reads. The last
// parts check data/grand-rapids/ when it has been built, and read it the way the page does (lib/city.js).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  closesOn, parseAddRestr, agreesWithOrdinance, ruleOf, seasonDates, streetKey, streetCore, streetLabel, oddSide, compass,
  compassGap, notACrossStreet, titleCase, samples, WINTER, FLAGS, HOLIDAYS,
} from './grand-rapids.mjs';
import '../../lib/sweep-core.js';
import '../../lib/city.js';

describe('the curb\'s sign', () => {
  it('names the dates it closes the curb', () => {
    expect(closesOn('No Parking Odd Dates')).toBe('odd');
    expect(closesOn('No Parking Even Dates')).toBe('even');
    expect(closesOn('No parking Odd Dates')).toBe('odd');   // one row is spelled so
    expect(closesOn('No Parking Seasonal')).toBe(null);      // one side parking: not this rule
    expect(closesOn('No Parking')).toBe(null);
    expect(closesOn(null)).toBe(null);
  });
  it('reads the hours and season from every way the layer writes them', () => {
    expect(parseAddRestr('1 am - 6 pm / Nov 1 - Apr 1')).toEqual({ from: 1, to: 18, season: 'Nov 1 - Apr 1', extra: [] });
    expect(parseAddRestr('1AM - 6PM / Nov 1 - Apr 1 / Double')).toEqual({ from: 1, to: 18, season: 'Nov 1 - Apr 1', extra: ['Double'] });
    expect(parseAddRestr('1AM-6PM / Nov 1 - Apr 1 / Left').extra).toEqual(['Left']);
    expect(parseAddRestr('1 AM - 6 PM/ Nov 1 - Apr 1')).toMatchObject({ from: 1, to: 18, season: 'Nov 1 - Apr 1' });
    expect(parseAddRestr('1 am - 6 pm / Nov 1 - Apr 1 / No Parking Sunday').extra).toEqual(['No Parking Sunday']);
    expect(parseAddRestr(null)).toBe(null);
    expect(parseAddRestr(' ')).toBe(null);
  });
  it('checks each row against the ordinance (1 AM to 6 PM, November 1 to April 1)', () => {
    expect(agreesWithOrdinance(parseAddRestr('1AM - 6 PM / Nov 1 - Apr 1'))).toBe(true);
    expect(agreesWithOrdinance(null)).toBe(true);                                   // no text: the ordinance
    expect(agreesWithOrdinance(parseAddRestr('2 am - 6 pm / Nov 1 - Apr 1'))).toBe(false);
    expect(agreesWithOrdinance(parseAddRestr('1 am - 6 pm / Nov 15 - Apr 1'))).toBe(false);
  });
  it('gives a rule on a named date list, 1 AM to 6 PM, holidays too, towable, side-switching', () => {
    expect(FLAGS).toBe(7);
    expect(ruleOf('odd')).toEqual([-1, 1, 18, 0, 0, 7, 'odd']);
    expect(ruleOf('even')).toEqual([-1, 1, 18, 0, 0, 7, 'even']);
  });
});

describe('the season', () => {
  const { odd, even } = seasonDates();
  it(`covers ${WINTER.from} to ${WINTER.to}, every date once`, () => {
    expect(odd.length + even.length).toBe(152);
    expect(odd.length).toBe(78);
    expect(odd[0]).toBe('2026-11-01');
    expect(even[0]).toBe('2026-11-02');
    expect(odd[odd.length - 1]).toBe('2027-04-01');   // until 11:59 PM April 1
    expect(even[even.length - 1]).toBe('2027-03-30');
  });
  it('splits dates by the day of the month: Dec 31 and Jan 1 are both odd', () => {
    expect(odd).toContain('2026-12-31');
    expect(odd).toContain('2027-01-01');
    expect(even).toContain('2027-02-28');
    expect(odd).not.toContain('2027-03-02');
  });
});

describe('holidays', () => {
  it('lists the twelve days paid street parking is not enforced, 2026 and 2027', () => {
    expect(Object.keys(HOLIDAYS).filter((d) => d.startsWith('2026'))).toHaveLength(12);
    expect(Object.keys(HOLIDAYS).filter((d) => d.startsWith('2027'))).toHaveLength(12);
    expect(HOLIDAYS['2026-11-27']).toBe('Day after Thanksgiving');
    expect(HOLIDAYS['2027-02-15']).toBe("Presidents' Day");
  });
});

describe('streets', () => {
  it('reads the curb layer\'s names and the centerline\'s alike', () => {
    expect(streetKey('Lyon Street Northeast')).toBe(streetKey('LYON ST NE'));
    expect(streetKey('28th Street Southwest')).toBe('28 ST SW');
    expect(streetCore('Fisk Road Southeast')).toBe(streetCore('FISK ST SE'));
    expect(streetCore('Pinegrove Street Northwest')).toBe(streetCore('PINE GROVE ST NW'));
    expect(streetCore('Dean Street Northwest')).toBe(streetCore('DEAN ST NE'));
    expect(streetCore('Melburne Street Northeast')).not.toBe(streetCore('MELBOURNE ST NE'));   // a typo: any street nearby
  });
  it('writes names as people say them', () => {
    expect(streetLabel('LYON ST NE')).toBe('Lyon St NE');
    expect(streetLabel('28TH ST SW')).toBe('28th St SW');
    expect(streetLabel('MCREYNOLDS AVE NW')).toBe('McReynolds Ave NW');
    expect(titleCase('EASTERN-BURTON')).toBe('Eastern-Burton');
  });
  it('never names an alley or a freeway as a cross street', () => {
    expect(notACrossStreet({ FULLNAME: 'LYON ALY NE', FUNCTIONAL: 0 })).toBe(true);
    expect(notACrossStreet({ FULLNAME: 'I 196', FUNCTIONAL: 11 })).toBe(true);
    expect(notACrossStreet({ FULLNAME: 'COLLEGE AVE NE', FUNCTIONAL: 19 })).toBe(false);
  });
});

describe('blocks', () => {
  // Lyon St NE, College Ave NE to Antisdel Pl NE (ASSETID 6549): drawn west to east, 501 to 517 on the left
  const lyon = { a: { LEFTFROMAD: 501, LEFTTOADDR: 517, RIGHTFROMA: 500, RIGHTTOADD: 518 },
    c: [[-85.6569318464009, 42.96739263531508], [-85.65610945438033, 42.96737856350819]] };
  it('finds the odd side from the address ranges, also with numbers on one side only', () => {
    expect(oddSide(lyon.a)).toBe('L');
    expect(oddSide({ LEFTFROMAD: 0, LEFTTOADDR: 0, RIGHTFROMA: 1, RIGHTTOADD: 23 })).toBe('R');
    expect(oddSide({ LEFTFROMAD: 2, LEFTTOADDR: 22, RIGHTFROMA: null, RIGHTTOADD: null })).toBe('R');
    expect(oddSide({ LEFTFROMAD: 0, LEFTTOADDR: 0, RIGHTFROMA: 0, RIGHTTOADD: 0 })).toBe(null);
  });
  it('labels the sides of an east-running block North (left) and South (right)', () => {
    expect(compass(lyon.c, 'L')).toBe('North');
    expect(compass(lyon.c, 'R')).toBe('South');
    expect(compassGap('North', 'South')).toBe(4);
    expect(compassGap('North', 'Northwest')).toBe(1);
  });
  it('Lyon St NE: "No Parking Odd Dates" on the south curb (row 1861) is the even side, as the ordinance says', () => {
    const row = { RESTRICT_: 'No Parking Odd Dates', DIRECTION: 'South', ADD_RESTR: '1 AM - 6 PM/ Nov 1 - Apr 1' };
    const list = closesOn(row.RESTRICT_), even = oddSide(lyon.a) === 'L' ? 'R' : 'L';
    expect(compass(lyon.c, even)).toBe(row.DIRECTION);
    expect(list).toBe('odd');   // odd dates: park on the odd side, the even side closes
  });
  it('samples a curb line every 4 m, ends trimmed, with its direction', () => {
    const curb = [[-85.66092226372773, 42.967323765480195], [-85.66069469723666, 42.96732756349324]];   // row 1861, about 19 m of it
    const s = samples(curb);
    expect(s.length).toBeGreaterThan(3);
    expect(Math.hypot(...s[0].d)).toBeCloseTo(1, 6);
  });
});

describe('data/grand-rapids/', () => {
  const file = new URL('../../data/grand-rapids/segments.json', import.meta.url);
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  it.skipIf(!data)('segments.json holds odd/even rules on the two date lists, inside Grand Rapids', () => {
    expect(data.dates.odd.every((iso) => +iso.slice(8, 10) % 2 === 1)).toBe(true);
    expect(data.dates.even.every((iso) => +iso.slice(8, 10) % 2 === 0)).toBe(true);
    let sides = 0, both = 0;
    for (const b of data.b) {
      for (const [lng, lat] of b.g) { expect(lng).toBeGreaterThan(-85.8); expect(lng).toBeLessThan(-85.5); expect(lat).toBeGreaterThan(42.85); expect(lat).toBeLessThan(43.05); }
      for (const [side, label, rules] of b.d) {
        sides++;
        expect(['L', 'R']).toContain(side);
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        for (const r of rules) { expect(r.slice(0, 6)).toEqual([-1, 1, 18, 0, 0, 7]); expect(['odd', 'even']).toContain(r[6]); }
        if (rules.length === 2) both++;
        // where the odd side is known, it closes on even dates (or shows both, when unsure)
        if (b.o && rules.length === 1) expect(rules[0][6]).toBe(side === b.o ? 'even' : 'odd');
      }
    }
    expect(data.b.length).toBeGreaterThan(1200);
    expect(sides).toBeGreaterThan(2400);
    expect(both).toBeLessThan(60);
  });
  it.skipIf(!data)('Lyon St NE, College Ave NE to Antisdel Pl NE: north curb closes on even dates, south on odd', () => {
    const b = data.b.find((x) => x.c === '6549');
    expect(b.s).toBe('Lyon St NE');
    expect(b.l).toBe('College Ave NE - Antisdel Pl NE');
    expect(b.o).toBe('L');
    expect(b.d).toEqual([['L', 'North', [[-1, 1, 18, 0, 0, 7, 'even']]], ['R', 'South', [[-1, 1, 18, 0, 0, 7, 'odd']]]]);
  });
  const city = JSON.parse(fs.readFileSync(new URL('../../data/grand-rapids/city.json', import.meta.url), 'utf8'));
  const sw = JSON.parse(fs.readFileSync(new URL('../../data/grand-rapids/winter.json', import.meta.url), 'utf8'));
  it('city.json carries the season, and the switch is on from the season\'s first day', () => {
    expect(city.winter).toEqual(WINTER);
    expect(city.tz).toBe('America/Detroit');
    expect(city.fine).toBe('$20');
    expect(sw.state).toBe('on');
    expect(sw.from).toBe('2026-11-01');
    for (const k of ['rule', 'afterpass', 'dataNotes']) expect(city.words[k]).not.toMatch(/[–—]/);
  });
  it.skipIf(!data)('the page reads it: today\'s side, 1 AM to 6 PM, and the next closing of a side', () => {
    const P = globalThis.makeCity(city);
    P.setWinter(sw);
    // 10 AM Tuesday December 1, 2026: an odd date, inside the window: park on the odd side
    const d1 = P.winterNight(new Date('2026-12-01T15:00:00Z'));
    expect(d1).toMatchObject({ iso: '2026-12-01', park: 'odd', inWindow: true, inSeason: true, enforced: true });
    // 6:30 PM: either side until 1 AM, then the even side's day
    const d2 = P.winterNight(new Date('2026-12-01T23:30:00Z'));
    expect(d2).toMatchObject({ iso: '2026-12-02', park: 'even', inWindow: false, enforced: true });
    // April 1, 2027 is the last day; April 2 is out of season
    expect(P.winterNight(new Date('2027-04-01T16:00:00Z')).enforced).toBe(true);
    expect(P.winterNight(new Date('2027-04-02T16:00:00Z')).inSeason).toBe(false);
    // Lyon St NE's north curb (closed on even dates): after 6 PM December 1, its next closing is 1 AM to 6 PM December 2
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === '6549'))) });
    const north = P.rowsOf(blocks[0]).find((r) => r.cnnrightleft === 'L');
    const ns = P.core.nextSweep(north, new Date('2026-12-01T23:30:00Z'));
    expect(ns.start.toISOString()).toBe('2026-12-02T06:00:00.000Z');   // 1 AM EST
    expect(ns.end.toISOString()).toBe('2026-12-02T23:00:00.000Z');     // 6 PM EST
    const ws = P.winterSide([north]);
    expect(ws.parity).toBe('odd');
    expect(ws.closed('2026-12-02')).toBe(true);
    expect(ws.closed('2026-12-03')).toBe(false);
  });
});
