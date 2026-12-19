// A paid side that charges at every hour of every day (scripts/cities/city-page.mjs: Copenhagen's four zones, 716 of Amsterdam's
// paid sides, two of Austin's) says "Paid parking" / "Any time" and its hours "Daily, all day", not "Until 12AM" ("Tot 24:00" in
// Dutch) and "Mon to Sun, 12AM to 12AM", which read as free after midnight. A paid side with other hours keeps the end of its
// paid hours. Each page is its generated <id>.html in a VM (lib/fixtures/city-page-vm.mjs). Until 2026-12-15 only a city whose
// paid sides all charge around the clock (Copenhagen) said so.
import { describe, it, expect } from 'vitest';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

// The sheet of a city's first paid side that charges around the clock (or, with `roundClock` false, of one that doesn't),
// opened 7 minutes into its paid hours, in the page's language
async function paidSheet(id, lang, roundClock) {
  const P = cityPage(id, lang);
  P.g.__all = await P.run('PLACE.load()');
  P.g.__round = roundClock;
  const at = P.run(`(() => { for (const b of __all) for (const [, k, rules] of b.d) {
    if (!rules.length || !rules.every((r) => r[5] & 128)) continue;
    if ([0, 1, 2, 3, 4, 5, 6].every((d) => rules.some((r) => r[0] === d && +r[1] === 0 && +r[2] === 24)) !== __round) continue;
    const row = PLACE.rowsOf(b).find((r) => sideKeyOf(r) === k), pn = paidNext(row);
    if (pn) return { c: String(b.c), k, start: +pn.start }; } return null; })()`);
  P.clock.now = at.start + 7 * 60e3;
  Object.assign(P.g, { __c: at.c, __k: at.k });
  P.run('drawSegments(PLACE.rowsOf(__all.find((b) => String(b.c) === __c))); const o = segCache.find((x) => x.side.key === __k); openSheet(o.group, o.side.key);');
  const body = new El('body', {}, null), sheet = parse(P.els.sheetBody.innerHTML, new El('div', {}, body));
  body.childNodes.push(sheet);
  if (lang !== 'en') P.translate(body);
  const text = (sel) => words(sheet.querySelector(sel));
  return { verdict: text('.verdict'), hours: text('.phours') || text('.facts') };
}

describe('a paid side that charges around the clock says so', () => {
  it('Copenhagen, every paid side: "Paid parking" / "Any time", "Daily, all day"', async () => {
    expect(await paidSheet('copenhagen', 'en', true)).toEqual({ verdict: 'Paid parking Any time', hours: 'Daily, all day' });
  });
  it('Amsterdam: its around the clock sides, in English and in Dutch', async () => {
    expect(await paidSheet('amsterdam', 'en', true)).toEqual({ verdict: 'Paid parking Any time', hours: 'Daily, all day' });
    expect(await paidSheet('amsterdam', 'nl', true)).toEqual({ verdict: 'Betaald parkeren Altijd', hours: 'Elke dag, hele dag' });
  });
  it('Austin: its two around the clock sides, the hours among the facts', async () => {
    expect(await paidSheet('austin', 'en', true)).toEqual({ verdict: 'Paid parking Any time', hours: 'Daily all day' });
  });
  it('a paid side with other hours keeps the end of its paid hours', async () => {
    for (const [id, lang] of [['amsterdam', 'en'], ['amsterdam', 'nl'], ['austin', 'en']]) {
      const s = await paidSheet(id, lang, false);
      expect(s.verdict, `${id} (${lang})`).toMatch(lang === 'nl' ? /^Betaald parkeren Tot \d{1,2}:\d{2}$/ : /^Paid parking Until \d{1,2}(:\d{2})?(AM|PM)$/);
      expect(s.hours, `${id} (${lang})`).not.toMatch(/Daily|Elke dag, hele dag/);
    }
  });
});

// A paid side whose paid hours run on past midnight into the next day's (scripts/cities/city-page.mjs `paidRunEnd`: Prague's blue
// zones from 8:00 to 6:00 the next morning, Praha 5's from Sunday 20:00 to Friday 20:00) says where they end, not the midnight its
// day's window ends at ("Until 12AM", "Do 24:00": free after midnight), and its card a whole day as "all day". Prague's page in a
// VM, its first paid side with the hours given, at a Prague wall time (CET, UTC+1).
async function pragueHead(week, at, lang) {
  const P = cityPage('prague', lang);
  P.g.__all = await P.run('PLACE.load()');
  P.g.__week = JSON.stringify(week);
  const side = P.run(`(() => { for (const b of __all) for (const [, k, rules] of b.d)
    if (rules.length && rules.every((r) => r[5] & 128) && JSON.stringify(rules.map((r) => r.slice(0, 3))) === __week) return { c: String(b.c), k };
    return null; })()`);
  P.clock.now = Date.parse(at);
  Object.assign(P.g, { __c: side.c, __k: side.k });
  P.run('drawSegments(PLACE.rowsOf(__all.find((b) => String(b.c) === __c))); const o = segCache.find((x) => x.side.key === __k); openSheet(o.group, o.side.key);');
  const body = new El('body', {}, null), sheet = parse(P.els.sheetBody.innerHTML, new El('div', {}, body));
  body.childNodes.push(sheet);
  if (lang !== 'en') P.translate(body);
  return { verdict: words(sheet.querySelector('.verdict')), hours: words(sheet.querySelector('.phours')) };
}
const PRAHA5 = [[0, 20, 24], [1, 0, 24], [2, 0, 24], [3, 0, 24], [4, 0, 24], [5, 0, 20]];
const PRAHA1 = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [[d, 0, 6], [d, 8, 24]]);

describe('a paid side whose hours run on past midnight says where they end (Prague)', () => {
  it('Praha 5, paid from Sunday 20:00 to Friday 20:00: on a Tuesday and a Sunday night "Until Fri 8PM", Friday night free', async () => {
    expect(await pragueHead(PRAHA5, '2026-12-22T12:00:00+01:00', 'en')).toEqual({ verdict: 'Paid parking Until Fri 8PM',
      hours: 'Mon to Thu, all day · Friday, 12AM to 8PM · Sunday, 8PM to 12AM' });
    expect((await pragueHead(PRAHA5, '2026-12-20T21:00:00+01:00', 'en')).verdict).toBe('Paid parking Until Fri 8PM');
    expect((await pragueHead(PRAHA5, '2026-12-18T21:00:00+01:00', 'en')).verdict).toBe('Free until Sun 8PM');
    expect(await pragueHead(PRAHA5, '2026-12-22T12:00:00+01:00', 'cs')).toEqual({ verdict: 'Placené stání Do pátku 20:00',
      hours: 'Po\u2060–\u2060čt, celý den · pátek, 0:00\u2060–\u206020:00 · neděle, 20:00\u2060–\u206024:00' });   // (word joiners hold the dashes)
  });
  it('Praha 1\'s blue zone, paid 8:00 to 6:00 the next morning: "Until Wed 6AM" in the evening, "Until 6AM" after midnight', async () => {
    expect((await pragueHead(PRAHA1, '2026-12-22T23:00:00+01:00', 'en')).verdict).toBe('Paid parking Until Wed 6AM');
    expect((await pragueHead(PRAHA1, '2026-12-23T03:00:00+01:00', 'en')).verdict).toBe('Paid parking Until 6AM');
    expect((await pragueHead(PRAHA1, '2026-12-22T23:00:00+01:00', 'cs')).verdict).toBe('Placené stání Do středy 6:00');
    // Christmas Eve is a public holiday, which the blue zones don't charge on: the evening before runs to midnight only
    expect((await pragueHead(PRAHA1, '2026-12-23T22:00:00+01:00', 'en')).verdict).toBe('Paid parking Until 12AM');
  });
});
