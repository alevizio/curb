// scripts/cities/strasbourg.mjs: the City's parking rows and paid zones read as CURB's rules (data.strasbourg.eu, December 2026),
// and the built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseTariff, freeMinutes, zoneLine, GRIDS, useOf, sideRule, paidRules, deliveryRules, isGrandeIle, MARKET, marketDates, marketRules } from './strasbourg.mjs';
import { gridEntry, FLAG } from './france.mjs';

describe('the City\'s words', () => {
  it('reads a zone\'s tariff string as its grid, and the card\'s span and longest stay from it', () => {
    expect(parseTariff('0h30 = gratuit / 0h45 = 0.50€ / 1h = 3€ / 2h15 = 10€')).toEqual([[30, 0], [45, 0.5], [60, 3], [135, 10]]);
    expect(gridEntry(parseTariff(GRIDS.rouge.text), 'z')).toEqual({ rate: ['€3.00', '€9.00'], max: 180, zone: 'z' });
    expect(gridEntry(parseTariff(GRIDS.orange.text), 'z')).toEqual({ rate: ['€2.00', '€7.00'], max: 240, zone: 'z' });
    expect(gridEntry(parseTariff(GRIDS.vert.text), 'z')).toEqual({ rate: ['€0.80', '€7.00'], max: 300, zone: 'z' });
    expect(gridEntry(parseTariff(GRIDS.violet.text), 'z')).toEqual({ rate: ['€1.00', '€2.00'], max: 90, zone: 'z' });
    expect(() => parseTariff('1h = sur place')).toThrow(/can't read/);
  });
  it('says the minutes a grid gives free, in English and French', () => {
    expect(Object.values(GRIDS).map((g) => freeMinutes(parseTariff(g.text)))).toEqual([30, 30, 30, 30]);
    expect(freeMinutes(parseTariff('1h = 3.5€ / 2h = 8€'))).toBe(0);
    expect(zoneLine(GRIDS.rouge)).toEqual(['Red zone, first 30 minutes free once a day', 'Zone rouge, 30 premières minutes gratuites une fois par jour']);
  });
  it('reads each row\'s use: what a car without a permit may do there', () => {
    expect([useOf('payant'), useOf('place violette'), useOf('gratuit'), useOf('livraison'), useOf('zone bleue'), useOf('PMR'), useOf('velo-moto'), useOf(null)])
      .toEqual(['paid', 'violet', 'free', 'delivery', 'blue', 'other', 'other', 'other']);
  });
});

describe('a side\'s rule', () => {
  it('takes the use of most of its curb, paid Monday to Saturday 9 to 19 with its zone\'s rate', () => {
    expect(sideRule({ paid: 40, free: 6, other: 10 }, 'rouge')).toEqual({ use: 'paid', rules: paidRules('rouge'), colour: 'rouge' });
    expect(paidRules('vert')).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 9, 19, 31, 0, FLAG.PAID, 0, 'vert']));
    expect(sideRule({ free: 30, paid: 5 })).toEqual({ use: 'free', rules: [] });
  });
  it('a side of violet spaces is paid at their own grid, whatever its zone', () => {
    expect(sideRule({ violet: 25, paid: 10, other: 12 }, 'rouge')).toEqual({ use: 'paid', rules: paidRules('violet'), colour: 'violet' });
    expect(sideRule({ violet: 10, paid: 25 }, 'rouge').colour).toBe('rouge');
  });
  it('a delivery side: no parking on working days 7 to 19, holidays off', () => {
    expect(sideRule({ delivery: 12, free: 6 })).toEqual({ use: 'delivery', rules: deliveryRules() });
    expect(deliveryRules().every((r) => r[1] === 7 && r[2] === 19 && r[5] === FLAG.NO_PARKING)).toBe(true);
  });
  it('leaves out a side of reserved spaces, of blue zone, or too short to say', () => {
    expect(sideRule({ paid: 8, other: 30 }, 'rouge').skip).toMatch(/reserved/);
    expect(sideRule({ blue: 25, free: 5 }).skip).toMatch(/blue zone/);
    expect(sideRule({ free: 3 }).skip).toMatch(/no space/);
  });
  it('knows the Grande-Île by its two red zones (residents\' 2 and 3), not zone 3\'s orange ones', () => {
    expect([['rouge', 2], ['rouge', 3], ['orange', 3], ['rouge', 4]].map(([colour, resident]) => isGrandeIle({ colour, resident }))).toEqual([true, true, false, false]);
  });
});

describe('the built data', () => {
  const seg = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/segments.json', import.meta.url), 'utf8'));
  const city = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/city.json', import.meta.url), 'utf8'));
  const report = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/report.json', import.meta.url), 'utf8'));
  it('marks segments.json as a derived database of OpenStreetMap (ODbL), with the rates by zone colour', () => {
    expect(seg._meta.license).toMatch(/^ODbL 1\.0/);
    expect(Object.keys(seg.paid).sort()).toEqual(['orange', 'rouge', 'vert', 'violet']);
    expect(seg.b.length).toBeGreaterThan(2500);
  });
  it('speaks France\'s French, in euros, with Alsace-Moselle\'s holidays', () => {
    expect(city.languages).toEqual(['fr-FR', 'en']);
    expect(city.holidays['2026-12-26']).toBe('Saint-Étienne');
    expect(city.fine).toBe('€35');
  });
  // From 4 January 2027 (the council of 2 November 2026; the grid in the City's data since 29 December)
  it('gives the first 30 minutes free once a day in every paid zone, and says so in French', () => {
    const lines = Object.values(seg.paid).map((e) => e.zone);
    expect(lines).toEqual(Object.values(GRIDS).map((g) => zoneLine(g)[0]));
    expect(lines.map((l) => city.words_fr.zones[l])).toEqual(Object.values(GRIDS).map((g) => zoneLine(g)[1]));
    expect(seg.paid.rouge.rate).toEqual(['€3.00', '€9.00']);
  });
  it('draws the violet spaces, and leaves the Grande-Île\'s delivery bays out', () => {
    const n = (key) => seg.b.flatMap((b) => b.d).filter(([, , rules]) => rules.some((r) => r[7] === key)).length;
    expect(n('violet')).toBeGreaterThan(20);
    expect(report.sides.skippedWhy['a Grande-Île delivery bay: deliveries 6 to 11:30, then paid, a side CURB can\'t show yet']).toBeGreaterThan(15);
  });
});

describe('the Christmas market and the dates that end it', () => {
  const seg = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/segments.json', import.meta.url), 'utf8'));
  const city = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/city.json', import.meta.url), 'utf8'));
  const paris = (iso) => Date.parse(iso + 'T00:00:00+01:00');
  const marketSides = seg.b.flatMap((b) => b.d.filter(([, , rules]) => rules.some((r) => r[6] === 'market')));
  it('bans parking on the Grande-Île every day, holidays too, towable, through 24 December, in the City\'s words', () => {
    expect(marketDates()).toHaveLength(28);
    expect(marketDates()[0]).toBe(MARKET.from);
    expect(marketDates().at(-1)).toBe('2026-12-24');
    expect(marketRules()).toEqual([[-1, 0, 24, 0, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING, 'market']]);
    if (!marketSides.length) return;   // built after the market
    expect(seg.dates.market).toEqual(marketDates());
    expect(marketSides.every(([, , rules]) => rules.length === 1)).toBe(true);
    expect(city.words_fr.datedAfterpass).toMatch(/^Marché de Noël : stationnement interdit en voirie sur l’ensemble de la Grande-Île, 24 h\/24 et 7 j\/7/);
  });
  // A build during the market gives the Grande-Île its dated rule instead of its own; from 25 December this fails until Strasbourg is
  // rebuilt, so its paid, free and delivery sides come back (strasbourg.md)
  it('gives the Grande-Île its own rules back from 25 December 2026', () => {
    const due = Date.now() >= paris('2026-12-25');
    expect(!due || !marketSides.length, 'rebuild Strasbourg (node scripts/cities/strasbourg.mjs): the Christmas market ended on 24 December').toBe(true);
  });
});
