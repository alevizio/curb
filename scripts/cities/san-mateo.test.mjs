// San Mateo's local preview (scripts/cities/san-mateo.mjs): the signs' words (SignedNoParking_10_2019), the schedule's
// words (StreeSweep_Times, September 2026), the street key, the side a signed piece runs along, the comparison and its
// classes, the blocks, the holidays and the Street View check list, on real values from the City's layers.
import { describe, it, expect } from 'vitest';
import { parseDays, parseWeeks, parseSignTime, parseSweepTime, signRules, scheduleRules, streetKey, streetIndex, signSides, compare,
  CLASSES, mainSign, streetName, addressRange, blockOf, bearing, streetViewUrl, ruleWords, whatToRead, pickChecks,
  HOLIDAYS, HOLIDAYS_LISTED, HOLIDAYS_UNVERIFIED } from './san-mateo.mjs';

describe('the signs\' and the schedule\'s words', () => {
  it('reads days', () => {
    expect(parseDays('THU')).toEqual([4]);
    expect(parseDays('MWF')).toEqual([1, 3, 5]);
    expect(parseDays('M/W/F')).toEqual([1, 3, 5]);
    expect(parseDays('WEDNESDAY')).toEqual([3]);
    expect(parseDays('SPT')).toBe(null);
  });
  it('reads weeks, and leaves "BI-WEEKLY" (every other week) unread', () => {
    expect(parseWeeks('1/3')).toBe(5);
    expect(parseWeeks('2/4')).toBe(10);
    expect(parseWeeks('1st/3rd')).toBe(5);
    expect(parseWeeks('2nd/4th')).toBe(10);
    expect(parseWeeks('WEEKLY')).toBe(31);
    expect(parseWeeks('BI-WEEKLY')).toBe(null);
  });
  it('reads a sign\'s hours, the meridiem said once for the end', () => {
    expect(parseSignTime('7-9 AM')).toEqual([7, 9]);
    expect(parseSignTime('4-6 AM')).toEqual([4, 6]);
    expect(parseSignTime('11-1 PM')).toEqual([11, 13]);
    expect(parseSignTime('12-2 PM')).toEqual([12, 14]);
    expect(parseSignTime('7-7:30 AM')).toEqual([7, '7:30']);
    expect(parseSignTime('8 to 10')).toBe(null);
  });
  it('reads the schedule\'s sweep times', () => {
    expect(parseSweepTime('5:00am to 7:00am')).toEqual([5, 7]);
    expect(parseSweepTime('NOON to 2:00pm')).toEqual([12, 14]);
    expect(parseSweepTime('11:30am to 2:00pm')).toEqual(['11:30', 14]);
    expect(parseSweepTime('8:30am to 10:30am')).toEqual(['8:30', '10:30']);
    expect(parseSweepTime(' ')).toBe(null);
  });
  it('turns a real sign and a real schedule record into rules', () => {
    expect(signRules({ Route: '10B', Day_: 'THU', Week: '2/4', Time_: '8-10 AM', ST_NAME: 'STUDIO', Type: 'CIR' })).toEqual([[4, 8, 10, 10, 0, 0]]);
    expect(signRules({ Route: 'DT', Day_: 'MWF', Week: 'WEEKLY', Time_: '4-6 AM' })).toEqual([[1, 4, 6, 31, 0, 0], [3, 4, 6, 31, 0, 0], [5, 4, 6, 31, 0, 0]]);
    expect(scheduleRules({ NEW_DAY: 'TUESDAY', NEW_WEEK: '1st/3rd', SWEEP_TIME: '7:00am to 9:00am' })).toEqual([[2, 7, 9, 5, 0, 0]]);
    expect(scheduleRules({ NEW_DAY: 'SATURDAY', NEW_WEEK: 'BI-WEEKLY', SWEEP_TIME: '3:00am to 7:00am' })).toBe(null);
  });
});

describe('streetKey: one key for the signs, the parcels and the centerline', () => {
  it('drops the direction and the type, and leading zeros', () => {
    expect(streetKey('S CLAREMONT', 'ST')).toBe('CLAREMONT');
    expect(streetKey('CLAREMONT ST N')).toBe('CLAREMONT');
    expect(streetKey('01ST AVE')).toBe('1ST');
    expect(streetKey('1ST', 'AVE')).toBe('1ST');
    expect(streetKey('EL CAMINO REAL', ' ')).toBe('EL CAMINO REAL');
    expect(streetKey('N BAYSHORE BLVD')).toBe(streetKey('BAYSHORE', 'BLVD'));
  });
});

describe('signSides and compare', () => {
  // A centerline drawn west to east, and a signed piece 9 m north of it (the layer draws signs along the curb).
  const street = { key: 'RAMONA', properties: {}, geometry: { type: 'LineString', coordinates: [[-122.3300, 37.5600], [-122.3280, 37.5600]] } };
  const other = { key: 'POPLAR', properties: {}, geometry: { type: 'LineString', coordinates: [[-122.3300, 37.5601], [-122.3280, 37.5601]] } };
  const nearest = streetIndex([street, other]);
  const sign = (lat) => ({ geometry: { type: 'LineString', coordinates: [[-122.3297, lat], [-122.3283, lat]] } });
  it('puts a signed piece on the side of its own street it runs along', () => {
    expect(signSides(sign(37.56008), 'RAMONA', nearest)).toEqual([expect.objectContaining({ si: 0, side: 'L' })]);   // north of a west-east line: left
    expect(signSides(sign(37.55992), 'RAMONA', nearest)).toEqual([expect.objectContaining({ si: 0, side: 'R' })]);
    expect(signSides(sign(37.5603), 'RAMONA', nearest)).toEqual([]);                                                   // 33 m off: no side
  });
  it('gives each side a point of the sign\'s own line, in its middle, to look at', () => {
    const [{ at, n }] = signSides(sign(37.56008), 'RAMONA', nearest);
    expect(n).toBeGreaterThan(20);
    expect(at[1]).toBe(37.56008);                                                                                       // on the sign, not the centerline
    expect(at[0]).toBeGreaterThan(-122.3292);
    expect(at[0]).toBeLessThan(-122.3288);
  });
  it('compares a sign with today\'s schedule: days and weeks first, then hours', () => {
    const s = [[2, 7, 9, 5, 0, 0]];
    expect(compare(s, [[2, 7, 9, 5, 0, 0]])).toBe('agree');
    expect(compare(s, [[2, 9, 11, 5, 0, 0]])).toBe('hours differ');
    expect(compare(s, [[4, 7, 9, 5, 0, 0]])).toBe('days differ');
    expect(compare(s, [[2, 7, 9, 10, 0, 0]])).toBe('days differ');
    expect(compare(s, null)).toBe('no schedule');
  });
  it('names the four classes', () => {
    expect(Object.values(CLASSES)).toEqual(['same as today', 'same days, other hours', 'other days or weeks', 'no parcel to compare']);
    // downtown: the 2019 sign "DT, MWF, WEEKLY, 4-6 AM" against today's "DT M/W/F WEEKLY 3:00am to 5:00am"
    const dt = signRules({ Day_: 'MWF', Week: 'WEEKLY', Time_: '4-6 AM' });
    expect(CLASSES[compare(dt, scheduleRules({ NEW_DAY: 'M/W/F', NEW_WEEK: 'WEEKLY', SWEEP_TIME: '3:00am to 5:00am' }))]).toBe('same days, other hours');
  });
  it('keeps the reading carried by the most points when two signs reach one side (19th Ave)', () => {
    const r15A = [[5, 7, 9, 5, 0, 0]], r15B = [[5, 7, 9, 10, 0, 0]];
    const { main, others } = mainSign([
      { route: '15A', rules: r15A, n: 4, at: [0, 0] },
      { route: '15B', rules: r15B, n: 40, at: [1, 1] },
      { route: '15B', rules: r15B, n: 21, at: [2, 2] },
    ]);
    expect(main).toEqual(expect.objectContaining({ route: '15B', n: 61, at: [1, 1] }));
    expect(others.map((o) => o.route)).toEqual(['15A']);
  });
});

describe('blocks', () => {
  it('writes the street as the City does', () => {
    expect(streetName('S EL CAMINO REAL')).toBe('S El Camino Real');
    expect(streetName('ALAMEDA DE LAS PULGAS')).toBe('Alameda de las Pulgas');
    expect(streetName('19TH AVE')).toBe('19th Ave');
    expect(streetName('N B ST')).toBe('N B St');
  });
  it('reads a segment\'s house numbers and its odd side (Crystal Springs Rd, ST-546)', () => {
    expect(addressRange({ FR_ADD_L: '601', TO_ADD_L: '651', FR_ADD_R: '600', TO_ADD_R: '650' })).toEqual({ n: [600, 651], o: 'L', L: [601, 651], R: [600, 650] });
    expect(addressRange({ FR_ADD_L: '0', TO_ADD_L: ' ', FR_ADD_R: '0', TO_ADD_R: ' ' })).toEqual({ L: [], R: [] });
    expect(blockOf([1001, 1039])).toBe('the 1000 block');
    expect(blockOf([])).toBe(null);
  });
});

describe('the holidays', () => {
  it('keeps the City\'s calendar and marks the rest as unverified, every one on a weekday', () => {
    expect(HOLIDAYS_LISTED['2026-07-03']).toBe('Independence Day (observed)');   // July 4, 2026 is a Saturday
    expect(HOLIDAYS_LISTED['2027-01-01']).toBe("New Year's Day");
    expect(Object.keys(HOLIDAYS_LISTED).filter((d) => d in HOLIDAYS_UNVERIFIED)).toEqual([]);
    expect(Object.keys(HOLIDAYS)).toHaveLength(Object.keys(HOLIDAYS_LISTED).length + Object.keys(HOLIDAYS_UNVERIFIED).length);
    for (const d of Object.keys(HOLIDAYS)) expect([1, 2, 3, 4, 5]).toContain(new Date(d + 'T12:00:00Z').getUTCDay());
    for (const y of ['2026', '2027']) expect(Object.keys(HOLIDAYS).filter((d) => d.startsWith(y)).length).toBeGreaterThanOrEqual(11);
  });
});

describe('the Street View check list', () => {
  it('puts the 2019 sign and today\'s schedule in words', () => {
    expect(ruleWords([[1, 4, 6, 31, 0, 0], [3, 4, 6, 31, 0, 0], [5, 4, 6, 31, 0, 0]])).toBe('Monday, Wednesday and Friday, every week, 4 AM to 6 AM');
    expect(ruleWords([[4, 11, 13, 10, 0, 0]])).toBe('Thursday, 2nd and 4th, 11 AM to 1 PM');
    expect(ruleWords([[2, 7, '7:30', 5, 0, 0]])).toBe('Tuesday, 1st and 3rd, 7 AM to 7:30 AM');
    const sign = [[4, 7, 9, 5, 0, 0]];
    expect(whatToRead(sign, [[4, 5, 7, 5, 0, 0]])).toMatch(/^The hours: 7 AM to 9 AM \(2019\) or 5 AM to 7 AM \(today\)\? Both say Thursday, 1st and 3rd\./);
    expect(whatToRead(sign, [[3, 7, 9, 5, 0, 0]])).toMatch(/^The day and weeks: Thursday, 1st and 3rd, 7 AM to 9 AM \(2019\) or Wednesday/);
    expect(whatToRead(sign, sign)).toMatch(/^Control/);
    expect(whatToRead(sign, null, [[3, 5, 7, 5, 0, 0]])).toMatch(/^Is there a sign\?.*the other side's schedule today is Wednesday/);
  });
  it('opens Street View facing the curb of the side', () => {
    const eastward = [[-122.33, 37.56], [-122.32, 37.56]];
    expect(Math.round(bearing(eastward))).toBe(90);
    expect(streetViewUrl([-122.325, 37.5601], 90, 'L')).toBe('https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=37.560100,-122.325000&heading=0&pitch=0&fov=90');
    expect(streetViewUrl([-122.325, 37.5599], 90, 'R')).toContain('heading=180');
  });
  it('picks each group\'s quota, one side per street, spread out', () => {
    const c = (key, group, street, x, y, rank = 0) => ({ key, group, street, xy: [x, y], rank });
    const picked = pickChecks([
      c('a', 'g1', 'A St', 0, 0, 2), c('b', 'g1', 'B St', 10, 0), c('c', 'g1', 'C St', 5000, 0),
      c('d', 'g2', 'A St', 2500, 0), c('e', 'g2', 'E St', 2400, 3000), c('f', 'g3', 'F St', 0, 1),
    ], { g1: 2, g2: 1, g3: 0 });
    expect(picked.map((p) => p.key)).toEqual(['a', 'c', 'e']);   // the best ranked first, then the farthest; A St once; g3 none
  });
});
