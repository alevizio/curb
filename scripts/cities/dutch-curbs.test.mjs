// Tests for what the Dutch-language builds share (scripts/cities/dutch-curbs.mjs): a side's rule from its bays, the CURB rules
// from a week (with Amsterdam's holidays priced as a Sunday), road segments into blocks, a bay on its block side, the
// Netherlands' and Belgium's public holidays, and the Dutch hour words.
import { describe, it, expect } from 'vitest';
import { ST, FLAG, SLOTS, frame, sideWeek, rulesOf, weekOf, blocksOf, placeBays, covered, holidaysNL, holidaysBE, easter, normName, inPolygon,
  paidEntry, pricedRules, priceTable, limitRules, limitAt, asOfArg } from './dutch-curbs.mjs';

const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;   // a quarter hour of the week
const MON_SAT = [1, 2, 3, 4, 5, 6];

describe('the day a build is for', () => {
  it('is --as-of\'s, today without it, and never a date it can\'t read', () => {
    expect(asOfArg(['node', 'x.mjs', '--refresh', '--as-of', '2027-01-01'])).toBe('2027-01-01');
    expect(asOfArg(['node', 'x.mjs'])).toBe(new Date().toISOString().slice(0, 10));
    expect(() => asOfArg(['node', 'x.mjs', '--as-of', '1 January'])).toThrow(/YYYY-MM-DD/);
  });
});

describe('a side\'s rule from its bays', () => {
  const paid = weekOf(ST.FREE, [{ days: MON_SAT, from: 540, to: 1440 }, { days: [0], from: 720, to: 1440 }], ST.PAID);
  it('is paid where most of its kerb is paid, free outside the hours', () => {
    const r = sideWeek([{ len: 30, slots: paid }, { len: 5, slots: weekOf(ST.NO) }]);
    expect(r.kind).toBe('paid');
    expect(r.week[at(1, 10)]).toBe(ST.PAID);
    expect(r.week[at(1, 8)]).toBe(ST.FREE);
    expect(r.week[at(0, 11)]).toBe(ST.FREE);
    expect(r.week[at(0, 13)]).toBe(ST.PAID);
  });
  it('is restricted where most of its kerb is (permit holders over loading when they are more)', () => {
    const permit = weekOf(ST.FREE, [{ days: MON_SAT, from: 540, to: 1110 }], ST.PERMIT);
    const r = sideWeek([{ len: 20, slots: permit }, { len: 6, slots: weekOf(ST.FREE) }]);
    expect(r.kind).toBe('timed');
    expect(r.week[at(2, 12)]).toBe(ST.PERMIT);
    expect(rulesOf(r)).toEqual([1, 2, 3, 4, 5, 6].map((d) => [d, 9, '18:30', 31, 0, FLAG.NO_PARKING | FLAG.PERMIT | FLAG.NOT_SUSPENDED]));
  });
  it('is never when restricted at every hour, and leaves out a side paid at some hours and restricted at others', () => {
    expect(sideWeek([{ len: 10, slots: weekOf(ST.NO) }]).kind).toBe('never');
    const market = weekOf(ST.FREE, [{ days: MON_SAT, from: 540, to: 1440 }], ST.PAID);
    for (const i of weekOf(0, [{ days: [1], from: 420, to: 1020 }], 1).map((v, k) => (v ? k : -1)).filter((k) => k >= 0)) market[i] = ST.NO;
    expect(sideWeek([{ len: 10, slots: market }])).toEqual({ skip: 'paid and restricted' });
    expect(sideWeek([{ len: 10, slots: weekOf(ST.LIMITED) }])).toEqual({ skip: 'a time limit (parking disc)' });
  });
});

describe('a time limited side (sideWeek\'s `limited`: Copenhagen\'s 3 hour zones, Brussels\'s blue zones)', () => {
  const MON_FRI = [1, 2, 3, 4, 5];
  const zone = (from, to, mins) => { const slots = weekOf(ST.FREE, [{ days: MON_FRI, from, to }], ST.LIMITED), lim = new Int16Array(SLOTS);
    slots.forEach((s, i) => { if (s === ST.LIMITED) lim[i] = mins; }); return { slots, lim }; };
  it('is its own kind where most of its open kerb is time limited in its hours, free outside them', () => {
    const r = sideWeek([{ len: 30, ...zone(480, 1320, 180) }, { len: 10, slots: weekOf(ST.FREE) }], { limited: true });
    expect(r.kind).toBe('limit');
    expect([r.week[at(1, 12)], r.week[at(1, 23)], r.week[at(6, 12)]]).toEqual([ST.LIMITED, ST.FREE, ST.FREE]);
    // without `limited`, as every build before it: left out
    expect(sideWeek([{ len: 30, ...zone(480, 1320, 180) }])).toEqual({ skip: 'a time limit (parking disc)' });
  });
  it('is left out where it is time limited at some hours and paid or restricted at others', () => {
    const paid = weekOf(ST.FREE, [{ days: [6], from: 540, to: 1080 }], ST.PAID);
    expect(sideWeek([{ len: 10, ...zone(480, 1320, 180) }, { len: 10, slots: paid }], { limited: true })).toEqual({ skip: 'a time limit beside paid or restricted hours' });
  });
  it('has its hours flagged 512, cut where the longest stay changes, each naming its entry (the stay, the disc, the zone)', () => {
    const one = zone(540, 1080, 60), three = zone(480, 1320, 180);   // "1 time 9-18, 3 timer 8-22": the shorter in the day
    for (let i = 0; i < SLOTS; i++) if (one.slots[i] === ST.LIMITED) three.lim[i] = 60;
    const bays = [{ len: 20, ...three }], r = sideWeek(bays, { limited: true }), table = priceTable();
    const rules = limitRules(r.week, (i) => limitAt(bays, i), (max) => ({ max, disc: true, zone: 'Zone X' }), table);
    expect(rules.filter((x) => x[0] === 1).map((x) => [x[1], x[2], x[5], table.paid[x[7]].max])).toEqual([[8, 9, 512, 180], [9, 18, 512, 60], [18, 22, 512, 180]]);
    expect(rules).toHaveLength(15);
    expect(Object.values(table.paid)).toEqual([{ max: 180, disc: true, zone: 'Zone X' }, { max: 60, disc: true, zone: 'Zone X' }]);
    // where the limit holds on holidays too (a zone that holds on Sundays)
    expect(limitRules(r.week, () => 180, (max) => ({ max }), priceTable(), FLAG.NOT_SUSPENDED)[0][5]).toBe(513);
  });
  it('takes the stay most of the limited kerb has, the shorter on a tie, none where most has none', () => {
    const a = zone(480, 1320, 180), b = zone(480, 1320, 60), c = { slots: zone(480, 1320, 0).slots, lim: new Int16Array(SLOTS) };
    expect(limitAt([{ len: 30, ...a }, { len: 10, ...b }], at(1, 12))).toBe(180);
    expect(limitAt([{ len: 10, ...a }, { len: 10, ...b }], at(1, 12))).toBe(60);
    expect(limitAt([{ len: 10, ...a }, { len: 30, ...c }], at(1, 12))).toBe(0);
  });
});

describe('CURB rules from a week', () => {
  it('gives a paid side its Sunday hours on the holidays priced as a Sunday, as listed rules that run on holidays (129)', () => {
    const week = weekOf(ST.FREE, [{ days: MON_SAT, from: 540, to: 1440 }, { days: [0], from: 720, to: 1440 }], ST.PAID);
    const rules = rulesOf({ kind: 'paid', week }, { sundays: ['2026-12-26', '2026-12-25'] });
    expect(rules.filter((r) => r[0] >= 0)).toEqual([[0, 12, 24, 31, 0, 128], ...MON_SAT.map((d) => [d, 9, 24, 31, 0, 128])]);
    expect(rules.filter((r) => r[0] < 0)).toEqual([[-1, 12, 24, 0, 0, 129, ['2026-12-25', '2026-12-26']]]);
    expect(rulesOf({ kind: 'paid', week }, { sundays: ['2026-12-25'], sundaysName: 'sundays' }).find((r) => r[0] < 0)[6]).toBe('sundays');
  });
  it('gives a side paid Monday to Saturday only no holiday rule (a holiday is then free all day)', () => {
    const week = weekOf(ST.FREE, [{ days: MON_SAT, from: 540, to: 1140 }], ST.PAID);
    expect(rulesOf({ kind: 'paid', week }, { sundays: ['2026-12-25'] }).some((r) => r[0] < 0)).toBe(false);
  });
  it('gives a never side seven all-day rules that run on holidays, a free side none', () => {
    expect(rulesOf({ kind: 'never', week: weekOf(ST.NO) })).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 33]));
    // residents only at every hour (Gent's residents' streets) stays permit holders only, said so at every hour
    expect(rulesOf({ kind: 'never', week: weekOf(ST.PERMIT) })).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 289]));
    const mixed = weekOf(ST.PERMIT, [{ days: [1], from: 420, to: 600 }], ST.NO);
    expect(rulesOf({ kind: 'never', week: mixed })[0][5]).toBe(33);
    expect(rulesOf({ kind: 'free', week: weekOf(ST.FREE) })).toEqual([]);
  });
});

describe('the paid card\'s price (segments.json `paid`, rule[7])', () => {
  it('names one rate, or the lowest and the highest where it varies, and the longest stay only where one holds', () => {
    expect(paidEntry([6.98, 6.98], [0, 0])).toEqual({ rate: '€6.98' });
    expect(paidEntry([4.6, 2.2, 4.6], [180, 0, 180], 'Red zone')).toEqual({ rate: ['€2.20', '€4.60'], zone: 'Red zone' });
    expect(paidEntry([2.75], [120], 'Bezuidenhout')).toEqual({ rate: '€2.75', max: 120, zone: 'Bezuidenhout' });
    expect(paidEntry([0], [0])).toBe(null);
  });
  it('keys each paid rule to one shared entry, holidays priced as Sundays too, and leaves the other rules alone', () => {
    const table = priceTable(), asked = [];
    const rules = [[1, 9, 24, 31, 0, 128], [0, 12, 24, 31, 0, 128], [-1, 12, 24, 0, 0, 129, ['2026-12-25']], [2, 7, 19, 31, 0, 33]];
    const out = pricedRules(rules, (slots) => { asked.push(slots.length); return paidEntry([6.98], [0]); }, table);
    expect(out).toEqual([[1, 9, 24, 31, 0, 128, 0, 'p1'], [0, 12, 24, 31, 0, 128, 0, 'p1'], [-1, 12, 24, 0, 0, 129, ['2026-12-25'], 'p1'], [2, 7, 19, 31, 0, 33]]);
    expect(asked).toEqual([60, 48, 48]);   // quarter hours: Monday 9 to 24, Sunday 12 to 24, and a holiday's Sunday hours
    expect(table.paid).toEqual({ p1: { rate: '€6.98' } });
  });
});

describe('road segments into blocks', () => {
  // Prinsengracht cut by a footpath's junction (n2) and met by Leidsestraat at n3
  const seg = (id, name, a, z, coords, nums) => ({ id, name, a, z, coords, rank: 3, ...(nums ? { nums } : {}) });
  const segs = [
    seg('10', 'Prinsengracht', 'n1', 'n2', [[4.880, 52.365], [4.881, 52.365]], { L: { lo: 1, hi: 9, parity: 'O' }, R: { lo: 2, hi: 10, parity: 'E' } }),
    seg('11', 'Prinsengracht', 'n3', 'n2', [[4.882, 52.365], [4.881, 52.365]], { L: { lo: 12, hi: 20, parity: 'E' }, R: { lo: 11, hi: 19, parity: 'O' } }),
    seg('12', 'Leidsestraat', 'n3', 'n4', [[4.882, 52.365], [4.882, 52.364]]),
  ];
  const blocks = blocksOf(segs);
  it('joins the pieces of one street through a node no other street touches, its first id naming it', () => {
    const p = blocks.find((b) => b.name === 'Prinsengracht');
    expect(p.segs).toEqual(['10', '11']);
    expect(p.id).toBe('10');
    expect(p.coords).toEqual([[4.880, 52.365], [4.881, 52.365], [4.882, 52.365]]);
    expect(p.ends).toEqual(['', 'Leidsestraat']);
  });
  it('keeps the odd numbers on the side they are, a reversed piece\'s sides swapped', () => {
    const p = blocks.find((b) => b.name === 'Prinsengracht');
    expect(p.n).toEqual([1, 20]);
    expect(p.o).toBe('L');
  });
});

describe('a bay on its block side', () => {
  const F = frame(52.365, 4.881);
  const block = { id: 'b1', coords: [[4.880, 52.365], [4.882, 52.365]] };   // west to east
  const box = (lon, lat, w, h) => [[lon, lat], [lon + w, lat], [lon + w, lat + h], [lon, lat + h], [lon, lat]];
  it('goes on the side it lies, over the kerb it covers, lying as it does', () => {
    const along = { points: box(4.8805, 52.36504, 0.00008, 0.00002), orient: 'along', slots: weekOf(ST.PAID) };   // north of the line, parallel
    const across = { points: box(4.8805, 52.36504, 0.00003, 0.00005), orient: 'along', slots: weekOf(ST.PAID) };   // at a right angle: not along
    const { sides, out } = placeBays([along, across], () => [block], F);
    expect([...sides.keys()]).toEqual(['b1|L']);
    expect(sides.get('b1|L')[0].len).toBeGreaterThan(4);
    expect(out).toEqual([across]);
  });
  it('measures the kerb its bays cover once where they overlap', () => {
    expect(covered([[0, 10], [5, 12], [20, 25]], 22)).toBe(14);
  });
});

describe('public holidays', () => {
  it('computes Easter', () => {
    expect([easter(2026), easter(2027), easter(2028)]).toEqual(['2026-04-05', '2027-03-28', '2028-04-16']);
  });
  it('lists the Netherlands\' holidays, King\'s Day on the 26th when the 27th is a Sunday', () => {
    const h = holidaysNL(2026);
    expect(h['2026-04-27']).toBe('King\'s Day');
    expect(h['2026-05-14']).toBe('Ascension Day');
    expect(h['2026-05-25']).toBe('Whit Monday');
    expect(h['2026-12-26']).toBe('Boxing Day');
    expect(holidaysNL(2031)['2031-04-26']).toBe('King\'s Day');   // 27 April 2031 is a Sunday
  });
  it('lists Belgium\'s ten legal holidays', () => {
    const h = holidaysBE(2026);
    expect(Object.keys(h).length).toBe(10);
    expect(h['2026-07-21']).toBe('Belgian National Day');
    expect(h['2026-11-11']).toBe('Armistice Day');
    expect(h['2026-04-06']).toBe('Easter Monday');
  });
});

describe('names and places', () => {
  it('compares street names however they are spelled', () => {
    expect(normName("'s-Gravenzandelaan")).toBe(normName('s Gravenzandelaan'));
    expect(normName('Sint-Pietersplein')).toBe(normName('Sint Pietersplein'));
  });
  it('finds a point inside a polygon', () => {
    const g = { type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] };
    expect(inPolygon([1, 1], g)).toBe(true);
    expect(inPolygon([3, 1], g)).toBe(false);
  });
  it('has 672 quarter hours a week', () => expect(SLOTS).toBe(672));
});
