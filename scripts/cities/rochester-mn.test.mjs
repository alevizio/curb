// Rochester, Minnesota: City Code Sec. 11-6-49 (alternate side parking, 2 AM to 3 PM, November 1 to April 1) on the Census
// Bureau's streets (scripts/cities/rochester-mn.mjs). The TIGER/Line rows below are real (TIGER/Line 2026, Olmsted County,
// read 2026-12-14), trimmed to the fields the build reads; house counts for the odd side are made up, never real addresses.
// The last parts check data/rochester-mn/ when it has been built, and read it the way the page does (lib/city.js).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { describe, it, expect } from 'vitest';
import {
  WINTER, FLAGS, HOLIDAYS, MIN_BLOCK_M, ODBL, ruleFor, seasonDates, streetKey, parity, oddFrom, tigerOdd, housesOdd, pointCount,
  decideOdd, unzip, dbf, shp, compass, sidePoint, lineLength, inRings,
} from './rochester-mn.mjs';
import '../../lib/sweep-core.js';
import '../../lib/city.js';

// 6th Ave SW, 1st St SW to 2nd St SW (TLID 30552808): drawn north to south, evens on the left, odds on the right
const SIXTH = { rows: [{ TLID: 30552808, FULLNAME: '6th Ave SW', LFROMHN: '100', LTOHN: '198', RFROMHN: '101', RTOHN: '199' }],
  g: [[-92.47102, 44.02255], [-92.471079, 44.021675], [-92.4711, 44.0216]] };
// S Broadway Ave, 19th St SE to 20th St SE (TLID 612125692): numbers on the left only (1900 to 1998)
const BROADWAY = [{ TLID: 612125692, FULLNAME: 'Broadway Ave S', LFROMHN: '1900', LTOHN: '1998', RFROMHN: '', RTOHN: '' }];
// Buckridge Dr NE (TLID 655179198): odd numbers on both sides and evens on one, in three ranges
const BUCKRIDGE = [
  { TLID: 655179198, LFROMHN: '1083', LTOHN: '1015', RFROMHN: '1003', RTOHN: '1001' },
  { TLID: 655179198, LFROMHN: '999', LTOHN: '939', RFROMHN: '1013', RTOHN: '1007' },
  { TLID: 655179198, LFROMHN: '', LTOHN: '', RFROMHN: '998', RTOHN: '940' },
];

describe('the rule (Sec. 11-6-49)', () => {
  it('runs 2 AM to 3 PM, November 1 to April 1, holidays too, towable, side-switching', () => {
    expect(WINTER).toEqual({ from: '2026-11-01', to: '2027-04-01', start: 2, end: 15 });
    expect(FLAGS).toBe(7);
    expect(HOLIDAYS).toEqual({});   // "on any day": no holiday changes it
  });
  it('closes the odd side on even dates and the even side on odd dates', () => {
    expect(ruleFor('odd')).toEqual([-1, 2, 15, 0, 0, 7, 'even']);
    expect(ruleFor('even')).toEqual([-1, 2, 15, 0, 0, 7, 'odd']);
  });
  it('lists every date of the season once, split by the day of the month', () => {
    const { odd, even } = seasonDates();
    expect(odd.length + even.length).toBe(152);
    expect(odd.length).toBe(78);
    expect(odd[0]).toBe('2026-11-01');
    expect(even[0]).toBe('2026-11-02');
    expect(odd[odd.length - 1]).toBe('2027-04-01');   // "ending April 1": April 1 is the last day
    // two odd dates in a row, three times a season: the even side closes both days
    for (const [a, b] of [['2026-12-31', '2027-01-01'], ['2027-01-31', '2027-02-01'], ['2027-03-31', '2027-04-01']]) {
      expect(odd).toContain(a);
      expect(odd).toContain(b);
    }
    expect(even).toContain('2027-02-28');
  });
});

describe('streets and house numbers', () => {
  it('reads TIGER\'s names and OpenStreetMap\'s alike', () => {
    expect(streetKey('West Circle Drive Northwest')).toBe(streetKey('W Circle Dr NW'));
    expect(streetKey('6th Avenue Southwest')).toBe('6 AVE SW');
    expect(streetKey('Saint Bridgets Road Southeast')).toBe(streetKey('Saint Bridgets Rd SE'));
    expect(streetKey('Broadway Avenue North')).not.toBe(streetKey('N Broadway Ave'));   // a different street
  });
  it('reads a house number\'s parity', () => {
    expect(parity('1705')).toBe(1);
    expect(parity('100')).toBe(0);
    expect(parity('1705A')).toBe(1);
    expect(parity('')).toBe(null);
    expect(parity(null)).toBe(null);
  });
  it('finds the odd side from both sides, or from one: the other side is the other parity', () => {
    expect(oddFrom(0, 1)).toBe('R');
    expect(oddFrom(1, 0)).toBe('L');
    expect(oddFrom(0, null)).toBe('R');
    expect(oddFrom(null, 1)).toBe('R');
    expect(oddFrom(1, 1)).toBe(null);
    expect(oddFrom(null, null)).toBe(null);
  });
  it('TIGER rows: 6th Ave SW has its odd numbers on the right, Broadway (left only) too, Buckridge Dr NE is mixed', () => {
    expect(tigerOdd(SIXTH.rows)).toBe('R');
    expect(tigerOdd(BROADWAY)).toBe('R');
    expect(tigerOdd(BUCKRIDGE)).toBe('mixed');
    expect(tigerOdd(undefined)).toBe(null);
  });
  it('the houses decide with two points or more, 85% agreeing', () => {
    // { side: [even, odd] }: odd numbers on the left, even on the right
    expect(housesOdd({ L: [0, 3], R: [2, 0] })).toBe('L');
    expect(housesOdd({ L: [0, 1], R: [0, 0] })).toBe(null);          // one point: not enough
    expect(housesOdd({ L: [1, 2], R: [1, 1] })).toBe('mixed');
    expect(pointCount({ L: [0, 3], R: [2, 0] })).toBe(5);
  });
  it('TIGER\'s side, unless three houses or more disagree; the houses alone where TIGER has none', () => {
    expect(decideOdd('R', 'R', 4)).toEqual({ odd: 'R', src: 'tiger, houses agree' });
    expect(decideOdd('R', null, 0)).toEqual({ odd: 'R', src: 'tiger' });
    expect(decideOdd('R', 'L', 3)).toEqual({ odd: 'L', src: 'houses over tiger' });
    expect(decideOdd('R', 'L', 2)).toEqual({ odd: null, src: 'tiger and houses disagree' });
    expect(decideOdd(null, 'L', 2)).toEqual({ odd: 'L', src: 'houses' });
    expect(decideOdd('mixed', null, 0)).toEqual({ odd: null, src: 'mixed numbers' });
    expect(decideOdd(null, null, 0)).toEqual({ odd: null, src: 'no house numbers' });
  });
});

describe('geometry', () => {
  it('labels the sides of a block drawn north to south: left East, right West', () => {
    expect(compass(SIXTH.g, 'L')).toBe('East');
    expect(compass(SIXTH.g, 'R')).toBe('West');
  });
  it('puts a side\'s point 8 m out from the middle of its block, on that side', () => {
    const [lng] = sidePoint(SIXTH.g, 'L');
    expect(lng).toBeGreaterThan(-92.47108);   // east of the street
    expect(sidePoint(SIXTH.g, 'R')[0]).toBeLessThan(-92.47108);
    expect(lineLength(SIXTH.g)).toBeGreaterThan(MIN_BLOCK_M);
    expect(Math.round(lineLength(SIXTH.g))).toBe(106);
  });
  it('tells inside from outside a ring', () => {
    const ring = [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]];
    expect(inRings(ring, [5, 5])).toBe(true);
    expect(inRings(ring, [15, 5])).toBe(false);
  });
});

describe('files', () => {
  it('reads a dBase table', () => {
    // header (32) + two fields (32 each) + terminator, then one record: deleted flag, TLID N(10), NAME C(12)
    const fields = [['TLID', 'N', 10], ['FULLNAME', 'C', 12]], hl = 32 + 32 * fields.length + 1, rl = 1 + 10 + 12;
    const b = Buffer.alloc(hl + rl, 0);
    b.writeUInt32LE(1, 4); b.writeUInt16LE(hl, 8); b.writeUInt16LE(rl, 10);
    fields.forEach(([name, type, len], i) => { b.write(name, 32 + 32 * i, 'latin1'); b.write(type, 32 + 32 * i + 11, 'latin1'); b[32 + 32 * i + 16] = len; });
    b[hl - 1] = 0x0d;
    b.write(' ' + '  30552808' + '6th Ave SW  ', hl, 'latin1');
    expect(dbf(b)).toEqual([{ TLID: 30552808, FULLNAME: '6th Ave SW' }]);
  });
  it('reads a shapefile polyline', () => {
    const pts = SIXTH.g, len = 44 + 4 + 16 * pts.length, b = Buffer.alloc(100 + 8 + len, 0);
    b.writeUInt32BE(1, 100); b.writeUInt32BE(len / 2, 104); b.writeInt32LE(3, 108);
    b.writeInt32LE(1, 144); b.writeInt32LE(pts.length, 148); b.writeInt32LE(0, 152);
    pts.forEach(([x, y], i) => { b.writeDoubleLE(x, 156 + 16 * i); b.writeDoubleLE(y, 164 + 16 * i); });
    expect(shp(b)).toEqual([[pts]]);
  });
  it('reads a deflated file from a zip archive', () => {
    const name = Buffer.from('a.txt'), raw = Buffer.from('odd side, even side'), data = zlib.deflateRawSync(raw);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(name.length, 28);
    const cdOff = 30 + name.length + data.length, eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(46 + name.length, 12); eocd.writeUInt32LE(cdOff, 16);
    const zip = Buffer.concat([local, name, data, central, name, eocd]);
    expect(unzip(zip)['a.txt'].toString()).toBe('odd side, even side');
  });
});

describe('data/rochester-mn/', () => {
  const file = new URL('../../data/rochester-mn/segments.json', import.meta.url);
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  const cityFile = new URL('../../data/rochester-mn/city.json', import.meta.url);
  const city = fs.existsSync(cityFile) ? JSON.parse(fs.readFileSync(cityFile, 'utf8')) : null;
  const swFile = new URL('../../data/rochester-mn/winter.json', import.meta.url);
  const sw = fs.existsSync(swFile) ? JSON.parse(fs.readFileSync(swFile, 'utf8')) : null;
  it.skipIf(!data)('segments.json holds alternate side rules on the two date lists, inside Rochester', () => {
    expect(data.dates.odd.every((iso) => +iso.slice(8, 10) % 2 === 1)).toBe(true);
    expect(data.dates.even.every((iso) => +iso.slice(8, 10) % 2 === 0)).toBe(true);
    let sides = 0;
    for (const b of data.b) {
      expect(['L', 'R']).toContain(b.o);
      for (const [lng, lat] of b.g) { expect(lng).toBeGreaterThan(-92.6); expect(lng).toBeLessThan(-92.37); expect(lat).toBeGreaterThan(43.87); expect(lat).toBeLessThan(44.12); }
      for (const [side, label, rules] of b.d) {
        sides++;
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        expect(rules).toEqual([ruleFor(side === b.o ? 'odd' : 'even')]);   // the odd side closes on even dates
      }
    }
    expect(data.b.length).toBeGreaterThan(5000);
    expect(sides).toBeGreaterThan(10000);
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  it.skipIf(!data)('6th Ave SW, 1st St SW to 2nd St SW: the west (odd) curb closes on even dates, the east on odd dates', () => {
    const b = data.b.find((x) => x.c === '30552808');
    expect(b).toMatchObject({ s: '6th Ave SW', l: '1st St SW - 2nd St SW', n: [100, 199], o: 'R' });
    expect(b.d).toEqual([['L', 'East', [[-1, 2, 15, 0, 0, 7, 'odd']]], ['R', 'West', [[-1, 2, 15, 0, 0, 7, 'even']]]]);
  });
  it.skipIf(!city || !sw)('city.json carries the season and its sources, and the switch is on from the season\'s first day', () => {
    expect(city.winter).toEqual(WINTER);
    expect(city.tz).toBe('America/Chicago');
    expect(city.fine).toBe('$35');
    expect(city.tow).toBe('sometimes');
    expect(city.holidays).toEqual({});
    expect(city.sources.find((s) => /TIGER/.test(s.name)).license).toMatch(/Census Bureau/);
    expect(city.sources.find((s) => /^Olmsted County centerlines/.test(s.name)).license).toMatch(/No license stated/);
    expect(sw).toMatchObject({ state: 'on', from: '2026-11-01' });
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts']) expect(city.words[k]).not.toMatch(/[–—]/);
  });
  it.skipIf(!data || !city)('credits OpenStreetMap, and says the parity data derived from it is under the ODbL (owner, 2026-12-14)', () => {
    expect(city.sources.find((s) => /^OpenStreetMap/.test(s.name)).license).toBe('ODbL 1.0, © OpenStreetMap contributors');
    expect(city.credit).toMatch(/; some odd and even sides © OpenStreetMap contributors$/);
    expect(ODBL).toMatch(/derived from OpenStreetMap address points, © OpenStreetMap contributors, and that parity data is available under the Open Database License/);
    expect(data._meta.license).toBe(ODBL);
    const report = JSON.parse(fs.readFileSync(new URL('../../data/rochester-mn/report.json', import.meta.url), 'utf8'));
    expect(report.parity.license).toBe(ODBL);
  });
  it.skipIf(!data || !city || !sw)('the page reads it: the side for each date, 2 AM to 3 PM, and a side\'s next closing', () => {
    const P = globalThis.makeCity(city);
    P.setWinter(sw);
    // 10 AM Tuesday December 15, 2026 (CST): an odd date, inside the window: park on the odd side until 3 PM
    expect(P.winterNight(new Date('2026-12-15T16:00:00Z'))).toMatchObject({ iso: '2026-12-15', park: 'odd', inWindow: true, inSeason: true, enforced: true });
    // 4 PM: the window is over; park for Wednesday's even date from 2 AM ("After 3 p.m. ... park on the ... side to be in
    // compliance for" the next date, the City's words)
    expect(P.winterNight(new Date('2026-12-15T22:00:00Z'))).toMatchObject({ iso: '2026-12-16', park: 'even', inWindow: false, enforced: true });
    // April 1, 2027 is the last day; April 2 is out of season
    expect(P.winterNight(new Date('2027-04-01T15:00:00Z')).enforced).toBe(true);
    expect(P.winterNight(new Date('2027-04-02T15:00:00Z')).inSeason).toBe(false);
    // 6th Ave SW's west curb (odd numbers, closed on even dates): after 3 PM December 15, it closes 2 AM to 3 PM December 16
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === '30552808'))) });
    const west = P.rowsOf(blocks[0]).find((r) => r.cnnrightleft === 'R');
    const ns = P.core.nextSweep(west, new Date('2026-12-15T22:00:00Z'));
    expect(ns.start.toISOString()).toBe('2026-12-16T08:00:00.000Z');   // 2 AM CST
    expect(ns.end.toISOString()).toBe('2026-12-16T21:00:00.000Z');     // 3 PM CST
    const ws = P.winterSide([west]);
    expect(ws.parity).toBe('odd');
    expect(ws.closed('2026-12-16')).toBe(true);
    expect(ws.closed('2026-12-17')).toBe(false);
    // a holiday changes nothing: Christmas (odd) closes the even side all the same
    const east = P.rowsOf(blocks[0]).find((r) => r.cnnrightleft === 'L');
    expect(P.core.nextSweep(east, new Date('2026-12-24T22:00:00Z')).start.toISOString()).toBe('2026-12-25T08:00:00.000Z');
  });
});
