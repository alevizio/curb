// scripts/cities/sao-paulo.mjs: GeoSampa's Zona Azul lines read as CURB's rules (the layer as loaded 12 December 2026), the sides
// placed by their parity (a block's odd side from the City's lots, its lines, its street's next blocks), the lines the City's data
// contradicts left out, a side drawn along its lines, the night Zona Azul, Brazil's, São Paulo State's and the City's holidays, São
// Paulo's clock, and the built data's shape.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { utmToLonLat, hourOf, windowOf, hoursOf, hoursKey, keyHours, useOf, paidRules, nightBan, isNight, sameStreet, nameWords, streetOf, oddSide, pairSide,
  voteSide, pieceSide, sideRule, zaSpans, lotStreet, doorOf, lotSide, misplaced, streetSide, MEDIAN, holidaysOf, cityJson, PAID, CAD_PRICE, PRICE_CHECKED, FLAG,
  DISTRICTS } from './sao-paulo.mjs';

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
    // a window past midnight is cut there (a page reads a weekly rule from its own day): the evening on its day, a holiday stopping it,
    // the morning on the next, whatever that date is (Rua Vinte e Quatro de Maio, by the Theatro Municipal: 7 to 2, Monday to Saturday)
    const late = paidRules('7-2|7-2||', 'za');
    expect(late.filter((r) => r[1] === 7)).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 7, 24, 31, 0, 128, 0, 'za']));
    expect(late.filter((r) => r[1] === 0)).toEqual([0, 2, 3, 4, 5, 6].map((d) => [d, 0, 2, 31, 0, 129, 0, 'za']));
    // the Theatro Municipal's nights, 18 to 2 every day and on the holidays: the evening and the morning every day, flag 1
    const night = paidRules('18-2|18-2|18-2|18-2', 'teatro');
    expect(night).toHaveLength(14);
    expect(night.every((r) => r[0] >= 0 && r[5] === 129 && r[7] === 'teatro' && ((r[1] === 0 && r[2] === 2) || (r[1] === 18 && r[2] === 24)))).toBe(true);
    // a holiday window past midnight on a line whose days differ: its morning on the dates after the holidays
    expect(paidRules('8-18|||20-2', 'za').filter((r) => r[0] === -1)).toEqual([[-1, 0, 2, 0, 0, 129, 'hol+1', 'za'], [-1, 20, 24, 0, 0, 129, 'hol', 'za']]);
  });
  it('the paid card: a CAD an hour, 2 hours at most; by the parks 2 hours a CAD, 4 at most; at the Pacaembu 3, 6 at most', () => {
    expect(PAID.za).toEqual({ rate: CAD_PRICE, max: 120, zone: 'Zona Azul' });
    expect(PAID.parque.max).toBe(240);
    expect(PAID.pacaembu.max).toBe(360);
    expect(PAID.teatro.max).toBe(240);
    expect(CAD_PRICE).toBe('R$6.95');
  });
  it('the night Zona Azul: paid 18 to 2, a CAD 2 hours, 4 at most, and no parking at every other hour, holidays too', () => {
    const at = (f, t) => ({ hr_inicio_segunda_sexta: f, hr_termino_segunda_sexta: t, hr_inicio_sabado: f, hr_termino_sabado: t, hr_inicio_domingo: f, hr_termino_domingo: t,
      hr_inicio_feriado: f, hr_termino_feriado: t });
    const theatre = row({ nm_local: 'PC RAMOS DE AZEVEDO (LATERAL DO TEATRO)', ...at('18:00', '02:00') });
    expect(isNight(hoursOf(theatre))).toBe(true);
    expect(useOf(theatre)).toEqual({ use: 'paid', hours: '18-2|18-2|18-2|18-2', area: 'teatro' });
    expect(nightBan('18-2|18-2|18-2|18-2')).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 2, 18, 31, 0, FLAG.NO_PARKING | FLAG.NOT_SUSPENDED]));
    // Rua Vinte e Quatro de Maio, paid by day too: no plate read says otherwise, so the general rule and nothing more
    const late = row({ hr_termino_segunda_sexta: '02:00', hr_termino_sabado: '02:00' });
    expect(isNight(hoursOf(late))).toBe(false);
    expect(useOf(late).area).toBe('za');
    expect(nightBan('7-2|7-2||')).toEqual([]);
    const side = sideRule({ use: { paid: 60 }, hours: { '18-2|18-2|18-2|18-2': 60 }, area: { teatro: 60 }, parity: { even: 60 } }, 80);
    expect(side.rules).toHaveLength(21);
    expect(side.rules.filter((r) => r[5] & FLAG.NO_PARKING).map((r) => [r[1], r[2]])).toEqual(Array(7).fill([2, 18]));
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
    // its two readings apart: the odd and even lines, then the pieces off the line
    expect(pairSide([p(9, true), p(9, true), p(2, false), p(2, false)])).toBe('L');
    expect(pairSide([p(-5, false), p(-5, false)])).toBeNull();
    expect(voteSide([p(-5, false), p(-5, false)])).toBe('L');
  });
  it('a block\'s odd side from its lots: the street as the cadastre spells it, the door numbers either side of the line', () => {
    expect(lotStreet('R BALTHAZAR DA VEIGA', 'Rua Baltazar da Veiga')).toBe(true);
    expect(lotStreet('R TREZE DE MAIO', 'Rua 13 de Maio')).toBe(true);
    expect(lotStreet('R VINTE E CINCO DE MARCO', 'Rua 25 de Março')).toBe(true);
    expect(lotStreet('R JOAO AUGUSTO MORAIS', 'Rua João Augusto de Moraes')).toBe(true);
    expect(lotStreet('AV STO AMARO', 'Avenida Santo Amaro')).toBe(true);
    expect(lotStreet('R JACQUES FELIX', 'Rua Baltazar da Veiga')).toBe(false);
    expect(doorOf('634')).toBe(634);
    expect(doorOf('79 89')).toBe(79);
    expect(doorOf('S/N')).toBeNull();
    // Rua Baltazar da Veiga from Rua Jacques Felix to Avenida Santo Amaro (the build's block, looking west): Nos. 589 and 609 left of the
    // line, 592 and 634 right, so the odd side is the left; the street's middle between their fronts
    const lots = [[589, 7, 7.1], [609, 7, 7.6], [592, -8, -8.5], [634, -8, -8.3]].map(([k, off, front]) => ({ k, off, front }));
    expect(lotSide(lots)).toMatchObject({ odd: 'L', L: 4, R: 0 });
    expect(lotSide(lots).mid).toBeCloseTo(-0.35, 5);
    expect(lotSide(lots.slice(0, 2)).odd).toBeNull();   // two lots settle nothing
    expect(lotSide([...lots, { k: 611, off: -8, front: -8 }, { k: 600, off: 8, front: 8 }]).odd).toBeNull();   // 4 of 6 agree: not 80%
  });
  it('leaves out what the City\'s own data contradicts: a line on its parity\'s other curb, lines the wrong way round, one far past the middle', () => {
    const A = { id: 'a' }, B = { id: 'b' }, p = (f, odd, off, len = 20) => ({ f, odd, off, len });
    // Rua Constantino de Sousa: two even lines and the lots' even side left; the one lying right is on the odd curb
    expect([...misplaced([p(A, false, 3.8), p(B, false, -6.1)], { odd: 'R', mid: -0.9 })]).toEqual([[B, 'other curb']]);
    // the odd and even lines the other way round from the lots: both
    expect([...misplaced([p(A, true, 5), p(B, false, -5)], { odd: 'R', mid: 0 }).values()]).toEqual(['swapped', 'swapped']);
    expect(misplaced([p(A, true, 5), p(B, false, -5)], { odd: 'L', mid: 0 }).size).toBe(0);
    // a lone parity's line 5 m or more past the street's middle toward the other's curb (Rua Silva Bueno's even lines, 6 m on the odd side)
    expect([...misplaced([p(A, false, 6.1)], { odd: 'L', mid: 0 })]).toEqual([[A, 'far']]);
    // nearer the middle it stays, on its parity's side: GeoSampa's lines lie up to about 5 m off their curb (Rua Baltazar da Veiga's odd
    // line lies 0.75 m left of the street's middle, Rua Curicharas's even one 2.3 m past it)
    expect(misplaced([p(A, true, 0.4)], { odd: 'L', mid: -0.35 }).size).toBe(0);
    expect(misplaced([p(A, false, 3.2)], { odd: 'L', mid: 0.9 }).size).toBe(0);
    // a median's line goes on the side it lies, whatever its parity
    expect(MEDIAN.test('PC RAMOS DE AZEVEDO (CANTEIRO CENTRAL FRENTE AO TEATRO)')).toBe(true);
    expect(MEDIAN.test('R MANUEL DA NOBREGA (R A ETZEL A AV MAL ESTENIO A LIMA CANT CENTRAL)')).toBe(true);
    expect(MEDIAN.test('LRG DO AROUCHE (AREA CENTRAL - BOLSOES)')).toBe(false);
  });
  it('a block\'s odd side from its street\'s next blocks: the same side, looking the same way along the street', () => {
    const xy = ([lon, lat]) => [lon * 1e5, lat * 1e5], blk = (id, a, z, coords, name = 'Rua Augusta') => ({ id, name, ends: [a, z], coords });
    const ends = (list) => { const m = new Map(); for (const x of list) for (const n of x.ends) { if (!m.has(n)) m.set(n, []); m.get(n).push(x); } return m; };
    const b = blk('b', 2, 3, [[1, 0], [2, 0]]), before = blk('a', 1, 2, [[0, 0], [1, 0]]), after = blk('c', 4, 3, [[3, 0], [2, 0]]);   // (after: drawn the other way)
    expect(streetSide(b, ends([before, b]), new Map([['a', 'L']]), xy)).toBe('L');
    expect(streetSide(b, ends([b, after]), new Map([['c', 'L']]), xy)).toBe('R');
    expect(streetSide(b, ends([before, b, after]), new Map([['a', 'L'], ['c', 'R']]), xy)).toBe('L');
    expect(streetSide(b, ends([before, b, after]), new Map([['a', 'L'], ['c', 'L']]), xy)).toBeNull();   // they disagree
    // a corner (the street turning 90°) or another street says nothing
    const corner = blk('d', 3, 5, [[2, 0], [2, 1]]), other = blk('e', 1, 2, [[0, 0], [1, 0]], 'Rua Haddock Lobo');
    expect(streetSide(b, ends([b, corner]), new Map([['d', 'L']]), xy)).toBeNull();
    expect(streetSide(b, ends([other, b]), new Map([['e', 'L']]), xy)).toBeNull();
  });
  it('a side is drawn along its lines, to its block\'s end within 20 m of it (Rua Baltazar da Veiga\'s even side: its line 16 to 84 m of 122)', () => {
    expect(zaSpans([[16, 84]], 122)).toEqual([[0, 84]]);
    expect(zaSpans([[12, 108]], 122)).toEqual([[0, 122]]);   // a line from corner to corner: all the block
    expect(zaSpans([[10, 50], [55, 110]], 122)).toEqual([[0, 122]]);   // a driveway's gap, joined
    expect(zaSpans([[10, 40], [70, 110]], 122)).toEqual([[0, 40], [70, 122]]);   // 30 m without a line: left blank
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
  it.runIf(built)('the built sides: paid with a CAD\'s card, the night Zona Azul no parking in its other hours, sides by parity, along their lines', () => {
    const seg = json('data/sao-paulo/segments.json'), city = json('data/sao-paulo/city.json'), report = json('data/sao-paulo/report.json');
    const sides = seg.b.flatMap((b) => b.d.map((d) => ({ b, lr: d[0], label: d[1], rules: d[2] })));
    expect(seg.b.length).toBeGreaterThan(3500);
    expect(sides.length).toBeGreaterThan(5000);
    expect(seg._meta.license).toMatch(/ODbL 1\.0/);
    expect(seg._meta.license).toMatch(/CC BY-SA 4\.0/);
    expect(seg._meta.license).toMatch(/GeoSampa/);
    expect(Object.keys(seg.paid).sort()).toEqual(['pacaembu', 'parque', 'teatro', 'za']);
    expect(seg.dates.hol).toEqual(Object.keys(city.holidays).sort());
    // every rule paid, its card named; or the night Zona Azul's other hours, no parking (flag 32 | 1)
    const night = sides.filter((s) => s.rules.some((r) => r[7] === 'teatro'));
    expect(sides.every((s) => s.rules.length && s.rules.every((r) => ((r[5] & 128) && seg.paid[r[7]]) || (r[5] === 33 && night.includes(s))))).toBe(true);
    // the Theatro Municipal's: paid 18 to 2 every day (cut at midnight), no parking 2 to 18, its card 4 hours
    expect(night.length).toBeGreaterThan(3);
    expect(night.every((s) => s.rules.length === 21 && s.rules.filter((r) => r[5] === 33).every((r) => r[1] === 2 && r[2] === 18))).toBe(true);
    expect(night.some((s) => s.b.s === 'Praça Ramos de Azevedo')).toBe(true);
    // no rule runs past midnight: a window that does is cut there
    const h = (v) => +String(v).split(':')[0] + (+String(v).split(':')[1] || 0) / 60;
    expect(sides.flatMap((s) => s.rules).every((r) => h(r[2]) > h(r[1]))).toBe(true);
    // a rule on the holidays only where the line gives holiday hours, and it runs on them
    expect(sides.flatMap((s) => s.rules).filter((r) => r[0] === -1).every((r) => r[6] === 'hol' && r[5] === 129)).toBe(true);
    // every side is the odd or the even one, and a block's odd side, where it says, is its odd side's
    expect(sides.every((s) => s.label === 'Odd side' || s.label === 'Even side')).toBe(true);
    expect(sides.filter((s) => s.b.o).every((s) => (s.label === 'Odd side') === (s.lr === s.b.o))).toBe(true);
    // the odd sides: most from the City's lots; the lines the data contradicts left out, never guessed
    expect(report.placement.oddSide.byLots).toBeGreaterThan(0.7 * report.placement.oddSide.blocks);
    expect(Object.keys(report.placement.leftOut.lines).sort()).toEqual(['far', 'other curb', 'side unknown', 'swapped']);
    // Rua Baltazar da Veiga (Street View, 18 December): the odd side's Zona Azul all along, the even side's only along its line, from
    // Rua Jacques Felix to No. 592 (No. 634 on is "Proibido estacionar"); the odd side the south, as its lots number it
    const balt = seg.b.filter((b) => b.c.startsWith('303987813-303987724'));
    expect(balt.map((b) => b.c)).toEqual(['303987813-303987724.1', '303987813-303987724.2']);
    expect(balt.every((b) => b.o === 'L')).toBe(true);
    expect(balt.map((b) => b.d.map((d) => d[1]))).toEqual([['Odd side', 'Even side'], ['Odd side']]);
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
