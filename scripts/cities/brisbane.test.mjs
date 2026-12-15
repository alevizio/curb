// scripts/cities/brisbane.mjs: Brisbane City Council's clearways, yellow lines, meters and clearway signs read as CURB's rules
// (data.brisbane.qld.gov.au, November and December 2026), Queensland's holidays, and the built data's shape.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { normText, hoursOf, clearwayOf, signTimes, ruleSig, clearwayRules, noStopRules, meterOf, paidEntry, meterRules, meterClearway, nameKey,
  useSpans, holidaysOf, cityJson, FLAG, MIN_SPAN } from './brisbane.mjs';

const MON_FRI = [1, 2, 3, 4, 5];
const win = (days, from, to, named = true) => ({ days, from, to, named });

describe('the Council\'s days and hours', () => {
  it('reads a clearway\'s operational_time however it is typed', () => {
    expect(hoursOf('7AM-9AM  4PM-7PM MON-FRI')).toEqual({ windows: [win(MON_FRI, 7, 9), win(MON_FRI, 16, 19)] });
    expect(hoursOf('7-9AM, 4-7PM MON-SAT')).toEqual({ windows: [win([1, 2, 3, 4, 5, 6], 7, 9), win([1, 2, 3, 4, 5, 6], 16, 19)] });
    expect(hoursOf('7-9AM 4-6 PM M-F')).toEqual({ windows: [win(MON_FRI, 7, 9), win(MON_FRI, 16, 18)] });
    expect(hoursOf('6:30-9:30AM MON - FRI')).toEqual({ windows: [win(MON_FRI, 6.5, 9.5)] });
    expect(hoursOf('2.30PM-6PM MON-FRI')).toEqual({ windows: [win(MON_FRI, 14.5, 18)] });
    expect(hoursOf('7AM TO 7PM MON TO SUN')).toEqual({ windows: [win([1, 2, 3, 4, 5, 6, 0], 7, 19)] });
    expect(hoursOf('9AM-6PM M-F, 7AM-NOON SAT')).toEqual({ windows: [win(MON_FRI, 9, 18), win([6], 7, 12)] });
    expect(hoursOf('C TOWAWAY 7AM-10AM MON-FRI')).toEqual({ windows: [win(MON_FRI, 7, 10)] });
  });
  it('a sign naming no days applies every day, holidays too (Road Rules s 318(3)); "DAILY" names none', () => {
    expect(hoursOf('7AM-7PM DAILY')).toEqual({ windows: [win([0, 1, 2, 3, 4, 5, 6], 7, 19, false)] });
    expect(hoursOf('7AM - 7PM')).toEqual({ windows: [win([0, 1, 2, 3, 4, 5, 6], 7, 19, false)] });
  });
  it('leaves unread what it can\'t read, never guessed: overlaps, a truncated day, school days', () => {
    expect(hoursOf('7AM-9PM & 4PM -6PM  MON-FRI')).toBeNull();
    expect(hoursOf('CLEARWAY(REPEATER) 7AM - 7PM M')).toBeNull();
    expect(hoursOf('7AM-9AM SCHOOL DAYS')).toBeNull();
    expect(clearwayOf('AT ALL  TIMES')).toEqual({ always: true });
    expect(clearwayOf('CLEARWAY AT ALL TIMES')).toEqual({ always: true });
    expect(clearwayOf(null)).toBeNull();
    expect(clearwayOf('NO TIME DATA AVAILABLE')).toBeNull();
    expect(normText('7am-9am 4pm-6pm M-F')).toBe('7AM-9AM 4PM-6PM MON-FRI');
  });
  it('reads the sign register\'s formats, a blank day before the days that hold for both windows', () => {
    expect(signTimes(':7am-9am ,MON-FRI:4pm-7pm')).toBe('7am-9am 4pm-7pm MON-FRI');
    expect(ruleSig(clearwayOf(signTimes(':7am-9am ,MON-FRI:4pm-7pm')))).toBe('12345 16-19|12345 7-9');
    expect(ruleSig(clearwayOf(signTimes('MON-FRI:7:00AM-7:00PM')))).toBe('12345 7-19');
    expect(ruleSig(clearwayOf(signTimes('null:7 AM-9 AM ,MON-FRI:4 PM-7 PM')))).toBe('12345 16-19|12345 7-9');
    expect(ruleSig(clearwayOf(signTimes('MON-FRI:3pm-7pm ,SAT:10am-2pm')))).toBe('12345 15-19|6 10-14');
    expect(signTimes('AT ALL TIMES:-')).toBe('AT ALL TIMES');
    expect(signTimes('ALL OTHER TIMES:-')).toBe('');
    expect(signTimes(':7am-9am ,SCHOOLDAYS:2pm-4pm')).toBe('');
  });
});

describe('the rules', () => {
  it('a clearway\'s hours: no parking that tows (flag 2 | 32), stopped by a holiday when its sign names days', () => {
    expect(clearwayRules(clearwayOf('7AM-9AM 4PM-7PM MON-FRI'))).toEqual(MON_FRI.flatMap((d) => [[d, 7, 9, 31, 0, 34], [d, 16, 19, 31, 0, 34]]));
    expect(clearwayRules(clearwayOf('6:30-9:30AM MON - FRI'))[0]).toEqual([1, '6:30', '9:30', 31, 0, 34]);
    expect(clearwayRules(clearwayOf('7AM-7PM DAILY'))).toEqual([1, 2, 3, 4, 5, 6, 0].map((d) => [d, 7, 19, 31, 0, 35]));
  });
  it('a clearway signed MON-SUN runs on public holidays too, as DAILY does (owner pick 2026-12-15); one naming fewer days doesn\'t', () => {
    expect(clearwayRules(clearwayOf('7AM-7PM MON-SUN'))).toEqual([1, 2, 3, 4, 5, 6, 0].map((d) => [d, 7, 19, 31, 0, 35]));
    expect(clearwayRules(clearwayOf('7AM-9AM 4PM-7PM MON-SUN')).every((r) => r[5] === 35)).toBe(true);
    expect(clearwayRules(clearwayOf('7AM-7PM MON-SAT')).every((r) => r[5] === 34)).toBe(true);
    expect(clearwayRules(clearwayOf('7AM-9AM MON-FRI, 8AM-12PM SAT-SUN')).every((r) => r[5] === 34)).toBe(true);
    // (every other sign keeps s 318(3): a meter's hours naming every day stop on holidays)
    const m = meterOf({ category: '', restrictions: 'NONE', operational_day: 'MON-SUN', operational_time: '7AM-7PM', max_stay_hrs: '2', tar_zone: 'Zone 1', tar_rate_weekday: 6.85, tar_rate_ah_we: 3.7, max_cap_chg: null });
    expect(meterRules(m, () => 'k').every((r) => r[5] === FLAG.PAID)).toBe(true);
  });
  it('no stopping at any time: seven all-day rules, holidays too, tow away (lib/city.js\'s nostop kind)', () => {
    expect(noStopRules()).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.TOW | FLAG.NO_PARKING | FLAG.NO_STOPPING]));
  });
  const meter = (o) => ({ category: 'TICKETLESS METER MULTISPACE', restrictions: 'NONE', operational_day: 'MON-FRI', operational_time: '7AM-7PM',
    max_stay_hrs: '3', tar_zone: 'Zone 1, 15 min free', tar_rate_weekday: 6.85, tar_rate_ah_we: null, max_cap_chg: null, ...o });
  it('a meter zone: its hours on its days, the weekday rate by day, the after hours rate evenings and weekends', () => {
    const m = meterOf(meter({ operational_day: '7 DAYS', operational_time: '7AM-7PM,7PM-10PM(MON-FRI),7AM-7PM(SAT,SUN)', tar_rate_ah_we: 3.7 }));
    expect(m.windows.map((w) => [w.days.join(''), w.from, w.to, w.rate])).toEqual([['12345', 7, 19, 6.85], ['12345', 19, 22, 3.7], ['60', 7, 19, 3.7]]);
    expect(m.max).toBe(180);
    const keys = [];
    const rules = meterRules(m, (e) => { keys.push(e); return 'k' + keys.length; });
    expect(rules.every((r) => r[5] === FLAG.PAID)).toBe(true);   // every paid hour names its days: a holiday stops it
    expect(rules).toHaveLength(12);
    expect(paidEntry(m, m.windows[0])).toEqual({ rate: '$6.85', max: 180, zone: 'Zone 1 · first 15 minutes free' });
    const cap = meterOf(meter({ max_stay_hrs: '12', tar_rate_weekday: 4.5, max_cap_chg: '18.25', category: 'PAY BY MOBILE APP ONLY' }));
    expect(paidEntry(cap, cap.windows[0])).toEqual({ rate: '$4.50', max: 720, zone: 'Zone 1 · first 15 minutes free · capped at $18.25 a day · pay by app only' });
  });
  it('leaves out a zone for motorcycles, an unread stay, and names the other rule a zone\'s kerb carries', () => {
    expect(meterOf(meter({ restrictions: 'M/C PARKING ONLY' }))).toEqual({ why: 'motorcycles only' });
    expect(meterOf(meter({ max_stay_hrs: '4P-12P' })).why).toMatch(/longest stay/);
    expect(meterOf(meter({ restrictions: 'CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY', operational_time: '9AM-4PM' })).other).toMatch(/^CLEARWAY/);
    expect(meterOf(meter({ restrictions: 'NONE' })).other).toBe('');
  });
  it('a meter zone under a clearway in the peaks: the clearway read from its record, its paid hours around it', () => {
    expect(meterClearway('CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY')).toEqual({ windows: [win(MON_FRI, 7, 9), win(MON_FRI, 16, 19)] });
    expect(meterClearway('C/W 7-11AM,2-7PM MON-SAT TOWAWAY')).toEqual({ windows: [win([1, 2, 3, 4, 5, 6], 7, 11), win([1, 2, 3, 4, 5, 6], 14, 19)] });
    expect(meterClearway('C/WAY 7-9AM & 4-7PM M-F TOWAWAY')).toEqual({ windows: [win(MON_FRI, 7, 9), win(MON_FRI, 16, 19)] });
    // (another rule on the kerb, alone or beside the clearway: left out)
    for (const t of ['BUS ZONE 4PM-7PM MON-FRI', 'NO STOPPING 7AM-9AM,4PM-6PM MON-FRI', 'C/WAY 7-9AM & 4-7PM M-F TOWAWAY, LZ 9AM-4PM M-F',
      'C/WAY & N/S 7AM-7PM MON-FRI TOWAWAY', "CLEARWAY 7AM-9AM,4PM-7PM M-F T'AWAY,TAXI S&S", 'NONE']) expect(meterClearway(t), t).toBeNull();
    const m = meterOf(meter({ operational_day: '7 DAYS', operational_time: '7AM-7PM,7PM-10PM(MON-FRI),7AM-7PM(SAT,SUN)', tar_rate_ah_we: 3.7 }));
    const rules = meterRules(m, (e) => e.rate, meterClearway('CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY'));
    expect(rules.filter((r) => r[0] === 3)).toEqual([[3, 9, 16, 31, 0, FLAG.PAID, 0, '$6.85'], [3, 19, 22, 31, 0, FLAG.PAID, 0, '$3.70']]);
    expect(rules.filter((r) => r[0] === 6)).toEqual([[6, 7, 19, 31, 0, FLAG.PAID, 0, '$3.70']]);
  });
});

describe('streets and kerbs', () => {
  it('matches the Council\'s street names to OpenStreetMap\'s, shortened or not', () => {
    expect(nameKey('WICKHAM TERRACE')).toBe(nameKey('Wickham Terrace'));
    expect(nameKey('JORDAN TCE')).toBe(nameKey('Jordan Terrace'));
    expect(nameKey("O'KEEFE ST")).toBe(nameKey("O'Keefe Street"));
  });
  it('draws a rule where it runs 25 m or more, its corners run to the block\'s end, all the block when it covers most of it', () => {
    expect(useSpans([[0, 10], [90, 100]], 100)).toEqual([]);   // a corner's 10 m at each end: the road rule's own
    expect(useSpans([[30, 40], [42, 70]], 200)).toEqual([[30, 70]]);   // a driveway's gap joined
    expect(useSpans([[5, 60]], 200)).toEqual([[0, 60]]);
    expect(useSpans([[0, 70], [80, 150]], 160)).toEqual([[0, 160]]);
    expect(MIN_SPAN).toBe(25);
  });
});

describe('Queensland\'s holidays in Brisbane (qld.gov.au)', () => {
  it('as the Government lists them for 2026 and 2027, the Ekka on its Wednesday, Christmas Eve\'s part day left out', () => {
    const h = holidaysOf([2026, 2027]);
    expect(Object.keys(h)).toEqual(['2026-01-01', '2026-01-26', '2026-04-03', '2026-04-04', '2026-04-05', '2026-04-06', '2026-04-25', '2026-05-04',
      '2026-08-12', '2026-10-05', '2026-12-25', '2026-12-26', '2026-12-28', '2027-01-01', '2027-01-26', '2027-03-26', '2027-03-27', '2027-03-28',
      '2027-03-29', '2027-04-26', '2027-05-03', '2027-08-11', '2027-10-04', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28']);
    expect(h['2026-08-12']).toMatch(/Ekka/);
    expect(h['2026-12-24']).toBeUndefined();
  });
});

describe('the built data', () => {
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../data/brisbane/${f}`, import.meta.url), 'utf8'));
  const built = fs.existsSync(new URL('../../data/brisbane/segments.json', import.meta.url));
  it.runIf(built)('every side is no stopping, a clearway\'s hours, metered at a known rate, or both a meter and a clearway', () => {
    const seg = read('segments.json'), kinds = { nostop: 0, clearway: 0, paid: 0, paidcw: 0 };
    expect(seg._meta.license).toMatch(/ODbL/);
    expect(seg._meta.license).toMatch(/Brisbane City Council/);
    const ids = seg.b.map((b) => b.c);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of seg.b) for (const [lr, label, rules] of b.d) {
      expect(['L', 'R']).toContain(lr);
      expect(label).toMatch(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest) side$/);
      if (JSON.stringify(rules) === JSON.stringify(noStopRules())) { kinds.nostop++; continue; }
      if (rules.every((r) => r[5] === FLAG.PAID)) { for (const r of rules) expect(seg.paid[r[7]], `${b.c} ${lr}`).toBeTruthy(); kinds.paid++; continue; }
      const paid = rules.filter((r) => r[5] === FLAG.PAID), cw = rules.filter((r) => r[5] !== FLAG.PAID);
      for (const r of cw) expect([34, 35], `${b.c} ${lr}`).toContain(r[5]);
      if (!paid.length) { kinds.clearway++; continue; }
      // paid, then clearway: paid only outside the clearway's hours
      for (const r of paid) expect(seg.paid[r[7]], `${b.c} ${lr}`).toBeTruthy();
      const h = (x) => (typeof x === 'string' ? +x.split(':')[0] + +x.split(':')[1] / 60 : x);
      for (const p of paid) for (const c of cw) if (p[0] === c[0]) expect(h(p[2]) <= h(c[1]) || h(p[1]) >= h(c[2]), `${b.c} ${lr}`).toBe(true);
      kinds.paidcw++;
    }
    expect(kinds.nostop).toBeGreaterThan(8000);
    expect(kinds.clearway).toBeGreaterThan(400);
    expect(kinds.paid).toBeGreaterThan(600);
    expect(kinds.paidcw).toBeGreaterThan(30);
  });
  it.runIf(built)('a clearway takes its signs\' hours: Merivale Street\'s south-west side is signed "AT ALL TIMES" (Street View, Nov 2024)', () => {
    const seg = read('segments.json');
    const side = seg.b.filter((b) => b.s === 'Merivale Street' && b.l === 'Ernest Street - Tribune Street').flatMap((b) => b.d.filter((d) => d[1] === 'Southwest side'));
    expect(side.length).toBeGreaterThan(0);
    for (const [, , rules] of side) expect(rules).toEqual(noStopRules());
    expect(read('report.json').placement.clearwaySigns.lines.corrected).toBeGreaterThan(50);
  });
  it.runIf(built)('city.json: Australia, Australian English, the clearway\'s fine and tow, Clearway as its word for no parking', () => {
    const c = read('city.json');
    expect(c).toMatchObject({ id: 'brisbane', region: 'Australia', tz: 'Australia/Brisbane', languages: ['en-AU'], kinds: true, currency: 'AUD',
      fine: '$518', tow: 'yes', holidayRule: 'all', kindFines: { nostop: '$345 to $518' } });
    expect(c.words_au.ban).toBe('Clearway');
    expect(c.holidays['2026-08-12']).toMatch(/Ekka/);
    expect(c.sources.filter((s) => /Brisbane City Council/.test(s.license))).toHaveLength(4);
    // written in Australian English: no "curb", no "ticket", no "bank holiday", times as "7am"
    const text = JSON.stringify({ ...c.words, paidNote: c.paidNote, paidAfterpass: c.paidAfterpass, noStopAfterpass: c.noStopAfterpass, fineNote: c.fineNote });
    expect(text).not.toMatch(/\bcurb|\bticket\b|bank holiday|\d(AM|PM)\b/);
    expect(cityJson({ bounds: c.bounds, fetched: {} }).words).toEqual(c.words);
  });
});
