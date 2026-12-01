// The curb rules build (scripts/build-curb-limits.mjs): the geometry join that puts a Digital Curb zone or a meter on a curb side
// (its side_of_street is only ever E or W), reading the two feeds' times, days, limits and permit areas, a meter post's current
// schedule, and the data file's promises.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { sideOf, lineMid, minutesOf, dayMask, limitMinutes, permitAreas, mergeDays, postSchedule, zoneWindows } from './build-curb-limits.mjs';

// Valencia St, 900 block (yhqp-riqs cnn 13069000): digitized southward, so its right (R) is the West side, as DataSF says
const VALENCIA = [[-122.421117540189, 37.756902008899], [-122.42104114151, 37.756101806601]];

describe('sideOf: a point against the CNN centerline, in its digitized direction', () => {
  it('right of the way the line was drawn is R (cnnrightleft), left is L', () => {
    expect(sideOf(VALENCIA, [-122.42118, 37.7565]).side).toBe('R');   // west of a southbound line
    expect(sideOf(VALENCIA, [-122.42098, 37.7565]).side).toBe('L');   // east
    const north = [...VALENCIA].reverse();
    expect(sideOf(north, [-122.42118, 37.7565]).side).toBe('L');      // the same point, the line drawn the other way
  });
  it('can\'t tell on the line itself, and refuses another street 40 m off', () => {
    expect(sideOf(VALENCIA, lineMid(VALENCIA)).side).toBe(null);
    const far = sideOf(VALENCIA, [-122.4204, 37.7565]);
    expect(far.side).toBe(null);
    expect(far.d).toBeGreaterThan(40);
  });
  it('uses the nearest segment of a bent line', () => {
    const bent = [[-122.44, 37.76], [-122.44, 37.761], [-122.439, 37.761]];   // north, then east
    expect(sideOf(bent, [-122.4395, 37.76095]).side).toBe('R');              // south of the eastbound leg
    expect(sideOf(bent, [-122.44005, 37.7605]).side).toBe('L');              // west of the northbound leg
  });
});

describe('reading the feeds', () => {
  it('times: qq7v "9:00" / "24:00", wntw "800" / "2359" (the day\'s end)', () => {
    expect(minutesOf('9:00')).toBe(540);
    expect(minutesOf('24:00')).toBe(1440);
    expect(minutesOf('800')).toBe(480);
    expect(minutesOf('2359')).toBe(1440);
    expect(minutesOf('0')).toBe(0);
    expect(minutesOf('25:00')).toBe(null);
    expect(minutesOf('')).toBe(null);
  });
  it('days: days_of_week_int_list digits, 0 = Sunday', () => {
    expect(dayMask('12345')).toBe(62);
    expect(dayMask('20')).toBe(5);       // "tue,sun"
    expect(dayMask('')).toBe(0);
  });
  it('limits: hours or minutes, never the citywide 72 hours', () => {
    expect(limitMinutes('2', 'hour')).toBe(120);
    expect(limitMinutes('10', 'minute')).toBe(10);
    expect(limitMinutes('30', 'min')).toBe(30);
    expect(limitMinutes('72', 'hour')).toBe(null);
    expect(limitMinutes('4', 'NONE')).toBe(null);
  });
  it('permit areas from vehicle_type', () => {
    expect(permitAreas('residential permit s')).toEqual(['S']);
    expect(permitAreas('residential permit aa, residential permit y')).toEqual(['AA', 'Y']);
    expect(permitAreas('NONE')).toEqual([]);
  });
  it('merges the same window across days into one mask', () => {
    const one = (d, from, to, limit) => ({ mask: 1 << d, from, to, limit });
    expect(mergeDays([one(1, 600, 1260, 120), one(2, 600, 1260, 120), one(5, 480, 1260, 120), one(4, 600, 1260, 120)], ['from', 'to', 'limit']))
      .toEqual([[22, 600, 1260, 120], [32, 480, 1260, 120]]);
  });
});

describe('a meter post\'s current schedule (qq7v-hds4)', () => {
  const row = (o) => ({ startdate: '2026-11-10T00:00:00.000', enddate: '2200-12-31T00:00:00.000', ...o });
  it('paid = OP and ALT (rate, limit; a day or more is none), TOW windows apart, PRE and FREE left out', () => {
    const rows = [
      row({ dayofweek: 'Mo', starttime: '4:30', endtime: '8:00', scheduletype: 'PRE', timelimitminutes: '30' }),
      row({ dayofweek: 'Mo', starttime: '8:00', endtime: '12:00', scheduletype: 'OP', hourlyrate: '2.25', timelimitminutes: '30' }),
      row({ dayofweek: 'Mo', starttime: '15:00', endtime: '18:00', scheduletype: 'ALT', hourlyrate: '2.5', timelimitminutes: '240' }),
      row({ dayofweek: 'Tu', starttime: '8:00', endtime: '12:00', scheduletype: 'OP', hourlyrate: '2.25', timelimitminutes: '30' }),
      row({ dayofweek: 'Sa', starttime: '9:00', endtime: '18:00', scheduletype: 'OP', hourlyrate: '1', timelimitminutes: '1440' }),
      row({ dayofweek: 'Mo', starttime: '6:30', endtime: '10:00', scheduletype: 'TOW' }),
      row({ dayofweek: 'Mo', starttime: '18:00', endtime: '24:00', scheduletype: 'FREE' }),
    ];
    expect(postSchedule(rows, '2026-12-01')).toEqual({
      paid: [[6, 480, 720, 225, 30], [2, 900, 1080, 250, 240], [64, 540, 1080, 100, 0]],
      tow: [[2, 390, 600]],
    });
  });
  it('only the newest version in force today; none when nothing is paid', () => {
    const old = row({ startdate: '2025-01-01T00:00:00.000', dayofweek: 'Mo', starttime: '9:00', endtime: '18:00', scheduletype: 'OP', hourlyrate: '2', timelimitminutes: '240' });
    const cur = row({ dayofweek: 'Mo', starttime: '9:00', endtime: '18:00', scheduletype: 'OP', hourlyrate: '3.5', timelimitminutes: '240' });
    const next = row({ startdate: '2027-01-01T00:00:00.000', dayofweek: 'Mo', starttime: '9:00', endtime: '20:00', scheduletype: 'OP', hourlyrate: '9', timelimitminutes: '240' });
    expect(postSchedule([old, cur, next], '2026-12-01').paid).toEqual([[2, 540, 1080, 350, 240]]);
    expect(postSchedule([row({ dayofweek: 'Mo', starttime: '0:00', endtime: '24:00', scheduletype: 'FREE' })], '2026-12-01')).toBe(null);
  });
});

describe('a time-limited zone\'s windows (wntw-x37e)', () => {
  // Guerrero St, east side, 15th to 16th (zone 84e3cc99, 1-Dec-2026): split around the Mon/Tue/Thu and Wed sweeps
  const P = (days, s, e, stay, unit = 'hour', o = {}) => ({ days_of_week_int_list: days, time_start_num: s, time_end_num: e, max_stay: stay, max_stay_unit: unit, start_date: '2025-01-01T00:00:00.000', end_date: '2200-12-31', ...o });
  it('keeps the limits, drops the 72 hour rule, merges the days', () => {
    const rows = [P('124', '1000', '2100', '2'), P('3', '1000', '2100', '2'), P('5', '800', '2100', '2'), P('12345', '2100', '2359', '72'), P('06', '0', '2359', '72')];
    expect(zoneWindows(rows, '2026-12-01')).toEqual([[30, 600, 1260, 120], [32, 480, 1260, 120]]);
  });
  it('leaves out a policy not in force today', () => {
    expect(zoneWindows([P('12345', '800', '1800', '1', 'hour', { start_date: '2027-01-01T00:00:00.000' })], '2026-12-01')).toEqual([]);
  });
});

describe('data/curb-limits.json', () => {
  const D = JSON.parse(readFileSync(new URL('../data/curb-limits.json', import.meta.url), 'utf8'));
  it('joins nearly every zone and meter on CURB\'s blocks, and the meters\' parity agrees with the geometry', () => {
    expect(D._meta.zone_join_pct).toBeGreaterThan(90);
    expect(D._meta.post_join_pct).toBeGreaterThan(90);
    expect(D._meta.parity_agree_pct).toBeGreaterThan(95);
  });
  it('every entry points at a rule of a known kind', () => {
    for (const sides of Object.values(D.b)) for (const [lr, list] of Object.entries(sides)) {
      expect(['L', 'R']).toContain(lr);
      for (const [i, f] of list) { expect(['t', 'm']).toContain(D.r[i].k); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(100); }
    }
  });
});
