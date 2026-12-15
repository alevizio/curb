// scripts/cities/strasbourg.mjs: the City's parking rows and paid zones read as CURB's rules (data.strasbourg.eu, December 2026),
// and the built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseTariff, GRIDS, useOf, sideRule, paidRules, deliveryRules, GRANDE_ILE, MARKET, marketDates, marketRules } from './strasbourg.mjs';
import { gridEntry, FLAG } from './france.mjs';

describe('the City\'s words', () => {
  it('reads a zone\'s tariff string as its grid, and the card\'s span and longest stay from it', () => {
    expect(parseTariff('1h = 3.5€ / 2h = 8€ / 2h15 = 10€')).toEqual([[60, 3.5], [120, 8], [135, 10]]);
    expect(gridEntry(parseTariff(GRIDS.rouge.text), 'Red zone')).toEqual({ rate: ['€3.50', '€9.00'], max: 180, zone: 'Red zone' });
    expect(gridEntry(parseTariff(GRIDS.orange.text), 'Orange zone')).toEqual({ rate: ['€2.50', '€7.00'], max: 240, zone: 'Orange zone' });
    expect(gridEntry(parseTariff(GRIDS.vert.text), 'Green zone')).toEqual({ rate: ['€1.00', '€7.00'], max: 300, zone: 'Green zone' });
    expect(() => parseTariff('1h = gratuit')).toThrow(/can't read/);
  });
  it('reads each row\'s use: what a car without a permit may do there', () => {
    expect([useOf('payant'), useOf('gratuit'), useOf('livraison'), useOf('zone bleue'), useOf('PMR'), useOf('velo-moto'), useOf(null)])
      .toEqual(['paid', 'free', 'delivery', 'blue', 'other', 'other', 'other']);
  });
});

describe('a side\'s rule', () => {
  it('takes the use of most of its curb, paid Monday to Saturday 9 to 19 with its zone\'s rate', () => {
    expect(sideRule({ paid: 40, free: 6, other: 10 }, 'rouge')).toEqual({ use: 'paid', rules: paidRules('rouge'), colour: 'rouge' });
    expect(paidRules('vert')).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 9, 19, 31, 0, FLAG.PAID, 0, 'vert']));
    expect(sideRule({ free: 30, paid: 5 })).toEqual({ use: 'free', rules: [] });
  });
  it('a delivery side: no parking on working days 7 to 19, holidays off', () => {
    expect(sideRule({ delivery: 12, free: 6 })).toEqual({ use: 'delivery', rules: deliveryRules() });
    expect(deliveryRules().every((r) => r[1] === 7 && r[2] === 19 && r[5] === FLAG.NO_PARKING)).toBe(true);
  });
  it('leaves out a side of reserved spaces, of blue zone, or too short to say', () => {
    expect(sideRule({ paid: 8, other: 30 }, 'rouge').skip).toMatch(/reserved/);
    expect(sideRule({ blue: 25, free: 5 }).skip).toMatch(/blue zone/);
    expect(sideRule({ free: 3 }).skip).toMatch(/no space/);
    expect(GRANDE_ILE).toEqual([14, 17]);
  });
});

describe('the built data', () => {
  const seg = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/segments.json', import.meta.url), 'utf8'));
  const city = JSON.parse(fs.readFileSync(new URL('../../data/strasbourg/city.json', import.meta.url), 'utf8'));
  it('marks segments.json as a derived database of OpenStreetMap (ODbL), with the rates by zone colour', () => {
    expect(seg._meta.license).toMatch(/^ODbL 1\.0/);
    expect(Object.keys(seg.paid).sort()).toEqual(['orange', 'rouge', 'vert']);
    expect(seg.b.length).toBeGreaterThan(2500);
  });
  it('speaks France\'s French, in euros, with Alsace-Moselle\'s holidays', () => {
    expect(city.languages).toEqual(['fr-FR', 'en']);
    expect(city.holidays['2026-12-26']).toBe('Saint-Étienne');
    expect(city.fine).toBe('€35');
    expect(Object.keys(city.words_fr.zones)).toEqual(['Red zone', 'Orange zone', 'Green zone']);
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
  // The council (2 November 2026): the first 30 minutes free once a day per car from 4 January 2027, the grid not published yet.
  // From that day this fails until the paid entries carry them (free: 30, the City's new grid in GRIDS: strasbourg.md says how).
  it('has the 30 free minutes in its data from 4 January 2027', () => {
    const due = Date.now() >= paris('2027-01-04');
    expect(!due || Object.values(seg.paid).every((e) => e.free === 30), 'put Strasbourg\'s 30 free minutes and its new grid in the data').toBe(true);
  });
});
