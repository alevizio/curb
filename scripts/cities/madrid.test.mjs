// scripts/cities/madrid.mjs: the SER's spaces read as CURB's rules and rates, the points placed on the OpenStreetMap blocks and
// their sides, and the SER's own fines. Rows are the City's own (datos.madrid.es, December 2026).
import { describe, it, expect } from 'vitest';
import { serRules, RATES, LABELS, labelRate, paidEntry, AUGUST, NOT_AUGUST, SHORT_DAYS, CITY_DAYS, utmToLonLat, nameKey, streetName,
  numberOf, shortName, fineAddress, pointSides, sideColour, serFines, COLOURS } from './madrid.mjs';

describe('rules', () => {
  it('every colour\'s hours: weekdays 9 to 21 but August, 9 to 15 in August, Saturday 9 to 15, 24 and 31 December 9 to 15', () => {
    const r = serRules('verde');
    expect(r).toHaveLength(12);
    expect(r.slice(0, 5)).toEqual([1, 2, 3, 4, 5].map((d) => [d, 9, 21, 31, NOT_AUGUST, 144, 0, 'verde']));   // 128 | 16: stopped on cityHolidays
    expect(r.slice(5, 10)).toEqual([1, 2, 3, 4, 5].map((d) => [d, 9, 15, 31, AUGUST, 128, 0, 'verde']));
    expect(r[10]).toEqual([6, 9, 15, 31, 0, 128, 0, 'verde']);
    expect(r[11]).toEqual([-1, 9, 15, 0, 0, 128, 'short', 'verde']);
    expect(AUGUST | NOT_AUGUST).toBe(4095);
    expect(Object.keys(CITY_DAYS)).toEqual(SHORT_DAYS);
    // the short days on the weekdays they fall on
    expect(SHORT_DAYS.map((d) => new Date(d + 'T12:00:00Z').getUTCDay()).every((d) => d >= 1 && d <= 5)).toBe(true);
  });
  it('the price by environmental label, rounded as the ordinance says: to the cent, then to the nearest five cents', () => {
    expect(labelRate(1.10, LABELS.ECO)).toBe(0.30);   // 0.275 → 0.28 → 0.30
    expect(labelRate(1.10, LABELS.B)).toBe(1.30);     // 1.32 → 1.30
    expect(labelRate(2.05, LABELS.ECO)).toBe(0.50);   // 0.5125 → 0.51 → 0.50
    expect(labelRate(2.05, LABELS.B)).toBe(2.45);     // 2.46 → 2.45
    expect(labelRate(2.05, -0.10)).toBe(1.85);        // the C label in 2026, as the City's news gives it
    expect(labelRate(0.50, LABELS.ECO)).toBe(0.15);   // 0.125 → 0.13 → 0.15
  });
  it('the card\'s span, ECO to B, and the longest stay', () => {
    expect(paidEntry(RATES.Azul)).toEqual({ rate: ['€0.30', '€1.30'], max: 240, zone: 'Plaza azul (visitors)' });
    expect(paidEntry(RATES.Verde)).toEqual({ rate: ['€0.50', '€2.45'], max: 120, zone: 'Plaza verde (residents first)' });
    expect(paidEntry(RATES.Naranja).max).toBe(720);
    expect(paidEntry(RATES.Rojo).rate).toEqual(['€0.15', '€0.70']);
  });
});

describe('the City\'s coordinates and names', () => {
  it('turns ETRS89 UTM 30N into longitude and latitude (the Puerta del Sol\'s kilometre zero)', () => {
    const [lon, lat] = utmToLonLat(440315, 4474256);
    expect(lon).toBeCloseTo(-3.7036, 3);
    expect(lat).toBeCloseTo(40.4167, 3);
  });
  it('matches the City\'s street to OpenStreetMap\'s name', () => {
    expect(streetName('BRAVO MURILLO, CALLE, DE')).toBe('BRAVO MURILLO');
    for (const [osm, city] of [['Calle de Bravo Murillo', 'BRAVO MURILLO, CALLE, DE'], ['Paseo de la Castellana', 'CASTELLANA, PASEO, DE LA'],
      ['Calle de Fernando el Católico', 'FERNANDO EL CATOLICO, CALLE, DE'], ['Glorieta de Bilbao', 'BILBAO, GLORIETA, DE']]) expect(nameKey(osm), osm).toBe(nameKey(streetName(city)));
    expect(numberOf('22 B')).toBe(22);
    expect(numberOf('Sin asignar')).toBeNull();
    expect(shortName('Calle de Alcalá')).toBe('Alcalá');
    expect(shortName('Avenida de América')).toBe('Av. de América');
  });
  it('reads a fine\'s address', () => {
    expect(fineAddress('CL AVIADOR ZORITA 8')).toEqual({ key: nameKey('AVIADOR ZORITA'), number: 8 });
    expect(fineAddress('PO CASTELLANA 141')).toEqual({ key: 'CASTELLANA', number: 141 });
    expect(fineAddress('CL JULIAN BESTEIRO 19 F')).toEqual({ key: nameKey('JULIAN BESTEIRO'), number: 19 });
    expect(fineAddress('CL VIZCAINOS F16')).toEqual({ key: 'VIZCAINOS', number: 16 });
  });
});

describe('sides', () => {
  const block = { id: 'a-b' };
  const pt = (number, off, colour = 'Verde', spaces = 4) => ({ pt: { number, colour, spaces }, block, off });
  it('a point off the line keeps its side; one on the line takes its number\'s side, as the points off the line show it', () => {
    const { points, fit } = pointSides([pt(1, 4), pt(3, 5), pt(2, -4), pt(4, -3), pt(5, 0.5), pt(6, 1.2)]);
    expect(points.map((p) => p.side)).toEqual(['L', 'L', 'R', 'R', 'L', 'R']);
    expect(points.map((p) => p.byParity)).toEqual([false, false, false, false, false, true]);
    expect(fit).toEqual({ blocks: 1, agree: 1, spaces: 16, spacesAgree: 16 });
  });
  it('a side takes the colour of most of its spaces; high rotation spaces and lone spaces are left out', () => {
    expect(sideColour([pt(1, 3, 'Verde', 6), pt(3, 3, 'Azul', 4)])).toMatchObject({ colour: 'Verde', spaces: 6, mixed: true });
    expect(sideColour([pt(1, 3, 'Alta', 6)]).skip).toMatch(/high rotation/);
    expect(sideColour([pt(1, 3, 'Azul', 1)]).skip).toMatch(/fewer than two/);
    expect(Object.values(COLOURS).sort()).toEqual(['Alta', 'Azul', 'Naranja', 'Rojo', 'Verde']);
  });
});

describe('the SER\'s own fines', () => {
  it('reads the no ticket and overstay fines, their hour and address, past the NUL bytes some rows carry', () => {
    const head = 'CALIFICACION;LUGAR;MES;ANIO;HORA;IMP_BOL;DESCUENTO; PUNTOS;DENUNCIANTE;HECHO-BOL;VEL_LIMITE;VEL_CIRCULA ;COORDENADA-X;COORDENADA-Y';
    const rows = ['LEVE      ;PZ SAN JUAN DE LA CRUZ 10               ;06;2026;19.28;  90.00;SI;00;SER                           ;ESTACIONAR, SIN LA CORRESPONDIENTE AUTORIZACIÓN, EN LUGAR HABILITADO PARA EL ESTACIONAMIENTO CON LIMITACIÓN HORARIA.         ;   ;   ;           ;           ',
      'LEVE      ;CL AVIADOR ZORITA 8                     ;06;2026;11.25;  60.00;SI;00;SER                           ;ESTACIONAR CON AUTORIZACIÓN NO VÁLIDA.\0                                                                                       ;   ;   ;           ;           ',
      'LEVE      ;CL PONZANO 24                           ;06;2026;20.40;  30.00;SI;00;SER                           ;ESTACIONAR CON AUTORIZACIÓN EN LUGAR HABILITADO PARA EL ESTACIONAMIENTO CON LIMITACIÓNHORARIA,REBASANDO EL TIEMPO;   ;   ;           ;           ',
      'LEVE      ;TOMAS BORRAS, 5                         ;06;2026;09.48;  90.00;SI;00;AGENTES DE MOVILIDAD          ;ESTACIONAR EN LUGAR PROHIBIDO.;   ;   ;    4408.49;   44721.33'];
    const f = serFines([head, ...rows].join('\r\n'));
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({ what: 'noTicket', amount: 90, address: { key: nameKey('SAN JUAN DE LA CRUZ'), number: 10 } });
    expect(f[0].hour).toBeCloseTo(19 + 28 / 60, 5);
    expect(f[1]).toMatchObject({ what: 'overstay', amount: 30 });
  });
});
