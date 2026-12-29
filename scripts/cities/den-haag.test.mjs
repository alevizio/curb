// Tests for the Den Haag build (scripts/cities/den-haag.mjs): the City's words for hours, a spot's week from its records (one per
// regime), and what each type means for a car without a permit. Rows are real ones from the City's Parkeerplekken,
// Parkeertariefgebieden and Parkeervergunninggebieden (data.overheid.nl, CC0, 15 December 2026).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseDutchHours, spotWeek, recordWindow, USE, paidAreas } from './den-haag.mjs';
import { ST, SLOTS } from './dutch-curbs.mjs';

const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;
const days = (flags) => Object.fromEntries(['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'].map((d, i) => [d, flags[i] === '1' ? 'Ja' : 'Nee']));
const rec = (type, flags, van, tot) => ({ type_parkeerplek: type, ...days(flags), van, tot });
const weekOf = (fn) => { const w = new Uint8Array(SLOTS); for (let i = 0; i < SLOTS; i++) w[i] = fn(Math.floor(i / 96), (i % 96) / 4) ? 1 : 0; return w; };

describe('the City\'s words for hours', () => {
  it('reads a paid area\'s and a permit area\'s hours', () => {
    expect(parseDutchHours('Maandag tot en met zaterdag van 9.00 - 24.00 uur, zondag van 13.00 - 24.00 uur'))
      .toEqual([{ days: [1, 2, 3, 4, 5, 6], from: 540, to: 1440 }, { days: [0], from: 780, to: 1440 }]);
    expect(parseDutchHours('Maandag tot en met vrijdag van 09.00 tot 17.00 uur; tarief €2,75 per uur'))
      .toEqual([{ days: [1, 2, 3, 4, 5], from: 540, to: 1020 }]);
  });
  it('reads days in a list, and a window into the next morning', () => {
    expect(parseDutchHours('Maandag, woensdag, vrijdag en zaterdag van 9.00 - 24.00 uur en dinsdag, donderdag en zondag van 18.00 - 24.00 uur'))
      .toEqual([{ days: [1, 3, 5, 6], from: 540, to: 1440 }, { days: [2, 4, 0], from: 1080, to: 1440 }]);
    expect(parseDutchHours('vrijdag van 9.00 tot zaterdag 02.00 uur')).toEqual([{ days: [5], from: 540, to: 120 }]);
  });
  it('returns null for words it can\'t read', () => expect(parseDutchHours('De regeling is geldig binnen de lichtblauwe lijnen')).toBe(null));
});

describe('a spot\'s week', () => {
  const paid = weekOf((d, h) => d >= 1 && d <= 6 && h >= 9);   // Monday to Saturday 9 to 24
  it('an electric car\'s spot by day is an ordinary spot at night, its records joined', () => {
    const w = spotWeek([rec('Elektrische auto', '1111111', '10:00', '22:00'), rec('Parkeergelegenheid', '1111111', '00:00', '10:00'), rec('Parkeergelegenheid', '1111111', '22:00', '24:00')], paid);
    expect(w.slots[at(2, 12)]).toBe(ST.NO);
    expect(w.slots[at(2, 9, 30)]).toBe(ST.PAID);
    expect(w.slots[at(2, 23)]).toBe(ST.PAID);
    expect(w.slots[at(0, 23)]).toBe(ST.FREE);
  });
  it('a loading spot is no parking in its hours; an ordinary spot in a permit area\'s other hours is permit holders only', () => {
    const permit = weekOf((d, h) => d >= 1 && d <= 6 && h >= 9);
    const evening = weekOf((d, h) => h >= 18);
    const w = spotWeek([rec('Parkeergelegenheid', '1111111', '00:00', '24:00')], evening, permit);
    expect(w.slots[at(3, 12)]).toBe(ST.PERMIT);
    expect(w.slots[at(3, 19)]).toBe(ST.PAID);
    expect(w.slots[at(0, 12)]).toBe(ST.FREE);
    const l = spotWeek([rec('Laden en lossen', '1111100', '07:00', '17:00')], null);
    expect(l.slots[at(1, 8)]).toBe(ST.NO);
    expect(l.slots[at(6, 8)]).toBe(ST.FREE);
  });
  it('leaves out what isn\'t curb parking, and a type it doesn\'t know', () => {
    expect(spotWeek([rec('In/Uitrit', '1111111', '00:00', '24:00')], null)).toBe(null);
    expect(spotWeek([rec('Iets nieuws', '1111111', '00:00', '24:00')], null).why).toMatch(/type/);
    expect(USE['Verbod stil te staan']).toBe('no');
  });
  it('reads a record\'s days and hours, "24:00" as midnight', () => {
    expect(recordWindow(rec('Parkeerverbod', '1000000', '22:00', '24:00'))).toEqual({ days: [1], from: 1320, to: 1440 });
    expect(recordWindow(rec('Parkeerverbod', '0000000', '00:00', '24:00'))).toBe(null);
  });
});

describe('a paid area\'s price for the paid card', () => {
  // Bezuidenhout (T11): RDW's hours Monday to Friday 9:00 to 14:00, 120 minutes at most, €2.75 an hour (0.04583333 a minute); a rising
  // fare (two parts, "eerste 20 minuten € 7") has hours but no one price an hour
  const square = { type: 'Polygon', coordinates: [[[4.33, 52.08], [4.35, 52.08], [4.35, 52.1], [4.33, 52.1], [4.33, 52.08]]] };
  const tariffs = { features: [{ properties: { code: 'T11', naam: 'Bezuidenhout', werkingstijden: 'Maandag tot en met vrijdag van 09.00 tot 14.00 uur' }, geometry: square },
    { properties: { code: 'T01', naam: 'Centrum', werkingstijden: '' }, geometry: square }] };
  const hour = (reg, day, code, max = '') => ({ regulationid: reg, daytimeframe: day, starttimetimeframe: '900', endtimetimeframe: '1400', claimrightpossible: 'J',
    farecalculationcode: code, maxdurationright: max, startdatetimeframe: '20250101', enddatetimeframe: '' });
  const fare = (code, from, amount) => ({ farecalculationcode: code, startdatefarepart: '20250101', enddatefarepart: '', startdurationfarepart: from, amountfarepart: amount, stepsizefarepart: '1' });
  const rdw = {
    areas: [{ areaid: 'T11', usageid: 'BETAALDP', regulationid: 'R11', startdatearearegulation: '20250101', enddatearearegulation: '' },
      { areaid: 'T01', usageid: 'BETAALDP', regulationid: 'R01', startdatearearegulation: '20250101', enddatearearegulation: '' }],
    hours: [...['MAANDAG', 'DINSDAG', 'WOENSDAG', 'DONDERDAG', 'VRIJDAG'].map((d) => hour('R11', d, 'F11', '120')), hour('R01', 'MAANDAG', 'F01')],
    fares: [fare('F11', '0', '0.04583333'), fare('F01', '0', '0.35'), fare('F01', '20', '0.11916667')],
  };
  const [t11, t01] = paidAreas(tariffs, rdw, '20261215');
  it('is the linear fare an hour and the longest stay RDW sells, in the area\'s hours only', () => {
    expect(t11).toMatchObject({ code: 'T11', name: 'Bezuidenhout', rates: [2.75] });
    expect(t11.price[at(1, 10)]).toBeCloseTo(2.75, 2);
    expect(t11.max[at(1, 10)]).toBe(120);
    expect(t11.price[at(1, 15)]).toBe(0);
    expect(t11.week[at(6, 10)]).toBe(0);
  });
  it('has no one price an hour for a rising fare, though its hours are paid', () => {
    expect(t01.week[at(1, 10)]).toBe(1);
    expect(t01.price[at(1, 10)]).toBe(0);
  });
});

describe('the built prices', () => {
  // the 2027 ordinance (gmb-2026-546505) and RDW's rows from 1 January 2027 agree; €2.94 and €3.13 are day cards by the hour
  it('are 2027\'s', () => {
    const { paid } = JSON.parse(fs.readFileSync(new URL('../../data/den-haag/segments.json', import.meta.url), 'utf8'));
    expect([...new Set(Object.values(paid).map((p) => p.rate).filter(Boolean))].sort()).toEqual(['€2.85', '€2.94', '€3.13', '€5.15', '€7.40']);
    expect(Date.now(), 'rebuild Den Haag for its 2028 prices (--refresh)').toBeLessThan(Date.parse('2028-01-01T00:00:00+01:00'));
  });
});

describe('Scheveningen\'s summer hours', () => {
  // The build reads the paid hours in force on its day, so data built in winter carries Scheveningen's winter hours (mostly 13 to
  // 24); from 1 April to 30 September they are 10 to 24 ("1-4 t/m 30-9 dagelijks van 10.00 tot 24.00 uur", in the City's own
  // words for each area). From 1 March 2027 this fails until data/den-haag/segments.json carries them: a paid rule of a
  // Scheveningen area whose months include April (docs/multi-city/den-haag.md says how), so the rebuild can't be forgotten.
  it('are in the data from 1 March 2027', () => {
    const d = JSON.parse(fs.readFileSync(new URL('../../data/den-haag/segments.json', import.meta.url), 'utf8'));
    const keys = new Set(Object.entries(d.paid || {}).filter(([, e]) => /^Scheveningen\b/.test(e.zone || '')).map(([k]) => k));
    expect(keys.size, 'the paid table names Scheveningen\'s areas').toBeGreaterThan(0);
    const april = d.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => keys.has(r[7]) && r[4] & (1 << 3))));
    const due = Date.now() >= Date.parse('2027-03-01T00:00:00+01:00');
    expect(!due || april, 'rebuild Den Haag with Scheveningen\'s summer hours (1 April to 30 September) before they start').toBe(true);
  });
});
