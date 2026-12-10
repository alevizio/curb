// lib/snow-core.js: the Info-Neige items merged into the kept sides, the stored form round trip, and what a side means at a
// moment. Items shaped by the City's API specification (street-snow-removal-api v1.1, StreetPlanning).
import { describe, it, expect } from 'vitest';
import './snow-core.js';

const S = globalThis.SNOW_CORE;
const item = (streetSideId, state, startsAt = null, endsAt = null, updatedAt = '2026-12-10T15:00:00Z') =>
  ({ streetSideId, state, stateName: 'X', startsAt, endsAt, updatedAt });

describe('sideIdOf: CURB block + side → the City\'s COTE_RUE_ID', () => {
  it('right is 1, left is 2, as the Géobase double writes Droite and Gauche', () => {
    expect(S.sideIdOf('1010001', 'R')).toBe(10100011);
    expect(S.sideIdOf(1010001, 'L')).toBe(10100012);
  });
  it('nothing for a side the page could not place, or a block id that is not the Géobase\'s', () => {
    expect(S.sideIdOf('1010001', 'C')).toBe(null);
    expect(S.sideIdOf('SS-018818', 'R')).toBe(null);
    expect(S.sideIdOf('', 'L')).toBe(null);
  });
});

describe('mergeItems', () => {
  it('keeps each side\'s latest state and window, and the latest updatedAt as the next read\'s start', () => {
    const m = new Map([[10100011, [0, null, null]]]);
    const r = S.mergeItems(m, [
      item(10100011, 2, '2026-12-11T00:00:00Z', '2026-12-11T12:00:00Z', '2026-12-10T16:00:00Z'),
      item(10100012, 5, null, null, '2026-12-10T16:30:00Z'),
    ], '2026-12-10T12:00:00Z');
    expect(r.applied).toBe(2);
    expect(r.since).toBe('2026-12-10T16:30:00.000Z');
    expect(m.get(10100011)).toEqual([2, Date.parse('2026-12-11T00:00:00Z') / 60000, Date.parse('2026-12-11T12:00:00Z') / 60000]);
    expect(m.get(10100012)).toEqual([5, null, null]);
  });
  it('skips an item with an unknown state or no id, and never takes a window that ends before it starts', () => {
    const m = new Map();
    const r = S.mergeItems(m, [item(0, 2), item(10100011, 7), item(10100021, 2, '2026-12-11T12:00:00Z', '2026-12-11T00:00:00Z')], null);
    expect(r.skipped).toBe(2);
    expect(m.get(10100021)).toEqual([2, Date.parse('2026-12-11T12:00:00Z') / 60000, null]);
    expect(r.since).toBe('2026-12-10T15:00:00.000Z');
  });
  it('no items: the start of the next read stays', () => {
    expect(Date.parse(S.mergeItems(new Map(), [], '2026-11-15T05:00:00Z').since)).toBe(Date.parse('2026-11-15T05:00:00Z'));
    expect(S.mergeItems(new Map(), [], null).since).toBe(null);
  });
});

describe('the stored form', () => {
  it('round trips, grouped by state and window, ids as base 36 steps', () => {
    const m = new Map();
    for (let i = 0; i < 500; i++) m.set(10100011 + i * 10 + (i % 2), [i % 3 === 0 ? 2 : 0, i % 3 === 0 ? 29436000 : null, i % 3 === 0 ? 29436720 : null]);
    m.set(99999992, [5, null, null]);
    const g = S.encodeGroups(m);
    expect(g.length).toBe(3);
    expect(S.decodeGroups(g)).toEqual(m);
    expect(JSON.stringify(g).length).toBeLessThan(m.size * 6);
  });
  it('skips a group it can\'t read', () => {
    expect(S.decodeGroups([[42, null, null, '1'], 'x', [2, 1, 2, 'a']]).size).toBe(1);
    expect(S.decodeGroups(null).size).toBe(0);
  });
});

describe('sideStatus', () => {
  const min = (iso) => Date.parse(iso) / 60000, at = (iso) => Date.parse(iso);
  const planned = [2, min('2026-12-11T00:00:00Z'), min('2026-12-11T12:00:00Z')];
  it('a planned window: soon before it, now inside it, past after it', () => {
    expect(S.sideStatus(planned, at('2026-12-10T20:00:00Z')).phase).toBe('soon');
    expect(S.sideStatus(planned, at('2026-12-11T01:00:00Z')).phase).toBe('now');
    expect(S.sideStatus(planned, at('2026-12-11T13:00:00Z')).phase).toBe('past');
  });
  it('loading is now, cleared is done, snow covered is not scheduled yet', () => {
    expect(S.sideStatus([5, null, null], 0).phase).toBe('now');
    expect(S.sideStatus([1, null, null], 0).phase).toBe('done');
    expect(S.sideStatus([0, null, null], 0).phase).toBe('snow');
  });
  it('rescheduled: by its window when it has one (the documentation contradicts its own names), else to be rescheduled', () => {
    expect(S.sideStatus([3, planned[1], planned[2]], at('2026-12-10T20:00:00Z')).phase).toBe('soon');
    expect(S.sideStatus([4, null, null], 0).phase).toBe('replan');
  });
  it('nothing to show for awaiting information and none, or no entry', () => {
    expect(S.sideStatus([9, null, null], 0).phase).toBe(null);
    expect(S.sideStatus([10, null, null], 0).phase).toBe(null);
    expect(S.sideStatus(null, 0)).toBe(null);
  });
});
