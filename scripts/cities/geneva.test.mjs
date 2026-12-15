// scripts/cities/geneva.mjs: the Canton's parking lines read as CURB's rules (SITG, December 2026), Geneva's holidays, and the built
// data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { useOf, sideRule, discRules, discEntry, paidRules, neverRules, paidKey, paidEntry, inCity, FLAG, genevaHolidays, jeune, streetName } from './geneva.mjs';
import { cityFacts, aboutPage } from './city-pages.mjs';

describe('the Canton\'s words', () => {
  it('reads each line\'s type: what a car without a macaron may do there', () => {
    expect(useOf('Gratuit 60 min')).toEqual({ use: 'blue', max: 60 });
    expect(useOf('Payant 90 min')).toEqual({ use: 'paid', max: 90 });
    expect(useOf('Payant 15 heures')).toEqual({ use: 'paid', max: 900 });
    expect(useOf('Payant illimité')).toEqual({ use: 'paid', max: null });
    expect(useOf('Gratuit 180 min')).toEqual({ use: 'white', max: 180 });
    expect(useOf('Gratuit 15 heures')).toEqual({ use: 'white', max: 900 });
    expect(useOf('Gratuit illimité')).toEqual({ use: 'free', max: null });
    expect([useOf('Gratuit jaune').use, useOf('Stationnement interdit').use]).toEqual(['yellow', 'yellow']);
    expect(['Gratuit jaune spécial', 'Habitant / nuit', 'Cases 2 roues', 'Vélos', 'Mobility', 'Police', '', null].map((t) => useOf(t).use))
      .toEqual(Array(8).fill('other'));
  });
  it('writes a family name as the street plates do', () => {
    expect(streetName('Rue Philippe-PLANTAMOUR')).toBe('Rue Philippe-Plantamour');
    expect(streetName('Rue du Comte-GÉRAUD')).toBe('Rue du Comte-Géraud');
    expect(streetName('Avenue du Millénaire')).toBe('Avenue du Millénaire');
  });
});

describe('a side\'s rule', () => {
  it('the Blue Zone: Monday to Saturday 8 to 19, holidays off, one hour with the disc, its card naming its macaron zone', () => {
    expect(sideRule({ blue: 40, paid: 6, other: 10 }, {}, 'CT', 'ZBK')).toEqual({ use: 'blue', key: 'ZBK', rules: discRules('ZBK') });
    expect(discRules()).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 8, 19, 31, 0, FLAG.DISC, 0, 'ZB']));
    expect(discEntry({ id: 'K', name: 'Grand-Pré' })).toEqual({ key: 'ZBK', entry: { max: 60, zone: 'Blue Zone, macaron zone K (Grand-Pré): no time limit with that macaron' },
      fr: 'Zone bleue, zone macaron K (Grand-Pré) : sans limite de temps avec ce macaron' });
    expect(discEntry({ id: '28A', name: 'Grand-Lancy ' }).key).toBe('ZB28A');
    expect(discEntry(null)).toEqual({ key: 'ZB', entry: { max: 60, zone: 'Blue Zone' }, fr: 'Zone bleue' });
  });
  it('a paid side: its tariff area\'s rate and the posted stay of most of its curb, Monday to Saturday 8 to 19', () => {
    const r = sideRule({ paid: 30, blue: 10 }, { 90: 22, 30: 8 }, 'GE');
    expect(r).toEqual({ use: 'paid', key: 'GE90', rules: paidRules('GE90') });
    expect(paidRules('GE90').every((x) => x[1] === 8 && x[2] === 19 && x[5] === FLAG.PAID && x[7] === 'GE90')).toBe(true);
    expect(sideRule({ paid: 12 }, { null: 12 }, 'CT').key).toBe('CTU');
    expect([paidKey('CT', 900), paidKey('GE', null)]).toEqual(['CT900', 'GEU']);
    expect(paidEntry('GE90')).toEqual({ rate: 'CHF 2.80', max: 90, zone: 'Ville de Genève' });
    expect(paidEntry('CTU')).toEqual({ rate: 'CHF 1.50', zone: 'Outside the Ville de Genève' });
    expect([inCity('Genève-Plainpalais'), inCity('Carouge'), inCity(null)]).toEqual([true, false, false]);
  });
  it('a yellow space side: no parking at any hour of any day, holidays too', () => {
    expect(sideRule({ yellow: 12, blue: 5 })).toEqual({ use: 'yellow', rules: neverRules() });
    expect(neverRules().length).toBe(7);
    expect(neverRules().every((x) => x[1] === 0 && x[2] === 24 && x[5] === (FLAG.NOT_SUSPENDED | FLAG.NO_PARKING))).toBe(true);
  });
  it('leaves out a free white zone with a disc limit, a side of reserved spaces, or too short to say', () => {
    expect(sideRule({ white: 40, free: 5 }).skip).toMatch(/at any hour/);
    expect(sideRule({ blue: 8, other: 30 }).skip).toMatch(/reserved/);
    expect(sideRule({ free: 3 }).skip).toMatch(/no space/);
    expect(sideRule({ free: 30 })).toEqual({ use: 'free', rules: [] });
  });
});

describe('the canton\'s public holidays', () => {
  it('are the nine of ge.ch\'s list, 2026 and 2027', () => {
    const h = genevaHolidays([2026, 2027]);
    expect(Object.keys(h)).toEqual(['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-14', '2026-05-25', '2026-08-01', '2026-09-10', '2026-12-25', '2026-12-31',
      '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-06', '2027-05-17', '2027-08-01', '2027-09-09', '2027-12-25', '2027-12-31']);
    expect(h['2026-09-10']).toBe('Jeûne genevois');
    expect(h['2026-12-31']).toBe('Restauration de la République');
  });
  it('the Jeûne genevois is the Thursday after the first Sunday of September', () => {
    expect([jeune(2026), jeune(2027), jeune(2028), jeune(2029)]).toEqual(['2026-09-10', '2027-09-09', '2028-09-07', '2029-09-06']);
  });
});

describe('the built data', () => {
  const seg = JSON.parse(fs.readFileSync(new URL('../../data/geneva/segments.json', import.meta.url), 'utf8'));
  const city = JSON.parse(fs.readFileSync(new URL('../../data/geneva/city.json', import.meta.url), 'utf8'));
  it('marks segments.json as a derived database of OpenStreetMap (ODbL) and names the SITG with its extraction date', () => {
    expect(seg._meta.license).toMatch(/^ODbL 1\.0/);
    expect(seg._meta.license).toMatch(/Portail des données SITG \(État de Genève\), extracted on \d{2}\.\d{2}\.\d{4}/);
    expect(Object.keys(seg.paid).every((k) => /^(ZB[A-Z0-9]*|(GE|CT)(\d+|U))$/.test(k))).toBe(true);
    expect(seg.paid.ZBK).toEqual({ max: 60, zone: 'Blue Zone, macaron zone K (Grand-Pré): no time limit with that macaron' });
    expect(seg.b.length).toBeGreaterThan(2500);
  });
  it('gives every side one kind: Blue Zone, paid, free or no parking at any time', () => {
    const kinds = new Set(seg.b.flatMap((b) => b.d.map(([, , rules]) => (!rules.length ? 'free' : rules.every((r) => r[5] & FLAG.DISC) ? 'disc'
      : rules.every((r) => r[5] & FLAG.PAID) ? 'paid' : rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 1)) ? 'never' : 'mixed'))));
    expect([...kinds].sort()).toEqual(['disc', 'free', 'never', 'paid']);
  });
  it('speaks Switzerland\'s French, in francs, with the SITG credit the terms of use ask for', () => {
    expect(city.languages).toEqual(['fr-CH', 'en']);
    expect([city.fine, city.currency, city.region, city.tz]).toEqual(['CHF 40', 'CHF', 'Switzerland', 'Europe/Zurich']);
    expect(city.credit).toMatch(/^Map made from data of the Portail des données SITG \(État de Genève\), extracted on \d{2}\.\d{2}\.\d{4}\./);
    expect(city.words_fr.credit).toMatch(/^Carte réalisée sur la base de données du Portail des données SITG \(État de Genève\), extraites le \d{2}\.\d{2}\.\d{4}\./);
    // the Canton's data and holidays, never the City's (the page's description and menu, the readable pages)
    expect([city.words.source, city.words.owner, city.agency]).toEqual(['the Canton of Geneva\'s open data (SITG)', 'Canton', 'État de Genève']);
    // the sources (the readable page, /cities, llms-full.txt) name the SITG, the date and that the map is made from its data
    expect(city.sources[0].license).toMatch(/: map made from data of the Portail des données SITG \(État de Genève\), extracted on \d{2}\.\d{2}\.\d{4}$/);
    expect(city.words_fr.phrases).toContainEqual(['The Canton of Geneva\'s open data (SITG)', 'Les données ouvertes du Canton de Genève (SITG)']);
    expect(city.words_fr.zones[seg.paid.ZBK.zone]).toBe('Zone bleue, zone macaron K (Grand-Pré) : sans limite de temps avec ce macaron');
    expect(Object.keys(city.holidays)).toHaveLength(18);
    expect(city.og.sign).toBe('#0B8FCF');   // the share card's sign in the map's Blue Zone cerulean (owner pick 2026-12-15)
  });
  it('has a readable page that counts its Blue Zone sides and names the Blue Zone first in its description', () => {
    const f = cityFacts('geneva');
    expect(f.kinds.disc).toBe(seg.b.reduce((n, b) => n + b.d.filter(([, , rules]) => rules.length && rules.every((r) => r[5] & FLAG.DISC)).length, 0));
    expect(aboutPage(f)).toContain('<meta name="description" content="Parking rules in Geneva, block by block: the Blue Zone, where and when you pay, ');
  });
});
