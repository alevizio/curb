// What a holiday does to a city's paid curbs, as its landing page says it (scripts/cities/city-pages.mjs kindsOf, kindsHolidays,
// kindsToday: the answer to "Do you pay to park in <city> today?" and the page's line for today), from the city's data: free on
// holidays, priced as a Sunday (Amsterdam, "Op feestdagen gelden dezelfde parkeertarieven en tijden als op zondagen", and King's Day
// free), paid as usual (Den Haag, whose holidays are ordinary days), or mixed, said by what most paid sides do (Gent's yellow and
// green zones are free, its red and orange charge; Sydney's every-day signs charge). The facts as docs/multi-city/amsterdam.md,
// den-haag.md, gent.md and sydney.md read the City's pages.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cityFacts } from './city-pages.mjs';
import '../../lib/i18n-nl.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
// the answer to "Do you pay to park in <city> today?", as the page's FAQ data says it (a British or Australian page's text is in
// its own words: "kerb")
const answer = (id) => {
  const ld = JSON.parse(read(`${id}/about.html`).match(/<script type="application\/ld\+json">\n([^\n]+)\n<\/script>/)[1]);
  return ld['@graph'].find((x) => x['@type'] === 'FAQPage').mainEntity.find((q) => /^Do you pay to park in .+ today\?$/.test(q.name)).acceptedAnswer.text;
};
// the page's line for today, its script run at `at`
function todayLine(id, at) {
  const src = read(`${id}/about.html`).match(/<script>\n(\(function\(\)\{\n  var e=document\.getElementById\('today'\);[\s\S]*?)<\/script>/)[1];
  const el = { textContent: '', hidden: true };
  class FixedDate extends Date { constructor(...a) { super(...(a.length ? a : [Date.parse(at)])); } }
  vm.runInNewContext(src, { document: { getElementById: () => el }, Date: FixedDate });
  return el.textContent;
}
const ASK = 'At a paid curb, in the hours it posts: tap your curb on the map for them.';

describe('what a holiday does to paid curbs, on a city\'s landing page', () => {
  it('Amsterdam: priced as a Sunday (each paid side\'s Sunday hours on the holidays), King\'s Day free', () => {
    const K = cityFacts('amsterdam').kinds;
    expect(K.paidHol).toBe('sunday');
    expect(K.freeDays).toEqual(['King\'s Day']);
    expect(K.sundays).toHaveLength(13);
    expect(K.sundays).not.toContain('2026-04-27');
    expect(answer('amsterdam')).toBe(`${ASK} On the City's holidays paid curbs charge as on a Sunday, and on King's Day they are free. No parking hours still apply on them.`);
  });
  it('Amsterdam\'s line for today: a holiday priced as a Sunday, King\'s Day, and a day that is none', () => {
    expect(todayLine('amsterdam', '2026-12-25T12:00:00+01:00')).toBe('Today is Christmas Day: paid curbs charge as on a Sunday. No parking hours still apply.');
    expect(todayLine('amsterdam', '2027-04-27T12:00:00+02:00')).toBe('Today is King\'s Day: paid curbs are free. No parking hours still apply.');
    expect(todayLine('amsterdam', '2026-12-16T12:00:00+01:00')).toBe('Today, Wednesday, December 16, is not a holiday: paid curbs charge in their posted hours. Tap your curb on the map for its hours.');
  });
  it('Amsterdam\'s page in Dutch says it as well', () => {
    const { nl } = globalThis.CURB_NL;
    expect(nl(answer('amsterdam'))).toBe('Aan een betaalde straatkant, in de tijden op het bord: tik op je straatkant op de kaart voor die tijden. '
      + 'Op de feestdagen van de gemeente geldt betaald parkeren zoals op zondag; op Koningsdag is het gratis. Parkeerverboden blijven dan gelden.');
    expect(nl('Today is Christmas Day: paid curbs charge as on a Sunday. No parking hours still apply.')).toBe('Vandaag is het Eerste kerstdag: betaald parkeren geldt zoals op zondag. Parkeerverboden blijven gelden.');
  });
  it('Den Haag: holidays are ordinary days, so paid as usual', () => {
    expect(cityFacts('den-haag').kinds.paidHol).toBe('run');
    expect(answer('den-haag')).toBe(`${ASK} Paid curbs charge on holidays too. No parking hours still apply on them.`);
  });
  it('Gent: mixed, most paid sides free (the yellow and green zones), the red and orange zones charging', () => {
    expect(cityFacts('gent').kinds.paidHol).toBe('mixed');
    expect(answer('gent')).toBe(`${ASK} Most paid curbs are free on the City's holidays. No parking hours still apply on them.`);
  });
  it('Sydney: mixed, most paid sides charging (their signs name every day or public holidays)', () => {
    expect(cityFacts('sydney').kinds.paidHol).toBe('mostRun');
    expect(answer('sydney')).toBe(`${ASK} Most paid curbs charge on holidays too. Some no parking hours still apply on them.`);
    expect(todayLine('sydney', '2026-12-25T12:00:00+11:00')).toBe('Today is Christmas Day: most paid curbs charge as usual. Some no parking hours still apply.');
  });
  it('a city whose paid curbs are free on holidays says so (Lisbon), and its line for today', () => {
    expect(cityFacts('lisbon').kinds.paidHol).toBe('stop');
    expect(answer('lisbon')).toBe(`${ASK} Paid curbs are free on the City's holidays. No parking hours still apply on them.`);
    expect(todayLine('lisbon', '2026-12-25T12:00:00Z')).toBe('Today is Christmas Day: paid curbs are free. No parking hours still apply.');
  });
});
