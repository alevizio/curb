// The ticket history's words (lib/tickets.js): counts only, SF time, windows past midnight, no widows, nothing that reads as odds.
import { describe, it, expect } from 'vitest';
import './tickets.js';
const { summary, reasons, busiest, nextHours, sideSplit, sideNames, lead, SOURCE, REASONS, GRID_MIN } = globalThis.curbTickets;

const NB = ' ';
const plain = (s) => s.replace(/ /g, ' ');
// a grid entry from {cell: n}; cell = JS weekday * 24 + hour
const grid = (o) => Object.entries(o).flatMap(([c, n]) => [+c, n]);
// Utah St, 23rd to 24th (research, Mission): permit time limits 319, street cleaning 230, plates 33
const UTAH = [597, ['p', 319, 's', 230, 'r', 33], [212, 385, 'E'], grid({ [2 * 24 + 6]: 181, [2 * 24 + 7]: 20, [2 * 24 + 8]: 15, [1 * 24 + 9]: 40, [4 * 24 + 22]: 3, [4 * 24 + 23]: 4, [5 * 24]: 5 })];

describe('summary', () => {
  it('reads the count and the leading reason, as strongly as its share allows', () => {
    expect(plain(summary(UTAH))).toBe('597 tickets here in the last year, mostly permit time limits');
    expect(plain(summary([1385, ['n', 420, 's', 333, 'm', 200], [0, 0]]))).toBe('1,385 tickets here in the last year, most often for no parking or tow-away hours');
    expect(plain(summary([3, ['s', 3], [3, 0]]))).toBe('3 tickets here in the last year, all for street cleaning');
    expect(plain(summary([1, ['g', 1], [1, 0]]))).toBe('1 ticket here in the last year, for wheels not curbed');
  });

  it('keeps the last two words together (no widows)', () => {
    expect(summary(UTAH).endsWith(`time${NB}limits`)).toBe(true);
  });

  it('says "mostly" from half on', () => {
    expect(lead([10, ['s', 5, 'm', 5]])).toBe('mostly street cleaning');
    expect(lead([10, ['s', 4, 'm', 3, 'p', 3]])).toBe('most often for street cleaning');
  });
});

describe('reasons', () => {
  it('lists the top three with their words', () => {
    expect(reasons(UTAH)).toEqual([
      { code: 'p', label: 'permit time limits', n: 319 },
      { code: 's', label: 'street cleaning', n: 230 },
      { code: 'r', label: 'plates or registration', n: 33 },
    ]);
  });
});

describe('busiest', () => {
  it('names the busiest two hours of the week, by weekday', () => {
    expect(plain(busiest(UTAH))).toBe('Most tickets: Tuesdays 6 to 8 AM (201)');
  });

  it('reads 12 to 6 AM by the night before, like the rest of the app', () => {
    const e = [100, ['s', 100], [50, 50], grid({ [3 * 24 + 2]: 40, [3 * 24 + 3]: 30, [1 * 24 + 9]: 30 })];
    expect(plain(busiest(e))).toBe('Most tickets: Tuesday nights 2 to 4 AM (70)');
  });

  it('runs a window past midnight into the next day', () => {
    const e = [80, ['n', 80], [40, 40], grid({ [6 * 24 + 23]: 30, [0]: 30, [1 * 24 + 12]: 20 })];
    expect(plain(busiest(e))).toBe('Most tickets: Saturdays 11 PM to 1 AM (60)');
  });

  it('stays quiet on thin blocks and thin windows', () => {
    expect(busiest([GRID_MIN - 1, ['s', GRID_MIN - 1], [0, 0]])).toBeNull();
    const flat = [60, ['m', 60], [30, 30], grid(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i * 2, 1])))];
    expect(busiest(flat)).toBeNull(); // no two hours hold 10
  });
});

describe('nextHours', () => {
  it('counts the next three hours from the nearest whole hour, SF time', () => {
    expect(plain(nextHours(UTAH, 2, 5, 40))).toBe('Next 3 hours (Tue 6 to 9 AM): 216 tickets here in the last year.');
    expect(plain(nextHours(UTAH, 2, 6, 10))).toBe('Next 3 hours (Tue 6 to 9 AM): 216 tickets here in the last year.');
  });

  it('crosses midnight into the next day and names the night', () => {
    expect(plain(nextHours(UTAH, 4, 22, 5))).toBe('Next 3 hours (Thu 10 PM to 1 AM): 12 tickets here in the last year.');
    expect(plain(nextHours(UTAH, 6, 23, 50))).toBe('Next 3 hours (Sat night 12 to 3 AM): no tickets here in the last year.');
  });

  it('wraps Saturday night into Sunday', () => {
    const e = [60, ['s', 60], [30, 30], grid({ 0: 7, 1: 2 })];
    expect(plain(nextHours(e, 6, 23, 0))).toBe('Next 3 hours (Sat 11 PM to 2 AM): 9 tickets here in the last year.');
  });

  it('says nothing for a block under a ticket a week', () => {
    expect(nextHours([30, ['s', 30], [15, 15]], 2, 8, 0)).toBeNull();
  });
});

describe('sides', () => {
  it('splits this side from the other by the sheet side (cnnrightleft)', () => {
    expect(plain(sideSplit(UTAH, 'L'))).toBe('This side 212 · other side 385');
    expect(plain(sideSplit(UTAH, 'R'))).toBe('This side 385 · other side 212');
    expect(sideSplit(UTAH, '')).toBeNull();
    expect(sideSplit([5, ['s', 5], [0, 0]], 'L')).toBeNull();
  });

  it('names both sides for the /b/ page, the right one opposite the left', () => {
    expect(plain(sideNames(UTAH))).toBe('East side 212 · west side 385');
    expect(plain(sideNames([9, ['s', 9], [4, 5, 'NW']]))).toBe('Northwest side 4 · southeast side 5');
    expect(sideNames([9, ['s', 9], [4, 5]])).toBeNull();
  });
});

describe('honest wording', () => {
  it('never grades, guesses odds or uses dashes and italics', () => {
    const all = [summary(UTAH), busiest(UTAH), nextHours(UTAH, 2, 6, 0), nextHours(UTAH, 3, 15, 0), sideSplit(UTAH, 'L'), sideNames(UTAH), SOURCE,
      ...Object.values(REASONS)].join('\n');
    expect(all).not.toMatch(/\b(risk|risky|low|medium|high|extreme|chance|likely|safe|worst)\b|%|[–—]|<i>|<em>/i);
  });

  it('keeps the source line as written, its last two words together', () => {
    expect(plain(SOURCE)).toBe('Tickets written on this block, last 12 months, SFMTA via DataSF. History, not a forecast. The posted sign rules.');
    expect(SOURCE.endsWith(`sign${NB}rules.`)).toBe(true);
  });
});
