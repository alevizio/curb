// scripts/cities/sao-paulo.mjs: GeoSampa's Zona Azul lines read as CURB's rules (the layer as loaded 12 December 2026), each on its own
// street, the sides placed by their parity (a block's odd side from the City's lots, its lines, its street's next blocks) or, where the
// City's data contradicts it, by where the line lies, a side drawn along its lines less crosswalks, taxi ranks and loading bays, the
// night Zona Azul, the bus lanes' hours, Brazil's, São Paulo State's and the City's holidays, São Paulo's clock, and the built data's
// shape.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { utmToLonLat, hourOf, windowOf, hoursOf, hoursKey, keyHours, useOf, paidRules, nightBan, isNight, sameStreet, nameWords, streetOf, oddSide, pairSide,
  voteSide, pieceSide, sideRule, zaSpans, lotStreet, lineStreet, doorOf, lotSide, misplaced, trustLines, streetSide, MEDIAN, holidaysOf, cityJson, PAID, CAD_PRICE,
  PRICE_CHECKED, FLAG, DISTRICTS, crossCut, rankCut, vagaCut, vagaAddress, busWindows, onewayOf, laneWay, busRules, overlaps } from './sao-paulo.mjs';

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
  it('a right-hand bus lane\'s hours: no parking on its curb, the curb right of its traffic, a holiday stopping them', () => {
    expect(busWindows('2ª a 6ª das 17-20h')).toEqual([{ days: [1, 2, 3, 4, 5], from: 17, to: 20, dir: null }]);
    expect(busWindows('2ª a 6ª das 06-09h(C) e das 17-20h(B); Sáb. das 06-14h')).toEqual([{ days: [1, 2, 3, 4, 5], from: 6, to: 9, dir: 'CENTRO' },
      { days: [1, 2, 3, 4, 5], from: 17, to: 20, dir: 'BAIRRO' }, { days: [6], from: 6, to: 14, dir: null }]);
    expect(busWindows('2ª a 6ª das 05h30-08h30')[0]).toMatchObject({ from: '5:30', to: '8:30' });
    expect(busWindows('INTEGRAL')).toBe('all');
    expect(busWindows('BLOQUEIO NA AV PAULISTA')).toBeNull();
    // Rua Silva Bueno: one way south (OpenStreetMap), its lane "BAIRRO" on the right, the west curb (Street View: "Proibido 2ª a 6ª 17-20h")
    expect(onewayOf({ oneway: 'yes' })).toBe(1);
    expect(onewayOf({ oneway: '-1' })).toBe(-1);
    expect(onewayOf({ highway: 'secondary' })).toBe(0);
    expect(laneWay('BAIRRO', 1, [0, -1], [0.3, 0.95])).toBe(1);   // a one way street's own, the lane agreeing (away from the Marco Zero)
    expect(laneWay('CENTRO', 1, [0, -1], [0.3, 0.95])).toBeNull();   // the lane clearly against the street's one way: the layers disagree
    expect(laneWay('CENTRO', 0, [0, -1], [0.3, 0.95])).toBe(-1);   // a two way street: toward the Marco Zero
    expect(laneWay('CENTRO', 0, [1, 0], [0.3, 0.95])).toBeNull();   // across the way to it: unclear, left out
    expect(laneWay('NOROESTE', 0, [-0.6, 0.8], [1, 0])).toBe(1);
    expect(laneWay(null, 0, [0, 1], [1, 0])).toBeNull();
    expect(busRules([{ days: [1, 2], from: 17, to: 20 }])).toEqual([[1, 17, 20, 31, 0, FLAG.NO_PARKING], [2, 17, 20, 31, 0, FLAG.NO_PARKING]]);
    // a window meeting the side's own paid hours (Avenida Jabaquara's 17 to 20 on a side the Zona Azul layer pays to 19) is left out
    expect(overlaps([1, 17, 20, 31, 0, 32], [1, 7, 19, 31, 0, 128, 0, 'za'])).toBe(true);
    expect(overlaps([1, 17, 20, 31, 0, 32], [1, 7, 17, 31, 0, 128, 0, 'za'])).toBe(false);   // they meet at 17: the "paid, then no parking" view
    expect(overlaps([1, 6, 9, 31, 0, 32], [-1, 8, 18, 0, 0, 129, 'hol', 'parque'])).toBe(false);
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
  it('puts a line on the street its own name gives, spelled as OpenStreetMap spells it, and never on another', () => {
    expect(lineStreet('AV IV CENTENARIO', 'Avenida Quarto Centenário')).toBe(true);   // a Roman numeral, an ordinal
    expect(lineStreet('R XV DE NOVEMBRO', 'Rua Quinze de Novembro')).toBe(true);
    expect(lineStreet('R TREZE DE MAIO', 'Rua 13 de Maio')).toBe(true);
    expect(lineStreet('AV SEN CASIMIRO DA ROCHA', 'Avenida Senador Casemiro da Rocha')).toBe(true);   // a letter apart
    expect(lineStreet('R MUNIZ DE SOUSA', 'Rua Muniz de Souza')).toBe(true);
    expect(lineStreet('LRG N SRA DO BOM PARTO', 'Largo Nossa Senhora do Parto')).toBe(true);   // a word OSM leaves out
    expect(lineStreet('R D GENOVEVA D ASCOLI', 'Rua Dona Genoveva Dascoli')).toBe(true);
    expect(lineStreet('R DR EDUARDO DE S ARANHA', 'Rua Doutor Eduardo de Souza Aranha')).toBe(true);
    // a square's lines, along the streets around it (Praça Buenos Aires on Rua Alagoas): not their street, left out
    expect(lineStreet('PC BUENOS AIRES', 'Rua Alagoas')).toBe(false);
    expect(lineStreet('PC JOSE MOLINA', 'Túnel José Roberto Fanganiello Melhem')).toBe(false);
    expect(lineStreet('AL SANTOS', 'Rua Santos Dumont')).toBe(false);
    expect(lineStreet('R AUGUSTA', 'Rua Haddock Lobo')).toBe(false);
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
    // a median's line goes on the side it lies, 2 m or more off the line, whatever its parity
    expect(MEDIAN.test('PC RAMOS DE AZEVEDO (CANTEIRO CENTRAL FRENTE AO TEATRO)')).toBe(true);
    expect(MEDIAN.test('R MANUEL DA NOBREGA (R A ETZEL A AV MAL ESTENIO A LIMA CANT CENTRAL)')).toBe(true);
    expect(MEDIAN.test('LRG DO AROUCHE (AREA CENTRAL - BOLSOES)')).toBe(false);
  });
  it('trusts where a contradicted line lies when it is clearly on a curb: CET\'s parity is what is wrong there (Rua Silva Bueno, R6)', () => {
    const A = { id: 'a' }, B = { id: 'b' }, C = { id: 'c' }, p = (f, odd, off, len = 20) => ({ f, odd, off, len });
    // Rua Silva Bueno, Labatut to Lima e Silva: its second even line lies on the east curb, the odd one by its lots (Street View: Zona
    // Azul there, 07-19h, a disabled bay)
    const pieces = [p(A, false, -5.5), p(B, false, 6.2)], bad = misplaced(pieces, { odd: 'L', mid: 0 });
    expect([...bad]).toEqual([[B, 'other curb']]);
    expect([...trustLines(pieces, bad, 0)]).toEqual([[B, 'L']]);
    // a lone line 5 m or more past the middle ('far') always lies 4 m or more off it; a contradicted one nearer the middle stays out
    expect([...trustLines([p(C, false, 6.1)], new Map([[C, 'far']]), 0)]).toEqual([[C, 'L']]);
    expect(trustLines([p(C, true, 2.5)], new Map([[C, 'swapped']]), 0).size).toBe(0);
    expect(trustLines([p(C, true, 3.5)], new Map([[C, 'swapped']]), -1).get(C)).toBe('L');   // from the street's middle, between its lots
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
  it('cuts a side at a crosswalk, a taxi rank and a loading bay; a line\'s end run past a crosswalk ends there (Avenida Angélica, R7)', () => {
    // its even line 82 to 243 m of 276, a crosswalk at 214 m, the Ponto de Táxi Novo Horizonte at 244 m (OpenStreetMap): the bays end at
    // the crosswalk (Street View, 18 December 2026)
    expect(zaSpans([[82, 243]], 276, [crossCut(214.4, 276), rankCut(244.3, 244.3, '2')])).toEqual([[82, 211.4]]);
    // its odd side: a taxi rank of 5 at its start, a loading bay of 3 in its middle, the crosswalk; the stretch between the bay and the
    // crosswalk is no line's end, so it stays
    const odd = zaSpans([[81, 266]], 276, [crossCut(214.4, 276), rankCut(94.2, 94.2, '5'), vagaCut({ cd_tipo_area: 'CA', qt_numero_vaga_sinalizada: 3, in_rotativo: 'S' }, 178.3)]);
    expect(odd.map((x) => x.map(Math.round))).toEqual([[109, 163], [193, 211], [217, 276]]);
    // a line running on to the corner past a crosswalk keeps its stretch there; a crosswalk by a corner is the corner's
    expect(zaSpans([[5, 140]], 140, [crossCut(118, 140)])).toEqual([[0, 115], [121, 140]]);
    expect(crossCut(12, 140)).toBeNull();
    // a stretch stops at a cut short of the corner rather than running over it to the block's end
    expect(zaSpans([[12, 108]], 122, [{ a: 5, b: 9, trim: false }])).toEqual([[9, 122]]);
    // no cut, no change
    expect(zaSpans([[16, 84]], 122, [])).toEqual(zaSpans([[16, 84]], 122));
  });
  it('the reserved spaces a car may only stop in: the trucks\' loading bays and the charter buses\', by their address\'s side', () => {
    expect(vagaCut({ cd_tipo_area: 'CA', qt_numero_vaga_sinalizada: 2, in_rotativo: 'S' }, 50)).toMatchObject({ a: 40, b: 60, why: 'loading bay' });
    expect(vagaCut({ cd_tipo_area: 'FR', qt_numero_vaga_sinalizada: 1, in_rotativo: 'S' }, 50)).toMatchObject({ a: 44, b: 56 });
    // a motorcycle bay, a disabled bay: parking for someone, left as the Zona Azul's lines draw them
    for (const k of ['MO', 'MF', 'DF', 'ID', 'BK', 'PK']) expect(vagaCut({ cd_tipo_area: k, qt_numero_vaga_sinalizada: 9, in_rotativo: 'N' }, 50), k).toBeNull();
    expect(vagaAddress('R TAVARES BASTOS 612 OP', 'OPOSTO')).toEqual({ street: 'R TAVARES BASTOS', n: 612, opp: true });
    expect(vagaAddress('RUA BENTO FREITAS OP 336', '')).toEqual({ street: 'RUA BENTO FREITAS', n: 336, opp: true });
    expect(vagaAddress('R LAERTE ASSUNCAO, 367', ' ')).toEqual({ street: 'R LAERTE ASSUNCAO', n: 367, opp: false });
    expect(vagaAddress('R TAMANDARE', '1008')).toBeNull();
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
    // every rule paid, its card named; or the night Zona Azul's other hours, no parking (flag 32 | 1); or a bus lane's on a paid side, no
    // parking a holiday stops (flag 32), never meeting the side's paid hours
    const night = sides.filter((s) => s.rules.some((r) => r[7] === 'teatro'));
    expect(sides.every((s) => s.rules.length && s.rules.every((r) => ((r[5] & 128) && seg.paid[r[7]]) || (r[5] === 33 && night.includes(s)) || r[5] === 32))).toBe(true);
    const bus = sides.filter((s) => s.rules.some((r) => r[5] === 32));
    expect(bus.length).toBeGreaterThan(100);
    expect(bus.every((s) => !night.includes(s) && s.rules.some((r) => r[5] & 128) && s.rules.filter((r) => r[5] === 32).every((r) => r[0] >= 0 && !s.rules.some((q) => (q[5] & 128) && overlaps(r, q))))).toBe(true);
    // Rua Silva Bueno, Labatut to Lima e Silva (R6): the west (even) curb paid 7 to 16 and no parking 17 to 20 on weekdays, its bus
    // lane; the east (odd) curb Zona Azul 7 to 19, where the City's second even line lies
    const silva = sides.filter((s) => s.b.c.startsWith('409500879-409500906'));
    const west = silva.filter((s) => s.label === 'Even side'), east = silva.filter((s) => s.label === 'Odd side');
    expect(west.length && west.every((s) => [1, 2, 3, 4, 5].every((d) => s.rules.some((r) => r[0] === d && r[1] === 17 && r[2] === 20 && r[5] === 32)))).toBe(true);
    expect(east.length && east.every((s) => s.rules.some((r) => r[0] === 1 && r[1] === 7 && r[2] === 19 && r[5] === 128))).toBe(true);
    // Praça Ramos de Azevedo's lane before the theatre (R2): its only line, the median's 1.5 m off the lane, no longer draws its curb;
    // the side road, where the night plate stands, still does
    expect(seg.b.some((b) => b.c.startsWith('2453466163-12113811917'))).toBe(false);
    expect(seg.b.some((b) => b.c.startsWith('2453466171-12106413860') && b.d.some((d) => d[2].some((r) => r[7] === 'teatro')))).toBe(true);
    expect(report.placement.byName.linesChangedStreet).toBeGreaterThan(0);
    expect(report.placement.byPlace.lines['other curb']).toBeGreaterThan(0);
    expect(city.followSign).toBe(true);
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
    expect(Object.keys(report.placement.leftOut.lines).sort()).toEqual(['other curb', 'side unknown', 'swapped']);   // ('far' lines lie 5 m off: all trusted)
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
