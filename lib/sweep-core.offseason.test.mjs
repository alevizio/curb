// lib/sweep-core.js offSeason: a side whose next sweep is past a month its rules don't sweep reads by its season,
// "No sweeping until April · next Mon 4/5" (owner, 2026-11-30, after Everett's sheet said "in 126 days" on Nov 30).
// Inside a season, all year (San Francisco) and under a week away, it stays null: the page keeps its countdown.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';

beforeAll(async () => { await import('./sweep-core.js'); });
afterEach(() => { vi.useRealTimers(); });

const G = globalThis;
const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };
const APR_NOV = [4, 5, 6, 7, 8, 9, 10, 11];
// Everett's odd side: the 1st and 3rd Monday, 8 AM to noon, April to November
const everett = (o = {}) => ({ weekday: 'Mon', fromhour: '8', tohour: '12', week1: '1', week2: '0', week3: '1', week4: '0', week5: '0', months: APR_NOV, ...o });
const core = () => G.makeTimeCore({ tz: 'America/New_York' });
const off = (c, rows) => { let ns = null; for (const r of rows) { const n = c.nextSweep(r); if (n && (!ns || +n.start < +ns.start)) ns = n; } return c.offSeason(rows, ns); };

describe('off season', () => {
  it('says the season on the last day of it, for a sweep next April (Everett, Nov 30)', () => {
    at('2026-11-30T15:00:00Z');   // Mon Nov 30 2026, 10 AM in Everett: a 5th Monday, no sweep
    expect(off(core(), [everett()])).toEqual({ y: 2027, mo: 4, month: 'April', next: 'Mon 4/5' });
  });
  it('says it once the season\'s last sweep of a side is over, mid-November', () => {
    at('2026-11-17T15:00:00Z');   // Nov 2 and Nov 16 swept, nothing left until April
    expect(off(core(), [everett()])).toMatchObject({ month: 'April', next: 'Mon 4/5' });
  });
  it('keeps the countdown inside the season, a sweep two weeks off included', () => {
    at('2026-10-06T15:00:00Z');   // next Oct 19
    expect(off(core(), [everett()])).toBeNull();
    at('2026-07-07T15:00:00Z');   // next Jul 20
    expect(off(core(), [everett()])).toBeNull();
  });
  it('says it in the months off, until the week before the first sweep', () => {
    at('2027-02-10T15:00:00Z');
    expect(off(core(), [everett()])).toMatchObject({ month: 'April', next: 'Mon 4/5' });
    at('2027-03-29T15:00:00Z');   // 7 days before
    expect(off(core(), [everett()])).toMatchObject({ month: 'April' });
    at('2027-03-30T15:00:00Z');   // 6 days: the countdown again
    expect(off(core(), [everett()])).toBeNull();
  });
  it('names a night sweep by its night, and the season by the sweep\'s month', () => {
    at('2026-11-30T15:00:00Z');   // Everett's main streets: 4 to 7 AM every Thursday, first one Thu Apr 1
    const main = everett({ weekday: 'Thu', fromhour: '4', tohour: '7', week2: '1', week4: '1', week5: '1' });
    expect(off(core(), [main])).toEqual({ y: 2027, mo: 4, month: 'April', next: 'Wed night 3/31' });
  });
  it('takes the earliest of a side\'s rules, and its months together', () => {
    at('2026-11-30T15:00:00Z');
    const odd = everett(), even = everett({ week1: '0', week3: '0', week2: '1', week4: '1' });
    expect(off(core(), [even, odd])).toMatchObject({ month: 'April', next: 'Mon 4/5' });
    // a winter rule beside it (Chicago's ban: December to March) sweeps the months the other is off: no season break
    at('2027-03-10T15:00:00Z');   // the ban's next is next December; the side's next sweep Mon Apr 5
    const winter = everett({ weekday: 'Tue', fromhour: '3', tohour: '7', week3: '0', months: [12, 1, 2, 3] });
    expect(off(core(), [odd])).toMatchObject({ month: 'April' });
    expect(off(core(), [odd, winter])).toBeNull();
  });
  it('never applies to a side with a rule that sweeps all year (San Francisco, every city without seasons)', () => {
    at('2026-11-30T18:00:00Z');   // 1 PM: this 5th Monday's window is over, the next is Mar 29
    const fifth = everett({ week1: '0', week3: '0', week5: '1', months: undefined });   // 5th Mondays: months apart, all year
    expect(off(core(), [fifth])).toBeNull();
    expect(off(core(), [everett(), fifth])).toBeNull();
    const sf = { weekday: 'Thu', fromhour: '8', tohour: '10', week1: '0', week2: '0', week3: '0', week4: '0', week5: '1', holidays: '0' };   // next Dec 31
    expect(G.offSeason([sf], G.nextSweep(sf))).toBeNull();
  });
  it('keeps the countdown for a curb swept every other month: one month off is not a season (San Diego, owner 2026-12-01)', () => {
    at('2026-12-01T20:00:00Z');
    const sd = G.makeTimeCore({ tz: 'America/Los_Angeles' });
    const odd = everett({ weekday: 'Thu', week1: '0', week3: '1', months: [1, 3, 5, 7, 9, 11] });
    expect(off(sd, [odd])).toBeNull();
    at('2027-02-02T20:00:00Z');   // February, between January and March
    expect(off(sd, [odd])).toBeNull();
  });
  it('needs two months in a row with no sweeping, counting the months before this one', () => {
    at('2026-12-01T20:00:00Z');
    const sd = G.makeTimeCore({ tz: 'America/Los_Angeles' });
    // swept in November and February: December and January off, two months
    expect(off(sd, [everett({ weekday: 'Thu', week3: '1', months: [2, 5, 8, 11] })])).toMatchObject({ month: 'February' });
    // the last month of a winter: March alone is ahead, December to February are behind it
    at('2027-03-10T15:00:00Z');
    expect(off(core(), [everett()])).toMatchObject({ month: 'April', next: 'Mon 4/5' });
  });
  it('is null without a next sweep, rows, or once the sweep has started', () => {
    at('2026-11-30T15:00:00Z');
    const c = core();
    expect(c.offSeason([everett()], null)).toBeNull();
    expect(c.offSeason([], c.nextSweep(everett()))).toBeNull();
    at('2027-04-05T13:00:00Z');   // Mon Apr 5, 9 AM: sweeping now
    expect(c.offSeason([everett()], c.nextSweep(everett()))).toBeNull();
  });
});

describe('no parking rules (flag 32) are not a sweeping season', () => {
  // Chicago's winter overnight ban: every night 3 to 7 AM, December to March, plus the April 1 morning as a date
  const ban = (o = {}) => ({ fromhour: '3', tohour: '7', week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', months: [12, 1, 2, 3], flags: 35, ...o });
  const banSide = () => [...['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((weekday) => ban({ weekday })),
    { dates: ['2027-04-01', '2028-04-01'], fromhour: '3', tohour: '7', flags: 35 }];
  const chi = () => G.makeTimeCore({ tz: 'America/Chicago' });
  it('a ban-only side keeps its countdown to December, never "No sweeping until December"', () => {
    at('2026-05-01T15:00:00Z');
    expect(off(chi(), banSide())).toBeNull();
    at('2026-10-01T15:00:00Z');
    expect(off(chi(), banSide())).toBeNull();
  });
  it('a ban never fills a break, and a ban night first is never off season', () => {
    at('2026-11-23T15:00:00Z');   // Mon Nov 23: the side's sweeps are over, the ban starts Mon night Nov 30
    const sweeps = { dates: ['2026-04-06', '2026-11-16', '2027-04-05'], fromhour: '9', tohour: '14' };
    expect(off(chi(), [sweeps, ...banSide()])).toBeNull();
    at('2026-12-10T15:00:00Z');   // the ban every night: under a week away
    expect(off(chi(), [sweeps, ...banSide()])).toBeNull();
    // the ban's months are not swept: on April 2, with the ban over and a first sweep on May 3, April and March make a break
    at('2027-04-02T15:00:00Z');
    expect(off(chi(), [{ ...sweeps, dates: ['2027-05-03'] }, ...banSide()])).toMatchObject({ month: 'May' });
  });
});

describe('off season on listed dates', () => {
  const listed = (dates) => ({ dates, fromhour: '9', tohour: '14' });
  it('keeps a pause inside a season (Chicago: April, then August, 105 days)', () => {
    at('2026-06-10T15:00:00Z');
    expect(off(G.makeTimeCore({ tz: 'America/Chicago' }), [listed(['2026-04-20', '2026-08-03', '2026-10-05'])])).toBeNull();
  });
  it('says the season across a winter between two years\' lists', () => {
    at('2026-12-01T15:00:00Z');
    expect(off(G.makeTimeCore({ tz: 'America/Chicago' }), [listed(['2026-11-16', '2027-04-05'])])).toMatchObject({ month: 'April', next: 'Mon 4/5' });
  });
  it('says the season before a list\'s first date, months away (Saint Paul\'s fall sweep)', () => {
    at('2026-06-01T15:00:00Z');
    expect(off(G.makeTimeCore({ tz: 'America/Chicago' }), [listed(['2026-10-05', '2026-10-06'])])).toMatchObject({ month: 'October', next: 'Mon 10/5' });
  });
  it('joins a listed date to the weekly rules beside it (Malden: May to October, then November 1)', () => {
    at('2026-11-30T15:00:00Z');
    const may = everett({ weekday: 'Tue', months: [5, 6, 7, 8, 9, 10] });
    expect(off(core(), [may, listed(['2027-11-01'])])).toMatchObject({ month: 'May', next: 'Tue 5/4' });
    at('2027-10-20T15:00:00Z');   // Oct 19 swept; next Nov 1, the season's last day: inside the season
    expect(off(core(), [may, listed(['2027-11-01'])])).toBeNull();
  });
});
