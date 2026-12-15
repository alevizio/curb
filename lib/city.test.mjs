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
  it('find a street typed without its accents (Spanish, Catalan and French names: "Gràcia", "Alcalá", "Côte")', () => {
    const { streetKey, findAddress } = globalThis.makeCity(cfg());
    expect(streetKey('Passeig de Gràcia')).toBe(streetKey('passeig de gracia'));
    expect(streetKey('Calle de Alcalá')).toBe('CALLE DE ALCALA');
    expect(streetKey('Carrer de València')).toBe(streetKey('carrer de valencia'));
    expect(streetKey('Chemin de la Côte-des-Neiges')).toBe(streetKey('chemin de la cote des neiges'));
    expect(streetKey('Calle de Peñalver')).toBe(streetKey('calle de penalver'));
    const b = { ...block, s: 'Calle de Alcalá', n: [1, 99] };
    expect(findAddress([b], 45, 'calle de alcala').block.c).toBe('42');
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

describe('paid sides with a rate (segments.json `paid`: Barcelona)', () => {
  // a paid side whose rules name their rate in the file's table (rule[7]); 0 at rule[6], no dates
  const file = () => ({ paid: { MB2: { rate: ['€2.75', '€4.00'], max: 120, zone: 'Àrea Verda (residents first)' } },
    b: [{ c: '30236715-30236773', s: 'Carrer d\'Elkano', l: 'Blasco de Garay - Margarit', g: [[2.16, 41.37], [2.161, 41.371]],
      d: [['L', 'Odd side', [1, 2, 3, 4, 5].map((d) => [d, 8, 20, 31, 0, 128, 0, 'MB2'])], ['R', 'Even side', [[1, 9, 20, 31, 0, 128]]]] }] });
  it('names a rate once: every rule naming it carries the same facts, on the paid row\'s kindRules', () => {
    const city = globalThis.makeCity(cfg({ tz: 'Europe/Madrid', kinds: true })), [b] = city.expand(file());
    const [left, right] = city.rowsOf(b);
    expect(left.kind).toBe('paid');
    expect(left.kindRules.map((r) => r.paid)).toEqual(Array(5).fill({ rate: ['€2.75', '€4.00'], max: 120, zone: 'Àrea Verda (residents first)' }));
    expect(new Set(left.kindRules.map((r) => r.paid)).size).toBe(1);
    expect(left.kindRules[0].dates).toBeUndefined();
    expect(right.kind).toBe('paid');
    expect(right.kindRules[0].paid).toBeUndefined();   // a rule without a rate reads as before (Austin)
  });
  it('a rate the table lacks reads as none', () => {
    const f = file(); f.paid = {};
    const city = globalThis.makeCity(cfg({ kinds: true })), [b] = city.expand(f);
    expect(city.rowsOf(b)[0].kindRules[0].paid).toBeUndefined();
  });
});

describe('a street typed as people type it in Barcelona (looseKey, the second try)', () => {
  const blocks = [{ c: '1', s: 'Carrer de Mallorca', n: [401, 420], o: 'L', g: [[2.17, 41.40], [2.171, 41.401]], d: [['L', 'Odd side', []], ['R', 'Even side', []]] },
    { c: '2', s: 'Carrer d\'Aragó', n: [301, 330], o: 'R', g: [[2.17, 41.39], [2.171, 41.391]], d: [['L', 'Even side', []], ['R', 'Odd side', []]] }];
  it('leaves out Catalan and Spanish street words and articles, splitting at an apostrophe', () => {
    const city = globalThis.makeCity(cfg());
    for (const t of ['mallorca', 'Calle Mallorca', 'c/ Mallorca', 'carrer de mallorca', 'C. Mallorca']) expect(city.looseKey(t), t).toBe('MALLORCA');
    expect(city.looseKey('Carrer d\'Aragó')).toBe('ARAGO');
    expect(city.looseKey('arago')).toBe('ARAGO');
  });
  it('finds an address on the street as Barcelona writes it, when the street as typed finds nothing', () => {
    const city = globalThis.makeCity(cfg({ region: 'Spain' }));
    expect(city.findAddress(blocks, 403, 'Mallorca')).toMatchObject({ block: { c: '1' }, side: 'Odd side' });
    expect(city.findAddress(blocks, 310, 'calle aragó')).toMatchObject({ block: { c: '2' }, side: 'Even side' });
    expect(city.findAddress(blocks, 403, 'Carrer de Mallorca')).toMatchObject({ block: { c: '1' } });   // the strict key, as before
    expect(city.findAddress(blocks, 403, 'Valencia')).toBeNull();
  });
  it('keeps the strict key alone in a city outside Spain: its search is as it was', () => {
    const city = globalThis.makeCity(cfg());
    expect(city.findAddress(blocks, 403, 'Mallorca')).toBeNull();
    expect(city.findAddress(blocks, 403, 'Carrer de Mallorca')).toMatchObject({ block: { c: '1' } });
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

describe('a side closed for the week the City names (city.json winter.weekly: Duluth, all year)', () => {
  // A Duluth-shaped config: its calendar's switches (scripts/cities/duluth.mjs CALENDAR, November 2026 to October 2027, checked
  // in scripts/cities/duluth.test.mjs) alternate a week apart, EVEN weeks from Sunday Nov 1, 2026, the last ODD one from Oct 24, 2027
  const D = { id: 'duluth', name: 'Duluth', tz: 'America/Chicago', center: [46.8051, -92.0866], zoom: 15, holidays: {}, holidayRule: 'all',
    winter: { from: '2026-11-01', to: '2027-10-31', start: 20, end: 24, weekly: { from: 16, to: 20, alert: 15, odd: sundays('2026-11-08', '2027-10-24'), even: sundays('2026-11-01', '2027-10-17') } } };
  const city = (c = D) => { const x = globalThis.makeCity(c); x.setWinter({ state: 'on', from: '2026-11-01' }); return x; };
  const iso = (d) => d && new Date(d).toISOString();
  // the odd side names the list of EVEN weeks (it closes then), the even side the ODD weeks'
  const sides = (c, t) => ({ odd: c.weekSide(D.winter.weekly.even, new Date(t)), even: c.weekSide(D.winter.weekly.odd, new Date(t)) });

  it('reads the week\'s side from the calendar\'s lists, never a date\'s parity', () => {
    const c = city();
    expect(c.weekly).toMatchObject({ from: 16, to: 20, alert: 15 });
    expect(c.weekOf('2026-12-13')).toBe('even');   // "14th-20th: EVEN Parking" begins Sunday Dec 13 at 8 PM
    expect(c.weekOf('2026-12-20')).toBe('odd');
    expect(c.weekOf('2026-12-16')).toBe(null);     // a Wednesday: no week begins then
    expect(c.winterPark('2026-12-15')).toBe('even');   // an odd date in an EVEN week: parity would say odd
    expect(c.winterPark('2026-12-19')).toBe('even');
    expect(c.winterPark('2026-12-20')).toBe('odd');    // a Sunday: the week that begins that evening
  });
  it('turns at the changeover: Sunday 3:59 PM the week, 4 PM and 7:59 PM both sides, 8 PM the next week, Monday the same', () => {
    const c = city(), t = (h) => dulWall(`2026-12-20T${h}`);
    // the EVEN week of Dec 14 to 20: the odd side closed since 8 PM Dec 13, until 4 PM Sunday Dec 20
    expect(c.weekAt(t('15:59'))).toMatchObject({ state: 'week', park: 'even', iso: '2026-12-13', change: { iso: '2026-12-20' }, next: { iso: '2026-12-20', park: 'odd' } });
    expect(sides(c, t('15:59')).odd.closed).toMatchObject({ iso: '2026-12-13', next: '2026-12-20' });
    expect(iso(sides(c, t('15:59')).odd.closed.end)).toBe(t('16:00'));
    expect(sides(c, t('15:59')).even).toMatchObject({ closed: null, next: { iso: '2026-12-20' } });
    // 4 PM to 8 PM: the changeover, both sides legal; the even side closes at 8 PM, the odd side two Sundays on
    for (const h of ['16:00', '19:59']) {
      expect(c.weekAt(t(h))).toMatchObject({ state: 'change', park: 'even', next: { iso: '2026-12-20', park: 'odd' } });
      expect(iso(c.weekAt(t(h)).change.end)).toBe(t('20:00'));
      expect(sides(c, t(h))).toMatchObject({ odd: { closed: null, next: { iso: '2026-12-27' } }, even: { closed: null, next: { iso: '2026-12-20' } } });
    }
    // 8 PM: the ODD week; the even side closed until 4 PM Sunday Dec 27
    expect(c.weekAt(t('20:00'))).toMatchObject({ state: 'week', park: 'odd', iso: '2026-12-20', change: { iso: '2026-12-27' } });
    expect(sides(c, t('20:00')).even.closed).toMatchObject({ iso: '2026-12-20', next: '2026-12-27' });
    expect(iso(sides(c, t('20:00')).even.closed.end)).toBe(dulWall('2026-12-27T16:00'));
    expect(sides(c, t('20:00')).odd).toMatchObject({ closed: null, next: { iso: '2026-12-27' } });
    // Monday morning: the same week
    expect(c.weekAt(dulWall('2026-12-21T09:00'))).toMatchObject({ state: 'week', park: 'odd', iso: '2026-12-20' });
    expect(sides(c, dulWall('2026-12-21T09:00')).even.closed).toMatchObject({ iso: '2026-12-20' });
  });
  it('counts the changeover on the wall clock the Sundays the clocks change (Mar 14 and Nov 7, 2027)', () => {
    const c = city();
    // Sun Mar 14, 2027: the clocks spring forward at 2 AM; the EVEN week ends at 4 PM CDT and the ODD week begins at 8 PM CDT,
    // so that closing lasts 163 hours, not 164
    expect(iso(c.weekClosing('2027-03-07').end)).toBe(dulWall('2027-03-14T16:00'));
    expect(iso(c.weekClosing('2027-03-14').start)).toBe(dulWall('2027-03-14T20:00'));
    expect((c.weekClosing('2027-03-07').end - c.weekClosing('2027-03-07').start) / 36e5).toBe(163);
    expect(c.weekAt(dulWall('2027-03-14T17:00'))).toMatchObject({ state: 'change', next: { park: 'odd' } });
    // Sun Nov 7, 2027 (back at 2 AM) is past this calendar; with next year's rows typed in, its 4 and 8 PM are CST and the
    // closing that ends then lasts 165 hours
    const W = D.winter, next = city({ ...D, winter: { ...W, to: '2027-11-14', weekly: { ...W.weekly, even: [...W.weekly.even, '2027-10-31'], odd: [...W.weekly.odd, '2027-11-07'] } } });
    expect(iso(next.weekClosing('2027-10-31').end)).toBe(dulWall('2027-11-07T16:00'));
    expect(iso(next.weekClosing('2027-11-07').start)).toBe(dulWall('2027-11-07T20:00'));
    expect((next.weekClosing('2027-10-31').end - next.weekClosing('2027-10-31').start) / 36e5).toBe(165);
    expect(next.weekAt(dulWall('2027-11-07T19:00'))).toMatchObject({ state: 'change', park: 'even', next: { iso: '2027-11-07', park: 'odd' } });
  });
  it('runs out with the calendar: the last week ends at 4 PM Sun Oct 31, 2027, its changeover names no next week, then none', () => {
    const c = city();
    expect(c.weekAt(dulWall('2027-10-31T15:59'))).toMatchObject({ state: 'week', park: 'odd', iso: '2027-10-24', next: null });
    expect(c.weekAt(dulWall('2027-10-31T17:00'))).toMatchObject({ state: 'change', next: null });
    expect(c.weekAt(dulWall('2027-10-31T20:00')).state).toBe('over');
    expect(c.weekAt(dulWall('2027-11-07T21:00')).state).toBe('over');
    expect(sides(c, dulWall('2027-10-31T20:00'))).toEqual({ odd: { closed: null, next: null }, even: { closed: null, next: null } });
    // and begins with it: the first switch is 8 PM Sun Nov 1, 2026
    expect(c.weekAt(dulWall('2026-11-01T19:59'))).toMatchObject({ state: 'before', next: { iso: '2026-11-01', park: 'even' } });
    expect(c.weekAt(dulWall('2026-11-01T20:00'))).toMatchObject({ state: 'week', park: 'even', iso: '2026-11-01' });
  });
  it('arms a side\'s next closing through its rule (its first evening), only while the City enforces it', () => {
    const c = city(), odd = { dates: D.winter.weekly.even, fromhour: '20', tohour: '24', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 7 };
    const wed = new Date(dulWall('2026-12-16T10:00'));   // the odd side is closed this week: its next closing is two Sundays on
    expect(iso(c.core.nextSweep(odd, wed).start)).toBe(dulWall('2026-12-27T20:00'));
    c.setWinter({ state: 'paused' });
    expect(c.core.nextSweep(odd, wed)).toBe(null);
  });
  it('leaves every other city as it was: no weekly mode, the date\'s parity', () => {
    const m = globalThis.makeCity(cfg({ tz: 'America/Chicago', winter: { from: '2026-11-15', to: '2027-03-15', start: 1, end: 7 } }));
    expect(m.weekly).toBe(null);
    expect(m.weekAt()).toBe(null);
    expect(m.winterPark('2026-12-15')).toBe('odd');
    expect(globalThis.makeCity(cfg()).weekAt()).toBe(null);
  });
});

describe('a side closed for the day from 6 PM, by the date (city.json winter.daily: Syracuse, all year)', () => {
  // A Syracuse-shaped config (scripts/cities/syracuse.mjs): a period from 6 PM on every date to 6 PM the next day, from the
  // build to the end of next year; a side's rule names the dates its closings begin (the odd side the even dates)
  const S = { id: 'syracuse', name: 'Syracuse', tz: 'America/New_York', center: [43.04, -76.129], zoom: 15, holidays: {}, holidayRule: 'all',
    winter: { from: '2026-12-01', to: '2027-12-31', start: 18, end: 24, daily: { at: 18, alert: 17, season: 'November 1 to April 1' } } };
  const city = () => { const x = globalThis.makeCity(S); x.setWinter({ state: 'on', from: '2026-12-01' }); return x; };
  const iso = (d) => d && new Date(d).toISOString();
  const days = (c, park) => c.weekly.switches.filter((x) => x.park === park).map((x) => x.iso);
  // the odd side closes in the periods that begin on even dates, the even side in the odd ones
  const sides = (c, t) => ({ odd: c.weekSide(days(c, 'even'), new Date(t)), even: c.weekSide(days(c, 'odd'), new Date(t)) });

  it('names each date\'s period by its parity, every date of the season, no changeover', () => {
    const c = city();
    expect(c.weekly).toMatchObject({ kind: 'day', from: 18, to: 18, alert: 17, season: 'November 1 to April 1' });
    expect(c.weekly.switches.length).toBe(396);
    expect(c.weekOf('2026-12-15')).toBe('odd');
    expect(c.weekOf('2026-12-16')).toBe('even');
    expect(c.weekOf('2026-11-30')).toBe(null);   // before the season
    expect(c.winterPark('2026-12-15')).toBe('odd');
    expect(iso(c.weekClosing('2026-12-15').start)).toBe(syrWall('2026-12-15T18:00'));
    expect(iso(c.weekClosing('2026-12-15').end)).toBe(syrWall('2026-12-16T18:00'));
    expect(iso(c.weekClosing('2026-12-15').alert)).toBe(syrWall('2026-12-15T17:00'));
  });
  it('turns at 6 PM: until then the period from yesterday\'s 6 PM, from then today\'s, never a changeover', () => {
    const c = city(), t = (h) => syrWall(`2026-12-15T${h}`);
    // 10 AM Tue Dec 15 (odd): the period from 6 PM Dec 14 (even) allows the even side until 6 PM today
    expect(c.weekAt(t('10:00'))).toMatchObject({ state: 'week', park: 'even', iso: '2026-12-14', change: { iso: '2026-12-15' }, next: { iso: '2026-12-15', park: 'odd' } });
    expect(iso(c.weekAt(t('10:00')).change.start)).toBe(t('18:00'));
    expect(iso(c.weekAt(t('10:00')).change.end)).toBe(t('18:00'));
    expect(sides(c, t('10:00')).odd.closed).toMatchObject({ iso: '2026-12-14', next: '2026-12-15' });
    expect(sides(c, t('10:00')).even).toMatchObject({ closed: null, next: { iso: '2026-12-15', next: '2026-12-16' } });
    expect(c.weekAt(t('17:59')).state).toBe('week');
    // 6 PM: the odd side's period; the even side closed until 6 PM tomorrow
    expect(c.weekAt(t('18:00'))).toMatchObject({ state: 'week', park: 'odd', iso: '2026-12-15', change: { iso: '2026-12-16' }, next: { park: 'even' } });
    expect(iso(sides(c, t('18:00')).even.closed.end)).toBe(syrWall('2026-12-16T18:00'));
    expect(sides(c, t('18:00')).odd).toMatchObject({ closed: null, next: { iso: '2026-12-16' } });
  });
  it('reads the 31st and the 1st, both odd, as one closing of the even side, 6 PM Dec 31 to 6 PM Jan 2', () => {
    const c = city();
    for (const t of [syrWall('2026-12-31T18:00'), syrWall('2027-01-01T10:00'), syrWall('2027-01-01T20:00')]) {
      expect(sides(c, t).even.closed).toMatchObject({ iso: '2026-12-31', next: '2027-01-02' });
      expect(iso(sides(c, t).even.closed.end)).toBe(syrWall('2027-01-02T18:00'));
      expect(sides(c, t).even.next).toMatchObject({ iso: '2027-01-03' });
      expect(sides(c, t).odd).toMatchObject({ closed: null, next: { iso: '2027-01-02', next: '2027-01-03' } });
    }
    // seen from before: the even side's next closing is the two days
    expect(sides(c, syrWall('2026-12-31T10:00')).even.next).toMatchObject({ iso: '2026-12-31', next: '2027-01-02' });
    // the plate's model: the 1st's period allows the odd side again
    expect(c.weekAt(syrWall('2027-01-01T10:00'))).toMatchObject({ park: 'odd', iso: '2026-12-31', next: { iso: '2027-01-01', park: 'odd' } });
    // a side's list without the 1st (a seasonal sign that ends on the 31st) closes one day only
    expect(c.weekSide(['2026-12-31'], new Date(syrWall('2027-01-01T10:00'))).closed).toMatchObject({ next: '2027-01-01' });
  });
  it('counts 6 PM on the wall clock the days the clocks change: 23 and 25 hour periods', () => {
    const c = city();
    expect(iso(c.weekClosing('2027-03-13').end)).toBe(syrWall('2027-03-14T18:00'));
    expect((c.weekClosing('2027-03-13').end - c.weekClosing('2027-03-13').start) / 36e5).toBe(23);
    expect((c.weekClosing('2027-11-06').end - c.weekClosing('2027-11-06').start) / 36e5).toBe(25);
  });
  it('begins and runs out with the dates it lists', () => {
    const c = city();
    expect(c.weekAt(syrWall('2026-12-01T17:59'))).toMatchObject({ state: 'before', next: { iso: '2026-12-01', park: 'odd' } });
    expect(c.weekAt(syrWall('2027-12-31T20:00'))).toMatchObject({ state: 'week', park: 'odd', next: null });
    expect(c.weekAt(syrWall('2028-01-01T18:00')).state).toBe('over');
  });
  it('arms a side\'s next closing through its rule (its first evening), only while the City enforces it', () => {
    const c = city(), odd = { dates: days(c, 'even'), fromhour: '18', tohour: '24', week1: '0', week2: '0', week3: '0', week4: '0', week5: '0', holidays: '0', flags: 7 };
    const ten = new Date(syrWall('2026-12-15T10:00'));   // the odd side is closed until 6 PM: its next closing is tomorrow's
    expect(iso(c.core.nextSweep(odd, ten).start)).toBe(syrWall('2026-12-16T18:00'));
    c.setWinter({ state: 'paused' });
    expect(c.core.nextSweep(odd, ten)).toBe(null);
  });
});

// Syracuse's wall clock the same way (Eastern time). Not for the hour the clocks change.
function syrWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
// Calgary's wall clock as an instant, from this runtime's own time zone data: Alberta kept UTC-6 all year from 2026-11-01
// (tzdata 2026c), so a hard-coded UTC instant reads an hour apart on older and newer Node. Not for a clock-change hour.
function calWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Edmonton', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
// Every other Sunday from `from` to `to`, as "YYYY-MM-DD"
function sundays(from, to) { const o = []; for (let t = Date.parse(from + 'T12:00Z'); t <= Date.parse(to + 'T12:00Z'); t += 14 * 864e5) o.push(new Date(t).toISOString().slice(0, 10)); return o; }
// Duluth's wall clock the same way (Central time). Not for the hour the clocks change.
function dulWall(local) {
  const guess = Date.parse(local + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  return new Date(guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess)).toISOString();
}
describe('a declared sequence of days (city.json winter.sequence: Minneapolis\'s snow emergency)', () => {
  const SEQ = [{ from: 21, to: 8 }, { from: 8, to: 20 }, { from: 8, to: 20 }];
  const mpls = cfg({ id: 'mpls', tz: 'America/Chicago', holidays: {}, winter: { from: '2026-11-01', to: '2027-04-30', start: 21, end: 8, declared: true, sequence: SEQ } });
  const dates = []; for (let d = Date.parse('2026-12-01T12:00:00Z'); d <= Date.parse('2026-12-31T12:00:00Z'); d += 864e5) dates.push(new Date(d).toISOString().slice(0, 10));
  // a non-route block: its north side closes Day 2 (the even side), its south side Day 3; and a snow emergency route, both sides Day 1
  const street = { c: '7', s: 'Pleasant Ave', l: '37th St W - 38th St W', o: 'R', g: [[-93.28, 44.93], [-93.28, 44.931]],
    d: [['L', 'North', [[-1, 8, 20, 0, 0, 7, dates, 0, 0, 2]]], ['R', 'South', [[-1, 8, 20, 0, 0, 7, dates, 0, 0, 3]]]] };
  const route = { c: '8', s: 'Lyndale Ave S', l: '', g: [[-93.29, 44.93], [-93.29, 44.931]],
    d: [['L', 'East', [[-1, 21, 8, 0, 0, 15, dates, 0, 0, 1]]], ['R', 'West', [[-1, 21, 8, 0, 0, 15, dates, 0, 0, 1]]]] };
  const ct = (s) => new Date(Date.parse(s + '-06:00'));
  it('carries each rule\'s day on its row', () => {
    const P = globalThis.makeCity(mpls), [n, sth] = P.rowsOf(street);
    expect([n.day, sth.day]).toEqual([2, 3]);
    expect(P.rowsOf(block).every((r) => r.day === undefined)).toBe(true);   // a rule without one: as before
  });
  it('applies a rule only on its day of the declaration: Day 1 from 9 PM, Day 2 the next day, Day 3 the day after', () => {
    const P = globalThis.makeCity(mpls), [even, odd] = P.rowsOf(street), [r1] = P.rowsOf(route);
    P.setWinter({ state: 'waiting' });
    for (const r of [even, odd, r1]) expect(P.core.nextSweep(r, ct('2026-12-15T15:00'))).toBe(null);
    P.setWinter({ state: 'on', from: '2026-12-15', at: '2026-12-15T21:00:00.000Z' });
    expect(P.suspended(r1, '2026-12-15')).toBe(false);
    expect(P.suspended(r1, '2026-12-16')).toBe(true);
    expect(P.suspended(even, '2026-12-16')).toBe(false);
    expect(P.suspended(even, '2026-12-17')).toBe(true);
    expect(P.suspended(odd, '2026-12-17')).toBe(false);
    const w = (r, t) => { const ns = P.core.nextSweep(r, ct(t)); return ns && [ns.start.toISOString(), ns.end.toISOString()]; };
    expect(w(r1, '2026-12-15T15:00')).toEqual(['2026-12-16T03:00:00.000Z', '2026-12-16T14:00:00.000Z']);
    expect(w(even, '2026-12-15T15:00')).toEqual(['2026-12-16T14:00:00.000Z', '2026-12-17T02:00:00.000Z']);
    expect(w(odd, '2026-12-15T15:00')).toEqual(['2026-12-17T14:00:00.000Z', '2026-12-18T02:00:00.000Z']);
    expect(w(even, '2026-12-16T20:00')).toBe(null);   // over: no other day of this declaration
    P.setWinter({ state: 'paused' });
    expect(P.suspended(even, '2026-12-16')).toBe(true);
  });
  it('says where the declaration is: none, declared, a day under way or next, over', () => {
    const P = globalThis.makeCity(mpls);
    expect(P.seqAt(ct('2026-12-15T15:00'))).toEqual({ state: 'none', days: [] });
    P.setWinter({ state: 'on', from: '2026-12-15' });
    const at = (t) => { const m = P.seqAt(ct(t)); return [m.state, m.day, m.inWindow]; };
    expect(at('2026-12-15T15:00')).toEqual(['declared', 1, false]);
    expect(at('2026-12-15T21:00')).toEqual(['on', 1, true]);
    expect(at('2026-12-16T07:59')).toEqual(['on', 1, true]);
    expect(at('2026-12-16T08:00')).toEqual(['on', 2, true]);
    expect(at('2026-12-16T20:00')).toEqual(['on', 3, false]);   // between Day 2 and Day 3
    expect(at('2026-12-17T08:00')).toEqual(['on', 3, true]);
    expect(at('2026-12-17T20:00')).toEqual(['over', undefined, undefined]);
    expect(P.seqDays('2026-12-15').map((d) => d.k)).toEqual([1, 2, 3]);
  });
  it('leaves every other city as it was: no sequence', () => {
    const P = globalThis.makeCity(cfg({ winter: { from: '2026-11-01', to: '2027-04-30', start: 0, end: 24, declared: true } }));
    expect(P.sequence).toBe(null);
    expect(P.seqAt()).toBe(null);
  });
});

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
