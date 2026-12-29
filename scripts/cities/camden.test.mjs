// Tests for the Camden build (scripts/cities/camden.mjs): the Council's hours as its bays give them, what each bay means for a car
// without a permit, a side's rule quarter hour by quarter hour, CURB rules from a week, OpenStreetMap's ways cut into blocks, where
// a bay goes, the bank holidays. Rows are real ones from Camden's Parking Bays (7hiv-3r9k, 14 December 2026).
import { describe, it, expect, vi } from 'vitest';
import { parseHours, bayWeek, sideWeek, rulesOf, buildBlocks, waysOf, placeBay, covered, cover, normName, bankHolidays, cityJson,
  pointsOf, tariffSpan, ST, FLAG, USE, MIN_COVER } from './camden.mjs';
import { SLOTS } from './austin.mjs';
import '../../lib/sweep-core.js';
import '../../lib/city-configs.js';
import '../../lib/city.js';

const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const show = (r) => (r.why ? r : r.windows.map((w) => `${w.days.map((d) => D[d]).join('')} ${w.from}-${w.to}`));
const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;   // a quarter hour of the week

describe('the Council\'s hours as the bays give them', () => {
  it('reads the usual zone hours, Saturday mornings and "at any time"', () => {
    expect(show(parseHours('mon-fri 08:30-18:30'))).toEqual(['MonTueWedThuFri 510-1110']);
    expect(show(parseHours('mon-fri 08:30-18:30, sat 08:30-13:30'))).toEqual(['MonTueWedThuFri 510-1110', 'Sat 510-810']);
    expect(show(parseHours('at any time'))).toEqual(['SunMonTueWedThuFriSat 0-1440']);
    expect(show(parseHours('mon-fri 08:30-23:00 & sat-sun at any time'))).toEqual(['MonTueWedThuFri 510-1380', 'SunSat 0-1440']);
  });
  it('reads day lists, spaces around the dash, two windows a day and windows past midnight', () => {
    expect(show(parseHours('mon, tues, wed & fri 09:00 -11:00 & thurs, sat 08:30 -11:00'))).toEqual(['MonTueWedFri 540-660', 'ThuSat 510-660']);
    expect(show(parseHours('mon - fri 08:30-18:30 & sat 08:30-11:00'))).toEqual(['MonTueWedThuFri 510-1110', 'Sat 510-660']);
    expect(show(parseHours('mon-fri 08:00-09:00 & 15:00-17:00'))).toEqual(['MonTueWedThuFri 480-540', 'MonTueWedThuFri 900-1020']);
    expect(show(parseHours('Mon-Wed, Fri & Sun at any time and Thur & Sat 18:00-07:00'))).toEqual(['SunMonTueWedFri 0-1440', 'ThuSat 1080-420']);
    expect(show(parseHours('mon-sun 10:00-13:00 & 20:00-00:00'))).toEqual(['SunMonTueWedThuFriSat 600-780', 'SunMonTueWedThuFriSat 1200-1440']);
    expect(show(parseHours('sat and sun 09:30 - 17:30'))).toEqual(['SunSat 570-1050']);
  });
  it('says why it can\'t read hours', () => {
    expect(parseHours('').why).toBe('no hours');
    expect(parseHours('mon-fri').why).toMatch(/hours/);
  });
});

describe('what a bay means for a car without a permit', () => {
  const bay = (type, hours) => ({ restriction_type: type, times_of_operation: hours });
  it('permit bays are permit holders only in their hours and free outside them', () => {
    const w = bayWeek(bay('resident permit holders only', 'mon-fri 09:00-18:30, sat 09:30-13:30')).slots;
    expect(w[at(1, 10)]).toBe(ST.PERMIT);
    expect(w[at(6, 10)]).toBe(ST.PERMIT);
    expect(w[at(6, 14)]).toBe(ST.FREE);
    expect(w[at(0, 12)]).toBe(ST.FREE);
  });
  it('shared use and pay and display bays are paid in their hours', () => {
    expect(bayWeek(bay('paid-for / permit holders', 'mon-fri 08:30-18:30')).slots[at(2, 9)]).toBe(ST.PAID);
    expect(bayWeek(bay('paid-for', 'mon-sat 08:30-18:30')).slots[at(6, 19)]).toBe(ST.FREE);
  });
  it('a loading, doctors\' or trader bay is no parking in its hours, which bank holidays stop', () => {
    expect(bayWeek(bay('loading', 'mon-sat 08:30-18:30')).slots[at(3, 12)]).toBe(ST.NO);
    expect(bayWeek(bay('loading', 'mon-sat 08:30-18:30')).slots[at(0, 12)]).toBe(ST.FREE);
    for (const t of ['doctor', 'trader']) expect(bayWeek(bay(t, 'mon-fri 08:30-18:30')).slots[at(2, 10)]).toBe(ST.NO);
  });
  it('Blue Badge, dedicated disabled, car club, charging, diplomatic and coach bays are held: the Council enforces them on bank holidays', () => {
    for (const t of ['disabled (blue badge)', 'disabled (dedicated)', 'disabled (green permit)', 'car club', 'electric vehicle recharging', 'diplomatic', 'free (buses)'])
      expect(bayWeek(bay(t, 'at any time')).slots.every((s) => s === ST.HELD), t).toBe(true);
    expect(bayWeek(bay('paid-for (solo motorcycles only)', 'mon-fri 08:30-18:30')).slots.every((s) => s === ST.HELD)).toBe(true);   // never a car's
  });
  it('knows every type in the data, and says so for one it doesn\'t', () => {
    expect(Object.keys(USE)).toHaveLength(37);
    expect(bayWeek(bay('a new kind', 'at any time')).why).toMatch(/type/);
  });
});

describe('a side\'s rule, quarter hour by quarter hour', () => {
  const week = (fill, set = {}) => { const a = new Uint8Array(SLOTS).fill(fill); for (const [i, v] of Object.entries(set)) a[i] = v; return a; };
  const weekday = (st, from, to, days = [1, 2, 3, 4, 5]) => { const a = new Uint8Array(SLOTS).fill(ST.FREE); for (const d of days) for (let i = at(d, ...from); i < at(d, ...to); i++) a[i] = st; return a; };
  it('a permit street is permit holders only in the zone\'s hours, free outside them', () => {
    const r = sideWeek([{ len: 30, slots: weekday(ST.PERMIT, [8, 30], [18, 30]) }, { len: 10, slots: weekday(ST.PAID, [8, 30], [18, 30]) }]);
    expect(r.kind).toBe('timed');
    expect(r.week[at(1, 9)]).toBe(ST.PERMIT);
    expect(r.week[at(1, 19)]).toBe(ST.FREE);
  });
  it('restricted only where more than half the kerb is: a half paid side is paid', () => {
    const r = sideWeek([{ len: 20, slots: weekday(ST.PERMIT, [8, 30], [18, 30]) }, { len: 20, slots: weekday(ST.PAID, [8, 30], [18, 30]) }]);
    expect(r.kind).toBe('paid');
  });
  it('held where the held bays alone are more than half the kerb: on a bank holiday they are the side\'s only restriction', () => {
    const r = sideWeek([{ len: 30, slots: weekday(ST.HELD, [8, 30], [18, 30]) }, { len: 20, slots: weekday(ST.PERMIT, [8, 30], [18, 30]) }]);
    expect(r.kind).toBe('timed');
    expect(r.week[at(1, 9)]).toBe(ST.HELD);
    // under half: the permit bays name it, and a bank holiday stops it (most of the kerb is free then)
    const s = sideWeek([{ len: 20, slots: weekday(ST.HELD, [8, 30], [18, 30]) }, { len: 30, slots: weekday(ST.PERMIT, [8, 30], [18, 30]) }]);
    expect(s.week[at(1, 9)]).toBe(ST.PERMIT);
  });
  it('a side restricted at every hour is the never kind; one with paid and restricted hours is left out', () => {
    expect(sideWeek([{ len: 12, slots: week(ST.NO) }]).kind).toBe('never');
    const both = weekday(ST.PAID, [8, 30], [18, 30]);   // paid on weekdays, loading only on Saturday mornings
    for (let i = at(6, 8); i < at(6, 12); i++) both[i] = ST.NO;
    expect(sideWeek([{ len: 20, slots: both }]).skip).toBe('paid and restricted');
  });
  it('rules: permit runs flagged 32 | 256, loading runs 32, paid runs 128, never seven all-day 1 | 32 (1 | 32 | 256 for permit holders at every hour), free none', () => {
    const permit = rulesOf({ kind: 'timed', week: weekday(ST.PERMIT, [8, 30], [18, 30]) });
    expect(permit).toHaveLength(5);
    expect(permit[0]).toEqual([1, '8:30', '18:30', 31, 0, FLAG.NO_PARKING | FLAG.PERMIT]);
    expect(rulesOf({ kind: 'timed', week: weekday(ST.NO, [8, 30], [18, 30], [6]) })).toEqual([[6, '8:30', '18:30', 31, 0, FLAG.NO_PARKING]]);
    expect(rulesOf({ kind: 'timed', week: weekday(ST.HELD, [8, 30], [18, 30], [1]) })).toEqual([[1, '8:30', '18:30', 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING]]);
    expect(rulesOf({ kind: 'paid', week: weekday(ST.PAID, [9], [18], [1]) })).toEqual([[1, 9, 18, 31, 0, FLAG.PAID]]);
    expect(rulesOf({ kind: 'never', week: week(ST.NO) })).toHaveLength(7);
    expect(rulesOf({ kind: 'never', week: week(ST.NO) }).every((r) => r[1] === 0 && r[2] === 24 && r[5] === 33)).toBe(true);
    // permit holders only at every hour: theirs, "Permit holders only / Any time"; a side shut by permit and held bays by turns
    // (or a Blue Badge or car club bay at every hour) stays no parking
    expect(rulesOf({ kind: 'never', week: week(ST.PERMIT) }).every((r) => r[1] === 0 && r[2] === 24 && r[5] === (FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT))).toBe(true);
    expect(rulesOf({ kind: 'never', week: week(ST.HELD) }).every((r) => r[5] === 33)).toBe(true);
    const mixed = week(ST.PERMIT); mixed.fill(ST.HELD, 0, 34);
    expect(rulesOf({ kind: 'never', week: mixed }).every((r) => r[5] === 33)).toBe(true);
    expect(rulesOf({ kind: 'free', week: week(ST.FREE) })).toEqual([]);
  });
});

describe('the price an hour, for the shared paid card', () => {
  it('spans the cheapest band to the dearest with its air quality surcharge, as the Council writes the tariffs', () => {
    expect(tariffSpan('EV: £4.05 / 1: £4.87 (AQ surcharge: Petrol: £1.21 / Diesel: £2.43) / 2: £6.33(AQ surcharge: Petrol: £1.58 / Diesel: £3.17)')).toEqual(['£4.05', '£9.50']);
    expect(tariffSpan('EV: £5.10 / 1: £6.13 (AQ surcharge: Petrol: £1.53 / Diesel: £3.06) / 2: £7.95 (AQ surcharge: Petrol: £1.98 / Diesel: £3.98)')).toEqual(['£5.10', '£11.93']);
    expect(tariffSpan('EV: £7.00 / 1: £8.41 (AQ surcharge: Petrol: £2.10 / Diesel: £4.20) / 2: £10.92 (AQ surcharge: Petrol: £2.73 / Diesel: £5.46)')).toEqual(['£7.00', '£16.38']);
  });
  it('none for a tariff that isn\'t a car\'s by band', () => {
    expect(tariffSpan('EV Motorcycle Bay: £0.66 per day / Motorcycle Bay £1.30 per day')).toBe(null);
    expect(tariffSpan('£13.82 (buses and coaches)')).toBe(null);
    expect(tariffSpan('N/A')).toBe(null);
  });
});

describe('a bank holiday on a held side (Monday 28 December 2026, Boxing Day\'s substitute day)', () => {
  // a street whose north side is Blue Badge bays (held, 1 | 32) and whose south side is permit holders only (32 | 256), both
  // Monday to Friday 8.30am to 6.30pm, read through Camden's own config (its bank holidays, holidayRule 'all')
  const days = (flags) => [1, 2, 3, 4, 5].map((d) => [d, '8:30', '18:30', 31, 0, flags]);
  const block = { c: 'o1-2', s: 'Test Street', l: 'A Road - B Road', g: [[-0.17, 51.54], [-0.1686, 51.54]],
    d: [['L', 'North side', days(FLAG.NOT_SUSPENDED | FLAG.NO_PARKING)], ['R', 'South side', days(FLAG.NO_PARKING | FLAG.PERMIT)]] };
  it('keeps the held side\'s hours and stops the permit side\'s', () => {
    const camden = globalThis.makeCity(globalThis.CITY_CONFIGS.camden);
    expect(camden.HOLIDAYS['2026-12-28']).toMatch(/Boxing Day/);
    // nextSweep scans from today, so the clock is that Sunday's (the test failed from Monday 28 December 2026 8:30 UTC on)
    const rows = camden.rowsOf(block), sunday = new Date('2026-12-27T12:00:00Z');
    vi.useFakeTimers(); vi.setSystemTime(sunday);
    try {
      const next = (lr) => rows.filter((r) => r.cnnrightleft === lr).map((r) => camden.core.nextSweep(r, sunday)).filter(Boolean).sort((a, b) => a.start - b.start)[0];
      expect(next('L').start.toISOString()).toBe('2026-12-28T08:30:00.000Z');   // Blue Badge bays: enforced on the bank holiday
      expect(next('R').start.toISOString()).toBe('2026-12-29T08:30:00.000Z');   // permit holders only: free on it, back on Tuesday
    } finally { vi.useRealTimers(); }
  });
});

describe('streets: OpenStreetMap ways cut into blocks', () => {
  // a T: "Main Road" drawn as two ways end to end (nodes 1-2-3, 3-4-5), "Side Street" meeting it at node 4
  const way = (id, name, nodes, highway = 'residential') => ({ type: 'way', id, nodes, tags: { name, highway },
    geometry: nodes.map((n) => ({ lat: 51.54 + (name === 'Side Street' ? (n - 4) * 0.0005 : 0), lon: name === 'Side Street' ? -0.16 + 0.0004 : -0.16 + (n - 1) * 0.0002 })) });
  const osm = { elements: [way(1, 'Main Road', [1, 2, 3]), way(2, 'Main Road', [3, 4, 5]), way(3, 'Side Street', [4, 6, 7], 'unclassified'),
    { ...way(4, 'Private Drive', [8, 9]), tags: { name: 'Private Drive', highway: 'service', service: 'driveway' } }] };
  it('joins one street\'s ways and cuts at the junction, naming the cross streets', () => {
    const blocks = buildBlocks(waysOf(osm));
    const main = blocks.filter((b) => b.name === 'Main Road');
    expect(main.map((b) => b.nodes)).toEqual([[1, 2, 3, 4], [4, 5]]);
    expect(main[0].ends).toEqual(['', 'Side Street']);
    expect(main[0].id).toBe('o1-4');
    expect(blocks.some((b) => b.name === 'Private Drive')).toBe(false);   // driveways are left out
  });
  it('compares names the way people write them', () => {
    expect(normName('King’s Cross Road')).toBe(normName("Kings Cross Road"));
    expect(normName('St. John\'s Wood Park')).toBe('st johns wood park');
  });
});

describe('where a bay goes', () => {
  // a block running east along 51.54 N; a bay 5 m north of it (the left side looking east) between 20 and 30 m along
  const g = [[-0.16, 51.54], [-0.1586, 51.54]];
  const m = (x, y) => [-0.16 + x / 69280, 51.54 + y / 111250];
  it('on the side it lies, over the stretch of kerb it covers', () => {
    const p = placeBay([m(20, 3), m(20, 5), m(30, 5), m(30, 3)], g);
    expect(p.side).toBe('L');
    expect(p.d).toBeGreaterThan(2.9);
    expect(p.d).toBeLessThan(5.1);
    expect(Math.round(p.t0)).toBe(20);
    expect(Math.round(p.t1)).toBe(30);
    expect(placeBay([m(20, -4), m(30, -4)], g).side).toBe('R');
  });
  it('not a bay that lies past the block\'s ends', () => {
    expect(placeBay([m(-10, 4), m(-2, 4)], g)).toBe(null);
  });
  it('reads every kind of outline the data has', () => {
    expect(pointsOf({ type: 'MultiLineString', coordinates: [[[0, 1], [2, 3]], [[4, 5]]] })).toHaveLength(3);
    expect(pointsOf({ type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [0, 1] }, { type: 'LineString', coordinates: [[1, 2], [3, 4]] }] })).toHaveLength(3);
  });
  it('a side is drawn when its bays cover 40% of its kerb less the junctions', () => {
    expect(covered([[0, 10], [5, 20], [30, 40]], 100)).toBe(30);
    expect(MIN_COVER).toBe(0.4);
    expect(cover(32, 100)).toBe(0.4);
    expect(cover(10, 30)).toBeCloseTo(10 / 15);   // a short block: at least half its length
  });
});

describe('the bank holidays and the city\'s facts', () => {
  const govuk = { 'england-and-wales': { events: [{ title: 'Christmas Day', date: '2026-12-25', notes: '' }, { title: 'Boxing Day', date: '2026-12-28', notes: 'Substitute day' },
    { title: 'New Year’s Day', date: '2027-01-01', notes: '' }, { title: 'Christmas Day', date: '2025-12-25', notes: '' }] } };
  it('England and Wales, the years asked, a substitute day said', () => {
    expect(bankHolidays(govuk, [2026, 2027])).toEqual({ '2026-12-25': 'Christmas Day', '2026-12-28': 'Boxing Day (substitute day)', '2027-01-01': "New Year's Day" });
  });
  it('city.json: British English, London time, pounds, the suspensions, kinds, the licences', () => {
    const c = cityJson({ bounds: [[51.5, -0.22], [51.58, -0.1]], holidays: {}, fetched: { bays: 'x', zones: 'x', pcns: 'x', osm: 'x', holidays: 'x' } });
    expect(c.languages).toEqual(['en-GB']);
    expect(c.tz).toBe('Europe/London');
    expect(c.region).toBe('United Kingdom');
    expect(c.fine).toBe('£160');
    expect(c.kinds).toBe(true);
    expect(c.holidayRule).toBe('all');
    expect(c.suspensions.dataset).toBe('av3b-8trg');
    expect(c.sources.find((s) => /OpenStreetMap/.test(s.name)).license).toBe('ODbL 1.0');
    expect(c.sources.filter((s) => /Camden Council/.test(s.name)).every((s) => s.license === 'Open Government Licence v3.0')).toBe(true);
    expect(c.credit).toMatch(/Open Government Licence v3\.0/);
    // British words and dates in its own sentences: no American date or clock
    const words = JSON.stringify(c.words) + c.paidNote + c.paidAfterpass + c.noPermitAfterpass + c.fineNote;
    expect(words).not.toMatch(/\b\d{1,2}\/\d{1,2}\b|\b\d{1,2}(:\d{2})? ?(AM|PM)\b|\bcurb\b|\bcolor\b|\bticket\b/);
    // "Pay by phone", what every pay sign read says, never "pay and display" (owner, 2026-12-15)
    expect(words + JSON.stringify(c.og)).not.toMatch(/pay and display/i);
    // the line under the facts: the permit line on a permit side only, a side with no permit hours (a Blue Badge, car club or
    // loading bay) its own, never about permits or hours it doesn't have (city-page.mjs reads noPermitAfterpass)
    expect(c.words.afterpass).toMatch(/^Permit holders only/);
    expect(c.noPermitAfterpass).toMatch(/£160 penalty charge notice/);
    expect(c.noPermitAfterpass).not.toMatch(/permit|hours/i);
    // the maximum stay once, in the card's line (owner, 2026-12-15: no maximum stay in the data; check the sign)
    expect(c.paidNote).toMatch(/check the sign for the maximum stay/);
    expect(c.paidAfterpass).not.toMatch(/maximum stay/);
  });
});
