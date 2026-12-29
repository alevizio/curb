// Tests for the Copenhagen build (scripts/cities/copenhagen.mjs): the hours on a Danish sign as the data writes them (plain hours
// Monday to Friday, "(8-17)" Saturdays, the red hours "(07-24 søndag)" Sundays and holidays), what each scheme is for a car without
// a residents' licence, a side's rules with Denmark's holidays, the paid card's words, the street centerlines cut at their
// junctions (the label lines stop 10 m short of the street they meet), and the built data.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseRestriction, stretchWeek, mixedShare, MIXED, zonePrices, rulesOf, krEntry, zoneWords, timedZone, timedZoneWords, ZONE_MAX, streetSegments, holidaysDK, cityJson, FINE } from './copenhagen.mjs';
import { ST, FLAG, SLOTS, frame, blocksOf } from './dutch-curbs.mjs';
import { wholeBlocks } from './public.mjs';

const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;
const kinds = (r) => r.clauses.map((c) => c.kind);
const days = (c) => [...new Set(c.windows.flatMap((w) => w.days))].sort().join('');

describe('the hours on the sign', () => {
  it('reads plain hours as Monday to Friday, brackets as Saturday and "søndag" as the red hours of Sundays and holidays', () => {
    const r = parseRestriction('Tidsbegrænsning', '2 timer 07-24 (07-24) (07-24 søndag)');
    expect(r.ok).toBe(true);
    const [c] = r.clauses;
    expect(c).toMatchObject({ kind: 'limit', mins: 120, holiday: [{ from: 420, to: 1440 }] });
    expect(c.windows).toEqual([{ days: [1, 2, 3, 4, 5], from: 420, to: 1440 }, { days: [6], from: 420, to: 1440 }, { days: [0], from: 420, to: 1440 }]);
    expect(parseRestriction('Tidsbegrænsning', '15 min 7-19 (7-19) [søndag: 7-19]').clauses[0].holiday).toEqual([{ from: 420, to: 1140 }]);
    expect(parseRestriction('Tidsbegrænsning', '15 min 10-22 (10-22) (10-22[SØNDAG])').ok).toBe(true);
    // a weekday's hours alone: Monday to Friday, never Saturday
    expect(days(parseRestriction('Tidsbegrænsning', '8-22').clauses[0])).toBe('12345');
    expect(days(parseRestriction('Tidsbegrænsning', '1 time 8-17 (8-17)').clauses[0])).toBe('123456');
  });
  it('reads the kind of each clause, from its word or the stretch\'s type, and several clauses split at their comma', () => {
    const r = parseRestriction('Flere restriktioner', 'Standsningsforbud 7-9 15-18 (7-9 11.30-13), P-forbud 9-15 (9-11.30)');
    expect(kinds(r)).toEqual(['nostop', 'nopark']);
    expect(r.clauses[0].windows).toContainEqual({ days: [6], from: 690, to: 780 });
    expect(kinds(parseRestriction('Parkeringsforbud', '7-9 15-18'))).toEqual(['nopark']);
    expect(kinds(parseRestriction('Tidsbegrænsning', '1 time 9-18 (9-13). 3 timer 8-22'))).toEqual(['limit', 'limit']);
    expect(parseRestriction('Erhvervspladser, nye', '7-17 Reserveret til erhverskøretøjer på gule nummerplader').clauses[0])
      .toMatchObject({ kind: 'reserved', windows: [{ days: [1, 2, 3, 4, 5], from: 420, to: 1020 }] });
    // a sign with no hours holds at every hour, holidays too
    expect(parseRestriction('Erhvervspladser, nye', 'Reserveret til erhvervskøretøjer på gule nummerplader').clauses[0].windows).toHaveLength(7);
  });
  it('reads the days a sign names, and the data\'s typos', () => {
    expect(parseRestriction('Parkeringsforbud', 'Mandag og torsdag 8-16').clauses[0].windows).toEqual([{ days: [1, 4], from: 480, to: 960 }]);
    expect(parseRestriction('Tidsbegrænsning', '7-11 tirsdag, onsdag og fredag').clauses[0].windows).toEqual([{ days: [2, 3, 5], from: 420, to: 660 }]);
    expect(parseRestriction('Tidsbegrænsning', 'Man-fre 8-18 2 timer').clauses[0]).toMatchObject({ mins: 120, windows: [{ days: [1, 2, 3, 4, 5], from: 480, to: 1080 }] });
    expect(kinds(parseRestriction('Flere restriktioner', 'Standingsforbud 7-9 15-18, P-forbud 9-15 (8-14)'))).toEqual(['nostop', 'nopark']);
    expect(parseRestriction('Tidsbegrænsning', '3 timer, 8-193 timer, 8-19').clauses).toHaveLength(1);   // the text written twice
    expect(parseRestriction('Standsningsforbud', '7.30-8.30, ud- og indstigning tilladt').clauses[0].windows[0]).toMatchObject({ from: 450, to: 510 });
    expect(parseRestriction('Tidsbegrænsning', '3 timer 8-22 Beboerlicens SV undtaget').ok).toBe(true);   // an exemption for residents only
  });
  it('leaves out what it can\'t read rather than guess', () => {
    for (const [type, text] of [['Standsningsforbud', '7-9 15-18, personbiler i P-båse undtaget'], ['Standsningsforbud', '10-13 alle dage april-september'],
      ['Tidsbegrænsning', '2 timer, VB- og IB-licens undtaget 17-07 (0-24) (0-24 søndag)'], ['Tidsbegrænsning', ''], ['', '8-22'],
      ['Tidsbegrænsning', 'Maj-september 10-15'], ['Parkeringsforbud', 'Restriktion ukendt']]) expect(parseRestriction(type, text).ok, text).toBe(false);
  });
});

describe('a stretch for a car without a residents\' licence', () => {
  const zones = { 'Rød': zonePrices({ day: 45, evening: 18, night: 6 }), 'Blå': zonePrices({ day: 26, evening: 18, night: 6 }) };
  it('a paid zone is paid every hour of every day, at the day\'s, the evening\'s and the night\'s rate', () => {
    const w = stretchWeek({ p_ordning: 'Rød betalingszone' }, { zones });
    expect(w.slots.every((s) => s === ST.PAID)).toBe(true);
    expect([w.price[at(2, 9)], w.price[at(2, 19)], w.price[at(2, 23, 30)], w.price[at(0, 3)]]).toEqual([45, 18, 6, 6]);
  });
  it('a 3 hour zone is a time limit on weekdays, free otherwise; no scheme is free', () => {
    const w = stretchWeek({ p_ordning: '3 timers restriktion', restriktionstype: 'Tidsbegrænsning', restriktionstekst: '8-22' }, { zones });
    expect(w.slots[at(3, 12)]).toBe(ST.LIMITED);
    expect(w.slots[at(3, 22)]).toBe(ST.FREE);
    expect(w.slots[at(6, 12)]).toBe(ST.FREE);
    // its longest stay, three hours where its text gives only the hours
    expect([w.lim[at(3, 12)], w.lim[at(3, 22)], ZONE_MAX]).toEqual([180, 0, 180]);
    expect(stretchWeek({ p_ordning: null }, { zones }).slots.every((s) => s === ST.FREE)).toBe(true);
    // no scheme inside a paid zone is left to the sign
    expect(stretchWeek({ p_ordning: null }, { zones, inPaid: true }).use).toBe('other');
  });
  it('takes the shorter limit where two meet in a 3 hour zone ("1 time 9-18, 3 timer 8-22"), and none outside the zones', () => {
    const w = stretchWeek({ p_ordning: '3 timers restriktion', restriktionstype: 'Tidsbegrænsning', restriktionstekst: '1 time 9-18, 3 timer 8-22' }, { zones });
    expect([w.lim[at(1, 8)], w.lim[at(1, 12)], w.lim[at(1, 19)]]).toEqual([180, 60, 180]);
    const kodby = stretchWeek({ p_ordning: '3 timers restriktion', restriktionstype: 'Tidsbegrænsning', restriktionstekst: '1 time 8-17 (8-17)' }, { zones });
    expect([kodby.lim[at(6, 12)], kodby.slots[at(6, 12)]]).toEqual([60, ST.LIMITED]);
    // a time limit posted outside the zones: limited, with no stay the data gives (its side stays out)
    const free = stretchWeek({ p_ordning: null, restriktionstype: 'Tidsbegrænsning', restriktionstekst: '2 timer 9-18' }, { zones });
    expect([free.slots[at(1, 12)], free.lim]).toEqual([ST.LIMITED, undefined]);
  });
  it('names a time limited side\'s zone and its residents\' licence, from the Kommune\'s zone outlines', () => {
    expect(timedZone({ kategori: 'Zone med tidsrestriktion', navn: 'VS', beskrivelse: 'Zone med 3-timers restriktion Valby Syd' })).toEqual({ code: 'VS', name: 'Valby Syd' });
    expect(timedZone({ kategori: 'Zone med tidsrestriktion', navn: 'HK', beskrivelse: 'Zone med 1-times restriktion Den Hvide Kødby' })).toEqual({ code: 'HK', name: 'Den Hvide Kødby' });
    expect(timedZone({ kategori: 'Tidligere Zone med tidsrestriktion', navn: 'LP', beskrivelse: 'Zone med 3-timers restriktion Lergravsparken' })).toBe(null);
    expect(timedZoneWords({ code: 'VS', name: 'Valby Syd' })).toEqual(['Zone Valby Syd (VS): no time limit with the zone\'s residents\' licence',
      'Zone Valby Syd (VS): ingen tidsbegrænsning med zonens beboerlicens']);
  });
  it('leaves out a ban in a 3 hour zone written with the zone\'s own hours: Hessensgade\'s sign reads 6-18 (6-12)', () => {
    expect(stretchWeek({ p_ordning: '3 timers restriktion', restriktionstype: 'Standsningsforbud', restriktionstekst: '8-22' }, { zones }).use).toBe('other');
    const w = stretchWeek({ p_ordning: '3 timers restriktion', restriktionstype: 'Standsningsforbud', restriktionstekst: '7-9' }, { zones });
    expect([w.slots[at(1, 8)], w.slots[at(1, 10)]]).toEqual([ST.NO, ST.LIMITED]);
  });
  it('leaves out a side partly in a 3 hour zone: drawn free or paid, it is that along its kerb', () => {
    const free = { slots: new Uint8Array(SLOTS).fill(ST.FREE), len: 80 }, lim = { slots: new Uint8Array(SLOTS).fill(ST.LIMITED), len: 20 };
    expect(mixedShare([free, lim], [ST.LIMITED])).toBeCloseTo(0.2);
    expect(mixedShare([free, lim], [ST.LIMITED])).toBeGreaterThanOrEqual(MIXED);
    expect(mixedShare([free], [ST.LIMITED])).toBe(0);
  });
  it('a bay kept for others is no parking at every hour; a private scheme is unknown', () => {
    for (const p of ['Handicap parkering', 'Besøgsplads', 'Delebil parkering med fast stamplads', 'Elbil-plads med ladestandere', 'Taxiholdeplads', 'Ambassade parkering'])
      expect(stretchWeek({ p_ordning: p, restriktionstype: 'Tidsbegrænsning', restriktionstekst: '3 timer 8-19' }, { zones }).slots.every((s) => s === ST.NO), p).toBe(true);
    expect(stretchWeek({ p_ordning: 'Privat ordning, privat fællesvej' }, { zones }).use).toBe('other');
  });
  it('a sign over a paid zone: its no stopping hours are no parking, its time limit the card\'s longest stay', () => {
    const w = stretchWeek({ p_ordning: 'Rød betalingszone', restriktionstype: 'Standsningsforbud', restriktionstekst: '7-9 15-18' }, { zones });
    expect([w.slots[at(1, 8)], w.slots[at(1, 10)], w.slots[at(6, 8)]]).toEqual([ST.NO, ST.PAID, ST.PAID]);
    const s = stretchWeek({ p_ordning: 'Blå betalingszone', restriktionstype: 'Tidsbegrænsning', restriktionstekst: '30 min. 9-18 (9-15)' }, { zones });
    expect(s.slots.every((x) => x === ST.PAID)).toBe(true);
    expect([s.max[at(2, 10)], s.max[at(6, 14)], s.max[at(6, 16)]]).toEqual([30, 30, 0]);
  });
});

describe('a side\'s rules, with Denmark\'s holidays', () => {
  const week = (fill, set = []) => { const w = new Uint8Array(SLOTS).fill(fill); for (const [d, a, b, st] of set) for (let i = at(d, a); i < at(d, b); i++) w[i] = st; return w; };
  it('a paid side is paid every hour, holidays too (128 | 1)', () => {
    const r = rulesOf({ kind: 'paid', week: week(ST.PAID) });
    expect(r).toHaveLength(7);
    expect(r.every((x) => x[1] === 0 && x[2] === 24 && x[5] === (FLAG.PAID | FLAG.NOT_SUSPENDED))).toBe(true);
  });
  it('weekday hours stop on a holiday; a Sunday\'s red hours hold on Sundays and come back on every holiday', () => {
    const r = rulesOf({ kind: 'timed', week: week(ST.FREE, [[1, 7, 9, ST.NO], [0, 7, 9, ST.NO]]) });
    expect(r).toContainEqual([1, 7, 9, 31, 0, FLAG.NO_PARKING]);
    expect(r).toContainEqual([0, 7, 9, 31, 0, FLAG.NO_PARKING | FLAG.NOT_SUSPENDED]);
    expect(r).toContainEqual([-1, 7, 9, 0, 0, FLAG.NO_PARKING | FLAG.NOT_SUSPENDED, 'holidays']);
    expect(rulesOf({ kind: 'never', week: week(ST.NO) }).every((x) => x[5] === (FLAG.NO_PARKING | FLAG.NOT_SUSPENDED))).toBe(true);
    expect(rulesOf({ kind: 'free', week: week(ST.FREE) })).toEqual([]);
  });
  it('Denmark\'s public holidays as kk.dk lists them: no Store bededag, Grundlovsdag and Christmas Eve are ordinary days', () => {
    const h = holidaysDK(2026);
    expect(Object.keys(h)).toHaveLength(10);
    expect(h['2026-04-02']).toBe('Maundy Thursday');
    expect(h['2026-04-05']).toBe('Easter Sunday');
    expect(h['2026-05-14']).toBe('Ascension Day');
    expect(h['2026-05-01']).toBeUndefined();   // Store bededag would have been the 4th Friday after Easter: no more since 2024
    expect(h['2026-06-05']).toBeUndefined();
    expect(h['2026-12-24']).toBeUndefined();
    expect(holidaysDK(2027)['2027-03-25']).toBe('Maundy Thursday');
  });
});

describe('the paid card', () => {
  it('names a span from the night\'s rate to the day\'s, in kroner the way English writes money', () => {
    expect(krEntry([45, 18, 6, 45], [0, 0, 0, 0], 'Red zone')).toEqual({ rate: ['DKK 6', 'DKK 45'], zone: 'Red zone' });
    expect(krEntry([17], [120], '')).toEqual({ rate: 'DKK 17', max: 120 });
    expect(FINE).toBe('DKK 510');
  });
  it('words the zone and its residents\' licence in English and in Danish, a prikgade\'s hours too', () => {
    const [en, da] = zoneWords('Grøn', { day: 45, evening: 18, night: 6 }, { code: 'IB', name: 'Indre By' }, true);
    expect(en).toBe('Green zone: DKK 45 8 AM to 6 PM, DKK 18 to 11 PM, DKK 6 at night · no charge with a residents\' licence for Indre By (IB), except weekdays 10 AM to 5 PM');
    expect(da).toBe('Grøn zone: 45 kr. kl. 8–18, 18 kr. til 23, 6 kr. om natten · gratis med beboerlicens til Indre By (IB), dog ikke hverdage kl. 10–17');
  });
  it('the city\'s words: Danish beside English, the Kommune\'s credit', () => {
    const c = cityJson({ bounds: [[55.6, 12.4], [55.7, 12.7]], fetched: { read: '2026-12-15' }, holidays: {}, rates: { 'Rød': { day: 45, evening: 18, night: 6 }, 'Blå': { day: 26, evening: 18, night: 6 }, Gul: { day: 17, evening: 18, night: 6 } } });
    expect(c.languages).toEqual(['da', 'en']);
    expect(c.words_da.name).toBe('København');
    expect(c.credit).toMatch(/data\.kk\.dk/);
    for (const k of ['rule', 'afterpass', 'dataNotes', 'alerts', 'holidays', 'paidNote', 'paidAfterpass', 'fineNote']) expect(c.words_da[k] || c[k], k).toBeTruthy();
  });
});

describe('the streets: the Kommune\'s centerlines cut at their junctions', () => {
  const F = frame(55.68, 12.57), m = (dx) => dx / F.xy([12.57 + 1e-4, 55.68])[0] * 1e-4;   // metres east → degrees
  const line = (id, name, pts) => ({ properties: { id, vejnavn: name, vejkode: String(id), kommunekode: '0101', vejkategori: 'Lille vej' }, geometry: { type: 'MultiLineString', coordinates: [pts] } });
  it('cuts a street where a side street stops 10 m short of it, and joins them at one node', () => {
    // Main Street runs east 200 m; Side Street comes from the north and stops 10 m above it at 100 m east
    const main = line(1, 'Hovedgade', [[12.57, 55.68], [12.57 + m(200), 55.68]]);
    const side = line(2, 'Sidegade', [[12.57 + m(100), 55.68 + 0.001], [12.57 + m(100), 55.68 + 10 / 111250]]);
    const segs = streetSegments([main, side], F);
    const mains = segs.filter((s) => s.street === 'Hovedgade');
    expect(mains).toHaveLength(2);
    const sideSeg = segs.find((s) => s.street === 'Sidegade');
    expect([mains[0].z, mains[1].a]).toContain(sideSeg.z);   // the side street's end is the junction's node
    const blocks = blocksOf(segs).filter((b) => b.name.startsWith('Hovedgade'));
    expect(blocks).toHaveLength(2);
    expect(blocks.map((b) => b.ends.map((e) => e.split('\u0000')[0]))).toContainEqual(['', 'Sidegade']);
  });
  it('doesn\'t draw on a street end that points away from the street it is near', () => {
    const main = line(1, 'Hovedgade', [[12.57, 55.68], [12.57 + m(200), 55.68]]);
    // a dead end 8 m north of Main Street, running parallel to it
    const lane = line(2, 'Stien', [[12.57 + m(50), 55.68 + 8 / 111250], [12.57 + m(150), 55.68 + 8 / 111250]]);
    expect(streetSegments([main, lane], F).filter((s) => s.street === 'Hovedgade')).toHaveLength(1);
  });
});

// The built data: every paid side priced, Danish words for every zone line, and the prices still the year's
describe('Copenhagen\'s built data', () => {
  const dir = new URL('../../data/copenhagen/', import.meta.url);
  const built = fs.existsSync(new URL('segments.json', dir));
  it.skipIf(!built)('prices every paid rule, and words every zone in Danish', () => {
    const seg = JSON.parse(fs.readFileSync(new URL('segments.json', dir), 'utf8')), city = JSON.parse(fs.readFileSync(new URL('city.json', dir), 'utf8'));
    let paid = 0;
    for (const b of seg.b) for (const [, , rules] of b.d) for (const r of rules) if (r[5] & FLAG.PAID) { paid++; expect(seg.paid[r[7]], `${b.c} ${b.s}`).toBeTruthy(); }
    expect(paid).toBeGreaterThan(1000);
    for (const e of Object.values(seg.paid)) if (e.zone) expect(city.words_da.zones[e.zone], e.zone).toBeTruthy();
    expect(seg.dates.holidays).toEqual(Object.keys(city.holidays));
  });
  // a block id ending in ".N" is a piece the readable pages join to the block before it (public.mjs wholeBlocks, Lisbon's cut
  // blocks): every Copenhagen block is a block of its own, so the readable pages keep them all
  it.skipIf(!built)('draws the 3 hour zones as time limited sides, each rule naming its stay and the parking disc', () => {
    const seg = JSON.parse(fs.readFileSync(new URL('segments.json', dir), 'utf8')), city = JSON.parse(fs.readFileSync(new URL('city.json', dir), 'utf8'));
    let sides = 0;
    for (const b of seg.b) for (const [, , r] of b.d) if (r.length && r.every((x) => x[5] & 512)) {
      sides++;
      for (const x of r) { expect(seg.paid[x[7]], `${b.c} ${b.s}`).toMatchObject({ disc: true }); expect([15, 30, 60, 120, 180]).toContain(seg.paid[x[7]].max); }
      expect(r.every((x) => x[0] >= 1 && x[0] <= 6 && !(x[5] & 1)), `${b.c}: weekdays (Saturdays at Kødbyen), no holidays`).toBe(true);
    }
    expect(sides).toBeGreaterThan(2000);
    expect(city.limit).toEqual({ name: 'Time limit', about: 'free parking with a time limit' });
    expect(city.discAfterpass && city.words_da.discAfterpass).toBeTruthy();
  });
  it.skipIf(!built)('names every block so the readable pages keep it apart', () => {
    const seg = JSON.parse(fs.readFileSync(new URL('segments.json', dir), 'utf8'));
    expect(seg.b.filter((b) => !/^k\d+-\d+-\d+$/.test(b.c)).map((b) => b.c)).toEqual([]);
    expect(wholeBlocks(seg.b)).toHaveLength(seg.b.length);
  });
  // kk.dk's price table for 2027: the day rate of red and green DKK 47, blue 27, yellow 17 (its evening's 18 is the card's top)
  it.skipIf(!built)('carries the year\'s prices', () => {
    const { paid } = JSON.parse(fs.readFileSync(new URL('segments.json', dir), 'utf8'));
    expect([...new Set(Object.values(paid).filter((p) => p.rate).map((p) => p.rate[1]))].sort()).toEqual(['DKK 18', 'DKK 27', 'DKK 47']);
    expect(Date.now(), 'read kk.dk\'s 2028 prices, add them to PRICES in copenhagen.mjs and rebuild').toBeLessThan(Date.parse('2028-01-01T00:00:00+01:00'));
  });
});
