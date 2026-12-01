// The Curb Lab policy classifier behind the Boston map's layers (scripts/cities/boston-curbs.mjs).
import { describe, it, expect } from 'vitest';
import { classifyPolicy, apiCurbKind } from './boston-curbs.mjs';

const ALL = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], WEEK = ['mon', 'tue', 'wed', 'thu', 'fri'];
const rule = (activity, o = {}) => ({ activity, user_classes: null, user_classes_except: null, purposes: null, max_stay: null, max_stay_unit: null, ...o });
const span = (o = {}) => ({ days_of_week: ALL, time_of_day_start: null, time_of_day_end: null, months: null, weeks_of_month: null, designated_period: null, ...o });
const policy = (rules, time_spans = [span()], o = {}) => ({ name: null, rules, time_spans, rates: null, ...o });

describe('resident permit curbs', () => {
  it('reads "no parking except resident permit" as residents only', () => {
    expect(classifyPolicy(policy([rule('no parking', { user_classes_except: ['resident_permit'] })])))
      .toEqual([['permit', { max: null, only: true, when: 'Every day, all day' }]]);
  });
  it('keeps the time limit for everyone else on a residents exempt sign', () => {
    const p = policy([rule('parking', { user_classes: ['resident_permit'] }), rule('parking', { max_stay: 2, max_stay_unit: 'hour' })],
      [span({ days_of_week: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'], time_of_day_start: '08:00', time_of_day_end: '18:00' })]);
    expect(classifyPolicy(p)).toEqual([['permit', { max: 120, only: false, when: 'Mon to Sat, 8 AM to 6 PM' }]]);
  });
  it('reads the other encoding, "parking 2 hours except resident permit", the same way', () => {
    const p = policy([rule('parking', { max_stay: 2, max_stay_unit: 'hour', user_classes_except: ['resident_permit'] })]);
    expect(classifyPolicy(p)[0]).toEqual(['permit', { max: 120, only: false, when: 'Every day, all day' }]);
  });
});

describe('accessible, loading and short term curbs', () => {
  it('reads "no parking except accessible" as accessible parking', () => {
    expect(classifyPolicy(policy([rule('no parking', { user_classes_except: ['accessible'] }), rule('parking', { user_classes: ['accessible'] })])))
      .toEqual([['accessible', { when: 'Every day, all day' }]]);
  });
  it('sorts loading zones by who may use them', () => {
    const who = (users) => classifyPolicy(policy([rule('loading', { user_classes: users, max_stay: 15, max_stay_unit: 'minute' })]))[0][1].who;
    expect([who(['commercial_vehicle']), who(['truck']), who(['bus']), who(['rideshare']), who(null)]).toEqual(['commercial', 'commercial', 'bus', 'rideshare', 'passenger']);
  });
  it('reads "no parking except commercial vehicles" or "except buses" as their loading zones', () => {
    expect(classifyPolicy(policy([rule('no parking', { user_classes_except: ['commercial_vehicle'] })]))[0]).toEqual(['loading', { who: 'commercial', when: 'Every day, all day' }]);
    const school = policy([rule('no parking', { user_classes_except: ['bus'] })],
      [span({ days_of_week: WEEK, time_of_day_start: '07:00', time_of_day_end: '16:00', designated_period: 'school days' })]);
    expect(classifyPolicy(school)).toEqual([['loading', { who: 'bus', when: 'School days: Mon to Fri, 7 AM to 4 PM' }]]);
  });
  it('puts valet curbs with loading', () => {
    expect(classifyPolicy(policy([rule('no parking', { user_classes_except: ['valet'] }), rule('parking', { user_classes: ['valet'], max_stay: 10, max_stay_unit: 'minute' })])))
      .toEqual([['loading', { who: 'valet', when: 'Every day, all day' }]]);
  });
  it('splits free time limited parking: 30 minutes or less is short term, longer is a time limit', () => {
    const free = (n, unit) => classifyPolicy(policy([rule('parking', { max_stay: n, max_stay_unit: unit })]))[0];
    expect(free(30, 'minute')).toEqual(['loading', { who: 'short', max: 30, when: 'Every day, all day' }]);
    expect(free(2, 'hour')).toEqual(['limit', { max: 120, when: 'Every day, all day' }]);
  });
});

describe('paid parking', () => {
  it('leaves out a motorcycle meter, which is not what a car pays', () => {
    const p = policy([rule('parking', { user_classes: ['motorcycle'], max_stay: 12, max_stay_unit: 'hour' })],
      [span({ days_of_week: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'], time_of_day_start: '08:00', time_of_day_end: '20:00' })],
      { rates: [{ rate: 50, rate_unit: 'hour' }] });
    expect(classifyPolicy(p)).toEqual([]);
  });
  it('keeps the hourly rate, the time limit and the ParkBoston zone', () => {
    const p = policy([rule('parking', { max_stay: 2, max_stay_unit: 'hour' })], [span({ time_of_day_start: '08:00', time_of_day_end: '20:00' })],
      { name: 'Park Boston Zone ID 4123', rates: [{ rate: 200, rate_unit: 'hour' }] });
    expect(classifyPolicy(p)).toEqual([['paid', { rate: 2, max: 120, when: 'Every day, 8 AM to 8 PM', zone: '4123' }]]);
  });
});

describe('no stopping, snow emergency, and what is left out', () => {
  it('reads a bus stop as no stopping at any time', () => {
    expect(classifyPolicy(policy([rule('no stopping', { purposes: ['bus_stop'] })], null)))
      .toEqual([['nostop', { stop: true, why: 'bus stop', when: '' }]]);
  });
  it('says "any time" (an empty when) for a rule posted every day, all day', () => {
    expect(classifyPolicy(policy([rule('no stopping')]))).toEqual([['nostop', { stop: true, when: '' }]]);
  });
  it('keeps the hours of a rush hour rule', () => {
    const p = policy([rule('no stopping')], [span({ days_of_week: WEEK, time_of_day_start: '07:00', time_of_day_end: '09:00' })]);
    expect(classifyPolicy(p)).toEqual([['nostop', { stop: true, when: 'Mon to Fri, 7 AM to 9 AM' }]]);
  });
  it('puts snow emergency signs on their own layer', () => {
    expect(classifyPolicy(policy([rule('no parking')], [span({ designated_period: 'snow emergency' })]))).toEqual([['snow', {}]]);
  });
  it('leaves street cleaning signs to the schedule, and skips hydrants and unreadable signs', () => {
    expect(classifyPolicy(policy([rule('no parking')], [span({ weeks_of_month: [1, 3], time_of_day_start: '08:00', time_of_day_end: '12:00' })]))).toEqual([]);
    expect(classifyPolicy(policy([rule('no stopping', { purposes: ['fire_hydrant'] })], null))).toEqual([]);
    expect(classifyPolicy(policy([rule('unusable image')]))).toEqual([]);
  });
});

// Policies as the Curbs API (/v1) serves them since 13-Nov-2026, trimmed to the fields read (cds-v1-policies.json, 1-Dec-2026).
describe('the Curbs API since 13-Nov-2026 (apiCurbKind)', () => {
  const v1 = (purposes, t) => ({ curb_policy_id: 'x', rules: [rule('no parking', { purposes })], rates: null,
    time_spans: [span({ days_of_week: [t.day], time_of_day_start: t.from, time_of_day_end: t.to, weeks_of_month: t.weeks || null, months: t.months || null })] });
  const APR_NOV = [4, 5, 6, 7, 8, 9, 10, 11];
  it('reads "No parking: Friday; weeks 1, 3; April to November; 1 to 5 PM" as street cleaning', () => {
    expect(apiCurbKind([v1(null, { day: 'fri', from: '13:00', to: '17:00', weeks: [1, 3], months: APR_NOV })])).toBe('sweeping');
  });
  it('keeps an overnight sweep with a season and no weeks as street cleaning', () => {
    expect(apiCurbKind([v1(null, { day: 'tue', from: '00:01', to: '07:00', months: APR_NOV.slice(1) })])).toBe('sweeping');
  });
  it('reads a sweeping window in an emergency-use area as street cleaning, and a plain one there as emergency use', () => {
    expect(apiCurbKind([v1(['emergency_use'], { day: 'thu', from: '12:00', to: '16:00', weeks: [1, 3] })])).toBe('sweeping');
    expect(apiCurbKind([v1(['emergency_use'], { day: 'sun', from: '00:01', to: '07:00' })])).toBe('emergencyUse');
  });
  it('reads "No parking: Wednesday; 5 to 7 AM" as a plain no parking window', () => {
    expect(apiCurbKind([v1(null, { day: 'wed', from: '05:00', to: '07:00' })])).toBe('noParking');
  });
  it('says other for a meter, a permit or a time limit, the signs the API dropped, and noPolicy for none', () => {
    const meter = policy([rule('parking', { max_stay: 2, max_stay_unit: 'hour' })], [span()], { rates: [{ rate: 200, rate_unit: 'hour' }] });
    const permit = policy([rule('no parking', { user_classes_except: ['resident_permit'] })]);
    expect([apiCurbKind([meter]), apiCurbKind([permit]), apiCurbKind([])]).toEqual(['other', 'other', 'noPolicy']);
  });
});
