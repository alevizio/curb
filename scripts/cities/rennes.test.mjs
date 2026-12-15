// scripts/cities/rennes.mjs: Rennes Métropole's paid streets read as CURB's rules (data.rennesmetropole.fr, December 2026), and
// the built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { paidRules, paidEntry, colourOf, PAID_WINDOWS } from './rennes.mjs';
import { FLAG } from './france.mjs';

describe('the rules', () => {
  it('is paid Monday to Saturday 9 to 12 and 14 to 19, naming its zone\'s rate', () => {
    expect(PAID_WINDOWS).toEqual([[9, 12], [14, 19]]);
    const r = paidRules('rouge');
    expect(r).toHaveLength(12);
    expect(r[0]).toEqual([1, 9, 12, 31, 0, FLAG.PAID, 0, 'rouge']);
    expect(r[1]).toEqual([1, 14, 19, 31, 0, FLAG.PAID, 0, 'rouge']);
    expect(r.some((x) => x[0] === 0)).toBe(false);   // free on Sundays
  });
  it('turns the rates by the slice into the card\'s span an hour and the longest stay', () => {
    expect(paidEntry('rouge')).toEqual({ rate: ['€2.40', '€14.40'], max: 240, zone: 'Red zone' });
    expect(paidEntry('verte')).toEqual({ rate: ['€1.33', '€4.29'], max: 480, zone: 'Green zone' });
  });
  it('reads a zone in the lines\' words and the bays\'', () => {
    expect([colourOf('Rouge'), colourOf('Verte'), colourOf('Payant zone verte'), colourOf('Orange'), colourOf('Livraison')]).toEqual(['rouge', 'verte', 'verte', null, null]);
  });
});

describe('the built data', () => {
  const seg = JSON.parse(fs.readFileSync(new URL('../../data/rennes/segments.json', import.meta.url), 'utf8'));
  const city = JSON.parse(fs.readFileSync(new URL('../../data/rennes/city.json', import.meta.url), 'utf8'));
  it('marks segments.json as a derived database under the ODbL, every side paid', () => {
    expect(seg._meta.license).toMatch(/^ODbL 1\.0/);
    expect(seg.b.every((b) => b.d.every(([, , rules]) => rules.length === 12 && rules.every((r) => r[5] === FLAG.PAID)))).toBe(true);
    expect(seg.b.length).toBeGreaterThan(700);   // the sides a 2024 paid bay backs only (rennes.md)
  });
  it('speaks France\'s French, with France\'s holidays and the FPS by zone', () => {
    expect(city.languages).toEqual(['fr-FR', 'en']);
    expect(Object.keys(city.holidays)).toHaveLength(22);
    expect(city.words_fr.paidAfterpass).toMatch(/41,60 € en zone rouge, 26,20 € en zone verte/);
  });
});
