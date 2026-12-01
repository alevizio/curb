// scripts/cities/winnipeg.mjs: reading the City's bans and plow zone schedule, the switch they imply, the dated rules of a
// residential or extended ban, and the built data/winnipeg/ (winter routes, both sides, 2 to 7 AM while the annual ban is on).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { readBan, localNow, switchFromBans, extendedRules, zoneRules, statusInclude, nameKey, sideOf, compass, winterDates, winterRules,
  WINTER, WINTER_FLAGS, DATED_FLAGS, WORDS, HOLIDAYS } from './winnipeg.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));

// Rows of the Snow Parking Bans file (mfzv-893p) for the 2023-24 and 2025-26 winters, as the City publishes them
const ROWS = [
  { id: '32668581', description: 'EXTENDED SNOW ROUTE', ban_type_id: '2', ban_start: '2024-01-12T00:00:00.000', ban_end: '2024-01-14T07:00:00.000', residential_ban_id: '0' },
  { id: '32671933', description: 'RESIDENTIAL (KNOW YOUR ZONE)', ban_type_id: '4', ban_start: '2024-01-14T19:00:00.000', ban_end: '2024-01-17T07:00:00.000', residential_ban_id: '32663573' },
  { id: '32710684', description: 'ANNUAL SNOW ROUTE', ban_type_id: '1', ban_start: '2024-01-18T02:00:00.000', ban_end: '2024-03-20T07:00:00.000', residential_ban_id: '0' },
  { id: '37277097', description: 'ANNUAL SNOW ROUTE', ban_type_id: '1', ban_start: '2025-12-03T02:00:00.000', ban_end: '2026-04-02T07:00:00.000', residential_ban_id: '0' },
  { id: '37458073', description: 'RESIDENTIAL (KNOW YOUR ZONE)', ban_type_id: '4', ban_start: '2025-12-21T07:00:00.000', ban_end: '2025-12-23T19:00:00.000', residential_ban_id: '37453003' },
  { id: '37817514', description: 'RESIDENTIAL (KNOW YOUR ZONE)', ban_type_id: '4', ban_start: '2026-02-26T07:00:00.000', ban_end: '2026-02-28T19:00:00.000', residential_ban_id: '37813437' },
];
const BANS = ROWS.map(readBan);

describe('the City\'s bans', () => {
  it('reads each type and its local times; an unknown type stops the build', () => {
    expect(BANS[3]).toEqual({ id: '37277097', type: 'annual', start: '2025-12-03T02:00', end: '2026-04-02T07:00' });
    expect(BANS.map((b) => b.type)).toEqual(['extended', 'residential', 'annual', 'annual', 'residential', 'residential']);
    expect(readBan({ id: '1', description: 'ANNUAL SNOW ROUTE', ban_start: '2026-12-01T02:00:00.000' }).end).toBe(null);   // until further notice
    expect(() => readBan({ id: '1', description: 'SNOW EMERGENCY', ban_start: '2026-12-01T00:00:00.000' })).toThrow(/changed shape/);
  });
  it('Winnipeg\'s wall clock, with daylight saving', () => {
    // Manitoba kept daylight time all year from 2026-11-01 (tzdata 2026e): a winter date before that change reads
    // the same in old and new time zone data, so the test holds on any Node.
    expect(localNow(Date.parse('2026-01-15T08:00:00Z'))).toBe('2026-01-15T02:00');   // CST, UTC-6
    expect(localNow(Date.parse('2026-04-01T07:00:00Z'))).toBe('2026-04-01T02:00');   // CDT, UTC-5
  });
  it('the switch, at any moment of last winter, from the bans file alone', () => {
    // announced November 25 with no end ("until further notice"): on, from its first morning
    const announced = [{ ...BANS[3], end: null }];
    expect(switchFromBans(announced, '2025-11-26T12:00')).toMatchObject({ state: 'on', from: '2025-12-03' });
    expect(switchFromBans(BANS, '2025-12-10T12:00')).toMatchObject({ state: 'on', from: '2025-12-03' });
    // a residential ban suspends it, then it is on again
    expect(switchFromBans(BANS, '2025-12-21T08:00')).toMatchObject({ state: 'paused' });
    expect(switchFromBans(BANS, '2025-12-21T08:00').reason).toBe('A residential parking ban suspends the winter route ban until 7 PM 2025-12-23.');
    expect(switchFromBans(BANS, '2025-12-23T19:30')).toMatchObject({ state: 'on', from: '2025-12-03' });
    // lifted in spring; and none declared yet this winter
    expect(switchFromBans(BANS, '2026-04-05T12:00')).toMatchObject({ state: 'waiting' });
    expect(switchFromBans(BANS, '2026-11-30T15:00')).toMatchObject({ state: 'waiting', residential: [], extended: [] });
    // the dated bans on or ahead, which need their nights or shifts on the map
    expect(switchFromBans(BANS, '2026-02-25T12:00').residential.map((b) => b.id)).toEqual(['37817514']);
    expect(switchFromBans(BANS, '2024-01-13T12:00').extended.map((b) => b.id)).toEqual(['32668581']);
  });
  it('an extended ban: midnight to 7 AM on each morning from its start to its end', () => {
    expect(extendedRules(BANS[0])).toEqual([[-1, 0, 7, 0, 0, DATED_FLAGS, ['2024-01-12', '2024-01-13', '2024-01-14']]]);
  });
  it('a residential ban: each zone\'s 12 hour shift on its date (Plow Zone Schedule rows)', () => {
    const schedule = [
      { id: '1', snow_ban_id: '37458073', shift_number: '1', shift_start: '2025-12-21T07:00:00.000', shift_end: '2025-12-21T19:00:00.000', plow_zone: 'E' },
      { id: '2', snow_ban_id: '37458073', shift_number: '2', shift_start: '2025-12-21T19:00:00.000', shift_end: '2025-12-22T07:00:00.000', plow_zone: 'B' },
      { id: '3', snow_ban_id: '37817514', shift_number: '1', shift_start: '2026-02-26T07:00:00.000', shift_end: '2026-02-26T19:00:00.000', plow_zone: 'D' },
    ];
    const z = zoneRules(schedule, '37458073');
    expect([...z.keys()].sort()).toEqual(['B', 'E']);
    expect(z.get('E')).toEqual([[-1, 7, 19, 0, 0, DATED_FLAGS, ['2025-12-21']]]);
    expect(z.get('B')).toEqual([[-1, 19, 7, 0, 0, DATED_FLAGS, ['2025-12-21']]]);   // crosses midnight, dated by its evening
    expect(DATED_FLAGS & 4).toBe(0);   // the dates are the declaration: no switch
    expect(DATED_FLAGS & 32).toBe(32);
  });
  it('the status box on winnipeg.ca/snow', () => {
    const none = '<div class="banInEffect">\n<h3 class="mt-3 no-ban">There are currently no winter parking bans in effect.</h3>\n<p>Please continue to observe regular parking restrictions as posted on street signs.</p></div>';
    expect(statusInclude(none)).toEqual({ banInEffect: false, text: 'There are currently no winter parking bans in effect.' });
    expect(statusInclude('<div></div>')).toEqual({ banInEffect: null, text: null });
  });
});

describe('placing', () => {
  it('matches the tickets\' and the address data\'s street spellings to the blocks\'', () => {
    expect(nameKey('William AVE')).toBe(nameKey('William Ave'));
    expect(nameKey('Garwood Av')).toBe(nameKey('Garwood Ave'));
    expect(nameKey('PEMBINA HWY')).toBe(nameKey('Pembina Hwy'));
    expect(nameKey("St. Mary's Rd")).toBe(nameKey('St Marys RD'));
    expect(nameKey('Portage Ave E')).toBe('PORTAGE');
  });
  it('sides: left and right of the block\'s direction', () => {
    const c = [[-97.14, 49.89], [-97.14, 49.891]];   // drawn northward
    expect(sideOf(c, [-97.1402, 49.8905])).toMatchObject({ side: 'L' });
    expect(sideOf(c, [-97.1398, 49.8905])).toMatchObject({ side: 'R' });
    expect(compass(c, 'L')).toBe('West');
  });
  it('the season\'s nights: November 1 to April 30, in lists a saved alert can keep', () => {
    const d = winterDates(), all = Object.values(d).flat();
    expect(Object.keys(d)).toEqual(['win1', 'win2']);
    for (const l of Object.values(d)) expect(l.length).toBeLessThanOrEqual(96);
    expect(all.length).toBe(181);
    expect([all[0], all[all.length - 1]]).toEqual([WINTER.from, WINTER.to]);
    expect(winterRules()).toEqual([[-1, 2, 7, 0, 0, 15, 'win1'], [-1, 2, 7, 0, 0, 15, 'win2']]);
  });
});

describe('the built data/winnipeg/', () => {
  const seg = read('data/winnipeg/segments.json'), city = read('data/winnipeg/city.json'), report = read('data/winnipeg/report.json');
  const blocks = seg.b;
  it('has every block once, both sides with the winter route rule (and any dated ban)', () => {
    expect(blocks.length).toBeGreaterThan(10000);
    expect(new Set(blocks.map((b) => b.c)).size).toBe(blocks.length);
    const LABEL = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/, rules = JSON.stringify(winterRules());
    const bad = blocks.filter((b) => !b.s || b.g.length < 2 || b.d.map(([s]) => s).join() !== 'L,R'
      || b.d.some(([, label, r]) => !LABEL.test(label) || !r.length || !r.every((x) => x[5] === WINTER_FLAGS || x[5] === DATED_FLAGS)));
    expect(bad.slice(0, 3)).toEqual([]);
    const routes = blocks.filter((b) => b.d[0][2].some((x) => x[5] === WINTER_FLAGS));
    expect(routes.every((b) => JSON.stringify(b.d[0][2].filter((x) => x[5] === WINTER_FLAGS)) === rules)).toBe(true);
    for (const l of Object.values(seg.dates)) expect(l.length).toBeLessThanOrEqual(96);
  });
  it('winter routes: Portage, Pembina, Main, St. Mary\'s, McPhillips; a residential street is not one', () => {
    const count = (s) => blocks.filter((b) => b.s === s && b.d[0][2].some((x) => x[5] === WINTER_FLAGS)).length;
    for (const s of ['Portage Ave', 'Pembina Hwy', 'Main St', "St Mary's Rd", 'McPhillips St', 'Osborne St', 'Corydon Ave']) expect(count(s), s).toBeGreaterThan(20);
    expect(count('Abbeydale Cres')).toBe(0);
  });
  it('city.json: the switch rule (2 to 7 AM), its season, the fine and the words', () => {
    expect(city).toMatchObject({ id: 'winnipeg', tz: 'America/Winnipeg', fine: '$100', tow: 'sometimes', holidayRule: 'all',
      winter: { from: WINTER.from, to: WINTER.to, start: 2, end: 7, declared: true } });
    expect(city.holidays).toEqual(HOLIDAYS);
    expect(city.credit).toBe('Contains information licensed under the Open Government Licence - Winnipeg.');
    for (const s of city.sources) { expect(s.url).toMatch(/^https:/); expect(s.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    for (const [k, v] of Object.entries(WORDS)) expect(v, k).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
    expect(JSON.stringify(city)).not.toMatch(/—|–/);
    expect(read('data/winnipeg/winter.json').state).toMatch(/^(waiting|on|paused)$/);
  });
  it('report.json: last winters\' tickets land on the map, residential ones on their zone\'s shift', () => {
    for (const [s, r] of Object.entries(report.tickets.route)) if (r.placed > 1000) expect(r.onRoutePct, s).toBeGreaterThan(95);
    for (const [s, r] of Object.entries(report.tickets.residential)) if (r.placed > 400) {
      expect(r.onResidentialPct, s).toBeGreaterThan(90);
      expect(r.zoneShiftDate / r.onResidential, s).toBeGreaterThan(0.95);
    }
    expect(report.houseNumbers.cityStreetSideAgrees).toBeGreaterThan(95);
    expect(Object.keys(report.residential.byZone).length).toBeGreaterThanOrEqual(22);
    expect(['waiting', 'on', 'paused']).toContain(report.switch.state);
  });
});
