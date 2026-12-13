// Tests for the Córdoba build (scripts/cities/cordoba.mjs): the left side rule, paid hours, the City's traces, holidays.
import { describe, it, expect } from 'vitest';
import { AVENUE, direction, skipWay, baseSides, skipTrace, splitWays, placeTraces, shareInside, barrioName, holidaysCordoba,
  NEVER_RULES, PAID_RULES, xy } from './cordoba.mjs';
import { FLAG, kindOf } from './buenos-aires.mjs';

describe('direction: OpenStreetMap oneway tags', () => {
  it.each([
    [{ oneway: 'yes' }, 1, true], [{ oneway: '1' }, 1, true], [{ oneway: 'true' }, 1, true], [{ oneway: '-1' }, -1, true],
    [{ oneway: 'no' }, 0, true], [{}, 0, false], [{ junction: 'roundabout' }, 1, true], [{ oneway: 'reversible' }, null, true],
  ])('%j → %s', (tags, dir, tagged) => expect(direction(tags)).toEqual({ dir, tagged }));
});

describe('skipWay: the streets the general rule is drawn on', () => {
  const street = { highway: 'residential', name: 'Obispo Trejo y Sanabria', oneway: 'yes' };
  it('keeps named streets and avenues', () => {
    expect(skipWay(street)).toBe('');
    expect(skipWay({ highway: 'primary', name: 'Boulevard San Juan', oneway: 'yes', lanes: '3' })).toBe('');
  });
  it('leaves out ramps, the ring road, living streets, roundabouts, bridges, private and unnamed ways', () => {
    expect(skipWay({ ...street, highway: 'primary_link' })).toMatch(/class/);
    expect(skipWay({ ...street, highway: 'trunk' })).toMatch(/class/);
    expect(skipWay({ ...street, highway: 'living_street' })).toMatch(/class/);
    expect(skipWay({ ...street, junction: 'roundabout' })).toBe('roundabout');
    expect(skipWay({ ...street, bridge: 'yes' })).toBe('bridge');
    expect(skipWay({ ...street, access: 'private' })).toBe('private');
    expect(skipWay({ highway: 'residential' })).toBe('no name');
    expect(skipWay({ ...street, oneway: 'alternating' })).toMatch(/oneway/);
  });
});

describe('the rules', () => {
  it('never: every day, all day, holidays too, towable, a no parking rule (art. 76 f, art. 80 a)', () => {
    expect(NEVER_RULES.map((r) => r[0])).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(NEVER_RULES.every((r) => r[1] === 0 && r[2] === 24 && r[5] === (FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING))).toBe(true);
    expect(kindOf(NEVER_RULES)).toBe('never');
  });
  it('paid (Ordenanza 13645 art. 3): Monday to Friday 8 to 20, Saturday 8 to 14, off on holidays, not towable', () => {
    expect(PAID_RULES.map((r) => [r[0], r[1], r[2]])).toEqual([[1, 8, 20], [2, 8, 20], [3, 8, 20], [4, 8, 20], [5, 8, 20], [6, 8, 14]]);
    expect(PAID_RULES.every((r) => r[5] === FLAG.PAID)).toBe(true);
    expect(kindOf(PAID_RULES)).toBe('paid');
  });
  it('a one way block: left of traffic never, right free; a two way block: both free, named by compass', () => {
    const one = baseSides(1, [[-64.1890, -31.4223], [-64.1874, -31.4228]]);
    expect(one.map(([lr, label, rules]) => [lr, label, kindOf(rules)])).toEqual([['L', 'Left side', 'never'], ['R', 'Right side', 'free']]);
    const two = baseSides(0, [[-64.1890, -31.4223], [-64.1874, -31.4228]]);   // drawn east: left is north
    expect(two.map(([lr, label, rules]) => [lr, label, rules.length])).toEqual([['L', 'North side', 0], ['R', 'South side', 0]]);
  });
});

describe('skipTrace: the City\'s paid traces', () => {
  // a real row of TRANSPORTE_MOVILIDAD:vt_efectores_municipales_zonas_scem (13 Dec 2026)
  const row = { gid: 1684, nro_zona_scem: 1, tipo: 'SEMM', nombre_calle: 'CNEL AGUSTIN OLMEDO', lado_tramo: 'derecha', paridad: 'par',
    rango_altura: '200 - 298', codigo_scem: '6536403', tipo_zona: 'AUTO PARALELO' };
  it('keeps the central zone and the cooperatives\' zones, cars only', () => {
    expect(skipTrace(row)).toBe('');
    expect(skipTrace({ ...row, tipo: 'COOPERATIVA' })).toBe('');
    expect(skipTrace({ ...row, tipo_zona: 'AUTO 45 GRADOS' })).toBe('');
  });
  it('leaves out event only sides and motorcycle bays', () => {
    expect(skipTrace({ ...row, tipo: 'EVENTO' })).toMatch(/EVENTO/);
    expect(skipTrace({ ...row, tipo_zona: 'MOTO' })).toBe('motorcycles');
  });
});

describe('splitWays: OpenStreetMap ways → blocks', () => {
  // a way of four nodes, crossed by another street at its second node; ~107 m a piece
  const way = { id: 25623936, tags: { highway: 'residential', name: 'San Luis', oneway: '-1' }, nodes: [1, 2, 3],
    geometry: [{ lon: -64.1870, lat: -31.4230 }, { lon: -64.1881, lat: -31.4227 }, { lon: -64.1892, lat: -31.4224 }] };
  const shared = new Map([[1, 2], [2, 2], [3, 2]]);
  it('cuts at shared nodes, ids from the way and its first node, drawn in the direction of traffic', () => {
    const [a, b] = splitWays([way], shared);
    expect([a.id, b.id]).toEqual(['25623936.1', '25623936.2']);
    expect(a.dir).toBe(1);
    expect(a.coords).toEqual([[-64.1881, -31.4227], [-64.1870, -31.4230]]);   // oneway=-1: turned round
    expect(b.coords[0]).toEqual([-64.1892, -31.4224]);
  });
  it('does not cut where no other street meets it, and drops stubs', () => {
    expect(splitWays([way], new Map([[1, 2], [3, 2]]))).toHaveLength(1);
    const stub = { ...way, geometry: [{ lon: -64.1870, lat: -31.4230 }, { lon: -64.18701, lat: -31.42301 }, { lon: -64.18702, lat: -31.42302 }] };
    expect(splitWays([stub], new Map([[1, 2], [3, 2]]))).toHaveLength(0);
  });
});

describe('placeTraces: a paid trace\'s side, read from the City\'s centerline', () => {
  // a block running east; the City's centerline 3 m north of OpenStreetMap's; a trace 4.5 m north of the City's line
  const at = (dx, dy) => [-64.19 + dx / (Math.cos(-31.42 * Math.PI / 180) * 111320), -31.42 + dy / 110950];
  const block = { id: 'b', coords: [at(0, 0), at(100, 0)] };
  const city = { id: 1, coords: [at(0, 3), at(100, 3)] };
  it('north of the City\'s line is the left of an eastbound block', () => {
    const m = placeTraces([{ id: 't', coords: [[at(10, 7.5), at(90, 7.5)]] }], [block], [city]);
    expect([...m.sides.keys()]).toEqual(['b|L']);
    expect(m.by.city).toBeGreaterThan(70);
  });
  it('a trace south of the City\'s line is the right, even when it lies north of OpenStreetMap\'s', () => {
    const m = placeTraces([{ id: 't', coords: [[at(10, 1.5), at(90, 1.5)]] }], [block], [city]);   // City line at 3, trace at 1.5
    expect([...m.sides.keys()]).toEqual(['b|R']);
  });
  it('falls back to OpenStreetMap\'s centerline without a City line nearby', () => {
    const m = placeTraces([{ id: 't', coords: [[at(10, -4.5), at(90, -4.5)]] }], [block], []);
    expect([...m.sides.keys()]).toEqual(['b|R']);
    expect(m.by.osm).toBeGreaterThan(70);
  });
  it('leaves a trace with no block within 15 m unassigned', () => {
    const m = placeTraces([{ id: 't', coords: [[at(10, 40), at(90, 40)]] }], [block], [city]);
    expect(m.unassigned).toEqual([{ id: 't', len: 80 }]);
  });
});

describe('shareInside: the no parking corridors', () => {
  const sq = [[[[-64.19, -31.42], [-64.18, -31.42], [-64.18, -31.41], [-64.19, -31.41], [-64.19, -31.42]]]];
  it('measures how much of a block lies inside', () => {
    expect(shareInside([[-64.188, -31.415], [-64.182, -31.415]], sq)).toBe(1);
    expect(shareInside([[-64.178, -31.415], [-64.172, -31.415]], sq)).toBe(0);
    expect(shareInside([[-64.185, -31.415], [-64.175, -31.415]], sq)).toBeCloseTo(0.5, 1);
  });
  it('xy is metres around the center', () => expect(Math.round(xy([-64.18, -31.42])[0])).toBe(Math.round(0.01 * Math.cos(-31.42 * Math.PI / 180) * 111320)));
});

describe('barrioName: the catastro\'s capitals', () => {
  it.each([['ALTA CORDOBA', 'Alta Córdoba'], ['NUEVA CORDOBA', 'Nueva Córdoba'], ['GUEMES', 'Güemes'], ['1RA. JUNTA', '1ra. Junta'],
    ['JUAN B. JUSTO', 'Juan B. Justo'], ['VILLA PAEZ', 'Villa Paez'], ['', '']])('%s → %s', (raw, want) => expect(barrioName(raw)).toBe(want));
});

const item = (startDate, value, name) => ({ item: { startDate, name, additionalProperty: { value } } });
const file = (items) => ({ mainEntity: { itemListElement: items } });

describe('holidaysCordoba', () => {
  // rows of argentina.gob.ar's 2026 file (13 Dec 2026)
  const rows = [
    ['2026-01-01', 'inamovible', 'Año Nuevo'], ['2026-02-16', 'inamovible', 'Carnaval'], ['2026-02-17', 'inamovible', 'Carnaval'],
    ['2026-03-20', 'no_laborable', 'Fiesta de la Ruptura del Ayuno del Sagrado Mes de Ramadán (c)'], ['2026-03-23', 'turistico', 'Día no laborable con fines turísticos'],
    ['2026-03-24', 'inamovible', 'Día Nacional de la Memoria por la Verdad y la Justicia'], ['2026-04-02', 'inamovible', 'Día del Veterano y de los Caídos en la Guerra de Malvinas'],
    ['2026-04-02', 'no_laborable', 'Jueves Santo Festividad Cristiana'], ['2026-04-03', 'inamovible', 'Viernes Santo Festividad Cristiana'],
    ['2026-05-01', 'inamovible', 'Día del Trabajador'], ['2026-05-25', 'inamovible', 'Día de la Revolución de Mayo'],
    ['2026-06-15', 'trasladable', 'Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes (17/6)'],
    ['2026-06-20', 'inamovible', 'Paso a la Inmortalidad del Gral. Manuel Belgrano'], ['2026-07-09', 'inamovible', 'Día de la Independencia'],
    ['2026-07-10', 'turistico', 'Día no laborable con fines turísticos'], ['2026-08-17', 'trasladable', 'Paso a la Inmortalidad del Gral. José de San Martín'],
    ['2026-10-12', 'trasladable', 'Día de la  Raza'], ['2026-11-09', 'inamovible', 'Visita de Su Santidad el Papa León XIV'],
    ['2026-11-10', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Córdoba y Ciudad Autónoma de Buenos Aires'],
    ['2026-11-11', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Provincia de Buenos Aires'],
    ['2026-11-23', 'trasladable', 'Día de la Soberanía Nacional (20/11)'], ['2026-12-07', 'turistico', 'Día no laborable con fines turísticos'],
    ['2026-12-08', 'inamovible', 'Inmaculada Concepción de María'], ['2026-12-25', 'inamovible', 'Navidad'],
  ];
  const kept = holidaysCordoba(file(rows.map(([d, k, n]) => item(d, k, n))));
  it('keeps national holidays and the ones named for Córdoba, with tidy names', () => {
    expect(kept['2026-11-10']).toBe('Visita de Su Santidad el Papa León XIV');
    expect(kept['2026-06-15']).toBe('Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes');
    expect(kept['2026-04-02']).toBe('Día del Veterano y de los Caídos en la Guerra de Malvinas');
  });
  it('leaves out other provinces\' holidays and days that are only "no laborable" (paid parking runs)', () => {
    for (const d of ['2026-03-20', '2026-03-23', '2026-07-10', '2026-11-11', '2026-12-07']) expect(kept[d], d).toBeUndefined();
  });
  it('refuses a file that is not the year\'s list', () => {
    expect(() => holidaysCordoba(file([item('2026-01-01', 'inamovible', 'Año Nuevo')]))).toThrow(/expected/);
  });
});

describe('avenues and boulevards stay out of the left side rule (Street View, Av. Colón)', () => {
  it.each(['Avenida Colón', 'Bulevar Mitre', 'Boulevard Arturo Illia'])('%s is an avenue', (n) => expect(AVENUE.test(n)).toBe(true));
  it.each(['Oncativo', 'Caseros', 'Pasaje Avenida', '27 de Abril'])('%s is not', (n) => expect(AVENUE.test(n)).toBe(false));
});
