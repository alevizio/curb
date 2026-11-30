// Santa Barbara's data build (scripts/cities/santa-barbara.mjs): the schedule strings, the curb placement on real rows of
// the City's Street Sweeping Routes 2026 and the County's centerlines (2026-11-30), names, the odd side, the area check and
// the holidays.
import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { parseSchedule, parseArea, agreesWithArea, xy, titleCase, streetName, ranges, oddSideFromPoints, HOLIDAYS, HOLIDAYS_2026 } from './santa-barbara.mjs';
import { matchCurbs, keepRules, compass } from './santa-monica.mjs';

const ROOT = new URL('../../', import.meta.url);
const rule = (dow, from, to, weeks = 31) => [dow, from, to, weeks, 0, 0];

// Real rows: W Victoria St between Bath St and Castillo St (County RCL_NGUID 05852) and its two curb lines.
const VICTORIA = { id: '05852', name: 'W Victoria St', coords: [[-119.709147, 34.421112], [-119.710271, 34.420057]],
  props: { ADLF: 301, ADLT: 399, ADRF: 304, ADRT: 398 } };
const NORTHWEST_CURB = { id: 397, Schedule: 'Thursdays 9am – 12pm', coords: [[[-119.709239, 34.421081], [-119.710239, 34.420152]]] };
const SOUTHEAST_CURB = { id: 414, Schedule: 'Wednesdays 9am – 12pm', coords: [[[-119.710186, 34.42012], [-119.709164, 34.421031]]] };
const curb = (c) => ({ ...c, rules: parseSchedule(c.Schedule).rules, label: c.Schedule });

describe('parseSchedule: the schedule as the sign says it', () => {
  it('reads weekly windows', () => {
    expect(parseSchedule('Thursdays 9am – 12pm').rules).toEqual([rule(4, 9, 12)]);
    expect(parseSchedule('Wednesdays 1pm – 4pm').rules).toEqual([rule(3, 13, 16)]);
    expect(parseSchedule('Mondays 10am – 12pm').rules).toEqual([rule(1, 10, 12)]);
  });
  it('reads the weeks of the month, singular days and a plain hyphen', () => {
    expect(parseSchedule('2nd & 4th Fridays 8am – 12pm').rules).toEqual([rule(5, 8, 12, 10)]);
    expect(parseSchedule('1st & 3rd Tuesday 8am – 12pm').rules).toEqual([rule(2, 8, 12, 5)]);
    expect(parseSchedule('2nd & 4th Fridays 8am - 9am').rules).toEqual([rule(5, 8, 9, 10)]);
    expect(parseSchedule('1st Thursdays 1pm – 2pm').rules).toEqual([rule(4, 13, 14, 1)]);
    expect(parseSchedule('1st Wednesday 1pm – 2pm').rules).toEqual([rule(3, 13, 14, 1)]);
  });
  it('keeps minutes, and reads the commercial routes\' nights', () => {
    expect(parseSchedule('1st & 3rd Mondays 6:30am – 7:30am').rules).toEqual([rule(1, '6:30', '7:30', 5)]);
    expect(parseSchedule('Mondays/Wednesdays/Fridays 1am – 4am').rules).toEqual([rule(1, 1, 4), rule(3, 1, 4), rule(5, 1, 4)]);
    expect(parseSchedule('Thursdays 1am – 4am').rules).toEqual([rule(4, 1, 4)]);
  });
  it('says why a line is left out: not swept, no hours, no weeks', () => {
    expect(parseSchedule('Not Swept').why).toBe('not swept');
    expect(parseSchedule('2nd & 4th Mondays').why).toMatch(/schedule/);
    expect(parseSchedule('Wednesdays 2x A Month').why).toMatch(/schedule/);
    expect(parseSchedule('').why).toBe('no schedule');
  });
});

describe('sides: the lines are curbs, one per side', () => {
  it('puts W Victoria St\'s southeast curb (Wednesday) on the left and its northwest curb (Thursday) on the right', () => {
    const m = matchCurbs([curb(NORTHWEST_CURB), curb(SOUTHEAST_CURB)], [VICTORIA], { project: xy });
    expect(keepRules(m.sides.get('05852|L'), 150).rules).toEqual([rule(3, 9, 12)]);
    expect(keepRules(m.sides.get('05852|R'), 150).rules).toEqual([rule(4, 9, 12)]);
    expect(compass(VICTORIA.coords, 'L', xy)).toBe('Southeast');
    expect(compass(VICTORIA.coords, 'R', xy)).toBe('Northwest');
  });
  it('reads the house numbers, 301 to 399, odd on the left', () => {
    expect(ranges(VICTORIA.props)).toEqual({ n: [301, 399], odd: 'L' });
    expect(ranges({ ADLF: 2498, ADLT: 2400, ADRF: 2499, ADRT: 2401 })).toEqual({ n: [2400, 2499], odd: 'R' });
  });
  it('checks the odd side against address points beside the line', () => {
    const at = (dx, dy) => [-119.7097 + dx / 91900, 34.4206 + dy / 110950];   // ~15 m off the middle of the block
    const pts = [[311, ...at(10, -10)], [321, ...at(20, 0)], [331, ...at(-10, -20)], [341, ...at(0, -15)], [312, ...at(-10, 10)]];
    expect(oddSideFromPoints(VICTORIA.coords, [301, 399], pts).odd).toBe('L');
    expect(oddSideFromPoints(VICTORIA.coords, [301, 399], pts.slice(0, 3)).odd).toBe(null);   // fewer than 4 points
  });
});

describe('names', () => {
  it('writes the County\'s names for people', () => {
    expect(streetName({ PREFIX: 'W', NAME: 'VICTORIA', SUFFIX: 'ST' })).toBe('W Victoria St');
    expect(streetName({ PREFIX: 'E', NAME: 'CABRILLO', SUFFIX: 'BL' })).toBe('E Cabrillo Blvd');
    expect(streetName({ PREFIX: ' ', NAME: 'DE LA VINA', SUFFIX: 'ST' })).toBe('De La Vina St');
    expect(streetName({ PREFIX: ' ', NAME: 'POR LA MAR', SUFFIX: 'CI' })).toBe('Por La Mar Cir');
    expect(streetName({ PREFIX: ' ', NAME: 'SENDA VERDE', SUFFIX: ' ' })).toBe('Senda Verde');
    expect(titleCase('CALLE DEL ORO')).toBe('Calle Del Oro');
  });
});

describe('the area check: the sweeping areas on the City\'s map', () => {
  it('reads the areas\' schedules', () => {
    expect(parseArea('2nd & 4th Mondays & Tuesdays')).toEqual({ days: [1, 2], weeks: 10 });
    expect(parseArea('Wednesdays & Thursdays')).toEqual({ days: [3, 4], weeks: 31 });
    expect(parseArea('1st & 3rd Tuesday')).toEqual({ days: [2], weeks: 5 });
    expect(parseArea('Wednesdays 2x A Month')).toEqual({ days: [3], weeks: null });
  });
  it('agrees when the weekday and the weeks match', () => {
    expect(agreesWithArea(rule(4, 9, 12), parseArea('Wednesdays & Thursdays'))).toBe(true);
    expect(agreesWithArea(rule(5, 8, 12, 5), parseArea('2nd & 4th Fridays'))).toBe(false);
  });
});

describe('holidays: santabarbaraca.gov/StreetSweeping', () => {
  it('lists the City\'s 2026 cancellations and New Year\'s Day 2027', () => {
    expect(Object.keys(HOLIDAYS_2026).length).toBe(13);
    expect(HOLIDAYS['2026-03-31']).toBe('Cesar Chavez Day');
    expect(HOLIDAYS['2026-07-03']).toBe('Independence Day');   // Saturday July 4, kept on the Friday
    expect(HOLIDAYS['2026-07-04']).toBeUndefined();
    expect(HOLIDAYS['2026-11-27']).toBe('Day after Thanksgiving');
    expect(HOLIDAYS['2027-01-01']).toBe("New Year's Day");
  });
  it('derives the rest of 2027 by the same rule', () => {
    expect(HOLIDAYS['2027-12-24']).toBe('Christmas Day (observed)');
    expect(HOLIDAYS['2027-07-05']).toBe('Independence Day (observed)');
    expect(Object.keys(HOLIDAYS).filter((d) => d.startsWith('2027')).length).toBe(13);
  });
});

describe('the built data, read by lib/city.js', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`data/santa-barbara/${f}`, ROOT), 'utf8'));
  it('skips Thanksgiving: W Victoria St\'s northwest curb is next swept Thursday Dec 3, 9 AM to noon', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-25T20:00:00Z'));   // Wednesday noon in Santa Barbara
    const city = globalThis.makeCity(read('city.json'));
    const victoria = read('segments.json').b.find((b) => b.c === '05852');
    expect(victoria.s).toBe('W Victoria St');
    const northwest = city.rowsOf(victoria).find((r) => r.cnnrightleft === 'R');
    const next = city.core.nextSweep(northwest);
    expect([next.mo, next.da, next.fromH, next.toH]).toEqual([12, 3, 9, 12]);
  });
});
