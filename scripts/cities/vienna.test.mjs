// scripts/cities/vienna.mjs: the City of Vienna's layers read as CURB's rules (data.wien.gv.at, December 2026), Austria's holidays,
// and the built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseHours, stayOf, rulesOf, loadingWindows, austrianHolidays, districtOf, isCarRoad, segmentsOf, streetOfAddress, zoneWords, sideRules,
  cutsOf, onSpans, paidEntry, FLAG, RATE, PRICE_CHECKED, MAX_DEPTH, areaOf, cityJson } from './vienna.mjs';
import { sideSpans } from './lisbon.mjs';
import { frame, SLOTS } from './dutch-curbs.mjs';

describe('the City\'s hours', () => {
  it('reads the zones\' and the shopping streets\' hours as the layers write them, every one on workdays ("werktags")', () => {
    expect(parseHours('Mo.-Fr. (werkt.) v. 9-22 Uhr')).toEqual([{ days: [1, 2, 3, 4, 5], from: 9, to: 22 }]);
    expect(parseHours('Mo.-Fr. (werkt.) v. 8-18 Uhr; Sa. (werkt.) v. 8-12 Uhr')).toEqual([{ days: [1, 2, 3, 4, 5], from: 8, to: 18 }, { days: [6], from: 8, to: 12 }]);
    expect(parseHours('Mo.-Fr. (w.) v. 8-18h, Sa. (w.) v. 8-12h')).toEqual([{ days: [1, 2, 3, 4, 5], from: 8, to: 18 }, { days: [6], from: 8, to: 12 }]);
    expect(parseHours('Mo.-Fr. (werkt.) v.8-18h; Sa. (werkt.) v. 8-12h')[0]).toEqual({ days: [1, 2, 3, 4, 5], from: 8, to: 18 });
    expect(parseHours('Mo.-Fr. (w.) v. 8:30-18h, Sa. (w.) v. 8:30-12h')).toEqual([{ days: [1, 2, 3, 4, 5], from: '8:30', to: 18 }, { days: [6], from: '8:30', to: 12 }]);
    expect(parseHours('Mo.-Fr. (w.) v. 10.30-15h, Sa. (w.) v. 8-12h')[0]).toEqual({ days: [1, 2, 3, 4, 5], from: '10:30', to: 15 });
    expect(parseHours('Sa. (w.) v. 8-13h')).toEqual([{ days: [6], from: 8, to: 13 }]);
    expect(parseHours('Mo.-Sa. (w.) v. 8-18h')).toEqual([{ days: [1, 2, 3, 4, 5, 6], from: 8, to: 18 }]);
    // a form it doesn't know, or hours that aren't a workday's, fail the build
    expect(() => parseHours('Mo.-Fr. v. 9-22 Uhr')).toThrow(/unknown form/);
    expect(() => parseHours('täglich 0-24 Uhr')).toThrow(/unknown form/);
  });
  it('reads a longest stay, and writes the rules', () => {
    expect([stayOf('2 h'), stayOf('1,5 h')]).toEqual([120, 90]);
    expect(() => stayOf('90 min')).toThrow();
    expect(rulesOf(parseHours('Mo.-Fr. (w.) v. 8-18h, Sa. (w.) v. 8-12h'), FLAG.PAID)).toEqual([
      [1, 8, 18, 31, 0, 128], [2, 8, 18, 31, 0, 128], [3, 8, 18, 31, 0, 128], [4, 8, 18, 31, 0, 128], [5, 8, 18, 31, 0, 128], [6, 8, 12, 31, 0, 128]]);
  });
  it('reads a loading zone\'s windows as Austria\'s signs read: "werktags" stops on holidays, "u. Feiertag" holds on every one', () => {
    const lz = (n, [mask, work, hol, from, to]) => ({ [`LZ_${n}WEEKDAYS`]: mask, [`LZ_${n}WORKDAY`]: work, [`LZ_${n}HOLIDAY`]: hol, [`LZ_${n}TIME_FROM`]: from, [`LZ_${n}TIME_TO`]: to });
    // "Mo. - Fr. (werkt.) v. 7-17h": workdays only
    expect(loadingWindows(lz(1, ['1111100', -1, 0, '07:00', '17:00']))).toEqual([{ days: [1, 2, 3, 4, 5], from: 7, to: 17, holiday: false, allHolidays: false }]);
    // "Mo. - Fr. (werkt.) v. 7-18h, So. u. Feiertag v. 13-16h"
    expect(loadingWindows({ ...lz(1, ['1111100', -1, 0, '07:00', '18:00']), ...lz(2, ['0000001', 0, -1, '13:00', '16:00']) })).toEqual([
      { days: [1, 2, 3, 4, 5], from: 7, to: 18, holiday: false, allHolidays: false }, { days: [0], from: 13, to: 16, holiday: true, allHolidays: true }]);
    // "v. 7-19h", no days and no "werktags": every day, holidays included; minutes and midnight as CURB writes them
    expect(loadingWindows(lz(1, ['1111111', 0, 0, '07:30', '24:00']))).toEqual([{ days: [0, 1, 2, 3, 4, 5, 6], from: '7:30', to: 24, holiday: true, allHolidays: false }]);
    // "werktags" on every day leaves Sunday out
    expect(loadingWindows(lz(1, ['1111111', -1, 0, '08:00', '20:00']))[0].days).toEqual([1, 2, 3, 4, 5, 6]);
    expect(loadingWindows(lz(1, ['0000000', null, null, null, null]))).toBeNull();
    expect(loadingWindows(lz(1, ['1111100', -1, 0, '7', '17']))).toBeNull();
  });
});

describe('Austria\'s public holidays (Arbeitsruhegesetz § 7 Abs. 2)', () => {
  const h = austrianHolidays([2026, 2027]);
  it('lists the thirteen of each year, Easter\'s from its date', () => {
    expect(Object.keys(h).filter((d) => d.startsWith('2026'))).toEqual(['2026-01-01', '2026-01-06', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25',
      '2026-06-04', '2026-08-15', '2026-10-26', '2026-11-01', '2026-12-08', '2026-12-25', '2026-12-26']);
    expect(Object.keys(h).filter((d) => d.startsWith('2027'))).toEqual(['2027-01-01', '2027-01-06', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-17',
      '2027-05-27', '2027-08-15', '2027-10-26', '2027-11-01', '2027-12-08', '2027-12-25', '2027-12-26']);
    expect([h['2026-06-04'], h['2026-10-26'], h['2026-12-08']]).toEqual(['Corpus Christi', 'Austrian National Day', 'Immaculate Conception']);
    expect(h['2026-12-24']).toBeUndefined();   // Christmas Eve and New Year's Eve are workdays
  });
  it('the built city.json lists them until the end of 2027: rebuild with 2028 before November 2027', () => {
    const c = JSON.parse(fs.readFileSync(new URL('../../data/vienna/city.json', import.meta.url), 'utf8'));
    expect(c.holidays).toEqual(h);
    expect(Date.now(), 'the holiday list runs out at the end of 2027: add 2028 (scripts/cities/vienna.mjs)').toBeLessThan(Date.parse('2027-11-01'));
  });
});

describe('the streets', () => {
  it('reads a district from the graph\'s code, keeps car roads only', () => {
    expect([districtOf('AT90801'), districtOf('AT92301'), districtOf('')]).toEqual([8, 23, 0]);
    const road = { FOW_NAME: '003 - Ungeteilte Fahrbahn', FRC_NAME: '006 - Sammelstraßen', LEVELINTERMEDIATE: 0 };
    expect(isCarRoad(road)).toBe(true);
    expect(isCarRoad({ ...road, FOW_NAME: '014 - Fußgängerzone' })).toBe(false);
    expect(isCarRoad({ ...road, FRC_NAME: '010 - Rad-/Fußweg' })).toBe(false);
    expect(isCarRoad({ ...road, FRC_NAME: '001 - Straßen des transregionalen Netzes' })).toBe(false);
    expect(isCarRoad({ ...road, LEVELINTERMEDIATE: 1 })).toBe(false);   // a bridge
    const segs = segmentsOf([{ geometry: { type: 'LineString', coordinates: [[16.3, 48.2], [16.31, 48.2]] }, properties: { ...road, GIP_OBJECTID: 7, FEATURENAME: 'Neubaugasse ', NODEFROM_OBJECTID: 1, NODETO_OBJECTID: 2, BEZIRK: 'AT90701' } }]);
    expect(segs).toEqual([{ id: '7', name: 'Neubaugasse', coords: [[16.3, 48.2], [16.31, 48.2]], a: 'n1', z: 'n2', rank: 14, district: 7 }]);
  });
  it('takes the street out of an address', () => {
    expect(streetOfAddress('Hegelgasse 11')).toBe('Hegelgasse');
    expect(streetOfAddress('Mariahilfer Gürtel 23-27')).toBe('Mariahilfer Gürtel');
    expect(streetOfAddress('5, Wehrgasse 15 bis 21')).toBe('Wehrgasse');
    expect(streetOfAddress('3., Erdberger Lände 26')).toBe('Erdberger Lände');
    expect(streetOfAddress('Linzer Straße gegenüber 42')).toBe('Linzer Straße');
  });
  it('measures a surface: an area of its outline, a car park deeper than MAX_DEPTH m a metre of kerb', () => {
    const F = frame(48.2, 16.37), m = 1 / (Math.cos((48.2 * Math.PI) / 180) * 111320);
    expect(areaOf([[16.37, 48.2], [16.37 + 10 * m, 48.2], [16.37 + 10 * m, 48.2 + 2 / 111250], [16.37, 48.2 + 2 / 111250], [16.37, 48.2]], F)).toBeCloseTo(20, 1);
    expect(MAX_DEPTH).toBe(10);
  });
});

describe('a side\'s rules', () => {
  const zone = { windows: parseHours('Mo.-Fr. (werkt.) v. 9-22 Uhr'), max: 120, key: 'p1' };
  it('a parking kerb in the zone: paid Monday to Friday 9 to 22 at the Parkschein\'s rate, its longest stay and the Parkpickerl\'s line', () => {
    expect(sideRules({ paid: zone })).toEqual([1, 2, 3, 4, 5].map((d) => [d, 9, 22, 31, 0, FLAG.PAID, 0, 'p1']));
    expect(paidEntry(120, 'Parkpickerl for district 7: free, no time limit')).toEqual({ rate: '€3.40', max: 120, zone: 'Parkpickerl for district 7: free, no time limit' });
    expect(zoneWords([7], false)).toEqual(['Parkpickerl for district 7: free, no time limit', 'Parkpickerl für den 7. Bezirk: gratis und unbegrenzt']);
    expect(zoneWords([16, 14, 16], false)).toEqual(['Parkpickerl for districts 14 or 16: free, no time limit', 'Parkpickerl für den 14. oder 16. Bezirk: gratis und unbegrenzt']);
    expect(zoneWords([12, 14, 15], false)[1]).toBe('Parkpickerl für den 12., 14. oder 15. Bezirk: gratis und unbegrenzt');
    expect(zoneWords([], false)).toEqual(['Kurzparkzone', 'Kurzparkzone']);
    // a shopping street: its own district's Parkpickerl doesn't free it, it gives 1.5 hours with the parking disc
    expect(zoneWords([7], true)).toEqual(['Shopping street: with a Parkpickerl for district 7, 1½ hours with a parking disc', 'Geschäftsstraße: mit Parkpickerl für den 7. Bezirk max. 1,5 Std. mit Parkuhr']);
  });
  it('a loading zone: no parking in its windows (flag 32 | 1024), the zone\'s paid hours around them, holidays as its sign says', () => {
    const load = loadingWindows({ LZ_1WEEKDAYS: '1111100', LZ_1WORKDAY: -1, LZ_1HOLIDAY: 0, LZ_1TIME_FROM: '07:00', LZ_1TIME_TO: '17:00' });
    expect(sideRules({ paid: zone, loading: load })).toEqual([1, 2, 3, 4, 5].flatMap((d) => [[d, 7, 17, 31, 0, 1056], [d, 17, 22, 31, 0, FLAG.PAID, 0, 'p1']]));
    // "So. u. Feiertag v. 13-16h": Sundays (flag 1), and every holiday of another weekday, listed once in the file's `dates`
    const dates = { all: austrianHolidays([2026]) };
    const sun = loadingWindows({ LZ_1WEEKDAYS: '0000001', LZ_1WORKDAY: 0, LZ_1HOLIDAY: -1, LZ_1TIME_FROM: '13:00', LZ_1TIME_TO: '16:00' });
    expect(sideRules({ loading: sun }, dates)).toEqual([[-1, 13, 16, 0, 0, 1057, 'hol123456'], [0, 13, 16, 31, 0, 1057]]);
    expect(dates.hol123456).toEqual(Object.keys(dates.all).filter((d) => d !== '2026-11-01'));   // All Saints' Day 2026 is a Sunday
    // every day, holidays included, all day: the loading zone at all times (seven all-day rules, flag 1)
    const always = loadingWindows({ LZ_1WEEKDAYS: '1111111', LZ_1WORKDAY: 0, LZ_1HOLIDAY: -1, LZ_1TIME_FROM: '00:00', LZ_1TIME_TO: '24:00' });
    expect(sideRules({ paid: zone, loading: always })).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 1057]));
  });
  it('residents\' spots (Anwohnerparken): permit holders only at every hour, holidays included', () => {
    expect(sideRules({ residents: true, paid: zone })).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.PERMIT]));
  });
  it('cuts a block where its sides change, never within SNAP m of another cut or an end', () => {
    expect(cutsOf(100, [20, 35, 36, 98, 50])).toEqual([0, 20, 35, 50, 100]);
    expect(cutsOf(100, [])).toEqual([0, 100]);
  });
  it('draws a parking kerb its surfaces cover under 60% of only along them, on the pieces they cover half of (Lisbon\'s rule)', () => {
    // Zieglergasse's west side, 173 m: surfaces along 59.6% of it, none in its first 33 m from Mariahilfer Straße
    const spans = sideSpans([[33.1, 64.4], [86.4, 100.3], [107.7, 115.6], [124.2, 162.3]], 173.1);
    expect(spans).toEqual([[33.1, 64.4], [86.4, 162.3]]);
    expect([...onSpans(spans, [[0, 33], [33, 48], [48, 63], [63, 81], [81, 104], [104, 173.1]])]).toEqual([1, 2, 4, 5]);
    expect(sideSpans([[0, 80], [85, 95]], 100)).toEqual([[0, 100]]);   // 60% or more: the whole side
    // a span too short for any piece goes on the piece it overlaps most
    expect([...onSpans([[10, 15]], [[0, 20], [20, 40]])]).toEqual([0]);
  });
});

describe('the built data', () => {
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../data/vienna/${f}`, import.meta.url), 'utf8'));
  const data = read('segments.json'), city = read('city.json'), report = read('report.json');
  it('has the blocks, their sides and rules in the shape the page reads', () => {
    expect(data.b.length).toBeGreaterThan(15000);
    const ids = new Set();
    for (const b of data.b) {
      expect(ids.has(b.c), b.c).toBe(false); ids.add(b.c);
      expect(b.g.length).toBeGreaterThan(1);
      for (const [lr, label, rules] of b.d) {
        expect(['L', 'R']).toContain(lr);
        expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest) side$/);
        expect(rules.length).toBeGreaterThan(0);
        for (const r of rules) {
          if (r[5] & FLAG.PAID) expect(data.paid[r[7]], `${b.c} ${lr}`).toBeTruthy();
          if (r[0] === -1) expect(data.dates[r[6]], `${b.c} ${lr}`).toBeTruthy();
        }
      }
    }
    expect(report.out.sides).toBeGreaterThan(30000);
    expect(report.sides.share).toBeGreaterThan(0.4);
  });
  it('leaves blank what Street View found wasn\'t parking on a side mostly parked (18 December 2026)', () => {
    const m = (a, b) => Math.hypot((a[0] - b[0]) * 74196, (a[1] - b[1]) * 111250);
    const pieces = (id) => data.b.filter((b) => b.c === id || b.c.startsWith(id + '.'));
    // Schulerstraße's south side (Strobelgasse - Grünangergasse): its one surface along the east half; the hotel's front at No. 10 blank
    const schuler = pieces('10042083').filter((b) => b.d.some(([, label]) => label === 'South side'));
    expect(schuler.length, 'Schulerstraße 10042083 (rebuilt? read its side again)').toBeGreaterThan(0);
    for (const b of schuler) expect(m(b.g[0], [16.374785, 48.208421]), b.c).toBeGreaterThan(50);
    // Zieglergasse (Mariahilfer Straße - Apollogasse): its first 33 m, motorbike and bike parking with no surface, blank on both sides
    expect(pieces('10046615').length, 'Zieglergasse 10046615').toBeGreaterThan(0);
    for (const b of pieces('10046615')) expect(m(b.g[0], [16.345975, 48.197091]), b.c).toBeGreaterThan(30);
    expect(report.sides.alongSurfacesOnly.sides).toBeGreaterThan(1000);
  });
  it('every paid card is the Parkschein\'s rate, 2 hours (1½ in a shopping street), with its Parkpickerl\'s line', () => {
    for (const e of Object.values(data.paid)) {
      expect(e.rate).toBe(RATE);
      expect([90, 120]).toContain(e.max);
      expect(e.zone).toMatch(/^(Parkpickerl for districts? [\d, or]+: free, no time limit|Shopping street(: .+)?|Kurzparkzone)$/);
      expect(city.words_de.zones[e.zone], e.zone).toBeTruthy();
    }
  });
  it('the Parkschein\'s price was read on wien.gv.at in December 2026 (€3.40 an hour since 1 January 2026): read it again from 2 January 2027', () => {
    expect(PRICE_CHECKED).toBe('2026-12-18');
    expect(Date.now(), 'read https://www.wien.gv.at/verkehr/parkgebuehren again, then move PRICE_CHECKED').toBeLessThan(Date.parse('2027-01-02'));
  });
  it('city.json: Vienna in Austria\'s German, its fine the Organstrafverfügung, the City\'s credit and licence', () => {
    expect(city).toMatchObject({ id: 'vienna', name: 'Vienna', region: 'Austria', tz: 'Europe/Vienna', languages: ['de-AT', 'en'], holidayRule: 'all', fine: '€50', tow: 'sometimes', kinds: true });
    expect(city.words_de.name).toBe('Wien');
    expect(city.credit).toBe('Datenquelle: Stadt Wien – data.wien.gv.at (CC BY 4.0)');
    expect(city.sources.filter((s) => /data\.gv\.at\/katalog\/dataset\//.test(s.url)).every((s) => /^CC BY 4\.0, Datenquelle: Stadt Wien – data\.wien\.gv\.at$/.test(s.license))).toBe(true);
    expect(city.fineNote).toMatch(/Organstrafverfügung/);
    expect(city.words_de.fineNote).toMatch(/Organstrafverfügung.+Anonymverfügung/);
    for (const k of Object.keys(city.words).filter((x) => ['rule', 'afterpass', 'dataNotes', 'alerts', 'holidays', 'tagline'].includes(x))) expect(city.words_de[k], k).toBeTruthy();
    // its sentences in Austria's words: ß, "Jänner", never Switzerland's ("Busse", "parkieren", "Strasse")
    const de = JSON.stringify(city.words_de);
    expect(de).not.toMatch(/\bBusse\b|parkier|Strasse\b|Parkkarte/);
    expect(cityJson({ lats: [48.1, 48.3], lngs: [16.2, 16.5], holidays: {}, fetched: () => '2026-12-18', zonesDe: {} }).bounds).toEqual([[48.1, 16.2], [48.3, 16.5]]);
  });
  it('keeps the quarter hours a week has', () => { expect(SLOTS).toBe(672); });
});
