// scripts/cities/trois-rivieres.mjs: the zones, which road segments carry the rule, a block's zone (two letters on a zone
// line), the City's page, and the built data/trois-rivieres/ (both sides, 1 to 7 AM on the nights the City closes the zone).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { NIGHTLY, NIGHTLY_FR, zoneLetter, streetName, nameKey, leftOutWhy, statusPage, zoneOf, joinBlocks, compass, nightDates, nightRules, WINTER, FLAGS,
  WORDS, WORDS_FR, HOLIDAYS } from './trois-rivieres.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));

// Two square zones side by side, as the City's Stationnement de nuit polygons are read (A west of B, sharing the line x = 0)
const ZONES = [
  { z: 'A', ring: [[-72.6, 46.3], [-72.55, 46.3], [-72.55, 46.35], [-72.6, 46.35], [-72.6, 46.3]] },
  { z: 'B', ring: [[-72.55, 46.3], [-72.5, 46.3], [-72.5, 46.35], [-72.55, 46.35], [-72.55, 46.3]] },
];

describe('the City\'s data', () => {
  it('zone names: "Zone A" to "Zone C"; anything else stops the build', () => {
    expect(['Zone A', 'Zone C', 'Zone B'].map(zoneLetter)).toEqual(['A', 'C', 'B']);
    expect(() => zoneLetter('Zone D')).toThrow(/changed shape/);
    expect(() => zoneLetter('Secteur 1')).toThrow(/changed shape/);
  });
  it('street names as the City writes them, the generic in lower case', () => {
    expect(streetName('rue de Châteaudun')).toBe('rue de Châteaudun');
    expect(streetName('Rue  Notre-Dame Centre ')).toBe('rue Notre-Dame Centre');
    expect(streetName('1e Rue')).toBe('1e Rue');
    expect(nameKey('rue de Châteaudun')).toBe('RUE DE CHATEAUDUN');
  });
  it('the curbs the rule covers: public, named streets; not lanes, highways, bridges or private roads', () => {
    const p = (o) => ({ TOPONYMIE: 'rue Hart', PROPRIETAIRE: 'Public', CLASSEURBANISME: 'Locale secondaire', TYPERUE: 'Rue', ...o });
    expect(leftOutWhy(p({}))).toBe(null);
    expect(leftOutWhy(p({ CLASSEURBANISME: 'Artère principale', TYPERUE: 'Boulevard' }))).toBe(null);
    expect(leftOutWhy(p({ PROPRIETAIRE: null }))).toBe(null);   // owner unknown: kept (the safe reading)
    expect(leftOutWhy(p({ TOPONYMIE: null }))).toBe('unnamed');
    expect(leftOutWhy(p({ PROPRIETAIRE: 'Privé' }))).toBe('private');
    expect(leftOutWhy(p({ CLASSEURBANISME: 'Ruelle', TYPERUE: 'Ruelle' }))).toBe('lane');
    expect(leftOutWhy(p({ TOPONYMIE: 'ruelle Félix-Leclerc' }))).toBe('lane');   // classed as a local street
    expect(leftOutWhy(p({ CLASSEURBANISME: 'Autoroute', TYPERUE: 'Autoroute' }))).toBe('highway, tunnel or bridge');
    expect(leftOutWhy(p({ TYPERUE: 'Pont', TOPONYMIE: 'pont Duplessis' }))).toBe('highway, tunnel or bridge');
  });
  it('the "Dernières fermetures" box and the banner on v3r.net/stationnementdenuit', () => {
    const html = '<a class="info-alert" style="x" href="https://www.v3r.net/stationnementdenuit" target="_blank">\n  Règlementation sur le stationnement de nuit en vigueur.  </a>'
      + '<h2 class="wp-block-heading">Dernières fermetures</h2><p><strong>Aucune mise à jour n’est faite les fins de semaine et les jours fériés.</strong></p>'
      + '<div><h4 tabindex="0">Novembre 2026</h4><div class="slider-content"><ul class="wp-block-list">\n<li>Aucune fermeture</li>\n</ul></div></div>'
      + '<div class="last-update-date">Dernière mise à jour : 19 novembre 2026</div>';
    expect(statusPage(html)).toEqual({ banner: 'Règlementation sur le stationnement de nuit en vigueur.', readable: true,
      months: [{ month: 'Novembre 2026', lines: ['Aucune fermeture'] }], updated: '19 novembre 2026' });
    expect(statusPage('<html></html>')).toEqual({ banner: null, months: [], updated: null, readable: false });
  });
});

describe('placing', () => {
  it('a block\'s zone: inside one; along the line between two, both (the zone holding most of it first)', () => {
    expect(zoneOf([[-72.59, 46.32], [-72.58, 46.32]], ZONES).z).toBe('A');
    expect(zoneOf([[-72.52, 46.32], [-72.51, 46.32]], ZONES).z).toBe('B');
    // a street running north along the zone line, a few metres into A
    expect(zoneOf([[-72.55005, 46.31], [-72.55005, 46.32]], ZONES).z).toBe('AB');
    // a street crossing from A into B, three quarters in B
    expect(zoneOf([[-72.555, 46.33], [-72.535, 46.33]], ZONES).z).toBe('BA');
    // outside every zone: the nearest within 300 m, else none
    expect(zoneOf([[-72.59, 46.351], [-72.58, 46.351]], ZONES)).toMatchObject({ z: 'A', nearest: 111 });
    expect(zoneOf([[-72.59, 46.36], [-72.58, 46.36]], ZONES).z).toBe('');
  });
  it('joins pieces of the same street and zone where nothing else meets them, and keeps the first id', () => {
    const a = { id: '1', name: 'rue Hart', z: 'A', c: [[0, 0], [1, 0]] }, b = { id: '2', name: 'rue Hart', z: 'A', c: [[2, 0], [1, 0]] };
    const cross = { id: '3', name: 'rue Bonaventure', z: 'A', c: [[2, 0], [2, 1]] }, other = { id: '4', name: 'rue Hart', z: 'B', c: [[2, 0], [3, 0]] };
    const out = joinBlocks([a, b, cross, other], [a, b, cross, other]);
    expect(out.map((x) => x.ids)).toEqual([['1', '2'], ['3'], ['4']]);
    expect(out[0].c).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(compass([[-72.54, 46.34], [-72.54, 46.341]], 'L')).toBe('West');
  });
  it('the season\'s nights: November 15 to April 15, by their morning, in lists a saved alert can keep', () => {
    const d = nightDates(), all = Object.values(d).flat();
    expect(Object.keys(d)).toEqual(['nuits1', 'nuits2']);
    for (const l of Object.values(d)) expect(l.length).toBeLessThanOrEqual(96);
    expect(all.length).toBe(152);
    expect([all[0], all[all.length - 1]]).toEqual(['2026-11-15', '2027-04-15']);
    expect(nightRules()).toEqual([[-1, 1, 7, 0, 0, 15, 'nuits1'], [-1, 1, 7, 0, 0, 15, 'nuits2']]);
    expect(FLAGS).toBe(1 | 2 | 4 | 8);
  });
});

describe('the built data/trois-rivieres/', () => {
  const seg = read('data/trois-rivieres/segments.json'), city = read('data/trois-rivieres/city.json'), report = read('data/trois-rivieres/report.json');
  const blocks = seg.b;
  it('has every block once, both sides, the switch rule and a zone', () => {
    expect(blocks.length).toBeGreaterThan(6000);
    expect(new Set(blocks.map((b) => b.c)).size).toBe(blocks.length);
    const LABEL = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/, rules = JSON.stringify(nightRules());
    const bad = blocks.filter((b) => !b.s || b.g.length < 2 || !/^[ABC]{1,2}$/.test(b.z) || b.d.map(([s]) => s).join() !== 'L,R'
      || b.d.some(([, label, r]) => !LABEL.test(label) || JSON.stringify(r) !== rules));
    expect(bad.slice(0, 3)).toEqual([]);
    for (const l of Object.values(seg.dates)) expect(l.length).toBeLessThanOrEqual(96);
  });
  it('known blocks: rue des Forges downtown is zone A, boulevard des Chenaux zone B, a street at Pointe-du-Lac zone C', () => {
    const forges = blocks.find((b) => b.s === 'rue des Forges' && b.l === 'rue Hart - rue Badeaux');
    expect(forges).toMatchObject({ h: 'Centre-Ville', z: 'A' });
    const zonesOf = (s) => new Set(blocks.filter((b) => b.s === s).map((b) => b.z[0]));
    expect([...zonesOf('rue Hart')]).toEqual(['A']);
    expect(zonesOf('boulevard des Chenaux').has('B')).toBe(true);
    expect(blocks.filter((b) => b.h === 'Pointe-du-Lac Sud').every((b) => b.z.includes('C'))).toBe(true);
    // no lanes, no highways, no private roads
    expect(blocks.some((b) => /^(ruelle|autoroute) /i.test(b.s))).toBe(false);
  });
  it('city.json: the switch rule (1 to 7 AM), its season, French first, the fine and words without dashes', () => {
    expect(city).toMatchObject({ id: 'trois-rivieres', tz: 'America/Toronto', fine: '$60', tow: 'sometimes', holidayRule: 'all',
      languages: ['fr', 'en'], winter: { from: WINTER.from, to: WINTER.to, start: 1, end: 7, declared: true } });
    expect(city.holidays).toEqual(HOLIDAYS);
    expect(city.words).toEqual(WORDS);
    expect(city.words_fr).toEqual(WORDS_FR);
    for (const s of city.sources) { expect(s.url).toMatch(/^https:/); expect(s.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    expect(JSON.stringify({ w: city.words, f: city.words_fr, n: city.winter })).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
    // the City's calls by night (written once as no nights, then by scripts/cities/winter.mjs by hand; the refresh keeps its own)
    const sw = read('data/trois-rivieres/winter.json');
    expect(sw.nights && typeof sw.nights).toBe('object');
    for (const [iso, n] of Object.entries(sw.nights)) { expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(n.state).toMatch(/^(on|lifted|pending)$/); }
    // per night and per zone (city.json winter.nightly): only on the nights the City closes the street's zone, its call by 5 PM
    expect(city.winter.nightly).toEqual(NIGHTLY);
    expect(NIGHTLY).toMatchObject({ default: 'off', decides: 17, zones: ['A', 'B', 'C'] });
    expect(city.words_fr.winter.nightly).toEqual(NIGHTLY_FR);
    for (const k of ['call', 'none', 'offDays']) { expect(NIGHTLY[k], k).toBeTruthy(); expect(NIGHTLY_FR[k], k).toBeTruthy(); }
  });
  it('report.json: every zone has its blocks, few streets sit on a zone line', () => {
    for (const z of ['A', 'B', 'C']) expect(report.zones.blocks[z], z).toBeGreaterThan(1500);
    expect(report.zones.blocksInTwoZones).toBeLessThan(blocks.length * 0.03);
    expect(report.leftOut.outsideZones).toBeLessThan(10);
    expect(report.exemptions.blocksOnThoseStreets.length).toBeGreaterThan(0);
  });
});
