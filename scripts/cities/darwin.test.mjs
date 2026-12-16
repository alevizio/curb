// scripts/cities/darwin.test.mjs: the City of Darwin's CBD bays read as CURB's rules (a bay's zone, the PayStay hours that leave a
// zone out, the zones' prices and longest stays from the Fees and Charges 2026/27), the NT's public holidays, Darwin's clock (UTC+9:30,
// no daylight saving), and the built data.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { bayOf, psHour, rulesOf, paidEntry, ZONES, HOLIDAYS, cityJson, LOADING_HOURS, plateMismatch, SCHOOL_STREETS } from './darwin.mjs';

const json = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
// a PayStay row as the layer has it: Zone A's, and Cavenagh Street's Zone B paid from "1530" to "17"
const PS_A = { ZoneDescription: 'ZONE A', TimeStart: 8, TimeEnd: 17, COSTPERHOUR: 250 };
const PS_B_LATE = { ZoneDescription: 'ZONE B', TimeStart: 1530, TimeEnd: 17, COSTPERHOUR: 180 };
const PS_B_LATE2 = { ZoneDescription: 'ZONE B', TimeStart: 1530, TimeEnd: 1700, COSTPERHOUR: 180 };
// the one Zone C polygon whose price and stay are Zone B's (the Esplanade, 80001800)
const PS_C_AS_B = { ZoneDescription: 'ZONE C', TimeStart: 8, TimeEnd: 17, COSTPERHOUR: 180 };
const keyOf = (e) => e;   // (the entry itself, in place of its key)

describe('a bay\'s zone', () => {
  it('Zones A, B and C are paid, 1/4P a time limit, ZONE LOADING a loading zone', () => {
    expect(bayOf('Zone A', PS_A)).toEqual({ use: 'paid', zone: 'A', noPrice: false });
    expect(bayOf('Zone B', null)).toEqual({ use: 'paid', zone: 'B', noPrice: false });
    expect(bayOf('Zone C', { ...PS_A, ZoneDescription: 'ZONE C', COSTPERHOUR: 130 })).toEqual({ use: 'paid', zone: 'C', noPrice: false });
    expect(bayOf('ZONE FREE SHORT TERM PARKING', null)).toEqual({ use: 'limit' });
    expect(bayOf('ZONE LOADING', null)).toEqual({ use: 'loading' });
  });
  it('bays a car can\'t use, and time limits with no hours in the data, are left out', () => {
    for (const z of ['ZONE MOTORCYCLE', 'ZONE PUBLIC BUS', 'ZONE TAXI', 'ZONE DISABLED', 'ZONE OTHER', 'City of Darwin Permit Parking Bay', '4 x 30 minute parking bay', '2 x 15 minute parking bay', 'ZONE OFF-STREET', ''])
      expect(bayOf(z, null).use).toBe('out');
  });
  it('reads PayStay\'s time fields both ways ("8", "17"; "1530", "1700", "630") and leaves out a zone paid from 3:30pm only', () => {
    expect([psHour(8), psHour(17), psHour(1530), psHour(1700), psHour(630)]).toEqual([8, 17, 15.5, 17, 6.5]);
    expect(bayOf('Zone B', PS_B_LATE).use).toBe('out');
    expect(bayOf('Zone B', PS_B_LATE2).why).toMatch(/15\.5 to 17 only/);
  });
  it('a Zone C bay in the polygon priced as Zone B: paid in its hours, no price or longest stay (the price on the meter)', () => {
    const b = bayOf('Zone C', PS_C_AS_B);
    expect(b).toEqual({ use: 'paid', zone: 'C', noPrice: true });
    expect(rulesOf(b, keyOf)[0][7]).toEqual({ zone: 'Zone C · the price on the meter' });
  });
});

describe('what Street View found the data doesn\'t carry (owner pick 2026-12-16, "Fix and recheck")', () => {
  it('a sign plate naming another zone than most of its bays (Woods Street: a Zone C plate over bays typed Zone B)', () => {
    expect(plateMismatch('Zone C', ['Zone B', 'Zone B', 'Zone B'])).toBe('Zone B');
    expect(plateMismatch('Zone A', ['Zone A', 'Zone A', 'ZONE MOTORCYCLE'])).toBe(null);
    // (bays a car can't use, or a plate that isn't a paid zone's, decide nothing)
    expect(plateMismatch('Zone A', ['ZONE DISABLED', 'ZONE DISABLED', 'Zone A'])).toBe(null);
    expect(plateMismatch('Off Street', ['Zone B'])).toBe(null);
    expect(plateMismatch('Zone B', [])).toBe(null);
  });
  it('school kerbs: Lindsay and Smith Streets only', () => {
    expect(['LINDSAY STREET', 'SMITH STREET'].every((s) => SCHOOL_STREETS.test(s))).toBe(true);
    expect(SCHOOL_STREETS.test('MITCHELL STREET')).toBe(false);
  });
  it('the build left them out: two schools\' kerbs and four stretches, nothing of the plates\' layer published', () => {
    const r = json('data/darwin/report.json'), seg = fs.readFileSync(new URL('../../data/darwin/segments.json', import.meta.url), 'utf8');
    expect(r.rules.leftOut.schools.schools.length).toBeGreaterThan(0);
    expect(r.rules.leftOut.plateStretches).toHaveLength(4);
    expect(seg).not.toMatch(/Assetic|AVRTLTNG|COD_[ABC]\d/);
    expect(JSON.stringify(json('data/darwin/city.json'))).not.toMatch(/Assetic|sign-plate/);
  });
});

describe('the rules, the fees and the holidays', () => {
  it('Zone A: $3.30 an hour Monday to Friday 8am to 5pm, $2.00 Saturday 8am to 2pm, 2 hours at most; stopped by public holidays', () => {
    const r = rulesOf({ use: 'paid', zone: 'A' }, keyOf);
    expect(r.map((x) => x.slice(0, 6))).toEqual([...[1, 2, 3, 4, 5].map((d) => [d, 8, 17, 31, 0, 128]), [6, 8, 14, 31, 0, 128]]);
    expect(r[0][7]).toEqual({ rate: '$3.30', max: 120, zone: 'Zone A' });
    expect(r[5][7]).toEqual({ rate: '$2.00', max: 120, zone: 'Zone A · Saturday rate' });
  });
  it('Zone B: $2.40, 3 hours at most; Zone C: $2.00, $10.00 a day; both Monday to Friday 8am to 5pm only', () => {
    const b = rulesOf({ use: 'paid', zone: 'B' }, keyOf), c = rulesOf({ use: 'paid', zone: 'C' }, keyOf);
    expect(b.map((x) => x[0])).toEqual([1, 2, 3, 4, 5]);
    expect(b[0][7]).toEqual({ rate: '$2.40', max: 180, zone: 'Zone B' });
    expect(c.map((x) => x[0])).toEqual([1, 2, 3, 4, 5]);
    expect(c[0][7].rate).toBe('$2.00');
    expect(c[0][7].zone).toBe('Zone C · $10.00 a day');
    expect(paidEntry('B', ZONES.B.windows[0], { noPrice: true })).toEqual({ zone: 'Zone B · the price on the meter' });
  });
  it('1/4P: free for 15 minutes at all times, every day, public holidays too (flag 512 | 1)', () => {
    const r = rulesOf({ use: 'limit' }, keyOf);
    expect(r.map((x) => x.slice(0, 6))).toEqual([1, 2, 3, 4, 5, 6, 0].map((d) => [d, 0, 24, 31, 0, 513]));
    expect(r[0][7]).toEqual({ max: 15 });
  });
  it('a loading zone: no parking for other cars (flag 32 | 1024), its 15 minutes; with no hours in the data, at all times (flag 1)', () => {
    const r = rulesOf({ use: 'loading' }, keyOf);
    expect(r[0][7]).toEqual({ max: 15 });
    if (!LOADING_HOURS) expect(r.map((x) => x.slice(0, 6))).toEqual([1, 2, 3, 4, 5, 6, 0].map((d) => [d, 0, 24, 31, 0, 1057]));
    else expect(r.every((x) => (x[5] & 1056) === 1056 && !(x[5] & 1))).toBe(true);
  });
  it('the NT\'s public holidays, 2026 and 2027, with the additional days; Picnic Day; no part days, no Darwin Show Day', () => {
    expect(Object.keys(HOLIDAYS)).toHaveLength(27);
    expect(HOLIDAYS['2026-08-03']).toBe('Picnic Day');
    expect(HOLIDAYS['2027-08-02']).toBe('Picnic Day');
    expect(HOLIDAYS['2026-12-28']).toBe('Boxing Day (additional day)');
    expect(HOLIDAYS['2027-04-26']).toBe('Anzac Day');
    expect(HOLIDAYS['2027-12-27']).toBe('Christmas Day (additional day)');
    for (const d of ['2026-07-24', '2027-07-23', '2026-12-24', '2026-12-31']) expect(HOLIDAYS[d]).toBeUndefined();
    // (Picnic Day is the first Monday of August)
    for (const d of ['2026-08-03', '2027-08-02']) expect(new Date(d + 'T12:00:00Z').getUTCDay()).toBe(1);
  });
});

describe('Darwin\'s clock (UTC+9:30, no daylight saving) and its holidays', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const city = () => globalThis.makeCity(json('data/darwin/city.json'));
  const row = (weekday, from = 8, to = 17, flags = 128) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
  it('8am is 8am ACST (UTC+9:30) in December and in July alike', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));   // Tue 15 Dec, 9:30pm
    expect(city().core.nextSweep(row('Wed')).start.toISOString()).toBe('2026-12-15T22:30:00.000Z');
    vi.setSystemTime(new Date('2027-07-05T12:00:00Z'));   // Mon 5 Jul 2027, 9:30pm
    expect(city().core.nextSweep(row('Tue')).start.toISOString()).toBe('2027-07-05T22:30:00.000Z');
  });
  it('Picnic Day stops a Monday\'s paid hours; Boxing Day on a Saturday stops Monday\'s too (the additional day)', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-08-02T02:00:00Z'));   // Sun 2 Aug 2026; Mon 3 Aug is Picnic Day
    expect(city().core.nextSweep(row('Mon')).start.toISOString()).toBe('2026-08-09T22:30:00.000Z');
    vi.setSystemTime(new Date('2026-12-27T02:00:00Z'));   // Sun 27 Dec 2026; Mon 28 Dec is Boxing Day's additional day
    expect(city().core.nextSweep(row('Mon')).start.toISOString()).toBe('2027-01-03T22:30:00.000Z');
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-12.47, 130.83], [-12.45, 130.85]], fetched: {} });
  it('Australian English, Darwin\'s time, the NT\'s fines, no tow, no clearway word, the time limit kind named', () => {
    expect(c).toMatchObject({ id: 'darwin', tz: 'Australia/Darwin', languages: ['en-AU'], fine: '$40', tow: 'no', kindFines: { paid: '$40', disc: '$40', loading: '$50' } });
    expect(c.words_au).toBeUndefined();
    expect(c.limit).toEqual({ name: 'Time limit', about: 'free parking with a time limit' });
    expect(c.words.title.length).toBeLessThanOrEqual(60);
    expect(c.words.dataNotes).toMatch(/yellow lines or no stopping zones/);
    expect(c.covers).toEqual(['Darwin CBD']);
    expect(JSON.stringify(c)).not.toMatch(/no parking|clearway/i);
  });
  it('the built sides: Zones A, B and C at their fees, 1/4P and loading zones with their 15 minutes, nothing towed', () => {
    const seg = json('data/darwin/segments.json');
    const rules = seg.b.flatMap((b) => b.d.flatMap((d) => d[2]));
    expect(seg.b.length).toBeGreaterThan(200);
    expect(rules.filter((r) => r[5] & (2 | 64 | 256))).toEqual([]);
    expect(rules.filter((r) => (r[5] & 32) && !(r[5] & 1024))).toEqual([]);
    expect(rules.filter((r) => r[5] & (512 | 1024)).every((r) => seg.paid[r[7]].max === 15)).toBe(true);
    const fees = new Set(['$3.30', '$2.00', '$2.40']);
    for (const r of rules.filter((x) => x[5] & 128)) { const e = seg.paid[r[7]]; expect(!e.rate || fees.has(e.rate)).toBe(true); expect(e.zone).toMatch(/^Zone [ABC]/); }
    // (paid only on weekdays 8am to 5pm, and Zone A on Saturdays to 2pm; never on a Sunday)
    for (const r of rules.filter((x) => x[5] & 128)) expect(r[0] === 6 ? [r[1], r[2]] : [r[0] >= 1 && r[0] <= 5, r[1], r[2]]).toEqual(r[0] === 6 ? [8, 14] : [true, 8, 17]);
    for (const b of seg.b) expect(b.h).toBe('Darwin City');
  });
});
