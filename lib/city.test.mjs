// lib/city.js: any city built by docs/multi-city/city-build.md, read the way lib/city-boston.js reads Boston.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';

beforeAll(async () => { await import('./sweep-core.js'); await import('./city.js'); });
afterEach(() => { vi.useRealTimers(); });

const cfg = (o = {}) => ({ id: 'testville', tz: 'America/Los_Angeles', center: [37.8, -122.27], zoom: 14,
  bounds: [[37.7, -122.35], [37.9, -122.15]], holidays: { '2026-11-11': 'Veterans Day' }, holidayRule: 'all', ...o });
// one block: the left side swept 1st & 3rd Tuesday 9:30 to 11:30, the right side on two listed dates
const block = { c: '42', s: 'Grand Ave', l: 'Elm St - Oak St', n: [100, 199], o: 'L', g: [[-122.26, 37.81], [-122.25, 37.812]],
  d: [['L', 'North', [[2, '9:30', '11:30', 5, 0, 2]]], ['R', 'South', [[-1, 8, 18, 0, 0, 0, ['2026-11-11', '2026-11-12']]]]] };

describe('rows', () => {
  it('reads a weekly rule with minutes and a towable flag', () => {
    const [left] = globalThis.makeCity(cfg()).rowsOf(block);
    expect(left).toMatchObject({ cnn: '42', corridor: 'Grand Ave', blockside: 'North', cnnrightleft: 'L', weekday: 'Tue',
      fromhour: '9:30', tohour: '11:30', week1: '1', week2: '0', week3: '1', tow: '1' });
    expect(left.months).toBeUndefined();
  });
  it('reads a rule on listed dates', () => {
    const right = globalThis.makeCity(cfg()).rowsOf(block)[1];
    expect(right.weekday).toBe('');
    expect(right.dates).toEqual(['2026-11-11', '2026-11-12']);
  });
});

describe('holidays', () => {
  it('stop every sweep that day when holidayRule is "all": a listed date on a holiday is skipped', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2026, 10, 10, 20, 0)));
    const city = globalThis.makeCity(cfg());
    expect(city.core.nextSweep(city.rowsOf(block)[1]).da).toBe(12);
  });
  it('spare overnight sweeps when holidayRule is "daytime"', () => {
    const city = globalThis.makeCity(cfg({ holidayRule: 'daytime' }));
    expect(city.suspended({ fromhour: '2' }, '2026-11-11')).toBe(false);
    expect(city.suspended({ fromhour: '9' }, '2026-11-11')).toBe(true);
  });
  it('spare a rule flagged to run on holidays', () => {
    expect(globalThis.makeCity(cfg()).suspended({ fromhour: '9', flags: 1 }, '2026-11-11')).toBe(false);
  });
  it('stop a City crew rule (flagged 16) on the City\'s other holidays too, and name the day', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(Date.UTC(2027, 0, 15, 20, 0)));
    const city = globalThis.makeCity(cfg({ cityHolidays: { '2027-01-18': 'Martin Luther King Jr. Day' } }));
    expect(city.suspended({ fromhour: '9' }, '2027-01-18')).toBe(false);              // the contractor's sweeps go on
    expect(city.suspended({ fromhour: '1', flags: 16 }, '2027-01-18')).toBe(true);
    expect(city.suspended({ fromhour: '1', flags: 16 }, '2026-11-11')).toBe(true);    // and the holidays stop it as before
    const crew = { weekday: 'Mon', fromhour: '1', tohour: '6', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', flags: 16 };
    expect(city.core.holidaySkip(crew)).toMatchObject({ iso: '2027-01-18', name: 'Martin Luther King Jr. Day' });
    expect(city.core.nextSweep(crew).da).toBe(25);
  });
});

describe('places', () => {
  it('finds the odd side of a block from a house number', () => {
    const city = globalThis.makeCity(cfg());
    const hit = city.findAddress([block], 151, 'Grand Avenue');
    expect(hit.block.c).toBe('42');
    expect(hit.side).toBe('North');
    expect(city.findAddress([block], 150, 'Grand Ave').side).toBe('South');
  });
  it('draws the overview with the block\'s whole line, as latlngs', () => {
    const [o] = globalThis.makeCity(cfg()).overview([{ ...block }]);
    expect(o.g).toEqual([[37.81, -122.26], [37.812, -122.25]]);
    expect(o.rules).toHaveLength(2);
  });
});

describe('words', () => {
  it('say a season the way people read it', () => {
    const { seasonText } = globalThis.makeCity(cfg());
    expect(seasonText([4, 5, 6, 7, 8, 9, 10, 11])).toBe('April to November');
    expect(seasonText([11, 12, 1, 2, 3])).toBe('November to March');
    expect(seasonText([1, 3, 5, 7, 9, 11])).toBe('in odd months');
    expect(seasonText([2, 4, 6, 8, 10, 12])).toBe('in even months');
    expect(seasonText([4, 5, 9, 10])).toBe('in April, May, September and October');
    expect(seasonText([6])).toBe('in June');
    expect(seasonText([])).toBeNull();
    expect(seasonText([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBeNull();
  });
  it('find a street however it is typed', () => {
    const { streetKey, findAddress } = globalThis.makeCity(cfg());
    expect(streetKey('West 82nd Street')).toBe(streetKey('W 82nd St'));
    expect(streetKey('w. 82 st')).toBe('W 82 ST');
    expect(streetKey('Swift Av')).toBe(streetKey('Swift Avenue'));
    expect(streetKey('rue Saint-Denis')).toBe(streetKey('Rue St Denis'));
    expect(streetKey('16th Street Northwest')).toBe(streetKey('16th St NW'));
    const b = { ...block, s: 'W 82nd St', n: [200, 299] };
    expect(findAddress([b], 211, 'West 82 Street').block.c).toBe('42');
  });
  it('say one AM or PM only for a window inside half a day, so a morning to midnight reads as it is (Austin)', () => {
    const { hoursText } = globalThis;
    expect(hoursText(1, 7)).toBe('1 to 7 AM');
    expect(hoursText(0, 3)).toBe('12 to 3 AM');              // a midnight start, as every city's pages say it
    expect(hoursText(13, '17:30')).toBe('1 to 5:30 PM');
    expect(hoursText(22, 6)).toBe('10 PM to 6 AM');
    expect(hoursText(17, 24)).toBe('5 PM to 12 AM');
    expect(hoursText(7, 24)).toBe('7 AM to 12 AM');          // was "7 to 12 AM"
    expect(hoursText('8:30', 24)).toBe('8:30 AM to 12 AM');
    expect(hoursText(7, 4)).toBe('7 AM to 4 AM');            // into the next morning: was "7 to 4 AM"
    expect(hoursText(0, 24)).toBe('all day');                // was "12 to 12 AM"
  });
});

describe('winter alternate side parking (city.json winter: Madison)', () => {
  const W = { from: '2026-11-15', to: '2027-03-15', start: 1, end: 7 };
  const days = (from, to, odd) => { const o = []; for (let t = Date.parse(from + 'T12:00Z'); t <= Date.parse(to + 'T12:00Z'); t += 864e5) { const iso = new Date(t).toISOString().slice(0, 10); if (+iso.slice(8, 10) % 2 === (odd ? 1 : 0)) o.push(iso); } return o; };
  // the left side has the even house numbers, so it is closed on odd dates (park on the odd side then); the right on even
  const file = () => ({ dates: { odd: days(W.from, W.to, true), even: days(W.from, W.to, false) },
    b: [{ c: 'ST1', s: 'Jenifer St', l: 'S Few St - S Baldwin St', n: [1100, 1199], o: 'R', g: [[-89.364, 43.082], [-89.362, 43.083]],
      d: [['L', 'North', [[-1, 1, 7, 0, 0, 7, 'odd']]], ['R', 'South', [[-1, 1, 7, 0, 0, 7, 'even']]]] }] });
  const city = () => globalThis.makeCity(cfg({ tz: 'America/Chicago', winter: W }));
  const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };

  it('names a list once: every rule naming it shares that one array', () => {
    const f = file(), c = city(), [b] = c.expand(f), [left, right] = c.rowsOf(b);
    expect(left.dates).toBe(f.dates.odd);
    expect(right.dates).toBe(f.dates.even);
    expect(left.flags).toBe(7);
    expect(c.isWinterRule(left)).toBe(true);
  });
  it('applies only while the City enforces it: nothing while it waits, from its first night once it is on', () => {
    at('2026-11-30T22:00:00Z');   // Mon Nov 30, 4 PM in Madison: tonight's window is Tue Dec 1, 1 to 7 AM
    const c = city(), [left, right] = c.rowsOf(c.expand(file())[0]);
    expect(c.core.nextSweep(left)).toBe(null);
    c.setWinter({ state: 'on', from: '2026-12-01' });
    expect(c.core.nextSweep(left).start.toISOString()).toBe('2026-12-01T07:00:00.000Z');    // Dec 1 is odd: the even side closes
    expect(c.core.nextSweep(right).start.toISOString()).toBe('2026-12-02T07:00:00.000Z');
    c.setWinter({ state: 'on', from: '2026-12-02' });                                        // on from the next night only
    expect(c.core.nextSweep(left).start.toISOString()).toBe('2026-12-03T07:00:00.000Z');
    c.setWinter({ state: 'paused' });
    expect(c.core.nextSweep(left)).toBe(null);
    expect(c.setWinter({ state: 'on' }).state).toBe('waiting');                              // on with no first night: not on
    expect(c.setWinter(null).state).toBe('waiting');                                         // an unreadable switch
  });
  it('tonight is the coming night until its window ends at 7 AM; the odd side parks on odd dates', () => {
    const c = city();
    c.setWinter({ state: 'on', from: '2026-12-01' });
    at('2026-12-02T09:00:00Z');   // 3 AM Dec 2: inside the window of the night of Dec 1
    expect(c.winterNight()).toMatchObject({ iso: '2026-12-02', park: 'even', inWindow: true, inSeason: true, enforced: true });
    at('2026-12-02T13:30:00Z');   // 7:30 AM: that night is over, tonight is Dec 2 into Dec 3
    expect(c.winterNight()).toMatchObject({ iso: '2026-12-03', park: 'odd', inWindow: false, enforced: true });
    at('2026-10-19T03:00:00Z');   // October: before the season, not enforced even when switched on
    expect(c.winterNight()).toMatchObject({ inSeason: false, enforced: false });
  });
  it('tells a side by its house numbers: a side closed on odd dates is the even side', () => {
    const c = city(), [left, right] = c.rowsOf(c.expand(file())[0]);
    expect(c.winterSide([left]).parity).toBe('even');
    expect(c.winterSide([right]).parity).toBe('odd');
    expect(c.winterSide([{ weekday: 'Tue', fromhour: '8', tohour: '12', flags: 3 }])).toBe(null);
  });
  it('leaves a city without the rule as it was', () => {
    const c = globalThis.makeCity(cfg());
    expect(c.winter).toBe(null);
    expect(c.winterNight()).toBe(null);
    expect(c.suspended({ fromhour: '9', flags: 1 }, '2026-11-11')).toBe(false);
    expect(c.suspended({ fromhour: '9' }, '2026-11-11')).toBe(true);
  });
});

describe('a season the City extended past its posted dates (city.json extended: Chicago through Dec 17, 2026)', () => {
  const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };
  const chi = () => globalThis.makeCity(cfg({ tz: 'America/Chicago', extended: { until: '2026-12-17', source: 'https://example.com/news' } }));
  const next = (c, rows) => rows.reduce((b, r) => { const n = c.core.nextSweep(r); return n && (!b || +n.start < +b.start) ? n : b; }, null);
  const swept = { weekday: '', dates: ['2026-11-16', '2026-11-17'], fromhour: '9', tohour: '14', flags: 0 };   // the season's last pair: no date left
  const off = { ...swept, dates: ['2026-11-16', '2027-04-05'] };                                              // off season until April
  const ban = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((weekday) => ({ weekday, fromhour: '3', tohour: '7',
    week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', months: [12, 1, 2, 3], flags: 35 }));       // the winter overnight ban

  it('through its last day in the city\'s time for a side with no date left or off season; from the next midnight, nothing', () => {
    const c = chi();
    at('2026-12-18T05:59:00Z');   // Thu Dec 17, 11:59 PM in Chicago
    expect(c.extendedFor([swept], null)).toEqual({ until: '2026-12-17', day: 'Dec 17' });
    expect(c.extendedFor([off], next(c, [off]))).toEqual({ until: '2026-12-17', day: 'Dec 17' });
    at('2026-12-18T06:00:00Z');   // Fri Dec 18, 12:00 AM
    expect(c.extendedFor([swept], null)).toBe(null);
    expect(c.extendedFor([off], next(c, [off]))).toBe(null);
  });
  it('never for a side whose next restriction is the winter ban, one with no sweep, or one with a sweep coming', () => {
    const c = chi();
    at('2026-12-16T18:00:00Z');
    expect(c.extendedFor([swept, ...ban], next(c, [swept, ...ban]))).toBe(null);
    expect(c.extendedFor(ban, next(c, ban))).toBe(null);
    const soon = { ...swept, dates: ['2026-12-21'] };
    expect(c.extendedFor([soon], next(c, [soon]))).toBe(null);
  });
  it('leaves a city without the setting, or with a date it can\'t read, as it was', () => {
    at('2026-12-16T18:00:00Z');
    expect(globalThis.makeCity(cfg({ tz: 'America/Chicago' })).extendedFor([swept], null)).toBe(null);
    expect(globalThis.makeCity(cfg({ tz: 'America/Chicago', extended: { until: 'Dec 17' } })).extendedFor([swept], null)).toBe(null);
  });
});

describe('a side-switching rule counted by the evening\'s date (city.json winter.night = "evening": Milwaukee)', () => {
  const W = { from: '2026-10-01', to: '2027-10-31', start: 2, end: 6, night: 'evening', permit: true };
  const city = () => { const c = globalThis.makeCity(cfg({ tz: 'America/Chicago', winter: W })); c.setWinter({ state: 'on', from: '2026-10-01' }); return c; };
  it('parks on the side of the evening\'s date: the night of Dec 1 (odd) into Dec 2, the odd side', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T22:00:00Z'));   // 4 PM Dec 1 in Milwaukee
    const c = city();
    expect(c.winterNight()).toMatchObject({ iso: '2026-12-02', park: 'odd', enforced: true });
    expect(c.winterPark('2027-02-01')).toBe('odd');   // the night of Jan 31 (odd) into Feb 1
    expect(c.winterPark('2027-03-01')).toBe('even');  // the night of Feb 28 (even) into Mar 1
  });
  it('knows each side by its house numbers, and a through highway\'s two rules: the winter ban on both sides, the standard rule after', () => {
    const c = city();
    const block = { c: 'MK1', s: 'S Clement Ave', l: 'E Idaho St - E Manitoba St', n: [2948, 2999], o: 'R', g: [[-87.894, 42.989], [-87.894, 42.990]],
      d: [['L', 'West', [[-1, 2, 6, 0, 0, 14, ['2026-12-01', '2026-12-02']], [-1, 2, 6, 0, 0, 6, ['2027-03-03']]]],
        ['R', 'East', [[-1, 2, 6, 0, 0, 14, ['2026-12-01', '2026-12-02']], [-1, 2, 6, 0, 0, 6, ['2027-03-02']]]]] };
    const rows = c.rowsOf(block), west = rows.filter((r) => r.cnnrightleft === 'L');
    expect(rows.map((r) => r.parity)).toEqual(['even', 'even', 'odd', 'odd']);
    const ws = c.winterSide(west);
    expect(ws.parity).toBe('even');
    expect(ws.rules).toHaveLength(2);
    expect([ws.closed('2026-12-02'), ws.both('2026-12-02')]).toEqual([true, true]);
    expect([ws.closed('2027-03-03'), ws.both('2027-03-03')]).toEqual([true, false]);
    expect(ws.closed('2027-03-02')).toBe(false);
  });
});

describe('a declared rule (city.json winter.declared: Toronto\'s snow routes, all day while the City declares it)', () => {
  const W = { from: '2026-11-01', to: '2027-04-30', start: 0, end: 24, declared: true };
  const city = () => globalThis.makeCity(cfg({ tz: 'America/Toronto', winter: W }));
  const block = { c: '10784605', s: 'Queen St W', l: 'Gladstone Ave - Dufferin St', g: [[-79.42821, 43.642311], [-79.428614, 43.642218]],
    d: [['L', 'South', [[-1, 0, 24, 0, 0, 15, ['2027-01-25', '2027-01-26', '2027-01-27']]]], ['R', 'North', [[-1, 0, 24, 0, 0, 15, ['2027-01-25', '2027-01-26', '2027-01-27']]]]] };
  it('a day is midnight to midnight, the day people are in', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-26T15:00:00Z'));   // 10 AM Jan 26 in Toronto
    const c = city();
    expect(c.winterWindow('2027-01-26')).toEqual({ start: new Date('2027-01-26T05:00:00Z'), end: new Date('2027-01-27T05:00:00Z') });
    expect(c.winterNight()).toMatchObject({ iso: '2027-01-26', inWindow: true, inSeason: true, enforced: false });
    c.setWinter({ state: 'on', from: '2027-01-26' });
    expect(c.winterNight()).toMatchObject({ iso: '2027-01-26', enforced: true });
  });
  it('closes both sides all day on the declared days only', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-26T15:00:00Z'));
    const c = city(), [south, north] = c.rowsOf(block);
    expect(c.core.nextSweep(south)).toBe(null);                                         // none declared
    c.setWinter({ state: 'on', from: '2027-01-26' });
    const today = c.core.nextSweep(south);
    expect([today.start.toISOString(), today.end.toISOString()]).toEqual(['2027-01-26T05:00:00.000Z', '2027-01-27T05:00:00.000Z']);
    expect(c.core.nextSweep(north, today.end).start.toISOString()).toBe('2027-01-27T05:00:00.000Z');   // the next day follows
    const ws = c.winterSide([south]);
    expect([ws.closed('2027-01-26'), ws.both('2027-01-26')]).toEqual([true, true]);
    c.setWinter({ state: 'waiting' });                                                  // the City ended it
    expect(c.core.nextSweep(south)).toBe(null);
  });
  // Calgary's downtown and business area snow routes: the same declared days, 9 PM to 6 AM ([-1, 21, 6, ...], lib/winter-ui.js
  // ownHours), the night of each declared date into the next morning
  it('a rule with its own hours closes only its nights, from the first declared date', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(calWall('2027-01-26T10:00')));   // 10 AM Jan 26 in Calgary
    const c = globalThis.makeCity(cfg({ tz: 'America/Edmonton', winter: { ...W, from: '2026-10-01', to: '2027-05-31' } }));
    const nightBlock = { ...block, d: [['L', 'South', [[-1, 21, 6, 0, 0, 15, ['2027-01-25', '2027-01-26', '2027-01-27']]]]] };
    const [side] = c.rowsOf(nightBlock);
    expect(c.core.nextSweep(side)).toBe(null);                                          // none declared
    c.setWinter({ state: 'on', from: '2027-01-26' });
    const tonight = c.core.nextSweep(side);                                             // not last night: Jan 25 isn't declared
    expect([tonight.start.toISOString(), tonight.end.toISOString()]).toEqual([calWall('2027-01-26T21:00'), calWall('2027-01-27T06:00')]);
    expect(c.core.nextSweep(side, tonight.end).start.toISOString()).toBe(calWall('2027-01-27T21:00'));   // the next night follows
  });
});

// A rule the City calls night by night (city.json winter.nightly, 2026-12-08): winter.json's `nights`, each named by the date
// its window starts on, apply to the rules of their zone or window only; a night with no word takes the city's default
describe('a per night rule (city.json winter.nightly: Ottawa, Sherbrooke, Trois-Rivières)', () => {
  const season = { from: '2026-11-15', to: '2027-03-31', declared: true };
  const dates = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'];
  const sher = () => globalThis.makeCity(cfg({ tz: 'America/Toronto', winter: { ...season, start: 0, end: 7, nightly: { default: 'on', decides: 16 } } }));
  const tr = () => globalThis.makeCity(cfg({ tz: 'America/Toronto', winter: { ...season, start: 1, end: 7, nightly: { default: 'off', decides: 17, zones: ['A', 'B', 'C'] } } }));
  const ott = () => globalThis.makeCity(cfg({ tz: 'America/Toronto', winter: { ...season, start: 0, end: 24, nightly: { default: 'off', windows: { overnight: [19, 7], daytime: [10, 19] } } } }));
  const night = (from, to, z) => ({ c: '1', s: 'rue King Ouest', l: '', ...(z ? { z } : {}), g: [[-71.9, 45.4], [-71.89, 45.401]],
    d: [['L', 'North', [[-1, from, to, 0, 0, 15, dates]]], ['R', 'South', [[-1, from, to, 0, 0, 15, dates]]]] });
  it('carries the block\'s zone onto its rows, and nothing on a block without one', () => {
    const c = tr();
    expect(c.rowsOf(night(1, 7, 'AB')).map((r) => r.zone)).toEqual(['AB', 'AB']);
    expect(c.zonesOf(c.rowsOf(night(1, 7, 'AB'))[0])).toEqual(['A', 'B']);
    expect(c.rowsOf(night(1, 7))[0]).not.toHaveProperty('zone');
    expect(globalThis.makeCity(cfg()).rowsOf(block)[0]).not.toHaveProperty('zone');   // every other city's rows as before
  });
  it('Sherbrooke: the ban stands every night unless lifted, a pending night counts as on', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-08T19:00:00Z'));   // 2 PM Dec 8
    const c = sher(), [row] = c.rowsOf(night(0, 7));
    c.setWinter({ nights: {} });
    expect(c.nightOf('2026-12-09')).toEqual({ state: 'default' });
    expect(c.core.nextSweep(row).start.toISOString()).toBe('2026-12-09T05:00:00.000Z');   // midnight tonight: no word yet, the ban stands
    c.setWinter({ nights: { '2026-12-09': { state: 'pending', at: '2026-12-08T14:00:00Z' } } });
    expect(c.nightApplies(row, '2026-12-09')).toBe(true);
    c.setWinter({ nights: { '2026-12-09': { state: 'lifted', at: '2026-12-08T21:00:00Z' } } });
    expect(c.nightApplies(row, '2026-12-09')).toBe(false);
    expect(c.core.nextSweep(row).start.toISOString()).toBe('2026-12-10T05:00:00.000Z');   // lifted tonight: tomorrow night's ban next
    c.setWinter({ state: 'paused', nights: {} });
    expect(c.core.nextSweep(row)).toBe(null);                                              // paused by hand: nothing
  });
  it('Trois-Rivières: a night applies to the zones it closes, a street on a zone line closes with either', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-08T22:10:00Z'));   // 5:10 PM Dec 8
    const c = tr(), a = c.rowsOf(night(1, 7, 'A'))[0], b = c.rowsOf(night(1, 7, 'B'))[0], ba = c.rowsOf(night(1, 7, 'BA'))[0];
    c.setWinter({ nights: {} });
    expect(c.core.nextSweep(a)).toBe(null);                                                // nothing closed, nothing applies
    c.setWinter({ nights: { '2026-12-09': { state: 'on', zones: ['A', 'Z'], at: '2026-12-08T21:30:00Z' } } });
    expect(c.getWinter().nights['2026-12-09'].zones).toEqual(['A']);                      // a zone the city doesn't have is dropped
    expect([c.nightApplies(a, '2026-12-09'), c.nightApplies(b, '2026-12-09'), c.nightApplies(ba, '2026-12-09')]).toEqual([true, false, true]);
    expect(c.core.nextSweep(a).start.toISOString()).toBe('2026-12-09T06:00:00.000Z');    // 1 AM, the night of Dec 8 into 9
    expect(c.core.nextSweep(b)).toBe(null);
    expect(c.nightApplies(a, '2026-12-10')).toBe(false);                                   // one night only: it ends by itself
    c.setWinter({ nights: { '2026-12-09': { state: 'on' } } });                            // no zone named: every zone
    expect(c.nightApplies(b, '2026-12-09')).toBe(true);
  });
  it('Ottawa: a night applies to the window it declares, by the rule\'s hours; the evening\'s date names an overnight ban', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-08T14:30:00Z'));   // 9:30 AM Dec 8
    const c = ott(), over = c.rowsOf(night(19, 7))[0], day = c.rowsOf(night(10, 19))[0];
    expect([c.windowName(over), c.windowName(day)]).toEqual(['overnight', 'daytime']);
    c.setWinter({ nights: { '2026-12-08': { state: 'on', windows: ['overnight'] } } });
    expect(c.core.nextSweep(over).start.toISOString()).toBe('2026-12-09T00:00:00.000Z');  // 7 PM Dec 8
    expect(c.core.nextSweep(over).end.toISOString()).toBe('2026-12-09T12:00:00.000Z');    // to 7 AM Dec 9
    expect(c.core.nextSweep(day)).toBe(null);                                               // the daytime window isn't declared
    expect(c.ruleWindow(day, '2026-12-09')).toEqual({ start: new Date('2026-12-09T15:00:00Z'), end: new Date('2026-12-10T00:00:00Z') });
    c.setWinter({ nights: { '2026-12-08': { state: 'on' } } });                             // a ban whose window no post names: both
    expect(c.nightApplies(day, '2026-12-08')).toBe(true);
    expect(c.nightApplies(day, '2027-06-01')).toBe(false);                                  // out of season
  });
  it('drops what it can\'t read from the file: a bad date, an unknown state or window', () => {
    const c = ott();
    c.setWinter({ nights: { 'Dec 9': { state: 'on' }, '2026-12-09': { state: 'maybe' }, '2026-12-10': { state: 'on', windows: ['evening', 'daytime'], words: 7 } } });
    expect(c.getWinter()).toMatchObject({ state: 'nightly', nights: { '2026-12-10': { state: 'on', windows: ['daytime'] } } });
    expect(Object.keys(c.getWinter().nights)).toEqual(['2026-12-10']);
    expect(c.setWinter(null)).toMatchObject({ state: 'nightly', nights: {} });              // unreadable: no nights (the default)
  });
});

// Calgary's wall clock as an instant, from this runtime's own time zone data: Alberta kept UTC-6 all year from 2026-11-01
// (tzdata 2026c), so a hard-coded UTC instant reads an hour apart on older and newer Node. Not for a clock-change hour.
function calWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Edmonton', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
describe('load', () => {
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('retries the blocks once when the connection drops mid-load', async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockRejectedValueOnce(new TypeError('Load failed')).mockResolvedValueOnce(ok({ b: [] }));
    vi.stubGlobal('fetch', f);
    const p = globalThis.makeCity(cfg()).load();
    await vi.advanceTimersByTimeAsync(1500);
    await expect(p).resolves.toBeTruthy();
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('retries a 5xx once, and gives up after the second failure', async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) });
    vi.stubGlobal('fetch', f);
    const p = globalThis.makeCity(cfg()).load();
    const done = expect(p).rejects.toThrow('HTTP 503');
    await vi.advanceTimersByTimeAsync(1500);
    await done;
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('a per night city reads the City\'s latest calls (/api/winter), else the deployed file, and keeps them when neither answers', async () => {
    const nightly = cfg({ tz: 'America/Toronto', winter: { from: '2026-11-15', to: '2027-03-31', start: 0, end: 7, declared: true, nightly: { default: 'on' } } });
    const api = { nights: { '2026-12-09': { state: 'lifted' } } }, file = { nights: { '2026-12-09': { state: 'pending' } } };
    const route = (apiOk) => vi.fn(async (u) => (u.startsWith('/api/winter?city=testville') ? (apiOk ? ok(api) : { ok: false, status: 404, json: async () => ({}) })
      : u.endsWith('/winter.json') ? ok(file) : ok({ b: [] })));
    vi.stubGlobal('fetch', route(true));
    let c = globalThis.makeCity(nightly); await c.load();
    expect(c.nightOf('2026-12-09').state).toBe('lifted');
    vi.stubGlobal('fetch', route(false));                              // a local server, or the function down: the file
    c = globalThis.makeCity(nightly); await c.load();
    expect(c.nightOf('2026-12-09').state).toBe('pending');
    vi.stubGlobal('fetch', vi.fn(async (u) => (u.startsWith('/api/winter') ? ok(api) : ok(file))));
    expect(await c.reloadWinter()).toBe(true);                         // the City's call came: changed
    expect(await c.reloadWinter()).toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Load failed')));
    expect(await c.reloadWinter()).toBe(false);                        // offline: kept as it was
    expect(c.nightOf('2026-12-09').state).toBe('lifted');
  });
  it('does not retry a 404', async () => {
    const f = vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    vi.stubGlobal('fetch', f);
    await expect(globalThis.makeCity(cfg()).load()).rejects.toThrow('HTTP 404');
    expect(f).toHaveBeenCalledTimes(1);
  });
});
