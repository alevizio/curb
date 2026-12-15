// scripts/cities/lisbon.mjs: EMEL's on-street parking lines read as CURB's rules (dados.emel.pt, October 2026), Portugal's holidays,
// and the built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { wholeBlocks } from './public.mjs';
import { hoursOf, tariffOf, useOf, paidRules, residentRules, paidEntry, paidKey, sideRule, holidaysOf, nameKey, spansOf, sideSpans, cutsOf, sliceLine,
  TARIFFS, DAILY, PRICES_CHECKED, FLAG } from './lisbon.mjs';

// EMEL's rows as the API serves them (the fields the build reads)
const row = (o) => ({ localizacao: 'Rua Rodrigues Sampaio', tipologia: 'Tarifado', horario: '2ª A 6ª 9-19H', zonaTipo: 'ZEDL', zonaNr: '007',
  produto: 'Tarifa Vermelha', freguesia: 'Santo António', ...o });

describe('EMEL\'s words', () => {
  it('reads the hours: weekdays 9 to 19, to 1 AM the next day, Saturday mornings, "24 HORAS"', () => {
    expect(hoursOf('2ª A 6ª 9-19H')).toEqual({ windows: [{ days: [1, 2, 3, 4, 5], from: 9, to: 19 }] });
    expect(hoursOf('2ª A 6ª 9-1H DIA SEGUINTE | SAB. 9-13H')).toEqual({ windows: [{ days: [1, 2, 3, 4, 5], from: 9, to: 1 }, { days: [6], from: 9, to: 13 }] });
    expect(hoursOf('2ª A 6ª 9-19H | SAB. 9-13H').windows).toHaveLength(2);
    expect(hoursOf('24 HORAS')).toEqual({ always: true });
    expect(hoursOf('24H')).toEqual({ always: true });
    expect(hoursOf('2ª A 6ª 9-19H E RESIDENTES 19-9H')).toEqual({ night: true });
    expect(hoursOf('2ª A 6ª 9-1H E RESIDENTES 1-9H')).toEqual({ night: true });
    // a window past midnight must say so ("DIA SEGUINTE"), and anything else is unread, never guessed
    expect(hoursOf('2ª A 6ª 9-1H')).toBeNull();
    expect(hoursOf('SAB. E DOM. 9-13H')).toBeNull();
  });
  it('reads the product: the four tariffs by colour, and the daily ticket', () => {
    expect(tariffOf('Tarifa Castanha')).toEqual({ tariff: 'castanha', daily: false });
    expect(tariffOf('Bilhete Diário Tarifa Verde')).toEqual({ tariff: 'verde', daily: true });
    expect(tariffOf('Exclusivo para residentes')).toEqual({});
  });
  it('keeps the paid and residents\' lines; leaves out paid-by-day-residents-at-night, the ZAAC and what it can\'t read', () => {
    expect(useOf(row())).toEqual({ use: 'paid', tariff: 'vermelha', daily: false, hours: '2ª A 6ª 9-19H', zone: '007' });
    expect(useOf(row({ tipologia: 'Residente', horario: '24 HORAS', produto: 'Exclusivo para residentes' }))).toEqual({ use: 'residents', zone: '007' });
    expect(useOf(row({ tipologia: 'Tarifado + Residente noturno', horario: '2ª A 6ª 9-19H E RESIDENTES 19-9H', produto: 'Tarifa Vermelha + Residente Noturno' })).use).toBe('night');
    expect(useOf(row({ zonaTipo: 'ZAAC', produto: 'Tarifa ZAAC', horario: '24 HORAS' })).use).toBe('zaac');
    expect(useOf(row({ horario: '24H', produto: 'Tarifa Verde' })).use).toBe('odd');
    expect(useOf(row({ produto: 'Tarifa Preta' })).use).toBe('odd');
  });
  it('matches a street by its name less its street words, accents and articles', () => {
    expect(nameKey('Rua de Santa Marta')).toBe(nameKey('R. Santa Marta'));
    expect(nameKey('Avenida da República')).toBe('REPUBLICA');
    expect(nameKey('Largo do Rato')).toBe('RATO');
  });
});

describe('the rules and the paid card', () => {
  it('a paid side: one rule a day and window, flag 128 (holidays stop it), its rate named', () => {
    expect(paidRules('2ª A 6ª 9-19H', 'vermelha-007')).toEqual([1, 2, 3, 4, 5].map((d) => [d, 9, 19, 31, 0, FLAG.PAID, 0, 'vermelha-007']));
    const late = paidRules('2ª A 6ª 9-1H DIA SEGUINTE | SAB. 9-13H', 'k');
    expect(late).toHaveLength(6);
    expect(late[0].slice(0, 3)).toEqual([1, 9, 1]);   // Monday 9 AM to 1 AM Tuesday
    expect(late[5].slice(0, 3)).toEqual([6, 9, 13]);
  });
  it('a residents\' side: seven all-day rules for permit holders, holidays too', () => {
    expect(residentRules()).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 1 | 32 | 256]));
  });
  it('the card: EMEL\'s price an hour since 4 August 2026, the longest stay, the tariff and the zone; the daily ticket\'s price', () => {
    expect(paidEntry('verde', false, '23L')).toEqual({ rate: '€0.85', max: 240, zone: 'Green tariff · zone 23L' });
    expect(paidEntry('castanha', false, '015')).toEqual({ rate: '€2.10', max: 120, zone: 'Brown tariff · zone 015' });
    expect(paidEntry('amarela', true, '04D')).toEqual({ zone: 'Yellow tariff, daily ticket: €3.15 a day · zone 04D' });
    expect([TARIFFS.verde.rate, TARIFFS.amarela.rate, TARIFFS.vermelha.rate, TARIFFS.castanha.rate, DAILY.verde, DAILY.amarela])
      .toEqual(['€0.85', '€1.25', '€1.70', '€2.10', '€2.15', '€3.15']);
    expect(paidKey('verde', true, '04D')).toBe('dverde-04D');
  });
  // EMEL's plan for 2027 to 2030 updates the prices every year by inflation (Renascença, 25 November 2026): from 1 February 2027
  // this fails until someone reads EMEL's tariffs page again, corrects TARIFFS and DAILY, and moves PRICES_CHECKED
  it('has its prices read against EMEL\'s page within the year', () => {
    const due = Date.now() >= Date.parse('2027-02-01T00:00:00Z') && PRICES_CHECKED < '2027-01-01';
    expect(!due, 'read https://www.emel.pt/pt/onde-estacionar/via-publica/tarifarios/ again, then update TARIFFS, DAILY and PRICES_CHECKED and rebuild').toBe(true);
  });
});

describe('a side\'s rule', () => {
  const len = (use, extra = {}) => ({ use, tariff: { 'vermelha|h': 40 }, hours: { 'vermelha|h': { '2ª A 6ª 9-19H': 40 } }, zone: { 'vermelha|h': { '007': 40 } }, ...extra });
  it('takes the use of most of its curb, its tariff, hours and zone by length', () => {
    expect(sideRule(len({ paid: 40, residents: 10 }), 60)).toMatchObject({ use: 'paid', tariff: 'vermelha', key: 'vermelha-007' });
    expect(sideRule(len({ residents: 40, paid: 10 }), 60)).toEqual({ use: 'residents', rules: residentRules() });
  });
  it('leaves out a side mostly paid by day and residents\' at night, or in the ZAAC, and a few spaces on a long block', () => {
    expect(sideRule(len({ night: 40, paid: 30 }), 80).skip).toMatch(/night/);
    expect(sideRule(len({ zaac: 20 }), 30).skip).toMatch(/zaac/);
    expect(sideRule(len({ residents: 10 }), 200).skip).toMatch(/few spaces/);
    expect(sideRule(len({ residents: 10 }), 30).use).toBe('residents');
    expect(sideRule(len({ paid: 4 }), 10).skip).toMatch(/one space/);
  });
});

describe('a side drawn only along its lines', () => {
  it('joins stretches a driveway apart, clipped to the block', () => {
    expect(spansOf([[40, 45], [0, 5], [5, 10]], 100)).toEqual([[0, 10], [40, 45]]);
    expect(spansOf([[0, 5], [12, 17]], 100)).toEqual([[0, 17]]);   // 7 m apart: one stretch
    expect(spansOf([[-3, 2], [98, 104]], 100)).toEqual([[0, 2], [98, 100]]);
  });
  it('draws a side whole when its lines cover most of its curb, else only along them (Rua Garcia da Orta: 40 of 120 m)', () => {
    expect(sideSpans([[10, 75]], 90)).toEqual([[0, 90]]);   // 65 m of the 70 between the corners
    expect(sideSpans([[2, 40]], 120)).toEqual([[0, 40]]);   // a stretch ending within a space of the block's end reaches it
    expect(sideSpans([[50, 52]], 100)).toEqual([[50, 55]]);   // never shorter than a space
  });
  it('cuts the block at its sides\' ends, never two cuts within a space of each other', () => {
    expect(cutsOf(120, [[0, 40], [0, 120]])).toEqual([0, 40, 120]);
    expect(cutsOf(100, [[0, 50], [52, 100]])).toEqual([0, 50, 100]);
    expect(cutsOf(4, [[0, 2]])).toEqual([0, 4]);
  });
  it('reads as one block again on the readable pages, its sides joined (scripts/cities/public.mjs wholeBlocks)', () => {
    const rule = [[1, 9, 19, 31, 0, FLAG.PAID, 0, 'k']];
    const blocks = wholeBlocks([{ c: '1-2', d: [['L', 'North side', rule]], g: [[0, 0], [1, 0]] },
      { c: '3-4.1', s: 'Rua A', d: [['L', 'North side', rule], ['R', 'South side', rule]], g: [[0, 0], [1, 0]] },
      { c: '3-4.2', s: 'Rua A', d: [['R', 'South side', rule]], g: [[1, 0], [2, 0]] }]);
    expect(blocks.map((b) => b.c)).toEqual(['1-2', '3-4']);
    expect(blocks[1].d.map((x) => x[0])).toEqual(['L', 'R']);
    expect(blocks[1].g).toEqual([[0, 0], [1, 0], [1, 0], [2, 0]]);
  });
  it('takes the part of a line between two distances along it', () => {
    expect(sliceLine((p) => p, [[0, 0], [10, 0], [10, 10]], 5, 15)).toEqual([[5, 0], [10, 0], [10, 5]]);
    expect(sliceLine((p) => p, [[0, 0], [10, 0]], 0, 10)).toEqual([[0, 0], [10, 0]]);
  });
});

describe('Portugal\'s holidays, and Lisbon\'s', () => {
  it('the thirteen national ones, Easter\'s with Easter, and Santo António on 13 June', () => {
    const h = holidaysOf([2026, 2027]);
    expect(Object.keys(h)).toHaveLength(28);
    expect(h['2026-04-03']).toBe('Good Friday');
    expect(h['2026-06-04']).toBe('Corpus Christi');
    expect(h['2026-06-13']).toBe('St Anthony\'s Day');
    expect(h['2027-03-26']).toBe('Good Friday');
    expect(h['2027-05-27']).toBe('Corpus Christi');
    expect(h['2026-12-08']).toBe('Immaculate Conception');
    expect(h['2026-02-17']).toBeUndefined();   // Carnival is no holiday
  });
});

describe('the built data', () => {
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../data/lisbon/${f}`, import.meta.url), 'utf8'));
  const built = fs.existsSync(new URL('../../data/lisbon/segments.json', import.meta.url));
  it.runIf(built)('every side is paid with a known rate, or the residents\' at every hour', () => {
    const seg = read('segments.json');
    expect(seg._meta.license).toMatch(/ODbL/);
    expect(seg._meta.license).toMatch(/BY-SA/);
    expect(seg.b.length).toBeGreaterThan(3500);
    for (const b of seg.b) for (const [lr, label, rules] of b.d) {
      expect(['L', 'R']).toContain(lr);
      expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest) side$/);
      const paid = rules.every((r) => r[5] === FLAG.PAID && seg.paid[r[7]]), res = JSON.stringify(rules) === JSON.stringify(residentRules());
      expect(paid || res, `${b.c} ${lr}`).toBe(true);
    }
  });
  it.runIf(built)('a side whose lines cover part of its block is drawn only there: Rua Garcia da Orta\'s north side, its 40 m', () => {
    const seg = read('segments.json'), K = Math.cos((38.72 * Math.PI) / 180);
    const len = (g) => g.slice(1).reduce((t, p, i) => t + Math.hypot((p[0] - g[i][0]) * K, p[1] - g[i][1]) * 111320, 0);
    const ids = seg.b.map((b) => b.c);
    expect(new Set(ids).size).toBe(ids.length);
    const north = seg.b.filter((b) => /^Rua Garcia d[ae] Orta$/.test(b.s) && b.l === 'Travessa Nova de Santos - Rua das Trinas' && b.d.some((d) => d[1] === 'North side'));
    expect(north).toHaveLength(1);
    expect(north[0].c).toMatch(/\.1$/);
    expect(len(north[0].g)).toBeGreaterThan(35);
    expect(len(north[0].g)).toBeLessThan(45);
    const r = read('report.json').sides.alongLines;
    expect(r.paid + r.residents).toBeGreaterThan(500);
  });
  it.runIf(built)('city.json: Portugal, Portugal\'s Portuguese with its words for every English sentence, the fines', () => {
    const c = read('city.json');
    expect(c).toMatchObject({ id: 'lisbon', region: 'Portugal', tz: 'Europe/Lisbon', languages: ['pt-PT', 'en'], kinds: true, currency: 'EUR', fine: '€60', tow: 'sometimes', holidayRule: 'all' });
    for (const k of Object.keys(c.words).filter((k) => !['what'].includes(k))) expect(c.words_pt[k], k).toBeTruthy();
    for (const k of ['paidNote', 'paidAfterpass', 'fineNote', 'credit']) expect(c.words_pt[k], k).toBeTruthy();
    for (const s of c.sources) expect(c.words_pt.pages[s.name], s.name).toBeTruthy();
    expect(c.words_pt.name).toBe('Lisboa');
  });
});
