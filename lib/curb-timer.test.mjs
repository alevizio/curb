// The parking timer's words (lib/curb-timer.js): San Francisco's curb rule line and its ⓘ, without the hours (owner, 2026-12-01:
// hidden until a few signs are checked), the earliest hard stop the first chip offers, the Save Parking Spot line, and the page's
// own timer strings (index.html). Times are San Francisco's.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import './sweep-core.js';
import './curb-timer.js';
const T = globalThis.curbTimer;

const PST = (y, mo, da, h, mi = 0) => Date.UTC(y, mo - 1, da, h + 8, mi);   // San Francisco in December
const TUE = (h, mi = 0) => PST(2026, 12, 1, h, mi);                         // Tue 1 Dec 2026
// Guerrero St, east side, 15th to 16th (data/curb-limits.json, 1-Dec-2026): 2 hr Mon to Thu 10 AM to 9 PM, Fri 8 AM to 9 PM, Area S,
// and a zone with the same 2 hr limit and Area S from 5:30 PM only
const LIMIT = { k: 't', w: [[30, 600, 1260, 120], [32, 480, 1260, 120]], p: 'S' };
const EVENING = { k: 't', w: [[62, 1050, 1260, 120]], p: 'S' };
// Valencia St meters: Mon to Fri 9 to 12 $3, 12 to 3 $4.50, 3 to 6 $4.75, Sat 9 to 6 $1.25, 4 hr max; tow-away Mon to Fri 7 to 9 AM
const METER = { k: 'm', w: [[62, 540, 720, 300, 240], [62, 720, 900, 450, 240], [62, 900, 1080, 475, 240], [64, 540, 1080, 125, 240]], tw: [[62, 420, 540]] };
const D = {
  r: [LIMIT, METER, { k: 't', w: [[62, 480, 1260, 120]] }, EVENING,
    { k: 't', w: [[126, 540, 1080, 10], [126, 1080, 1260, 120]] },   // 10 min by day, 2 hr in the evening
    { k: 'm', w: [[62, 540, 1080, 350, 240]] }, { k: 'm', w: [[62, 540, 1080, 300, 0]] }],
  b: { 1: { L: [[0, 89]] }, 2: { R: [[1, 67, 8, 2]] }, 3: { L: [[0, 40], [2, 30]] }, 4: { L: [[0, 89], [3, 11]] }, 5: { R: [[4, 60]] },
    6: { L: [[5, 90]] }, 7: { L: [[6, 90]] } },
};

describe('words', () => {
  it('reads clocks and lengths as signs do, no dashes', () => {
    expect(T.clock(540)).toBe('9 AM');
    expect(T.clock(940)).toBe('3:40 PM');
    expect(T.clock(720)).toBe('12 PM');
    expect(T.clock(1440)).toBe('midnight');
    expect(T.at(TUE(15, 40), TUE(13, 40))).toBe('3:40 PM');
    expect(T.at(PST(2026, 12, 2, 8), TUE(20))).toBe('Wed 8 AM');
    expect(T.left(72 * 6e4)).toBe('1 hr 12 min');
    expect(T.left(8 * 6e4)).toBe('8 min');
    expect(T.left(20e3)).toBe('1 min');
    expect(T.lengthWords(150)).toBe('2 hr 30 min');
    expect(T.rateWords(350)).toBe('$3.50/hr');
    expect(T.rateWords(300)).toBe('$3/hr');
  });
});

describe('the curb rule line, without the hours', () => {
  const g = T.sideRules(D, '1', 'L'), v = T.sideRules(D, '2', 'R');
  it('a time limit and its permit areas', () => {
    expect(T.ruleLine(g[0])).toBe('2 hr limit here, except Area S');
  });
  it('limits that differ only in their hours are one, their shares added', () => {
    const m = T.sideRules(D, '4', 'L');
    expect(m).toHaveLength(1);
    expect(m[0].f).toBe(100);
    expect(T.ruleLine(m[0])).toBe('2 hr limit here, except Area S');
  });
  it('a rule on under half of the side says so (other permit areas stay apart)', () => {
    const p = T.sideRules(D, '3', 'L');
    expect(T.ruleLine(p[0])).toBe('2 hr limit on part of this side, except Area S');
  });
  it('several limits read as the shortest', () => {
    expect(T.ruleLine(T.sideRules(D, '5', 'R')[0])).toBe('10 min limit here');
  });
  it('meters: the rate (its range when it varies) and the max, never when they run', () => {
    expect(T.ruleLine(v[0])).toBe('Meter $1.25 to $4.75/hr, 4 hr max');
    expect(T.ruleLine(T.sideRules(D, '6', 'L')[0])).toBe('Meter $3.50/hr, 4 hr max');
    expect(T.ruleLine(T.sideRules(D, '7', 'L')[0])).toBe('Meter $3/hr');
  });
  it('the ⓘ: the limit or rate and max, the share of the side, the permit areas, the other meters', () => {
    expect(T.ruleDetail(g[0])).toEqual(["2 hr limit on about 89% of this side's parking", 'Permit holders (Area S) are exempt']);
    expect(T.ruleDetail(v[0])).toEqual(["Meters $1.25 to $4.75/hr, 4 hr max, on about 67% of this side's parking", '2 of the 8 meters here run other hours or limits']);
  });
  it('no day or time anywhere in the real file\'s words', () => {
    const R = JSON.parse(readFileSync(new URL('../data/curb-limits.json', import.meta.url), 'utf8'));
    const words = Object.keys(R.b).flatMap((cnn) => ['L', 'R'].flatMap((lr) => { const x = T.sideRules(R, cnn, lr); return x.length ? [T.ruleLine(x[0]), ...x.flatMap(T.ruleDetail)] : []; }));
    expect(words.length).toBeGreaterThan(1000);
    for (const w of words) expect(w).not.toMatch(/\d ?(AM|PM)\b|midnight|\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b|tow-away/i);
  });
});

describe('the earliest hard stop (the first chip)', () => {
  const g = T.sideRules(D, '1', 'L'), v = T.sideRules(D, '2', 'R'), SWEEP = PST(2026, 12, 2, 8);
  it('now + the limit, as if it applies now', () => {
    expect(T.hardStop(g, TUE(13, 40), SWEEP)).toEqual({ at: TUE(15, 40), why: '2 hr limit', mins: 120 });
    expect(T.hardStop(g, TUE(7), SWEEP)).toEqual({ at: TUE(9), why: '2 hr limit', mins: 120 });
    expect(T.hardStop(g, PST(2026, 12, 5, 10), null)).toEqual({ at: PST(2026, 12, 5, 12), why: '2 hr limit', mins: 120 });   // Saturday too
  });
  it('the side\'s next sweep when it comes first', () => {
    expect(T.hardStop(g, TUE(13, 40), TUE(14))).toEqual({ at: TUE(14), why: 'sweep' });
  });
  it('meters: now + the max, never the paid hours or a tow-away window', () => {
    expect(T.hardStop(v, TUE(13, 40))).toEqual({ at: TUE(17, 40), why: 'meter max', mins: 240 });
    expect(T.hardStop(v, TUE(5))).toEqual({ at: TUE(9), why: 'meter max', mins: 240 });
  });
  it('nothing within a day: no suggestion', () => {
    expect(T.hardStop(T.sideRules(D, '7', 'L'), TUE(13), null)).toBe(null);   // meters with no max
    expect(T.hardStop([], TUE(13), null)).toBe(null);
    expect(T.hardStop([], TUE(13), PST(2026, 12, 3, 8))).toBe(null);            // the sweep is two days off
  });
});

describe('the Save Parking Spot line', () => {
  const g = T.sideRules(D, '1', 'L');
  it('the limit and permit areas, whatever the hour', () => {
    expect(T.sideLimit(g)).toEqual({ limit: 120, p: 'S', line: '2 hr limit here, except Area S.' });
    expect(T.sideLimit(g, 'on one side of this block').line).toBe('2 hr limit on one side of this block, except Area S.');
    expect(T.sideLimit(T.sideRules(D, '3', 'L')).line).toBe('2 hr limit on part of this block, except Area S.');
    expect(T.sideLimit(T.sideRules(D, '2', 'R'))).toBe(null);   // meters: their apps remind
  });
});

describe('the page\'s timer words (index.html)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const part = html.slice(html.indexOf('/* ---------- the parking timer'), html.indexOf('/* ---------- the little car'));
  it('has the chips, Paid until, a running end with +30 min and Stop', () => {
    expect(part).toContain('const TIMER_CHIPS=[30,60,120,240];');
    for (const w of ['Start a timer', 'Paid until', '+30 min', '>Stop<', 'Ends ${curbTimer.at(end,now)}', "We'll ping you about 10 minutes before it&nbsp;ends",
      "CURB doesn't show the hours yet: the City's curb data and the signs don't always agree. The posted sign&nbsp;wins.", 'Source: SFMTA via DataSF',
      'class="tchip tsug"'])
      expect(part, w).toContain(w);
  });
  it('never an em or en dash, never italics, and never says what was paid', () => {
    const strings = part.match(/(['"`])(?:(?!\1)[^\\]|\\.)*\1/g).join('\n');
    expect(strings).not.toMatch(/[–—]/);
    expect(part).not.toMatch(/<(i|em)>|font-style:\s*italic/);
    expect(strings).not.toMatch(/you paid \$|paid \$/i);
  });
  it('loads the curb data in San Francisco only', () => {
    expect(part).toMatch(/function loadLimits\(\)\{\n\s+if\(CITY!=='sf'\)return null;/);
  });
});
