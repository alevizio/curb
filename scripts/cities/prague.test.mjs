// scripts/cities/prague.mjs: TSK's block cleaning (LUK) and the paid zones (Golemio's TSK sections and tariffs) read into CURB's
// rules, with real rows from both.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { blockDates, cleanRule, segmentFinder, hourOf, tariffWindows, paidRules, sectionStreet, normName, titleCase, unnamed, holidaysOf,
  cityJson, joinRings, ZONE, ZONE_CS, FLAG, FINE, CLEAN } from './prague.mjs';

// LUK, Termíny údržby: block 95408587 (P6-D6, Kafkova and Generála Píky in Dejvice), cleaned 7 April and 5 October 2026
const DATES = [{ ID: 95408587, DAY_STRING: '2026-10-05' }, { ID: 95408587, DAY_STRING: '2026-04-07' }, { ID: 95408587, DAY_STRING: '2026-04-07' }];
// Golemio /v3/parking-tariffs, tsk_v2 tariff 01c0613f…: the blue zone of Praha 6 and 10 (P10-0105, Vršovická), 1 CZK a minute,
// 3 hours at most, Monday to Friday 0:00 to 6:00 and 8:00 to 24:00, not on public holidays (PH_off)
const pot = (list) => list.map(([day_in_week, start, end, ph]) => ({ day_in_week, start: start + ':00', end: end + ':00', ph }));
const band = (over) => ({ valid_from: '2022-06-21T08:11:02.000Z', valid_to: '2999-12-30T23:00:00.000Z', free_of_charge: false, ...over });
const ch = (charge, charge_type, periods, interval = 60) => ({ charge, charge_type, charge_interval: charge_type === 'other' ? interval : null,
  valid_from: '2022-06-21T08:11:02.000Z', valid_to: '2999-12-30T23:00:00.000Z', periods_of_time: pot(periods) });
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr'];
const BLUE = { id: '01c0613f-8f37-4b42-83f2-a763e4f63e2a', charge_bands: [band({ maximum_duration: 10800, charges: [
  ch('1', 'other', WEEK.map((d) => [d, '00:00', '05:59', 'PH_off'])), ch('1', 'other', WEEK.map((d) => [d, '08:00', '23:59', 'PH_off'])),
  ch('180', 'maximum', [...WEEK, 'Sa', 'Su'].map((d) => [d, '00:00', '23:59', 'PH_off']))] })] };
// tariff 2c6e4a09…: the violet zone of Praha 4 (P4-0101, Otakarova), 20 CZK an hour, 12 hours at most, Monday to Friday 8 to 20,
// on public holidays too (the same periods PH_only)
const VIOLET = { id: '2c6e4a09-9d3a-457d-a565-81f3d6f8f55f', charge_bands: [band({ maximum_duration: 43200, charges: [
  ch('0.3333333333333333', 'other', [...WEEK.map((d) => [d, '08:00', '19:59', 'PH_off']), ...WEEK.map((d) => [d, '08:00', '19:59', 'PH_only'])])] })] };

describe('block cleaning', () => {
  it('lists a block\'s dates once each, in order', () => expect(blockDates(DATES)).toEqual(['2026-04-07', '2026-10-05']));
  it('gives a side a rule on its block\'s listed dates, 8 to 15, that a holiday never stops and that can remove a car', () => {
    expect(CLEAN).toEqual({ from: 8, to: 15 });
    expect(cleanRule(95408587)).toEqual([-1, 8, 15, 0, 0, 3, 'luk95408587']);
    expect(cleanRule(95408587)[5] & FLAG.NOT_SUSPENDED).toBe(1);
    expect(cleanRule(95408587)[5] & FLAG.TOW).toBe(2);
  });
  it('finds a segment in TSK\'s street network by its street and crossings, in either order, else along its street', () => {
    const net = [
      { STREETNUMBER: 9083, CROSSING1: 2386000, CROSSING2: 53777000, paths: [[[14.38, 50.1], [14.381, 50.1]]] },
      { STREETNUMBER: 9083, CROSSING1: 2385000, CROSSING2: 2391000, paths: [[[14.382, 50.1], [14.383, 50.1]]] },
      { STREETNUMBER: 9083, CROSSING1: 2391000, CROSSING2: 2320012, paths: [[[14.383, 50.1], [14.384, 50.1]]] },
      { STREETNUMBER: 1902, CROSSING1: 2320012, CROSSING2: 2379000, paths: [[[14.384, 50.1], [14.385, 50.1]]] },
    ];
    const find = segmentFinder(net);
    // KAFKOVA, "NN3788 - GENERÁLA PÍKY": the network's segment, crossings the other way round
    expect(find({ STREETNUMBER: 9083, CROSSING1: 53777000, CROSSING2: 2386000 })).toEqual({ how: 'exact', paths: net[0].paths });
    // KAFKOVA, "GENERÁLA PÍKY - KAFKOVA" (2385000 to 2320012): split in two in the network since, joined along the same street
    const p = find({ STREETNUMBER: 9083, CROSSING1: 2385000, CROSSING2: 2320012 });
    expect(p.how).toBe('path');
    expect(p.paths).toHaveLength(2);
    // never through another street, and nothing where the crossings don't connect
    expect(find({ STREETNUMBER: 9083, CROSSING1: 2385000, CROSSING2: 2379000 })).toBeNull();
  });
  it('knows TSK\'s unnamed streets', () => {
    expect(unnamed('NN2074')).toBe(true); expect(unnamed('NN 3788')).toBe(true); expect(unnamed('KAFKOVA')).toBe(false);
  });
});

describe('paid zones', () => {
  it('reads a tariff\'s ends as the signs give them: "05:59" ends at 6, "23:59" at 24, "07:29" at 7:30', () => {
    expect(hourOf('08:00:00')).toBe(8); expect(hourOf('05:59:00', true)).toBe(6); expect(hourOf('23:59:00', true)).toBe(24);
    expect(hourOf('07:29:00', true)).toBe('7:30'); expect(hourOf('00:00:00')).toBe(0); expect(hourOf('19:59:00', true)).toBe(20);
  });
  it('reads a blue zone tariff: 60 CZK an hour, 3 hours, two windows a weekday, stopped by holidays', () => {
    const tw = tariffWindows(BLUE, '2026-12-18T12:00:00Z');
    expect(tw.max).toBe(180);
    expect(tw.windows).toHaveLength(10);
    expect(tw.windows.slice(0, 2)).toEqual([{ dow: 1, from: 0, to: 6, rate: 60, hol: false }, { dow: 1, from: 8, to: 24, rate: 60, hol: false }]);
    expect(tw.windows.some((w) => w.dow === 6 || w.dow === 0)).toBe(false);
  });
  it('reads a violet zone tariff that charges on public holidays too, and joins windows that meet', () => {
    const tw = tariffWindows(VIOLET, '2026-12-18T12:00:00Z');
    expect(tw).toEqual({ max: 720, windows: WEEK.map((_, i) => ({ dow: i + 1, from: 8, to: 20, rate: 20, hol: true })) });
    const two = { charge_bands: [band({ maximum_duration: 3600, charges: [ch('1', 'other', [['Mo', '08:00', '19:59', 'PH_off']]), ch('1', 'other', [['Mo', '20:00', '23:59', 'PH_off']])] })] };
    expect(tariffWindows(two, '2026-12-18T12:00:00Z').windows).toEqual([{ dow: 1, from: 8, to: 24, rate: 60, hol: false }]);
  });
  it('says why a tariff can\'t be shown', () => {
    expect(tariffWindows({ charge_bands: [] }, '2026-12-18T12:00:00Z').why).toMatch(/0 charge bands/);
    expect(tariffWindows({ charge_bands: [band({ free_of_charge: true, charges: [] })] }, '2026-12-18T12:00:00Z').why).toBe('free of charge');
    const free = { charge_bands: [band({ maximum_duration: 3600, charges: [ch('0', 'other', [['Mo', '07:00', '17:59', 'PH_off']])] })] };
    expect(tariffWindows(free, '2026-12-18T12:00:00Z').why).toMatch(/free period/);
    // a band no longer in force is ignored
    const old = { charge_bands: [band({ valid_to: '2020-01-01T00:00:00.000Z', charges: [] })] };
    expect(tariffWindows(old, '2026-12-18T12:00:00Z').why).toMatch(/0 charge bands/);
  });
  it('writes a paid side\'s rules with their rate, longest stay and zone, flagged paid (and holidays where they charge)', () => {
    const paid = {}, rules = paidRules('violet', tariffWindows(VIOLET, '2026-12-18T12:00:00Z'), paid);
    expect(rules[0]).toEqual([1, 8, 20, 31, 0, 129, 0, 'v20-720']);
    expect(paid).toEqual({ 'v20-720': { rate: 'CZK 20', max: 720, zone: ZONE.violet.line } });
    const blue = paidRules('blue', tariffWindows(BLUE, '2026-12-18T12:00:00Z'), paid);
    expect(blue[0]).toEqual([1, 0, 6, 31, 0, 128, 0, 'b60-180']);
    expect(paid['b60-180']).toEqual({ rate: 'CZK 60', max: 180, zone: ZONE.blue.line });
  });
  it('words each zone as parking.praha.eu does, in English and Czech', () => {
    expect(ZONE.orange.line).toMatch(/long-term permits don't apply/);
    for (const z of Object.values(ZONE)) expect(ZONE_CS[z.line]).toMatch(/zóna/);
  });
  it('reads a section\'s street from its name, without the unnamed street in brackets', () => {
    expect(sectionStreet({ name: 'P10-0105; Vršovická' })).toBe('Vršovická');
    expect(sectionStreet({ name: 'P10-0423; Vinohradská (NN4558)' })).toBe('Vinohradská');
    expect(sectionStreet({ name: 'P1-0001', address: { street_address: 'U Bruských kasáren' } })).toBe('U Bruských kasáren');
  });
});

describe('names', () => {
  it('matches TSK\'s names to OpenStreetMap\'s: capitals, accents and abbreviations aside', () => {
    expect(normName('GENERÁLA PÍKY')).toBe(normName('Generála Píky'));
    expect(normName('NÁM. MÍRU')).toBe(normName('náměstí Míru'));
    expect(normName('NÁBŘ. KPT. JAROŠE')).toBe(normName('nábřeží Kapitána Jaroše'));
    expect(normName('Vinohradská')).toBe('vinohradska');
  });
  it('writes TSK\'s capitals readably in the report (the map\'s names are OpenStreetMap\'s)', () => {
    expect(titleCase('GENERÁLA PÍKY')).toBe('Generála Píky');
    expect(titleCase('NA PAHOUBCE')).toBe('Na Pahoubce');
  });
});

describe('the City\'s facts', () => {
  it('knows the Czech Republic\'s public holidays, Easter\'s included', () => {
    const h = holidaysOf([2026, 2027]);
    expect(Object.keys(h)).toHaveLength(26);
    expect(h['2026-04-03']).toBe('Good Friday'); expect(h['2026-04-06']).toBe('Easter Monday');
    expect(h['2027-03-26']).toBe('Good Friday'); expect(h['2027-03-29']).toBe('Easter Monday');
    expect(h['2026-09-28']).toBe('Czech Statehood Day'); expect(h['2026-12-24']).toBe('Christmas Eve');
  });
  it('writes the fine the English way, and the city\'s languages', () => {
    expect(FINE).toBe('CZK 1,500');
    const c = cityJson({ bounds: [[50, 14.3], [50.1, 14.6]], fetched: {}, holidays: holidaysOf([2026, 2027]) });
    expect(c.languages).toEqual(['cs', 'en']);
    expect(c.words_cs.name).toBe('Praha');
    expect(c.tz).toBe('Europe/Prague');
    expect(c.kinds).toBe(true);
    // every English sentence has its Czech
    for (const k of Object.keys(c.words)) if (!['what', 'tagline'].includes(k)) expect(c.words_cs[k], k).toBeTruthy();
    for (const s of c.sources) expect(c.words_cs.pages[s.name], s.name).toBeTruthy();
  });
  it('joins a boundary\'s outer ways into rings', () => {
    const rings = joinRings([[[0, 0], [1, 0]], [[1, 1], [1, 0]], [[1, 1], [0, 1], [0, 0]]]);
    expect(rings).toHaveLength(1);
    expect(rings[0][0]).toEqual(rings[0][rings[0].length - 1]);
  });
});

// The built data (data/prague/), once the build has run: its holidays reach a year ahead, every listed rule names a list and every
// paid rule an entry of `paid`
const SEG = new URL('../../data/prague/segments.json', import.meta.url), CITY = new URL('../../data/prague/city.json', import.meta.url);
describe.runIf(fs.existsSync(SEG) && fs.existsSync(CITY))('the built data', () => {
  const seg = JSON.parse(fs.readFileSync(SEG, 'utf8')), city = JSON.parse(fs.readFileSync(CITY, 'utf8'));
  it('lists the holidays through next year (rebuild with the next year\'s before they run out)', () => {
    const last = Object.keys(city.holidays).sort().pop();
    expect(last >= `${new Date().getUTCFullYear()}-12-26` || new Date().toISOString().slice(5, 10) < '09-01').toBe(true);
    expect(Object.keys(city.holidays).some((d) => d.startsWith(String(new Date().getUTCFullYear() + (new Date().getUTCMonth() >= 8 ? 1 : 0))))).toBe(true);
  });
  it('has every rule well formed', () => {
    expect(seg.b.length).toBeGreaterThan(1000);
    for (const b of seg.b) for (const [lr, label, rules] of b.d) {
      expect(['L', 'R']).toContain(lr);
      expect(label).toMatch(/ side$/);
      for (const r of rules) {
        if (r[0] === -1) { expect(seg.dates[r[6]], `${b.c} ${r[6]}`).toBeTruthy(); expect(r.slice(1, 6)).toEqual([8, 15, 0, 0, 3]); }
        else { expect(r[5] & FLAG.PAID).toBe(128); expect(seg.paid[r[7]], `${b.c} ${r[7]}`).toBeTruthy(); }
      }
      // a side is all paid or all cleaning: the page has no view for both
      expect(rules.every((r) => r[5] & FLAG.PAID) || rules.every((r) => r[0] === -1)).toBe(true);
    }
  });
  it('marks the file as OpenStreetMap\'s, under the ODbL', () => expect(seg._meta.license).toMatch(/ODbL/));
});
