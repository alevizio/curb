// scripts/cities/paris.mjs: the City's parking placements read as CURB's rules (opendata.paris.fr, December 2026), and the
// built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { useOf, zoneOf, paidTable, sideRule, paidRules, deliveryRules, alwaysRules, MEDIAN } from './paris.mjs';
import { FLAG } from './france.mjs';

describe('the City\'s words', () => {
  it('reads each placement\'s rule: paid mixed or rotation, delivery periodic or permanent, free, market, the rest', () => {
    expect(useOf('PAYANT MIXTE', 'Mixte')).toBe('mixed');
    expect(useOf('PAYANT ROTATIF', 'Rotatif')).toBe('rotation');
    expect(useOf('PAYANT MIXTE', 'Mixte Marché')).toBe('market');
    expect(useOf('LIVRAISON', 'ZL périodique')).toBe('delivery');
    expect(useOf('LIVRAISON', 'ZL permanente')).toBe('deliveryAlways');
    expect(useOf('GRATUIT', 'Gratuit')).toBe('free');
    expect(useOf('2 ROUES', 'Vélos')).toBe('other');
    expect(useOf('GIG/GIC', 'GIG/GIC Standard')).toBe('other');
    expect(MEDIAN.has('Lincoln') && !MEDIAN.has('Chaussée')).toBe(true);
  });
  it('puts arrondissements 1 to 11 in zone 1 and 12 to 20 in zone 2, each with its visitor grid', () => {
    expect([zoneOf(1), zoneOf(11), zoneOf(12), zoneOf(20), zoneOf(null)]).toEqual([1, 1, 2, 2, null]);
    const paid = paidTable();
    expect(paid.Z1M).toEqual({ rate: ['€6.00', '€18.00'], max: 360, zone: 'Zone 1, mixed: residents\' rate too' });
    expect(paid.Z2R).toEqual({ rate: ['€4.00', '€12.00'], max: 360, zone: 'Zone 2, visitors\' rate only' });
  });
});

describe('a side\'s rule', () => {
  it('takes the use of most of its curb: paid Monday to Saturday 9 to 20, mixed or rotation by the larger', () => {
    expect(sideRule({ mixed: 30, rotation: 10, other: 12 }, 1)).toEqual({ use: 'paid', key: 'Z1M', rules: paidRules('Z1M') });
    expect(sideRule({ mixed: 5, rotation: 20 }, 2).key).toBe('Z2R');
    expect(paidRules('Z1M').every((r) => r[1] === 9 && r[2] === 20 && r[5] === FLAG.PAID)).toBe(true);
  });
  it('a delivery side: no parking Monday to Saturday 7 to 20; a permanent one never; a market side left out', () => {
    expect(sideRule({ delivery: 15, mixed: 10 }, 1)).toEqual({ use: 'delivery', rules: deliveryRules() });
    expect(sideRule({ deliveryAlways: 12 }, 1)).toEqual({ use: 'deliveryAlways', rules: alwaysRules() });
    expect(alwaysRules()).toHaveLength(7);
    expect(alwaysRules().every((r) => r[1] === 0 && r[2] === 24 && r[5] === (FLAG.NOT_SUSPENDED | FLAG.NO_PARKING))).toBe(true);
    expect(sideRule({ market: 40, mixed: 10 }, 1).skip).toMatch(/market/);
    expect(sideRule({ mixed: 4 }, 1).skip).toMatch(/no space/);
    expect(sideRule({ mixed: 20 }, null).skip).toMatch(/outside/);
  });
});

describe('the built data', () => {
  const seg = JSON.parse(fs.readFileSync(new URL('../../data/paris/segments.json', import.meta.url), 'utf8'));
  const city = JSON.parse(fs.readFileSync(new URL('../../data/paris/city.json', import.meta.url), 'utf8'));
  it('marks segments.json as a derived database under the ODbL; sides by their house numbers', () => {
    expect(seg._meta.license).toMatch(/^ODbL 1\.0/);
    expect(seg.b.length).toBeGreaterThan(7000);
    expect(seg.b.filter((b) => b.o).length / seg.b.length).toBeGreaterThan(0.85);
    expect(fs.statSync(new URL('../../data/paris/segments.json', import.meta.url)).size).toBeLessThan(6e6);
  });
  it('speaks France\'s French, with the FPS by zone and the delivery bay\'s fine', () => {
    expect(city.languages).toEqual(['fr-FR', 'en']);
    expect(city.fine).toBe('€35');
    expect(city.words_fr.paidAfterpass).toMatch(/75 € dans les arrondissements 1 à 11, 50 € dans les 12 à 20/);
  });
});

// The draft deliberation 2026 DVD 114 (Conseil de Paris, 15 to 18 December 2026) would bring a 4 hour limit and a new grid from 5 April
// 2027 and paid hours from 8 AM from 1 July 2027. From 1 March 2027 this fails until city.json rulesChecked.dvd114 says what the vote
// decided and the build carries it (paris.md says how), as Den Haag's summer hours are guarded.
describe('Paris after the 2026 DVD 114 vote', () => {
  it('has its rules checked against the vote by 1 March 2027', () => {
    const city = JSON.parse(fs.readFileSync(new URL('../../data/paris/city.json', import.meta.url), 'utf8'));
    const due = Date.now() >= Date.parse('2027-03-01T00:00:00+01:00');
    expect(!due || !!(city.rulesChecked && city.rulesChecked.dvd114), 'check Paris\'s rules after the 2026 DVD 114 vote, then set rulesChecked.dvd114 and rebuild').toBe(true);
  });
});
