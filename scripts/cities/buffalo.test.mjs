// Buffalo, New York: the winter night ban on bus routes (City Ordinance Chapter 479, Section 15.45: no parking 1:30 to 7 AM,
// November 15 to April 1) on the City's NFTA Route Winter Parking Restrictions layer (scripts/cities/buffalo.mjs). The notes,
// street names and list lines below are the City's own, as read on 2026-12-14. The last part checks data/buffalo/ when it has
// been built, and reads it the way the page does (lib/city.js).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { SEASONS, HOURS, FLAGS, NOTES, LIST, HOLIDAYS, MIN_BLOCK_M, ALTERNATE, banRule, altRule, altLists, seasonDates, sidesFor, streetParts, sameStreet, namedAs, compass, sidePoint, lineLength } from './buffalo.mjs';
import '../../lib/sweep-core.js';
import '../../lib/city.js';

describe('the rule (Chapter 479, Section 15.45)', () => {
  it('is no parking 1:30 to 7 AM, holidays too, never said to tow', () => {
    expect(HOURS).toEqual({ start: '1:30', end: 7 });
    expect(FLAGS).toBe(33);   // 1 holidays too, 32 a no parking rule; no 2: the City couldn't confirm a tow
    expect(FLAGS & 2).toBe(0);
    expect(banRule()).toEqual([-1, '1:30', 7, 0, 0, 33, 'ban']);
    expect(HOLIDAYS).toEqual({});
  });
  it('lists every morning from November 15 to April 1, both included, this season and the next', () => {
    expect(SEASONS).toEqual([{ from: '2026-11-15', to: '2027-04-01' }, { from: '2027-11-15', to: '2028-04-01' }]);
    const d = seasonDates();
    expect(d.length).toBe(138 + 139);   // 2028 has a February 29
    expect(d[0]).toBe('2026-11-15');
    expect(d).toContain('2026-12-25');   // Christmas: holidays included
    expect(d).toContain('2027-04-01');
    expect(d).not.toContain('2027-04-02');
    expect(d).not.toContain('2027-11-14');
    expect(d).toContain('2028-02-29');
    expect(d[d.length - 1]).toBe('2028-04-01');
    expect(new Set(d).size).toBe(d.length);
  });
});

describe('the layer\'s notes', () => {
  it('ban both sides, or the side the City names, by house numbers', () => {
    expect(sidesFor('Winter Bus Restriction: Both Sides', null)).toEqual(['L', 'R']);
    // "the side of the street referenced is the prohibited side": the odd side is the one with odd numbers
    expect(sidesFor('Winter Bus Restriction: Odd Side Only', 'L')).toEqual(['L']);
    expect(sidesFor('Winter Bus Restriction: Odd Side Only', 'R')).toEqual(['R']);
    expect(sidesFor('Winter Bus Restriction: Even Side Only', 'L')).toEqual(['R']);
    expect(sidesFor('Winter Bus Restriction: Even Side Only', null)).toBe(null);   // which side is even isn't known
  });
  it('leave out the full time streets and the alternate parking ones, and stop on a note they don\'t know', () => {
    expect(sidesFor('Winter Bus Restriction: Odd Side Only, Full Time', 'L')).toBe(null);
    expect(sidesFor('Winter Alternate Restriction: Even Side Only', 'L')).toBe(null);
    expect(sidesFor('Winter Alternate Restriction: Odd Side Only', 'R')).toBe(null);
    expect(Object.keys(NOTES)).toHaveLength(6);
    expect(() => sidesFor('Winter Bus Restriction: Some Sides', 'L')).toThrow(/a note this build doesn't know/);
  });
});

describe('street names', () => {
  const same = (a, b) => sameStreet(streetParts(a), streetParts(b));
  it('read the layer\'s, the summonses\' and TIGER\'s names alike', () => {
    expect(same('E Delavan Ave', 'DELAVAN EAST')).toBe(true);
    expect(same('E Delavan Ave', 'E. DELAVAN')).toBe(true);
    expect(same('S Park Ave', 'SOUTH PARK AVE')).toBe(true);
    expect(same('S Park Ave', 'SOUTH PARK')).toBe(true);
    expect(same('Elmwood Ave', 'ELMWOOD')).toBe(true);
    expect(same('Main St', 'MAIN STREET')).toBe(true);
    expect(same('Broadway', 'BROADWAY')).toBe(true);
  });
  it('keep different streets apart', () => {
    expect(same('Elmwood Ave', 'ELMWOOD SOUTH')).toBe(false);   // S Elmwood Ave
    expect(same('Niagara St', 'NIAGARA SQ')).toBe(false);       // Niagara Square
    expect(same('E Delavan Ave', 'DELAVAN WEST')).toBe(false);
    expect(same('Amherst St', 'AMHERST EAST')).toBe(false);      // E Amherst St
  });
  it('read the City\'s list as its streets are signed ("Delevan", "Baily")', () => {
    expect(streetParts('East Delevan')).toEqual({ base: 'DELAVAN', dir: 'E', type: '' });
    expect(streetParts('Baily Avenue')).toEqual({ base: 'BAILEY', dir: '', type: 'AVE' });
    expect(namedAs(streetParts('East Delevan'), streetParts('E Delavan Ave'))).toBe(true);
    expect(namedAs(streetParts('Huron Street'), streetParts('E Huron St'))).toBe(true);   // no direction given: either
    expect(namedAs(streetParts('Main Street'), streetParts('Main St'))).toBe(true);
  });
});

describe('the City\'s 2026-27 list', () => {
  it('has its 78 lines, with the sides it names', () => {
    expect(LIST).toHaveLength(78);
    const line = (st, from) => LIST.find(([a, b]) => a === st && b === from);
    expect(line('Kenmore Avenue', 'Military Road')).toEqual(['Kenmore Avenue', 'Military Road', 'Main Street', 'even']);
    expect(line('East Amherst Street', 'Parkridge Avenue')[3]).toBe('full odd');
    expect(line('Jersey Street', 'Lakeview Avenue')[3]).toBe('alt odd');
    expect(line('Busti Avenue', 'Niagara Street')).toEqual(['Busti Avenue', 'Niagara Street', 'Massachusetts Avenue', null]);
    expect(LIST.filter(([, , , s]) => s === 'odd' || s === 'even')).toHaveLength(11);
  });
});

describe('geometry', () => {
  // Elmwood Ave, North St to Summer St (the layer's segment 2659), drawn south to north
  const ELMWOOD = [[-78.87714, 42.902264], [-78.877135, 42.904745]];
  it('names a side by the compass and finds a point on it', () => {
    expect(compass(ELMWOOD, 'L')).toBe('West');
    expect(compass(ELMWOOD, 'R')).toBe('East');
    expect(sidePoint(ELMWOOD, 'L')[0]).toBeLessThan(-78.87714);
    expect(sidePoint(ELMWOOD, 'R')[0]).toBeGreaterThan(-78.87714);
    expect(Math.round(lineLength(ELMWOOD))).toBe(276);
    expect(MIN_BLOCK_M).toBe(12);
  });
});

describe('data/buffalo/', () => {
  const read = (f) => { const u = new URL(`../../data/buffalo/${f}`, import.meta.url); return fs.existsSync(u) ? JSON.parse(fs.readFileSync(u, 'utf8')) : null; };
  const data = read('segments.json'), city = read('city.json');
  it.skipIf(!data)('segments.json holds one night ban per bus route side and alternate parking on its blocks, inside Buffalo', () => {
    expect(data.dates.ban).toEqual(seasonDates());
    expect({ mon: data.dates.mon, thu: data.dates.thu }).toEqual(altLists());
    const BAN = JSON.stringify(banRule()), ALT = [altRule('mon-thu'), altRule('thu-mon')].map((r) => JSON.stringify(r));
    let banned = 0, alternate = 0;
    for (const b of data.b) {
      for (const [lng, lat] of b.g) { expect(lng).toBeGreaterThan(-78.93); expect(lng).toBeLessThan(-78.79); expect(lat).toBeGreaterThan(42.82); expect(lat).toBeLessThan(42.97); }
      if (b.o) expect(['L', 'R']).toContain(b.o);
      const halves = [];
      for (const [side, label, rules] of b.d) {
        expect(['L', 'R']).toContain(side);
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/);
        const ban = rules.filter((r) => JSON.stringify(r) === BAN), alt = rules.filter((r) => JSON.stringify(r) !== BAN);
        expect(ban.length + alt.length).toBeGreaterThan(0);
        expect(ban.length).toBeLessThanOrEqual(1);
        expect(alt.length).toBeLessThanOrEqual(1);
        for (const r of alt) { expect(ALT).toContain(JSON.stringify(r)); halves.push(r[6]); }
        banned += ban.length; alternate += alt.length;
      }
      // a block with alternate parking closes one side from Monday, the other from Thursday, and knows its odd side
      if (halves.length) { expect(halves.sort()).toEqual(['mon', 'thu']); expect(b.o).toBeTruthy(); }
    }
    expect(data.b.filter((b) => b.d.some(([, , r]) => r.some((x) => x[6] === 'ban'))).length).toBeGreaterThan(1800);
    expect(banned).toBeGreaterThan(3500);
    expect(alternate).toBeGreaterThan(1600);
    expect(new Set(data.b.map((b) => b.c)).size).toBe(data.b.length);
  });
  it.skipIf(!data)('Berkshire Ave, a bus route with alternate parking: its bus blocks carry both rules', () => {
    expect(data.b.find((x) => x.c === '745')).toMatchObject({ s: 'Berkshire Ave', o: 'R',
      d: [['L', 'North', [banRule(), altRule('thu-mon')]], ['R', 'South', [altRule('mon-thu')]]] });
    for (const c of ['T48296945', 'T48296992']) expect(data.b.find((x) => x.c === c)).toBeUndefined();
  });
  it.skipIf(!city)('city.json carries the half weeks and the approved line; their lists run a month ahead at least', () => {
    expect(city.winter).toEqual({ from: ALTERNATE.from, to: ALTERNATE.to, start: 18, end: 24, semiweekly: { at: 18, alert: 17, days: [1, 4] } });
    expect(city.words.winterAfterpass).toBe('Side read from the City\'s tickets. The sign on your block wins.');
    for (const k of ['winterAfterpass', 'alerts', 'dataNotes']) expect(city.words[k]).not.toMatch(/[–—]|\btow/i);
    expect(Date.parse(ALTERNATE.to) - Date.now(), 'rebuild alternate parking: its Mondays and Thursdays run out').toBeGreaterThan(30 * 864e5);
  });
  it.skipIf(!data || !city)('the page reads an alternate side: Lafayette Ave\'s north side closed from 6 PM Monday to 6 PM Thursday', () => {
    const P = globalThis.makeCity(city);
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === 'T48289729'))) });
    const ws = P.winterSide(P.rowsOf(blocks[0]).filter((r) => r.blockside === 'North'));
    const at = (iso) => P.weekSide(ws.rules.flatMap((r) => r.dates), new Date(iso));
    expect(ws.parity).toBe('even');
    // noon EST on Tuesday December 15, 2026: closed since 6 PM Monday, until 6 PM Thursday
    expect(at('2026-12-15T17:00:00Z').closed).toMatchObject({ iso: '2026-12-14', next: '2026-12-17' });
    expect(at('2026-12-15T17:00:00Z').closed.end.toISOString()).toBe('2026-12-17T23:00:00.000Z');
    // from 6 PM Thursday: open until 6 PM Monday
    expect(at('2026-12-17T23:00:00Z').closed).toBe(null);
    expect(at('2026-12-17T23:00:00Z').next.start.toISOString()).toBe('2026-12-21T23:00:00.000Z');
    expect(P.weekAt(new Date('2026-12-15T17:00:00Z'))).toMatchObject({ state: 'week', park: 'mon-thu', iso: '2026-12-14' });
    expect(P.weekAt(new Date('2026-12-18T17:00:00Z'))).toMatchObject({ state: 'week', park: 'thu-mon', iso: '2026-12-17' });
  });
  it.skipIf(!data)('Elmwood Ave closes both sides; Kenmore Ave only Buffalo\'s even side; a street the layer lacks is there from the list', () => {
    expect(data.b.find((x) => x.c === '2659')).toMatchObject({ s: 'Elmwood Ave', l: 'North St - Summer St', o: 'R',
      d: [['L', 'West', [banRule()]], ['R', 'East', [banRule()]]] });
    const kenmore = data.b.find((x) => x.c === '4478');
    expect(kenmore.d).toEqual([['L', 'South', [banRule()]]]);   // the north side, odd numbers, is the Town of Tonawanda's
    expect(kenmore.o).toBe('R');
    const busti = data.b.filter((x) => x.s === 'Busti Ave');
    expect(busti.length).toBeGreaterThan(0);
    expect(busti.every((x) => /^T\d+$/.test(x.c) && x.d.length === 2)).toBe(true);
  });
  it.skipIf(!city)('city.json carries the fine, no tow, Open Data Buffalo\'s credit and its sources', () => {
    expect(city).toMatchObject({ id: 'buffalo', name: 'Buffalo', region: 'New York', tz: 'America/New_York', fine: '$50', tow: '', holidays: {}, holidayRule: 'all' });
    expect(city.credit).toMatch(/^Data from Open Data Buffalo/);
    expect(city.words.what).toBe('alternate parking');   // owner pick 2026-12-14: "Buffalo Alternate Parking Map | CURB"
    expect(city.sources.find((s) => /^Parking Summonses/.test(s.name)).license).toBe('Public Domain U.S. Government');
    expect(city.sources.find((s) => /^NFTA Route/.test(s.name)).license).toMatch(/free for public use/);
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts']) expect(city.words[k]).not.toMatch(/[–—]|\btow/i);
  });
  it.skipIf(!data || !city)('the page reads it: 1:30 to 7 AM every morning of the season, Christmas too, and nothing from April 2', () => {
    const P = globalThis.makeCity(city);
    const blocks = P.expand({ dates: data.dates, b: JSON.parse(JSON.stringify(data.b.filter((x) => x.c === '2659'))) });
    const east = P.rowsOf(blocks[0]).find((r) => r.cnnrightleft === 'R');
    const at = (iso) => P.core.nextSweep(east, new Date(iso));
    // 8 PM EST on Monday December 14, 2026: the ban starts 1:30 AM Tuesday and ends at 7
    expect(at('2026-12-15T01:00:00Z').start.toISOString()).toBe('2026-12-15T06:30:00.000Z');
    expect(at('2026-12-15T01:00:00Z').end.toISOString()).toBe('2026-12-15T12:00:00.000Z');
    expect(at('2026-12-24T23:00:00Z').start.toISOString()).toBe('2026-12-25T06:30:00.000Z');   // Christmas morning
    expect(at('2026-11-14T17:00:00Z').start.toISOString()).toBe('2026-11-15T06:30:00.000Z');   // the season's first morning
    expect(at('2027-04-01T05:00:00Z').start.toISOString()).toBe('2027-04-01T05:30:00.000Z');   // its last, in daylight time
    expect(at('2027-04-01T12:00:00Z').start.toISOString()).toBe('2027-11-15T06:30:00.000Z');   // then the next season
    expect(east.flags & 32).toBe(32);
  });
});
