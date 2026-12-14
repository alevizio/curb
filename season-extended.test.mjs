// The words of a sweeping season on a city's map (index.html seasonFor, which every city page is built from), with the real
// city configs: off season, "No sweeping until April · next Mon 4/5" (owner, 2026-11-30), and a season the City swept past
// its posted dates (city.json extended, lib/city.js extendedFor; owner pick 2026-12-14: Chicago through Dec 17, 2026),
// "Sweeping extended to Dec 17 · watch for posted signs" until that day ends in Chicago, then the page's own words again.
// The real-browser check is scripts/check-city.mjs chicago.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const HTML = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const slice = (from, to) => {
  const a = HTML.indexOf(from), b = HTML.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`index.html no longer contains ${JSON.stringify(from)}`);
  return HTML.slice(a, b + to.length);
};
const G = globalThis;
let SF;
beforeAll(async () => {
  await import('./lib/sweep-core.js'); await import('./lib/city-configs.js'); await import('./lib/city.js');
  SF = { nextSweep: G.nextSweep, offSeason: G.offSeason };
  G.window = G;
  vm.runInThisContext(slice('const SEASON_SHORT=', '\n}\n') + '\nglobalThis.seasonFor=seasonFor;');
});
afterEach(() => { vi.useRealTimers(); delete G.PLACE; Object.assign(G, SF); });

const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };
const DEC17_2359 = '2026-12-18T05:59:00Z', DEC18_0000 = '2026-12-18T06:00:00Z';   // Chicago time (CST, UTC-6)
const page = (id) => { G.PLACE = G.makeCity(G.CITY_CONFIGS[id]); G.useCity(G.PLACE); return G.PLACE; };
// a side as the page holds it: its rows and its next sweep, the earliest across them
const side = (rows) => ({ rows, ns: rows.reduce((b, r) => { const n = G.nextSweep(r); return n && (!b || +n.start < +b.start) ? n : b; }, null) });
const words = (s) => G.seasonFor(s.rows, s.ns);

// N Greenview Ave (Rogers Park), as data/chicago/segments.json has it: the West side's dates, the last in October
const greenview = { c: '100001', s: 'N Greenview Ave', l: 'W Howard St - W Jonquil Ter', g: [[-87.668245, 42.019365], [-87.668236, 42.021135]],
  d: [['L', 'West', [[-1, 9, 14, 0, 0, 0, ['2026-04-21', '2026-04-22', '2026-05-28', '2026-05-29', '2026-07-07', '2026-07-08', '2026-08-12',
    '2026-08-13', '2026-09-18', '2026-09-21', '2026-10-27', '2026-10-28']]]]] };
// a side swept again next April (2027 dates published): off season
const april = { ...greenview, d: [['L', 'West', [[-1, 9, 14, 0, 0, 0, ['2026-11-16', '2026-11-17', '2027-04-05', '2027-04-06']]]]] };
// a winter ban street, E Midway Plaisance (Hyde Park) as the data has it: its section's sweeping dates, and no parking 3 to 7 AM
// every night, December to March, plus the April 1 mornings (flags 35)
const banStreet = { c: '131381', s: 'E Midway Plaisance', l: 'S Woodlawn Ave - S Dorchester Ave', g: [[-87.596344, 41.78652], [-87.594728, 41.786537]],
  d: [['L', 'North', [[-1, 9, 14, 0, 0, 0, ['2026-05-21', '2026-05-22', '2026-09-08', '2026-09-11']],
    ...[0, 1, 2, 3, 4, 5, 6].map((dow) => [dow, 3, 7, 31, 2055, 35]), [-1, 3, 7, 0, 0, 35, ['2027-04-01', '2028-04-01']]]]] };

const EXTENDED = { kicker: 'Sweeping extended to', month: 'Dec 17', short: 'Dec 17', next: 'watch for posted signs', fact: 'To',
  sched: 'sweeping extended to Dec 17, watch for posted signs', line: 'Sweeping extended to Dec 17 · watch for posted signs' };
const APRIL = { kicker: 'No sweeping until', month: 'April', short: 'April', next: 'next Mon 4/5', fact: 'In',
  sched: 'no sweeping until April', line: 'No sweeping until April · next Mon 4/5' };

describe('Chicago, swept past its posted dates through Dec 17 (city.json extended)', () => {
  it('Dec 17 at 11:59 PM: a swept side with no date left says the extension in every place the season would', () => {
    at(DEC17_2359);
    const P = page('chicago'), s = side(P.rowsOf(greenview));
    expect(s.ns).toBe(null);   // the City's 2026 data ends in November: today's sheet says "Posted sign"
    expect(words(s)).toEqual(EXTENDED);
  });
  it('Dec 18 at 12:00 AM: the page\'s own words again, "Posted sign" for no date left and the season for an off-season side', () => {
    at(DEC18_0000);
    const P = page('chicago');
    expect(words(side(P.rowsOf(greenview)))).toBe(null);
    expect(words(side(P.rowsOf(april)))).toEqual(APRIL);
    at(DEC17_2359);
    expect(words(side(P.rowsOf(april)))).toEqual(EXTENDED);
  });
  it('a side whose next restriction is the winter ban stays as it is, inside the window and after it', () => {
    for (const t of ['2026-12-16T18:00:00Z', DEC17_2359, DEC18_0000]) {
      at(t);
      const P = page('chicago'), s = side(P.rowsOf(banStreet));
      expect(s.ns && s.ns.fromH).toBe(3);   // the ban's night comes first
      expect(words(s)).toBe(null);
    }
  });
});

describe('every other map keeps its words', () => {
  // Everett's odd side: the 1st and 3rd Monday, 8 AM to noon, April to November (off season on Dec 17)
  const everett = [{ weekday: 'Mon', fromhour: '8', tohour: '12', week1: '1', week2: '0', week3: '1', week4: '0', week5: '0', months: [4, 5, 6, 7, 8, 9, 10, 11] }];
  it('another city in the same off-season state says its season on Dec 17 at 11:59 PM Chicago time', () => {
    at(DEC17_2359);
    page('everett');
    expect(words(side(everett))).toEqual(APRIL);
  });
  it('a listed-date city with no date left keeps "Posted sign", and San Francisco and Boston (no PLACE) are untouched', () => {
    at(DEC17_2359);
    const P = page('saint-paul');
    expect(words({ rows: P.rowsOf(greenview), ns: null })).toBe(null);
    delete G.PLACE;
    const boston = G.makeTimeCore({ tz: 'America/New_York' });
    Object.assign(G, { nextSweep: boston.nextSweep, offSeason: boston.offSeason });
    expect(words(side(everett))).toEqual(APRIL);
    expect(words({ rows: everett, ns: null })).toBe(null);
  });
});
