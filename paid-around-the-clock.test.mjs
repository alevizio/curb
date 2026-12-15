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
