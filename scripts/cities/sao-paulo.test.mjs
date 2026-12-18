// scripts/cities/sao-paulo.mjs: GeoSampa's Zona Azul lines read as CURB's rules (the layer as loaded 12 December 2026), the sides
// placed by their parity, Brazil's, São Paulo State's and the City's holidays, São Paulo's clock, and the built data's shape.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { utmToLonLat, hourOf, windowOf, hoursOf, hoursKey, keyHours, useOf, paidRules, sameStreet, nameWords, streetOf, oddSide, pieceSide, sideRule,
  holidaysOf, cityJson, PAID, CAD_PRICE, PRICE_CHECKED, FLAG, DISTRICTS } from './sao-paulo.mjs';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8'));
const built = fs.existsSync(new URL('../../data/sao-paulo/segments.json', import.meta.url));
// a line's properties as GeoSampa serves them (the fields the build reads): the layer's first row
const row = (o) => ({ cd_identificador_zona_azul: 1, nm_local: 'R DR EDUARDO DE S ARANHA (R B PAULISTA A AV PRES J KUBITSCHEK)', tx_lado: 'PAR', qt_vaga_auto: 6,
  qt_vaga_caminhao: 0, qt_vaga_fretamento: 0, qt_vaga_idoso: 2, qt_vaga_deficiente: 1, hr_inicio_segunda_sexta: '07:00', hr_termino_segunda_sexta: '19:00',
  hr_inicio_sabado: '07:00', hr_termino_sabado: '13:00', hr_inicio_domingo: ' ', hr_termino_domingo: ' ', hr_inicio_feriado: ' ', hr_termino_feriado: ' ',
  dt_carga: '2026-12-12Z', sg_fonte_original: 'CET', ...o });

describe('GeoSampa\'s Zona Azul layer', () => {
  it('reads SIRGAS 2000 / UTM 23S: the first line lies by Avenida Presidente Juscelino Kubitschek', () => {
    const [lon, lat] = utmToLonLat(328991.9090712, 7390283.3016044);
    expect(lon).toBeCloseTo(-46.675868, 5);
    expect(lat).toBeCloseTo(-23.588922, 5);
  });
  it('reads the hours: blank, whole hours, the end of the day, a window past midnight', () => {
    expect(hourOf('07:00')).toBe(7);
    expect(hourOf('23:59')).toBe(24);
    expect(hourOf('09:30')).toBe('9:30');
    expect(hourOf(' ')).toBeNull();
    expect(windowOf('18:00', '02:00')).toEqual({ from: 18, to: 2 });
    expect(windowOf(' ', ' ')).toBeNull();
    expect(windowOf('07:00', ' ')).toEqual({ bad: true });
    expect(hoursOf(row())).toEqual({ week: { from: 7, to: 19 }, sat: { from: 7, to: 13 }, sun: null, hol: null });
    expect(hoursKey(hoursOf(row()))).toBe('7-19|7-13||');
    expect(keyHours('18-2|18-2|18-2|18-2').hol).toEqual({ from: 18, to: 2 });
  });
  it('keeps the lines any car may use; leaves out trucks\', charter buses\' and permit holders\' spaces, and lines without hours', () => {
    expect(useOf(row())).toEqual({ use: 'paid', hours: '7-19|7-13||', area: 'za' });
    expect(useOf(row({ qt_vaga_auto: 0, qt_vaga_caminhao: 18, hr_inicio_segunda_sexta: ' ', hr_termino_segunda_sexta: ' ' })).use).toBe('truck');
    expect(useOf(row({ qt_vaga_auto: 0, qt_vaga_fretamento: 11 })).use).toBe('charter');
    expect(useOf(row({ qt_vaga_auto: 0 })).use).toBe('reserved');
    expect(useOf(row({ hr_inicio_segunda_sexta: ' ', hr_termino_segunda_sexta: ' ', hr_inicio_sabado: ' ', hr_termino_sabado: ' ' })).use).toBe('nohours');
    // Praça Charles Miller, the Pacaembu stadium's: 3 hours a CAD, 6 at most (CET)
    expect(useOf(row({ nm_local: 'PC CHARLES MILLER (LADO R ITAPOLIS)', hr_termino_segunda_sexta: '23:59' })).area).toBe('pacaembu');
  });
  it('a paid side: weekdays, Saturday and Sunday each a weekly rule a holiday stops, its holiday hours on the holidays (flag 1)', () => {
    expect(paidRules('7-19|7-13||', 'za')).toEqual([1, 2, 3, 4, 5].map((d) => [d, 7, 19, 31, 0, FLAG.PAID, 0, 'za']).concat([[6, 7, 13, 31, 0, FLAG.PAID, 0, 'za']]));
    const park = paidRules('|8-18|8-18|8-18', 'parque');   // Avenida Quarto Centenário, by Ibirapuera: weekends and holidays only
    expect(park).toEqual([[0, 8, 18, 31, 0, 128, 0, 'parque'], [6, 8, 18, 31, 0, 128, 0, 'parque'], [-1, 8, 18, 0, 0, 129, 'hol', 'parque']]);
    // the Theatro Municipal's nights: 18 to 2 every day, holidays too
    expect(paidRules('18-2|18-2|18-2|18-2', 'za')).toHaveLength(8);
    expect(paidRules('18-2|18-2|18-2|18-2', 'za').every((r) => r[1] === 18 && r[2] === 2)).toBe(true);
  });
  it('the paid card: a CAD an hour, 2 hours at most; by the parks 2 hours a CAD, 4 at most; at the Pacaembu 3, 6 at most', () => {
    expect(PAID.za).toEqual({ rate: CAD_PRICE, max: 120, zone: 'Zona Azul' });
    expect(PAID.parque.max).toBe(240);
    expect(PAID.pacaembu.max).toBe(360);
    expect(CAD_PRICE).toBe('R$6.95');
  });
  // the CAD's price changes every January (the concession's yearly IPCA adjustment: R$ 6,67 to R$ 6,95 on 20 January 2026); this
  // fails until someone reads it again, corrects CAD_PRICE and moves PRICE_CHECKED
  it('the CAD\'s price was read after its January adjustment', () => {
    const due = Date.now() >= Date.parse('2027-01-25T00:00:00Z') && PRICE_CHECKED < '2027-01-20';
    expect(!due, 'read https://novazonaazulsp.estapar.com.br/ (and the Diário Oficial\'s Portaria SMT.SEMTRA) again, then update CAD_PRICE and PRICE_CHECKED and rebuild').toBe(true);
  });
});

describe('street names and sides', () => {
  it('matches the layer\'s abbreviated streets to OpenStreetMap\'s, word by word', () => {
    expect(streetOf('R DR EDUARDO DE S ARANHA (R B PAULISTA A AV PRES J KUBITSCHEK)')).toBe('R DR EDUARDO DE S ARANHA');
    expect(nameWords('Rua Doutor Eduardo de Souza Aranha')).toEqual(['DOUTOR', 'EDUARDO', 'SOUZA', 'ARANHA']);
    expect(sameStreet('R DR EDUARDO DE S ARANHA', 'Rua Doutor Eduardo de Souza Aranha')).toBe(true);
    expect(sameStreet('AV PRES J KUBITSCHEK', 'Avenida Presidente Juscelino Kubitschek')).toBe(true);
    expect(sameStreet('R CEL XAVIER DE TOLEDO', 'Rua Coronel Xavier de Toledo')).toBe(true);
    expect(sameStreet('AV SARG MARIO KOZEL FO', 'Avenida Sargento Mário Kozel Filho')).toBe(true);
    expect(sameStreet('R MQ DE ITU', 'Rua Marquês de Itu')).toBe(true);
    expect(sameStreet('AL SANTOS', 'Rua Santos Dumont')).toBe(false);
    expect(sameStreet('R AUGUSTA', 'Rua Haddock Lobo')).toBe(false);
  });
  it('a block\'s odd side: its odd and even lines\' offsets, else the pieces clearly off the line; each piece on its parity\'s side', () => {
    const p = (off, odd, len = 5) => ({ off, odd, len });
    // both lines, and OpenStreetMap's centerline off the middle: both lie left, the odd one further left
    expect(oddSide([p(9, true), p(9, true), p(2, false), p(2, false), p(9, true), p(2, false)])).toBe('L');
    // one line, clearly off the line: it says which side its parity is on
    expect(oddSide([p(-5, false), p(-5, false)])).toBe('L');
    expect(oddSide([p(1, false)])).toBeNull();   // on the line: nothing settled
    expect(pieceSide(p(1, true), 'R')).toBe('R');
    expect(pieceSide(p(4, false), 'R')).toBe('L');
    expect(pieceSide(p(-4, false), null)).toBe('R');
  });
  it('a side takes the use with most curb, a quarter of the block or 30 m of it; its label by its parity', () => {
    const len = (use, m, parity = { odd: m }) => ({ use: { [use]: m }, hours: { '7-19|7-13||': m }, area: { za: m }, parity });
    expect(sideRule(len('paid', 60), 100)).toMatchObject({ use: 'paid', hours: '7-19|7-13||', area: 'za', label: 'Odd side' });
    expect(sideRule(len('paid', 60, { even: 60 }), 100).label).toBe('Even side');
    expect(sideRule(len('paid', 10), 200)).toEqual({ skip: 'a few spaces on a long block' });
    expect(sideRule(len('truck', 80), 100)).toEqual({ skip: 'mostly truck' });
  });
  it('names the districts as the City does, accents and all', () => {
    expect(DISTRICTS['SE']).toBe('Sé');
    expect(DISTRICTS['JACANA']).toBe('Jaçanã');
    expect(DISTRICTS['FREGUESIA DO O']).toBe('Freguesia do Ó');
    expect(Object.keys(DISTRICTS)).toHaveLength(96);
  });
});

describe('Brazil\'s, São Paulo State\'s and the City\'s holidays, and São Paulo\'s clock', () => {
  beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
  afterEach(() => { vi.useRealTimers(); });
  const h = holidaysOf([2026, 2027]);
  it('2026 as the City\'s calendar lists it (Decreto 64.862/2025), and 2027 by the same laws', () => {
    expect(Object.keys(h).filter((d) => d.startsWith('2026'))).toEqual(['2026-01-01', '2026-01-25', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04',
      '2026-07-09', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-25']);
    expect(Object.keys(h).filter((d) => d.startsWith('2027'))).toHaveLength(13);
    expect(h['2027-03-26']).toBe('Good Friday');
    expect(h['2027-05-27']).toBe('Corpus Christi');
    expect(h['2026-02-16']).toBeUndefined();   // Carnival is a "ponto facultativo"
  });
  it('the list reaches past the next holiday season (this fails before it runs out: add 2028)', () => {
    const last = Object.keys(json('data/sao-paulo/city.json').holidays).sort().pop();
    expect(Date.now() < Date.parse(last + 'T00:00:00Z') - 30 * 864e5, `the holidays end ${last}: add the next year to holidaysOf`).toBe(true);
  });
  const city = () => globalThis.makeCity(cityJson({ bounds: [[-23.67, -46.73], [-23.49, -46.40]], holidays: h, fetched: {} }));
  const r = (weekday, from, to, flags = 128, dates) => ({ weekday, fromhour: String(from), tohour: String(to), week1: '1', week2: '1', week3: '1', week4: '1', week5: '1',
    holidays: '0', flags, ...(dates ? { dates } : {}) });
  it('7 AM is 7 AM in São Paulo (UTC-3), all year; a weekday holiday stops the Zona Azul, the parks\' holiday hours run on it', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));   // Mon 21 Dec, 9 AM
    expect(city().core.nextSweep(r('Tue', 7, 19)).start.toISOString()).toBe('2026-12-22T10:00:00.000Z');
    vi.setSystemTime(new Date('2027-07-05T12:00:00Z'));   // Mon 5 Jul 2027: the same offset in winter
    expect(city().core.nextSweep(r('Tue', 7, 19)).start.toISOString()).toBe('2027-07-06T10:00:00.000Z');
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));   // Wed 23 Dec; Fri 25 Dec is Christmas
    expect(city().core.nextSweep(r('Fri', 7, 19)).start.toISOString()).toBe('2027-01-08T10:00:00.000Z');   // and 1 Jan too
    expect(city().core.nextSweep(r('', 8, 18, 129, Object.keys(h))).start.toISOString()).toBe('2026-12-25T11:00:00.000Z');
  });
});

describe('the city\'s facts and the built data', () => {
  const c = cityJson({ bounds: [[-23.67, -46.73], [-23.49, -46.40]], holidays: holidaysOf([2026, 2027]), fetched: {} });
  it('Brazil, Brazil\'s Portuguese with its words for every English sentence, the CTB\'s fine and the tow', () => {
    expect(c).toMatchObject({ id: 'sao-paulo', region: 'Brazil', tz: 'America/Sao_Paulo', languages: ['pt-BR', 'en'], fine: 'R$195.23', tow: 'sometimes', holidayRule: 'all', kinds: true, currency: 'BRL' });
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts', 'holidays']) expect(c.words_pt[k], k).toBeTruthy();
    for (const k of ['fineNote', 'paidNote', 'paidAfterpass', 'credit', 'source', 'tagline']) expect(c.words_pt[k], k).toBeTruthy();
    for (const z of Object.values(PAID)) expect(c.words_pt.zones[z.zone], z.zone).toBeTruthy();
    // Brazil's words, never Portugal's
    expect(JSON.stringify(c.words_pt)).not.toMatch(/\b(coima|rebocad|troço|ecrã|lugares|dístico|Câmara|telemóvel|partilh)/);
    expect(c.words_pt.paidAfterpass).toContain('R$ 195,23');
    // the City's credit, as its licence asks: GeoSampa / Prefeitura de São Paulo, with CET as the source; OpenStreetMap's for the streets
    expect(c.credit).toMatch(/GeoSampa \/ Prefeitura de São Paulo, source CET \(CC BY-SA 4\.0\)/);
    expect(c.credit).toMatch(/OpenStreetMap contributors \(ODbL\)/);
  });
  it.runIf(built)('the built sides: every rule paid, a CAD\'s card for each, holiday hours only on the lines that have them, sides by parity', () => {
    const seg = json('data/sao-paulo/segments.json'), city = json('data/sao-paulo/city.json');
    const sides = seg.b.flatMap((b) => b.d.map((d) => ({ b, lr: d[0], label: d[1], rules: d[2] })));
    expect(seg.b.length).toBeGreaterThan(3500);
    expect(sides.length).toBeGreaterThan(5000);
    expect(seg._meta.license).toMatch(/ODbL 1\.0/);
    expect(seg._meta.license).toMatch(/CC BY-SA 4\.0/);
    expect(seg._meta.license).toMatch(/GeoSampa/);
    expect(Object.keys(seg.paid).sort()).toEqual(['pacaembu', 'parque', 'za']);
    expect(seg.dates.hol).toEqual(Object.keys(city.holidays).sort());
    expect(sides.every((s) => s.rules.length && s.rules.every((r) => (r[5] & 128) && seg.paid[r[7]]))).toBe(true);
    // a rule on the holidays only where the line gives holiday hours, and it runs on them
    expect(sides.flatMap((s) => s.rules).filter((r) => r[0] === -1).every((r) => r[6] === 'hol' && r[5] === 129)).toBe(true);
    // every side is the odd or the even one, and a block's odd side, where it says, is its odd side's
    expect(sides.every((s) => s.label === 'Odd side' || s.label === 'Even side')).toBe(true);
    expect(sides.filter((s) => s.b.o).every((s) => (s.label === 'Odd side') === (s.lr === s.b.o))).toBe(true);
    // by Ibirapuera, the park's card, weekends and holidays; in the Jardins the general rule
    const quarto = sides.filter((s) => s.b.s === 'Avenida Quarto Centenário');
    expect(quarto.length).toBeGreaterThan(0);
    expect(quarto.every((s) => s.rules.every((r) => r[7] === 'parque') && s.rules.some((r) => r[0] === -1))).toBe(true);
    const campinas = sides.filter((s) => s.b.s === 'Alameda Campinas' && s.b.h === 'Jardim Paulista');
    expect(campinas.length).toBeGreaterThan(3);
    expect(campinas.every((s) => s.rules.every((r) => r[7] === 'za' && r[0] !== 0))).toBe(true);
    expect(fs.statSync(new URL('../../data/sao-paulo/segments.json', import.meta.url)).size).toBeLessThan(6e6);
  });
});
