// scripts/cities/valencia.mjs: the ORA's colours read as CURB's rules, its painted strokes placed on the OpenStreetMap blocks and
// their sides, and Spain's holidays from the BOE. Rows are the City's own (València Open Data, December 2026).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { boeHolidays, englishHolidays, LOCAL, blueRules, GREEN_RULES, SAT_MORNING, PAID, CENTRO, nameKey, shortName, barrioName,
  strokeOf, covered, sideColour, kindOf, FLAG, CENTER_M, residentsAround, holidayLists, orangeEnd, orangeRules, orangeEnough } from './valencia.mjs';

// each hour of a week (Sunday 0:00 is 0) a side's weekly rules cover, by kind: its paid ones (flag 128) and the rest
function weekCover(rules) {
  const paid = new Array(168).fill(0), res = new Array(168).fill(0);
  for (const [d, f, t, , , flags] of rules) {
    if (d < 0) continue;
    const s = d * 24 + f, e = t > f ? d * 24 + t : (d + 1) * 24 + t;
    for (let h = s; h < e; h++) (flags & FLAG.PAID ? paid : res)[h % 168]++;
  }
  return { paid, res };
}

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
  it('an orange side: paid Monday to Friday 9 to 20 in Ciutat Vella (9 to 19 elsewhere) and Saturday 9 to 15, €2.10 the hour, 2 hours at most', () => {
    expect([orangeEnd('1'), orangeEnd('2'), orangeEnd('3'), orangeEnd('')]).toEqual([20, 19, 19, 19]);
    expect(PAID.naranja).toEqual({ rate: '€2.10', max: 120, zone: 'Zona Naranja (visitors)' });
    const r = orangeRules(20), paid = r.filter((x) => x[5] & FLAG.PAID);
    expect(paid).toEqual([[1, 9, 20], [2, 9, 20], [3, 9, 20], [4, 9, 20], [5, 9, 20], [6, 9, 15]].map((w) => [...w, 31, 0, FLAG.PAID, 0, 'naranja']));
  });
  it('...and residents only every other hour: permit rules a holiday doesn\'t stop, day by day (a night to midnight, then the morning)', () => {
    const RES = FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT;
    expect(orangeRules(19).filter((x) => !(x[5] & FLAG.PAID))).toEqual([
      ...[1, 2, 3, 4, 5].flatMap((d) => [[d, 19, 24, 31, 0, RES], [d + 1, 0, 9, 31, 0, RES]]),
      [6, 15, 24, 31, 0, RES], [0, 0, 24, 31, 0, RES], [1, 0, 9, 31, 0, RES],
      [-1, 9, 19, 0, 0, RES, 'hol12345'], [-1, 9, 15, 0, 0, RES, 'hol6']]);
    // every hour of the week is paid or the residents', never both, never neither
    for (const end of [19, 20]) {
      const { paid, res } = weekCover(orangeRules(end));
      expect(paid.every((p, h) => p + res[h] === 1), `end ${end}`).toBe(true);
    }
  });
  it('the residents\' hours around any paid hours: a window past midnight, Saturday\'s none (paid to 1 AM)', () => {
    const paid = [1, 2, 3, 4, 5].map((d) => [d, 9, 1, 31, 0, FLAG.PAID, 0, 'k']), res = residentsAround(paid);
    expect(res.filter((x) => x[0] >= 0).map((x) => x.slice(0, 3))).toEqual([[2, 1, 9], [3, 1, 9], [4, 1, 9], [5, 1, 9], [6, 1, 24], [0, 0, 24], [1, 0, 9]]);
    expect(res.filter((x) => x[0] < 0).map((x) => [x[1], x[2], x[6]])).toEqual([[9, 1, 'hol12345']]);
    const { paid: p, res: r } = weekCover([...paid, ...res]);
    expect(p.every((x, h) => x + r[h] === 1)).toBe(true);
  });
  it('an orange side shows where its bays mark a quarter of its curb or 30 m (Gran Via de Ferran el Catòlic: 6 m of 107)', () => {
    expect(orangeEnough(6, 107)).toBe(false);
    expect(orangeEnough(21, 127)).toBe(false);   // Carrer de les Garrigues: motorcycle bays along it
    expect(orangeEnough(30, 400)).toBe(true);
    expect(orangeEnough(11, 63)).toBe(true);     // a quarter of 43 m
    expect(orangeEnough(5, 18)).toBe(true);      // a short block: a quarter of half of it
  });
  it('the holidays\' lists the holiday rules name: a weekday\'s, a Saturday\'s (never a Sunday\'s: no paid hours then)', () => {
    const h = { '2026-12-08': 'Immaculate Conception', '2026-12-25': 'Christmas Day', '2027-05-01': 'Labour Day', '2027-08-15': 'Assumption of Mary' };
    expect(holidayLists(h, new Set(['hol6', 'hol12345']))).toEqual({ hol12345: ['2026-12-08', '2026-12-25'], hol6: ['2027-05-01'] });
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

describe('the built data', () => {
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../data/valencia/${f}`, import.meta.url), 'utf8'));
  const built = fs.existsSync(new URL('../../data/valencia/segments.json', import.meta.url));
  it.runIf(built)('every side is blue (paid, its rate named), green (never) or orange: paid, then residents only at every other hour', () => {
    const seg = read('segments.json'), n = { blue: 0, green: 0, orange: 0 };
    for (const b of seg.b) for (const [lr, , rules] of b.d) {
      const paid = rules.filter((r) => r[5] & FLAG.PAID);
      if (JSON.stringify(rules) === JSON.stringify(GREEN_RULES)) { n.green++; continue; }
      expect(paid.length, `${b.c} ${lr}`).toBeGreaterThan(0);
      expect(paid.every((r) => r[5] === FLAG.PAID && seg.paid[r[7]]), `${b.c} ${lr}`).toBe(true);
      if (paid.length === rules.length) { n.blue++; continue; }
      n.orange++;
      expect(paid.every((r) => r[7] === 'naranja'), `${b.c} ${lr}`).toBe(true);
      const { paid: p, res } = weekCover(rules);
      expect(p.every((x, h) => x + res[h] === 1), `${b.c} ${lr}`).toBe(true);
      for (const r of rules.filter((x) => x[0] < 0)) expect(seg.dates[r[6]] && seg.dates[r[6]].length, `${b.c} ${lr} ${r[6]}`).toBeGreaterThan(0);
    }
    expect(n.orange).toBeGreaterThan(200);
    expect(n.blue).toBeGreaterThan(400);
    // the holidays' lists are the city's holidays on those days
    const c = read('city.json');
    for (const [k, list] of Object.entries(seg.dates)) for (const iso of list) {
      expect(c.holidays[iso], iso).toBeTruthy();
      expect(k.slice(3)).toContain(String(new Date(iso + 'T12:00:00Z').getUTCDay()));
    }
  });
  it.runIf(built)('city.json: the orange zone\'s card, its line under it and the page\'s permit words, in Spain\'s Spanish too', () => {
    const c = read('city.json');
    expect(c.mixedAfterpass).toMatch(/^Zona Naranja: outside these hours/);
    expect(c.words_es.mixedAfterpass).toMatch(/^Zona Naranja: fuera de este horario/);
    expect(c.words_es.zones['Zona Naranja (visitors)']).toBe('Zona Naranja (visitantes)');
    expect(c.words_es.phrases).toEqual([['Permit holders only until', 'Solo residentes hasta'], ['Permit only', 'Residentes']]);
    expect(c.words.rule).not.toMatch(/not on this map/);
  });
});
