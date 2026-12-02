// The parking timer's words (lib/curb-timer.js): San Francisco's curb rule line and its ⓘ, the earliest hard stop the first chip
// offers, the Save Parking Spot line, and the page's own timer strings (index.html). Times are San Francisco's.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import './sweep-core.js';
import './curb-timer.js';
const T = globalThis.curbTimer;

const PST = (y, mo, da, h, mi = 0) => Date.UTC(y, mo - 1, da, h + 8, mi);   // San Francisco in December
const TUE = (h, mi = 0) => PST(2026, 12, 1, h, mi);                         // Tue 1 Dec 2026
// Guerrero St, east side, 15th to 16th (data/curb-limits.json, 1-Dec-2026): 2 hr Mon to Thu 10 AM to 9 PM, Fri 8 AM to 9 PM, Area S.
// Its sign (Street View, Sep 2026): "2 HOUR PARKING 8AM TO 9PM MON THRU FRI", which fixStarts reads it as.
const LIMIT = { k: 't', w: [[30, 600, 1260, 120], [32, 480, 1260, 120]], p: 'S' };
// Valencia St meters: Mon to Fri 9 to 12 $3, 12 to 3 $4.50, 3 to 6 $4.75, Sat 9 to 6 $1.25, 4 hr max; tow-away Mon to Fri 7 to 9 AM
const METER = { k: 'm', w: [[62, 540, 720, 300, 240], [62, 720, 900, 450, 240], [62, 900, 1080, 475, 240], [64, 540, 1080, 125, 240]], tw: [[62, 420, 540]] };
const D = { r: [LIMIT, METER, { k: 't', w: [[62, 480, 1260, 120]] }, { k: 't', w: [[62, 480, 1080, 120]] }],
  b: { 1: { L: [[0, 89]] }, 2: { R: [[1, 67, 8, 2]] }, 3: { L: [[0, 40], [2, 30]] }, 4: { L: [[0, 40], [3, 30]] } } };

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
    expect(T.daysWords(62)).toBe('Mon to Fri');
    expect(T.daysWords(65)).toBe('Sat and Sun');
    expect(T.daysWords(2 | 4 | 16)).toBe('Mon, Tue and Thu');
    expect(T.daysWords(127)).toBe('every day');
  });
});

describe('the Digital Curb\'s sweeping template (fixStarts)', () => {
  it('starts a limit\'s windows with the same end and limit at the earliest start, days joined', () => {
    expect(T.fixStarts(LIMIT).w).toEqual([[62, 480, 1260, 120]]);
    expect(T.fixStarts(LIMIT)).toBe(T.fixStarts(LIMIT));   // worked out once per rule
    expect(LIMIT.w).toHaveLength(2);                       // the data itself is left alone
  });
  it('leaves windows with another end or limit, and meters, as they are', () => {
    const two = { k: 't', w: [[62, 480, 1080, 120], [64, 540, 1260, 60]] };
    expect(T.fixStarts(two).w).toEqual(two.w);
    expect(T.fixStarts(METER)).toBe(METER);
  });
});

describe('the curb rule line', () => {
  const g = T.sideRules(D, '1', 'L'), v = T.sideRules(D, '2', 'R');
  it('a time limit: today\'s window, the permit exempt; another day named', () => {
    expect(T.ruleLine(g[0], TUE(13, 40), g)).toBe('2 hr limit here, 8 AM to 9 PM, except Area S');
    expect(T.ruleLine(g[0], TUE(7), g)).toBe('2 hr limit here, 8 AM to 9 PM, except Area S');
    expect(T.ruleLine(g[0], PST(2026, 12, 5, 10), g)).toBe('2 hr limit here, Mon 8 AM to 9 PM, except Area S');   // Saturday
  });
  it('a rule on under half of the side says so (counting rules with the same window)', () => {
    const p = T.sideRules(D, '3', 'L'), q = T.sideRules(D, '4', 'L');
    expect(T.ruleLine(p[0], TUE(13), p)).toBe('2 hr limit here, 8 AM to 9 PM, except Area S');   // 40 + 30: the same window once fixed
    expect(T.ruleLine(q[0], TUE(13), q)).toBe('2 hr limit on part of this side, 8 AM to 9 PM, except Area S');   // the other ends at 6
  });
  it('meters: the rate now and when paid time ends, else when it starts', () => {
    expect(T.ruleLine(v[0], TUE(13, 40))).toBe('Meter $4.50/hr to 6 PM, 4 hr max');
    expect(T.ruleLine(v[0], TUE(7))).toBe('Meter 9 AM to 6 PM, 4 hr max');
    expect(T.ruleLine(v[0], TUE(20))).toBe('Meter free now, paid from Wed 9 AM');
  });
  it('the ⓘ: the week, the tow-away windows, the other meters', () => {
    expect(T.ruleDetail(g[0])).toEqual(['2 hr limit Mon to Fri, 8 AM to 9 PM', 'Permit holders (Area S) are exempt']);
    expect(T.ruleDetail(v[0])).toEqual(['Meters Mon to Fri, 9 AM to 6 PM, $3 to $4.75/hr, 4 hr max', 'Meters Sat, 9 AM to 6 PM, $1.25/hr, 4 hr max',
      'Tow-away Mon to Fri, 7 AM to 9 AM', '2 of the 8 meters here run other hours or limits']);
  });
});

describe('the earliest hard stop (the first chip)', () => {
  const g = T.sideRules(D, '1', 'L'), v = T.sideRules(D, '2', 'R'), SWEEP = PST(2026, 12, 2, 8);
  it('now + the limit inside its window', () => {
    expect(T.hardStop(g, TUE(13, 40), SWEEP)).toEqual({ at: TUE(15, 40), why: '2 hr limit', mins: 120 });
  });
  it('before the window: its start + the limit; past the limit\'s reach: the sweep', () => {
    expect(T.hardStop(g, TUE(7), SWEEP)).toEqual({ at: TUE(10), why: '2 hr limit' });
    expect(T.hardStop(g, TUE(20, 30), SWEEP)).toEqual({ at: SWEEP, why: 'sweep' });
    expect(T.hardStop(g, TUE(13, 40), TUE(14))).toEqual({ at: TUE(14), why: 'sweep' });
  });
  it('meters: the max or the end of paid hours, whichever first; before them, when they start; a tow-away window', () => {
    expect(T.hardStop(v, TUE(13, 40))).toEqual({ at: TUE(17, 40), why: 'meter max', mins: 240 });
    expect(T.hardStop(v, TUE(15))).toEqual({ at: TUE(18), why: 'meters end' });
    expect(T.hardStop(v, TUE(5))).toEqual({ at: TUE(7), why: 'tow-away' });
    expect(T.hardStop(v, TUE(8))).toEqual({ at: TUE(9), why: 'meters start' });
  });
  it('nothing within a day: no suggestion', () => {
    expect(T.hardStop(g, PST(2026, 12, 5, 10), null)).toBe(null);   // Saturday, no limit until Monday
    expect(T.hardStop([], TUE(13), null)).toBe(null);
  });
});

describe('the Save Parking Spot line', () => {
  const g = T.sideRules(D, '1', 'L');
  it('only while the limit is in force', () => {
    expect(T.limitNow(g, TUE(13, 40)).line).toBe('2 hr limit here until 9 PM.');
    expect(T.limitNow(g, TUE(13, 40), 'on one side of this block').line).toBe('2 hr limit on one side of this block until 9 PM.');
    expect(T.limitNow(g, TUE(7))).toBe(null);
    expect(T.limitNow(g, TUE(21, 30))).toBe(null);
    expect(T.limitNow(T.sideRules(D, '2', 'R'), TUE(13))).toBe(null);   // meters: their apps remind
  });
});

describe('the page\'s timer words (index.html)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const part = html.slice(html.indexOf('/* ---------- the parking timer'), html.indexOf('/* ---------- the little car'));
  it('has the chips, Paid until, a running end with +30 min and Stop', () => {
    expect(part).toContain('const TIMER_CHIPS=[30,60,120,240];');
    for (const w of ['Start a timer', 'Paid until', '+30 min', '>Stop<', 'Ends ${curbTimer.at(end,now)}', "We'll ping you about 10 minutes before it&nbsp;ends", 'The posted sign wins.', 'Source: SFMTA via DataSF'])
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
