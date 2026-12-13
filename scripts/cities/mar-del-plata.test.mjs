// Tests for the Mar del Plata build (scripts/cities/mar-del-plata.mjs): the rules, the seasons, the ordinance check, the
// tickets as the Municipio publishes them, and how the page's own code (lib/city.js) reads a paid side.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { PAID_RULES, NEVER_RULES, DAYTIME_RULES, FLAG, MONTHS, kindOf, seasonDates, BANS, checkBanText, amendmentsOf, AMENDMENTS,
  holidaysMdp, paidTicket, trafficTicket, csvLine, parsePlace, makeStreetFinder, sameStreet, displayName, inSummer } from './mar-del-plata.mjs';

beforeAll(async () => { await import('../../lib/sweep-core.js'); await import('../../lib/city.js'); });
afterEach(() => { vi.useRealTimers(); });

describe('rules', () => {
  it('a side banned all day is the never kind: seven all-day rules flagged 1|2|32', () => {
    expect(NEVER_RULES.map((r) => r[0])).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(NEVER_RULES.every((r) => r[1] === 0 && r[2] === 24 && r[5] === (FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING))).toBe(true);
    expect(kindOf(NEVER_RULES)).toBe('never');
  });
  it('the 7 to 24 ban runs every day, holidays too, and claims no tow', () => {
    expect(DAYTIME_RULES.every((r) => r[1] === 7 && r[2] === 24 && r[5] === (FLAG.NOT_SUSPENDED | FLAG.NO_PARKING))).toBe(true);
    expect(kindOf(DAYTIME_RULES)).toBe('daytime');
  });
  it('paid parking: Monday to Saturday, 8 to 20 April to November, 8 to 23 January and February, the half months by date', () => {
    expect(PAID_RULES.every((r) => r[5] === FLAG.PAID)).toBe(true);
    expect(kindOf(PAID_RULES)).toBe('paid');
    expect(PAID_RULES.filter((r) => r[4] === MONTHS.WINTER).map((r) => [r[0], r[1], r[2]])).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 8, 20]));
    expect(PAID_RULES.filter((r) => r[4] === MONTHS.SUMMER).map((r) => [r[0], r[1], r[2]])).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 8, 23]));
    expect(MONTHS.WINTER).toBe(2040);   // April to November, as docs/multi-city/city-build.md says
    expect(PAID_RULES.filter((r) => r[0] === -1).map((r) => [r[2], r[6]])).toEqual([[23, 'verano'], [20, 'invierno']]);
  });
  it('splits March and December on the 15th/16th, Monday to Saturday', () => {
    const { verano, invierno } = seasonDates([2026, 2027]);
    expect(verano).toContain('2026-12-16');
    expect(invierno).toContain('2026-12-15');
    expect(verano).toContain('2027-03-15');
    expect(invierno).toContain('2027-03-16');
    expect([...verano, ...invierno]).not.toContain('2026-12-20');   // a Sunday
    expect(verano.every((d) => inSummer(d)) && invierno.every((d) => !inSummer(d))).toBe(true);
  });
});

describe('the no parking list (Ord. 21.260)', () => {
  // three lines as the Concejo's updated text prints them, with its line breaks
  const pdf = `(Con las modificaciones introducidas por las ordenanzas 21631 , 21765, 22471, 22827, 23688,
24002, 24376, 24940, 25814, 25909, 26090, 26287, 26417,26367, 26700, 26770, 26803 y 26943)
- BUENOS AIRES, desde San Martín hasta la Avda. Colón.
- SALTA, desde 25 de Mayo hasta Avenida Pedro Luro.
- ALEM entre O´Higgins y Avenida Juan B. Justo, en sentido norte a
sur.`;
  const pick = (re) => BANS.filter((b) => re.test(b.text));
  it('finds each entry\'s words whatever the line breaks, and reports the ones that are gone', () => {
    expect(checkBanText(pdf, pick(/^(BUENOS AIRES, desde|SALTA|ALEM entre O)/))).toEqual([]);
    expect(checkBanText(pdf, pick(/^LA RIOJA entre 25/))).toHaveLength(1);
  });
  it('reads the amendments the text lists, so a new one stops the build', () => {
    expect(amendmentsOf(pdf)).toBe(AMENDMENTS);
    expect(amendmentsOf(pdf.replace('y 26943)', ', 26943 y 27001)'))).not.toBe(AMENDMENTS);
  });
  it('every drawn entry names a street, a side and the hours; every skipped one says why', () => {
    for (const b of BANS) {
      if (b.skip) { expect(b.skip.length, b.text).toBeGreaterThan(10); continue; }
      expect(b.street, b.text).toMatch(/^[A-Z0-9Ñ .']+$/);
      expect(['both', 'left', 'right', 'odd', 'even']).toContain(b.side);
      expect(['daytime', 'never']).toContain(b.hours);
      expect(b.all || (b.from && b.to), b.text).toBeTruthy();
    }
    // San Juan between Luro and 9 de Julio is listed twice, once per side: the build reads both, so both sides are banned
    expect(new Set(BANS.map((b) => b.text + b.side)).size).toBe(BANS.length);
  });
});

describe('holidays', () => {
  const item = (startDate, value, name) => ({ item: { startDate, name, additionalProperty: { value } } });
  const base = Array.from({ length: 20 }, (_, i) => item(`2026-0${1 + (i % 9)}-1${i % 10}`, 'inamovible', 'Feriado ' + i));
  it('keeps the Province of Buenos Aires\'s holidays and not the City of Buenos Aires\'s', () => {
    const h = holidaysMdp({ mainEntity: { itemListElement: [...base,
      item('2026-11-10', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Córdoba y Ciudad Autónoma de Buenos Aires'),
      item('2026-11-11', 'especial', 'Visita de Su Santidad el Papa León XIV feriado en Provincia de Buenos Aires'),
      item('2026-12-07', 'turistico', 'Día no laborable con fines turísticos')] } });
    expect(h['2026-11-11']).toBe('Visita de Su Santidad el Papa León XIV');
    expect(h['2026-11-10']).toBeUndefined();
    expect(h['2026-12-07']).toBeUndefined();   // tourist days stay paid days (unverified)
  });
});

describe('tickets, as the Municipio publishes them', () => {
  it('reads paid parking tickets: 2014 to 2017 with a time, 2015 without, 2018 on a 12 hour clock', () => {
    expect(paidTicket(csvLine('JUJUY 1900,07/01/2014 9:02,Pago anticipado'), 2014)).toEqual({ place: 'JUJUY 1900', date: '2014-01-07', hour: 9 + 2 / 60 });
    expect(paidTicket(csvLine('MITRE BARTOLOME 1700,05/01/2015,Pago anticipado'), 2015)).toEqual({ place: 'MITRE BARTOLOME 1700', date: '2015-01-05', hour: null });
    expect(paidTicket(csvLine('02/01/2018,07:38:00 p.m.,ENTRE RIOS 1700,"$ 375,00",Vencida'), 2018)).toEqual({ place: 'ENTRE RIOS 1700', date: '2018-01-02', hour: 19 + 38 / 60 });
    expect(paidTicket(csvLine('03/01/2018,12:05:00 p.m.,SALTA 1800,"$ 375,00",Pagada'), 2018).hour).toBeCloseTo(12 + 5 / 60);
  });
  it('reads traffic tickets: the hour is HMM as a number', () => {
    expect(trafficTicket(csvLine('Tránsito,01/01/2018,1230,PASEO JESUS DE GALINDEZ,ALCOHOLEMIA PUNITIVA,FIAT RURAL,5,Con Secuestro Preventivo')))
      .toMatchObject({ date: '2018-01-01', hour: 12.5, place: 'PASEO JESUS DE GALINDEZ' });
    expect(trafficTicket(csvLine('Transito;1/1/2021;300;P RAMOS Y MORENO;ALCOHOLEMIA PUNITIVA;RENAULT;1;3', ';')))
      .toMatchObject({ date: '2021-01-01', hour: 3, place: 'P RAMOS Y MORENO', what: 'ALCOHOLEMIA PUNITIVA' });
  });
  it('splits a place into a block or a corner', () => {
    expect(parsePlace('SAN JUAN Y 9 DE JULIO')).toEqual({ a: 'SAN JUAN', b: '9 DE JULIO' });
    expect(parsePlace('BS AS 1900')).toEqual({ street: 'BS AS', number: 1900 });
    expect(parsePlace('PASEO V OCAMPO')).toBeNull();
  });
  it('finds the Callejero street for the ways tickets write it, a garbled Ñ included', () => {
    const find = makeStreetFinder(['ESPAÑA', 'AVENIDA COLON', 'MITRE BARTOLOME', 'BUENOS AIRES', 'JULIO MUÑOZ', 'SANTIAGO DEL ESTERO']);
    expect(find('ESPAÃ\u0083Â\u0091A')).toBe('ESPAÑA');                 // the 2018 file's bytes, read as latin1
    expect(find('JULIO MUÃ¯Â¿Â½OZ')).toBe('JULIO MUÑOZ');
    expect(find('COLON')).toBe('AVENIDA COLON');
    expect(find('AV. COLON')).toBe('AVENIDA COLON');
    expect(find('BS AS')).toBe('BUENOS AIRES');
    expect(find('STGO DEL ESTERO')).toBe('SANTIAGO DEL ESTERO');
    expect(find('MITRE BARTOLOME')).toBe('MITRE BARTOLOME');
    expect(find('NOWHERE')).toBe('');
  });
});

describe('names', () => {
  it('OpenStreetMap and the Callejero name the same street', () => {
    expect(sameStreet('Avenida Pedro Luro', 'AVENIDA PEDRO LURO')).toBe(true);
    expect(sameStreet('Diagonal Juan B. Alberdi Norte', 'JUAN BAUTISTA ALBERDI')).toBe(true);
    expect(sameStreet('Alvarado', 'ALVARADO RUDECINDO')).toBe(true);
    expect(sameStreet('9 de Julio', '9 DE JULIO')).toBe(true);
    expect(sameStreet('14 de Julio', '9 DE JULIO')).toBe(false);
    expect(sameStreet('Salta', 'SAN LUIS')).toBe(false);
  });
  it.each([['MITRE BARTOLOME', 'Mitre'], ['AVENIDA COLON', 'Av. Colón'], ['SANTIAGO DEL ESTERO', 'Santiago del Estero'],
    ['AVENIDA JUAN B. JUSTO DOCTOR', 'Av. Juan B. Justo'], ['25 DE MAYO', '25 de Mayo'], ['JUAN BAUTISTA ALBERDI', 'Diagonal Alberdi']])('%s → %s', (raw, want) => {
    expect(displayName(raw)).toBe(want);
  });
});

describe('the page reads a paid side (lib/city.js)', () => {
  const cfg = { id: 'mar-del-plata', tz: 'America/Argentina/Buenos_Aires', center: [-38, -57.55], zoom: 15, bounds: [[-38.04, -57.59], [-37.96, -57.53]],
    holidays: { '2026-12-25': 'Navidad' }, holidayRule: 'all', kinds: true };
  const lists = seasonDates([2026, 2027, 2028]);
  const expandRules = (rules) => rules.map((r) => (typeof r[6] === 'string' ? [...r.slice(0, 6), lists[r[6]]] : r));
  const block = { c: '5086', s: 'Belgrano', l: 'Córdoba - San Luis', n: [2600, 2699], o: 'L', g: [[-57.551, -38.0], [-57.552, -37.999]],
    d: [['L', 'Odd side', expandRules(PAID_RULES)], ['R', 'Even side', DAYTIME_RULES]] };
  // the next paid window from a moment, in local hours: [day of month, from, to]
  const next = (utc) => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(utc));
    const city = globalThis.makeCity(cfg), [paid] = city.rowsOf(block);
    expect(paid.kind).toBe('paid');
    const n = paid.kindRules.map((r) => city.core.nextSweep(r)).filter(Boolean).sort((a, b) => a.start - b.start)[0];
    return [n.da, n.fromH, n.toH];
  };
  it('in the last winter days of December, paid until 8 PM', () => expect(next(Date.UTC(2026, 11, 14, 22))).toEqual([14, 8, 20]));   // Mon 14 Dec, 19:00
  it('from 16 December, until 11 PM', () => expect(next(Date.UTC(2026, 11, 17, 0))).toEqual([16, 8, 23]));                          // Wed 16 Dec, 21:00
  it('in January, until 11 PM (the months rule)', () => expect(next(Date.UTC(2027, 0, 5, 0))).toEqual([4, 8, 23]));                    // Mon 4 Jan, 21:00
  it('after 8 PM on 16 March, free until the next morning', () => expect(next(Date.UTC(2027, 2, 17, 0))).toEqual([17, 8, 20]));      // Tue 16 Mar, 21:00
  it('free on Christmas, paid again on Saturday', () => expect(next(Date.UTC(2026, 11, 25, 13))).toEqual([26, 8, 23]));               // Fri 25 Dec, 10:00
  it('free on Sundays', () => expect(next(Date.UTC(2027, 4, 2, 15))).toEqual([3, 8, 20]));                                            // Sun 2 May, 12:00
  it('a 7 to 24 ban runs on holidays too', () => {
    expect(globalThis.makeCity(cfg).suspended({ fromhour: '7', flags: DAYTIME_RULES[0][5] }, '2026-12-25')).toBe(false);
  });
});
