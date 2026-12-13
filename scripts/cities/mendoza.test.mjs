// Tests for the Mendoza build (scripts/cities/mendoza.mjs): the paid layer's hours, the City's current schedules, the
// 2020 file, sides by compass, signs, traffic direction, holidays. Rows are real ones from the City's layers.
import { describe, it, expect } from 'vitest';
import { layerHours, layerRules, scheduleFor, SCHEDULES, kindOf, neverRules, parseKml2020, sidesFromCounts, numberedSides,
  signNever, WEEKDAY_BAN, onewayOf, trafficDirections, holidaysMendoza, provincialHolidays, meet, between, faces, FLAG } from './mendoza.mjs';

describe('the 2024 layer\'s days and hours', () => {
  it('reads the split window, one rule flagged 128 per window and day', () => {
    expect(layerHours('Lunes a Sábado', '8:30 - 13:30 / 16:30 - 21:00')).toEqual({ days: [1, 2, 3, 4, 5, 6], windows: [['8:30', '13:30'], ['16:30', 21]] });
    const rules = layerRules('Lunes a Sábado', '8:30 - 13:30 / 16:30 - 21:00');
    expect(rules).toHaveLength(12);
    expect(rules[0]).toEqual([1, '8:30', '13:30', 31, 0, FLAG.PAID]);
    expect(rules[1]).toEqual([1, '16:30', 21, 31, 0, FLAG.PAID]);
    expect(kindOf(rules)).toBe('paid');
  });
  it('reads "8:00 a 14:00", a window past midnight, and a row with no hours', () => {
    expect(layerHours('Lunes a Viernes', '8:00 a 14:00')).toEqual({ days: [1, 2, 3, 4, 5], windows: [[8, 14]] });
    expect(layerRules('Lunes a Domingo', '8:30 - 13:30 / 16:30 - 04:00').filter((r) => r[0] === 0)).toEqual([[0, '8:30', '13:30', 31, 0, 128], [0, '16:30', 4, 31, 0, 128]]);
    expect(layerHours('Lunes a Viernes', null)).toEqual({ days: [1, 2, 3, 4, 5], windows: [] });
  });
  it('puts each of the layer\'s nine combinations on the City\'s current schedule, or leaves it out', () => {
    expect(scheduleFor('Lunes a Sábado', '8:30 - 13:30 / 16:30 - 21:00')).toEqual({ key: 'card' });
    expect(scheduleFor('Lunes a Viernes', '8:30 - 13:30 / 16:30 - 21:00')).toEqual({ key: 'cardWeekdays' });
    expect(scheduleFor('Lunes a Sábado', '8:00 - 20:00')).toEqual({ key: 'card' });
    expect(scheduleFor('Lunes a Viernes', '8:00 - 20:00')).toEqual({ key: 'cardWeekdays' });
    expect(scheduleFor('Lunes a Viernes', '8:00 - 14:00')).toEqual({ key: 'morning' });
    expect(scheduleFor('Lunes a Viernes', '8:00 a 14:00')).toEqual({ key: 'morning' });
    expect(scheduleFor('Lunes a Viernes', null)).toEqual({ key: 'morning' });
    expect(scheduleFor('Lunes a Sábado', '8:30 - 13:30 / 16:30 - 04:00').skip).toMatch(/night hours/);
    expect(scheduleFor('Lunes a Domingo', '8:30 - 13:30 / 16:30 - 04:00').skip).toMatch(/night hours/);
    expect(scheduleFor('Domingos', '8:00 - 20:00').skip).toMatch(/days/);
  });
});

describe('the City\'s current schedules', () => {
  it('card: Monday to Friday 8 to 20, Saturday 8 to 13, off on holidays', () => {
    expect(SCHEDULES.card.rules.map((r) => r.slice(0, 3))).toEqual([[1, 8, 20], [2, 8, 20], [3, 8, 20], [4, 8, 20], [5, 8, 20], [6, 8, 13]]);
    expect(SCHEDULES.card.rules.every((r) => r[5] === FLAG.PAID)).toBe(true);
  });
  it('digital Zona Centro: Monday to Thursday 8 to 24, Friday and Saturday 8 to 2 the next day', () => {
    expect(SCHEDULES.digital.rules.map((r) => r.slice(0, 3))).toEqual([[1, 8, 24], [2, 8, 24], [3, 8, 24], [4, 8, 24], [5, 8, 2], [6, 8, 2]]);
  });
  it('Parque Cívico and Barrio Bombal: Monday to Friday 8 to 14', () => {
    expect(SCHEDULES.morning.rules.map((r) => r.slice(0, 3))).toEqual([1, 2, 3, 4, 5].map((d) => [d, 8, 14]));
  });
  it('every schedule reads back as paid; never and no stopping as their kinds', () => {
    for (const s of Object.values(SCHEDULES)) expect(kindOf(s.rules)).toBe('paid');
    expect(kindOf(neverRules())).toBe('never');
    expect(kindOf(neverRules(true))).toBe('nostop');
    expect(neverRules().every((r) => r[5] === (FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING))).toBe(true);
    expect(kindOf(WEEKDAY_BAN)).toBe('timed');
  });
});

describe('the 2020 file (KML)', () => {
  const kml = `<Folder><Placemark id="ID_10000"><description><![CDATA[<table><tr><td>Referencia</td>
<td>E/ Fossa y La Pampa</td></tr><tr><td>Lugares</td>
<td>13</td></tr><tr><td>Lado_Norte</td>
<td>6</td></tr><tr bgcolor="#D4E4F3"><td>Lado_Sur</td>
<td>7</td></tr><tr><td>Lado_Este</td>
<td>0</td></tr><tr><td>Lado_Oeste</td>
<td>0</td></tr><tr><td>Dias</td>
<td>Lunes a Viernes</td></tr><tr><td>Horario</td>
<td>8:00 - 14:00</td></tr><tr><td>Hora_Sa</td>
<td></td></tr></table>]]></description><MultiGeometry><LineString><coordinates> -68.84793048395213,-32.90221079218954,0 -68.84722212389399,-32.90241280795964,0 -68.84653119134835,-32.90252777573669,0</coordinates></LineString></MultiGeometry></Placemark></Folder>`;
  it('reads the counts per compass side, the hours and the line', () => {
    const [row] = parseKml2020(kml);
    expect(row).toMatchObject({ ref: 'E/ Fossa y La Pampa', spaces: 13, North: 6, South: 7, East: 0, West: 0, days: 'Lunes a Viernes', hours: '8:00 - 14:00', saturday: '' });
    expect(row.coords[0]).toHaveLength(3);
    expect(row.coords[0][0]).toEqual([-68.84793048395213, -32.90221079218954]);
  });
});

describe('sides', () => {
  const eastward = [[-68.846, -32.89], [-68.844, -32.89]], northward = [[-68.845, -32.891], [-68.845, -32.889]];
  it('a count per compass side names the block side facing it', () => {
    expect(sidesFromCounts(eastward, { North: 6, South: 0 })).toEqual(['L']);
    expect(sidesFromCounts(eastward, { North: 6, South: 7 })).toEqual(['L', 'R']);
    expect(sidesFromCounts(northward, { West: 15, East: 0, North: 0, South: 0 })).toEqual(['L']);
    expect(sidesFromCounts(northward, { North: 14, South: 0 })).toEqual([]);   // a north count on a north-south block names no side
  });
  it('faces: the decree\'s "margen sur" is the side facing south', () => {
    expect(faces(eastward, 'R', ['South'])).toBe(true);
    expect(faces(eastward, 'L', ['South'])).toBe(false);
    expect(faces(northward, 'R', ['East', 'South', 'North'])).toBe(true);
  });
  it('a centerline with house numbers on one side only is one carriageway of an avenue', () => {
    expect(numberedSides({ cal_l_f_add: 1602, cal_l_t_add: 1700, cal_r_f_add: null, cal_r_t_add: null })).toEqual(['L']);   // AV B MITRE
    expect(numberedSides({ cal_l_f_add: 602, cal_l_t_add: 700, cal_r_f_add: 601, cal_r_t_add: 699 })).toEqual(['L', 'R']); // LUZURIAGA
    expect(numberedSides({ cal_l_f_add: null, cal_l_t_add: null, cal_r_f_add: null, cal_r_t_add: null })).toEqual([]);
  });
  it('meet and between: the blocks of a street from one cross street to another', () => {
    const street = [0, 1, 2, 3].map((i) => ({ id: i, coords: [[-68.85 + i * 0.001, -32.89], [-68.85 + (i + 1) * 0.001, -32.89]] }));
    const cross = (lon) => [{ coords: [[lon, -32.891], [lon, -32.889]] }];
    const a = meet(street, cross(-68.849)), b = meet(street, cross(-68.847));
    expect(a[0]).toBeCloseTo(-68.849, 9);
    expect(a[1]).toBe(-32.89);
    expect(between(street, a, b).map((p) => p.id)).toEqual([1, 2]);
  });
});

describe('signs → sides', () => {
  const s = (tipo, rel) => ({ tipo, rel });
  it('one sign is not a side: it may be one doorway', () => {
    expect(signNever([s('PROHIBIDO ESTACIONAR', 0.1)])).toBeNull();
  });
  it('two or more ban signs across most of the side make it never', () => {
    expect(kindOf(signNever([s('PROHIBIDO ESTACIONAR', 0.08), s('PROHIBIDO ESTACIONAR', 0.86)]))).toBe('never');
    expect(kindOf(signNever([s('PROHIBIDO ESTACIONAR Y DETENERSE', 0.1), s('PROHIBIDO ESTACIONAR Y DETENERSE', 0.9)]))).toBe('nostop');
    expect(kindOf(signNever([s('PROHIBIDO ESTACIONAR', 0.1), s('PROHIBIDO ESTACIONAR Y DETENERSE', 0.9)]))).toBe('never');
  });
  it('a short stretch, or a sign allowing parking on the side, leaves it out', () => {
    expect(signNever([s('PROHIBIDO ESTACIONAR', 0.4), s('PROHIBIDO ESTACIONAR', 0.6)])).toBeNull();
    expect(signNever([s('PROHIBIDO ESTACIONAR', 0.05), s('PROHIBIDO ESTACIONAR', 0.95), s('ESTACIONAMIENTO MEDIDO', 0.5)])).toBeNull();
    expect(signNever([s('PROHIBIDO ESTACIONAR', 0.05), s('PROHIBIDO ESTACIONAR', 0.95), s('PERMITIDO ESTACIONAR', 0.5)])).toBeNull();
  });
  it('the weekday sign is its own rule, Monday to Friday 7 to 21', () => {
    const r = signNever([s('PROHIBIDO ESTACIONAR DE LUNES A VIERNES DE 7 A 21', 0), s('PROHIBIDO ESTACIONAR DE LUNES A VIERNES DE 7 A 21', 1)]);
    expect(r.map((x) => x.slice(0, 3))).toEqual([1, 2, 3, 4, 5].map((d) => [d, 7, 21]));
    expect(signNever([s('PROHIBIDO ESTACIONAR DE LUNES A VIERNES DE 7 A 21', 0), s('PROHIBIDO ESTACIONAR', 1)])).toBeNull();
  });
});

describe('direction of traffic (OpenStreetMap)', () => {
  it('reads the oneway tag', () => {
    expect(onewayOf({ oneway: 'yes' })).toBe(1);
    expect(onewayOf({ oneway: '-1' })).toBe(-1);
    expect(onewayOf({ oneway: 'no' })).toBe(0);
    expect(onewayOf({})).toBe(0);
    expect(onewayOf({ junction: 'roundabout' })).toBe(1);
  });
  it('a block takes the direction of the way on it', () => {
    const block = { id: 7, coords: [[-68.846, -32.89], [-68.845, -32.89]] };
    const way = (coords, oneway) => [{ coords, oneway }];
    expect(trafficDirections([block], way([[-68.8465, -32.89003], [-68.8445, -32.89003]], 1)).get(7)).toBe('fwd');
    expect(trafficDirections([block], way([[-68.8465, -32.89003], [-68.8445, -32.89003]], -1)).get(7)).toBe('back');
    expect(trafficDirections([block], way([[-68.8445, -32.89003], [-68.8465, -32.89003]], 1)).get(7)).toBe('back');
    expect(trafficDirections([block], way([[-68.8465, -32.89003], [-68.8445, -32.89003]], 0)).get(7)).toBe('two');
    expect(trafficDirections([block], way([[-68.8465, -32.8908], [-68.8445, -32.8908]], 1)).has(7)).toBe(false);   // 90 m away
  });
});

describe('holidays', () => {
  const item = (startDate, value, name) => ({ item: { startDate, name, additionalProperty: { value } } });
  const filler = Array.from({ length: 20 }, (_, i) => item(`2026-01-${String(i + 2).padStart(2, '0')}`, 'no_laborable', 'x'));
  const file = { mainEntity: { itemListElement: [...filler,
    item('2026-01-01', 'inamovible', 'Año Nuevo'), item('2026-06-15', 'trasladable', 'Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes (17/6)'),
    item('2026-07-10', 'turistico', 'Día no laborable con fines turísticos'),
    item('2026-11-10', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Córdoba y Ciudad Autónoma de Buenos Aires'),
    item('2026-09-08', 'especial', 'Feriado de prueba feriado en Mendoza')] } };
  const kept = holidaysMendoza(file);
  it('keeps national holidays and Mendoza\'s own, not Buenos Aires\'s, tourist or "no laborable" days', () => {
    expect(kept['2026-01-01']).toBe('Año Nuevo');
    expect(kept['2026-06-15']).toBe('Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes');
    expect(kept['2026-09-08']).toBe('Feriado de prueba');
    for (const d of ['2026-07-10', '2026-11-10', '2026-01-02']) expect(kept[d], d).toBeUndefined();
  });
  it('refuses a file that is not the year\'s list, and adds 25 July', () => {
    expect(() => holidaysMendoza({ mainEntity: { itemListElement: [] } })).toThrow(/expected/);
    expect(provincialHolidays(2027)).toEqual({ '2027-07-25': 'Santiago Apóstol, patrono de Mendoza' });
  });
});
