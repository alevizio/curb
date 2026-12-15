// scripts/cities/florence.mjs: the Comune's street cleaning rows (Pulizia Strade, Alia's schedule) read into CURB's rules, real rows.
import { describe, it, expect } from 'vitest';
import { hourOf, ruleOf, rulesOf, parityDates, holidaysOf, tupleOf, onHolidays, streetName, hoodName, titleIt, FLAG, FINE } from './florence.mjs';

// alia_spazzamenti.1, Via del Perugino (263345): "seconda settimana", martedì, 13:30 to 18:30; its sign (Street View, Apr 2026)
// reads "2° martedì del mese ⚒ 13.30-18.30 … in tutta la sede stradale"
const PERUGINO = { cod_arco: '263345', nome_strada: 'VIA DEL PERUGINO', settimana: 'seconda settimana', giorno: 'martedì', ora_da: '13:30', ora_a: '18:30' };
// Via Gino Capponi (266779): "settimane dispari", venerdì, 00:00 to 06:00; its sign reads "venerdì dispari 0.00-6.00"
const CAPPONI = { cod_arco: '266779', nome_strada: 'VIA GINO CAPPONI', settimana: 'settimane dispari', giorno: 'venerdì', ora_da: '00:00', ora_a: '06:00' };
// Via Vincenzo Gioberti (266884): "quarta settimana", venerdì, 00:00 to 06:00
const GIOBERTI = { cod_arco: '266884', nome_strada: 'VIA VINCENZO GIOBERTI', settimana: 'quarta settimana', giorno: 'venerdì', ora_da: '00:00', ora_a: '06:00' };

describe('a row\'s rule', () => {
  it('reads the hours: "06:00" → 6, "00:00" → 0, "13:30" → "13:30"', () => {
    expect(hourOf('06:00')).toBe(6); expect(hourOf('00:00')).toBe(0); expect(hourOf('13:30')).toBe('13:30'); expect(hourOf('9:30')).toBe('9:30');
    expect(hourOf('25:00')).toBeNull(); expect(hourOf('')).toBeNull(); expect(hourOf('x')).toBeNull();
  });
  it('reads the week of the month: the 1st to 5th such weekday, as the signs say "2° martedì del mese"', () => {
    expect(ruleOf(PERUGINO)).toEqual({ dow: 2, from: '13:30', to: '18:30', weeks: 2 });
    expect(ruleOf(GIOBERTI)).toEqual({ dow: 5, from: 0, to: 6, weeks: 8 });
    expect(ruleOf({ ...GIOBERTI, settimana: 'prima settimana' }).weeks).toBe(1);
    expect(ruleOf({ ...GIOBERTI, settimana: 'quinta settimana' }).weeks).toBe(16);
    expect(ruleOf({ ...GIOBERTI, settimana: 'tutte le settimane' }).weeks).toBe(31);
  });
  it('reads odd and even weeks as the weekday on odd or even calendar dates ("venerdì dispari")', () => {
    expect(ruleOf(CAPPONI)).toEqual({ dow: 5, from: 0, to: 6, parity: 'odd' });
    expect(ruleOf({ ...CAPPONI, settimana: 'settimane pari', giorno: 'martedì' })).toEqual({ dow: 2, from: 0, to: 6, parity: 'even' });
  });
  it('says why a row can\'t be read', () => {
    expect(ruleOf({ ...PERUGINO, ora_a: '13:30' }).why).toMatch(/hours/);   // six rows in the data, 13:30 to 13:30
    expect(ruleOf({ ...PERUGINO, giorno: 'festivo' }).why).toMatch(/weekday/);
    expect(ruleOf({ ...PERUGINO, settimana: 'ogni tanto' }).why).toMatch(/week/);
  });
  it('makes one rule of the same weekday and hours in several weeks ("1° e 3° giovedì")', () => {
    const rows = [{ ...PERUGINO, settimana: 'prima settimana', giorno: 'giovedì', ora_da: '06:00', ora_a: '09:30' }, { ...PERUGINO, settimana: 'terza settimana', giorno: 'giovedì', ora_da: '06:00', ora_a: '09:30' }, PERUGINO].map(ruleOf);
    expect(rulesOf(rows)).toEqual([{ dow: 2, from: '13:30', to: '18:30', weeks: 2 }, { dow: 4, from: 6, to: '9:30', weeks: 5 }]);
    // a row the data repeats whole stays one rule
    expect(rulesOf([ruleOf(PERUGINO), ruleOf(PERUGINO)])).toEqual([{ dow: 2, from: '13:30', to: '18:30', weeks: 2 }]);
  });
});

describe('dates and holidays', () => {
  it('lists a weekday on odd or even dates, as Alia\'s lookup gives them (Via San Zanobi: 25 December, 1 and 15 January)', () => {
    expect(parityDates(5, 'odd', '2026-12-15', '2027-01-20')).toEqual(['2026-12-25', '2027-01-01', '2027-01-15']);
    // Via del Campuccio, "nei giorni pari": 18 December, 8 and 22 January
    expect(parityDates(5, 'even', '2026-12-15', '2027-01-25')).toEqual(['2026-12-18', '2027-01-08', '2027-01-22']);
    // not the 1st, 3rd and 5th weeks: in December 2026 the Fridays on odd dates are the 2nd and 4th
    expect(parityDates(5, 'odd', '2026-12-01', '2026-12-31')).toEqual(['2026-12-11', '2026-12-25']);
  });
  it('knows Italy\'s holidays, St Francis from 2026 and San Giovanni, Florence\'s patron day', () => {
    const h = holidaysOf([2026, 2027]);
    expect(h['2026-04-06']).toBe('Easter Monday'); expect(h['2027-03-29']).toBe('Easter Monday');
    expect(h['2026-10-04']).toBe('St Francis of Assisi'); expect(h['2026-06-24']).toMatch(/San Giovanni/);
    expect(h['2026-12-08']).toBe('Immaculate Conception'); expect(h['2026-12-26']).toBe('St Stephen\'s Day');
    expect(Object.keys(holidaysOf([2025]))).not.toContain('2025-10-04');
    expect(Object.keys(h)).toHaveLength(28);
  });
});

describe('the tuples', () => {
  it('flags every rule tow-away; one on odd or even dates or a Sunday runs on holidays (its sign has no working days symbol)', () => {
    const lists = {};
    // "2° martedì del mese ⚒ 13.30-18.30" and "⚒ 2° venerdì del mese 00.00-06.00": off on a holiday, by day or by night
    expect(tupleOf(ruleOf(PERUGINO), lists, '2026-12-15', '2027-12-31')).toEqual([2, '13:30', '18:30', 2, 0, FLAG.TOW]);
    expect(tupleOf(ruleOf(GIOBERTI), lists, '2026-12-15', '2027-12-31')).toEqual([5, 0, 6, 8, 0, FLAG.TOW]);
    // "1ª domenica del mese 00.00-06.00": no symbol, a Sunday is no working day
    expect(tupleOf(ruleOf({ ...GIOBERTI, settimana: 'prima settimana', giorno: 'domenica' }), lists, '2026-12-15', '2027-12-31')).toEqual([0, 0, 6, 1, 0, FLAG.TOW | FLAG.NOT_SUSPENDED]);
    expect(onHolidays(ruleOf(CAPPONI))).toBe(true); expect(onHolidays(ruleOf(PERUGINO))).toBe(false);
  });
  it('puts odd and even dates in a shared list', () => {
    const lists = {};
    expect(tupleOf(ruleOf(CAPPONI), lists, '2026-12-15', '2027-12-31')).toEqual([-1, 0, 6, 0, 0, 3, 'fri-odd']);
    expect(lists['fri-odd'].slice(0, 3)).toEqual(['2026-12-25', '2027-01-01', '2027-01-15']);
    expect(lists['fri-odd'].every((d) => new Date(d + 'T12:00:00Z').getUTCDay() === 5 && +d.slice(8) % 2 === 1)).toBe(true);
  });
  it('writes the fine the English way', () => expect(FINE).toBe('€42'));
});

describe('names', () => {
  it('writes streets as their signs do', () => {
    expect(streetName('VIA DEL PERUGINO')).toBe('Via del Perugino');
    expect(streetName("VIA NICCOLO' DA TOLENTINO")).toBe('Via Niccolò da Tolentino');
    expect(streetName("PIAZZA DELL'UNITA' ITALIANA")).toBe("Piazza dell'Unità Italiana");
    expect(streetName("VIA MASSIMO D'AZEGLIO")).toBe("Via Massimo d'Azeglio");
    expect(streetName("VIA FRA' GIOVANNI ANGELICO")).toBe("Via Fra' Giovanni Angelico");
    expect(streetName('VIA DE GUICCIARDINI')).toBe("Via de' Guicciardini");
    expect(streetName('VIA LORENZO IL MAGNIFICO')).toBe('Via Lorenzo il Magnifico');
    expect(streetName('BORGO LA CROCE')).toBe('Borgo la Croce');
    expect(streetName('VIA GIORGIO LA PIRA')).toBe('Via Giorgio La Pira');
    expect(streetName('VIA LEONE X')).toBe('Via Leone X');
    expect(streetName('VIALE F.LLI ROSSELLI')).toBe('Viale Fratelli Rosselli');
    expect(titleIt('VIA della TORRETTA')).toBe('Via della Torretta');
    expect(titleIt('VIA DELLA TORRE DEGLI AGLI')).toBe('Via della Torre degli Agli');
  });
  it('writes the rioni as people say them', () => {
    expect(hoodName('S. CROCE')).toBe('Santa Croce'); expect(hoodName('S. SPIRITO')).toBe('Santo Spirito');
    expect(hoodName('S. AMBROGIO')).toBe("Sant'Ambrogio"); expect(hoodName('S. FREDIANO')).toBe('San Frediano');
    expect(hoodName('SS. ANNUNZIATA')).toBe('Santissima Annunziata'); expect(hoodName('REBUBBLICA')).toBe('Repubblica');
    expect(hoodName('SETTIGNANO BIS')).toBe('Settignano'); expect(hoodName("L'AFFRICO")).toBe("L'Affrico");
  });
});
