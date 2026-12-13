// Tests for the Buenos Aires build (scripts/cities/buenos-aires.mjs): the City's rule strings, names, holidays.
import { describe, it, expect } from 'vitest';
import { rulesFor, kindOf, nameEs, holidaysFrom, derivedHolidays, parsePaid, FLAG, RULES, PAID_RULES } from './buenos-aires.mjs';

describe('rulesFor: the layer\'s seven rule strings', () => {
  it('knows every one, and nothing else', () => {
    expect(Object.keys(RULES)).toHaveLength(7);
    for (const s of Object.keys(RULES)) expect(rulesFor(s), s).not.toBeNull();
    expect(rulesFor('PROHIBIDO ESTACIONAR SABADOS')).toBeNull();
  });
  it('free all day has no rules, angle parking keeps a note', () => {
    expect(rulesFor('PERMITIDO ESTACIONAR 24 HORAS')).toEqual({ kind: 'free', rules: [] });
    expect(rulesFor('PERMITIDO ESTACIONAR A 45° 24 HORAS').note).toBe('angle parking, 45°');
  });
  it('the avenue rule: Monday to Friday 7 to 21, towable, no parking, off on holidays', () => {
    const { kind, rules } = rulesFor('PROHIBIDO ESTACIONAR DIAS HABILES DE 7 A 21 HORAS');
    expect(kind).toBe('weekdays');
    expect(rules).toEqual([1, 2, 3, 4, 5].map((d) => [d, 7, 21, 31, 0, FLAG.TOW | FLAG.NO_PARKING]));
    expect(rules.every((r) => !(r[5] & FLAG.NOT_SUSPENDED))).toBe(true);
  });
  it('never: every day all day, holidays too; "y detenerse" adds no stopping', () => {
    const never = rulesFor('PROHIBIDO ESTACIONAR 24 HORAS'), nostop = rulesFor('PROHIBIDO ESTACIONAR Y DETENERSE 24 HORAS');
    expect(never.kind).toBe('never');
    expect(never.rules.map((r) => r[0])).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(never.rules.every((r) => r[1] === 0 && r[2] === 24 && r[5] === (FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING))).toBe(true);
    expect(nostop.kind).toBe('nostop');
    expect(nostop.rules.every((r) => r[5] & FLAG.NO_STOPPING)).toBe(true);
  });
  it('kindOf reads each kind back from its rules', () => {
    for (const s of Object.keys(RULES)) { const r = rulesFor(s); expect(kindOf(r.rules), s).toBe(r.kind); }
  });
});

describe('nameEs: the callejero\'s map names, as people write them', () => {
  it.each([
    ['AV. SANTA FE', 'Av. Santa Fe'], ['AV. 9 DE JULIO', 'Av. 9 de Julio'], ['AV.GRAL PAZ', 'Av. Gral Paz'],
    ['AV.DEL LIBERTADOR', 'Av. del Libertador'], ['TTE.GRAL.PABLO RICCHERI', 'Tte. Gral. Pablo Riccheri'],
    ['CTTE. MARTIN GUERRICO', 'Ctte. Martin Guerrico'], ['PIO XII', 'Pio XII'], ['DE LA TORRE LISANDRO', 'De la Torre Lisandro'],
  ])('%s → %s', (raw, want) => expect(nameEs(raw)).toBe(want));
});

const item = (startDate, value, name) => ({ item: { startDate, name, additionalProperty: { value } } });
const file = (items) => ({ mainEntity: { itemListElement: items } });

describe('holidays', () => {
  const official2026 = [
    ['2026-01-01', 'inamovible', 'Año Nuevo'], ['2026-02-16', 'inamovible', 'Carnaval'], ['2026-02-17', 'inamovible', 'Carnaval'],
    ['2026-03-20', 'no_laborable', 'Fiesta de la Ruptura del Ayuno'], ['2026-03-23', 'turistico', 'Día no laborable con fines turísticos'],
    ['2026-03-24', 'inamovible', 'Día Nacional de la Memoria por la Verdad y la Justicia'],
    ['2026-04-02', 'inamovible', 'Día del Veterano y de los Caídos en la Guerra de Malvinas'], ['2026-04-03', 'inamovible', 'Viernes Santo Festividad Cristiana'],
    ['2026-05-01', 'inamovible', 'Día del Trabajador'], ['2026-05-25', 'inamovible', 'Día de la Revolución de Mayo'],
    ['2026-06-15', 'trasladable', 'Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes (17/6)'],
    ['2026-06-20', 'inamovible', 'Paso a la Inmortalidad del Gral. Manuel Belgrano'], ['2026-07-09', 'inamovible', 'Día de la Independencia'],
    ['2026-07-10', 'turistico', 'Día no laborable con fines turísticos'], ['2026-08-17', 'trasladable', 'Paso a la Inmortalidad del Gral. José de San Martín'],
    ['2026-10-12', 'trasladable', 'Día de la Raza'],
    ['2026-11-10', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Córdoba y Ciudad Autónoma de Buenos Aires'],
    ['2026-11-11', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Provincia de Buenos Aires'],
    ['2026-11-23', 'trasladable', 'Día de la Soberanía Nacional (20/11)'], ['2026-12-08', 'inamovible', 'Inmaculada Concepción de María'],
    ['2026-12-25', 'inamovible', 'Navidad'],
  ];
  const kept = holidaysFrom(file(official2026.map(([d, k, n]) => item(d, k, n))));
  it('keeps national holidays and the City\'s own, not days that are only "no laborable"', () => {
    expect(kept['2026-06-15']).toBe('Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes');
    expect(kept['2026-11-10']).toBe('Visita de Su Santidad el Papa León XIV');
    for (const d of ['2026-03-20', '2026-03-23', '2026-07-10', '2026-11-11']) expect(kept[d], d).toBeUndefined();
  });
  it('refuses a file that is not the year\'s list', () => {
    expect(() => holidaysFrom(file([item('2026-01-01', 'inamovible', 'Año Nuevo')]))).toThrow(/expected/);
  });
  it('the rule for a year without its file gives 2026\'s official dates', () => {
    const derived = derivedHolidays(2026), official = Object.keys(kept).filter((d) => d !== '2026-11-10');
    expect(Object.keys(derived).filter((d) => d.startsWith('2026')).sort()).toEqual(official.sort());
  });
  it('moves 2027\'s movable holidays by the law (Tue/Wed back to Monday, Thu/Fri on to Monday, weekends stay)', () => {
    const y = derivedHolidays(2027);
    expect(y['2027-06-21']).toMatch(/Güemes/);        // Thu 17 June → Mon 21
    expect(y['2027-08-16']).toMatch(/San Martín/);    // Tue 17 August → Mon 16
    expect(y['2027-10-11']).toMatch(/Diversidad/);    // Tue 12 October → Mon 11
    expect(y['2027-11-20']).toMatch(/Soberanía/);     // Saturday: stays
    expect(y['2027-02-08']).toBe('Carnaval');
    expect(y['2027-03-26']).toBe('Viernes Santo');
  });
});

describe('paid block sides (the City\'s "Tramos Tarifado" PDF, as PDFKit reads it)', () => {
  const text = `=== page 1
Tipo Calle Altura Inicial Altura Final Lado Sentido Barrio Comuna Tipo de Tarifa
AVENIDA ACHAVAL RODRIGUEZ, T., DR. AV. 1121 1400 izquierdo DOBLE PUERTO MADERO Comuna 1 Progresiva
CALLE ACUÑA DE FIGUEROA, FRANCISCO 201 300 derecho DECRECIENTE ALMAGRO Comuna 5 Simple
CALLE AGUERO 1001 1100 izquierdo DECRECIENTE RECOLETA Comuna 2 Progresiva`;
  it('reads every row: street (plain), numbers, side, price mode', () => {
    const rows = parsePaid(text);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ street: 'ACHAVAL RODRIGUEZ T DR AV', from: 1121, to: 1400, side: 'izquierdo', mode: 'Progresiva', barrio: 'PUERTO MADERO' });
    expect(rows[1].street).toBe('ACUNA DE FIGUEROA FRANCISCO');
    expect(rows[2]).toMatchObject({ street: 'AGUERO', from: 1001, to: 1100, side: 'izquierdo', mode: 'Progresiva' });
  });
  it('paid hours: business days 8 to 20, Saturday 8 to 13, off on holidays, read back as the paid kind', () => {
    expect(PAID_RULES.map((r) => [r[0], r[1], r[2]])).toEqual([[1, 8, 20], [2, 8, 20], [3, 8, 20], [4, 8, 20], [5, 8, 20], [6, 8, 13]]);
    expect(PAID_RULES.every((r) => r[5] === FLAG.PAID)).toBe(true);
    expect(kindOf(PAID_RULES)).toBe('paid');
  });
});
