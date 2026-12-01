// The ticket history build: the address join, the reason families, the block records, and the promises data/tickets.json keeps.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { nameKey, parseLocation, segmentIndex, makeKeyer, sideOf, familyOf, FAMILY, EXCLUDE, CODES, newBlock, addTickets, entryOf,
  windowFor, leftNames, streetWords } from './build-block-tickets.mjs';
import '../lib/tickets.js';
const { REASONS, GRID_MIN } = globalThis.curbTickets;

// A corner of the Mission: Utah St (two blocks, odd numbers on its left, even on its right) meets 23rd St, and 23rd Ave far away.
const LON = -122.405, LAT = 37.754;
const seg = (cnn, street, st_type, lf, rt, coords) => ({ cnn, street, st_type, lf_fadd: lf[0], lf_toadd: lf[1], rt_fadd: rt[0], rt_toadd: rt[1],
  line: { type: 'LineString', coordinates: coords } });
const SEGS = [
  seg('1', 'UTAH', 'ST', ['2901.0', '2999.0'], ['2900.0', '2998.0'], [[LON, LAT - 0.002], [LON, LAT]]),
  seg('3', 'UTAH', 'ST', ['3001.0', '3099.0'], ['3000.0', '3098.0'], [[LON, LAT], [LON, LAT + 0.002]]),
  seg('2', '23RD', 'ST', ['2701.0', '2799.0'], ['2700.0', '2798.0'], [[LON - 0.002, LAT], [LON + 0.002, LAT]]),
  seg('4', '23RD', 'AVE', ['1.0', '99.0'], ['0.0', '98.0'], [[-122.48, 37.78], [-122.48, 37.782]]),
  seg('5', 'OFARRELL', 'ST', ['1.0', '99.0'], ['0.0', '98.0'], [[-122.41, 37.786], [-122.408, 37.786]]),
];

describe('nameKey and parseLocation', () => {
  it('spells a street one way on both sides of the join', () => {
    expect(nameKey('03RD')).toBe(nameKey('3RD'));
    expect(nameKey("O'FARRELL")).toBe('OFARRELL');
    expect(nameKey('THE EMBARCADERO')).toBe('EMBARCADERO');
    expect(nameKey('ST CHARLES')).toBe(nameKey('SAINT CHARLES'));
  });

  it('reads "NUMBER STREET [TYPE]" and leaves corners, landmarks and lettered numbers unkeyed', () => {
    expect(parseLocation('597 UTAH ST')).toEqual({ num: 597, name: 'UTAH', type: 'ST', alt: '' });
    expect(parseLocation('2001 24TH AVENUE')).toMatchObject({ num: 2001, name: '24TH', type: 'AVE' });
    expect(parseLocation('1 EMBARCADERO NORTH')).toMatchObject({ name: 'EMBARCADERONORTH', alt: 'EMBARCADERO' });
    expect(parseLocation('389 BUENA VISTA AVE  EAST')).toMatchObject({ name: 'BUENAVISTA', type: 'AVE' });
    for (const l of ['MISSION ST & 24TH ST', 'METRO VAN NESS STATION', '801V HOWARD ST', 'ACROSS FROM 1260 BROADWAY', '', null]) expect(parseLocation(l), l).toBeNull();
  });
});

describe('the address join', () => {
  const keyOf = makeKeyer(segmentIndex(SEGS));

  it("keys a corner address to its own street's block, not the cross street that is nearer", () => {
    // 1.8 m from Utah St, 1.1 m from 23rd St: the plain nearest segment would say 23rd St
    expect(keyOf('2998 UTAH ST', String(LAT - 0.00001), String(LON - 0.00002))).toEqual({ cnn: '1', side: 1, how: 'B' });
  });

  it('falls back to the one block whose address range holds the number when there is no point', () => {
    expect(keyOf('3051 UTAH ST', '', '')).toEqual({ cnn: '3', side: 0, how: 'C' });
    expect(keyOf('5000 UTAH ST', '', '')).toBeNull();
  });

  it('keeps 23rd St and 23rd Ave apart, and matches the apostrophe-free centerline name', () => {
    expect(keyOf('50 23RD AVE', '', '')).toMatchObject({ cnn: '4' });
    expect(keyOf("51 O'FARRELL ST", '', '')).toMatchObject({ cnn: '5', side: 0 });
  });

  it('leaves corners unkeyed: a corner point touches four blocks', () => {
    expect(keyOf('UTAH ST & 23RD ST', String(LAT), String(LON))).toBeNull();
  });

  it('reads the side from the house number parity, in the frame of cnnrightleft', () => {
    const s = segmentIndex(SEGS).byCnn.get('1');
    expect(sideOf(s, 2951)).toBe(0);
    expect(sideOf(s, 2950)).toBe(1);
    expect(sideOf({ lf: null, rt: null }, 10)).toBe(-1);
  });
});

describe('reason families', () => {
  it('groups the feed descriptions into the dozen plain reasons the page words', () => {
    expect(familyOf('STR CLEAN')).toBe('s');
    expect(familyOf('RES/OT')).toBe('p');
    expect(familyOf('MTR OUT DT')).toBe('m');
    expect(familyOf('PRK GRADE')).toBe('g');
    expect(familyOf('OVR 18 " C')).toBe('o');
    for (const c of Object.keys(FAMILY)) expect(REASONS[c], c).toBeTruthy();
    expect(CODES).toContain('o');
  });

  it('never files a Muni fare, garage, voided or Marina Green lot ticket as a curb reason', () => {
    const mapped = Object.values(FAMILY).flat();
    for (const v of EXCLUDE) expect(mapped, v).not.toContain(v);
    expect(EXCLUDE).toEqual(expect.arrayContaining(['FAIL DISPL', 'FACIL CRG', 'NO VIOL', 'MAR GRN PK']));
  });
});

describe('block records', () => {
  it('keeps the top three reasons, the sides with the left one named, and the hour grid only from GRID_MIN on', () => {
    const b = newBlock();
    addTickets(b, 'p', 0, 2, 6, 30); addTickets(b, 's', 1, 2, 6, 15); addTickets(b, 'r', -1, 3, 9, 4); addTickets(b, 'm', 1, 5, 23, 2);
    expect(entryOf(b, 'E')).toEqual([51, ['p', 30, 's', 15, 'r', 4], [30, 17, 'E']]);
    addTickets(b, 'm', 0, 0, 0, 1);
    const e = entryOf(b);
    expect(e[0]).toBe(GRID_MIN);
    expect(e[3]).toEqual([0, 1, 2 * 24 + 6, 45, 3 * 24 + 9, 4, 5 * 24 + 23, 2]);
  });

  it('names the left side from the sweeping rows, or opposite the right one', () => {
    const n = leftNames([{ cnn: '1', cnnrightleft: 'L', blockside: 'East' }, { cnn: '1', cnnrightleft: 'R', blockside: 'West' },
      { cnn: '2', cnnrightleft: 'R', blockside: 'NorthWest' }, { cnn: '3', cnnrightleft: 'L' }]);
    expect(Object.fromEntries(n)).toEqual({ 1: 'E', 2: 'SE' });
  });

  it('cleans centerline names for the /n/ list', () => {
    expect(streetWords('03RD ST')).toBe('3rd St');
    expect(streetWords("O'FARRELL ST")).toBe("O'Farrell St");
    for (const s of ['MID BLOCK', 'Mid:Block', 'END: EAST', 'START: 01-99 BLOCK', '']) expect(streetWords(s), s).toBe('');
  });
});

describe('the window', () => {
  it('is the last 12 full months the feed has, a week of lag allowed', () => {
    const w = windowFor(new Date('2026-12-01T09:17:00Z'));
    expect([w.since, w.until, w.months.length]).toEqual(['2025-11-01', '2026-11-01', 12]);
    expect(windowFor(new Date('2026-12-10T00:00:00Z')).until).toBe('2026-12-01');
    expect(windowFor(new Date('2027-01-03T00:00:00Z'))).toMatchObject({ since: '2025-12-01', until: '2026-12-01' });
  });
});

describe('data/tickets.json', () => {
  const T = JSON.parse(readFileSync(new URL('../data/tickets.json', import.meta.url), 'utf8'));
  const S = JSON.parse(readFileSync(new URL('../data/schedules.json', import.meta.url), 'utf8'));
  const SIDES = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW']);

  it('is fresh: the monthly refresh rebuilds it, so it is never more than ~3 months old', () => {
    const age = (Date.now() - Date.parse(T._meta.generated)) / 864e5;
    expect(age).toBeLessThan(100);
    const months = (Date.parse(T._meta.until) - Date.parse(T._meta.since)) / 864e5;
    expect(months).toBeGreaterThanOrEqual(365);
    expect(months).toBeLessThanOrEqual(366);
  });

  it('holds every block record in the shape the sheet, /b/ and /n/ read', () => {
    const bad = [];
    for (const [cnn, e] of Object.entries(T.b)) {
      const [n, r, s, g] = e, rn = r.filter((_, i) => i % 2);
      const ok = Number.isInteger(n) && n > 0 && r.length >= 2 && r.length <= 6 && r.every((x, i) => (i % 2 ? Number.isInteger(x) && x > 0 : REASONS[x]))
        && rn.every((x, i) => !i || x <= rn[i - 1]) && rn.reduce((a, x) => a + x, 0) <= n
        && s[0] + s[1] <= n && (s.length === 2 || SIDES.has(s[2]))
        && (n >= GRID_MIN ? Array.isArray(g) && g.filter((_, i) => i % 2).reduce((a, x) => a + x, 0) === n
          && g.every((x, i) => (i % 2 ? x > 0 : x >= 0 && x < 168 && (i < 2 || x > g[i - 2]))) : g === undefined);
      if (!ok) bad.push(cnn);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it("keys only CURB's swept blocks in b, and names unswept ones in u", () => {
    const keys = Object.keys(T.b), known = keys.filter((c) => S.b[c]).length;
    expect(known / keys.length).toBeGreaterThan(0.99);
    for (const [cnn, u] of Object.entries(T.u)) {
      expect(T.b[cnn], cnn).toBeUndefined();
      expect(u[0] > 0 && REASONS[u[1][0]] && typeof u[2] === 'string' && u[2] && typeof u[5] === 'string' && u[5], cnn).toBeTruthy();
    }
  });

  it('keys most tickets, and its sides agree with the posted sweeping', () => {
    expect(T._meta.keyed_pct).toBeGreaterThan(85);
    expect(T._meta.side_check.parity_pct).toBeGreaterThan(90);
  });
});
