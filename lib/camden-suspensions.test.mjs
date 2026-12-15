// lib/camden-suspensions.js: Camden's parking bay suspensions on a street's card (the place of SF's temporary no-parking line),
// read from the Council's live data (av3b-8trg). Rows below are real ones (15 December 2026), moved onto a test street.
import { describe, it, expect, beforeAll } from 'vitest';
import './sweep-core.js';

let S;
beforeAll(async () => {
  // the city page's time names, in London (lib/city.js useCity does this on Camden's page)
  const core = globalThis.makeTimeCore({ tz: 'Europe/London', crossMidnight: true });
  Object.assign(globalThis, { sfParts: core.parts, sfWallToInstant: core.wallToInstant });
  await import('./camden-suspensions.js');
  S = globalThis;
});

// a street running east along 51.54 N, its north side on the left
const block = { c: 'o1-2', s: 'Church Row', g: [[-0.17, 51.54], [-0.1686, 51.54]], d: [['L', 'North side', []], ['R', 'South side', []]] };
const pt = (x, y) => ({ type: 'Point', coordinates: [-0.17 + x / 69280, 51.54 + y / 111250] });
const row = (o) => ({ suspension_reference: '190919544', suspension_type: 'Paid-For', suspension_reason: 'Building Works', suspension_status: 'Suspended',
  suspension_start_date: '2026-12-15T00:00:00.000', suspension_end_date: '2027-01-22T23:59:00.000', location_description: 'Opposite 13, two spaces closest to 12A',
  road_name: 'Church Row', location_point: pt(40, 5), ...o });
const at = (iso) => new Date(iso);

describe('a street\'s suspensions from the data', () => {
  it('one entry per suspension and side, its spaces counted, on the side of the line its spaces lie', () => {
    const ps = S.suspensionParse.fromRows([row(), row({ location_point: pt(46, 5) }), row({ suspension_reference: '9', location_point: pt(60, -5) })], block, 'Mon, 14 Dec 2026 06:59:32 GMT');
    expect(ps).toHaveLength(2);
    expect(ps[0]).toMatchObject({ id: '190919544', side: 'North side', spaces: 2, kind: 'hours', reason: 'Building Works' });
    expect(ps[1].side).toBe('South side');
  });
  it('leaves out spaces on another road, far from the line or past its ends, and "Waiting for review" as a place', () => {
    expect(S.suspensionParse.fromRows([row({ road_name: 'Heath Street' }), row({ location_point: pt(40, 30) }), row({ location_point: pt(-20, 4) })], block)).toEqual([]);
    expect(S.suspensionParse.fromRows([row({ location_description: 'Waiting for review' })], block)[0].desc).toBe('');
  });
  it('long works with no live suspension read soft', () => {
    expect(S.suspensionParse.fromRows([row({ location_description: 'Suspension not live, spaces unavailable' })], block)[0].kind).toBe('soft');
  });
});

describe('the line', () => {
  const one = (o, now) => { const ps = S.suspensionParse.fromRows([row(o)], block); const pick = S.towPick(ps, 'North side', now); return pick && S.towLine(pick.main.p, now); };
  it('on now: "now until" its last day, or its hour when it ends today', () => {
    expect(one({}, at('2026-12-15T09:00:00Z'))).toBe('Bay suspended · now until Fri 22 Jan · north side');
    expect(one({ suspension_start_date: '2026-12-15T08:30:00.000', suspension_end_date: '2026-12-15T18:30:00.000' }, at('2026-12-15T10:00:00Z')))
      .toBe('Bay suspended · now until 6.30pm · north side');
  });
  it('within 3 days: the day and the hours, British style', () => {
    expect(one({ suspension_start_date: '2026-12-17T08:30:00.000', suspension_end_date: '2026-12-17T18:30:00.000' }, at('2026-12-15T10:00:00Z')))
      .toBe('Bay suspended · Thu 17 Dec, 8.30am to 6.30pm · north side');
    expect(one({ suspension_start_date: '2026-12-16T00:00:00.000', suspension_end_date: '2026-12-16T23:59:00.000' }, at('2026-12-15T10:00:00Z')))
      .toBe('Bay suspended · Tomorrow, all day · north side');
  });
  it('nothing more than 3 days ahead, nothing once over', () => {
    expect(one({ suspension_start_date: '2026-12-19T08:30:00.000', suspension_end_date: '2026-12-19T18:30:00.000' }, at('2026-12-15T10:00:00Z'))).toBe(null);
    expect(one({ suspension_start_date: '2026-12-14T08:30:00.000', suspension_end_date: '2026-12-14T18:30:00.000' }, at('2026-12-15T10:00:00Z'))).toBe(null);
  });
  it('this side first; a suspension on both sides says so', () => {
    const ps = S.suspensionParse.fromRows([row({ suspension_reference: '1', location_point: pt(40, -5) }), row({ suspension_reference: '2' }),
      row({ suspension_reference: '1', location_point: pt(50, 5) })], block);
    const pick = S.towPick(ps, 'South side', at('2026-12-15T10:00:00Z'));
    expect(pick.main.p.id).toBe('1');
    expect(S.towLine(pick.main.p, at('2026-12-15T10:00:00Z'))).toMatch(/both sides$/);
    expect(pick.more).toHaveLength(1);
  });
  it('soft: the spaces out of use until the end, and why', () => {
    expect(one({ location_description: 'Suspension not live, spaces unavailable', suspension_reason: 'Temporary traffic restriction', suspension_start_date: '2024-08-31T00:00:00.000',
      suspension_end_date: '2028-02-16T23:59:00.000' }, at('2026-12-15T10:00:00Z'))).toBe('Bays out of use here until 16 Feb 2028 · temporary traffic restriction');
  });
});

describe('the details and the source', () => {
  it('why, when, where, the bays in the signs\' words, the side, the reference; the Council\'s licence and update', () => {
    const p = S.suspensionParse.fromRows([row(), row({ location_point: pt(46, 5) })], block, 'Mon, 14 Dec 2026 06:59:32 GMT')[0];
    expect(S.towDetail(p)).toEqual([['Why', 'Building Works'], ['When', 'Tue 15 Dec to Fri 22 Jan, all day'], ['Where', 'Opposite 13, two spaces closest to 12A'],
      ['Bays', 'Pay and display, 2 spaces'], ['Side', 'north side'], ['Ref', '190919544']]);
    expect(S.towSource(p, p.updated)).toEqual({ text: 'Source: Camden Council, Parking Suspensions (Open Government Licence v3.0), updated 14 Dec.',
      href: 'https://opendata.camden.gov.uk/d/av3b-8trg' });
  });
  it('asks the Council\'s data for the street\'s box and the next 4 days only', () => {
    const q = decodeURIComponent(S.towQuery(block, at('2026-12-15T10:00:00Z')));
    expect(q).toMatch(/^https:\/\/opendata\.camden\.gov\.uk\/resource\/av3b-8trg\.json\?/);
    expect(q).toMatch(/suspension_end_date >= '2026-12-14T10:00:00' AND suspension_start_date <= '2026-12-19T10:00:00'/);
    expect(q).toMatch(/within_box\(location_point, 51\.540\d+, -0\.170\d+, 51\.539\d+, -0\.168\d+\)/);
  });
  it('a failed read adds nothing', async () => {
    globalThis.PLACE = { load: async () => [block] };
    await expect(S.towLoad('o1-2', async () => ({ ok: false, status: 500 }))).rejects.toThrow('HTTP 500');
    expect(await S.towLoad('nope', async () => ({ ok: true, json: async () => [] }))).toEqual([]);
    const ps = await S.towLoad('o1-2', async () => ({ ok: true, json: async () => [row()], headers: { get: () => 'Mon, 14 Dec 2026 06:59:32 GMT' } }));
    expect(ps).toHaveLength(1);
    delete globalThis.PLACE;
  });
});
