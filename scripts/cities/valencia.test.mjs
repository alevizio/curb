// scripts/cities/valencia.mjs: the ORA's colours read as CURB's rules, its painted strokes placed on the OpenStreetMap blocks and
// their sides, and Spain's holidays from the BOE. Rows are the City's own (València Open Data, December 2026).
import { describe, it, expect } from 'vitest';
import { boeHolidays, englishHolidays, LOCAL, blueRules, GREEN_RULES, SAT_MORNING, PAID, CENTRO, nameKey, shortName, barrioName,
  strokeOf, covered, sideColour, kindOf, FLAG, CENTER_M } from './valencia.mjs';

// the BOE's table as the page writes it (BOE-A-2026-21254, three of its rows; the header names the regions in order)
const BOE = `<table><tr><th rowspan="2">Fecha de las fiestas</th><th colspan="3">Comunidades autónomas</th></tr>
<tr><th>Andalucía</th><th>Com. de Madrid</th><th>Comunitat Valenciana</th></tr>
<tr><td>Enero</td><td></td><td></td><td></td></tr>
<tr><td>1 Año Nuevo.</td><td>*</td><td>*</td><td>*</td></tr>
<tr><td>Marzo</td><td></td><td></td><td></td></tr>
<tr><td>19 San José.</td><td></td><td>**</td><td>**</td></tr>
<tr><td>25 Jueves Santo.</td><td>**</td><td>**</td><td></td></tr>
<tr><td>29 Lunes de Pascua.</td><td></td><td></td><td>***</td></tr></table>`;

describe('holidays', () => {
  it('reads one region\'s column of the BOE\'s yearly list', () => {
    expect(boeHolidays(BOE, 2027, /Valenciana/)).toEqual({ '2027-01-01': 'Año Nuevo', '2027-03-19': 'San José', '2027-03-29': 'Lunes de Pascua' });
    expect(boeHolidays(BOE, 2027, /Madrid/)).toEqual({ '2027-01-01': 'Año Nuevo', '2027-03-19': 'San José', '2027-03-25': 'Jueves Santo' });
    expect(() => boeHolidays(BOE, 2027, /Galicia/)).toThrow(/no column/);
  });
  it('names them in English, and stops on a name it doesn\'t know', () => {
    expect(englishHolidays({ '2027-03-29': 'Lunes de Pascua', '2027-12-25': 'Natividad del Señor' })).toEqual({ '2027-03-29': 'Easter Monday', '2027-12-25': 'Christmas Day' });
    expect(() => englishHolidays({ '2027-07-25': 'Santiago Apóstol' })).toThrow(/no English name/);
  });
  it('carries the City\'s two local days of 2026 and 2027 (the Pleno, July 2026)', () => {
    expect(LOCAL).toEqual({ '2026-01-22': 'Sant Vicent Màrtir', '2026-04-13': 'Sant Vicent Ferrer', '2027-01-22': 'Sant Vicent Màrtir', '2027-04-05': 'Sant Vicent Ferrer' });
  });
});

describe('rules', () => {
  it('a blue side: Monday to Saturday 9 to 14 and 16 to 20, paid, its rate named; holidays stop it', () => {
    const r = blueRules('CIRILO AMOROS', 'centro');
    expect(r).toHaveLength(12);
    expect(r.filter((x) => x[0] === 6)).toEqual([[6, 9, 14, 31, 0, 128, 0, 'centro'], [6, 16, 20, 31, 0, 128, 0, 'centro']]);
    expect(r.every((x) => x[5] === FLAG.PAID)).toBe(true);   // no flag 1: "Los días festivos la zona azul está exenta de pago"
  });
  it('on the FAQ\'s twelve streets, Saturdays 9 to 14 only, as the City\'s data names them', () => {
    for (const s of ['BRASIL', 'LLORCA', 'EMILIO BARO', 'SANTOS JUSTO Y PASTOR', 'SAN FELIPE NERI']) {
      const r = blueRules(s, 'general');
      expect(r, s).toHaveLength(11);
      expect(r.filter((x) => x[0] === 6), s).toEqual([[6, 9, 14, 31, 0, 128, 0, 'general']]);
    }
    expect(SAT_MORNING.size).toBe(13);   // twelve streets, Lorca spelled both ways
  });
  it('a green side is residents only at every hour, holidays too: the never kind', () => {
    expect(GREEN_RULES).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 33]));
  });
  it('the blue rates: the centre\'s three districts €1.00 the first hour, the rest €0.80, 2 hours at most', () => {
    expect(PAID.centro).toEqual({ rate: '€1.00', max: 120, zone: 'Zona Azul (visitors)' });
    expect(PAID.general.rate).toBe('€0.80');
    expect([...CENTRO]).toEqual(['1', '2', '3']);
  });
});

describe('names', () => {
  it('matches the City\'s street (Spanish, capitals) to OpenStreetMap\'s names', () => {
    for (const [osm, city] of [['Calle de Pedro III el Grande', 'PEDRO III EL GRANDE'], ['Avinguda del Regne de València', 'REGNE DE VALENCIA'],
      ['Avenida de Blasco Ibáñez', 'BLASCO IBAÑEZ'], ['Carrer de Sueca', 'SUECA'], ['Calle de San Vicente Mártir', 'SAN VICENTE MARTIR'],
      ['Gran Via del Marqués del Túria', 'MARQUES DEL TURIA']]) expect(nameKey(osm), osm).toBe(nameKey(city));
  });
  it('shortens a cross street, and writes a barrio as the City spells it', () => {
    expect(shortName('Carrer de Sueca')).toBe('Sueca');
    expect(shortName('Carrer de l\'Almirall Cadarso')).toBe('Almirall Cadarso');
    expect(shortName('Avinguda del Regne de València')).toBe('Av. del Regne de València');
    expect(barrioName('RUSSAFA')).toBe('Russafa');
    expect(barrioName('EL BOTANIC')).toBe('El Botànic');
    expect(barrioName('LA PETXINA')).toBe('La Petxina');
    expect(barrioName('EL PLA DEL REMEI')).toBe('El Pla del Remei');
  });
});

describe('strokes and sides', () => {
  // a blue stroke of the City's layer (OBJECTID 12689949 of layer 205): a dash about 5 m long, 10 cm wide
  const dash = { type: 'LineString', coordinates: [[-0.39324070462029576, 39.474379084603498], [-0.39321667839623531, 39.4744220131875],
    [-0.39321561069295685, 39.474421655910739], [-0.39323963691752745, 39.474378727326965], [-0.39324070462029576, 39.474379084603498]] };
  it('reads a painted stroke\'s length and middle', () => {
    const s = strokeOf(dash);
    expect(s.len).toBeGreaterThan(5.1);
    expect(s.len).toBeLessThan(5.2);
  });
  it('counts the curb a dashed line runs along, gaps between dashes included', () => {
    expect(covered([[0, 1], [2, 3], [4, 5]])).toBe(5);
    expect(covered([[0, 1], [20, 21]])).toBe(2);   // two dashes 19 m apart: two stretches
  });
  it('a side takes the car colour that marks most of its curb', () => {
    const p = (color, t0, off = 3, grupo = 'EstacionamientoORA10') => ({ s: { grupo, color }, t0, t1: t0 + 1, off });
    const blue = Array.from({ length: 10 }, (_, i) => p('Azul', i * 2));
    expect(sideColour(blue)).toMatchObject({ colour: 'Azul' });
    expect(sideColour([...blue, ...Array.from({ length: 20 }, (_, i) => p('Verde', 30 + i * 2))])).toMatchObject({ colour: 'Verde' });
    expect(sideColour([p('Azul', 0)]).skip).toMatch(/no bay/);   // under 5 m
    expect(sideColour(Array.from({ length: 10 }, (_, i) => p('Blanco', i * 2, 3, 'EstacionamientoORAMotos10'))).skip).toMatch(/no bay/);
    // strokes on the line: which side they mark can't be told
    expect(sideColour(Array.from({ length: 10 }, (_, i) => p('Azul', i * 2, CENTER_M / 2))).skip).toMatch(/centerline/);
    expect(kindOf('EstacionamientoORAMinus10', 'Azul')).toBe('other');
  });
});
