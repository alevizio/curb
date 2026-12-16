// scripts/cities/gold-coast.mjs: the City of Gold Coast's bays read as CURB's rules (the sign text the City types, the parking type's
// limit and fee, loading zones), the Traffic Areas, the meters' fees by area, Queensland's holidays with the Gold Coast Show and s
// 318(3) with the City's own holiday words, the Gold Coast 500's days, the Gold Coast's clock (no daylight saving), and the built data.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { normDesc, windowsOf, bayOf, loadingOf, rulesOf, paidEntry, typeMaxOf, HOLIDAYS, holListName, holList, AREAS, LEFT_OUT_AREAS,
  EVENT_DAYS, PAID_ON_HOLIDAYS, cityJson } from './gold-coast.mjs';

const MON_FRI = [1, 2, 3, 4, 5], MON_SAT = [1, 2, 3, 4, 5, 6], ALL = [0, 1, 2, 3, 4, 5, 6];
const json = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
const bay = (type, desc, extra = {}) => ({ PARKING_TYPE: type, DESCRIPTION: desc, ...extra });
const win = (r) => r.windows.map((w) => [w.days, w.from, w.to, w.named, w.hol, w.paid, w.max]);

describe('the City\'s sign text', () => {
  it('made regular: "9.00am", "12 NOON", "MON - SAT", "9AM - 5PM", the City\'s typos', () => {
    expect(normDesc('2P 9AM - 5PM MON - FRI, 9AM - 12NOON SAT')).toBe('2P 9AM-5PM MON-FRI, 9AM-12PM SAT');
    expect(normDesc('9.00am-7.00pm ')).toBe('9:00AM-7:00PM');
    expect(normDesc('3P 9AM-5PM SAT, SUN 7 PUBLIC HOLS')).toBe('3P 9AM-5PM SAT, SUN & PUBLIC HOLS');
    expect(normDesc('4P PARKING AREA 9AM-5P MON-FRI')).toBe('4P PARKING AREA 9AM-5PM MON-FRI');
    expect(normDesc('Comm Veh 20 Mins Max 9am-5pm mon-fri & 9am-12nSat')).toMatch(/9AM-12PM SAT$/);
  });
  it('hours then days, or days then hours; hours with no days every day, not named; days with no hours all day', () => {
    expect(win(windowsOf('2P 9AM - 5PM MON-FRI, 9AM - 12 NOON SAT', '2 HOUR TIMED'))).toEqual([[MON_FRI, 9, 17, true, false, false, 120], [[6], 9, 12, true, false, false, 120]]);
    expect(win(windowsOf('2P MON-FRI 9AM-5PM SAT 9AM-12NOON', '2 HOUR TIMED'))).toEqual([[MON_FRI, 9, 17, true, false, false, 120], [[6], 9, 12, true, false, false, 120]]);
    expect(win(windowsOf('1/4P 7-9AM & 2-4PM MON-FRI', '1/4 HOUR TIMED'))).toEqual([[MON_FRI, 7, 9, true, false, false, 15], [MON_FRI, 14, 16, true, false, false, 15]]);
    expect(win(windowsOf('3P 6AM-6PM', '3 HOUR TIMED'))).toEqual([[ALL, 6, 18, false, false, false, 180]]);
    expect(win(windowsOf('8P SAT, SUN & PUBLIC HOLS', '8 HOUR TIMED'))).toEqual([[[6, 0], 0, 24, true, true, false, 480]]);
    expect(win(windowsOf('1/4P At any time', '1/4 HOUR TIMED'))).toEqual([[ALL, 0, 24, false, false, false, 15]]);
  });
  it('the type\'s limit where the text gives only hours; the text\'s own where it gives one', () => {
    expect(win(windowsOf('9am - 5pm Mon - Sat', '2 HOUR TIMED'))).toEqual([[MON_SAT, 9, 17, true, false, false, 120]]);
    expect(windowsOf('3P 9AM-5PM SAT, SUN & PUBLIC HOLS', '2 HOUR TIMED').windows[0].max).toBe(180);
    expect(typeMaxOf('1/2 HOUR TIMED')).toBe(30);
    expect(typeMaxOf('ALL DAY PAID')).toBeNull();
  });
  it('public holidays named on the sign; "MON - SUN" names its days', () => {
    expect(win(windowsOf('2P METER 9AM - 5PM (MON - SUN) INCLUDING PUBLIC HOLIDAYS', '2 HOUR PAID'))).toEqual([[[1, 2, 3, 4, 5, 6, 0], 9, 17, true, true, true, 120]]);
    expect(win(windowsOf('9AM - 7PM (ALL DAYS INC PUB HOLS)', '3 HOUR PAID'))).toEqual([[ALL, 9, 19, false, true, true, 180]]);
  });
  it('a clause at each limit: paid where it says METER, the other free with its limit', () => {
    expect(win(windowsOf('4P METER 9AM-5PM MON-SAT AND 1P TIMED 9AM-5PM SUN', '4 HOUR PAID'))).toEqual([[MON_SAT, 9, 17, true, false, true, 240], [[0], 9, 17, true, false, false, 60]]);
    // ("P METER" sets no limit of its own, and the type's belongs to the other clause)
    expect(win(windowsOf('1/2P 9AM-5PM MON-FRI & P METER 9AM-5PM SAT & SUN', '1/2 HOUR TIMED'))).toEqual([[MON_FRI, 9, 17, true, false, false, 30], [[6, 0], 9, 17, true, false, true, null]]);
    expect(win(windowsOf('1/4P 9AM - 5PM AND 2P 5PM - 10PM (EVERY DAY)', '1/4 HOUR TIMED'))).toEqual([[ALL, 9, 17, false, false, false, 15], [ALL, 17, 22, false, false, false, 120]]);
  });
  it('a word it doesn\'t read, or windows that overlap, are unread', () => {
    expect(windowsOf('CASUAL SHORT STAY', '2 HOUR TIMED').why).toMatch(/unread/);
    expect(windowsOf('2P 9AM-5PM MON-FRI, 1P 10AM-12PM MON', '2 HOUR TIMED').why).toBe('windows that overlap');
  });
});

describe('one bay', () => {
  it('timed, paid, both, a loading zone', () => {
    expect(bayOf(bay('3 HOUR TIMED', '3P 9AM-5PM MON-FRI')).cat).toBe('limit');
    expect(bayOf(bay('4 HOUR PAID', '4P METER 9AM - 5PM MON - SAT')).cat).toBe('paid');
    expect(bayOf(bay('ALL DAY PAID', 'P METER 9AM - 7PM (FIRST 4 HOURS FREE)')).windows[0]).toMatchObject({ paid: true, max: null, free4: true });
    expect(bayOf(bay('4 HOUR PAID', '4P METER 9AM-5PM MON-SAT AND 1P TIMED 9AM-5PM SUN')).cat).toBe('paidlim');
    expect(bayOf(bay('LOADING ZONE', 'LOADING ZONE ALL VEHICLES 20 MIN MAX'))).toMatchObject({ cat: 'loading', max: 20 });
  });
  it('unrestricted: free, signed or not; its sign\'s limit where it has one', () => {
    expect(bayOf(bay('UNRESTRICTED', null))).toEqual({ cat: 'free', signed: false });
    expect(bayOf(bay('UNRESTRICTED', 'NO LIMIT'))).toEqual({ cat: 'free', signed: true });
    expect(bayOf(bay('UNRESTRICTED', 'Unrestricted'))).toEqual({ cat: 'free', signed: false });
    // (a "P" sign typed with its Traffic Area's hours: Hedges Avenue's signs say no limit)
    expect(bayOf(bay('3 HOUR TIMED', 'P PARALLEL PARKING - CENTRAL TRAFFIC AREA - 9AM-5PM MON-FRI')).cat).toBe('other');
    expect(bayOf(bay('UNRESTRICTED', '3P 9AM - 5PM SAT SUN & PUBLIC HOLIDAY EXCEPT AS SIGNED')).cat).toBe('limit');
  });
  it('a bay a car can\'t use, or a sign this build doesn\'t model, is left out', () => {
    for (const [t, d] of [['DISABLED', 'DISABLED PARKING'], ['BUS ZONE', 'BUS ZONE'], ['MOTORCYCLE', 'P MOTOR BIKES ONLY'], ['RESTRICTED', 'NSAT CARS WITH TRAILERS ONLY'],
      ['1 HOUR TIMED', '1P 7AM-4PM SCHOOL DAYS'], ['3 HOUR TIMED', '8AM-5PM MON-SAT. \n6AM - 3PM SUN MARKET DAYS ONLY'], ['4 HOUR PAID', '9AM - 7PM (MON - SUN INC PUBLIC HOLIDAYS) AND TAXI ZONE 10PM - MID FRI & SAT AND MID - 6AM SAT & SUN'],
      ['2 HOUR TIMED', null], ['OTHER', 'P2MIN 7AM-5PM EXCEPT AS SIGNED - STAFF PARKING PERMIT AREA']]) expect(bayOf(bay(t, d)).cat).toBe('other');
  });
});

describe('loading zones (the City\'s Safe & legal parking page: 20 minutes where the sign gives none, 30 for a commercial one)', () => {
  it('its time, its hours, at all times where it names none', () => {
    expect(loadingOf(normDesc('Comm vehicles - 20 Minutes Max 9am - 5pm Mon - Sun'))).toMatchObject({ cat: 'loading', max: 20, commercial: true, windows: [{ days: [1, 2, 3, 4, 5, 6, 0], from: 9, to: 17, named: true }] });
    expect(loadingOf('LOADING ZONE')).toMatchObject({ max: 20, windows: [{ days: ALL, from: 0, to: 24, named: false }] });
    expect(loadingOf('COMMERCIAL VEHICLES ONLY')).toMatchObject({ max: 30, commercial: true });
  });
  it('a passenger zone, school days, another use at other hours, a limit beside it: left out', () => {
    for (const d of ['LOADING ZONE PASSENGERS 2 MINS MAX', 'LOADING ZONE PASSENGERS 2 MINUTE 7-9AM & 2-4PM SCHOOL DAYS', 'COMMERCIAL VEH 20 MIN MAX 6AM-6PM MON-SUN - TAXI ZONE 6PM-6AM MON-SUN.',
      'LOADING ZONE COMMERCIAL VEH 20 MINS MAX & 1/4P 8-9AM AND 2:30-3:30PM MON-FRI']) expect(loadingOf(normDesc(d)).cat).toBe('other');
  });
});

describe('a bay\'s rules and public holidays (Road Rules s 318(3), and the City\'s pages)', () => {
  const keyOf = (kind, w) => `${kind}:${w.max}`;
  it('a sign naming its days stops on public holidays; one naming none, or naming them, doesn\'t', () => {
    const r = (desc, type, suburb = 'NERANG') => rulesOf('limit', windowsOf(desc, type).windows, { suburb, keyOf });
    expect(r('2P 9AM-5PM MON-FRI', '2 HOUR TIMED').rules).toEqual(MON_FRI.map((d) => [d, 9, 17, 31, 0, 512, 0, 'limit:120']));
    expect(r('3P 6AM-6PM', '3 HOUR TIMED').rules.every((x) => x[5] === 513)).toBe(true);
    // ("SAT, SUN & PUBLIC HOLS": Saturday and Sunday, and the holidays on the other days as a list of dates)
    const s = r('3P 9AM-5PM SAT, SUN & PUBLIC HOLS', '3 HOUR TIMED');
    expect(s.rules).toEqual([[6, 9, 17, 31, 0, 513, 0, 'limit:180'], [0, 9, 17, 31, 0, 513, 0, 'limit:180'], [-1, 9, 17, 0, 0, 513, 'hol12345', 'limit:180']]);
    expect(s.lists).toEqual(['hol12345']);
  });
  it('meters charge on public holidays in the City\'s five metered areas; time limits hold in Surfers Paradise, Broadbeach and Burleigh Heads', () => {
    const paid = rulesOf('paid', windowsOf('4P METER 9AM - 5PM MON - SAT', '4 HOUR PAID').windows, { suburb: 'SOUTHPORT', keyOf });
    expect(paid.rules.filter((x) => x[0] >= 0).every((x) => x[5] === 129)).toBe(true);
    // (a holiday takes its own day's window: no list of dates, so never two windows on one day)
    expect(paid.lists).toEqual([]);
    const sat = rulesOf('limit', windowsOf('2P 9AM-5PM MON-FRI, 9AM-12PM SAT', '2 HOUR TIMED').windows, { suburb: 'SURFERS PARADISE', keyOf });
    expect(sat.lists).toEqual([]);
    expect(sat.rules.every((x) => x[5] === 513)).toBe(true);
    expect(PAID_ON_HOLIDAYS.has('BURLEIGH HEADS')).toBe(true);
    const lim = (suburb) => rulesOf('limit', windowsOf('3P 9AM-5PM MON-FRI', '3 HOUR TIMED').windows, { suburb, keyOf }).rules[0][5];
    expect(lim('SURFERS PARADISE')).toBe(513);
    expect(lim('SOUTHPORT')).toBe(512);
    // (a Traffic Area's limit stops on them even there: its page says so)
    expect(rulesOf('limit', [{ ...AREAS['CENTRAL TRAFFIC AREA'], hol: false, paid: false, area: true }], { suburb: 'SURFERS PARADISE', keyOf }).rules[0][5]).toBe(512);
  });
  it('a loading zone: flag 32 | 1024, at all times every day, holidays too', () => {
    const ld = loadingOf('LOADING ZONE');
    expect(rulesOf('loading', ld.windows, { suburb: 'SOUTHPORT', keyOf: () => 'l20' }).rules).toEqual([1, 2, 3, 4, 5, 6, 0].map((d) => [d, 0, 24, 31, 0, 1057, 0, 'l20']));
  });
  it('the holiday lists: the holidays on the days a window doesn\'t name', () => {
    expect(holListName([6, 0])).toBe('hol12345');
    expect(holList('hol12345')).toContain('2027-01-26');   // Australia Day, a Tuesday
    expect(holList('hol12345')).not.toContain('2026-04-25');   // Anzac Day 2026, a Saturday
  });
});

describe('the Traffic Areas and the Gold Coast 500', () => {
  it('the areas in force, as the City\'s pages give them; the postponed and event-only ones left out', () => {
    expect(AREAS['CENTRAL TRAFFIC AREA']).toMatchObject({ max: 180, days: MON_FRI, from: 9, to: 17, named: true });
    expect(AREAS['SOUTHERN TRAFFIC AREA']).toMatchObject({ max: 240, days: ALL, named: false });
    expect(AREAS['MERMAID BEACH TO BURLEIGH HEADS TRAFFIC AREA']).toBeUndefined();
    expect(LEFT_OUT_AREAS['MERMAID BEACH TO BURLEIGH HEADS TRAFFIC AREA']).toMatch(/postponed/);
  });
  it('Main Beach on the Gold Coast 500\'s days, typed from the organiser\'s calendar: fails once they have passed', () => {
    expect(EVENT_DAYS.mainBeach.dates).toEqual(['2027-10-22', '2027-10-23', '2027-10-24']);
    expect(new Date().toISOString().slice(0, 10) <= EVENT_DAYS.mainBeach.dates[2]).toBe(true);
  });
});

describe('the meters\' fees (the City\'s area pages)', () => {
  it('by suburb and street; Burleigh Heads without a price', () => {
    expect(paidEntry({ suburb: 'SOUTHPORT', street: 'NIND STREET', max: 240 })).toEqual({ rate: ['$4.20', '$6.40'], max: 240, zone: 'Southport · $4.20 an hour for the first 2 hours, then $6.40' });
    expect(paidEntry({ suburb: 'SOUTHPORT', street: 'NIND STREET', max: null }).zone).toMatch(/\$10\.50 all day/);
    expect(paidEntry({ suburb: 'SURFERS PARADISE', street: 'ORCHID AVENUE', max: 120 }).rate).toBe('$6.20');
    expect(paidEntry({ suburb: 'BROADBEACH', street: 'SURF PARADE', max: 120 }).rate).toEqual(['$4.50', '$5.50']);
    expect(paidEntry({ suburb: 'BROADBEACH', street: 'ALBERT AVENUE', max: 240 }).rate).toEqual(['$3.00', '$5.50']);
    expect(paidEntry({ suburb: 'SURFERS PARADISE', street: 'OUYAN STREET', max: null })).toEqual({ rate: '$3.20', zone: 'Bundall · up to $8.40 a day' });
    expect(paidEntry({ suburb: 'BURLEIGH HEADS', street: 'GOODWIN TERRACE', max: 180 })).toEqual({ max: 180, zone: 'Burleigh Heads' });
    expect(paidEntry({ suburb: 'SURFERS PARADISE', street: 'BUNDALL ROAD', max: null, free4: true })).toEqual({ zone: 'Surfers Paradise · First 4 hours free' });
  });
});

describe('Queensland\'s public holidays on the Gold Coast and its clock', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  it('2026 and 2027: the Gold Coast Show, never the Ekka', () => {
    expect(HOLIDAYS['2026-08-28']).toBe('Gold Coast Show');
    expect(HOLIDAYS['2027-08-27']).toBe('Gold Coast Show');
    expect(HOLIDAYS['2027-08-11']).toBeUndefined();
    expect(HOLIDAYS['2027-04-26']).toBe('Anzac Day');
    expect(Object.keys(HOLIDAYS).length).toBe(27);
  });
  const city = () => globalThis.makeCity(json('data/gold-coast/city.json'));
  const r = (weekday, from, to, flags = 1056) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
  it('9am is 9am AEST (UTC+10) all year, and a Friday Show holiday stops a weekday loading zone (s 318(3))', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-05T00:00:00Z'));   // Tue 5 Jan, 10am AEST
    expect(city().core.nextSweep(r('Wed', 9, 17)).start.toISOString()).toBe('2027-01-05T23:00:00.000Z');
    vi.setSystemTime(new Date('2027-08-25T00:00:00Z'));   // Wed 25 Aug; Fri 27 Aug is the Gold Coast Show
    expect(city().core.nextSweep(r('Fri', 9, 17)).start.toISOString()).toBe('2027-09-02T23:00:00.000Z');
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-28.2, 153.3], [-27.8, 153.5]], fetched: {} });
  it('Australian English, the Gold Coast\'s time, the City\'s fines, no tow', () => {
    expect(c).toMatchObject({ id: 'gold-coast', tz: 'Australia/Brisbane', languages: ['en-AU'], fine: '$115', tow: 'no', kindFines: { paid: '$115', disc: '$115', loading: '$138' } });
    expect(c.words_au).toBeUndefined();
    expect(c.words.title.length).toBeLessThanOrEqual(60);
    expect(c.words.dataNotes).toMatch(/no clearways, no stopping signs or yellow lines/);
  });
  it('the built sides: paid ones priced where the City gives a fee, loading zones with their time, holidays as above', () => {
    const seg = json('data/gold-coast/segments.json');
    const rules = seg.b.flatMap((b) => b.d.flatMap((d) => d[2]));
    expect(seg.b.length).toBeGreaterThan(1000);
    // (no clearway, no stopping or towing rule: the City publishes none)
    expect(rules.filter((r) => r[5] & (2 | 64))).toEqual([]);
    expect(rules.filter((r) => (r[5] & 32) && !(r[5] & 1024))).toEqual([]);
    expect(rules.filter((r) => r[5] & 1024).every((r) => seg.paid[r[7]].max > 0)).toBe(true);
    expect(rules.filter((r) => r[5] & 512).every((r) => seg.paid[r[7]].max > 0)).toBe(true);
    // (every list a rule names is in the file; a holiday list holds holidays only)
    for (const r of rules.filter((x) => typeof x[6] === 'string')) expect(seg.dates[r[6]].length).toBeGreaterThan(0);
    for (const [n, ds] of Object.entries(seg.dates)) if (n.startsWith('hol')) expect(ds.every((d) => HOLIDAYS[d])).toBe(true);
    // (paid, then time limited sides exist, their rules paid or time limited only)
    const mixed = seg.b.flatMap((b) => b.d.map((d) => d[2])).filter((rs) => rs.some((r) => r[5] & 128) && rs.some((r) => r[5] & 512));
    expect(mixed.every((rs) => rs.every((r) => r[5] & (128 | 512)))).toBe(true);
  });
});
