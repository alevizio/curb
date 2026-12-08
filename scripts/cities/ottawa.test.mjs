// scripts/cities/ottawa.mjs: which centreline segments are the City's streets, the City's ban posts, the two windows, and the
// built data/ottawa/ (every City street, both sides, while the City declares a winter weather parking ban).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { NIGHTLY, isCityStreet, streetName, hoodName, banPost, bansFromPosts, joinAtNodes, rangeSides, sideOf, compass, banDates, banRules, BAN, BAN_FLAGS,
  WINDOWS, WORDS, HOLIDAYS } from './ottawa.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));

// Metres to degrees around Ottawa (45.35 N), for drawing test streets
const KX = Math.cos(45.35 * Math.PI / 180) * 111320, KY = 111132;
const at = (x, y) => [-75.7 + x / KX, 45.4 + y / KY];
const key6 = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
const seg = (id, key, c, more = {}) => ({ id, key, name: key, c, a: key6(c[0]), b: key6(c[c.length - 1]), ...more });

describe('the City\'s streets', () => {
  const road = (o) => ({ OWNERSHIP: 'Public', SUBTYPE_TEXT: 'Local Road', SUBCLASS: 'Local', CURRENT_STATUS: 'Operational', FULL_ROADNAME_EN: 'Bank St', ...o });
  it('public local, collector and arterial roads open to traffic, not highways, NCC roads, the Transitway, ramps or private roads', () => {
    expect(isCityStreet(road())).toBe(true);
    expect(isCityStreet(road({ SUBTYPE_TEXT: 'Arterial Road', SUBCLASS: 'Arterial' }))).toBe(true);
    expect(isCityStreet(road({ SUBTYPE_TEXT: 'Major Collector Road', SUBCLASS: 'Majcollector', CURRENT_STATUS: 'Open to Traffic' }))).toBe(true);
    expect(isCityStreet(road({ OWNERSHIP: 'Private' }))).toBe(false);
    expect(isCityStreet(road({ SUBTYPE_TEXT: 'Provincial Highway', SUBCLASS: 'Highway', OWNERSHIP: 'Provincial' }))).toBe(false);
    expect(isCityStreet(road({ SUBTYPE_TEXT: 'Federally Owned Road', OWNERSHIP: 'Federal' }))).toBe(false);
    expect(isCityStreet(road({ SUBTYPE_TEXT: 'Transit', SUBCLASS: 'Transitway' }))).toBe(false);
    expect(isCityStreet(road({ SUBTYPE_TEXT: 'Arterial Road', SUBCLASS: 'Ramp' }))).toBe(false);
    expect(isCityStreet(road({ SUBCLASS: 'Roundabout' }))).toBe(false);
    expect(isCityStreet(road({ CURRENT_STATUS: 'Commence Work Issued' }))).toBe(false);
    expect(isCityStreet(road({ FULL_ROADNAME_EN: ' ' }))).toBe(false);
    expect(isCityStreet(road({ FULL_ROADNAME_EN: 'Transitway' }))).toBe(false);   // one piece of it is classed a local road
  });
  it('names as people write them', () => {
    expect(streetName('Somerset St W.')).toBe('Somerset St W');
    expect(streetName("Jeanne-d'Arc Blvd N.")).toBe("Jeanne-d'Arc Blvd N");
    expect(streetName('St. Laurent Blvd')).toBe('St. Laurent Blvd');
    expect(hoodName('CARSON GROVE - CARSON MEADOWS')).toBe('Carson Grove/Carson Meadows');
    expect(hoodName('OVERBROOK - MCARTHUR')).toBe('Overbrook/McArthur');
    expect(hoodName('CENTRETOWN')).toBe('Centretown');
  });
});

describe('the City\'s posts about a ban (Bluesky, winter 2025-26)', () => {
  it('a declared ban: its window and its date', () => {
    expect(banPost('A winter weather parking ban will be in effect tonight, December 10, from 7 pm to 7 am tomorrow morning. During a winter weather parking ban, parking is prohibited on city streets so #OttCity crews can plow easily and effectively.', '2025-12-10'))
      .toEqual({ kind: 'declared', window: 'overnight', date: '2025-12-10' });
    expect(banPost('A winter weather parking ban will be in effect today, Monday January 26, between 10 am and 7 pm across #OttCity.', '2026-01-26'))
      .toEqual({ kind: 'declared', window: 'daytime', date: '2026-01-26' });
    expect(banPost('We are expecting 10 - 15 cm of snow tonight in #OttCity. A winter weather parking ban will be in effect starting tomorrow, January 11 from 10 am until 7 pm.', '2026-01-10'))
      .toEqual({ kind: 'declared', window: 'daytime', date: '2026-01-11' });
    expect(banPost('REMINDER - A winter weather parking ban will be in effect tonight, January 15, at 7 pm. Please do not park on #OttCity streets until 7 am tomorrow morning.', '2026-01-15'))
      .toEqual({ kind: 'declared', window: 'overnight', date: '2026-01-15' });
  });
  it('lifted, a mention, or not about the ban', () => {
    expect(banPost('The winter weather parking ban is now lifted. Thanks, #OttCity, for your cooperation during the parking ban.', '2026-01-27').kind).toBe('lifted');
    expect(banPost('#OttCity crews are now out clearing priority and residential sidewalks. A winter weather parking ban is not in effect but if you are able, please remove your vehicle.', '2026-02-21').kind).toBe('mentions');
    expect(banPost('Crews are out on the roads.', '2026-02-21')).toBe(null);
  });
  it('each ban once: a reminder repeats it, a post without its window joins the one that says it', () => {
    const p = (at, local, text) => ({ at, local, text });
    expect(bansFromPosts([
      p('2026-01-10T20:35:00Z', '2026-01-10', 'A winter weather parking ban will be in effect starting tomorrow, January 11 from 10 am until 7 pm.'),
      p('2026-01-11T14:00:00Z', '2026-01-11', 'REMINDER - A winter weather parking ban will be in effect today, January 11 until 7 pm.'),
      p('2026-01-15T13:52:00Z', '2026-01-15', 'A winter weather parking ban will be in effect tonight, January 15, between 7 pm until 7 am tomorrow morning.'),
      p('2026-01-16T00:00:00Z', '2026-01-15', 'REMINDER - A winter weather parking ban will be in effect tonight, January 15, at 7 pm.'),
    ]).map((b) => [b.date, b.window])).toEqual([['2026-01-11', 'daytime'], ['2026-01-15', 'overnight']]);
  });
});

describe('blocks and rules', () => {
  it('joins a street\'s segments where nothing else meets them, whichever way each is drawn', () => {
    const a = seg('1', 'BANK ST', [at(0, 0), at(0, 50)]), b = seg('2', 'BANK ST', [at(0, 100), at(0, 50)]), c = seg('3', 'BANK ST', [at(0, 100), at(0, 150)]);
    const cross = seg('9', 'SOMERSET ST W', [at(-50, 100), at(0, 100)]);
    const out = joinAtNodes([a, b, c], [a, b, c, cross]);
    expect(out.map((x) => x.ids)).toEqual([['1', '2'], ['3']]);
    expect(out[0].rev).toEqual([false, true]);
  });
  it('house numbers and the odd side from the address ranges', () => {
    const byId = new Map([['1', { lf: 1, lt: 49, rf: 2, rt: 50 }], ['2', { lf: 52, lt: 98, rf: 51, rt: 99 }]]);
    expect(rangeSides({ ids: ['1', '2'], rev: [false, true] }, byId)).toEqual({ n: [1, 99], o: 'L' });
  });
  it('sides and their compass names', () => {
    const c = [at(0, 0), at(100, 0)];   // drawn eastward
    expect(sideOf(c, at(50, 10))).toMatchObject({ side: 'L' });
    expect(compass(c, 'L')).toBe('North');
    expect(compass(c, 'R')).toBe('South');
  });
  it('the season: November 15 to April 1, two lists a saved alert can keep, both windows on each', () => {
    const d = banDates(), all = Object.values(d).flat();
    expect(Object.keys(d)).toEqual(['w1', 'w2']);
    for (const l of Object.values(d)) expect(l.length).toBeLessThanOrEqual(96);
    expect(all[0]).toBe('2026-11-15');
    expect(all[all.length - 1]).toBe('2027-04-01');
    expect(WINDOWS).toEqual({ overnight: { start: 19, end: 7 }, daytime: { start: 10, end: 19 } });
    expect(banRules()).toEqual([[-1, 19, 7, 0, 0, 15, 'w1'], [-1, 19, 7, 0, 0, 15, 'w2'], [-1, 10, 19, 0, 0, 15, 'w1'], [-1, 10, 19, 0, 0, 15, 'w2']]);
  });
  it('the by-law\'s holidays, with Boxing Day 2027 moved to Monday', () => {
    expect(HOLIDAYS['2026-04-06']).toBe('Easter Monday');
    expect(HOLIDAYS['2026-08-03']).toBe('Civic Holiday');
    expect(HOLIDAYS['2027-12-27']).toBe('Boxing Day (observed)');
  });
});

describe('the built data/ottawa/', () => {
  const segs = read('data/ottawa/segments.json'), city = read('data/ottawa/city.json'), report = read('data/ottawa/report.json');
  const blocks = segs.b, byId = new Map(blocks.map((b) => [b.c, b]));
  it('has every block once, both sides, both windows', () => {
    expect(blocks.length).toBeGreaterThan(12000);
    expect(byId.size).toBe(blocks.length);
    const rules = JSON.stringify(banRules());
    const LABEL = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/;
    const bad = blocks.filter((b) => !b.s || b.g.length < 2 || b.d.map(([s]) => s).join() !== 'L,R'
      || b.d.some(([, label, r]) => !LABEL.test(label) || JSON.stringify(r) !== rules));
    expect(bad.slice(0, 3)).toEqual([]);
    expect(BAN_FLAGS).toBe(15);
  });
  it('City streets downtown and in the suburbs and the rural wards; no Queensway, no NCC driveway, no Transitway', () => {
    for (const st of ['Bank St', 'Elgin St', 'Somerset St W', 'Carling Ave', 'Baseline Rd', 'Hazeldean Rd', 'Innes Rd', 'Bronson Ave', 'Main St'])
      expect(blocks.some((b) => b.s === st), st).toBe(true);
    for (const st of ['Queen Elizabeth Drwy', 'Kichi Zibi Mikan Pky', 'Highway 417', 'Highway 416', 'Transitway'])
      expect(blocks.some((b) => b.s === st), st).toBe(false);
    expect(blocks.some((b) => / [NSEW]\.$/.test(b.s))).toBe(false);
    expect(blocks.filter((b) => b.s === 'Bank St' && b.h === 'Centretown').length).toBeGreaterThanOrEqual(2);
    // rural wards too: Manotick, Richmond, Metcalfe
    for (const h of ['Manotick', 'Richmond', 'Metcalfe']) expect(blocks.some((b) => b.h === h), h).toBe(true);
  });
  it('house numbers: the odd side where the ranges say, and the address points agree', () => {
    expect(blocks.filter((b) => b.n).length).toBeGreaterThan(0.6 * blocks.length);
    expect(report.houseNumbers.addressCheck.pct).toBeGreaterThan(97);
  });
  it('city.json: the switch rule, the season, both windows on the plate, the fine and the words', () => {
    expect(city).toMatchObject({ id: 'ottawa', tz: 'America/Toronto', fine: '$125', tow: 'sometimes', holidayRule: 'all',
      winter: { from: BAN.from, to: BAN.to, start: 0, end: 24, declared: true, name: 'Winter Weather Parking Ban' } });
    expect(city.winter.span).toMatch(/7 PM to 7 AM.*10 AM to 7 PM/);
    expect(city.holidays).toEqual(HOLIDAYS);
    expect(city.credit).toBe('Contains information licensed under the Open Government Licence - City of Ottawa.');
    for (const s of city.sources) { expect(s.url).toMatch(/^https:/); expect(s.license).toBeTruthy(); expect(s.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    for (const [k, v] of Object.entries(WORDS)) expect(v, k).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
    expect(JSON.stringify(city)).not.toMatch(/—|–/);
    // the City's calls by night (written once as no nights, then by scripts/cities/winter.mjs by hand; the refresh keeps its own)
    const sw = read('data/ottawa/winter.json');
    expect(sw.nights && typeof sw.nights).toBe('object');
    for (const [iso, n] of Object.entries(sw.nights)) { expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(n.state).toMatch(/^(on|lifted|pending)$/); }
    // per night (city.json winter.nightly): a ban only on the date and in the window the City declares (lib/city.js nightApplies)
    expect(city.winter.nightly).toEqual(NIGHTLY);
    expect(NIGHTLY).toMatchObject({ default: 'off', windows: { overnight: [19, 7], daytime: [10, 19] } });
    for (const v of [NIGHTLY.call, NIGHTLY.none]) expect(v).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
  });
  it('report.json: last winter\'s bans as the City posted them', () => {
    const bans = report.lastWinter.bans;
    expect(bans.length).toBeGreaterThanOrEqual(3);
    for (const b of bans) expect(['overnight', 'daytime']).toContain(b.window);
  });
});
