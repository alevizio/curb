// scripts/cities/winter.mjs: the switch for a city's winter rule (data/<id>/winter.json).
import { describe, it, expect } from 'vitest';
import { comingNight, switchTo, setNight, pauseNights } from './winter.mjs';
import '../../lib/city-configs.js';

const city = { tz: 'America/Chicago', winter: { from: '2026-11-15', to: '2027-03-15', start: 1, end: 7 } };

describe('the winter switch', () => {
  it('turns it on from the coming night: tonight\'s window, or this morning\'s while it is open', () => {
    expect(comingNight(Date.parse('2026-11-30T22:00:00Z'), city)).toBe('2026-12-01');   // 4 PM: tonight's window is Dec 1
    expect(comingNight(Date.parse('2026-12-01T09:00:00Z'), city)).toBe('2026-12-01');   // 3 AM: still that night
    expect(comingNight(Date.parse('2026-12-01T13:30:00Z'), city)).toBe('2026-12-02');   // 7:30 AM: the next one
  });
  it('writes the state, the first night, when and why', () => {
    const now = Date.parse('2026-11-30T22:10:00Z');
    expect(switchTo('on', { now, city, reason: 'Madison called its first plowing.' }))
      .toEqual({ state: 'on', from: '2026-12-01', at: '2026-11-30T22:10:00.000Z', reason: 'Madison called its first plowing.' });
    expect(switchTo('paused', { now, city })).toEqual({ state: 'paused', at: '2026-11-30T22:10:00.000Z' });
    expect(switchTo('waiting', { now, city })).toEqual({ state: 'waiting' });
    expect(switchTo('on', { now: Date.parse('2026-11-10T18:00:00Z'), city }).from).toBe('2026-11-15');   // switched on early
  });
  it('refuses a first night outside the season, a bad state, or a city without the rule', () => {
    expect(() => switchTo('on', { from: '2026-11-01', city })).toThrow(/outside the season/);
    expect(() => switchTo('on', { from: 'tomorrow', city })).toThrow(/YYYY-MM-DD/);
    expect(() => switchTo('enforced', { city })).toThrow(/state must be/);
    expect(() => switchTo('on', { city: { tz: 'America/Chicago' } })).toThrow(/no winter rule/);
  });
});

describe('the switch for a declared rule (Toronto\'s snow routes: all day while the City declares it)', () => {
  const toronto = { tz: 'America/Toronto', winter: { from: '2026-11-01', to: '2027-04-30', start: 0, end: 24, declared: true } };
  it('turns on from the day it is switched, and off when the City ends it', () => {
    const now = Date.parse('2027-01-26T23:30:00Z');   // 6:30 PM Jan 26 in Toronto
    expect(comingNight(now, toronto)).toBe('2027-01-26');
    expect(switchTo('on', { now, city: toronto, reason: 'Toronto declared a Major Snowstorm Condition.' }))
      .toEqual({ state: 'on', from: '2027-01-26', at: '2027-01-26T23:30:00.000Z', reason: 'Toronto declared a Major Snowstorm Condition.' });
    expect(switchTo('on', { now, city: toronto, from: '2027-01-27' }).from).toBe('2027-01-27');   // declared from tomorrow
    expect(switchTo('waiting', { now, city: toronto })).toEqual({ state: 'waiting' });
    expect(() => switchTo('on', { now, city: toronto, from: '2027-05-02' })).toThrow(/outside the season/);
  });
});

describe('the switch for a declared sequence of days (Minneapolis\'s snow emergency)', () => {
  const mpls = { tz: 'America/Chicago', winter: { from: '2026-11-01', to: '2027-04-30', start: 21, end: 8, declared: true, sequence: [{ from: 21, to: 8 }, { from: 8, to: 20 }, { from: 8, to: 20 }] } };
  it('turns on from Day 1, by default the day it is declared, even after 8 AM; off when the City ends it', () => {
    const now = Date.parse('2026-12-15T21:12:00Z');   // 3:12 PM Dec 15 in Minneapolis
    expect(switchTo('on', { now, city: mpls, reason: 'Minneapolis declared a snow emergency.' }))
      .toEqual({ state: 'on', from: '2026-12-15', at: '2026-12-15T21:12:00.000Z', reason: 'Minneapolis declared a snow emergency.' });
    expect(switchTo('on', { now: Date.parse('2026-12-16T05:30:00Z'), city: mpls }).from).toBe('2026-12-15');   // 11:30 PM, still Dec 15
    expect(switchTo('on', { now, city: mpls, from: '2026-12-16' }).from).toBe('2026-12-16');   // declared for tomorrow
    expect(switchTo('waiting', { now, city: mpls })).toEqual({ state: 'waiting' });
  });
});

describe('a night set by hand (a per night city: city.json winter.nightly)', () => {
  const tr = { tz: 'America/Toronto', winter: { from: '2026-11-15', to: '2027-04-15', start: 1, end: 7, declared: true, nightly: { default: 'off', zones: ['A', 'B', 'C'] } } };
  const ott = { tz: 'America/Toronto', winter: { from: '2026-11-15', to: '2027-04-01', start: 0, end: 24, declared: true, nightly: { default: 'off', windows: { overnight: [19, 7], daytime: [10, 19] } } } };
  const now = Date.parse('2026-12-08T23:00:00Z');
  it('sets a night with its zones or window and the City\'s words, marked by hand, and clears it back to the City\'s source', () => {
    const f1 = setNight({ nights: {} }, { iso: '2026-12-09', state: 'on', zones: 'c,A', words: '8 décembre : zones A et C', now, city: tr });
    expect(f1).toEqual({ nights: { '2026-12-09': { state: 'on', zones: ['A', 'C'], words: '8 décembre : zones A et C', at: '2026-12-08T23:00:00.000Z', hand: true } } });
    expect(setNight(f1, { iso: '2026-12-09', state: 'clear', now, city: tr })).toEqual({ nights: {} });
    expect(setNight({ nights: {} }, { iso: '2027-01-15', state: 'on', windows: 'overnight', now, city: ott }).nights['2027-01-15'])
      .toMatchObject({ state: 'on', windows: ['overnight'], hand: true });
    expect(setNight({ nights: {} }, { iso: '2026-12-09', state: 'lifted', now, city: tr }).nights['2026-12-09']).toMatchObject({ state: 'lifted', hand: true });
    // old nights go; a pause by hand stays
    const old = { state: 'paused', reason: 'Held.', nights: { '2026-11-20': { state: 'on', hand: true } } };
    expect(setNight(old, { iso: '2026-12-09', state: 'on', now, city: tr })).toMatchObject({ state: 'paused', reason: 'Held.', nights: { '2026-12-09': { state: 'on' } } });
    expect(Object.keys(setNight(old, { iso: '2026-12-09', state: 'on', now, city: tr }).nights)).toEqual(['2026-12-09']);
  });
  it('refuses a night outside the season, a zone or window the city doesn\'t have, a bad state, the switch\'s own states', () => {
    expect(() => setNight({}, { iso: '2027-05-01', state: 'on', city: tr })).toThrow(/outside the season/);
    expect(() => setNight({}, { iso: 'tonight', state: 'on', city: tr })).toThrow(/YYYY-MM-DD/);
    expect(() => setNight({}, { iso: '2026-12-09', state: 'on', zones: 'D', city: tr })).toThrow(/no zone "D"/);
    expect(() => setNight({}, { iso: '2026-12-09', state: 'on', windows: 'evening', city: ott })).toThrow(/no window "evening"/);
    expect(() => setNight({}, { iso: '2026-12-09', state: 'maybe', city: tr })).toThrow(/on, lifted, pending or clear/);
    expect(() => setNight({}, { iso: '2026-12-09', state: 'on', city })).toThrow(/no per night winter rule/);
    expect(() => switchTo('on', { city: tr })).toThrow(/calls each night/);
  });
  it('pauses all of it by hand, and resumes', () => {
    const p = pauseNights({ nights: { '2026-12-09': { state: 'on' } } }, { pause: true, reason: 'The City suspended the ban.', now });
    expect(p).toEqual({ state: 'paused', at: '2026-12-08T23:00:00.000Z', reason: 'The City suspended the ban.', nights: { '2026-12-09': { state: 'on' } } });
    expect(pauseNights(p, { pause: false })).toEqual({ nights: { '2026-12-09': { state: 'on' } } });
  });
});

// A city's side-switching nights are listed ahead (Madison's season, Milwaukee's year), so a rebuild must come before they
// run out: this fails in time to rebuild, 60 days before a year's list ends, or by mid-September after a season ends.
describe('the listed nights', () => {
  for (const cfg of Object.values(globalThis.CITY_CONFIGS).filter((c) => c.winter)) {
    it(`${cfg.id}: rebuild before its nights run out (${cfg.winter.from} to ${cfg.winter.to})`, () => {
      const from = Date.parse(cfg.winter.from), to = Date.parse(cfg.winter.to), day = 864e5;
      const yearRound = to - from > 300 * day;
      const due = yearRound ? to - 60 * day : to + 180 * day;
      expect(Date.now(), `node scripts/cities/${cfg.id}.mjs for the next nights, then configs, city-page, check-city`).toBeLessThan(due);
    });
  }
});
