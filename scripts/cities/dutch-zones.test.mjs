// Tests for the Rotterdam and Utrecht zone fill (scripts/cities/dutch-zones.mjs): a fare's price an hour and its first part, the paid
// areas' weeks from the national parking register (RDW), a parking surface stretch (Rijkswaterstaat's WKD) read and put on its block
// side, and a side's rule. Rows are real ones from RDW Open Data Parkeren (area managers 599 and 344) and the WKD, 18 December 2026.
import { describe, it, expect } from 'vitest';
import { fareOf, introWords, paidAreas, paidAtFor, introZone, wkdStretch, subLine, placeStretches, sideRules, stretchWeek, marketOf, MARKET_WHY } from './dutch-zones.mjs';
import { ST, SLOTS, frame, blocksOf } from './dutch-curbs.mjs';

const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;
const F = frame(51.92, 4.48);
// RDW TARIEFDEEL rows of area manager 599 in force on 1 January 2027
const part = (code, from, to, amount, step) => ({ farecalculationcode: code, startdurationfarepart: String(from), enddurationfarepart: String(to), amountfarepart: String(amount), stepsizefarepart: String(step), startdatefarepart: '20270101', enddatefarepart: '29991231' });
const FARES = [part('TAR01', 0, 999999, 1.22, 10), part('TAR04', 0, 999999, 0, 1), part('TAR05', 0, 30, 0.2, 30), part('TAR05', 30, 999999, 0.76, 15),
  part('TAR07', 0, 180, 0.38, 15), part('TAR07', 180, 999999, 0.76, 15),
  // the 2026 price, which ends on 1 January 2027
  { ...part('TAR01', 0, 999999, 1.2, 10), startdatefarepart: '20261101', enddatefarepart: '20270101' }];

describe('a fare\'s price an hour', () => {
  it('one rate from the first minute: €1.22 a 10 minutes is €7.32 an hour (Rotterdam\'s centre, 2027)', () => {
    expect(fareOf([FARES[0]])).toEqual({ rate: 7.32, intro: null });
    expect(fareOf([{ ...part('TAR01', 0, 999999, 0.13833333, 1) }])).toEqual({ rate: 8.3, intro: null });   // Utrecht's zone A1, by the minute
  });
  it('Stop & Shop: €0.20 the first half hour, then €3.04 an hour; Stop & Sport: €1.52 an hour the first 3 hours', () => {
    expect(fareOf(FARES.filter((f) => f.farecalculationcode === 'TAR05'))).toEqual({ rate: 3.04, intro: { mins: 30, amount: 0.2 } });
    expect(fareOf(FARES.filter((f) => f.farecalculationcode === 'TAR07'))).toEqual({ rate: 3.04, intro: { mins: 180, rate: 1.52 } });
    expect(introWords('Stop & Shop', { mins: 30, amount: 0.2 })).toEqual(['Stop & Shop: €0.20 the first half hour', 'Stop & Shop: € 0,20 het eerste half uur']);
    expect(introWords('Stop & Sport', { mins: 180, rate: 1.52 })).toEqual(['Stop & Sport: €1.52 an hour the first 3 hours', 'Stop & Sport: € 1,52 per uur de eerste 3 uur']);
  });
  it('a fare of more parts has no one price an hour', () => {
    expect(fareOf([part('X', 0, 32, 0.53, 8), part('X', 32, 60, 0.47, 7), part('X', 60, 999999, 0.53, 8)])).toBe(null);
  });
});

describe('the paid areas (RDW)', () => {
  const t = (reg, day, from, to, code) => ({ regulationid: reg, daytimeframe: day, starttimetimeframe: String(from), endtimetimeframe: String(to), claimrightpossible: 'J', farecalculationcode: code, maxdurationright: '0', startdatetimeframe: '20260101000000', enddatetimeframe: '29991231000000' });
  const rdw = {
    areas: [{ areaid: '10', regulationid: '599_REG27', usageid: 'BETAALDP', startdatearearegulation: '20180119000000', enddatearearegulation: '29991231235959' },
      { areaid: '204', regulationid: '599_REG46', usageid: 'BETAALDP', startdatearearegulation: '20240502000000', enddatearearegulation: '29991231235959' },
      { areaid: '0', regulationid: '599_DUMMY', usageid: 'BETAALDP', startdatearearegulation: '20140101000000', enddatearearegulation: '29991231235959' },
      { areaid: '10', regulationid: 'REG03A', usageid: 'BETAALDP', startdatearearegulation: '20140101000000', enddatearearegulation: '29991231235959' }],
    shapes: [{ areaid: '10', startdatearea: '2014-01-01T00:00:00.000', areageometryastext: 'POLYGON ((4.47 51.91, 4.49 51.91, 4.49 51.93, 4.47 51.93, 4.47 51.91))' },
      { areaid: '204', startdatearea: '2014-01-01T00:00:00.000', areageometryastext: 'POLYGON ((4.40 51.90, 4.42 51.90, 4.42 51.92, 4.40 51.92, 4.40 51.90))' },
      { areaid: '0', startdatearea: '2014-01-01T00:00:00.000', areageometryastext: 'POLYGON ((4.0 51.8, 4.7 51.8, 4.7 52.0, 4.0 52.0, 4.0 51.8))' }],
    regulations: [{ regulationid: '599_REG27', regulationdesc: 'ma-do 9-23, vr-za 9-1, zo 12-23 hoogtarief' }, { regulationid: '599_REG46', regulationdesc: 'ma-za 9-23, zo 12-23, laagtarief Stop en Shop, 1e half uur 0,20' },
      { regulationid: '599_DUMMY', regulationdesc: 'Dummy (gebied tbv geldigheidsrelaties handhaving)' }, { regulationid: 'REG03A', regulationdesc: 'Dagkaart' }],
    // Witte de Withstraat's area: Friday 9 AM to Saturday 1 AM; the day the register prices as free (FEEST GRAT) is the holidays' business
    hours: [t('599_REG27', 'VRIJDAG', 900, 2400, 'TAR01'), t('599_REG27', 'ZATERDAG', 0, 100, 'TAR01'), t('599_REG27', 'ZONDAG', 1200, 2300, 'TAR01'), t('599_REG27', 'FEEST GRAT', 0, 2400, 'TAR04'),
      t('599_REG46', 'ZATERDAG', 900, 2300, 'TAR05'), t('599_REG46', 'ZONDAG', 1200, 2300, 'TAR05'),
      { ...t('599_DUMMY', 'MAANDAG', 0, 2400, ''), farecalculationcode: undefined }, t('REG03A', 'MAANDAG', 900, 2100, 'TAR01')],
    fares: FARES,
  };
  const areas = paidAreas(rdw, '20270101'), by = Object.fromEntries(areas.map((a) => [a.id, a]));
  it('reads each area\'s week and price as of the day asked, a night into the next morning', () => {
    expect(Object.keys(by).sort()).toEqual(['10', '204']);   // the enforcement placeholder has no paid hour
    const a = by['10'];
    expect(a.week[at(5, 9)]).toBe(1);
    expect(a.week[at(6, 0, 45)]).toBe(1);
    expect(a.week[at(6, 1)]).toBe(0);
    expect(a.week[at(0, 12)]).toBe(1);
    expect(a.price[at(5, 10)]).toBeCloseTo(7.32);
    expect(paidAreas(rdw, '20261218').find((x) => x.id === '10').price[at(5, 10)]).toBeCloseTo(7.2);
  });
  it('leaves a day card out (a product, not hours), and names Stop & Shop\'s first half hour', () => {
    expect(by['10'].week[at(1, 10)]).toBe(0);
    expect(by['204'].intro).toEqual(['Stop & Shop: €0.20 the first half hour', 'Stop & Shop: € 0,20 het eerste half uur']);
    expect(by['204'].price[at(6, 10)]).toBeCloseTo(3.04);
    expect(by['10'].intro).toBe(null);
  });
  it('fails loudly on a window with no right to park, which it doesn\'t know how to draw', () => {
    expect(() => paidAreas({ ...rdw, hours: [{ ...rdw.hours[0], claimrightpossible: 'N' }] }, '20270101')).toThrow(/no right to park/);
  });
  it('finds a point\'s area, and the zone line all its paid areas share', () => {
    const paidAt = paidAtFor(areas);
    expect(paidAt([4.48, 51.92]).areas).toEqual(['10']);
    expect(paidAt([4.6, 51.95])).toBe(null);
    expect(introZone([paidAt([4.41, 51.91])])).toBe('Stop & Shop: €0.20 the first half hour');
    expect(introZone([paidAt([4.41, 51.91]), paidAt([4.48, 51.92])])).toBe('');
  });
});

describe('the parking surfaces along a street (WKD)', () => {
  // parkeervlakken.12777: the left side of NWB segment 601162059, from metre 0 to 24, 383 m² (Rotterdam, by the Hofplein)
  const f = { id: 'parkeervlakken.12777', geometry: { type: 'LineString', coordinates: [[4.48443552, 51.92448899], [4.48439912, 51.92450888], [4.48437397, 51.92453533], [4.48430265, 51.92456236], [4.48371022, 51.92464153], [4.48329919, 51.92472874], [4.48320808, 51.92474517]] },
    properties: { wvk_id: 601162059, van: '0', tot: '24', zijde: 'links', oppervlak: 383 } };
  it('reads a stretch: its segment, side, length and the part of the line it runs along', () => {
    const x = wkdStretch(f, F);
    expect(x).toMatchObject({ w: '601162059', side: 'L', len: 24, a: 383 });
    expect(F.lineLen(x.g)).toBeCloseTo(24, 0);
    expect(x.g[0]).toEqual([4.484436, 51.924489]);
  });
  it('takes the part of a line between two distances along it', () => {
    const line = [[4.48, 51.92], [4.481, 51.92]];   // about 68.7 m east
    const g = subLine(line, 10, 20, F);
    expect(F.lineLen(g)).toBeCloseTo(10, 1);
    expect(subLine(line, 100, 120, F)).toBe(null);
  });
  // a block of two segments, drawn west to east, and a stretch on the left (north) side of a segment drawn east to west
  const segs = [{ id: '1', name: 'Teststraat', coords: [[4.480, 51.92], [4.481, 51.92]], a: 'A', z: 'B', rank: 3 },
    { id: '2', name: 'Teststraat', coords: [[4.481, 51.92], [4.482, 51.92]], a: 'B', z: 'C', rank: 3 },
    { id: '3', name: 'Dwarsstraat', coords: [[4.482, 51.92], [4.482, 51.921]], a: 'C', z: 'D', rank: 3 }];
  const blocks = blocksOf(segs);
  for (const b of blocks) b.len = F.lineLen(b.coords);
  it('puts a stretch on its block side, turned where the block runs the other way', () => {
    const back = { id: 's1', side: 'L', len: 40, a: 80, g: [[4.4815, 51.92], [4.4809, 51.92]] };
    const { sides, out } = placeStretches([back], blocks, F);
    expect(out).toEqual({});
    const [[key, [x]]] = [...sides];
    expect(key).toBe('1|R');   // the left of a line drawn west is the south side: the right of the block drawn east
    expect(x.t1 - x.t0).toBeCloseTo(41, 0);
    expect(x.pt[1]).toBeLessThan(51.92);   // its paid area is looked up 5 m off the centreline, on its side
  });
  it('leaves out a car park reaching the street, and a stretch along no block', () => {
    const { out } = placeStretches([{ id: 'p', side: 'L', len: 4, a: 400, g: [[4.4805, 51.92], [4.48056, 51.92]] },
      { id: 'q', side: 'L', len: 20, a: 40, g: [[4.47, 51.93], [4.4703, 51.93]] }], blocks, F);
    expect(out).toEqual({ 'a car park reaching the street': 1, 'no block of the City\'s streets along it': 1 });
  });
});

describe('a side\'s rule', () => {
  const week = new Uint8Array(SLOTS);
  for (const d of [1, 2, 3, 4, 5, 6]) for (let h = 9; h < 23; h++) for (let q = 0; q < 4; q++) week[at(d, h) + q] = 1;
  for (let h = 12; h < 23; h++) for (let q = 0; q < 4; q++) week[at(0, h) + q] = 1;
  const price = new Float32Array(SLOTS).fill(3.04), max = new Int16Array(SLOTS);
  const area = { week, price, max, areas: ['204'], rates: [3.04], fares: ['TAR05'], multi: false, intro: ['Stop & Shop: €0.20 the first half hour', 'x'] };
  const block = { id: '7', name: 'Teststraat', len: 100 };
  const stretch = (t0, t1, inside = true) => ({ t0, t1, len: t1 - t0, pt: inside ? 'in' : 'out' });
  const paidAt = (pt) => (pt === 'in' ? area : null);
  it('a stretch is paid in its area\'s hours, free outside them, unknown outside every area', () => {
    expect(stretchWeek(area)[at(2, 10)]).toBe(ST.PAID);
    expect(stretchWeek(area)[at(2, 8)]).toBe(ST.FREE);
    expect(stretchWeek(null)[at(2, 10)]).toBe(ST.UNKNOWN);
  });
  it('a side with parking along most of it takes its area\'s hours, its Sunday hours on the days priced as a Sunday, and its price', () => {
    const r = sideRules(new Map([['7|L', [stretch(10, 50), stretch(52, 88)]]]), [block], paidAt, { zoneOf: introZone, sundays: ['2026-12-26'], sundaysName: 'sundays' });
    const s = r.kept.get('7').sides.L;
    expect(s.kind).toBe('paid');
    expect(s.rules).toContainEqual([1, 9, 23, 31, 0, 128, 0, 'p1']);
    expect(s.rules).toContainEqual([0, 12, 23, 31, 0, 128, 0, 'p1']);
    expect(s.rules).toContainEqual([-1, 12, 23, 0, 0, 129, 'sundays', 'p1']);
    expect(r.prices).toEqual({ p1: { rate: '€3.04', zone: 'Stop & Shop: €0.20 the first half hour' } });
  });
  it('paid hours that charge on holidays too carry flag 1 (Utrecht)', () => {
    const r = sideRules(new Map([['7|L', [stretch(10, 90)]]]), [block], paidAt, { runOnHolidays: true });
    expect(r.kept.get('7').sides.L.rules.every((x) => x[5] === 129)).toBe(true);
  });
  it('leaves out a side with little parking along it, one outside every paid area, and one mostly outside', () => {
    const r = sideRules(new Map([['7|L', [stretch(10, 30)]], ['7|R', [stretch(10, 90, false)]]]), [block], paidAt);
    expect(r.skipped.map((x) => x.why)).toEqual(['parking along under 40% of its kerb', 'outside every paid area']);
    const m = sideRules(new Map([['7|L', [stretch(10, 30), stretch(30, 90, false)]]]), [block], paidAt);
    expect(m.skipped.map((x) => x.why)).toEqual(['half of it or more outside every paid area']);
  });
  // a weekly market's stretch (Breedstraat's sign in Utrecht: no parking Friday 7 PM to Saturday 4 PM, towing, hours the register
  // prices as paid): a side that would be drawn there is left out, named after its market; one left out anyway keeps its own reason
  it('leaves out a side on a weekly market\'s stretch, and says which market', () => {
    const market = { name: 'Lapjesmarkt', when: 'Saturday 8:00-13:00', streets: ['Teststraat'], at: [4.4805, 51.92], within: 150 };
    const r = sideRules(new Map([['7|L', [stretch(10, 90)]], ['7|R', [stretch(10, 30)]]]), [block], paidAt, { marketOf: () => market });
    expect(r.kept.size).toBe(0);
    expect(r.skipped).toEqual([{ c: '7', side: 'L', s: 'Teststraat', why: MARKET_WHY, cover: 100, market: 'Lapjesmarkt' },
      { c: '7', side: 'R', s: 'Teststraat', why: 'parking along under 40% of its kerb', cover: 25 }]);
    expect(sideRules(new Map([['7|L', [stretch(10, 90)]]]), [block], paidAt, { marketOf: () => null }).kept.size).toBe(1);
  });
});

describe('a weekly market\'s stretch', () => {
  const markets = [{ name: 'Lapjesmarkt', when: 'Saturday 8:00-13:00', streets: ['Breedstraat'], at: [4.4805, 51.9201], within: 150 }];
  const on = marketOf(markets, F);
  it('is a block named after the market\'s street or square, within its radius of the market', () => {
    expect(on({ name: 'Breedstraat', coords: [[4.48, 51.92], [4.481, 51.92]] })).toBe(markets[0]);
    expect(on({ name: 'Breedstraat', coords: [[4.485, 51.923], [4.486, 51.923]] })).toBe(null);   // 450 m away: another stretch of the street
    expect(on({ name: 'Dwarsstraat', coords: [[4.48, 51.92], [4.481, 51.92]] })).toBe(null);
  });
  it('is also a kerb of the market\'s square that bears another street\'s name, on that side only', () => {
    const square = { ...markets[0], kerbs: ['n12 R'] }, side = marketOf([square], F), b = { id: '12', name: 'Dwarsstraat', coords: [[4.485, 51.923], [4.486, 51.923]] };
    expect(side(b, 'R')).toBe(square);
    expect(side(b, 'L')).toBe(null);
    expect(side({ ...b, id: '13' }, 'R')).toBe(null);
  });
});
