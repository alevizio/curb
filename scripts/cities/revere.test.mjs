// Revere's build (scripts/cities/revere.mjs): the ordinance's rows, the City map's rows, the sides, the shared MassGIS
// street code (used by Malden and Everett too) and the data it writes. Rows are real ones (the Parking Clerk's table and
// the Street Cleaning layer, read 2026-11-30).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { parseTableRow, parseLayerRow, sideRules, tableOnlyRules, parseWindow, parseClerkTable, daysIn, streetKey, baseName, compass, sideOfPoint,
  samples, streetNet, stretchBlocks, datesOf, weeksMask, monthsMask, ALIAS, MONTHS, UNPOSTED_HOURS, STREET_VIEW } from './revere.mjs';

describe("the ordinance's table (10.99.210, Schedule XXI)", () => {
  it('reads a week pair with no side and no hours', () => {
    expect(parseTableRow(['Agawam Street', '', '', '', '3rd and 4th Wed.'])).toMatchObject({ side: null, rules: [{ dow: 3, weeks: 12, hours: null }], tow: true });
  });
  it('reads weekly sides with hours, and hours only for the days before them', () => {
    expect(parseTableRow(['Broadway', 'Even', '', '', 'Every Mon. and Wed., 5:00 a.m.—6:30 a.m.']).rules).toEqual([{ dow: 1, weeks: 31, hours: [5, '6:30'] }, { dow: 3, weeks: 31, hours: [5, '6:30'] }]);
    expect(parseTableRow(['Shirley Avenue', 'Even', '', '', 'Every Mon., Wed. and Fri., 5:00 a.m.—8:00 a.m.']).rules.map((r) => r.dow)).toEqual([1, 3, 5]);
    expect(parseTableRow(['Winthrop Avenue', 'Even', 'Crescent Avenue', 'Beach', 'Every Mon., 7:00 a.m.—8:00 a.m., 3rd and 4th Tue.']).rules)
      .toEqual([{ dow: 1, weeks: 31, hours: [7, 8] }, { dow: 2, weeks: 12, hours: null }]);
    expect(parseTableRow(['Nahant Avenue', 'Both', 'Entire length', '', 'Thur., 8:00 a.m.—2:00 p.m.']).rules).toEqual([{ dow: 4, weeks: 31, hours: [8, 14] }]);
  });
  it('keeps "no tow" and leaves out streets the sweeper cannot do', () => {
    expect(parseTableRow(['Hitchborn Street', '', 'Parkway', 'Lee Burbank Hwy.', '3rd and 4th Thur. (no tow)'])).toMatchObject({ tow: false, from: 'Parkway', rules: [{ dow: 4, weeks: 12 }] });
    expect(parseTableRow(['Aucella Court', '', '', '', 'Cannot sweep—street too small'])).toBeNull();
    expect(parseTableRow(['Coral Street', '', '', '', "Don't do it. Sweeper won't fit."])).toBeNull();
  });
  it('reads the table out of the page, with the row that lost a cell', () => {
    const html = '<table><tr><th>Street</th><th>Side</th><th>From</th><th>To</th><th>Schedule</th></tr><tr><td>A Street</td><td>&nbsp;</td><td></td><td></td><td>1st and 2nd Mon.</td></tr>' +
      '<tr><td>Nahant Avenue</td><td>Both</td><td>Entire length</td><td>Thur., 8:00 a.m.&mdash;2:00 p.m.</td></tr></table>';
    expect(parseClerkTable(html)).toEqual([['A Street', '', '', '', '1st and 2nd Mon.'], ['Nahant Avenue', 'Both', 'Entire length', '', 'Thur., 8:00 a.m.—2:00 p.m.']]);
    expect(() => parseClerkTable('<table><tr><th>Street</th></tr></table>')).toThrow(/changed/);
  });
});

describe("the City's map (Street Cleaning layer)", () => {
  it('a week pair is the even side on the first week and the odd side on the second', () => {
    expect(parseLayerRow('Friday', '1st & 2nd', '1st & 2nd Friday')).toEqual([{ dow: 5, weeks: 3, side: 'split', hours: null, tow: true }]);
    const pairs = Object.fromEntries(sideRules(parseLayerRow('Wednesday', '3rd & 4th', '3rd & 4th Wednesday')[0]));
    expect(pairs).toEqual({ even: [3, 8, 14, 4, 4088, 2], odd: [3, 8, 14, 8, 4088, 2] });
    expect(Object.fromEntries(sideRules(parseLayerRow('Tuesday', '2nd & 4th', '2nd & 4th Tuesday')[0]))).toEqual({ even: [2, 8, 14, 2, 4088, 2], odd: [2, 8, 14, 8, 4088, 2] });
  });
  it('reads the sides and hours in the notes of the weekly streets', () => {
    expect(parseLayerRow('Monday/Tuesday/Wednesday/Thursday/Friday', 'Every', 'Every Monday, Wednesday and Friday EVEN side 5 -8AM, Every Tuesday and Thursday ODD side from 5 – 8AM'))
      .toEqual([1, 3, 5].map((dow) => ({ dow, weeks: 31, side: 'even', hours: [5, 8], tow: true })).concat([2, 4].map((dow) => ({ dow, weeks: 31, side: 'odd', hours: [5, 8], tow: true }))));
    expect(parseLayerRow('Monday/Friday', 'Every', 'Every Friday from 7 – 8AM - Even Side, Every Monday from 7 – 8AM - Odd Side').map((r) => [r.dow, r.side, r.hours]))
      .toEqual([[5, 'even', [7, 8]], [1, 'odd', [7, 8]]]);
    expect(parseLayerRow('Thursday', 'Every', 'Every Thursday with towing')).toEqual([{ dow: 4, weeks: 31, side: 'both', hours: null, tow: true }]);
    expect(parseLayerRow('Thursday', '3rd & 4th', '3rd & 4th Thursday (no tow)')[0].tow).toBe(false);
    expect(parseLayerRow('None', 'None', 'DCR')).toEqual([]);
  });
  it('streets the map lacks take the ordinance row, whole street only', () => {
    expect(tableOnlyRules([parseTableRow(['Maple Street', '', '', '', '1st and 2nd Fri.'])])).toEqual([{ dow: 5, weeks: 3, side: 'split', hours: null, tow: true }]);
    expect(tableOnlyRules([parseTableRow(['Grover Street', '', 'Washington Avenue', 'Marble Street', '1st and 2nd Fri.'])])).toBeNull();
  });
  it('defaults: April to December, 8 AM to 2 PM where no City source gives hours', () => {
    expect(MONTHS).toBe(4088);
    expect(UNPOSTED_HOURS).toEqual([8, 14]);
    expect(weeksMask(1, 3)).toBe(5);
    expect(monthsMask(5, 10)).toBe(1008);
  });
  it('the default hours are the posted signs\' (Street View, 2026-12-01), and the data says so', () => {
    expect(STREET_VIEW.signsRead + STREET_VIEW.unreadable + STREET_VIEW.noSign).toBe(STREET_VIEW.blocks);
    expect(STREET_VIEW.streets).toHaveLength(STREET_VIEW.signsRead + 1);   // with Agawam St, read before
    const ROOT = fileURLToPath(new URL('../../', import.meta.url));
    const report = JSON.parse(fs.readFileSync(ROOT + 'data/revere/report.json', 'utf8')), city = JSON.parse(fs.readFileSync(ROOT + 'data/revere/city.json', 'utf8'));
    expect(report.signCheck.streetView).toEqual(STREET_VIEW);
    expect(city.words.dataNotes).toMatch(/8 AM to 2 PM, the hours on every posted sign read so far \(10 streets/);
    for (const v of [city.words.dataNotes, JSON.stringify(STREET_VIEW), report.hours.unposted, report.hours.dpwSchedule2024]) expect(v).not.toMatch(/[—–]|<\/?(i|em)>/);
  });
});

describe('words', () => {
  it('reads hours and days', () => {
    expect(parseWindow('5:00 a.m.—6:30 a.m.')).toEqual([5, '6:30']);
    expect(parseWindow('Thur., 8:00 a.m.—2:00 p.m.')).toEqual([8, 14]);
    expect(parseWindow('Every Thur.')).toBeNull();
    expect(daysIn('Every Tue. and Thur., 5:00')).toEqual([2, 4]);
    expect(daysIn('Monday/Tuesday/Wednesday/Thursday')).toEqual([1, 2, 3, 4]);
  });
  it('spells a street one way, and the City spellings MassGIS has otherwise', () => {
    expect(streetKey('Hitchborn Street', ALIAS)).toBe('HICHBORN ST');
    expect(streetKey("Street Mary's Way", ALIAS)).toBe('SAINT MARYS WAY');
    expect(streetKey('HY-SIL AVENUE')).toBe('HY SIL AVE');
    expect(streetKey('St. Mary Street')).toBe('SAINT MARY ST');
    expect(streetKey('Mt. Vernon Street')).toBe('MOUNT VERNON ST');
    expect(baseName('ALGER RD')).toBe('ALGER');
  });
});

// A small street grid: Main St (three blocks, the last one past C St a dead end) crossed by A St, B St and C St; odd houses on Main St's
// north side. Coordinates near Revere.
const LON = (i) => -71.02 + i * 0.002, LAT = 42.41;
const road = (name, c, extra = {}) => ({ attributes: { ST_NAME_STD: name, RCL_UNQ_ID: `{${name}-${c[0].join()}}`, MUNI_L: 'REVERE', MUNI_R: 'REVERE', ROAD_CLASS: '5', ...extra }, geometry: { paths: [c] } });
const ROADS_FIXTURE = [
  road('MAIN STREET', [[LON(0), LAT], [LON(1), LAT]], { L_FROM: '1', L_TO: '29', R_FROM: '2', R_TO: '30' }),
  road('MAIN STREET', [[LON(1), LAT], [LON(2), LAT]]),
  road('MAIN STREET', [[LON(3), LAT], [LON(2), LAT]]),                                  // drawn east to west
  ...[0, 1, 2].flatMap((i) => [road(`${'ABC'[i]} STREET`, [[LON(i), LAT - 0.002], [LON(i), LAT]]), road(`${'ABC'[i]} STREET`, [[LON(i), LAT], [LON(i), LAT + 0.002]])]),
];
const pt = (n, i, north) => ({ attributes: { ADDRESS_NUMBER: n, STREET_NAME: 'MAIN STREET' }, geometry: { x: LON(i), y: LAT + (north ? 0.0002 : -0.0002) } });
const POINTS_FIXTURE = [pt(11, 0.3, true), pt(13, 0.6, true), pt(12, 0.4, false), pt(31, 1.3, true), pt(33, 1.7, true), pt(32, 1.5, false), pt(51, 2.3, true), pt(53, 2.6, true)];

describe('the shared MassGIS street code', () => {
  const net = streetNet(ROADS_FIXTURE, POINTS_FIXTURE, 'REVERE');
  it('finds the odd side of each block from the address points, turned when a block is drawn the other way', () => {
    const [b1, b2, b3] = net.byStreet.get('MAIN ST');
    expect(net.oddOf.get(b1.id)).toBe('L');           // north of an eastward line is its left
    expect(net.oddOf.get(b2.id)).toBe('L');
    expect(net.oddOf.get(b3.id)).toBe('R');           // the same north side, on a line drawn westward
    expect(net.oddCheck.fromPoints).toBe(3);
  });
  it('walks between cross streets, to a loose end, and names the cross streets', () => {
    expect(stretchBlocks(net, 'MAIN ST', 'B STREET', 'C ST').path.map((s) => s.id)).toEqual([net.byStreet.get('MAIN ST')[1].id]);
    expect(stretchBlocks(net, 'MAIN ST', 'B ST', 'DEAD END').path).toHaveLength(2);
    expect(stretchBlocks(net, 'MAIN ST', 'B ST', 'Z ST').skip).toMatch(/not found/);
    expect(net.limitsOf(net.byStreet.get('MAIN ST')[0])).toBe('A St - B St');
  });
  it('L is the left looking from the first point to the last', () => {
    const westToEast = [[-71.03, 42.41], [-71.02, 42.41]];
    expect(sideOfPoint(westToEast, [-71.025, 42.4102]).side).toBe('L');
    expect(compass(westToEast, 'L')).toBe('North');
    expect(compass([[-71.02, 42.41], [-71.02, 42.42]], 'L')).toBe('West');
    expect(samples(westToEast, 100).length).toBeGreaterThan(4);
  });
  it('lists the dates a rule sweeps', () => {
    expect(datesOf([[3, 8, 14, 8, 4088, 2]], '2026-04-01', '2026-06-30')).toEqual(['2026-04-22', '2026-05-27', '2026-06-24']);
    expect(datesOf([[-1, 5, '7:30', 0, 0, 0, ['2027-11-01']]], '2027-10-01', '2027-11-30')).toEqual(['2027-11-01']);
  });
});

// The data the build wrote, when it is there.
const SEG = fileURLToPath(new URL('../../data/revere/segments.json', import.meta.url));
describe.skipIf(!fs.existsSync(SEG))('data/revere/segments.json', () => {
  const data = fs.existsSync(SEG) ? JSON.parse(fs.readFileSync(SEG, 'utf8')) : { b: [] };
  it("has the spec's shape", () => {
    expect(data.b.length).toBeGreaterThan(1200);
    const hour = (v) => (Number.isInteger(v) && v >= 0 && v <= 24) || /^\d{1,2}:\d\d$/.test(v);
    for (const b of data.b) {
      expect(!!(typeof b.c === 'string' && b.c && b.s && b.l && b.g.length >= 2 && b.d.length)).toBe(true);
      for (const p of b.g) for (const v of p) expect(String(v).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(6);
      for (const [side, label, rules] of b.d) {
        expect(['L', 'R']).toContain(side);
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        for (const [dow, from, to, weeks, months, flags] of rules) expect(dow >= 0 && dow <= 5 && hour(from) && hour(to) && [1, 2, 3, 4, 8, 10, 12, 31].includes(weeks) && months === 4088 && [0, 2].includes(flags)).toBe(true);
      }
    }
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  const sideOf = (b, cls) => b.d.find((x) => x[0] === (cls === 'odd' ? b.o : b.o === 'L' ? 'R' : 'L'))[2];
  it('Agawam St: odd (north) side on the 4th Wednesday, 8 AM to 2 PM, as its sign says; even side the 3rd', () => {
    const b = data.b.find((x) => x.s === 'Agawam St');
    expect(b.d.find((x) => x[0] === b.o)[1]).toBe('North');
    expect(sideOf(b, 'odd')).toEqual([[3, 8, 14, 8, 4088, 2]]);
    expect(sideOf(b, 'even')).toEqual([[3, 8, 14, 4, 4088, 2]]);
  });
  it('Shirley Ave: even side Mon, Wed, Fri and odd side Tue, Thu, 5 to 8 AM', () => {
    const b = data.b.find((x) => x.s === 'Shirley Ave' && x.o);
    expect(sideOf(b, 'even').map((r) => r[0])).toEqual([1, 3, 5]);
    expect(sideOf(b, 'odd')).toEqual([[2, 5, 8, 31, 4088, 2], [4, 5, 8, 31, 4088, 2]]);
  });
  it('Park Ave: both sides on the 2nd and 4th Tuesday; Hichborn St by the Parkway: no tow', () => {
    for (const b of data.b.filter((x) => x.s === 'Park Ave')) for (const [, , rules] of b.d) expect(rules).toEqual([[2, 8, 14, 10, 4088, 2]]);
    const h = data.b.filter((x) => x.s === 'Hichborn St' && /Revere Beach Pkwy|Winthrop Pl - Lee Burbank/.test(x.l));
    expect(h.length).toBeGreaterThan(0);
    for (const b of h) for (const [, , rules] of b.d) expect(rules.every((r) => r[5] === 0 && r[3] !== 31)).toBe(true);
  });
  it('Broadway: 5 to 6:30 AM every week, even side Mon and Wed', () => {
    const b = data.b.find((x) => x.s === 'Broadway' && x.o);
    expect(sideOf(b, 'even')).toEqual([[1, 5, '6:30', 31, 4088, 2], [3, 5, '6:30', 31, 4088, 2]]);
  });
});
