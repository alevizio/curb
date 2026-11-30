// Malden's build (scripts/cities/malden.mjs): Schedule A of the Traffic Regulations (real rows, read 2026-11-30), the
// workbook reader, the City page's lists, holidays, and the data it writes.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { parseHours, parseStreet, parseProhibited, fixSameWeek, ruleOf, seasonEnd, maldenHolidays, pageLists, unzip, xlsxSheet, rowKey, MONTHS } from './malden.mjs';

describe('Schedule A rows', () => {
  it('reads the hours', () => {
    expect(parseHours('7:30 A.M.- NOON')).toEqual(['7:30', 12]);
    expect(parseHours('7:30 A.M.-NOON')).toEqual(['7:30', 12]);
    expect(parseHours('5:00-7:30 A.M.')).toEqual([5, '7:30']);
    expect(parseHours('Noon')).toBeNull();
  });
  it('reads the street and its stretches, two in a row, and a missing parenthesis', () => {
    expect(parseStreet('ADAMS STREET (FELLSWAY TO HIGHLAND)')).toMatchObject({ name: 'ADAMS STREET', stretches: [['FELLSWAY', 'HIGHLAND']] });
    expect(parseStreet('SALEM STREET (HOLDEN ST. TO BROADWAY & WESCOTT TO BEACH ST.)').stretches).toEqual([['HOLDEN ST', 'BROADWAY'], ['WESCOTT', 'BEACH ST']]);
    expect(parseStreet('SUMMER STREET (PLEASANT ST.TO MOUNTAIN AVE.').stretches).toEqual([['PLEASANT ST', 'MOUNTAIN AVE']]);
    expect(parseStreet('ACORN STREET')).toMatchObject({ name: 'ACORN STREET', stretches: [] });
    expect(rowKey(parseStreet('MAPLEWOOD STREET (SALEM TO EASTERN AVENUE)'))).toBe(rowKey(parseStreet('Maplewood Street (Salem to Eastern Ave)'.toUpperCase())));
  });
  it('reads the sides, weeks and days', () => {
    expect(parseProhibited('ODD SIDE- 1st Monday of Month; EVEN SIDE- 3rd Monday of Month', '7:30 A.M.- NOON')).toEqual([
      { side: 'odd', dow: 1, weeks: 1, hours: ['7:30', 12] }, { side: 'even', dow: 1, weeks: 4, hours: ['7:30', 12] }]);
    expect(parseProhibited('ODD SIDE - 2nd Firday of Month; EVEN SIDE - 4th Friday of Month', '7:30 A.M.-NOON').map((r) => [r.dow, r.weeks])).toEqual([[5, 2], [5, 8]]);
    expect(parseProhibited('BOTH SIDES - Monday-Friday - Every week of Month', '5:00-7:30 A.M.')).toHaveLength(5);
    expect(parseProhibited('BOTH SIDES - Monday-Friday - Every week of Month', '5:00-7:30 A.M.')[0]).toEqual({ side: 'both', dow: 1, weeks: 31, hours: [5, '7:30'], daily: true });
    expect(parseProhibited('ODDSIDE - Wednesday - Every Week of the Month', '5:00-7:30 A.M.')).toEqual([{ side: 'odd', dow: 3, weeks: 31, hours: [5, '7:30'] }]);
    expect(parseProhibited('EVEN SIDE - 3rd Friday 7:30A.M.-Noon', '7:30 A.M.- NOON')).toEqual([{ side: 'even', dow: 5, weeks: 4, hours: ['7:30', 12] }]);
    expect(parseProhibited('Thursday - Every Week of the Month', '5:00-7:30 A.M.')).toEqual([{ side: 'both', dow: 4, weeks: 31, hours: [5, '7:30'] }]);
    expect(parseProhibited('Twice a month', '7:30 A.M.- NOON')).toBeNull();
  });
  it('moves the even side two weeks after the odd side when a row puts both on the same week (the 2nd and 4th Friday route)', () => {
    const rules = parseProhibited('ODD SIDE - 2nd Friday of Month; EVEN SIDE - 2nd Friday of Month', '7:30 A.M.-NOON');
    expect(fixSameWeek(rules)).toBe('even side moved to the 4th Fri');
    expect(rules.map((r) => [r.side, r.weeks])).toEqual([['odd', 2], ['even', 8]]);
    expect(fixSameWeek(parseProhibited('ODD SIDE- 1st Monday of Month; EVEN SIDE- 3rd Monday of Month', '7:30 A.M.- NOON'))).toBeNull();
  });
  it('rules: May to October, the daily commercial sweeps towable, and November 1 as a listed date', () => {
    expect(MONTHS).toBe(1008);
    expect(ruleOf({ dow: 1, weeks: 1, hours: ['7:30', 12] })).toEqual([1, '7:30', 12, 1, 1008, 0]);
    expect(ruleOf({ dow: 2, weeks: 31, hours: [5, '7:30'], daily: true })).toEqual([2, 5, '7:30', 31, 1008, 2]);
    expect(seasonEnd([1, '7:30', 12, 1, 1008, 0])).toEqual([-1, '7:30', 12, 0, 0, 0, ['2027-11-01']]);   // Monday, Nov 1 2027
    expect(seasonEnd([1, '7:30', 12, 4, 1008, 0])).toBeNull();
    expect(seasonEnd([0, 5, '7:30', 31, 1008, 0])).toEqual([-1, 5, '7:30', 0, 0, 0, ['2026-11-01']]);     // Sunday, Nov 1 2026
  });
  it("holidays: the Traffic Regulations' list, 2026 and 2027", () => {
    const h = maldenHolidays();
    expect(h['2026-05-25']).toBe('Memorial Day');
    expect(h['2026-10-12']).toBe('Columbus Day');
    expect(h['2026-09-07']).toBe('Labor Day');
    expect(h['2027-11-25']).toBe('Thanksgiving');
    expect(h['2026-06-19']).toBeUndefined();          // Juneteenth is not on the list (the reminder tool sweeps that day)
    expect(Object.keys(h)).toHaveLength(22);
  });
});

describe("the City's page", () => {
  it('reads the street lists of the monthly groups', () => {
    const html = `<td headers="x" data-th="2nd &amp; 4th Friday Sweeping"><strong>Odd side of streets listed swept on 2nd Friday of month</strong><div>Sweeping occurs between 7:30 a.m. and Noon</div></td>
      <td headers="x" data-th="2nd &amp; 4th Friday Sweeping">Bayrd Street
<div>Como Street
</div><div>Lake Street</div></td><td data-th="Weekly Sweeping for Commercial Areas">Beach Street Odd Side</td>`;
    expect(pageLists(html)).toEqual([{ head: '2nd & 4th Friday Sweeping', odd: 2, even: 4, dow: 5, streets: ['Bayrd Street', 'Como Street', 'Lake Street'] }]);
  });
});

// A stored (uncompressed) zip, enough for the reader.
function makeZip(files) {
  const parts = [], central = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text), n = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(0, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(0, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, n, data); central.push(ch, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
describe('the workbook reader', () => {
  it('reads a sheet by its tab name, shared and inline strings', () => {
    const zip = makeZip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="B" sheetId="2" r:id="rId2"/><sheet name="A- Street Sweeping" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>STREET</t></si><si><r><t>ACORN </t></r><r><t>STREET</t></r></si></sst>',
      'xl/worksheets/sheet1.xml': '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2" t="inlineStr"><is><t>7:30 A.M.- NOON</t></is></c></row><row r="3"/></sheetData>',
    });
    expect(Object.keys(unzip(zip))).toHaveLength(4);
    expect(xlsxSheet(zip, 'A- Street Sweeping')).toEqual([['STREET'], ['ACORN STREET', '', '7:30 A.M.- NOON']]);
    expect(() => xlsxSheet(zip, 'Z')).toThrow(/no sheet/);
  });
});

// The data the build wrote, when it is there.
const SEG = fileURLToPath(new URL('../../data/malden/segments.json', import.meta.url));
describe.skipIf(!fs.existsSync(SEG))('data/malden/segments.json', () => {
  const data = fs.existsSync(SEG) ? JSON.parse(fs.readFileSync(SEG, 'utf8')) : { b: [] };
  it("has the spec's shape", () => {
    expect(data.b.length).toBeGreaterThan(1500);
    const hour = (v) => (Number.isInteger(v) && v >= 0 && v <= 24) || /^\d{1,2}:\d\d$/.test(v);
    for (const b of data.b) {
      expect(!!(typeof b.c === 'string' && b.c && b.s && b.l && b.g.length >= 2 && b.d.length)).toBe(true);
      for (const [side, label, rules] of b.d) {
        expect(['L', 'R']).toContain(side);
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        for (const [dow, from, to, weeks, months, flags, dates] of rules) {
          if (dow === -1) expect(Array.isArray(dates) && dates.every((d) => /^\d{4}-11-01$/.test(d))).toBe(true);
          else expect(dow >= 1 && dow <= 6 && hour(from) && hour(to) && [1, 2, 4, 8, 31].includes(weeks) && months === 1008 && [0, 2].includes(flags)).toBe(true);
        }
      }
    }
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  const sideOf = (b, cls) => b.d.find((x) => x[0] === (cls === 'odd' ? b.o : b.o === 'L' ? 'R' : 'L'))[2].filter((r) => r[0] !== -1);
  it('Como St: odd side the 2nd Friday, even side the 4th (Schedule A says 2nd; the page, map and reminder tool say 4th)', () => {
    const b = data.b.find((x) => x.s === 'Como St' && x.o);
    expect(sideOf(b, 'odd')).toEqual([[5, '7:30', 12, 2, 1008, 0]]);
    expect(sideOf(b, 'even')).toEqual([[5, '7:30', 12, 8, 1008, 0]]);
  });
  it('Devir St: the Medford line to Highland Ave on its Monday route, Highland Ave to its end on the Tuesday one', () => {
    const blocks = data.b.filter((x) => x.s === 'Devir St');
    expect(blocks.filter((b) => b.d.every(([, , r]) => r.every((x) => x[0] === 1 || x[0] === -1)))).toHaveLength(2);
    const east = blocks.find((b) => /Pearl St/.test(b.l));
    expect(sideOf(east, 'odd')).toEqual([[2, '7:30', 12, 2, 1008, 0]]);
    expect(sideOf(east, 'even')).toEqual([[2, '7:30', 12, 8, 1008, 0]]);
  });
  it('Salem St from Main St to Holden St: both sides Monday to Friday, 5 to 7:30 AM, towable', () => {
    const b = data.b.find((x) => x.s === 'Salem St' && x.l === 'Sprague St - Holden St');
    for (const [, , rules] of b.d) expect(rules.filter((r) => r[0] !== -1).map((r) => r[0])).toEqual([1, 2, 3, 4, 5]);
    expect(b.d[0][2].filter((r) => r[0] !== -1).every((r) => r[1] === 5 && r[2] === '7:30' && r[5] === 2)).toBe(true);
  });
});
