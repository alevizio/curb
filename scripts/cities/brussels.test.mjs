// scripts/cities/brussels.mjs: the Region's rule table, a space's week, the names the agency's files carry, placing spaces on their
// side, and a side's rule, with real rows of parking.brussels's data (read 15 December 2026).
import { describe, it, expect } from 'vitest';
import { daysOf, zoneName, hourlyRates, readRules, spaceWeek, fixText, nameKey, both, houseNumber, csvRows, wktPoints, placeSpaces,
  lineSide, streetOfLine, sideRules } from './brussels.mjs';
import { ST, SLOTS, frame, blockGrid, priceTable } from './dutch-curbs.mjs';

const HEAD = 'FID,code,type_validity,niscode,typreg_nameeng,type_nameeng,startday_nameeng,endday_nameeng,starthour,endhour,maxtime,freetime,charge30,charge60,charge120,charge180,charge240,chargeextra,fee';
const RULES = csvRows([HEAD,
  'regulation_surfaces.1,PB19A90,dominant,21019,« Resident reserved » zone,Reserved,Monday,Sunday,00:00,23:59,-,0,-,-,-,-,-,-,25',
  'regulation_surfaces.2,PB19A40,dominant,21019,Blue zone,Disk,Monday,Saturday,09:00,18:00,120,0,-,-,-,-,-,-,37',
  'regulation_surfaces.3,PB15A00,secondary,21015,Green zone,Payable except permit,Monday,Saturday,18:00,21:00,-,15,0.9,1.8,5.5,8.2,10.9,2.7,37',
  'regulation_surfaces.4,PB15A00,dominant,21015,Red zone,Payable,Monday,Saturday,09:00,18:00,120,15,0.9,3.6,9.2,-,-,-,42',
  'regulation_surfaces.5,PB09A30,dominant,21009,Green zone,Payable except permit,Monday,Saturday,09:00,18:00,-,15,0.9,1.8,5.5,8.2,10.9,2.7,37',
  'regulation_surfaces.6,PB05A00,dominant,21005,Red zone,Payable,Monday,Saturday,09:00,19:00,120,15,1.1,2.2,4.4,-,-,-,42',
  'regulation_surfaces.7,PB04A20,dominant,21004,Grey zone,Payable except permit,Monday,Sunday,09:00,21:00,270,20,0.9,3.6,9.2,14.8,20.4,-,47',
  'regulation_surfaces.8,PB01A41,event-based,21001,Event zone,Payable except permit,Sunday,Sunday,12:00,23:59,60,0,3.1,8.3,18.3,34.6,50.4,-,50',
].join('\n'));
const rules = readRules(RULES);
const slot = (day, h, m = 0) => day * 96 + h * 4 + Math.floor(m / 15);

describe('the rule table', () => {
  it('reads its days, "Monday" to "Saturday", "Saturday" to "Sunday", "Sunday" to "Sunday"', () => {
    expect(daysOf('Monday', 'Saturday')).toEqual([1, 2, 3, 4, 5, 6]);
    expect(daysOf('Saturday', 'Sunday')).toEqual([6, 0]);
    expect(daysOf('Sunday', 'Sunday')).toEqual([0]);
    expect(daysOf('Funday', 'Sunday')).toBe(null);
  });
  it('prices each further hour of a stay, within its longest stay: red €3.60 then €5.60, green from €1.80 to €3.70', () => {
    expect(hourlyRates(RULES[3])).toEqual([3.6, 5.6]);   // €0.90 the first half hour, €2.70 the second, €5.60 the second hour
    expect(hourlyRates(RULES[4])).toEqual([1.8, 3.7, 2.7, 2.7, 2.7]);   // no longest stay: the extra hour too
    expect(hourlyRates(RULES[6])).toEqual([3.6, 5.6, 5.6, 5.6]);   // grey: 4 h 30 at most
    expect(hourlyRates(RULES[5])).toEqual([2.2, 2.2]);   // Etterbeek's red zone
  });
  it('names the zone as its signs do, and says a residents\' card parks free in grey and green zones', () => {
    expect(zoneName('Green zone (week)', 'Payable except permit')).toBe('Green zone (free with a residents\' card)');
    expect(zoneName('Red zone', 'Payable')).toBe('Red zone');
    expect(zoneName('Blue zone', 'Disk')).toBe('');
  });
  it('leaves a zone paid around the clock out (Rue d\'Aerschot\'s PB15A32), until the Region confirms it', () => {
    const r = readRules(csvRows([HEAD, 'regulation_surfaces.9,PB15A32,dominant,21015,Green zone,Payable except permit,Monday,Sunday,00:00,23:59,-,15,0.9,1.8,5.5,8.2,10.9,2.7,37'].join('\n')));
    expect(r.PB15A32.windows[0].use).toBe('other');
  });
  it('keeps a code\'s windows, its secondary ones too, and leaves event days out', () => {
    expect(rules.PB15A00.windows.map((w) => [w.from / 60, w.to / 60, w.entry.zone])).toEqual([[18, 21, 'Green zone (free with a residents\' card)'], [9, 18, 'Red zone']]);
    expect(rules.PB15A00.windows[1].entry).toEqual({ rate: ['€3.60', '€5.60'], max: 120, zone: 'Red zone' });
    expect(rules.PB04A20.windows[0]).toMatchObject({ use: 'paid', sunday: true, from: 540, to: 1260, entry: { rate: ['€3.60', '€5.60'], max: 270 } });
    expect(rules.PB19A90.windows[0]).toMatchObject({ use: 'permit', to: 1440 });   // 23:59 ends the day
    expect(rules.PB19A40.windows[0].use).toBe('limited');
    expect(rules.PB01A41).toBe(undefined);
  });
});

describe('a space\'s week, for a car without a residents\' card', () => {
  it('is paid in its zone\'s hours and free outside them, with the card\'s entry by the quarter hour', () => {
    const w = spaceWeek({ typres: '0', code: 'PB15A00' }, rules);
    expect(w.use).toBe('paid');
    expect(w.slots[slot(1, 8, 45)]).toBe(ST.FREE);
    expect(w.slots[slot(1, 9)]).toBe(ST.PAID);
    expect(w.entries[slot(1, 9)].zone).toBe('Red zone');
    expect(w.entries[slot(1, 19)].zone).toMatch(/^Green zone/);
    expect(w.slots[slot(0, 12)]).toBe(ST.FREE);   // Sunday
    expect(w.sunday).toBe(false);
  });
  it('is no parking in a space reserved for others (a disabled driver\'s, typres 5), whatever its zone', () => {
    const w = spaceWeek({ typres: '5', code: 'PB19A30' }, rules);
    expect(w.use).toBe('no');
    expect(w.slots.every((s) => s === ST.NO)).toBe(true);
  });
  it('is a time limit in a blue zone and in a 30 minute zone, which CURB doesn\'t draw yet', () => {
    expect(spaceWeek({ typres: '0', code: 'PB19A40' }, rules).use).toBe('limited');
    expect(spaceWeek({ typres: '16', code: 'PB09A30' }, rules).use).toBe('limited');
  });
  it('is residents only at every hour in a residents\' zone, free where the code is FREE, unknown for a code the table lacks', () => {
    expect(spaceWeek({ typres: '0', code: 'PB19A90' }, rules).slots.every((s) => s === ST.PERMIT)).toBe(true);
    expect(spaceWeek({ typres: '0', code: 'FREE' }, rules).slots.every((s) => s === ST.FREE)).toBe(true);
    expect(spaceWeek({ typres: '0', code: 'PB99A99' }, rules).use).toBe('other');
  });
});

describe('names', () => {
  it('undoes the code pages the agency\'s names went through', () => {
    expect(fixText('FranÃƒÂ§ois Ruytinxstraat')).toBe('François Ruytinxstraat');
    expect(fixText('ValÃƒÂ¨re Broekaertstraat')).toBe('Valère Broekaertstraat');
    expect(fixText('Rue Val├¿re Broekaert')).toBe('Rue Valère Broekaert');
    expect(fixText('Chauss├®e de Mons')).toBe('Chaussée de Mons');
    expect(fixText('Antoine BrÃ©artstraat')).toBe('Antoine Bréartstraat');
    expect(fixText('Rue Grétry')).toBe('Rue Grétry');
  });
  it('writes a street as Brussels signs it, French above Dutch, once where both are the same', () => {
    expect(both('Rue de la Loi', 'Wetstraat')).toBe('Rue de la Loi / Wetstraat');
    expect(both('Dieweg', 'Dieweg')).toBe('Dieweg');
    expect(both('Rue Grétry', 'GrÃƒÂ©trystraat')).toBe('Rue Grétry / Grétrystraat');
    expect(nameKey('Rue Antoine Bréart')).toBe(nameKey('rue antoine breart'));
  });
  it('reads a house number\'s numeric part', () => {
    expect([houseNumber('13A'), houseNumber('61/1'), houseNumber('2BIS'), houseNumber(''), houseNumber('0')]).toEqual([13, 61, 2, null, null]);
  });
  it('reads the WFS\'s CSV, its geometries quoted with their commas', () => {
    const rows = csvRows('FID,id,geom,start_nr\nx.1,12,"MULTILINESTRING ((4.3241 50.8826, 4.3240 50.8824))",85\n');
    expect(rows).toEqual([{ FID: 'x.1', id: '12', geom: 'MULTILINESTRING ((4.3241 50.8826, 4.3240 50.8824))', start_nr: '85' }]);
    expect(wktPoints(rows[0].geom)).toEqual([[4.3241, 50.8826], [4.324, 50.8824]]);
  });
});

describe('placing spaces on their side', () => {
  // a street running east, 100 m, with a cross street at its west end; its north side's street-side line 6 m off, two spaces 3 m off
  const F = frame(50.846, 4.352), m = (dx, dy) => [4.352 + dx / (Math.cos(50.846 * Math.PI / 180) * 111320), 50.846 + dy / 111250];
  const street = { id: '1-2', way: 7, fr: 'Rue de la Loi', nl: 'Wetstraat', coords: [m(0, 0), m(100, 0)], keys: [nameKey('Rue de la Loi'), nameKey('Wetstraat'), '#7'] };
  const cross = { id: '1-3', way: 8, fr: 'Rue Ducale', nl: 'Hertogsstraat', coords: [m(0, 0), m(0, 100)], keys: [nameKey('Rue Ducale'), nameKey('Hertogsstraat'), '#8'] };
  for (const b of [street, cross]) b.len = F.lineLen(b.coords);
  const near = blockGrid([street, cross], F);
  const line = [m(5, 6), m(95, 6)];
  it('puts a space on the nearest block of its own street, never the cross street it is nearer to', () => {
    const sp = { ll: m(3, 2.5) }, keys = () => [nameKey('Wetstraat')];
    const { placed, unplaced } = placeSpaces([sp], near, keys);
    expect(unplaced).toEqual([]);
    expect(placed[0].block).toBe(street);
    expect(placed[0].side).toBe('L');   // north of a street running east
  });
  it('leaves a space no block of its street is near', () => {
    expect(placeSpaces([{ ll: m(50, 40) }], near, () => [nameKey('Wetstraat')]).unplaced.length).toBe(1);
  });
  it('takes the side its street side\'s line lies on', () => {
    expect(lineSide(line, street)).toBe('L');
    expect(lineSide([m(5, -6), m(95, -6)], street)).toBe('R');
  });
  it('finds the street an unnamed street side runs along by its line, not the cross street', () => {
    expect(streetOfLine(line, (ll) => near(ll, 25))).toBe(street.keys);
  });
});

describe('a side\'s rule', () => {
  const bay = (code, typres = '0', len = 5) => ({ len, ...spaceWeek({ typres, code }, rules) });
  it('is paid in its zone\'s hours, priced for the card, and paid on holidays only where the zone is paid every day', () => {
    const prices = priceTable(), r = sideRules([bay('PB09A30'), bay('PB09A30'), bay('PB09A30')], prices);
    expect(r.kind).toBe('paid');
    expect(r.rules.map((x) => x.slice(0, 6))).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 9, 18, 31, 0, 128]));
    expect(prices.paid[r.rules[0][7]]).toEqual({ rate: ['€1.80', '€3.70'], zone: 'Green zone (free with a residents\' card)' });
    const grey = sideRules([bay('PB04A20'), bay('PB04A20')], priceTable());
    expect(grey.rules.map((x) => x[5])).toEqual([129, 129, 129, 129, 129, 129, 129]);
  });
  it('cuts its paid hours where the price changes, each window priced by its own zone (Schaerbeek\'s red until 6 PM, then green)', () => {
    const prices = priceTable(), r = sideRules([bay('PB15A00'), bay('PB15A00')], prices);
    expect(r.rules.filter((x) => x[0] === 1).map((x) => [x[1], x[2], prices.paid[x[7]].zone])).toEqual([[9, 18, 'Red zone'], [18, 21, 'Green zone (free with a residents\' card)']]);
    expect(r.rules.length).toBe(12);
  });
  it('is no parking at every hour where reserved spaces hold most of its kerb, residents only where residents\' spaces do', () => {
    const never = sideRules([bay('PB09A30', '5', 10), bay('PB09A30', '13', 10), bay('PB09A30')], priceTable());
    expect(never.kind).toBe('never');
    expect(never.rules.map((x) => x[5])).toEqual(Array(7).fill(33));
    expect(sideRules([bay('PB19A90'), bay('PB19A90')], priceTable()).rules.map((x) => x[5])).toEqual(Array(7).fill(289));
  });
  it('is left out where a parking disc zone holds half its kerb', () => {
    expect(sideRules([bay('PB19A40'), bay('PB09A30')], priceTable()).skip).toMatch(/parking disc/);
  });
  it('has 672 quarter hours a week', () => { expect(bay('FREE').slots.length).toBe(SLOTS); });
});
