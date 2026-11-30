// Everett's build (scripts/cities/everett.mjs): the City's sweeping sheet (its real first rows, read through the CSV
// export 2026-11-30), the ordinance's rules, and the data it writes.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { parseCsv, parseSheet, entryRules, mainRules, MONTHS, HOURS, MAIN_STREETS, ALIAS, CROSS } from './everett.mjs';
import { streetKey } from './revere.mjs';

const SHEET = `"odd side of the street: 1st and 3rd week of the month
even side of the street : 2nd and 4th week of the month",,,,
MONDAY STREET CLEANING,TUESDAY STREET CLEANING,WEDNESDAY STREET CLEANING,THURSDAY STREET CLEANING,FRIDAY STREET CLEANING
,,,,
ARGYLE ST,ALFRED ST,ABBOTT AVE,ALBERT PK,ANDREW ST
CHESTNUT ST (FERRY ST TO FOSTER),BALDWIN AVE (VALLEY TO MAIN),BELLVIEW AVE,,
`;

describe('the sheet', () => {
  it('reads CSV with a quoted cell over two lines', () => {
    const rows = parseCsv(SHEET);
    expect(rows[0][0]).toMatch(/^odd side .*\neven side/);
    expect(rows[3]).toEqual(['ARGYLE ST', 'ALFRED ST', 'ABBOTT AVE', 'ALBERT PK', 'ANDREW ST']);
    expect(parseCsv('a,"b ""c""",d\n')).toEqual([['a', 'b "c"', 'd']]);
  });
  it('reads each street with its weekday and stretch', () => {
    const e = parseSheet(SHEET);
    expect(e).toHaveLength(8);
    expect(e[0]).toMatchObject({ name: 'ARGYLE ST', dow: 1, stretch: null });
    expect(e.find((x) => x.name === 'CHESTNUT ST')).toMatchObject({ dow: 1, stretch: ['FERRY ST', 'FOSTER'] });
    expect(e.find((x) => x.name === 'BALDWIN AVE')).toMatchObject({ dow: 2, stretch: ['VALLEY', 'MAIN'] });
    expect(e.find((x) => x.name === 'BELLVIEW AVE').dow).toBe(3);
  });
  it('fails when the sheet changes its rule line or its columns', () => {
    expect(() => parseSheet(SHEET.replace('1st and 3rd', '1st and 2nd'))).toThrow(/rule line/);
    expect(() => parseSheet(SHEET.replace('FRIDAY STREET CLEANING', 'NOTES'))).toThrow(/day columns/);
  });
  it("spells the sheet's names as MassGIS does", () => {
    expect(streetKey('ALBERT PK', ALIAS)).toBe('ALBERT PARK');
    expect(streetKey('SPAULDING ST', ALIAS)).toBe('SPALDING ST');
    expect(streetKey('RT 16', CROSS)).toBe('ROUTE 16');
  });
});

describe('the rules', () => {
  it('odd side 1st and 3rd, even side 2nd and 4th, 8 AM to noon, April to November, towed', () => {
    expect(Object.fromEntries(entryRules(4))).toEqual({ odd: [4, 8, 12, 5, 2040, 2], even: [4, 8, 12, 10, 2040, 2] });
    expect(MONTHS).toBe(2040);
    expect(HOURS).toEqual([8, 12]);
  });
  it('main streets: 4 to 7 AM every day (the ordinance names no days)', () => {
    expect(mainRules()).toHaveLength(7);
    expect(mainRules()[0]).toEqual([0, 4, 7, 31, 2040, 2]);
    expect(MAIN_STREETS.map((x) => x[0])).toEqual(['BROADWAY', 'MAIN ST', 'ELM ST', 'FERRY ST', 'CHELSEA ST', 'SCHOOL ST', 'NORWOOD ST']);
  });
});

// The data the build wrote, when it is there.
const SEG = fileURLToPath(new URL('../../data/everett/segments.json', import.meta.url));
describe.skipIf(!fs.existsSync(SEG))('data/everett/segments.json', () => {
  const data = fs.existsSync(SEG) ? JSON.parse(fs.readFileSync(SEG, 'utf8')) : { b: [] };
  it("has the spec's shape", () => {
    expect(data.b.length).toBeGreaterThan(800);
    for (const b of data.b) {
      expect(!!(typeof b.c === 'string' && b.c && b.s && b.l && b.g.length >= 2 && b.d.length)).toBe(true);
      for (const [side, label, rules] of b.d) {
        expect(['L', 'R']).toContain(side);
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        for (const [dow, from, to, weeks, months, flags] of rules) {
          expect(months === 2040 && flags === 2).toBe(true);
          expect((weeks === 31 && from === 4 && to === 7) || ([5, 10, 15].includes(weeks) && from === 8 && to === 12 && dow >= 1 && dow <= 5)).toBe(true);
        }
      }
    }
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  const sideOf = (b, cls) => b.d.find((x) => x[0] === (cls === 'odd' ? b.o : b.o === 'L' ? 'R' : 'L'))[2];
  it('Argyle St (Monday): odd side the 1st and 3rd Monday, even side the 2nd and 4th', () => {
    const b = data.b.find((x) => x.s === 'Argyle St' && x.o);
    expect(sideOf(b, 'odd')).toEqual([[1, 8, 12, 5, 2040, 2]]);
    expect(sideOf(b, 'even')).toEqual([[1, 8, 12, 10, 2040, 2]]);
  });
  it('Broadway: both sides 4 to 7 AM, every day', () => {
    for (const b of data.b.filter((x) => x.s === 'Broadway')) for (const [, , rules] of b.d) expect(rules.filter((r) => r[1] === 4).map((r) => r[0])).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
