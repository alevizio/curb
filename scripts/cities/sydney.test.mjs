// scripts/cities/sydney.mjs: Waverley's kerb rules and Chatswood's signs read as CURB's rules (Transport for NSW Open Data Hub), the
// New Year's Eve and Australia Day clearways typed from Transport for NSW's pages, NSW's holidays, Sydney's clock across both daylight
// saving changes (CURB's first city with southern hemisphere daylight saving), and the built data's shape.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { waverleyRule, limitRules, signClearwayRules, chatswoodFace, sweepRules, arrowAlong, signRuns, eventRules, EVENTS, HOLIDAYS,
  weekdayHolidays, mgaToLonLat, cityJson, SRC, alongStreet } from './sydney.mjs';

const MON_FRI = [1, 2, 3, 4, 5], ALL = [0, 1, 2, 3, 4, 5, 6];
const json = (f) => JSON.parse(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));

describe('Waverley\'s kerb rules, as the Council typed its signs', () => {
  it('a time limit with permit areas: every day when the sign names none, holidays too', () => {
    const r = waverleyRule('2P 8am-10pm permit holders excepted area 4');
    expect(r).toMatchObject({ use: 'disc', areas: [4] });
    expect(r.windows).toEqual([{ from: 8, to: 22, max: 120, paid: false, days: ALL, named: false }]);
    const keys = [], rules = limitRules(r, (e) => { keys.push(e); return 'p1'; });
    expect(rules[0]).toEqual([1, 8, 22, 31, 0, 513, 0, 'p1']);   // 512 | 1: no days on the sign, so public holidays too
    expect(keys[0]).toEqual({ max: 120, zone: 'Permit holders excepted: Area 4' });
  });
  it('days named on the sign: a public holiday stops them; "1/2P", "P15min" and two areas', () => {
    const r = waverleyRule('2P 8am-10pm mon-fri 8am-6pm sat permit holders excepted area 25');
    expect(r.windows.map((w) => [w.days, w.from, w.to, w.named])).toEqual([[MON_FRI, 8, 22, true], [[6], 8, 18, true]]);
    expect(waverleyRule('1/2P 8.30am-6pm mon-fri 8.30am-12.30pm sat').windows.map((w) => [w.max, w.from, w.to])).toEqual([[30, 8.5, 18], [30, 8.5, 12.5]]);
    expect(waverleyRule('P 15min 8am-6pm mon-sat').windows[0]).toMatchObject({ max: 15, days: [1, 2, 3, 4, 5, 6] });
    expect(waverleyRule('2P 8am-6pm mon-sat permit holders excepted area 21 & 22').areas).toEqual([21, 22]);
  });
  it('a meter: paid windows with their own longest stay; no rate (2021 fees may have changed)', () => {
    const r = waverleyRule('1/2P meter registration 8am-12pm 2P meter registration 12pm-6pm');
    expect(r.use).toBe('paid');
    expect(r.windows.map((w) => [w.from, w.to, w.max])).toEqual([[8, 12, 30], [12, 18, 120]]);
    expect(limitRules(r, () => 'k')[0][5]).toBe(129);
  });
  it('a clearway whose weekend hours name public holidays: those run on them, on a weekday one as rules on its dates', () => {
    const r = waverleyRule('clearway 6am-7pm mon-fri, 9am-6pm sat-sun & public hols');
    expect(r.use).toBe('clearway');
    expect(signClearwayRules(r.windows)).toEqual([[0, 9, 18, 31, 0, 35], ...MON_FRI.map((d) => [d, 6, 19, 31, 0, 34]), [6, 9, 18, 31, 0, 35],
      [-1, 9, 18, 0, 0, 35, 'ph']]);
  });
  it('no stopping and unrestricted kerbs; what the map has no view for is left out with a reason, never guessed', () => {
    expect(waverleyRule('no stopping police vehicles excepted')).toMatchObject({ use: 'nostop' });
    expect(waverleyRule('unrestricted')).toMatchObject({ use: 'free' });
    expect(waverleyRule('bus zone').why).toBe('bus zone');
    expect(waverleyRule('loading zone 8.30am-6pm mon-sat').why).toBe('loading zone');
    expect(waverleyRule('no stopping 7am-9am mon-fri').why).toBe('timed no stopping or no parking');
    expect(waverleyRule('no parking 8am-9.30am 2.30pm-4pm school days').why).toBe('school days');
    expect(waverleyRule('1/2P meter registration 8am-6pm 3P 6pm-9pm').why).toBe('paid at some hours, time limited at others');
    expect(waverleyRule('P 15 minute').why).toMatch(/no hours/);
  });
});

describe('Chatswood\'s signs (Willoughby Council\'s survey)', () => {
  it('a street sweeping ban: a sweep on its day, stopped by public holidays', () => {
    const f = chatswoodFace('No Parking', '4:30a - 6:30a W, Street Sweeping');
    expect(f.use).toBe('sweep');
    expect(sweepRules(f.windows)).toEqual([[3, '4:30', '6:30', 31, 0, 0]]);
  });
  it('a clearway: "inc. Public Holidays" belongs to the part it is written in; an inferred one says so', () => {
    const f = chatswoodFace('Clearway', '6:00a - 7:00p M-F; 9:00a - 6:00p Sa-Su inc. Public Holidays, Inferred');
    expect(f.inferred).toBe(true);
    expect(f.windows.map((w) => [w.days, w.from, w.to, w.ph])).toEqual([[MON_FRI, 6, 19, false], [[6, 0], 9, 18, true]]);
    expect(chatswoodFace('Clearway', '6:00a - 7:00p M-F; 9:00a - 6:00p Sa-Su inc. Public Holidays').inferred).toBeUndefined();
  });
  it('metered and restricted parking: the longest stay, the permit area; school days and events are left out', () => {
    const m = chatswoodFace('Metered Parking', 'Max Dur. 1 hour 8:30a - 6:00p M-F; Max Dur. 1 hour 8:30a - 4:30p Sa, No Of Bays: 11');
    expect(m.windows.map((w) => [w.days, w.from, w.to, w.max, w.paid])).toEqual([[MON_FRI, 8.5, 18, 60, true], [[6], 8.5, 16.5, 60, true]]);
    expect(chatswoodFace('Restricted Parking', 'Max Dur. 2 hours 8:30a - 6:00p M-F, Area Permit: 21, No Of Driveways: 3').areas).toEqual([21]);
    expect(chatswoodFace('No Parking', '8:00a - 8:55a M-F School Days Only').why).toBeTruthy();
    expect(chatswoodFace('Clearway', 'Special Event, Inferred, 3:00p - 10:30p').why).toBeTruthy();
    expect(chatswoodFace('No Stopping', '')).toEqual({ use: 'nostop', windows: [] });
  });
  it('a sign\'s arrow along its kerb, and a rule\'s stretch between signs that face each other or to a corner', () => {
    expect([arrowAlong('L', 'left'), arrowAlong('L', 'right'), arrowAlong('R', 'left'), arrowAlong('R', 'right'), arrowAlong('L', 'both')]).toEqual([-1, 1, 1, -1, 0]);
    expect(signRuns([{ t: 17, dir: 1 }, { t: 40, dir: 0 }, { t: 68, dir: -1 }], 76)).toEqual([[17, 40], [40, 68]]);
    expect(signRuns([{ t: 12, dir: -1 }], 80)).toEqual([[0, 12]]);           // a corner's no stopping
    expect(signRuns([{ t: 60, dir: -1 }, { t: 80, dir: 1 }], 200)).toEqual([]);   // two zones' ends back to back: nothing between
  });
  it('MGA zone 56 lands in Sydney', () => {
    const [lon, lat] = mgaToLonLat(331879.77, 6259074.93);
    expect(lon).toBeCloseTo(151.183, 2); expect(lat).toBeCloseTo(-33.795, 2);
  });
});

describe('special event clearways, typed from Transport for NSW\'s pages', () => {
  it('a window that crosses midnight is one rule on its first date; one past the next morning is cut at midnight', () => {
    expect(eventRules({ start: '2026-12-31T15:00', end: '2027-01-01T03:00' })).toEqual([[-1, 15, 3, 0, 0, 35, ['2026-12-31']]]);
    expect(eventRules({ start: '2026-12-31T12:00', end: '2026-12-31T22:30' })).toEqual([[-1, 12, '22:30', 0, 0, 35, ['2026-12-31']]]);
    expect(eventRules({ start: '2026-12-31T02:00', end: '2027-01-01T06:00' })).toEqual([[-1, 2, 24, 0, 0, 35, ['2026-12-31']], [-1, 0, 6, 0, 0, 35, ['2027-01-01']]]);
  });
  it('each entry keeps its page\'s words, its hours and side among them; none in the CBD (its map only)', () => {
    for (const e of EVENTS) {
      expect(e.text.length).toBeGreaterThan(40);
      if (e.side !== 'both') expect(e.text.toLowerCase()).toContain(e.side.toLowerCase() + 'ern side');
      expect(['nye', 'ausday']).toContain(e.event);
      expect(e.start < e.end).toBe(true);
    }
    expect(EVENTS.map((e) => e.street)).not.toContain('George Street');
    // Falcon Street and Military Road are one route on the page, from the Pacific Highway to Spit Road
    expect(EVENTS.find((e) => (e.streets || [e.street]).includes('Military Road')))
      .toMatchObject({ streets: ['Falcon Street', 'Military Road'], from: 'Pacific Highway', to: 'Spit Road', start: '2026-12-31T15:00', end: '2027-01-01T03:00', side: 'both' });
  });

  // a street in metres (xy is the identity): blocks { id, ends, coords, len }
  const blk = (id, u, v, pts) => ({ id, ends: [u, v], coords: pts, len: pts.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) });
  const ids = (bs) => (bs ? bs.map((b) => b.id).sort() : bs);
  const same = (p) => p;
  it('follows a street that bends far off the line between its junctions (until 23 Dec 2026 Military Road lost its blocks through Neutral Bay)', () => {
    // A (0,0) to B (1000,0), dipping 400 m south between; a divided stretch in the dip; a block before A, one past B, a spur
    const own = [
      blk('before', 'p', 'a', [[-200, 0], [0, 0]]),
      blk('a1', 'a', 'n1', [[0, 0], [300, 0]]),
      blk('east1', 'n1', 'm1', [[300, 0], [500, -380]]), blk('east2', 'm1', 'n3', [[500, -380], [700, 0]]),
      blk('west1', 'n3', 'm2', [[700, 0], [500, -420]]), blk('west2', 'm2', 'n1', [[500, -420], [300, 0]]),
      blk('a4', 'n3', 'b', [[700, 0], [1000, 0]]),
      blk('past', 'b', 'q', [[1000, 0], [1200, 0]]),
      blk('spur', 'n1', 's', [[300, 0], [300, 150]]),
    ];
    expect(ids(alongStreet(own, [[0, 0]], [[1000, 0]], same))).toEqual(['a1', 'a4', 'east1', 'east2', 'west1', 'west2']);
  });
  it('starts each carriageway of a divided road at its own junction node, and says when no way along the street joins them', () => {
    // two one way carriageways 60 m apart, joined only before A and past B
    const own = [
      blk('join-a', 'x', 'y', [[-100, 0], [-100, 60]]), blk('in-a', 'x', 'a1', [[-100, 0], [0, 0]]), blk('in-a2', 'y', 'a2', [[-100, 60], [0, 60]]),
      blk('north', 'a1', 'b1', [[0, 0], [800, 0]]), blk('south', 'a2', 'b2', [[0, 60], [800, 60]]),
      blk('out-b', 'b1', 'z', [[800, 0], [900, 0]]), blk('out-b2', 'b2', 'w', [[800, 60], [900, 60]]), blk('join-b', 'z', 'w', [[900, 0], [900, 60]]),
    ];
    expect(ids(alongStreet(own, [[0, 0], [0, 60]], [[800, 0], [800, 60]], same))).toEqual(['north', 'south']);
    // one carriageway's node alone: the other's way from A runs back through the join before A, so it is left out
    expect(ids(alongStreet(own, [[0, 0]], [[800, 0]], same))).toEqual(['north']);
    expect(alongStreet(own, [[0, 0]], [[5000, 5000]], same)).toBeNull();
  });
});

describe('NSW\'s public holidays (nsw.gov.au)', () => {
  it('2026 and 2027 as the page lists them, the additional days in, the Bank Holiday out', () => {
    expect(Object.keys(HOLIDAYS).length).toBe(27);
    expect(HOLIDAYS['2026-12-28']).toBe('Boxing Day (additional day)');
    expect(HOLIDAYS['2027-04-26']).toBe('Anzac Day (additional day)');
    expect(HOLIDAYS['2027-10-04']).toBe('Labour Day');
    expect(HOLIDAYS['2026-08-03']).toBeUndefined();
    expect(HOLIDAYS['2027-08-02']).toBeUndefined();
    expect(weekdayHolidays()).toContain('2027-01-26');
    expect(weekdayHolidays()).not.toContain('2026-12-26');   // a Saturday
  });
});

describe('Sydney\'s clock, across both daylight saving changes (first Sunday of April and of October)', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const city = () => globalThis.makeCity(json('data/sydney/city.json'));
  const row = (weekday, from, to, flags = 34) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0', flags });
  it('a 6am clearway is 6am AEDT (UTC+11) before 4 April 2027 and 6am AEST (UTC+10) after', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-03-29T22:00:00Z'));   // Tue 30 Mar, 9am AEDT
    expect(city().core.nextSweep(row('Wed', 6, 10)).start.toISOString()).toBe('2027-03-30T19:00:00.000Z');
    vi.setSystemTime(new Date('2027-04-04T12:00:00Z'));   // Sun 4 Apr, 10pm AEST: the clocks went back at 3am
    expect(city().core.nextSweep(row('Mon', 6, 10)).start.toISOString()).toBe('2027-04-04T20:00:00.000Z');
  });
  it('and 6am AEST before 3 October 2027, 6am AEDT after', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-09-27T00:00:00Z'));   // Mon 27 Sep, 10am AEST
    expect(city().core.nextSweep(row('Tue', 6, 10)).start.toISOString()).toBe('2027-09-27T20:00:00.000Z');
    vi.setSystemTime(new Date('2027-10-03T12:00:00Z'));   // Sun 3 Oct, 11pm AEDT: the clocks went forward at 2am
    expect(city().core.nextSweep(row('Tue', 6, 10)).start.toISOString()).toBe('2027-10-04T19:00:00.000Z');   // Mon 4 Oct is Labour Day: Tue 5 Oct
  });
  it('New Year\'s Eve\'s 3pm to 3am clearway runs over the public holiday it ends on', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-31T00:00:00Z'));   // 11am AEDT
    const ns = city().core.nextSweep({ ...row('', 15, 3, 35), dates: ['2026-12-31'] });
    expect([ns.start.toISOString(), ns.end.toISOString()]).toEqual(['2026-12-31T04:00:00.000Z', '2026-12-31T16:00:00.000Z']);
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-33.93, 151.14], [-33.74, 151.31]], fetched: {} });
  it('Australian English, Sydney\'s time, NSW\'s fines and the tow', () => {
    expect(c).toMatchObject({ tz: 'Australia/Sydney', languages: ['en-AU'], fine: '$339', tow: 'yes', kindFines: { nostop: '$339', disc: '$144', sweep: '$144' } });
    expect(c.words_au.ban).toBe('Clearway');
  });
  it('never says "no parking" outside its phrases, which make every no parking window a clearway (a sweeping ban isn\'t one)', () => {
    const { words_au: _w, ...rest } = c;
    expect(JSON.stringify(rest)).not.toMatch(/no parking/i);
  });
  it('names what it covers and leaves the main road clearways out', () => {
    expect(c.words.title.length).toBeLessThanOrEqual(60);
    expect(c.covers.join(' ')).toMatch(/Waverley.*Chatswood.*New Year/);
    expect(c.words.rule).toMatch(/left out until Transport for NSW refreshes its 2018 file/);
    expect(JSON.stringify(c.sources)).not.toMatch(/NSW Clearways/);
  });
  it('every side says where its rules come from, a line for each source; no Transport for NSW clearway file', () => {
    const seg = json('data/sydney/segments.json'), city = json('data/sydney/city.json');
    const srcs = new Set(seg.b.flatMap((b) => b.d.flatMap((d) => d[3] || [])));
    expect([...srcs].sort()).toEqual(['ausday', 'chatswood', 'nye', 'waverley']);
    for (const s of srcs) expect(city.srcAfterpass[s]).toBeTruthy();
    expect(Object.values(SRC).sort()).toEqual(['ausday', 'chatswood', 'nye', 'waverley']);
    expect(seg.b.length).toBeGreaterThan(1000);
    expect(seg.dates.ph).toEqual(weekdayHolidays());
  });
});
