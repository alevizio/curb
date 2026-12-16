// scripts/cities/casey.test.mjs: the City of Casey's parking restriction lines read as CURB's rules (the days and the free text
// times, what is left out, no stopping, school zones on the school terms' days, bus zones, time limits, loading zones), Victoria's
// public holidays, Melbourne's clock across daylight saving, and the built data.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { daysOf, timesOf, restrictionOf, rulesOf, schoolDays, TERMS, nameKey, sideVec, cityJson, LIMITS, LOADING_MAX } from './casey.mjs';
import { HOLIDAYS } from './melbourne.mjs';

const json = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
// a line's properties as the City's data has them
const line = (o) => ({ street: 'Kelburn Rd', restrtype: 'No Stopping', daysop1: 'All Days', timesop1: 'At All Times', daysop2: null, timesop2: null,
  sideroad: 'East', carpark: null, exceptions: null, ...o });
const keyOf = (e) => e;   // (the entry itself, in place of its key)

describe('the days and times, as the City types them', () => {
  it('days: every day, school days, a weekday range, one day; flags, bin days and none are left out', () => {
    expect(daysOf('All Days')).toEqual({ days: [0, 1, 2, 3, 4, 5, 6], every: true });
    expect(daysOf('School Days')).toEqual({ school: true });
    expect(daysOf('Mon - Fri').days).toEqual([1, 2, 3, 4, 5]);
    expect(daysOf('Thur - Sun').days).toEqual([4, 5, 6, 0]);
    expect(daysOf('Thur').days).toEqual([4]);
    expect(daysOf('Friday').days).toEqual([5]);
    expect(daysOf('When Flags Displayed').why).toBe('when flags displayed');
    expect(daysOf('During Garbage Collection Day').why).toBe('garbage collection days');
    expect(daysOf('Bin Collection Day').why).toBe('garbage collection days');
    expect(daysOf(null).why).toBe('no days');
  });
  it('times: the free text\'s ways of writing a window, two windows in one field, noon and midnight', () => {
    expect(timesOf('8:00am - 9:15am')).toEqual({ wins: [[8, 9.25]] });
    expect(timesOf('8-9:30am')).toEqual({ wins: [[8, 9.5]] });
    expect(timesOf('8:00 Am - 9:00 Am')).toEqual({ wins: [[8, 9]] });
    expect(timesOf('9am To 5pm')).toEqual({ wins: [[9, 17]] });
    expect(timesOf('2:30 - 4:00 Pm')).toEqual({ wins: [[14.5, 16]] });
    expect(timesOf('08:00am - 09:00am')).toEqual({ wins: [[8, 9]] });
    expect(timesOf('12noon - 4:00pm')).toEqual({ wins: [[12, 16]] });
    expect(timesOf('6:00pm - Midnight')).toEqual({ wins: [[18, 24]] });
    expect(timesOf('Midnight - 6:00am')).toEqual({ wins: [[0, 6]] });
    expect(timesOf('10:00pm - 6:00am')).toEqual({ wins: [[22, 6]] });
    expect(timesOf('8-9am, 3-4pm')).toEqual({ wins: [[8, 9], [15, 16]] });
    expect(timesOf('9-10am; 4:30pm To 5:30 Pm')).toEqual({ wins: [[9, 10], [16.5, 17.5]] });
    // (typos the text leaves no doubt about)
    expect(timesOf('3:00ppm - 4:00pm')).toEqual({ wins: [[15, 16]] });
    expect(timesOf('8:ooam - 9:15am')).toEqual({ wins: [[8, 9.25]] });
    expect(timesOf('At All Times')).toEqual({ always: true });
    expect(timesOf('24/7')).toEqual({ always: true });
    expect(timesOf('N/a')).toEqual({ none: true });
  });
  it('times it can\'t read: a lone "m" for am or pm, no am or pm at the end, a date, "All Other Times", a proposed line', () => {
    for (const t of ['8:00m - 9:15am', '9:00am - 5:00m', '8-9:30', '12', '2022-08-08', '29/07/2026', 'All Other Times', 'Yellow Line Marking - Proposed', '2:0-4pm'])
      expect(timesOf(t).why, t).toBe('unreadable times');
  });
});

describe('a line\'s restriction', () => {
  it('no stopping at all times every day; no stopping in its hours; a bus or mail zone the same, for a car', () => {
    expect(restrictionOf(line({})).use).toBe('nostop');
    expect(restrictionOf(line({ restrtype: 'Bus Zone' })).use).toBe('nostop');
    const school = restrictionOf(line({ daysop1: 'School Days', timesop1: '8:00am - 9:15am', daysop2: 'School Days', timesop2: '3:00pm - 4:00pm' }));
    expect(school).toMatchObject({ use: 'stop', wins: [{ school: true, from: 8, to: 9.25 }, { school: true, from: 15, to: 16 }] });
    expect(restrictionOf(line({ restrtype: 'Mail Zone', daysop1: 'Mon - Fri', timesop1: '8am To 9:30am' })).use).toBe('stop');
  });
  it('time limits with their stay, a loading zone with the road rule\'s 30 minutes', () => {
    expect(restrictionOf(line({ restrtype: '2P', daysop1: 'Mon - Fri', timesop1: '9:00am - 5:00pm' }))).toMatchObject({ use: 'limit', max: 120 });
    expect(restrictionOf(line({ restrtype: 'P5 Minute', daysop1: 'School Days', timesop1: '8:00am - 9:30am' })).max).toBe(5);
    expect(LIMITS['1/4P']).toBe(15);
    expect(restrictionOf(line({ restrtype: 'Loading Zone' }))).toMatchObject({ use: 'loading', max: LOADING_MAX });
  });
  it('left out: car parks, no parking, accessible bays, permit zones, flags, bin days, events, unreadable or missing days and times', () => {
    expect(restrictionOf(line({ carpark: 'Webb Street' })).why).toBe('car park');
    expect(restrictionOf(line({ carpark: 'Not Applicable' })).use).toBe('nostop');
    for (const t of ['No Parking', 'Accessible', 'Permit Zone', 'Parking', 'P', 'Taxi Zone', 'Truck Zone', null]) expect(restrictionOf(line({ restrtype: t })).why, t).toBeTruthy();
    expect(restrictionOf(line({ daysop1: 'When Flags Displayed' })).why).toBe('when flags displayed');
    expect(restrictionOf(line({ exceptions: 'Market Days', daysop1: 'Sun', timesop1: '8:00am - 2:00pm' })).why).toMatch(/Market Days/);
    expect(restrictionOf(line({ timesop1: null })).why).toBe('no times');
    expect(restrictionOf(line({ timesop1: '8:00m - 9:15am', daysop1: 'Mon - Fri' })).why).toBe('unreadable times');
    // (a second days field with no times of its own: the same days pass, other days don't)
    expect(restrictionOf(line({ restrtype: '2P', daysop1: 'Mon - Fri', timesop1: '8am To 5pm', daysop2: 'Mon - Fri' })).use).toBe('limit');
    expect(restrictionOf(line({ restrtype: '2P', daysop1: 'Mon - Fri', timesop1: '8am To 5pm', daysop2: 'Sat', timesop2: 'N/a' })).why).toBe('second days with no times');
    // (a school day window outside the school day: "2:30 - 3:30 Am")
    expect(restrictionOf(line({ daysop1: 'School Days', timesop1: '8:00am - 9:00am', daysop2: 'School Days', timesop2: '2:30 - 3:30 Am' })).why).toBe('unreadable times');
    // (a loading zone on weekdays "At All Times": its hours likely missing)
    expect(restrictionOf(line({ restrtype: 'Loading Zone', daysop1: 'Mon - Fri' })).why).toMatch(/loading zone on some days/);
  });
});

describe('the rules', () => {
  it('no stopping at any time: seven all-day rules, public holidays too (flag 1 | 32 | 64)', () => {
    expect(rulesOf(restrictionOf(line({})), keyOf)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 97]));
  });
  it('a school zone: rules on the list of school days (flag 32; the list leaves the public holidays out)', () => {
    const r = rulesOf(restrictionOf(line({ daysop1: 'School Days', timesop1: '8:00am - 9:15am', daysop2: 'School Days', timesop2: '3:00pm - 4:00pm' })), keyOf);
    expect(r).toEqual([[-1, 8, '9:15', 0, 0, 32, 'school'], [-1, 15, 16, 0, 0, 32, 'school']]);
  });
  it('days named on the sign stop on public holidays (r 318); "All Days" is kept in force (flag 1, the stricter reading)', () => {
    const wk = rulesOf(restrictionOf(line({ daysop1: 'Mon - Fri', timesop1: '7:00am - 9:00am', daysop2: 'Mon - Fri', timesop2: '3:00pm - 6:00pm' })), keyOf);
    expect(wk.map((x) => x.slice(0, 6))).toEqual([1, 2, 3, 4, 5].flatMap((d) => [[d, 7, 9, 31, 0, 32], [d, 15, 18, 31, 0, 32]]));
    const every = rulesOf(restrictionOf(line({ restrtype: '1P', timesop1: '8am - 6pm' })), keyOf);
    expect(every.every((x) => x[5] === 513 && x[7].max === 60)).toBe(true);
  });
  it('a time limit: flag 512, its stay at rule[7]; a permit area excepted named on the card; on school days, "School days"', () => {
    const r = rulesOf(restrictionOf(line({ restrtype: '3P', daysop1: 'Mon - Fri', timesop1: '9:00am - 5:00pm', exceptions: 'Zone 13 Permit Area' })), keyOf);
    expect(r.map((x) => x.slice(0, 7))).toEqual([1, 2, 3, 4, 5].map((d) => [d, 9, 17, 31, 0, 512, 0]));
    expect(r[0][7]).toEqual({ max: 180, zone: 'Zone 13 permit holders excepted' });
    const s = rulesOf(restrictionOf(line({ restrtype: 'P2 Minute', daysop1: 'School Days', timesop1: '8:00am - 9:15am' })), keyOf);
    expect(s).toEqual([[-1, 8, '9:15', 0, 0, 512, 'school', { max: 2, zone: 'School days' }]]);
  });
  it('a loading zone at all times: seven all-day rules, flag 1 | 32 | 1024, 30 minutes', () => {
    const r = rulesOf(restrictionOf(line({ restrtype: 'Loading Zone' })), keyOf);
    expect(r.map((x) => x.slice(0, 6))).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 1057]));
    expect(r[0][7]).toEqual({ max: 30 });
  });
});

describe('school days and Victoria\'s public holidays', () => {
  const days = schoolDays('2026-01-01');
  it('the government school terms\' weekdays, 2026 and 2027, less public holidays', () => {
    expect(TERMS).toHaveLength(8);
    expect(days[0]).toBe('2026-01-27');
    expect(days[days.length - 1]).toBe('2027-12-17');
    for (const d of ['2026-12-18', '2027-01-27', '2027-03-25', '2027-04-12', '2027-10-04']) expect(days, d).toContain(d);
    // the school holidays, weekends, and the public holidays in a term (Melbourne Cup Day, Labour Day, the King's Birthday)
    for (const d of ['2026-12-21', '2027-01-26', '2027-03-26', '2026-12-19', '2026-11-03', '2027-03-08', '2027-06-14', '2027-11-02']) expect(days, d).not.toContain(d);
    expect(days.every((d) => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w >= 1 && w <= 5; })).toBe(true);
  });
  it('Victoria\'s holidays, as Melbourne\'s: Melbourne Cup Day, Boxing Day 2026 and its additional day', () => {
    expect(HOLIDAYS['2026-11-03']).toBe('Melbourne Cup');
    expect(HOLIDAYS['2026-12-26']).toBe('Boxing Day');
    expect(HOLIDAYS['2026-12-28']).toBe('Boxing Day (additional day)');
  });
});

describe('placing a line', () => {
  it('the City\'s street names and OpenStreetMap\'s meet ("St Margarets Pl", "Coberley Wy")', () => {
    expect(nameKey('St Margarets Pl')).toBe(nameKey('Saint Margarets Place'));
    expect(nameKey('Coberley Wy')).toBe(nameKey('Coberley Way'));
    expect(nameKey('Kelburn Rd')).toBe(nameKey('Kelburn Road'));
  });
  it('a sideroad is a compass direction; a hyphen or none reads the same', () => {
    expect(sideVec('East')).toEqual([1, 0]);
    expect(sideVec('North-East')).toEqual(sideVec('Northeast'));
    expect(sideVec(null)).toBe(null);
  });
});

describe('Casey\'s clock (AEDT, UTC+11, in summer; AEST, UTC+10, in winter) and its rules on listed dates', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const city = () => globalThis.makeCity(json('data/casey/city.json'));
  const row = (weekday, from = 8, to = 9, flags = 32, dates) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags, ...(dates ? { dates } : {}) });
  it('8am is 8am AEDT in December and AEST in July', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));   // Tue 15 Dec, 11pm
    expect(city().core.nextSweep(row('Wed')).start.toISOString()).toBe('2026-12-15T21:00:00.000Z');
    vi.setSystemTime(new Date('2027-07-05T12:00:00Z'));   // Mon 5 Jul 2027, 10pm
    expect(city().core.nextSweep(row('Tue')).start.toISOString()).toBe('2027-07-05T22:00:00.000Z');
  });
  it('a school zone after the last school day of 2026 next holds on the first of 2027', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-18T06:00:00Z'));   // Fri 18 Dec, 5pm
    expect(city().core.nextSweep(row('', 8, '9:15', 32, schoolDays('2026-12-01'))).start.toISOString()).toBe('2027-01-26T21:00:00.000Z');
  });
  it('Melbourne Cup Day stops a weekday sign (r 318)', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-11-01T12:00:00Z'));   // Mon 1 Nov 2027, 11pm; Tue 2 Nov is Melbourne Cup Day
    expect(city().core.nextSweep(row('Tue')).start.toISOString()).toBe('2027-11-08T21:00:00.000Z');
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-38.23, 145.22], [-37.95, 145.39]], fetched: {} });
  it('Australian English, Melbourne\'s time, Victoria\'s fines, no tow, "No stopping" for its no parking hours, the time limit kind named', () => {
    expect(c).toMatchObject({ id: 'casey', tz: 'Australia/Melbourne', languages: ['en-AU'], fine: '$209', tow: 'no', kindFines: { nostop: '$125 to $209', disc: '$41 to $104', loading: '$209' } });
    expect(c.words_au.ban).toBe('No stopping');
    expect(c.limit).toEqual({ name: 'Time limit', about: 'free parking with a time limit' });
    expect(c.words.title.length).toBeLessThanOrEqual(60);
    expect(c.covers).toEqual(['Narre Warren', 'Berwick', 'Cranbourne', 'Hampton Park', 'Endeavour Hills', 'Clyde North']);
    expect(c.holidays).toBe(HOLIDAYS);
    expect(JSON.stringify(c)).not.toMatch(/clearway|\bmeter/i);
  });
  it('the built sides: no stopping, school zones on the list, time limits and loading zones; nothing paid, towed or for permit holders', () => {
    const seg = json('data/casey/segments.json');
    const rules = seg.b.flatMap((b) => b.d.flatMap((d) => d[2]));
    expect(seg.b.length).toBeGreaterThan(2000);
    expect(rules.filter((r) => r[5] & (2 | 128 | 256))).toEqual([]);
    expect(rules.filter((r) => r[0] < 0).every((r) => r[6] === 'school')).toBe(true);
    expect(seg.dates.school.length).toBeGreaterThan(190);
    expect(rules.filter((r) => r[5] & (512 | 1024)).every((r) => seg.paid[r[7]] && seg.paid[r[7]].max > 0)).toBe(true);
    // (a side is one kind: no time limit beside no stopping or loading hours)
    for (const b of seg.b) for (const [, , rs] of b.d) expect(rs.every((r) => r[5] & 512) || rs.every((r) => !(r[5] & 512)), b.c).toBe(true);
    expect(json('data/casey/city.json').holidays['2026-11-03']).toBe('Melbourne Cup');
  });
});
