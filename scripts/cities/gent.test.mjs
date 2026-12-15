// Tests for the Gent build (scripts/cities/gent.mjs): what a bay is by its regime and type (the City's table "Metadata
// Straatparkeren PTypes"), its zone's hours (the City's page "Parkeertarieven op straat", 15 December 2026), and the City's road
// segments; and the temporary bans the page reads live (lib/gent-bans.js).
import { describe, it, expect } from 'vitest';
import { bayUse, bayWeek, ZONES, gentSegments, cityJson } from './gent.mjs';
import { ST } from './dutch-curbs.mjs';
import '../../lib/sweep-core.js';
import '../../lib/gent-bans.js';

const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;

describe('a bay by its regime and type', () => {
  it('a red or orange zone bay is paid every day 9 to 23, a yellow or green one Monday to Saturday 9 to 19', () => {
    const red = bayWeek({ pregime: '1', ptype: 100, zone: 'TARROOD' }), green = bayWeek({ pregime: '4', ptype: 400, zone: 'TARGROEN' });
    expect(red.slots[at(0, 22)]).toBe(ST.PAID);
    expect(red.slots[at(0, 23)]).toBe(ST.FREE);
    expect(green.slots[at(6, 18)]).toBe(ST.PAID);
    expect(green.slots[at(6, 19)]).toBe(ST.FREE);
    expect(green.slots[at(0, 12)]).toBe(ST.FREE);
    expect(ZONES.TARGROEN.holidays).toBe(true);
    expect(ZONES.TARROOD.holidays).toBe(false);
  });
  it('a residents\' bay is permit holders only at every hour, a reserved bay no parking, a blue zone bay a time limit', () => {
    expect(bayWeek({ pregime: '6', ptype: 600, zone: 'NVT' }).slots.every((s) => s === ST.PERMIT)).toBe(true);
    expect(bayUse({ pregime: '7', ptype: 810 }).use).toBe('no');   // disabled drivers
    expect(bayUse({ pregime: '7', ptype: 835 }).use).toBe('no');   // car sharing
    expect(bayUse({ pregime: '7', ptype: 816 }).use).toBe('limited');   // kortparkeren
    expect(bayUse({ pregime: '7', ptype: 797 }).use).toBe('other');   // a market's hours, which the data doesn't give
    expect(bayUse({ pregime: '0', ptype: 1 }).use).toBe('limited');
    expect(bayUse({ pregime: '5', ptype: 500 }).use).toBe('free');
  });
});

describe('the City\'s road segments', () => {
  it('keeps named roads, never paths or private roads, and joins their ends by place', () => {
    const f = (frc, name = 'Veldstraat', coords = [[3.7220, 51.0500], [3.7230, 51.0510]]) => ({ properties: { wegsegid: 'WEGO000001', straatnaam: name, crabcode: '70001', frc_omschrijving: frc, pcode_rechts: '9000' }, geometry: { type: 'LineString', coordinates: coords } });
    const s = gentSegments({ features: [f('Local Road'), f('Path'), f('Private roads')] });
    expect(s.length).toBe(1);
    expect(s[0].crab).toBe('70001');
    expect(s[0].a).toBe(gentSegments({ features: [f('Local Road', 'Veldstraat', [[3.722000001, 51.05], [3.723, 51.051]])] })[0].a);
  });
  it('says the City\'s facts for the page in Flemish Dutch, with Belgium\'s holidays', () => {
    const c = cityJson({ bounds: [[51, 3.6], [51.1, 3.8]], fetched: {}, holidays: {}, neighborhoods: [] });
    expect(c.languages).toEqual(['nl-BE', 'en']);
    expect(c.tz).toBe('Europe/Brussels');
    expect(c.suspensions.script).toBe('gent-bans');
    expect(c.words_nl.afterpass).toMatch(/bewonerskaart/);
    expect(c.fine).toBe('€108');
  });
});

describe('the temporary bans on a street (lib/gent-bans.js)', () => {
  const tz = globalThis.makeTimeCore({ tz: 'Europe/Brussels' });
  Object.assign(globalThis, { sfParts: tz.parts, sfWallToInstant: tz.wallToInstant });
  const block = { c: 'WEGO000001', s: 'Veldstraat', g: [[3.7200, 51.0500], [3.7220, 51.0500]], d: [['L', 'North side', []], ['R', 'South side', []]] };
  const row = (over = {}) => ({ dossierid: 96525, status: 'Aanvaard', sdatum: '14/12/2026', startuur: '07:00', edatum: '18/12/2026', einduur: '17:00', type: 'werfwagen',
    geometry: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[3.7205, 51.05004], [3.7210, 51.05004], [3.7210, 51.05007], [3.7205, 51.05007], [3.7205, 51.05004]]] } }, ...over });
  it('puts a ban on the side of the street it lies, with its dates and hours', () => {
    const [b] = globalThis.gentBans.fromRows([row()], block);
    expect(b.p.side).toBe('North side');
    expect(b.p.kind).toBe('worksite vehicles only');
    const now = new Date('2026-12-15T10:00:00Z');
    expect(globalThis.towLine(b.p, now)).toBe('Temporary no parking · now until Fri Dec 18 · 7 AM to 5 PM · north side');
    expect(globalThis.towPick([b], 'North side', now).main).toBe(b);
  });
  it('leaves out a ban that is over, or more than 3 days off, and one on another street', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    const old = globalThis.gentBans.fromRows([row({ sdatum: '01/12/2026', edatum: '10/12/2026' })], block);
    const later = globalThis.gentBans.fromRows([row({ sdatum: '28/12/2026', edatum: '30/12/2026' })], block);
    expect(globalThis.towPick(old, 'North side', now)).toBe(null);
    expect(globalThis.towPick(later, 'North side', now)).toBe(null);
    const away = row({ geometry: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[3.7300, 51.0600], [3.7301, 51.0600], [3.7301, 51.0601], [3.7300, 51.0600]]] } } });
    expect(globalThis.gentBans.fromRows([away], block)).toEqual([]);
  });
});
