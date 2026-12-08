// scripts/cities/sherbrooke.mjs: the City's words and numbers, its night state and history, which segments carry the ban, the
// house numbers' sides, and the built data/sherbrooke/ (both sides, midnight to 7 AM, every street).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { NIGHTLY, NIGHTLY_FR, streetName, nameKey, leftOutWhy, readState, readHistory, entities, oneLine, once, joinBlocks, blockNumbers, compass, nightDates, nightRules,
  WINTER, FLAGS, WORDS, WORDS_FR, HOLIDAYS } from './sherbrooke.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));

describe('the City\'s data', () => {
  it('street names: the generic in lower case; one key for the segments\' and the address points\' spellings', () => {
    expect(streetName('Rue King Ouest')).toBe('rue King Ouest');
    expect(streetName("Rue de l'Esplanade")).toBe("rue de l'Esplanade");
    expect(streetName('12e Avenue Nord')).toBe('12e Avenue Nord');
    expect(nameKey('Rue King Ouest')).toBe(nameKey('RUE KING O'));
    expect(nameKey('Chemin Saint-Roch Nord')).toBe(nameKey('CHEMIN SAINT ROCH N'));
    expect(nameKey("Boulevard de l'Université")).toBe(nameKey("BOULEVARD DE L'UNIVERSITE"));
  });
  it('the curbs the ban covers: public, named streets; not highways, ramps, entrances, lanes or private roads', () => {
    const p = (o) => ({ TOPONYMIE: 'Rue King Ouest', TYPERUE: 'Rue', TYPESEGMENTRUE: 'Artère', ...o });
    expect(leftOutWhy(p({}))).toBe(null);
    expect(leftOutWhy(p({ TYPERUE: 'Chemin', TYPESEGMENTRUE: 'Locale' }))).toBe(null);
    expect(leftOutWhy(p({ TOPONYMIE: null }))).toBe('unnamed');
    expect(leftOutWhy(p({ TYPESEGMENTRUE: 'Chemin privé' }))).toBe('private');
    expect(leftOutWhy(p({ TYPERUE: 'Autoroute', TYPESEGMENTRUE: 'Autoroute' }))).toBe('highway or ramp');
    expect(leftOutWhy(p({ TYPERUE: 'Bretelle', TYPESEGMENTRUE: 'Locale' }))).toBe('highway or ramp');
    expect(leftOutWhy(p({ TYPERUE: 'Ruelle', TYPESEGMENTRUE: 'Locale' }))).toBe('lane');
  });
  it('the night state the City\'s page reads: the night by its morning, lifted, in effect or pending; anything else throws', () => {
    expect(readState({ success: true, response: { date: '2026-12-09T05:00:00Z', state: 2 } })).toEqual({ night: '2026-12-09', state: 'pending' });
    expect(readState({ success: true, response: { date: '2026-11-27T05:00:00Z', state: 1 } }).state).toBe('in effect');
    expect(readState({ success: true, response: { date: '2027-03-31T04:00:00Z', state: 0 } })).toEqual({ night: '2027-03-31', state: 'lifted' });   // daylight time
    expect(() => readState({ success: false })).toThrow(/unexpected/);
    expect(() => readState({ success: true, response: { date: '2026-12-09T05:00:00Z', state: 7 } })).toThrow(/unexpected/);
  });
  it('the history table, accents as entities; a date that doesn\'t exist is left out', () => {
    const html = '<tr><td>8 d&eacute;cembre 2026</td><td>Lev&eacute;e</td></tr><tr><td>1<sup>er</sup> d&eacute;cembre 2026</td><td>Lev&eacute;e</td></tr>'
      + '<tr><td>27 novembre 2026</td><td>En vigueur</td></tr><tr><td>29 f&eacute;vrier 2026</td><td>Lev&eacute;e</td></tr>';
    expect(readHistory(html)).toEqual({ '2026-12-08': 'lifted', '2026-12-01': 'lifted', '2026-11-27': 'in effect' });
    expect(entities('Lev&eacute;e &agrave; 16&nbsp;h &#39;x&#39;')).toBe("Levée à 16 h 'x'");
  });
  it('the layers serve each feature twice: once each, and a repeat that differs stops the build', () => {
    const f = (id, x) => ({ geometry: { type: 'Point', coordinates: [x, 0] }, properties: { ID: id, OBJECTID: Math.random() } });
    expect(once([f(1, 0), f(2, 0), f(1, 0)], (x) => x.properties.ID)).toMatchObject({ repeats: 1 });
    expect(once([f(1, 0), f(1, 0)], (x) => x.properties.ID).list.length).toBe(1);
    expect(() => once([f(1, 0), f(1, 1)], (x) => x.properties.ID)).toThrow(/differs/);
  });
  it('a MultiLineString\'s parts joined end to end', () => {
    expect(oneLine({ type: 'MultiLineString', coordinates: [[[-71.9, 45.4], [-71.9001, 45.4]], [[-71.9001, 45.4], [-71.9002, 45.4]]] }))
      .toEqual([[-71.9, 45.4], [-71.9001, 45.4], [-71.9002, 45.4]]);
    expect(oneLine({ type: 'MultiLineString', coordinates: [[[-71.9, 45.4], [-71.9001, 45.4]], [[-71.8, 45.4], [-71.8001, 45.4]]] })).toBe(null);
  });
});

describe('placing', () => {
  it('house numbers: gauche is the segment\'s left; a piece drawn against the block swaps them', () => {
    const s = (g0, g1, d0, d1) => ({ p: { NUMEROCIVIQUEORIGINEGAUCHE: g0, NUMEROCIVIQUEDESTINATIONGAUCHE: g1, NUMEROCIVIQUEORIGINEDROITE: d0, NUMEROCIVIQUEDESTINATIONDROITE: d1 } });
    expect(blockNumbers([{ s: s(1, 71, 2, 70), rev: false }])).toEqual({ n: [1, 71], o: 'L', clean: true });
    expect(blockNumbers([{ s: s(1, 71, 2, 70), rev: true }])).toEqual({ n: [1, 71], o: 'R', clean: true });
    expect(blockNumbers([{ s: s(0, 0, 140, 140), rev: false }])).toEqual({ n: [140, 140], o: 'L', clean: true });   // even on the right
    expect(blockNumbers([{ s: s(0, 0, 0, 0), rev: false }])).toBe(null);
  });
  it('joins pieces of the same street where nothing else meets them, and keeps the first id', () => {
    const a = { id: '1', name: 'rue Hart', c: [[0, 0], [1, 0]] }, b = { id: '2', name: 'rue Hart', c: [[2, 0], [1, 0]] };
    const cross = { id: '3', name: 'rue Brooks', c: [[2, 0], [2, 1]] };
    const out = joinBlocks([a, b, cross], [a, b, cross]);
    expect(out.map((x) => x.ids)).toEqual([['1', '2'], ['3']]);
    expect(out[0].pieces.map((p) => p.rev)).toEqual([false, true]);
    expect(compass([[-71.89, 45.4], [-71.89, 45.401]], 'R')).toBe('East');
  });
  it('the season\'s nights: November 15 to March 31, by their morning, in lists a saved alert can keep', () => {
    const d = nightDates(), all = Object.values(d).flat();
    expect(Object.keys(d)).toEqual(['nuits1', 'nuits2']);
    for (const l of Object.values(d)) expect(l.length).toBeLessThanOrEqual(96);
    expect(all.length).toBe(137);
    expect([all[0], all[all.length - 1]]).toEqual(['2026-11-15', '2027-03-31']);
    expect(nightRules()).toEqual([[-1, 0, 7, 0, 0, 15, 'nuits1'], [-1, 0, 7, 0, 0, 15, 'nuits2']]);
    expect(FLAGS).toBe(1 | 2 | 4 | 8);
  });
});

describe('the built data/sherbrooke/', () => {
  const seg = read('data/sherbrooke/segments.json'), city = read('data/sherbrooke/city.json'), report = read('data/sherbrooke/report.json');
  const blocks = seg.b;
  it('has every block once, both sides with the ban', () => {
    expect(blocks.length).toBeGreaterThan(6000);
    expect(new Set(blocks.map((b) => b.c)).size).toBe(blocks.length);
    const LABEL = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/, rules = JSON.stringify(nightRules());
    const bad = blocks.filter((b) => !b.s || b.g.length < 2 || b.d.map(([s]) => s).join() !== 'L,R'
      || b.d.some(([, label, r]) => !LABEL.test(label) || JSON.stringify(r) !== rules));
    expect(bad.slice(0, 3)).toEqual([]);
    for (const l of Object.values(seg.dates)) expect(l.length).toBeLessThanOrEqual(96);
  });
  it('known blocks: rue Wellington Nord downtown, odd numbers on its left; no highways or private roads', () => {
    expect(blocks.find((b) => b.s === 'rue Wellington Nord' && b.l === 'rue King Ouest - rue Albert')).toMatchObject({ h: 'Les Nations', n: [1, 71], o: 'L' });
    expect(blocks.filter((b) => b.s === 'rue King Ouest').length).toBeGreaterThan(50);
    expect(new Set(blocks.map((b) => b.h).filter(Boolean))).toEqual(new Set(['Les Nations', 'Fleurimont', 'Lennoxville', 'Brompton–Rock Forest–Saint-Élie–Deauville']));
    expect(blocks.some((b) => /^(autoroute|ruelle) /i.test(b.s))).toBe(false);
  });
  it('city.json: the switch rule (midnight to 7 AM), its season, French first, the fine and words without dashes', () => {
    expect(city).toMatchObject({ id: 'sherbrooke', tz: 'America/Toronto', fine: '$130', tow: 'sometimes', holidayRule: 'all',
      languages: ['fr', 'en'], winter: { from: WINTER.from, to: WINTER.to, start: 0, end: 7, declared: true } });
    expect(city.holidays).toEqual(HOLIDAYS);
    expect(city.words).toEqual(WORDS);
    expect(city.words_fr).toEqual(WORDS_FR);
    for (const s of city.sources) { expect(s.url).toMatch(/^https:/); expect(s.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    expect(JSON.stringify({ w: city.words, f: city.words_fr, n: city.winter })).not.toMatch(/—|–|~| - |<\/?(i|em)>/);
    // the City's calls by night (written once as no nights, then by scripts/cities/winter.mjs by hand; the refresh keeps its own)
    const sw = read('data/sherbrooke/winter.json');
    expect(sw.nights && typeof sw.nights).toBe('object');
    for (const [iso, n] of Object.entries(sw.nights)) { expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(n.state).toMatch(/^(on|lifted|pending)$/); }
    // per night (city.json winter.nightly): the ban stands every night unless the City lifts it, its call by 4 PM
    expect(city.winter.nightly).toEqual(NIGHTLY);
    expect(NIGHTLY).toMatchObject({ default: 'on', decides: 16 });
    expect(city.words_fr.winter.nightly).toEqual(NIGHTLY_FR);
    for (const k of ['call', 'why', 'lifted']) { expect(NIGHTLY[k], k).toBeTruthy(); expect(NIGHTLY_FR[k], k).toBeTruthy(); }
  });
  it('report.json: the numbers\' sides agree with the address points, the City clears nearly every mapped block, the nights', () => {
    expect(report.houseNumbers.agreesPct).toBeGreaterThan(98);
    expect(report.snowClearing.blocksCoveredPct).toBeGreaterThan(95);
    expect(report.nights.bySeason['2025-26']).toMatchObject({ nights: 137 });
    expect(report.exemptStreets.found.length).toBeGreaterThan(10);
  });
});
