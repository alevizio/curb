// Tests for the Rotterdam build (scripts/cities/rotterdam.mjs, scripts/cities/dutch-zones.mjs): the City's holidays from its decrees,
// the register's special days against them, and real blocks of data/rotterdam/segments.json against the Nadere regels parkeerregulering
// en parkeerbelastingen 2027 (gmb-2026-567243), whose annex gives every street's hours and price.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { FREE, AS_SUNDAY, HOLIDAYS, MARKETS, specialDaysCheck, cityJson } from './rotterdam.mjs';

const data = JSON.parse(fs.readFileSync(new URL('../../data/rotterdam/segments.json', import.meta.url), 'utf8'));
const city = JSON.parse(fs.readFileSync(new URL('../../data/rotterdam/city.json', import.meta.url), 'utf8'));
const report = JSON.parse(fs.readFileSync(new URL('../../data/rotterdam/report.json', import.meta.url), 'utf8'));
const side = (c, lr) => data.b.find((b) => b.c === c).d.find((d) => d[0] === lr)[2];
const priced = (rules) => [...new Set(rules.map((r) => r[7]))].map((k) => data.paid[k]);

describe('the City\'s holidays', () => {
  it('2026: four free days and fourteen charged as a Sunday (Tarievenoverzicht 2026 art. 7); 2027: two, as a Sunday (Nadere regels 2027 art. 21)', () => {
    expect(Object.keys(FREE)).toEqual(['2026-01-01', '2026-04-05', '2026-05-24', '2026-12-25']);
    expect(Object.keys(AS_SUNDAY).filter((d) => d < '2027')).toHaveLength(14);
    expect(Object.keys(AS_SUNDAY).filter((d) => d >= '2027')).toEqual(['2027-01-01', '2027-12-25']);
    expect(HOLIDAYS['2026-12-26']).toBe('Boxing Day');
    expect(city.holidays).toEqual({ '2027-01-01': "New Year's Day", '2027-12-25': 'Christmas Day' });   // from the build's --as-of on
  });
  it('the days charged as a Sunday get each paid side\'s Sunday hours, as rules on those dates', () => {
    expect(data.dates.sundays).toEqual(['2027-01-01', '2027-12-25']);
    expect(side('n600360933', 'R')).toContainEqual([-1, 12, 23, 0, 0, 129, 'sundays', 'p2']);
  });
  it('the register agrees but for Summer Carnival 2026 (RDW 25 July, the decree 26 July)', () => {
    const days = [...Object.keys(FREE).map((d) => ({ datespecialday: d.replace(/-/g, ''), namespecialday: 'FEEST GRAT' })),
      ...Object.keys(AS_SUNDAY).map((d) => ({ datespecialday: (d === '2026-07-26' ? '2026-07-25' : d).replace(/-/g, ''), namespecialday: 'FEEST ZOND' })),
      { datespecialday: '20261220', namespecialday: 'VOETBAL1430' }];
    expect(specialDaysCheck(days).differ).toEqual(['2026-07-25: the City nothing, RDW sunday', '2026-07-26: the City sunday, RDW nothing']);
  });
  // the list runs to Christmas 2027: from 1 December 2027 this fails until the City's 2028 days are typed in (its Nadere regels 2028)
  it('lists next year\'s days before this year ends', () => {
    const today = new Date().toISOString().slice(0, 10), year = +today.slice(0, 4);
    if (today.slice(5) >= '12-01') expect(Object.keys(HOLIDAYS).some((d) => +d.slice(0, 4) === year + 1), `Rotterdam's ${year + 1} holidays`).toBe(true);
    expect(Object.keys(HOLIDAYS).some((d) => +d.slice(0, 4) >= year), `Rotterdam's ${year} holidays`).toBe(true);
  });
});

describe('real blocks against the City\'s 2027 annex', () => {
  it('Witte de Withstraat (centre): €7.32, Monday to Thursday 9 to 23, Friday and Saturday 9 to 1, Sunday 12 to 23', () => {
    const r = side('n600360933', 'R');
    expect(r.filter((x) => x[0] >= 0)).toEqual([[0, 12, 23, 31, 0, 128, 0, 'p2'], [1, 9, 23, 31, 0, 128, 0, 'p2'], [2, 9, 23, 31, 0, 128, 0, 'p2'],
      [3, 9, 23, 31, 0, 128, 0, 'p2'], [4, 9, 23, 31, 0, 128, 0, 'p2'], [5, 9, 1, 31, 0, 128, 0, 'p2'], [6, 9, 1, 31, 0, 128, 0, 'p2']]);
    expect(priced(r)).toEqual([{ rate: '€7.32' }]);
  });
  it('Nieuwe Binnenweg 2 (Delfshaven, a Stop & Shop zone): €0.20 the first half hour, then €5.08 an hour', () => {
    expect(priced(side('n181272044', 'L'))).toEqual([{ rate: '€5.08', zone: 'Stop & Shop: €0.20 the first half hour' }]);
    expect(city.words_nl.zones['Stop & Shop: €0.20 the first half hour']).toBe('Stop & Shop: € 0,20 het eerste half uur');
  });
  it('Sportlaan (IJsselmonde): €3.04, Monday to Saturday 9 to 23, Sunday 12 to 23', () => {
    expect(side('n192267020', 'L').filter((x) => x[0] >= 0).map((x) => x.slice(0, 3))).toEqual([[0, 12, 23], [1, 9, 23], [2, 9, 23], [3, 9, 23], [4, 9, 23], [5, 9, 23], [6, 9, 23]]);
    expect(priced(side('n192267020', 'L'))).toEqual([{ rate: '€3.04' }]);
  });
});

// the weekly markets (Marktreglement Rotterdam 2025, gmb-2025-268851, art. 2): parking is banned on a market's stretch around the
// market, hours the register prices as paid, so the sides there are left out (dutch-zones.mjs marketOf)
describe('the weekly markets', () => {
  const leftOut = Object.fromEntries((report.markets?.leftOut || []).map((x) => [x.market, x.sides]));
  it('are the reglement\'s fourteen, each with its days and a place', () => {
    expect(MARKETS.map((m) => m.name.split(' (')[0])).toEqual(['Binnenrotte', 'Eendrachtsplein', 'Afrikaanderplein', 'Visserijplein', 'Noordplein', 'IJsselmonde',
      'Prins Alexander', 'Zuidwijk', 'Hoogvliet', 'Ommoord', 'Schiebroek', 'Overschie', 'Hoek van Holland', 'Rozenburg']);
    for (const m of MARKETS) { expect(m.when).toMatch(/day/); expect(m.streets.length).toBeGreaterThan(0); expect(m.at).toHaveLength(2); expect(m.within).toBeGreaterThanOrEqual(150); }
    expect(report.markets.sources).toHaveLength(2);
    expect(Object.keys(leftOut)).toEqual(MARKETS.map((m) => m.name));
  });
  it('leave out the Binnenrotte\'s, Eendrachtsplein\'s, Afrikaanderplein\'s, Visserijplein\'s, Noordplein\'s and Herenwaard\'s paid sides, and no other', () => {
    for (const c of ['n185275035', 'n600727712', 'n600909856', 'n188270056', 'n185276109', 'n601753357', 'n600361135', 'n194267070']) expect(data.b.find((b) => b.c === c), c).toBeUndefined();
    for (const name of ['Binnenrotte', 'Eendrachtsplein', 'Afrikaanderplein', 'Noordplein', 'Herenwaard']) expect(data.b.find((b) => b.s === name), name).toBeUndefined();
    expect(leftOut['Binnenrotte (Centrummarkt)']).toHaveLength(2);
    expect(leftOut['Noordplein']).toHaveLength(13);
    expect(leftOut['IJsselmonde (Herenwaard)']).toHaveLength(3);
    // the Visserijplein's kerbs bear its neighbours' names (its signs ban parking there on market days); across Gijsingstraat it stays paid.
    // A block renumbered in the road file fails here: find its new id
    expect(leftOut['Visserijplein']).toEqual(expect.arrayContaining(['Gijsingstraat (n600226898 R)', 'Jan Kobellstraat (n600226932 R)', 'Grote Visserijstraat (n179272086 R)']));
    expect(leftOut['Visserijplein']).toHaveLength(MARKETS.flatMap((m) => m.kerbs || []).length);
    expect(data.b.find((b) => b.c === 'n600226898').d.map(([lr]) => lr)).toEqual(['L']);
    // a market whose square has no paid side costs nothing
    expect(leftOut['Zuidwijk (Asterlo)']).toEqual([]);
    expect(Object.values(leftOut).flat()).toHaveLength(25);
  });
});

describe('the build', () => {
  it('is the 2027 rules (the register\'s rows in force on 1 January 2027): rebuild without --as-of from then on', () => {
    expect(data._meta.asOf).toBe('2027-01-01');
    expect(Object.values(data.paid).map((p) => p.rate).flat().sort()).toEqual(expect.arrayContaining(['€3.04', '€5.08', '€7.32']));
  });
  it('draws paid sides only, each with a rule, and says what it covers', () => {
    for (const b of data.b) for (const [, , rules] of b.d) { expect(rules.length).toBeGreaterThan(0); expect(rules.every((r) => r[5] & 128)).toBe(true); }
    const c = cityJson({ bounds: [[0, 0], [1, 1]], neighborhoods: [], areas: [], fetched: {} });
    expect(c.covers).toEqual(['Paid parking areas']);
    expect(c.words.dataNotes).toMatch(/^CURB's Rotterdam covers the City's paid parking areas\./);
    expect(c.words.title.length).toBeLessThanOrEqual(60);
  });
});
