// scripts/cities/france.mjs: what the builds of the cities in France share: the public holidays, French street names, the
// blocks a piece of curb lies beside, and the paid card's rate span from a City's tariff grid.
import { describe, it, expect } from 'vitest';
import { easter, frenchHolidays, nameKey, sameStreet, gridEntry, perHour, projector, blockIndex, piecesOf } from './france.mjs';

describe('France\'s public holidays', () => {
  it('computes Easter and the holidays that hang on it', () => {
    expect(easter(2026)).toEqual([4, 5]);
    expect(easter(2027)).toEqual([3, 28]);
    const h = frenchHolidays([2026, 2027]);
    expect(Object.keys(h)).toHaveLength(22);
    expect(h['2026-04-06']).toBe('Lundi de Pâques');
    expect(h['2026-05-14']).toBe('Ascension');
    expect(h['2026-05-25']).toBe('Lundi de Pentecôte');
    expect(h['2027-05-17']).toBe('Lundi de Pentecôte');
    expect(h['2026-07-14']).toBe('Fête nationale');
    expect(h['2026-12-26']).toBeUndefined();
  });
  it('adds Good Friday and 26 December in Alsace-Moselle (Strasbourg)', () => {
    const h = frenchHolidays([2026], { alsace: true });
    expect(Object.keys(h)).toHaveLength(13);
    expect(h['2026-04-03']).toBe('Vendredi saint');
    expect(h['2026-12-26']).toBe('Saint-Étienne');
  });
});

describe('street names', () => {
  it('matches a City\'s street name to OpenStreetMap\'s, without the street words, articles and accents', () => {
    for (const [osm, city] of [['Rue de la République', 'RUE DE LA REPUBLIQUE'], ['Boulevard de Charonne', 'BD DE CHARONNE'], ['Quai d\'Austerlitz', 'QU D\' AUSTERLITZ'],
      ['Avenue des Champs-Élysées', 'AV DES CHAMPS ELYSEES'], ['Rue du Fossé des Tanneurs', 'RUE DU FOSSE DES TANNEURS']]) expect(nameKey(osm), osm).toBe(nameKey(city));
    expect(sameStreet(nameKey('Rue du Général Leclerc'), nameKey('RUE LECLERC'))).toBe(true);
    expect(sameStreet(nameKey('Rue de Rivoli'), nameKey('RUE SAINT-HONORE'))).toBe(false);
  });
});

describe('the paid card\'s rate', () => {
  it('spans a grid by duration from the first hour\'s price to the dearest hour\'s, with the longest stay', () => {
    // Strasbourg's red zone: 1h 3.50, 2h 8, 3h 17 → the hours cost 3.50, 4.50 and 9
    expect(gridEntry([[60, 3.5], [120, 8], [135, 10], [150, 12], [170, 16.5], [180, 17]], 'Red zone')).toEqual({ rate: ['€3.50', '€9.00'], max: 180, zone: 'Red zone' });
    // Paris zone 1: 6, 12, 24, 39, 57, 75 € for 1 to 6 hours
    expect(gridEntry([[60, 6], [120, 12], [180, 24], [240, 39], [300, 57], [360, 75]], 'Zone 1').rate).toEqual(['€6.00', '€18.00']);
    // one rate an hour: one amount
    expect(gridEntry([[60, 2], [120, 4]], 'z').rate).toBe('€2.00');
    // Strasbourg's violet spaces: 1h 1, 1h30 2 → €1 the first hour, then €1 a half hour
    expect(gridEntry([[30, 0], [45, 0.5], [60, 1], [75, 1.5], [90, 2]], 'Violet zone')).toEqual({ rate: ['€1.00', '€2.00'], max: 90, zone: 'Violet zone' });
    expect(() => gridEntry([[60, 2], [150, 5]], 'z')).toThrow(/no price for 2 h/);
  });
  it('reads a rate by the slice as euros an hour (Rennes: 0,20 € a 5 minute slice is 2,40 € an hour)', () => {
    expect(perHour(0.2, 5)).toBe(2.4);
    expect(perHour(1.2, 5)).toBe(14.4);
    expect(perHour(0.2, 9)).toBe(1.33);
    expect(perHour(1, 14)).toBe(4.29);
  });
});

describe('blocks and pieces', () => {
  it('puts a piece of curb on the block running beside it, on the side it lies, preferring its own street', () => {
    const xy = projector(48.58, 7.75);
    const blocks = [{ id: 'a-b', name: 'Rue A', ends: ['a', 'b'], coords: [[7.75, 48.58], [7.752, 48.58]] },
      { id: 'b-c', name: 'Rue B', ends: ['b', 'c'], coords: [[7.751, 48.5799], [7.751, 48.5811]] }];
    const idx = blockIndex(xy, blocks);
    const north = xy([7.7505, 48.58004]), south = xy([7.7505, 48.57996]);   // 4.4 m north and south of Rue A
    expect(idx.near(north, [1, 0], 'A')).toMatchObject({ b: { id: 'a-b' }, named: true });
    expect(idx.near(north, [1, 0], 'A').off).toBeGreaterThan(0);   // left of west to east: the north side
    expect(idx.near(south, [1, 0], 'A').off).toBeLessThan(0);
    expect(idx.near(north, [0, 1], 'A')).toBeNull();   // a piece running across the street is no piece of its curb
    expect(piecesOf(xy, [[7.75, 48.58], [7.751, 48.58]], 10).length).toBe(7);   // 73.9 m in pieces of about 10 m
  });
});
