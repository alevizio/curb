// Tests for the Amsterdam build (scripts/cities/amsterdam.mjs): what a bay is for a car without a permit, hour by hour, the paid
// areas' hours from the national parking register (RDW), and the road file's segments. Rows are real ones from the City's
// Parkeervakken API and RDW's Open Data Parkeren (14 and 15 December 2026).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { bayWeek, signUse, regimeWindows, paidAreas, paidAt, hourly, wkt, nwbSegments } from './amsterdam.mjs';
import { ST, SLOTS } from './dutch-curbs.mjs';

const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;
const paidWeek = (() => { const w = new Uint8Array(SLOTS); for (const d of [1, 2, 3, 4, 5, 6]) for (let h = 9; h < 24; h++) for (let q = 0; q < 4; q++) w[at(d, h) + q] = 1; return w; })();
// Terpstraat 113598485550: a loading bay Monday to Friday 8 to 9 and 13 to 14:30
const terp = { soort: 'MULDER', eType: 'E7', regimes: [
  { soort: 'MULDER', eType: 'E7', bord: 'Laden & Lossen', beginTijd: '08:00:00', eindTijd: '09:00:00', dagen: ['ma', 'di', 'wo', 'do', 'vr'], typeUitzondering: 'Venstertijden' },
  { soort: 'MULDER', eType: 'E7', bord: 'Laden & Lossen', beginTijd: '13:00:00', eindTijd: '14:30:00', dagen: ['ma', 'di', 'wo', 'do', 'vr'], typeUitzondering: 'Venstertijden' }] };

describe('a bay for a car without a permit', () => {
  it('a paid bay is paid in its area\'s hours and free outside them', () => {
    const w = bayWeek({ soort: 'FISCAAL', regimes: [] }, paidWeek);
    expect(w.slots[at(2, 10)]).toBe(ST.PAID);
    expect(w.slots[at(2, 8)]).toBe(ST.FREE);
    expect(w.slots[at(0, 13)]).toBe(ST.FREE);
  });
  it('a loading bay is no parking in its windows and its area\'s ordinary bay outside them', () => {
    const w = bayWeek(terp, paidWeek);
    expect(w.slots[at(1, 8, 30)]).toBe(ST.NO);
    expect(w.slots[at(1, 14)]).toBe(ST.NO);
    expect(w.slots[at(1, 14, 30)]).toBe(ST.PAID);
    expect(w.slots[at(6, 8, 30)]).toBe(ST.FREE);
  });
  it('a free bay is free; a car sharing bay never a visitor\'s; a stakeholders\' bay (E9) permit holders only', () => {
    expect(bayWeek({ soort: 'NIET FISCAAL', regimes: [] }, paidWeek).slots.every((s) => s === ST.FREE)).toBe(true);
    expect(signUse({ eType: 'E9', bord: 'Autodate' })).toBe('no');
    expect(signUse({ eType: 'E9', bord: 'Belanghebbenden' })).toBe('permit');
    expect(signUse({ eType: 'E10', bord: 'Venstertijden' })).toBe('limited');
    expect(signUse({ eType: 'E6b', bord: '' })).toBe('no');
    const e9 = bayWeek({ soort: 'MULDER', eType: 'E9', regimes: [{ eType: 'E9', bord: 'Belanghebbenden', dagen: ['ma', 'di', 'wo', 'do', 'vr', 'za'], beginTijd: '09:00:00', eindTijd: '18:30:00' }] }, paidWeek);
    expect(e9.slots[at(3, 12)]).toBe(ST.PERMIT);
    expect(e9.slots[at(3, 19)]).toBe(ST.PAID);
  });
  it('reads a sign with no days as every day and no hours as all day', () => {
    expect(regimeWindows({ dagen: [], beginTijd: null, eindTijd: null })).toEqual([{ days: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 1440 }]);
    expect(regimeWindows({ dagen: ['di'], beginTijd: '06:00:00', eindTijd: '20:00:00' })).toEqual([{ days: [2], from: 360, to: 1200 }]);
  });
});

describe('the paid areas (RDW)', () => {
  const today = '20261215';
  const shape = 'POLYGON ((4.88 52.36, 4.90 52.36, 4.90 52.38, 4.88 52.38, 4.88 52.36))';
  const rdw = {
    areas: [{ areaid: 'T12A', regulationid: 'BP12A', usageid: 'BETAALDP', startdatearearegulation: '20220605000000', enddatearearegulation: '29991231235959' },
      { areaid: 'T12A', regulationid: 'BP12_D0919', usageid: 'BETAALDP', startdatearearegulation: '20220605000000', enddatearearegulation: '29991231235959' }],
    shapes: [{ areaid: 'T12A', startdatearea: '2022-06-05T00:00:00.000', areageometryastext: shape }],
    // "Basistarief TC2 ma-za 09-24 zo 12-24", and a day ticket valid on Sundays too (a product, not hours of its own)
    hours: [...['MAANDAG', 'DINSDAG', 'WOENSDAG', 'DONDERDAG', 'VRIJDAG', 'ZATERDAG'].map((d) => ({ regulationid: 'BP12A', daytimeframe: d, starttimetimeframe: '900', endtimetimeframe: '2400', claimrightpossible: 'J', farecalculationcode: 'TC2', startdatetimeframe: '20220605000000', enddatetimeframe: '29991231235959' })),
      { regulationid: 'BP12A', daytimeframe: 'ZONDAG', starttimetimeframe: '1200', endtimetimeframe: '2400', claimrightpossible: 'J', farecalculationcode: 'TC2', startdatetimeframe: '20220605000000', enddatetimeframe: '29991231235959' },
      { regulationid: 'BP12A', daytimeframe: 'VRIJPARK', starttimetimeframe: '0', endtimetimeframe: '2400', claimrightpossible: 'N', startdatetimeframe: '20220605000000', enddatetimeframe: '29991231235959' },
      { regulationid: 'BP12_D0919', daytimeframe: 'ZONDAG', starttimetimeframe: '900', endtimetimeframe: '1900', claimrightpossible: 'J', farecalculationcode: 'TC2_D0919', startdatetimeframe: '20220605000000', enddatetimeframe: '29991231235959' }],
    fares: [{ farecalculationcode: 'TC2', startdatefarepart: '20260101', enddatefarepart: '29991231', startdurationfarepart: '0', amountfarepart: '0.11633333', stepsizefarepart: '1' },
      { farecalculationcode: 'TC2_D0919', startdatefarepart: '20260101', enddatefarepart: '29991231', startdurationfarepart: '0', amountfarepart: '41.9', stepsizefarepart: '600' }],
  };
  it('takes an area\'s hours from its base regulation, not its day tickets, and its price an hour', () => {
    const [a] = paidAreas(rdw, today);
    expect(a.id).toBe('T12A');
    expect(a.week[at(1, 9)]).toBe(1);
    expect(a.week[at(1, 8, 45)]).toBe(0);
    expect(a.week[at(0, 11)]).toBe(0);
    expect(a.week[at(0, 12)]).toBe(1);
    expect([...a.rates]).toEqual([6.98]);
    expect(paidAt([4.89, 52.37], [a]).rates).toEqual([6.98]);
    expect(paidAt([4.95, 52.37], [a])).toBe(null);
  });
  it('reads a rush hour clearway (no right to claim) as no parking', () => {
    const r = { ...rdw, hours: [...rdw.hours, { regulationid: 'BP12A', daytimeframe: 'MAANDAG', starttimetimeframe: '1600', endtimetimeframe: '1900', claimrightpossible: 'N', startdatetimeframe: '20220605000000', enddatetimeframe: '29991231235959' }] };
    expect(paidAreas(r, today)[0].week[at(1, 17)]).toBe(2);
  });
  it('prices an hour from the fare\'s first part, a free code at 0', () => {
    expect(hourly([{ startdurationfarepart: '0', amountfarepart: '0.13416667', stepsizefarepart: '1' }])).toBe(8.05);
    expect(hourly([{ startdurationfarepart: '0', amountfarepart: '0', stepsizefarepart: '1' }])).toBe(0);
  });
  it('reads WKT polygons and multipolygons', () => {
    expect(wkt('POLYGON ((1 2, 3 4, 5 6, 1 2))')).toEqual({ type: 'Polygon', coordinates: [[[1, 2], [3, 4], [5, 6], [1, 2]]] });
    expect(wkt('MULTIPOLYGON (((1 2, 3 4, 1 2)), ((5 6, 7 8, 5 6)))').coordinates.length).toBe(2);
  });
});

describe('the built prices', () => {
  // The register, which the parking apps charge by, starts 2027's prices on Monday 11 January (the ordinance says the 1st, as in 2026,
  // when the register's began on 12 January): the centre's €8.05 an hour becomes €8.34. From that day this fails until the data has them
  it('are the register\'s of 2027 from 11 January 2027', () => {
    const { paid } = JSON.parse(fs.readFileSync(new URL('../../data/amsterdam/segments.json', import.meta.url), 'utf8'));
    const due = Date.now() >= Date.parse('2027-01-11T00:00:00+01:00');
    expect(!due || Object.values(paid).some((p) => p.rate === '€8.34'), 'rebuild Amsterdam for its 2027 prices (--refresh)').toBe(true);
  });
});

describe('the national road file (NWB)', () => {
  it('keeps a municipality\'s named carriageways with their house numbers, never cycle paths', () => {
    const row = (bst, name = 'Prinsengracht') => ({ p: { wvkId: 600123456.0, gmeNaam: 'Amsterdam', sttNaam: name, bstCode: bst, jteIdBeg: 1.0, jteIdEnd: 2.0,
      hnrstrlnks: 'O', eHnrLnks: 1, lHnrLnks: 41, hnrstrrhts: 'E', eHnrRhts: 2, lHnrRhts: 40 }, g: { type: 'MultiLineString', coordinates: [[[4.88, 52.36], [4.881, 52.361]]] } });
    const [s] = nwbSegments([row('RB'), row('FP')], 'Amsterdam');
    expect(nwbSegments([row('FP')], 'Amsterdam')).toEqual([]);
    expect(s.id).toBe('600123456');
    expect(s.nums.L).toEqual({ lo: 1, hi: 41, parity: 'O' });
    expect(s.a).toBe('1');
  });
});
