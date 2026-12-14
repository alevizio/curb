// Tests for the Austin build (scripts/cities/austin.mjs): the City's hours as written, a zone's week, a side's rule hour by
// hour, CURB rules from a week, where a zone goes (its line, else its curb code), names and labels, holidays. Rows and
// coordinates are real ones from the City's Parking Zones and Street Centerline layers (14 December 2026).
import { describe, it, expect } from 'vitest';
import { parseHours, parseDays, parseDayHour, windowSlots, zoneWeek, sideWeek, weekRules, placeZone, zoneSide, curbCode,
  streetName, sideLabels, oneLine, cover, meterHolidays, HOLIDAYS, cityJson, ST, SLOTS, FLAG, USE } from './austin.mjs';

const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const show = (r) => (r.why ? r : r.windows.map((w) => `${w.days.map((d) => D[d]).join('')} ${w.from}-${w.to}`));
const at = (day, h, m = 0) => day * 96 + h * 4 + m / 15;   // a quarter hour of the week
const line = (type, hours, json) => ({ PARKING_TYPE: type, HOURS_OF_OPERATION: hours, DAY_HOUR_CONCATENATE: json ?? null });

describe('the City\'s hours as written', () => {
  it('reads the downtown meters, midnight as the end of the day', () => {
    expect(show(parseHours('Mon-Tue: 8AM-6PM, Wed-Fri: 8AM-Midnight, Sat: 11AM-Midnight')))
      .toEqual(['MonTue 480-1080', 'WedThuFri 480-1440', 'Sat 660-1440']);
    expect(show(parseHours('Mon-Sat: 8AM-12MID, Sun: 1PM-12MID'))).toEqual(['MonTueWedThuFriSat 480-1440', 'Sun 780-1440']);
    expect(show(parseHours('Mon-Sat: 8AM-12AM'))).toEqual(['MonTueWedThuFriSat 480-1440']);
  });
  it('reads windows past midnight, noon, and "All Day"', () => {
    expect(show(parseHours('Mon-Sun: 6PM-8AM'))).toEqual(['SunMonTueWedThuFriSat 1080-480']);
    expect(show(parseHours('Mon-Sun: 8PM-12PM'))).toEqual(['SunMonTueWedThuFriSat 1200-720']);   // 8 PM to noon, beside "12PM-8PM"
    expect(show(parseHours('Mon-Fri: 5PM-8AM, Sat-Sun: All Day'))).toEqual(['MonTueWedThuFri 1020-480', 'SunSat 0-1440']);
    expect(show(parseHours('All Day'))).toEqual(['SunMonTueWedThuFriSat 0-1440']);
  });
  it('reads two windows a day, with a comma or "&", and days that wrap the week', () => {
    expect(show(parseHours('Mon-Fri: 7:30AM-8:30AM, 3PM-4PM'))).toEqual(['MonTueWedThuFri 450-510', 'MonTueWedThuFri 900-960']);
    expect(show(parseHours('Thurs: 7PM-12MID, Fri: MID-4AM & 7PM-12MID, Sat: 12MID-4AM & 7PM-12MID, Sun: MID-4AM & Sun: 7PM-12MID, Mon: 12MID-4AM')))
      .toEqual(['Thu 1140-1440', 'Fri 0-240', 'Fri 1140-1440', 'Sat 0-240', 'Sat 1140-1440', 'Sun 0-240', 'Sun 1140-1440', 'Mon 0-240']);
    expect(show(parseHours('Sat-Thur: 4PM-12MID, Fri: 11AM-12AM'))).toEqual(['SunMonTueWedThuSat 960-1440', 'Fri 660-1440']);
    expect(show(parseHours('Mon,Tues,Fri: 8AM-4:30PM, Wed-Thur: 8AM-4:30PM, 10PM-12MID, Sat: 11AM-4:30PM')))
      .toEqual(['MonTueFri 480-990', 'WedThu 480-990', 'WedThu 1320-1440', 'Sat 660-990']);
  });
  it('reads the typing the layer has: a bare start, spaces, "Sat-11AM", "Wed_Fri", "Mon-FrI"', () => {
    expect(show(parseHours('Mon-Sun: 4:30-11:30PM'))).toEqual(['SunMonTueWedThuFriSat 990-1410']);
    expect(show(parseHours('Mon-Tue: 8AM-4:30PM, Wed: 8AM-4:30PM & 11PM-12MID, Thu-Fri: 8AM-4:30PM & 11-12MID, Sat: 11AM-4:30PM & 11PM-12MID')))
      .toEqual(['MonTue 480-990', 'Wed 480-990', 'Wed 1380-1440', 'ThuFri 480-990', 'ThuFri 1380-1440', 'Sat 660-990', 'Sat 1380-1440']);
    expect(show(parseHours('Sun-Thurs: 4:30PM-11PM, Fr-Sat: 4:30-12:00MID'))).toEqual(['SunMonTueWedThu 990-1380', 'FriSat 990-1440']);
    expect(show(parseHours('Mon- Fri: 6AM- 2AM, Sat-Sun: All-Day'))).toEqual(['MonTueWedThuFri 360-120', 'SunSat 0-1440']);
    expect(show(parseHours('Mon-Tue: 8AM-6PM, Wed-Fri: 8AM-12MID, Sat-11AM-12MID'))).toEqual(['MonTue 480-1080', 'WedThuFri 480-1440', 'Sat 660-1440']);
    expect(show(parseHours('Mon-Tue: 8AM-6PM, Wed_Fri: 8AM-12MID, Sat: 11AM-12MID'))).toEqual(['MonTue 480-1080', 'WedThuFri 480-1440', 'Sat 660-1440']);
    expect(show(parseHours('Mon-FrI: 6PM-8AM, Sat-Sun: 3PM-10AM'))).toEqual(['MonTueWedThuFri 1080-480', 'SunSat 900-600']);
  });
  it('leaves out event days and empty hours', () => {
    expect(parseHours('Event Days: 8AM-12MID').why).toBe('event days only');
    expect(parseHours(' ').why).toBe('no hours');
    expect(parseHours(null).why).toBe('no hours');
  });
  it('reads day ranges', () => {
    expect(parseDays('mon-fri')).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays('thur-mon')).toEqual([0, 1, 4, 5, 6]);
    expect(parseDays('mon-tues,thurs-sat')).toEqual([1, 2, 4, 5, 6]);
    expect(parseDays('someday')).toBe(null);
  });
  it('reads DAY_HOUR_CONCATENATE, and nothing from a field cut off at 256 characters', () => {
    expect(parseDayHour('[{"days": ["mon", "tue"], "start_time": "08:00", "end_time": "18:00"}]\r\n[{"days": ["wed", "thu", "fri"], "start_time": "08:00", "end_time": "00:00"}]'))
      .toEqual([{ days: [1, 2], from: 480, to: 1080 }, { days: [3, 4, 5], from: 480, to: 1440 }]);
    expect(parseDayHour('[{"days":["mon","tue","wed","thu","fri","sat","sun"],"start_time":"00:00","end_time":"23:59"}]'))
      .toEqual([{ days: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 1440 }]);
    expect(parseDayHour('[{"days": ["mon","tue"], "start_time": "08:00", "end_time": "16:30"}]\r\n[{"days": ["wed","thu"], "start_time": "08:00", "end_time": ')).toBe(null);
    expect(parseDayHour('sat')).toBe(null);
  });
  it('covers the quarter hours of a window, past midnight and from Saturday into Sunday', () => {
    expect(windowSlots({ days: [1], from: 480, to: 1080 })).toHaveLength(40);
    const night = windowSlots({ days: [6], from: 1080, to: 480 });
    expect(night).toHaveLength(56);
    expect(night).toContain(at(6, 23, 45));
    expect(night).toContain(at(0, 7, 45));
    expect(night).not.toContain(at(0, 8));
  });
});

describe('a zone\'s week', () => {
  it('a downtown pay station zone (COLORADO ST 401 EC): paid in its hours, free the rest', () => {
    const { slots } = zoneWeek([line('Paystation Zone', 'Mon-Tue: 8AM-6PM, Wed-Fri: 8AM-Midnight, Sat: 11AM-Midnight')]);
    expect(slots[at(1, 9)]).toBe(ST.PAID);
    expect(slots[at(1, 18)]).toBe(ST.FREE);
    expect(slots[at(3, 23, 45)]).toBe(ST.PAID);
    expect(slots[at(6, 10, 45)]).toBe(ST.FREE);
    expect(slots[at(0, 12)]).toBe(ST.FREE);
  });
  it('a Flex permit zone (WILLOW SPRINGS RD 3400 WC): permit by day, free the rest, its weekend too', () => {
    const { slots, uses } = zoneWeek([line('Unrestricted Parking', 'Mon-Fri: 6PM-8AM'), line('Residential Parking Permit', 'Mon-Fri: 8AM-6PM')]);
    expect(uses).toEqual(['Unrestricted Parking', 'Residential Parking Permit']);
    expect(slots[at(2, 10)]).toBe(ST.NO);
    expect(slots[at(2, 19)]).toBe(ST.FREE);
    expect(slots[at(6, 12)]).toBe(ST.FREE);
  });
  it('where two lines of a zone overlap (EL PASO ST 500 SC), the stricter wins', () => {
    const { slots } = zoneWeek([line('Unrestricted Parking', 'Mon-Fri: 12PM-7AM, Sat-Sun: 12MID-10AM'), line('Residential Parking Permit', 'Mon-Fri: 7AM-12MID, Sat-Sun: 10AM-12MID')]);
    expect(slots[at(1, 13)]).toBe(ST.NO);
    expect(slots[at(1, 3)]).toBe(ST.FREE);
  });
  it('"Unrestricted Parking" for part of the week alone (SAN MARCOS ST 61 WC) leaves the rest unknown', () => {
    const { slots } = zoneWeek([line('Unrestricted Parking', 'Mon-Fri: 8PM-7AM, Sat-Sun: 12AM-10AM')]);
    expect(slots[at(1, 21)]).toBe(ST.FREE);
    expect(slots[at(1, 12)]).toBe(ST.UNKNOWN);
  });
  it('event day meters and unreadable hours are left out, with a note; the JSON field stands in for unreadable text', () => {
    const w = zoneWeek([line('Mobile Pay', 'Event Days: 8AM-12MID')]);
    expect(w.uses).toEqual([]);
    expect(w.notes).toEqual(['Mobile Pay: event days only']);
    const j = zoneWeek([line('No Parking', ' ', '[{"days":["sat"],"start_time":"07:00","end_time":"19:00"}]')]);
    expect(j.slots[at(6, 8)]).toBe(ST.NO);
    expect(j.slots[at(5, 8)]).toBe(ST.FREE);
  });
  it('every type in the layer has a meaning', () => {
    for (const t of ['Paystation Zone', 'No Parking', 'Unrestricted Parking', 'Residential Parking Permit', 'Mobile Pay', 'Marked ADA Zone', 'Customer Service Zone',
      'Commercial Service Zone', 'Valet Parking Zone', 'Time Limited Parking', 'Special Reserved', 'Other', 'Passenger Loading Zone', 'Bicycle Parking Zone', 'Bus Stop',
      'Police Only', 'Reserved', 'Pedicab Zone', 'Parking Meter Zone']) expect(USE[t]).toBeTruthy();
  });
});

describe('a side\'s rule, hour by hour', () => {
  const pay = (len, hours) => ({ len, slots: zoneWeek([line('Paystation Zone', hours)]).slots });
  const noParking = (len, hours = 'Mon-Sun: All Day') => ({ len, slots: zoneWeek([line('No Parking', hours)]).slots });
  it('E 6TH ST 101 SC: 68 m of no parking beside 27 m of pay stations and a loading zone is never', () => {
    const csz = { len: 15, slots: zoneWeek([line('Customer Service Zone', 'Mon-Sun: 7AM-7PM'), line('Paystation Zone', 'Wed-Sat: 6PM-12MID')]).slots };
    expect(sideWeek([noParking(68), csz, pay(12, 'Mon-Tue: 8AM-6PM, Wed-Fri: 8AM-12MID, Sat: 11AM-12MID')]).kind).toBe('never');
  });
  it('a pay station side with a short no parking stretch at the corner (NELLIE ST 200 NC) is paid', () => {
    const r = sideWeek([pay(97, 'Mon-Sat: 8AM-12MID, Sun: 1PM-12MID'), noParking(12)]);
    expect(r.kind).toBe('paid');
    expect(weekRules(r.week, ST.PAID, FLAG.PAID)).toEqual([[0, 13, 24, 31, 0, 128], ...[1, 2, 3, 4, 5, 6].map((d) => [d, 8, 24, 31, 0, 128])]);
  });
  it('a permit block by day (Flex) is no parking by day, holidays too, and free the rest', () => {
    const z = { len: 99, slots: zoneWeek([line('Unrestricted Parking', 'Mon-Fri: 6PM-8AM'), line('Residential Parking Permit', 'Mon-Fri: 8AM-6PM')]).slots };
    const r = sideWeek([z]);
    expect(r.kind).toBe('timed');
    expect(weekRules(r.week, ST.NO, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING)).toEqual([1, 2, 3, 4, 5].map((d) => [d, 8, 18, 31, 0, 33]));
  });
  it('a night permit block (Mon-Sun 6PM-8AM) gives one rule a night, past midnight', () => {
    const r = sideWeek([{ len: 80, slots: zoneWeek([line('Residential Parking Permit', 'Mon-Sun: 6PM-8AM')]).slots }]);
    expect(weekRules(r.week, ST.NO, 33)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 18, 8, 31, 0, 33]));
  });
  it('all week no parking reads as never: seven all-day rules', () => {
    const r = sideWeek([noParking(85)]);
    expect(r.kind).toBe('never');
    expect(weekRules(r.week, ST.NO, 33)).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, 33]));
  });
  it('leaves out what CURB can\'t draw: paid by day and permit at night, time limits, unknown hours', () => {
    const hybrid = { len: 80, slots: zoneWeek([line('Residential Parking Permit', 'Mon-Sun: 6PM-8AM'), line('Mobile Pay', 'Mon-Sat: 8AM-6PM, Sun: 1PM-6PM')]).slots };
    expect(sideWeek([hybrid, noParking(6)]).skip).toBe('paid and no parking');   // EVA ST 2100 WC
    const sixth = { len: 61, slots: zoneWeek([line('Time Limited Parking', 'Mon-Sun: 7AM-9PM'), line('No Parking', 'Thur-Sat: 9PM-3AM')]).slots };
    expect(sideWeek([sixth]).skip).toBe('time limited');   // E 6TH ST 401 SC
    const partFree = { len: 78, slots: zoneWeek([line('Unrestricted Parking', 'Mon-Fri: 8PM-7AM, Sat-Sun: 12AM-10AM')]).slots };
    expect(sideWeek([partFree, noParking(6)]).skip).toBe('hours not in the data');   // SAN MARCOS ST 61 WC
  });
  it('a free curb is free, with no rules', () => {
    const r = sideWeek([{ len: 86, slots: zoneWeek([line('Unrestricted Parking', 'Mon-Sun: All Day')]).slots }]);
    expect(r.kind).toBe('free');
    expect(weekRules(r.week, ST.NO, 33)).toEqual([]);
  });
});

describe('CURB rules from a week', () => {
  const week = (...runs) => { const w = new Uint8Array(SLOTS).fill(ST.FREE); for (const [a, b] of runs) for (let i = a; i < b; i++) w[i % SLOTS] = ST.NO; return w; };
  it('cuts a run longer than a day at each midnight: Friday 5 PM to Monday 8 AM', () => {
    expect(weekRules(week([at(5, 17), at(8, 8)]), ST.NO, 33)).toEqual([[0, 0, 24, 31, 0, 33], [1, 0, 8, 31, 0, 33], [5, 17, 24, 31, 0, 33], [6, 0, 24, 31, 0, 33]]);
  });
  it('writes minutes as "H:MM", and a run over Sunday midnight as one rule', () => {
    expect(weekRules(week([at(1, 7, 30), at(1, 8, 30)]), ST.NO, 33)).toEqual([[1, '7:30', '8:30', 31, 0, 33]]);
    expect(weekRules(week([at(6, 22), at(7, 4)]), ST.NO, 33)).toEqual([[6, 22, 4, 31, 0, 33]]);
  });
});

describe('where a zone goes', () => {
  // segment 2018844 (Colorado St, W 4th to W 5th) runs north; 2018779 (W 5th St, Colorado to Lavaca) runs west
  const colorado = [[-97.7448187973563, 30.2665738525177], [-97.7444775745919, 30.2674828221336]];
  const fifth = [[-97.7444775745919, 30.2674828221336], [-97.7455526614559, 30.2678015765222]];
  it('COLORADO ST 401 EC lies 4 m east of its centerline: the right side, as its code says', () => {
    const pl = placeZone([[[-97.7445436178561, 30.2671199850612], [-97.7445529105875, 30.267092756991], [-97.7445706591577, 30.2670425285519], [-97.7445825662091, 30.2670088293755]]], colorado, 'EC');
    expect(pl.geo).toBe('R');
    expect(pl.code).toBe('R');
    expect(pl.dist).toBeGreaterThan(1.5);
    expect(zoneSide(pl)).toEqual({ lr: 'R', by: 'line' });
  });
  it('W 5TH ST 200 SC lies south of a westbound centerline: the left side', () => {
    const pl = placeZone([[[-97.7447882812429, 30.2675036035181], [-97.7448185130715, 30.2675120529005], [-97.744883500166, 30.2675302160672], [-97.7449520583857, 30.2675493762399], [-97.7449821323682, 30.2675577817892]]], fifth, 'SC');
    expect([pl.geo, pl.code]).toEqual(['L', 'L']);
  });
  it('W 17TH ST 300 NC, drawn on the centerline itself, goes on the side its curb code names', () => {
    const pl = placeZone([[[-97.742122027631, 30.2797063904098], [-97.7418090367188, 30.2796173669409]]], [[-97.7412088962677, 30.2794742464806], [-97.7422950082892, 30.2797409925403]], 'NC');
    expect(pl.dist).toBeLessThan(1);
    expect(zoneSide(pl)).toEqual({ lr: 'R', by: 'curb code' });
  });
  it('a line 30 m or more from its centerline is a lot, not a curb', () => {
    expect(zoneSide({ len: 20, dist: 80, share: 1, geo: 'L', code: 'L' })).toBe(null);
    expect(zoneSide({ len: 20, dist: 0.5, share: 0.6, geo: 'L', code: null })).toBe(null);
  });
  it('reads the curb code at the end of BLOCK_NAME', () => {
    expect(curbCode('COLORADO ST 401 EC')).toBe('EC');
    expect(curbCode('W 5TH ST 200 SC ')).toBe('SC');
    expect(curbCode('SOMEWHERE')).toBe(null);
  });
});

describe('blocks', () => {
  it('names streets as people write them', () => {
    expect(streetName('W 5TH ST')).toBe('W 5th St');
    expect(streetName('N LAMAR BLVD')).toBe('N Lamar Blvd');
    expect(streetName('MARTIN LUTHER KING JR BLVD')).toBe('Martin Luther King Jr Blvd');
    expect(streetName('N CAPITAL OF TEXAS HWY SB')).toBe('N Capital of Texas Hwy SB');
    expect(streetName('LBJ WAY')).toBe('LBJ Way');
    expect(streetName('N IH 35 SVRD NB')).toBe('N IH 35 Svrd NB');
    expect(streetName('S MOPAC EXPY SVRD NB')).toBe('S MoPac Expy Svrd NB');
  });
  it('labels a side by its curb code, else by compass; never two sides alike', () => {
    const colorado = [[-97.7448187973563, 30.2665738525177], [-97.7444775745919, 30.2674828221336]];
    expect(sideLabels(colorado, { R: ['EC', 'EC'], L: ['WC'] })).toEqual({ L: 'West side', R: 'East side' });
    expect(sideLabels(colorado, { R: ['EC'] })).toEqual({ L: 'West side', R: 'East side' });
    expect(sideLabels(colorado, { L: ['EC'], R: ['EC'] })).toEqual({ L: 'West side', R: 'East side' });
  });
  it('joins a segment\'s parts that meet, else keeps the longest', () => {
    expect(oneLine([[[0, 0], [0.001, 0]], [[0.001, 0], [0.002, 0]]])).toEqual([[0, 0], [0.001, 0], [0.002, 0]]);
    expect(oneLine([[[0, 0], [0.001, 0]], [[0.005, 0], [0.008, 0]]])).toEqual([[0.005, 0], [0.008, 0]]);
  });
  it('a side is drawn when the City\'s zones cover half its curb, the block less 15 m at each end', () => {
    expect(cover(40, 110)).toBeCloseTo(0.5, 2);
    expect(cover(39, 110)).toBeLessThan(0.5);   // CONGRESS AVE 901 WC: 31 m of pay stations and an 8 m accessible space
    expect(cover(9, 108)).toBeLessThan(0.15);   // LAVACA ST 701 EC: a 9 m no parking stretch alone
    expect(cover(20, 30)).toBeCloseTo(4 / 3, 2);   // a short block: at least half its length
  });
});

describe('holidays and the City\'s facts', () => {
  it('meters stop on the five days of City Code § 12-3-9, no day moved for a weekend', () => {
    expect(meterHolidays(2026)).toEqual({ '2026-01-01': "New Year's Day", '2026-07-04': 'Independence Day', '2026-09-07': 'Labor Day',
      '2026-11-26': 'Thanksgiving Day', '2026-12-25': 'Christmas Day' });
    expect(Object.keys(meterHolidays(2027))).toEqual(['2027-01-01', '2027-07-04', '2027-09-06', '2027-11-25', '2027-12-25']);
    // "the last Thursday in November": in 2028 the 30th, a week after Thanksgiving (a question for the City)
    expect(Object.keys(meterHolidays(2028))).toContain('2028-11-30');
  });
  it('the list runs through 2027; this fails 150 days before it runs out', () => {
    const last = Object.keys(HOLIDAYS).sort().pop();
    expect(last).toBe('2027-12-25');
    expect(Date.now()).toBeLessThan(Date.parse(last) - 150 * 864e5);
  });
  it('holidays stop the paid rules only: no parking rules carry flag 1', () => {
    const z = { len: 99, slots: zoneWeek([line('Residential Parking Permit', 'Mon-Fri: 8AM-5PM')]).slots };
    expect(weekRules(sideWeek([z]).week, ST.NO, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING).every((r) => r[5] & FLAG.NOT_SUSPENDED)).toBe(true);
    const c = cityJson({ bounds: [[30.14, -97.89], [30.46, -97.6]], fetched: { zones: '2026-12-14', streets: '2026-12-14' } });
    expect([c.tz, c.holidayRule, c.kinds, c.fine, c.tow]).toEqual(['America/Chicago', 'all', true, '$50', 'sometimes']);
    expect(c.holidays).toBe(HOLIDAYS);
    expect(c.sources.every((x) => /^https:\/\//.test(x.url) && x.license && x.fetched)).toBe(true);
  });
});
