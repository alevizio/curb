// scripts/cities/perth.mjs: the City of Perth's bay restrictions read as CURB's rules (the sign text the City types, its fee flag, a
// bay's polygons joined), the fee schedule's kerbside rates, WA's holidays and Road Traffic Code r 303, Perth's clock (no daylight
// saving), and the built data's shape.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { normDesc, windowsOf, restrictionOf, bayUse, paidEntry, ringsOf, AREAS, BROWN, HOLIDAYS, cityJson } from './perth.mjs';

const MON_FRI = [1, 2, 3, 4, 5], MON_SAT = [1, 2, 3, 4, 5, 6], ALL = [0, 1, 2, 3, 4, 5, 6];
const json = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
const row = (type, fee, desc) => ({ RESTRICT_TYPE: type, RESTRICT_CODE: '', FEE: fee, RESTRICT_DESC: desc });
const keyOf = (kind, max) => `${kind}:${max}`;

describe('the City\'s sign text', () => {
  it('made regular: "MON - FR", "7.30AM", "12NOON", "3HOUR"', () => {
    expect(normDesc('MOTOR VEHICLE  4 HOUR MON - FR 5PM-12AM')).toBe('MOTOR VEHICLE 4 HOUR MON-FRI 5PM-12AM');
    expect(normDesc('CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM')).toBe('CLEARWAY MON-FRI 7:30AM-9AM, 4:15PM-6PM');
    expect(normDesc('MOTOR VEHICLE 3HOUR MON-FRI 8AM-4.15PM, SAT 8AM-12Noon')).toBe('MOTOR VEHICLE 3 HOUR MON-FRI 8AM-4:15PM, SAT 8AM-12PM');
  });
  it('days first, hours after; hours with no days take the window\'s before them; a midnight end is 24', () => {
    expect(windowsOf('MON-FRI 7:30AM-9AM, 4:15PM-6PM').map((w) => [w.days, w.from, w.to, w.named]))
      .toEqual([[MON_FRI, 7.5, 9, true], [MON_FRI, 16.25, 18, true]]);
    expect(windowsOf('MON-SAT 8AM-6PM, SUN 12-6PM').map((w) => [w.days, w.from, w.to])).toEqual([[MON_SAT, 8, 18], [[0], 12, 18]]);
    expect(windowsOf('MON - FR 5PM-12AM')[0]).toMatchObject({ days: MON_FRI, from: 17, to: 24 });
    expect(windowsOf('SAT - SUN')[0]).toMatchObject({ days: [6, 0], from: 0, to: 24, named: true });
    expect(windowsOf('AT ALL TIMES')[0]).toMatchObject({ days: ALL, from: 0, to: 24, named: false });
  });
  it('a fee word before a window marks it and those after; one after a window marks that window', () => {
    expect(windowsOf('MON - FRI 8AM-6PM (FEE), SAT-SUN 9AM-9PM(NO FEE)').map((w) => w.fee)).toEqual([true, false]);
    expect(windowsOf('FEE PAYABLE, MON-SAT 8AM-6PM, SUN 12PM-6PM NO FEE').map((w) => w.fee)).toEqual([true, false]);
    expect(windowsOf('MON-SAT 8AM-6PM, NO FEE SUN 12PM-6PM').map((w) => w.fee)).toEqual([null, false]);
  });
  it('a word it doesn\'t read, or windows that overlap, are unread', () => {
    expect(windowsOf('FRI 6PM-SAT 8AM')).toBeNull();
    expect(windowsOf('MON-FRI 8AM-6PM, MON 9AM-10AM')).toBeNull();
  });
});

describe('one restriction polygon', () => {
  it('a motor vehicle bay: its longest stay, paid by the row\'s fee flag and the text\'s fee words', () => {
    expect(restrictionOf(row('MOTOR VEHICLE PARKING', 'Y', 'MOTOR VEHICLE 3 HOUR MON-FRI 8AM-6PM'))).toEqual({ cat: 'mv', max: 180,
      windows: [{ days: MON_FRI, named: true, from: 8, to: 18, fee: true }] });
    const nofee = restrictionOf(row('MOTOR VEHICLE NO FEE', 'N', 'MOTOR VEHICLE 2 HOUR MON-FRI 8AM-5.30PM NO FEE'));
    expect(nofee.windows.map((w) => [w.from, w.to, w.fee])).toEqual([[8, 17.5, false]]);
    expect(restrictionOf(row('MOTOR VEHICLE PARKING', 'Y', 'MOTOR VEHICLE  NO TIME LIMIT MON-FRI 8AM-6PM')).max).toBeNull();
  });
  it('a Sunday window the text doesn\'t mark "NO FEE" stays paid, the stricter reading (Newcastle Street\'s sign asks no fee then)', () => {
    const r = restrictionOf(row('MOTOR VEHICLE PARKING', 'Y', 'MOTOR VEHICLE 2 HOUR MON-FRI 9AM-4.15PM, SAT 8AM-6PM, SUN 12PM-6PM'));
    expect(r.windows.map((w) => w.fee)).toEqual([true, true, true]);
    // ("MON-SUN" says Sunday itself)
    expect(restrictionOf(row('MOTOR VEHICLE PARKING', 'Y', 'MOTOR VEHICLE 3 HOUR MON-SUN 8AM-6PM')).windows[0].fee).toBe(true);
  });
  it('a clearway, a resident permit zone, no standing; bays a car can\'t use; a type and code swapped', () => {
    expect(restrictionOf(row('CLEARWAY (AM & PM)', 'N', 'CLEARWAY MON-FRI 7.00AM-9AM, 4.15PM-6PM')).windows.map((w) => [w.from, w.to])).toEqual([[7, 9], [16.25, 18]]);
    expect(restrictionOf(row('NO STANDING', 'N', 'NO STANDING AT ALL TIMES RESIDENT PERMITS EXCEPTED AREA 1'))).toEqual({ cat: 'permit', area: 1 });
    expect(restrictionOf(row('NO STANDING', 'N', 'NO STANDING AT ALL TIMES POLICE VEHICLES EXCEPTED'))).toEqual({ cat: 'nostop' });
    expect(restrictionOf(row('NO STANDING', 'N', 'NO STANDING OTHER TIMES (ALFRESCO)')).cat).toBe('other');
    expect(restrictionOf(row('LOADING ZONE', 'N', 'LOADING ZONE 30 MIN MON-SAT 8AM-6PM'))).toEqual({ cat: 'loading', max: 30,
      windows: [{ days: MON_SAT, named: true, from: 8, to: 18, fee: null }] });
    expect(restrictionOf(row('LOADING ZONE', 'Y', 'LOADING ZONE 15 MIN AT ALL TIMES'))).toMatchObject({ cat: 'loading', max: 15, windows: [{ days: ALL, named: false, from: 0, to: 24 }] });
    expect(restrictionOf(row('MOTORCYCLE NO FEE', 'N', 'MOTORCYCLE 3 HOUR MON-FRI 8AM-6PM NO FEE')).why).toBe('motorcycle bay');
    expect(restrictionOf(row('TC 15M', 'N', 'CHARTER VEHICLE 15 MIN FRI 6PM-SAT 8AM 12 SEATS OR MORE')).why).toBe('charter vehicles');
    expect(restrictionOf(row('MOTOR VEHICLE PARKING', 'Y', 'MOTOR VEHICLE 2 HOUR MON-SAT 8AM-6PM - ELECTRIC VEHICLES ONLY')).cat).toBe('other');
    expect(restrictionOf(row('NO PARKING', 'N', 'NO PARKING AT ALL TIMES')).cat).toBe('other');
  });
});

describe('a bay\'s use and rules', () => {
  const mv = (fee, desc) => restrictionOf(row('MOTOR VEHICLE PARKING', fee, desc));
  const cw = (desc) => restrictionOf(row('CLEARWAY (AM & PM)', 'N', desc));
  it('paid: its windows flag 128, stopped by a public holiday where the sign names its days (r 303)', () => {
    const u = bayUse([mv('Y', 'MOTOR VEHICLE 3 HOUR MON-FRI 8AM-6PM')], keyOf);
    expect(u.use).toBe('paid');
    expect(u.rules).toEqual(MON_FRI.map((d) => [d, 8, 18, 31, 0, 128, 0, 'paid:180']));
  });
  it('paid, then clearway: paid around the clearway\'s hours, the clearway tows (flag 2 | 32)', () => {
    const u = bayUse([cw('CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM'), mv('Y', 'MOTOR VEHICLE 1 HOUR MON-FRI 9AM-4.15PM, SAT 8AM-6PM')], keyOf);
    expect(u.use).toBe('paidcw');
    expect(u.rules.filter((r) => r[0] === 1)).toEqual([[1, '7:30', 9, 31, 0, 34], [1, 9, '16:15', 31, 0, 128, 0, 'paid:60'], [1, '16:15', 18, 31, 0, 34]]);
    expect(u.rules.filter((r) => r[0] === 6)).toEqual([[6, 8, 18, 31, 0, 128, 0, 'paid:60']]);
  });
  it('a paid window the clearway covers is cut around it', () => {
    const u = bayUse([cw('CLEARWAY MON-FRI 4PM-6PM'), mv('Y', 'MOTOR VEHICLE 2 HOUR MON-FRI 8AM-6PM')], keyOf);
    expect(u.rules.filter((r) => r[0] === 2)).toEqual([[2, 8, 16, 31, 0, 128, 0, 'paid:120'], [2, 16, 18, 31, 0, 34]]);
  });
  it('a time limit (flag 512); a resident permit zone at every hour (1 | 32 | 256), holidays too', () => {
    expect(bayUse([restrictionOf(row('MOTOR VEHICLE NO FEE', 'N', 'MOTOR VEHICLE 1 HOUR NO FEE MON-SAT 8AM-6PM'))], keyOf).rules[0]).toEqual([1, 8, 18, 31, 0, 512, 0, 'limit:60']);
    const p = bayUse([restrictionOf(row('NO STANDING', 'N', 'NO STANDING AT ALL TIMES RESIDENT PERMITS EXCEPTED AREA 1'))], keyOf);
    expect(p.use).toBe('permit');
    expect(p.rules).toEqual(ALL.map((d) => [d, 0, 24, 31, 0, 289]));
  });
  it('paid, then time limited: its paid windows flag 128, its free ones 512 with their limit (owner pick 2026-12-16)', () => {
    const u = bayUse([mv('Y', 'MOTOR VEHICLE 1 HOUR FEE PAYABLE, MON-SAT 8AM-6PM, SUN 12PM-6PM NO FEE')], keyOf);
    expect(u.use).toBe('paidlim');
    expect(u.rules).toEqual([...MON_SAT.map((d) => [d, 8, 18, 31, 0, 128, 0, 'paid:60']), [0, 12, 18, 31, 0, 512, 0, 'limit:60']]);
    const wk = bayUse([mv('Y', 'MOTOR VEHICLE 3 HOUR MON-FRI 8AM-6PM (FEE), SAT-SUN 9AM-9PM(NO FEE)')], keyOf);
    expect(wk.rules.filter((r) => r[0] === 6 || r[0] === 0)).toEqual([[6, 9, 21, 31, 0, 512, 0, 'limit:180'], [0, 9, 21, 31, 0, 512, 0, 'limit:180']]);
    // (two polygons: the weekdays' fee, Sunday's limit)
    expect(bayUse([mv('Y', 'MOTOR VEHICLE 1 HOUR MON-SAT 8AM-6PM'), restrictionOf(row('MOTOR VEHICLE NO FEE', 'N', 'MOTOR VEHICLE 1 HOUR SUN 12PM-6PM NO FEE'))], keyOf).use).toBe('paidlim');
    // (a Sunday the text doesn't mark "NO FEE" stays paid, the stricter reading)
    expect(bayUse([mv('Y', 'MOTOR VEHICLE 2 HOUR MON-SAT 8AM-6PM, SUN 12-6PM')], keyOf).use).toBe('paid');
  });
  it('a loading zone: no parking for other cars in its hours (flag 32 | 1024), its limit, a clearway beside it where it has one', () => {
    const ld = (fee, desc) => restrictionOf(row('LOADING ZONE', fee, desc));
    expect(bayUse([ld('N', 'LOADING ZONE 30 MIN MON-SAT 8AM-6PM, SUN 12PM-6PM')], keyOf)).toEqual({ use: 'loading',
      rules: [...MON_SAT.map((d) => [d, 8, 18, 31, 0, 1056, 0, 'loading:30']), [0, 12, 18, 31, 0, 1056, 0, 'loading:30']] });
    const both = bayUse([cw('CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM'), ld('N', 'LOADING ZONE 30 MIN MON-FRI 9AM-4.15PM, SAT 7AM-6PM, SUN 12-6PM')], keyOf);
    expect(both.use).toBe('loading');
    expect(both.rules.filter((r) => r[0] === 1)).toEqual([[1, '7:30', 9, 31, 0, 34], [1, 9, '16:15', 31, 0, 1056, 0, 'loading:30'], [1, '16:15', 18, 31, 0, 34]]);
    // (at all times: every day, public holidays too)
    expect(bayUse([ld('Y', 'LOADING ZONE 30 MIN AT ALL TIMES')], keyOf).rules).toEqual([...MON_SAT, 0].map((d) => [d, 0, 24, 31, 0, 1057, 0, 'loading:30']));
    // (one that is a taxi zone at other hours: a car can't use it then)
    expect(bayUse([ld('N', 'LOADING ZONE 30 MIN MON-SAT 8AM-6PM'), restrictionOf(row('TAXI ZONE', 'N', 'TAXI ZONE OTHER TIMES'))], keyOf).why).toBe('taxi zone');
  });
  it('left out where the page has no view: paid, time limited and a clearway, a limit around a clearway, a bay a car can\'t use', () => {
    expect(bayUse([cw('CLEARWAY MON-FRI 6.30AM-9AM'), mv('Y', 'MOTOR VEHICLE 2 HOUR MON-FRI 9AM-6PM, SAT 8AM-6PM, NO FEE SUN 12PM-6PM')], keyOf).why).toBe('paid, time limited and a clearway');
    // (St Georges Terrace: its signs say "1P FEE PAYABLE" between the clearways, where the City's data says no fee)
    expect(bayUse([cw('CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM'), restrictionOf(row('MOTOR VEHICLE NO FEE', 'N', 'MOTOR VEHICLE 1 HOUR MON-FRI 9AM-4.15PM, SAT 8AM-6PM, SUN 12PM-6PM NO FEE'))], keyOf).why)
      .toBe('time limited around a clearway');
    expect(bayUse([cw('CLEARWAY MON-FRI 7.30AM-9AM, 4.15PM-6PM'), restrictionOf(row('BUS ZONE', 'N', 'BUS ZONE TRANSPERTH AT ALL TIMES'))], keyOf).why).toBe('bus zone');
  });
});

describe('the fee schedule\'s kerbside rates (2025-26, from 30 March 2026, updated 1 October 2026)', () => {
  it('by area, each with the $2 minimum; Crawley\'s day rate, Brown Street\'s cap', () => {
    expect(paidEntry(AREAS.Perth, 180)).toEqual({ rate: '$7.00', max: 180, zone: 'Central City (CBD) · $2 minimum' });
    expect(paidEntry(AREAS.Northbridge, 120).rate).toBe('$6.00');
    expect(paidEntry(AREAS['West Perth'], 60).rate).toBe('$5.40');
    expect(paidEntry(AREAS.Crawley, null)).toEqual({ rate: '$3.00', zone: 'Crawley / Nedlands · $16 for 10 hours · $2 minimum' });
    expect(paidEntry(BROWN, 180).zone).toMatch(/capped at \$15 a day/);
    expect(paidEntry(null, 120)).toEqual({ max: 120 });
  });
});

describe('OpenStreetMap\'s localities', () => {
  it('a relation\'s outer ways joined into a ring, whichever way each runs', () => {
    const way = (pts) => ({ type: 'way', role: 'outer', geometry: pts.map(([lon, lat]) => ({ lon, lat })) });
    const rings = ringsOf({ members: [way([[0, 0], [1, 0]]), way([[1, 1], [1, 0]]), way([[1, 1], [0, 1], [0, 0]])] });
    expect(rings).toEqual([[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]);
  });
});

describe('WA\'s public holidays (wa.gov.au) and Perth\'s clock', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  it('2026 and 2027 as the page lists them: WA Day on 7 June 2027, the King\'s Birthday in September, the substitute days', () => {
    expect(Object.keys(HOLIDAYS).length).toBe(27);
    expect(HOLIDAYS['2027-06-07']).toBe('Western Australia Day');
    expect(HOLIDAYS['2026-09-28']).toBe('King\'s Birthday');
    expect(HOLIDAYS['2026-04-27']).toBe('Anzac Day (additional day)');
    expect(HOLIDAYS['2027-12-28']).toBe('Boxing Day (additional day)');
    expect(HOLIDAYS['2027-03-27']).toBeUndefined();   // Easter Saturday: only from 2028
  });
  const city = () => globalThis.makeCity(json('data/perth/city.json'));
  const r = (weekday, from, to, flags = 34) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
  it('a 7:30am clearway is 7:30am AWST (UTC+8), all year, and a Monday public holiday stops it (r 303)', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-05T00:00:00Z'));   // Tue 5 Jan, 8am AWST
    expect(city().core.nextSweep(r('Wed', '7:30', 9)).start.toISOString()).toBe('2027-01-05T23:30:00.000Z');
    vi.setSystemTime(new Date('2027-06-01T00:00:00Z'));   // Tue 1 Jun: no daylight saving in winter either
    expect(city().core.nextSweep(r('Wed', '7:30', 9)).start.toISOString()).toBe('2027-06-01T23:30:00.000Z');
    vi.setSystemTime(new Date('2027-06-05T00:00:00Z'));   // Sat 5 Jun; Mon 7 Jun is Western Australia Day
    expect(city().core.nextSweep(r('Mon', '7:30', 9)).start.toISOString()).toBe('2027-06-13T23:30:00.000Z');
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-31.99, 115.81], [-31.94, 115.88]], fetched: {} });
  it('Australian English, Perth\'s time, the local law\'s fines and Main Roads\' tow', () => {
    expect(c).toMatchObject({ tz: 'Australia/Perth', languages: ['en-AU'], fine: '$200', tow: 'yes', kindFines: { nostop: '$200', paid: '$60', disc: '$60' } });
    expect(c.words_au.ban).toBe('Clearway');
    expect(c.words.title.length).toBeLessThanOrEqual(60);
    expect(c.cardNote).toMatch(/City of Perth/);
  });
  it('never says "no parking" outside its phrases, which make every no parking window a clearway', () => {
    const { words_au: _w, ...rest } = c;
    expect(JSON.stringify(rest)).not.toMatch(/no parking/i);
  });
  it('the built sides: paid ones priced, loading zones as loading zones, holidays as r 303 reads', () => {
    const seg = json('data/perth/segments.json');
    const rules = seg.b.flatMap((b) => b.d.flatMap((d) => d[2]));
    expect(seg.b.length).toBeGreaterThan(500);
    // (every no parking window is a clearway's, flag 2 | 32, or a loading zone's, 1024, with its limit; the permit zones' all-day
    // rules carry 256, no standing 64)
    expect(rules.filter((r) => (r[5] & 32) && !(r[5] & (2 | 256 | 64 | 1024)))).toEqual([]);
    expect(rules.filter((r) => r[5] & 1024).every((r) => (r[5] & 32) && !(r[5] & 2) && seg.paid[r[7]].max > 0)).toBe(true);
    // (St Georges Terrace's clearways stay out, its loading zones' among them: Street View found its data wrong, perth.md)
    expect(seg.b.filter((b) => b.s === 'St Georges Terrace').flatMap((b) => b.d.flatMap((d) => d[2])).filter((r) => r[5] & 2)).toEqual([]);
    // (paid, then time limited: a side's paid windows and its free ones never meet a clearway's)
    const mixed = seg.b.flatMap((b) => b.d.map((d) => d[2])).filter((rs) => rs.some((r) => r[5] & 128) && rs.some((r) => r[5] & 512));
    expect(mixed.length).toBeGreaterThan(100);
    expect(mixed.every((rs) => rs.every((r) => r[5] & (128 | 512)))).toBe(true);
    expect(Object.values(seg.paid).filter((e) => e.zone).every((e) => /^\$\d+\.\d\d$/.test(e.rate))).toBe(true);
    // (a rule naming its days stops on public holidays; only the all-day ones run on them)
    expect(rules.filter((r) => r[5] & 1).every((r) => r[1] === 0 && r[2] === 24)).toBe(true);
  });
});
