// scripts/cities/barcelona.mjs: the City's sections, hours and rates read as CURB's rules, the sections placed on the
// OpenStreetMap blocks and their sides, and the holiday calendar. Rows are the City's own (Open Data BCN, December 2026).
import { describe, it, expect } from 'vitest';
import { parseAddress, nameKey, shortName, HOURS, rulesFor, paidEntry, RATES, holidaysFromPage, blocksOf, placeSections,
  sectionSides, sideRule, parseWkt, FLAG, BEACH, beachSeasons, SEASON, OFF_SEASON } from './barcelona.mjs';

describe('the City\'s words', () => {
  it('reads a section\'s address: street, number, type, and a loading section\'s own number dropped', () => {
    expect(parseAddress('ROGER DE FLOR, 79, C')).toEqual({ street: 'ROGER DE FLOR', number: 79, type: 'C' });
    expect(parseAddress('PORTAL NOU, 53 , C')).toEqual({ street: 'PORTAL NOU', number: 53, type: 'C' });
    expect(parseAddress('3138.- DIAGONAL, 393, AV')).toEqual({ street: 'DIAGONAL', number: 393, type: 'AV' });
    expect(parseAddress('PLAÇA, s/n, PL').number).toBeNull();
  });
  it('matches a section\'s street to OpenStreetMap\'s name, without the street words, articles and accents', () => {
    for (const [osm, city] of [['Carrer de Roger de Flor', 'ROGER DE FLOR'], ['Carrer d\'Aragó', 'ARAGO'], ['Carrer de Lluís el Piadós', 'LLUIS EL PIADOS'],
      ['Gran Via de les Corts Catalanes', 'CORTS CATALANES'], ['Avinguda Diagonal', 'DIAGONAL'], ['Passeig de Gràcia', 'GRACIA'],
      ['Carrer de Méndez Núñez', 'MENDEZ NUÑEZ'], ['Rambla de Catalunya', 'CATALUNYA']]) expect(nameKey(osm), osm).toBe(nameKey(city));
    expect(nameKey('Avinguda Diagonal (lateral mar)').startsWith(nameKey('DIAGONAL') + ' ')).toBe(true);
  });
  it('shortens a cross street as the card\'s line says it', () => {
    expect(shortName('Carrer de Pau Claris')).toBe('Pau Claris');
    expect(shortName('Carrer d\'Aragó')).toBe('Aragó');
    expect(shortName('Carrer dels Almogàvers')).toBe('Almogàvers');
    expect(shortName('Avinguda Diagonal')).toBe('Av. Diagonal');
    expect(shortName('Passeig de Gràcia')).toBe('Pg. de Gràcia');
    expect(shortName('Gran Via de les Corts Catalanes')).toBe('Gran Via');
  });
});

describe('rules', () => {
  it('reads each hours id the drawn sections use, as written by the City', () => {
    expect(rulesFor(HOURS.H5)).toEqual([1, 2, 3, 4, 5].map((d) => [d, 8, 20, 31, 0, FLAG.PAID]));
    expect(rulesFor(HOURS.H21)).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 9, 20, 31, 0, 128]));
    expect(rulesFor(HOURS.H23)).toEqual([...[1, 2, 3, 4, 5].map((d) => [d, 9, 20, 31, 0, 128]), [6, 9, 14, 31, 0, 128]]);
    // "inclòs festius": paid on the City's holidays too
    expect(rulesFor(HOURS.H29, true).every((r) => r[5] === 129)).toBe(true);
    // residents only: no parking in the exclusive hours, every day, holidays too; 0 to 24 is never
    expect(rulesFor(HOURS.H5E)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 8, 20, 31, 0, 33]));
    expect(rulesFor(HOURS.H5X)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 33]));
    expect(rulesFor(HOURS.H28)).toEqual([]);   // left out: football days
  });
  it('splits the beach zone into its seasons: every day April to September, its off-season hours October to March (BSM)', () => {
    const daily = rulesFor(HOURS.H29, true).map((r) => [...r, 0, 'B']);
    const icaria = beachSeasons(daily, BEACH['Avinguda d\'Icària']);
    expect(icaria.filter((r) => r[4] === SEASON)).toHaveLength(7);
    expect(icaria.filter((r) => r[4] === SEASON).every((r) => r[5] === 129 && r[1] === 9 && r[2] === 20)).toBe(true);
    expect(icaria.filter((r) => r[4] === OFF_SEASON)).toEqual([1, 2, 3, 4, 5].map((d) => [d, 9, 20, 31, OFF_SEASON, 128, 0, 'B']));
    // Salvador Espriu becomes Àrea Verda, 8 to 20, off season
    expect(beachSeasons(daily, BEACH['Carrer de Salvador Espriu']).filter((r) => r[4] === OFF_SEASON)[0]).toEqual([1, 8, 20, 31, OFF_SEASON, 128, 0, 'MB2']);
    expect(SEASON | OFF_SEASON).toBe(4095);
    expect(SEASON & OFF_SEASON).toBe(0);
  });
  it('turns a rate row into the card\'s rate span by environmental label, Eco to no label, and its longest stay', () => {
    const row = { ID_TARIFA: '46', CODI_TARIFA: 'A', IMPORT_FRACCIO: '2.5', TEMPS_MAXIM: '2', TIPUS_FRACCIO: '1' };
    expect(paidEntry(row)).toEqual({ rate: ['€2.50', '€3.75'], max: 120, zone: 'Àrea Blava (visitors)' });
    expect(paidEntry({ ...row, CODI_TARIFA: 'MA1', IMPORT_FRACCIO: '3', TEMPS_MAXIM: '1' })).toEqual({ rate: ['€3.00', '€4.25'], max: 60, zone: 'Àrea Verda (residents first)' });
    expect(paidEntry({ ...row, CODI_TARIFA: 'CYD' })).toBeNull();   // a loading rate: no card
    expect(() => paidEntry({ ...row, IMPORT_FRACCIO: '2.6' })).toThrow(/ordinance says 2.5/);   // the City changed its rates: stop
    expect(Object.values(RATES).map((r) => r.base)).toEqual([2.5, 2.25, 3, 3, 2.75]);   // Ordenança Fiscal 3.12, annex A 1.1 and 1.2
  });
});

// a tiny OSM: Carrer de Mallorca running east (nodes 1 to 3), Carrer de Pau Claris crossing it north at node 2
const osm = [
  { type: 'way', id: 10, tags: { highway: 'secondary', name: 'Carrer de Mallorca' }, nodes: [1, 2, 3], geometry: [{ lon: 2.160, lat: 41.39 }, { lon: 2.162, lat: 41.39 }, { lon: 2.164, lat: 41.39 }] },
  { type: 'way', id: 11, tags: { highway: 'residential', name: 'Carrer de Pau Claris' }, nodes: [4, 2, 5], geometry: [{ lon: 2.162, lat: 41.388 }, { lon: 2.162, lat: 41.39 }, { lon: 2.162, lat: 41.392 }] },
  { type: 'way', id: 12, tags: { highway: 'service' }, nodes: [6, 7], geometry: [{ lon: 2.161, lat: 41.39 }, { lon: 2.161, lat: 41.3905 }] },
];
const off = (m) => m / 111050;   // metres north as degrees
describe('blocks and sides', () => {
  const blocks = blocksOf(osm);
  it('cuts each road at its junctions; a service road is no block and cuts none; a block\'s id is its end nodes', () => {
    expect(blocks.map((b) => b.id).sort()).toEqual(['1-2', '2-3', '2-5', '4-2']);
    expect(blocks.find((b) => b.id === '1-2').name).toBe('Carrer de Mallorca');
  });
  it('puts a section on the side its pieces lie, and on its own street at a corner', () => {
    // north of Mallorca (left, looking east) and 6 m off its line; the section names Mallorca
    const t = { id: '1', type: 'VM', hours: '13', rate: '56', street: 'MALLORCA', number: 290, from: [2.1605, 41.39 + off(6)], to: [2.1615, 41.39 + off(6)] };
    const { placed } = placeSections([t], blocks);
    expect(placed).toHaveLength(1);
    expect(placed[0].block.id).toBe('1-2');
    expect(placed[0].side).toBe('L');
    expect(placed[0].off).toBeCloseTo(6, 0);
    // a piece near the corner that names Pau Claris goes to Pau Claris, even where Mallorca's line is as near
    const c = { id: '2', type: 'DUM', hours: '26', rate: '58', street: 'PAU CLARIS', number: 1, from: [2.162 + off(5) * 1.34, 41.3895], to: [2.162 + off(5) * 1.34, 41.3885] };
    expect(placeSections([c], blocks).placed[0].block.name).toBe('Carrer de Pau Claris');
  });
  it('a section hugging the centerline takes the side its number\'s parity is on in that block', () => {
    const at = (id, n, m) => ({ id, type: 'VM', hours: '13', rate: '56', street: 'MALLORCA', number: n, from: [2.1605, 41.39 + off(m)], to: [2.1615, 41.39 + off(m)] });
    // even numbers 5 m north (left), odd 5 m south; an odd section 0.8 m north of the line goes south, where the odd ones are
    const s = sectionSides(placeSections([at('a', 290, 5), at('b', 292, 5), at('c', 291, -5), at('d', 293, 0.8)], blocks).placed);
    expect(Object.fromEntries(s.map((x) => [x.tram.id, x.side]))).toEqual({ a: 'L', b: 'L', c: 'R', d: 'R' });
    expect(s.find((x) => x.tram.id === 'd').byParity).toBe(true);
  });
  it('a side takes the kind of most of the curb a car may use, not loading or coach spaces', () => {
    const horaris = new Map([['13', { CODI_HORARI: 'H5', INCLUS_FESTIUS: '0' }], ['26', { CODI_HORARI: 'Z2', INCLUS_FESTIUS: '0' }], ['76', { CODI_HORARI: 'H5E', INCLUS_FESTIUS: '0' }]]);
    const rates = new Map([['56', { CODI_TARIFA: 'MB2' }], ['58', { CODI_TARIFA: 'CYD' }], ['52', { CODI_TARIFA: 'RES' }]]);
    const sec = (type, hours, rate, along) => ({ tram: { type, hours, rate }, along });
    expect(sideRule([sec('VM', '13', '56', 40), sec('DUM', '26', '58', 25)], horaris, rates))
      .toEqual({ rules: [1, 2, 3, 4, 5].map((d) => [d, 8, 20, 31, 0, 128, 0, 'MB2']), type: 'VM', hours: 'H5', rate: 'MB2' });
    expect(sideRule([sec('DUM', '26', '58', 25)], horaris, rates)).toEqual({ skip: 'no space a car may use' });
    expect(sideRule([sec('VM', '13', '56', 12), sec('DUM', '26', '58', 30)], horaris, rates)).toEqual({ skip: 'loading or coach spaces are most of the curb' });
    // Carrer del Bruc 4 (Street View, July 2024: blue paint and the Àrea Blava sign): 14.4 m of Àrea Blava beside 14.9 m of loading
    expect(sideRule([sec('AZL', '13', '56', 14.4), sec('DUM', '26', '58', 14.9)], horaris, rates).type).toBe('AZL');
    expect(sideRule([sec('VM', '13', '56', 22), sec('DUM', '26', '58', 30)], horaris, rates).rate).toBe('MB2');   // 20 m of its own
    expect(sideRule([sec('VR', '76', '52', 30), sec('VM', '13', '56', 10)], horaris, rates)).toEqual({ rules: [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 8, 20, 31, 0, 33]), type: 'VR', hours: 'H5E' });
    // Torrent d'en Vidalet 45: residents only with the paid zone's hours, never drawn as paid
    expect(sideRule([sec('VR', '13', '52', 30)], horaris, rates)).toEqual({ skip: 'H5: paid hours on a residents only section' });
  });
});

describe('the City\'s holidays and neighborhoods', () => {
  it('reads the calendar page, year by year', () => {
    const html = '<h2>2026</h2><li><span>24 September</span><b>Mare de Déu de la Mercè</b><i>(L)</i></li><h2>2027</h2><li><span>17 May</span><b>Whit Monday / Pentecost Monday</b></li>';
    expect(holidaysFromPage(html)).toEqual({ '2026-09-24': 'Mare de Déu de la Mercè', '2027-05-17': 'Whit Monday / Pentecost Monday' });
  });
  it('reads a neighborhood\'s WKT polygon', () => {
    expect(parseWkt('POLYGON ((2.1 41.3, 2.2 41.3, 2.2 41.4, 2.1 41.3))')).toEqual([[[[2.1, 41.3], [2.2, 41.3], [2.2, 41.4], [2.1, 41.3]]]]);
  });
});
