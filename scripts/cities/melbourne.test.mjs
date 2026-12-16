// scripts/cities/melbourne.test.mjs: the City of Melbourne's sign plates read as CURB's rules (the codes the City documents, a
// zone's week and the holes a rule the data doesn't carry leaves), the fees by area and hour, Victoria's holidays with the City's day
// in lieu, Melbourne's clock across both daylight saving changes, and the built data.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { codeOf, daysOf, hourOf, weekOf, useOf, rulesOf, paidEntry, feeAreaOf, cutAtRates, HOLIDAYS, cityJson, FEES } from './melbourne.mjs';
import { frame } from './dutch-curbs.mjs';

const json = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
const plate = (display, days, from, to) => ({ parkingzone: 1, restriction_display: display, restriction_days: days, time_restrictions_start: from + ':00', time_restrictions_finish: to + ':00' });
// the CBD's commonest week, a meter 7am to 10pm every day (the plates cut it where the rate changes, 7pm on weekdays)
const METER = [plate('MP2P', 'Mon-Fri', '07:00', '19:00'), plate('MP2P', 'Mon-Fri', '19:00', '22:00'), plate('MP2P', 'Sat-Sun', '07:00', '22:00')];
// ...and its loading zone kerbs, a loading zone 7am to 4pm on weekdays and a meter after (Little Bourke Street, zone 7514)
const LOADING = [plate('LZ30', 'Mon-Fri', '07:00', '16:00'), plate('MP2P', 'Mon-Fri', '16:00', '19:00'), ...METER.slice(1)];

describe('the City\'s codes', () => {
  it('reads the ones its documentation defines: a meter, free parking, a loading zone', () => {
    expect(codeOf('MP2P')).toEqual({ kind: 'paid', max: 120 });
    expect(codeOf('MP4P')).toEqual({ kind: 'paid', max: 240 });
    expect(codeOf('FP1P')).toEqual({ kind: 'limit', max: 60 });
    expect(codeOf('LZ30')).toEqual({ kind: 'loading', max: 30 });
  });
  it('leaves out a plain limit (paid or not: Street View found "1P METER" and "2P METER" typed 1P and 2P) and the codes it doesn\'t define', () => {
    for (const c of ['2P', '1P', '4P', 'QP']) expect(codeOf(c).why).toMatch(/doesn't say whether it is paid/);
    for (const c of ['PP', 'SP', 'DP2P', 'FP15', '']) expect(codeOf(c).why).toMatch(/doesn't define/);
  });
  it('leaves out MP3P until the City confirms it: Leicester Street\'s and Elizabeth Street\'s zones, typed MP3P, are signed "2P METER"', () => {
    expect(codeOf('MP3P').why).toMatch(/signs contradict/);
    expect(weekOf(METER.map((p) => ({ ...p, restriction_display: 'MP3P' }))).why).toMatch(/signs contradict/);
  });
  it('days and times as the plates write them; a spelling it doesn\'t know fails the build', () => {
    expect(daysOf('Sat-Sun')).toEqual([6, 0]);
    expect(daysOf('Mon-Fri')).toEqual([1, 2, 3, 4, 5]);
    expect(() => daysOf('Tue-Wed')).toThrow(/doesn't know/);
    expect(hourOf('07:30:00')).toBe(7.5);
    expect(hourOf('23:59:59')).toBe(24);
  });
});

describe('a zone\'s week', () => {
  it('a meter 7am to 10pm every day, one window a day', () => {
    const w = weekOf(METER);
    expect(w.days[1]).toEqual([{ from: 7, to: 22, kind: 'paid', max: 120, everyDay: false }]);
    expect(w.days[0]).toEqual([{ from: 7, to: 22, kind: 'paid', max: 120, everyDay: false }]);
    expect(useOf(w)).toBe('paid');
  });
  it('a loading zone to 4pm on weekdays, then a meter: paid, then a loading zone', () => {
    const w = weekOf(LOADING);
    expect(w.days[3].map((x) => [x.from, x.to, x.kind])).toEqual([[7, 16, 'loading'], [16, 22, 'paid']]);
    expect(useOf(w)).toBe('paidload');
  });
  it('a weekday hole, a late start or an early end: a rule the data doesn\'t carry (the City\'s "No stopping 4pm-7pm Mon-Fri") fills it', () => {
    expect(weekOf([plate('MP2P', 'Mon-Fri', '07:00', '16:00'), ...METER.slice(1)]).why).toMatch(/hole/);
    expect(weekOf([plate('MP2P', 'Mon-Fri', '10:00', '19:00'), ...METER.slice(1)]).why).toMatch(/starting after 7:30am/);
    expect(weekOf([plate('MP2P', 'Mon-Fri', '07:30', '16:30'), plate('MP2P', 'Sat', '07:30', '12:30')]).why).toMatch(/ending before 6:30pm/);
    expect(weekOf([plate('MP2P', 'Sat-Sun', '07:00', '22:00')]).why).toMatch(/no weekday/);
    expect(weekOf([plate('MP1P', 'Mon-Thu', '07:00', '19:00')]).why).toMatch(/some weekdays/);
  });
  it('two kinds at once are bays of different rules (left out); two limits of one kind take the shorter', () => {
    expect(weekOf([plate('LZ30', 'Mon-Fri', '07:00', '16:00'), plate('MP2P', 'Mon-Fri', '07:00', '19:00'), ...METER.slice(1)]).why).toMatch(/different rules/);
    const w = weekOf([...METER, ...METER.map((p) => ({ ...p, restriction_display: 'MP4P' }))]);
    expect(w.days[2][0].max).toBe(120);
  });
  it('a Saturday to 12:30pm and a free Sunday are the signs\' usual week', () => {
    expect(weekOf([plate('MP2P', 'Mon-Fri', '07:30', '18:30'), plate('MP2P', 'Sat', '07:30', '12:30')]).days[6]).toEqual([{ from: 7.5, to: 12.5, kind: 'paid', max: 120, everyDay: false }]);
  });
});

describe('the rules, the fees and the holidays', () => {
  const keyOf = (w, d) => JSON.stringify(paidEntry({ area: 'central', southbank: false, day: d, from: w.from, to: w.to, max: w.max }));
  it('every plate names its days, so its rules stop on public holidays (r 318); a Monday to Sunday one is kept (flag 1)', () => {
    const rules = rulesOf(weekOf(METER), { keyOf });
    expect(rules.every((r) => (r[5] & 1) === 0)).toBe(true);
    const every = rulesOf(weekOf([plate('MP2P', 'Mon-Sun', '07:00', '22:00')]), { keyOf });
    expect(every.every((r) => r[5] === 129)).toBe(true);
  });
  it('a meter in the central city: $7.30 an hour on weekdays to 7pm, $4.20 after and at weekends', () => {
    const rules = rulesOf(weekOf(METER), { keyOf });
    const wed = rules.filter((r) => r[0] === 3).map((r) => [r[1], r[2], JSON.parse(r[7]).rate]);
    expect(wed).toEqual([[7, 19, '$7.30'], [19, 22, '$4.20']]);
    expect(JSON.parse(rules.find((r) => r[0] === 6)[7]).rate).toBe('$4.20');
  });
  it('a loading zone\'s window: no parking for other cars (flag 32 | 1024), its 30 minutes', () => {
    const rules = rulesOf(weekOf(LOADING), { keyOf: (w) => (w.kind === 'loading' ? JSON.stringify({ max: w.max }) : keyOf(w, 3)) });
    expect(rules.filter((r) => r[5] & 1024).map((r) => [r[0], r[1], r[2], r[5], r[7]])).toEqual([1, 2, 3, 4, 5].map((d) => [d, 7, 16, 1056, '{"max":30}']));
  });
  it('outside the central city $4.20 and $2.10; Southbank\'s off-peak from 4pm; on the central city\'s edge no price', () => {
    expect(paidEntry({ area: 'outside', day: 2, from: 7, to: 19, max: 120 }).rate).toBe('$4.20');
    expect(paidEntry({ area: 'central', southbank: true, day: 2, from: 16, to: 19, max: 120 }).rate).toBe('$4.20');
    expect(paidEntry({ area: 'central', day: 2, from: 7, to: 22, max: 120 }).rate).toEqual(['$4.20', '$7.30']);
    expect(paidEntry({ area: 'edge', day: 2, from: 7, to: 19, max: 120 })).toEqual({ max: 120, zone: 'On the central city\'s edge: the price on the meter' });
    expect(cutAtRates([{ from: 7, to: 22, kind: 'paid' }], 2, true).map((w) => [w.from, w.to])).toEqual([[7, 16], [16, 22]]);
    expect(FEES.central).toEqual({ peak: 7.3, off: 4.2 });
  });
  it('the central city: the Bourke Street Mall in it, Carlton outside, Spencer Street on its edge', () => {
    const { xy } = frame(-37.81, 144.96);
    expect(feeAreaOf([144.9631, -37.8136], xy)).toBe('central');
    expect(feeAreaOf([144.9667, -37.7990], xy)).toBe('outside');
    expect(feeAreaOf([144.9530, -37.8165], xy)).toBe('edge');
  });
  it('Victoria\'s public holidays, a weekend one and its additional day both (the City\'s day in lieu); 2027\'s Grand Final Friday not set yet', () => {
    expect(HOLIDAYS['2026-11-03']).toBe('Melbourne Cup');
    expect(HOLIDAYS['2027-11-02']).toBe('Melbourne Cup');
    expect(HOLIDAYS['2026-09-25']).toBe('Friday before the AFL Grand Final');
    expect(Object.values(HOLIDAYS).filter((n) => /Grand Final/.test(n))).toHaveLength(1);
    expect([HOLIDAYS['2026-12-26'], HOLIDAYS['2026-12-28']]).toEqual(['Boxing Day', 'Boxing Day (additional day)']);
    expect(HOLIDAYS['2027-04-25']).toBe('Anzac Day');
    expect(HOLIDAYS['2027-04-26']).toBeUndefined();   // no replacement day for Anzac Day
    expect(Object.keys(HOLIDAYS)).toHaveLength(28);
  });
});

describe('Melbourne\'s clock, across both daylight saving changes (first Sunday of April and of October), and its holidays', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const city = () => globalThis.makeCity(json('data/melbourne/city.json'));
  const row = (weekday, from = 7, to = 16, flags = 1056) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
  it('a 7am loading zone is 7am AEDT (UTC+11) before 4 April 2027 and 7am AEST (UTC+10) after', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-03-29T22:00:00Z'));   // Tue 30 Mar, 9am AEDT
    expect(city().core.nextSweep(row('Wed')).start.toISOString()).toBe('2027-03-30T20:00:00.000Z');
    vi.setSystemTime(new Date('2027-04-04T12:00:00Z'));   // Sun 4 Apr, 10pm AEST: the clocks went back at 3am
    expect(city().core.nextSweep(row('Mon')).start.toISOString()).toBe('2027-04-04T21:00:00.000Z');
  });
  it('and 7am AEST before 3 October 2027, 7am AEDT after', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-09-27T00:00:00Z'));   // Mon 27 Sep, 10am AEST
    expect(city().core.nextSweep(row('Tue')).start.toISOString()).toBe('2027-09-27T21:00:00.000Z');
    vi.setSystemTime(new Date('2027-10-03T12:00:00Z'));   // Sun 3 Oct, 11pm AEDT: the clocks went forward at 2am
    expect(city().core.nextSweep(row('Tue')).start.toISOString()).toBe('2027-10-04T20:00:00.000Z');
  });
  it('Melbourne Cup Day stops a Tuesday\'s sign; Boxing Day on a Saturday stops Monday\'s too (the day in lieu)', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-11-01T00:00:00Z'));   // Mon 1 Nov, 11am AEDT; Tue 2 Nov is Melbourne Cup
    expect(city().core.nextSweep(row('Tue')).start.toISOString()).toBe('2027-11-08T20:00:00.000Z');
    vi.setSystemTime(new Date('2026-12-27T00:00:00Z'));   // Sun 27 Dec 2026; Mon 28 Dec is Boxing Day's additional day
    expect(city().core.nextSweep(row('Mon')).start.toISOString()).toBe('2027-01-03T20:00:00.000Z');
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-37.85, 144.9], [-37.77, 145.0]], fetched: {} });
  it('Australian English, Melbourne\'s time, the City\'s fines, no tow, no clearway word', () => {
    expect(c).toMatchObject({ id: 'melbourne', tz: 'Australia/Melbourne', languages: ['en-AU'], fine: '$104', tow: 'no', kindFines: { paid: '$104', loading: '$209' } });
    expect(c.words_au).toBeUndefined();
    expect(c.limit).toBeUndefined();
    expect(c.words.title.length).toBeLessThanOrEqual(60);
    expect(c.words.dataNotes).toMatch(/clearways or no stopping signs/);
    expect(c.mixedAfterpass).toBe(c.loadingAfterpass);
    // (its words never say "no parking": a loading zone's hours read as a loading zone's)
    expect(JSON.stringify(c)).not.toMatch(/no parking/i);
  });
  it('the built sides: meters priced by area, loading zones with their 30 minutes, nothing towed or time limited', () => {
    const seg = json('data/melbourne/segments.json');
    const rules = seg.b.flatMap((b) => b.d.flatMap((d) => d[2]));
    expect(seg.b.length).toBeGreaterThan(300);
    expect(rules.filter((r) => r[5] & (2 | 64 | 256 | 512))).toEqual([]);
    expect(rules.filter((r) => (r[5] & 32) && !(r[5] & 1024))).toEqual([]);
    expect(rules.filter((r) => r[5] & 1024).every((r) => seg.paid[r[7]].max === 30)).toBe(true);
    expect(rules.filter((r) => r[5] & 128).every((r) => seg.paid[r[7]].max > 0)).toBe(true);
    // (a priced entry is one of the City's four fees, or a span of two)
    const fees = new Set(['$7.30', '$4.20', '$2.10']);
    for (const e of Object.values(seg.paid)) if (e.rate) expect([].concat(e.rate).every((x) => fees.has(x))).toBe(true);
    // (every side's rules are paid, or paid and a loading zone's, or a loading zone's)
    for (const b of seg.b) for (const [, , rs] of b.d) expect(rs.every((r) => r[5] & (128 | 1024))).toBe(true);
  });
});
