// Santa Ana's data build (scripts/cities/santa-ana.mjs): the routes and their hours, the one-side notes, the placement of
// the sweeping segments on the City's centerlines (real rows of PWA_SweepTrash and PWA_ROWCenterlines, 2026-11-30), names
// and the holidays.
import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { parseRoute, namedSide, sideFacing, streetName, ranges, segmentKey, xy, WINDOWS, HOLIDAYS, HOLIDAYS_2026 } from './santa-ana.mjs';
import { matchCurbs, compass } from './santa-monica.mjs';

const ROOT = new URL('../../', import.meta.url);
const rule = (dow, from, to) => [dow, from, to, 31, 0, 0];

// Real rows. W 3rd St between N Shelton St and N Baker St (ROW Centerlines OBJECTID 4020) and its sweeping segment
// (OBJECTID 2121, MSLINK 19159, "PT": Tuesday afternoon), drawn the other way.
const THIRD = { id: 4020, coords: [[-117.881022, 33.747087], [-117.882791, 33.747081]],
  props: { ST_DIR_PREFIX: 'W', ST_NAME: '3RD', ST_SUFFIX: 'ST', FROMLEFT: 1100, TOLEFT: 1198, FROMRIGHT: 1101, TORIGHT: 1199 } };
const THIRD_SWEEP = { id: 2121, coords: [[[-117.882791, 33.747081], [-117.881022, 33.747087]]], rules: [rule(2, '11:30', '15:30')], label: '2121' };
// E Santa Clara Ave between N Grand Ave and N Old Grand St (OBJECTID 1555): the south side Monday morning, the north side
// Monday afternoon, one line each ("SOUTH SIDE OF SANTA CLARA ONLY", "NORTH SIDE OF SANTA CLARA ONLY").
const SANTA_CLARA = [[-117.851522, 33.767197], [-117.850177, 33.767193]];

describe('parseRoute: weekday and morning or afternoon route', () => {
  it('reads the routes with the hours of the City\'s street sweeping map', () => {
    expect(WINDOWS).toEqual({ A: [8, 12], P: ['11:30', '15:30'] });
    expect(parseRoute('A', 'M').rule).toEqual(rule(1, 8, 12));
    expect(parseRoute('P', 'T').rule).toEqual(rule(2, '11:30', '15:30'));
    expect(parseRoute('A', 'H').rule).toEqual(rule(4, 8, 12));   // H is Thursday
    expect(parseRoute('P', 'F').rule).toEqual(rule(5, '11:30', '15:30'));
  });
  it('says why a row cannot be read', () => {
    expect(parseRoute('X', 'M').why).toMatch(/route/);
    expect(parseRoute('A', 'S').why).toMatch(/day/);
  });
});

describe('one side only', () => {
  it('reads SS_LS and the notes, and flags a note that names the other side', () => {
    expect(namedSide(null, null, null)).toEqual({ side: null, conflict: false });
    expect(namedSide('S', 'SOUTH SIDE OF SANTA CLARA ONLY', null)).toEqual({ side: 'S', conflict: false });
    expect(namedSide(null, 'WEST SIDE ONLY', null)).toEqual({ side: 'W', conflict: false });
    expect(namedSide('W', null, 'ARTERIAL - EAST SIDE FRIDAY').conflict).toBe(true);
  });
  it('finds the side of the line facing that way: Santa Clara Ave runs east, north is its left', () => {
    expect(sideFacing(SANTA_CLARA, 'N')).toBe('L');
    expect(sideFacing(SANTA_CLARA, 'S')).toBe('R');
    expect(sideFacing(SANTA_CLARA, 'E')).toBe(null);   // a street running east has no east side
  });
});

describe('placement: the segments lie on the centerlines', () => {
  it('lays W 3rd St\'s segment on its centerline, along its whole length', () => {
    const m = matchCurbs([THIRD_SWEEP], [THIRD], { maxD: 8, project: xy });
    expect(m.placed / m.sampled).toBeGreaterThan(0.95);
    expect([...m.sides.keys()].every((k) => k.startsWith('4020|'))).toBe(true);
    expect(compass(THIRD.coords, 'L', xy)).toBe('South');
  });
  it('treats a segment drawn twice, in either direction, as the same segment', () => {
    expect(segmentKey(SANTA_CLARA)).toBe(segmentKey([...SANTA_CLARA].reverse()));
  });
});

describe('names and numbers', () => {
  it('writes the centerline names for people', () => {
    expect(streetName(THIRD.props)).toBe('W 3rd St');
    expect(streetName({ ST_DIR_PREFIX: 'E', ST_NAME: 'SANTA CLARA', ST_SUFFIX: 'AV' })).toBe('E Santa Clara Ave');
    expect(streetName({ ST_DIR_PREFIX: '-90', ST_NAME: 'WEST ORANGE', ST_SUFFIX: 'RD' })).toBe('West Orange Rd');
    expect(streetName({ ST_DIR_PREFIX: ' ', ST_NAME: '*****', ST_SUFFIX: ' ' })).toBe('');
  });
  it('reads W 3rd St\'s numbers, 1100 to 1199, odd on the right', () => {
    expect(ranges(THIRD.props)).toEqual({ n: [1100, 1199], odd: 'R' });
  });
});

describe('holidays: santa-ana.gov/holiday-street-sweeping-schedule', () => {
  it('lists the City\'s 2026 dates, Christmas Eve and the Friday after Thanksgiving among them, and no Juneteenth', () => {
    expect(Object.keys(HOLIDAYS_2026).length).toBe(12);
    expect(HOLIDAYS['2026-12-24']).toBe('Christmas Eve');
    expect(HOLIDAYS['2026-11-27']).toBe('Friday after Thanksgiving Day');
    expect(HOLIDAYS['2026-07-03']).toBe('Independence Day (observed)');
    expect(HOLIDAYS['2026-06-19']).toBeUndefined();
  });
  it('derives 2027 by the FAQ\'s rule: a Saturday holiday on the Friday before, a Sunday one on the Monday after', () => {
    expect(HOLIDAYS['2027-07-05']).toBe('Independence Day (observed)');
    expect(HOLIDAYS['2027-12-24']).toBe('Christmas Day (observed)');
    expect(HOLIDAYS['2027-12-31']).toBe("New Year's Day (observed)");
  });
});

describe('the built data, read by lib/city.js', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`data/santa-ana/${f}`, ROOT), 'utf8'));
  it('sweeps W 3rd St on Tuesday afternoon, 11:30 AM to 3:30 PM, both sides', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-07T20:00:00Z'));   // Monday noon in Santa Ana
    const city = globalThis.makeCity(read('city.json'));
    const third = read('segments.json').b.find((b) => b.c === '4020');
    expect(third.s).toBe('W 3rd St');
    expect(third.d.map(([lr]) => lr)).toEqual(['L', 'R']);
    const next = city.core.nextSweep(city.rowsOf(third)[0]);
    expect([next.mo, next.da]).toEqual([12, 8]);
    expect(city.rowsOf(third)[0].fromhour).toBe('11:30');
  });
  it('splits E Santa Clara Ave: north side Monday afternoon, south side Monday morning', () => {
    const sc = read('segments.json').b.find((b) => b.c === '1555');
    expect(sc.d).toEqual([['L', 'North', [rule(1, '11:30', '15:30')]], ['R', 'South', [rule(1, 8, 12)]]]);
  });
});
