// scripts/cities/edmonton.mjs: reading the City's ban page and news releases, placing the priority 1 and 2 snow clearing
// routes on the Road Network, and the built data/edmonton/ (Phase 1 roads, both sides, while the City declares a ban).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { priorityOf, statusLine, banRelease, banWindows, routeLines, placeRoutes, joinAtNodes, rangeSides, sideOf, compass,
  banDates, banRules, BAN, BAN_FLAGS, WORDS, HOLIDAYS, PHASE1_CLASS, NOT_CURB, NOT_STREET } from './edmonton.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));

// Metres to degrees around Edmonton (53.55 N), for drawing test streets
const KX = Math.cos(53.55 * Math.PI / 180) * 111320, KY = 111132;
const at = (x, y) => [-113.5 + x / KX, 53.55 + y / KY];
const key6 = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
const seg = (id, key, c, more = {}) => ({ id, key, name: key, c, a: key6(c[0]), b: key6(c[c.length - 1]), ...more });

describe('the City\'s words', () => {
  it('reads a route\'s priority', () => {
    expect(priorityOf({ priority: '2' })).toBe(2);
    expect(priorityOf({ priority: '4' })).toBe(4);
    expect(priorityOf({})).toBe(null);
    expect(priorityOf({ priority: '0' })).toBe(null);
  });
  it('the status line on the ban page: none, a Phase 1 ban, a Phase 2 ban, or can\'t tell', () => {
    // as served on 2026-12-08, trimmed
    const none = '<div class="flex-alert flex-alert-secondary" role="alert">\n  <p>There is no parking ban in effect at this time.</p>\n</div>';
    expect(statusLine(none)).toEqual({ text: 'There is no parking ban in effect at this time.', phase: 0 });
    expect(statusLine(none.replace('There is no parking ban in effect at this time.', 'A Phase 1 parking ban is in effect starting December 17 at 7 p.m.')).phase).toBe(1);
    expect(statusLine(none.replace('There is no parking ban in effect at this time.', 'A Residential (Phase 2) parking ban begins January 12 at 7 a.m.')).phase).toBe(2);
    expect(statusLine('<p>No box here</p>')).toEqual({ text: null, phase: null });
  });
  it('reads the cached page the build fetched', () => {
    const f = new URL('private/cache/edmonton/seasonal-parking-ban.html', ROOT);
    if (!fs.existsSync(f)) return;
    expect(statusLine(fs.readFileSync(f, 'utf8')).text).toMatch(/parking ban/i);
  });
  it('the news releases: which phase, start or end, and when (headlines of 2021 to 2026)', () => {
    expect(banRelease('Citywide Phase 1 parking ban (major roads and bus routes) takes effect December 17 at 7 p.m.', '2025-12-16'))
      .toEqual({ phase: 1, kind: 'start', date: '2025-12-17', time: '19:00' });
    expect(banRelease('Phase 1 parking ban declared starting December 28 at 7 a.m.', '2025-12-27')).toEqual({ phase: 1, kind: 'start', date: '2025-12-28', time: '07:00' });
    expect(banRelease('Parking Ban Phase 1 (major roads and bus routes) ends December 31 at noon', '2025-12-30')).toEqual({ phase: 1, kind: 'end', date: '2025-12-31', time: '12:00' });
    expect(banRelease('Parking Ban Phase 2 (residential roadways) begins January 12 at 7 a.m.', '2026-01-07')).toMatchObject({ phase: 2, kind: 'start', date: '2026-01-12' });
    expect(banRelease('Residential Roadways Parking Ban ends January 23 at 7 p.m.', '2026-01-23')).toMatchObject({ phase: 2, kind: 'end', date: '2026-01-23', time: '19:00' });
    expect(banRelease('Citywide parking ban on residential roadways takes effect Tuesday, January 7 at 7 a.m.', '2025-01-03')).toMatchObject({ phase: 2, kind: 'start', date: '2025-01-07' });
    expect(banRelease('Parking Ban Phase 1 (Major roads) ends Friday at 7 a.m.', '2025-02-06')).toMatchObject({ phase: 1, kind: 'end', date: '2025-02-07' });
    expect(banRelease('Parking ban Priority 1 (Major roads) ends December 23 at 7 p.m.', '2022-12-23')).toMatchObject({ phase: 1, kind: 'end' });
    // a January date in a December release is next year's
    expect(banRelease('Citywide Phase 1 parking ban takes effect January 2 at 7 a.m.', '2026-12-30').date).toBe('2027-01-02');
    // not a winter ban
    expect(banRelease('Spring Sweep residential parking ban ending tonight', '2026-05-29')).toBe(null);
    expect(banRelease('Operational update on Residential Parking Ban', '2026-01-20')).toBe(null);
    expect(banRelease('Valley Line West LRT: Phase 2 accelerated roadwork to begin', '2025-06-06')).toBe(null);
  });
  it('pairs each ban\'s start and end', () => {
    const rel = (headline, date_issued) => ({ headline, date_issued });
    expect(banWindows([
      rel('Citywide Phase 1 parking ban (major roads and bus routes) takes effect December 17 at 7 p.m.', '2025-12-16'),
      rel('Phase 1 parking ban ending December 22 at 7 a.m.', '2025-12-21'),
      rel('Parking Ban Phase 2 (residential roadways) begins January 12 at 7 a.m.', '2026-01-07'),
      rel('Parking ban Phase 2 (residential roadways) resumes this weekend', '2026-01-16'),
      rel('Residential Roadways Parking Ban ends January 23 at 7 p.m.', '2026-01-23'),
      rel('Phase 1 parking ban declared starting February 18 at 7 a.m.', '2026-02-17'),
    ])).toEqual([
      { phase: 1, from: '2025-12-17', to: '2025-12-22', fromTime: '19:00', toTime: '07:00' },
      { phase: 2, from: '2026-01-12', to: '2026-01-23', fromTime: '07:00', toTime: '19:00' },
      { phase: 1, from: '2026-02-18', to: '2026-02-22', fromTime: '07:00', toTime: null, assumed: true },
    ]);
  });
});

describe('placing the routes', () => {
  it('keeps the priority 1 and 2 lines once each, not 3 or 4', () => {
    const row = (p, c) => ({ priority: String(p), route_id: 'r' + p, geometry_line: { type: 'MultiLineString', coordinates: [c] } });
    const a = [at(0, 0), at(0, 100)];
    const r = routeLines([row(1, a), row(1, a), row(2, [at(50, 0), at(50, 100)]), row(4, [at(90, 0), at(90, 100)])]);
    expect(r.lines.map((l) => l.type)).toEqual([1, 2]);
    expect(r.other).toBe(1);
  });
  it('a street along a route, not its cross street, not a road beside it', () => {
    const route = { type: 2, c: [at(2, -100), at(2, 200)] };
    const main = seg('1', 'MAIN STREET NW', [at(0, 0), at(0, 100)]);
    const cross = seg('2', 'CROSS AVENUE NW', [at(-50, 50), at(50, 50)]);
    const service = seg('3', 'SERVICE ROAD NW', [at(20, 0), at(20, 100)]);
    const { chosen } = placeRoutes([main, cross, service], [route]);
    expect([...chosen.keys()]).toEqual(['1']);
    expect(chosen.get('1').type).toBe('2');
  });
  it('joins a street\'s segments where only an alley meets them, by their end points, whichever way each is drawn', () => {
    const a = seg('10', 'MAIN STREET NW', [at(0, 0), at(0, 50)]);
    const b = seg('11', 'MAIN STREET NW', [at(0, 100), at(0, 50)]);   // drawn the other way
    const c = seg('12', 'MAIN STREET NW', [at(0, 100), at(0, 150)]);
    const cross = seg('20', 'CROSS AVENUE NW', [at(-50, 100), at(0, 100)]);
    const out = joinAtNodes([a, b, c], [a, b, c, cross]);
    expect(out.map((x) => x.ids)).toEqual([['10', '11'], ['12']]);
    expect(out[0].rev).toEqual([false, true]);
    expect(out[0].c[0]).toEqual(at(0, 0));
    expect(out[0].c[out[0].c.length - 1]).toEqual(at(0, 100));
  });
  it('house numbers and the odd side from the address ranges, swapped on a segment drawn the other way', () => {
    const byId = new Map([['10', { lf: 101, lt: 149, rf: 100, rt: 148 }], ['11', { lf: 150, lt: 198, rf: 151, rt: 199 }]]);
    expect(rangeSides({ ids: ['10', '11'], rev: [false, true] }, byId)).toEqual({ n: [100, 199], o: 'L' });
    expect(rangeSides({ ids: ['10'], rev: [false] }, new Map([['10', { lf: 0, lt: 0, rf: 0, rt: 0 }]]))).toBe(null);
  });
  it('sides: left and right of the line\'s direction, and their compass names', () => {
    const c = [at(0, 0), at(0, 100)];
    expect(sideOf(c, at(-10, 50))).toMatchObject({ side: 'L' });
    expect(sideOf(c, at(10, 50))).toMatchObject({ side: 'R' });
    expect(compass(c, 'L')).toBe('West');
    expect(compass(c, 'R')).toBe('East');
  });
  it('the classes and names it adds or leaves out', () => {
    expect(PHASE1_CLASS.test('Arterial-Class D (Non-Truck Route, Low speeds)')).toBe(true);
    expect(PHASE1_CLASS.test('Collector-Residential')).toBe(true);
    expect(PHASE1_CLASS.test('Local-Residential')).toBe(false);
    for (const t of ['Entrance Ramp', 'Exit Ramp', 'Right Turn Cutoff', 'Collector-Distributor']) expect(NOT_CURB.test(t), t).toBe(true);
    expect(NOT_CURB.test('Roadway (Standard)')).toBe(false);
    expect(NOT_STREET.test('Northgate TC EB NW')).toBe(true);
    expect(NOT_STREET.test('Parking Lot Rd')).toBe(true);
    expect(NOT_STREET.test('Jasper Ave NW')).toBe(false);
  });
  it('the season\'s dates: October 15 to April 15, in lists a saved alert can keep', () => {
    const d = banDates(), all = Object.values(d).flat();
    expect(Object.keys(d)).toEqual(['ban1', 'ban2']);
    for (const l of Object.values(d)) expect(l.length).toBeLessThanOrEqual(96);
    expect(all[0]).toBe(BAN.from);
    expect(all[all.length - 1]).toBe(BAN.to);
    expect(new Set(all).size).toBe(all.length);
    expect(banRules()).toEqual([[-1, 0, 24, 0, 0, 15, 'ban1'], [-1, 0, 24, 0, 0, 15, 'ban2']]);
  });
});

describe('the built data/edmonton/', () => {
  const segs = read('data/edmonton/segments.json'), city = read('data/edmonton/city.json'), report = read('data/edmonton/report.json');
  const blocks = segs.b, byId = new Map(blocks.map((b) => [b.c, b]));
  it('has every block once, both sides closed all day while a ban is declared', () => {
    expect(blocks.length).toBeGreaterThan(12000);
    expect(byId.size).toBe(blocks.length);
    const rules = JSON.stringify(banRules());
    const LABEL = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/;
    const bad = blocks.filter((b) => !b.s || b.g.length < 2 || b.d.map(([s]) => s).join() !== 'L,R'
      || b.d.some(([, label, r]) => !LABEL.test(label) || JSON.stringify(r) !== rules));
    expect(bad.slice(0, 3)).toEqual([]);
    for (const l of Object.values(segs.dates)) expect(l.length).toBeLessThanOrEqual(96);
    expect(BAN_FLAGS).toBe(15);
  });
  it('Phase 1 roads: Jasper Avenue, Whyte Avenue, 97 Street and 170 Street are on it; a residential crescent is not', () => {
    for (const st of ['Jasper Ave NW', '82 Ave NW', '97 St NW', '109 St NW', '170 St NW', '23 Ave EB NW', 'Stony Plain Rd NW', '118 Ave NW'])
      expect(blocks.filter((b) => b.s === st).length, st).toBeGreaterThan(5);
    // downtown's blocks are all there (Jasper Avenue between 100 and 109 Street)
    expect(blocks.filter((b) => b.s === 'Jasper Ave NW' && b.h === 'Downtown').length).toBeGreaterThan(8);
    // most crescents and closes are residential (Phase 2): only a few carry a bus or lie in a BIA
    const crescents = blocks.filter((b) => / (Cres|Cl|Crt|Pl) (NW|SW|NE|SE)$/.test(b.s));
    expect(crescents.length).toBeLessThan(blocks.length / 50);
  });
  it('house numbers: the odd side of a block where the address ranges say, and the address points agree', () => {
    const withN = blocks.filter((b) => b.n);
    expect(withN.length).toBeGreaterThan(6000);
    for (const b of withN) expect(b.n[0]).toBeLessThanOrEqual(b.n[1]);
    expect(report.houseNumbers.addressCheck.pct).toBeGreaterThan(97);
  });
  it('city.json: the switch rule, its season, the fine and the words', () => {
    expect(city).toMatchObject({ id: 'edmonton', tz: 'America/Edmonton', fine: '$250', tow: 'sometimes', holidayRule: 'all',
      winter: { from: BAN.from, to: BAN.to, start: 0, end: 24, declared: true, name: 'Phase 1 Parking Ban' } });
    expect(city.holidays).toEqual(HOLIDAYS);
    expect(city.credit).toBe('Contains information licensed under the Open Government Licence - City of Edmonton.');
    for (const s of city.sources) { expect(s.url).toMatch(/^https:/); expect(s.license).toBeTruthy(); expect(s.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    for (const [k, v] of Object.entries(WORDS)) expect(v, k).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
    expect(JSON.stringify(city)).not.toMatch(/—|–/);
    expect(read('data/edmonton/winter.json').state).toMatch(/^(waiting|on|paused)$/);
  });
  it('report.json: the routes placed, the City\'s own table agrees, the bus routes are covered and the tickets fall in bans', () => {
    expect(report.phase1.routeLengthOnBlocks.priority1).toBeGreaterThan(98);
    expect(report.phase1.routeLengthOnBlocks.priority2).toBeGreaterThan(98);
    const t = report.snicTableCheck;
    expect(t.bothSay).toBeGreaterThan(0.95 * t.placedPriority1or2);
    expect(t.tableOnly).toBeLessThan(0.01 * t.phase1InTable);
    expect(report.busRouteCheck.alongPhase1Pct).toBeGreaterThan(98);
    for (const [season, s] of Object.entries(report.tickets.bySeason)) if (s.winterTickets > 500) expect(s.inABanPct, season).toBeGreaterThan(97);
  });
});
