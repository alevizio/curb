// Tests for the Utrecht build (scripts/cities/utrecht.mjs, scripts/cities/dutch-zones.mjs): the card's zones (the Verordening
// parkeerbelastingen 2027's A1, A2 and BC), holidays that change nothing, and real blocks of data/utrecht/segments.json against the
// City's hours from 1 January 2027 (gmb-2026-558915: "rayon 1, 2, 9: maandag t/m zaterdag van 07.00 tot 01.00 uur en zondagen van 09.00
// tot 23.00 uur, rayon 3, 4, 5, 8: maandag t/m zondag van 09.00 tot 23.00 uur") and prices (gmb-2026-537252: A1 € 8,30, A2 € 7,19, BC € 5,53).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { ZONES, zoneOf, HOLIDAYS, MARKETS, cityJson } from './utrecht.mjs';

const data = JSON.parse(fs.readFileSync(new URL('../../data/utrecht/segments.json', import.meta.url), 'utf8'));
const city = JSON.parse(fs.readFileSync(new URL('../../data/utrecht/city.json', import.meta.url), 'utf8'));
const report = JSON.parse(fs.readFileSync(new URL('../../data/utrecht/report.json', import.meta.url), 'utf8'));
const side = (c, lr) => data.b.find((b) => b.c === c).d.find((d) => d[0] === lr)[2];
const priced = (rules) => [...new Set(rules.map((r) => r[7]))].map((k) => data.paid[k]);
const hours = (rules) => rules.map((r) => r.slice(0, 3));

describe('the zones on the card', () => {
  it('names a side\'s zone by its paid areas\' tariff group, and none where they differ', () => {
    expect(ZONES).toEqual({ TAR01: 'Zone A1', TAR02: 'Zone A2', TAR03: 'Zone BC' });
    expect(zoneOf([{ fares: ['TAR02'] }, { fares: ['TAR02'] }])).toBe('Zone A2');
    expect(zoneOf([{ fares: ['TAR02'] }, { fares: ['TAR03'] }])).toBe('');
  });
});

describe('holidays', () => {
  it('change nothing: every paid rule runs on them too (the City: "Er is geen uitzondering meer voor betaald parkeren op feestdagen")', () => {
    for (const b of data.b) for (const [, , rules] of b.d) expect(rules.every((r) => r[5] === 129)).toBe(true);
    expect(city.holidays).toEqual({});   // as Den Haag's: the pages say the City names no holidays for parking
    expect(Object.keys(HOLIDAYS).filter((d) => d.startsWith('2027'))).toContain('2027-04-27');
  });
});

describe('real blocks against the City\'s 2027 hours and prices', () => {
  it('Oudegracht (zone A1): Monday to Saturday 7 to 1, Sunday 9 to 23, €8.30', () => {
    const r = side('n273310044', 'L');
    expect(hours(r)).toEqual([[0, 9, 23], [1, 7, 1], [2, 7, 1], [3, 7, 1], [4, 7, 1], [5, 7, 1], [6, 7, 1]]);
    expect(priced(r)).toEqual([{ rate: '€8.30', zone: 'Zone A1' }]);
  });
  it('Kanaalstraat (Lombok, zone A2): every day 9 to 23, €7.19', () => {
    const r = side('n269311047', 'L');
    expect(hours(r)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 9, 23]));
    expect(priced(r)).toEqual([{ rate: '€7.19', zone: 'Zone A2' }]);
  });
  it('zone BC at an area\'s own hours: the Schildersbuurt Monday to Saturday 9 to 21, Grauwaart weekday mornings 6 to 11', () => {
    expect(hours(side('n275310089', 'R'))).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 9, 21]));
    expect(hours(side('n264313027', 'L'))).toEqual([1, 2, 3, 4, 5].map((d) => [d, 6, 11]));
    expect(priced(side('n264313027', 'L'))).toEqual([{ rate: '€5.53', zone: 'Zone BC' }]);
  });
  it('a shopping street\'s longest stay: 9 hours (Amsterdamsestraatweg\'s winkelgebied)', () => {
    expect(Object.values(data.paid)).toContainEqual({ rate: '€5.53', max: 540, zone: 'Zone BC' });
  });
});

// the weekly markets (Inrichtingsplan markten gemeente Utrecht, gmb-2024-484501, art. 1): Breedstraat's sign bans parking from Friday
// 7 PM to Saturday 4 PM for the Saturday market, with towing, hours the register prices as paid, so the sides on a market's stretch
// are left out (dutch-zones.mjs marketOf)
describe('the weekly markets', () => {
  const leftOut = Object.fromEntries((report.markets?.leftOut || []).map((x) => [x.market, x.sides]));
  it('are the Inrichtingsplan\'s eleven, each with its days and a place', () => {
    expect(MARKETS.map((m) => m.name.split(' (')[0])).toEqual(['Vredenburg', 'Breedstraat', 'Janskerkhof', 'Oudegracht', 'Hoograven', 'Ondiep', 'Overvecht', 'Kanaleneiland',
      'Vleuten', 'Parkwijk', 'Leidsche Rijn Centrum']);
    for (const m of MARKETS) { expect(m.when).toMatch(/day/); expect(m.streets.length).toBeGreaterThan(0); expect(m.at).toHaveLength(2); expect(m.within).toBe(150); }
    expect(report.markets.sources).toHaveLength(2);
    expect(Object.keys(leftOut)).toEqual(MARKETS.map((m) => m.name));
  });
  it('leave out Breedstraat (U2), the Janskerkhof, the Smaragdplein and the Plantage, and keep the Oudegracht\'s sides far from its flower market (U1)', () => {
    for (const name of ['Breedstraat', 'Janskerkhof', 'Smaragdplein', 'Plantage']) expect(data.b.find((b) => b.s === name), name).toBeUndefined();
    expect(data.b.find((b) => b.c === 'n273312079')).toBeUndefined();
    expect(data.b.find((b) => b.c === 'n273310044')).toBeDefined();
    expect(leftOut['Breedstraat (Lapjesmarkt)']).toHaveLength(7);
    expect(leftOut['Janskerkhof (flowers)']).toHaveLength(2);
    expect(leftOut['Oudegracht (flowers)']).toEqual([]);
    expect(leftOut['Vredenburg']).toEqual([]);
    expect(Object.values(leftOut).flat()).toHaveLength(23);
  });
});

describe('the build', () => {
  it('is the 2027 rules (the register\'s rows in force on 1 January 2027): rebuild without --as-of from then on', () => expect(data._meta.asOf).toBe('2027-01-01'));
  it('says what it covers', () => {
    const c = cityJson({ bounds: [[0, 0], [1, 1]], neighborhoods: [], fetched: {} });
    expect(c.covers).toEqual(['Paid parking zones']);
    expect(c.words.dataNotes).toMatch(/^CURB's Utrecht covers the City's paid parking zones\./);
    expect(c.words.title.length).toBeLessThanOrEqual(60);
  });
});
