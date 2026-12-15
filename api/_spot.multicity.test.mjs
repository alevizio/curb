// Saved rules from the other cities (docs/multi-city/city-build.md): windows with minutes, rules on listed dates and
// rules that run on holidays store as they come; San Francisco's and Boston's rules store exactly as before.
import { describe, it, expect } from 'vitest';
import { sanitizeRule, sanitizeSpot, sanitizeSide } from './_spot.js';
import { CITIES } from '../lib/cities.js';

const sf = { weekday: 'Tue', fromhour: '8', tohour: '10', week1: '1', week2: '0', week3: '1', week4: '0', week5: '0', holidays: '0' };

describe('saved rules', () => {
  it('keep San Francisco\'s whole-hour rules exactly as before', () => {
    expect(sanitizeRule(sf)).toEqual({ weekday: 'tue', fromhour: '8', tohour: '10', week1: '1', week2: '0', week3: '1', week4: '0', week5: '0', holidays: '0' });
    expect(sanitizeRule({ ...sf, tohour: '0' }).tohour).toBe('9');     // an end of 0: an hour after the start, as always
    expect(sanitizeRule({ ...sf, tohour: '' }).tohour).toBe('9');
    expect(sanitizeRule({ ...sf, fromhour: '08' }).fromhour).toBe('8');
  });
  it('keep a window\'s minutes', () => {
    expect(sanitizeRule({ ...sf, fromhour: '9:30', tohour: '11:30' })).toMatchObject({ fromhour: '9:30', tohour: '11:30' });
  });
  it('store a rule on listed dates without a weekday, dates valid, unique and in order', () => {
    const r = sanitizeRule({ dates: ['2026-11-12', 'nope', '2026-11-11', '2026-11-12'], fromhour: '8', tohour: '18' });
    expect(r.dates).toEqual(['2026-11-11', '2026-11-12']);
    expect(r.weekday).toBeUndefined();
    expect(sanitizeRule({ dates: ['bad'], fromhour: '8' })).toBeNull();
  });
  it('mark a rule that runs on holidays, and only then', () => {
    expect(sanitizeRule({ ...sf, flags: 3 }).flags).toBe(1);
    expect(sanitizeRule({ ...sf, flags: 2 }).flags).toBeUndefined();
  });
  it('mark a City crew sweep (16), so the City\'s other holidays stop its alerts too', () => {
    expect(sanitizeRule({ ...sf, flags: 18 }).flags).toBe(16);
    expect(sanitizeRule({ ...sf, flags: 64 }).flags).toBeUndefined();   // a flag with no meaning is dropped
  });
  it('mark a no parking rule that is not a sweep (32: Toronto\'s North York night ban), so its night push says no parking', () => {
    expect(sanitizeRule({ ...sf, flags: 35 }).flags).toBe(33);          // holidays too (1) and no parking (32); towable (2) is not kept
    expect(sanitizeRule({ ...sf, flags: 32 }).flags).toBe(32);
  });
  it('mark a winter rule (Madison\'s alternate side parking) and keep a whole season of its dates', () => {
    const odd = [];
    for (let t = Date.parse('2026-11-15T12:00Z'); t <= Date.parse('2027-03-15T12:00Z'); t += 2 * 864e5) odd.push(new Date(t).toISOString().slice(0, 10));
    const r = sanitizeRule({ dates: odd, fromhour: '1', tohour: '7', flags: 7 });
    expect(r.flags).toBe(5);                 // holidays too (1) and a winter rule (4); towable (2) is not kept
    expect(r.dates).toHaveLength(odd.length);
    expect(r.dates[r.dates.length - 1]).toBe(odd[odd.length - 1]);
  });
  it('keep a per night rule\'s zone (Trois-Rivières: "A", "AB" along a zone line), and nothing else in its place', () => {
    const night = { dates: ['2026-12-09', '2026-12-10'], fromhour: '1', tohour: '7', flags: 15 };
    expect(sanitizeRule({ ...night, zone: 'A' }).zone).toBe('A');
    expect(sanitizeRule({ ...night, zone: 'AB' })).toMatchObject({ zone: 'AB', flags: 13, dates: night.dates });
    for (const bad of ['a', 'AA', 'ABCD', 'A B', '<b>', 7, null, ['A']]) expect(sanitizeRule({ ...night, zone: bad }).zone, String(bad)).toBeUndefined();
    // every other rule stores exactly as before: no zone key
    expect(sanitizeRule(sf)).not.toHaveProperty('zone');
    // and a saved watch keeps it on every rule
    const spot = sanitizeSpot({ nextSweepISO: '2026-12-09T06:00:00.000Z', corridor: 'rue des Forges', blockside: 'North', sideKey: 'L', cnn: '123',
      rule: { ...night, zone: 'BA' }, rules: [{ ...night, zone: 'BA' }] });
    expect(spot.rule.zone).toBe('BA');
    expect(spot.rules.map((r) => r.zone)).toEqual(['BA']);
  });
  it('keep a declared sequence\'s day (Minneapolis\'s snow emergency, Day 1 to 3), and nothing else in its place', () => {
    const day2 = { dates: ['2026-12-16', '2026-12-17'], fromhour: '8', tohour: '20', flags: 7, day: 2 };
    expect(sanitizeRule(day2)).toMatchObject({ day: 2, flags: 5, fromhour: '8', tohour: '20', dates: day2.dates });
    expect(sanitizeRule({ ...day2, day: '3' }).day).toBe(3);
    for (const bad of [0, 10, 1.5, -1, 'x', null, [2]]) expect(sanitizeRule({ ...day2, day: bad }).day, String(bad)).toBeUndefined();
    // every other rule stores exactly as before: no day key
    expect(sanitizeRule(sf)).not.toHaveProperty('day');
    const spot = sanitizeSpot({ nextSweepISO: '2026-12-16T14:00:00.000Z', corridor: 'Pleasant Ave', blockside: 'West', sideKey: 'L', cnn: '20031', rule: day2, rules: [day2] });
    expect(spot.rules.map((r) => r.day)).toEqual([2]);
  });
});

// any city built from lib/city-configs.js (not SF, not Boston), when one is built
const other = Object.keys(CITIES).find((id) => id !== 'sf' && id !== 'boston');
const spotOf = (extra) => ({ nextSweepISO: '2026-11-03T16:00:00.000Z', corridor: 'A St', blockside: 'North', sideKey: 'L',
  rule: { weekday: 'Tue', fromhour: '8', tohour: '10', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' }, ...extra });

describe('block ids', () => {
  it('keep San Francisco\'s and Boston\'s ids digits only, as before', () => {
    expect(sanitizeSpot(spotOf({ cnn: '1234-5' })).cnn).toBe('12345');
    expect(sanitizeSpot(spotOf({ cnn: '1234-5', city: 'boston' })).cnn).toBe('12345');
    expect(sanitizeSide({ cnn: 'ab12', city: 'boston' }).cnn).toBe('12');
  });
  it.skipIf(!other)('keep another city\'s own ids, letters and dashes included, and nothing else', () => {
    expect(sanitizeSpot(spotOf({ cnn: 'SS-018818', city: other })).cnn).toBe('SS-018818');
    expect(sanitizeSide({ cnn: '395510630-1', city: other }).cnn).toBe('395510630-1');
    expect(sanitizeSpot(spotOf({ cnn: 'SS-0188<script>18', city: other })).cnn).toBe('SS-0188script18');
    expect(sanitizeSpot(spotOf({ cnn: 'x'.repeat(60), city: other })).cnn).toHaveLength(40);
  });
});
