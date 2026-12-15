// lib/city.js: a season that starts or ends inside a month (Stockholm's 1 November to 15 May, segments.json's 9th rule element).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';

beforeAll(async () => { await import('./sweep-core.js'); await import('./city.js'); });
afterEach(() => { vi.useRealTimers(); });

const cfg = { id: 'testholm', tz: 'Europe/Stockholm', center: [59.33, 18.06], zoom: 15, bounds: [[59.2, 17.8], [59.45, 18.2]],
  holidays: { '2027-05-13': 'Kristi himmelsfärdsdag' }, holidayRule: 'all' };
// one block: the left side Tuesday 8 to 16 from 1 November to 15 May (flag 1: on holidays too), the right side Thursday 8 to 16 in
// the same season, without the flag (so a holiday stops it: a card names the holiday)
const NOV_MAY = 0b110000011111;
const block = { c: 'o1-2', s: 'Bergviksvägen', l: 'A - B', g: [[18.0, 59.3], [18.001, 59.3]],
  d: [['L', 'North side', [[2, 8, 16, 31, NOV_MAY, 1, 0, 0, '11-01/05-15']]], ['R', 'South side', [[4, 8, 16, 31, NOV_MAY, 0, 0, 0, '11-01/05-15']]]] };
const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };

describe('a season\'s days', () => {
  it('rides on the row beside its months', () => {
    const [left] = globalThis.makeCity(cfg).rowsOf(block);
    expect(left.months).toEqual([1, 2, 3, 4, 5, 11, 12]);
    expect(left.season).toBe('11-01/05-15');
  });
  it('sweeps up to its last day, then waits for its first: Tuesday 11 May 2027, then 2 November', () => {
    const city = globalThis.makeCity(cfg), [left] = city.rowsOf(block);
    at('2027-05-07T10:00:00Z');
    let n = city.core.nextSweep(left); expect([n.mo, n.da]).toEqual([5, 11]);
    at('2027-05-12T10:00:00Z');
    n = city.core.nextSweep(left); expect([n.y, n.mo, n.da]).toEqual([2027, 11, 2]);   // 18 May is past the 15th
  });
  it('reads off season in between, and names no holiday for the days out of season', () => {
    const city = globalThis.makeCity(cfg), rows = city.rowsOf(block);
    at('2027-05-20T10:00:00Z');
    const left = rows[0], n = city.core.nextSweep(left);
    expect(city.core.offSeason([left], n)).toMatchObject({ month: 'November' });
    expect(city.core.holidayNote([left], n)).toBeNull();
  });
  it('keeps a real holiday\'s card: Kristi himmelsfärdsdag stops the Thursday side without the flag', () => {
    const city = globalThis.makeCity(cfg), right = city.rowsOf(block)[1];
    at('2027-05-10T10:00:00Z');
    const n = city.core.nextSweep(right);
    expect([n.y, n.mo, n.da]).toEqual([2027, 11, 4]);   // the 13th is the holiday, the 20th is out of season
    expect(city.core.holidayNote([right], n)).toMatchObject({ iso: '2027-05-13', name: 'Kristi himmelsfärdsdag' });
  });
  it('words the season with its days', () => {
    const { seasonText } = globalThis.makeCity(cfg);
    expect(seasonText([1, 2, 3, 4, 5, 11, 12], '11-01/05-15')).toBe('November 1 to May 15');
    expect(seasonText([1, 2, 3, 4, 5, 11, 12])).toBe('November to May');
    expect(seasonText(null, '08-16/06-14')).toBe('August 16 to June 14');
  });
});
