// Every public city's landing page (/<id>/about, scripts/cities/city-pages.mjs; owner, 2026-11-30: "a landing page per city
// with the neighborhoods ... same structure for all cities"): the same sections in the same order on every city, and a
// neighborhood grid that links every neighborhood page of the city (scripts/cities/city-hoods.mjs) and only pages that exist.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PUBLIC } from './public.mjs';
import { hoodLinks } from './city-hoods.mjs';
import { GRID } from './city-pages.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => readFileSync(ROOT + f, 'utf8');
const fileOf = (href) => { const m = /^\/([a-z-]+)\/n(?:\/([a-z0-9-]+))?$/.exec(href); return m && `${m[1]}/n/${m[2] || 'index'}.html`; };

describe('a city\'s landing page', () => {
  for (const id of PUBLIC) {
    const page = read(`${id}/about.html`), links = hoodLinks(id);
    it(`${id}: the rules, its neighborhoods, its holidays and its sources, in that order`, () => {
      expect([...page.matchAll(/<section class="wrap[^"]*" id="([a-z]+)">/g)].map((m) => m[1])).toEqual(['rules', 'neighborhoods', 'holidays', 'data']);
    });
    it(`${id}: the neighborhood grid links every neighborhood page and only pages that exist`, () => {
      const sec = page.match(/<section class="wrap sec" id="neighborhoods">([\s\S]*?)<\/section>/)[1];
      const hrefs = [...sec.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
      for (const h of hrefs) {
        expect(fileOf(h), `${id}: ${h} is not a /${id}/n page`).toBeTruthy();
        expect(existsSync(ROOT + fileOf(h)), `${id}: ${h} has no page`).toBe(true);
      }
      const want = [...links.hoods.map((h) => h.path), ...(links.rest ? [links.rest.path] : [])];
      expect([...new Set(hrefs.filter((h) => h !== `/${id}/n`))].sort(), id).toEqual(want.filter((h) => h !== `/${id}/n`).sort());
      expect(hrefs, id).toContain(`/${id}/n`);
      // the cards: the ones with the most blocks (all of them up to GRID), the rest A to Z under them
      // (a British city's pages call a block a "section": lib/i18n-gb.js gbHtml)
      const cards = [...sec.matchAll(/<a href="([^"]+)"><b>(?:[^<]|<wbr>)*<\/b><span>([\d,]+) (?:blocks?|sections?)<\/span><\/a>/g)];
      expect(cards.length, id).toBe(links.hoods.length ? Math.min(GRID, links.hoods.length) : 1);
      expect(sec.includes('<details class="hall">'), id).toBe(links.hoods.length > GRID);
      expect(page.includes(' data-city-hoods="0"'), id).toBe(!links.hoods.length);
    });
    const c = JSON.parse(read(`data/${id}/city.json`));
    // "Is there street sweeping today?" said Everett's and Revere's stops on holidays, and their holidays section that the City names none
    if (!Object.keys(c.holidays || {}).length) it(`${id}: names no holidays, so its page never says a rule stops on them`, () => {
      expect(page).not.toMatch(/stops? on the \w+'s holidays|free on the \w+'s holidays|"holidays":"(?:stop|mixed)"/);
      const own = (c.words || {}).holidays;   // a City that says it itself (Utrecht, where you pay on every holiday) keeps its own words
      expect(page).toContain(own ? own.split('. ')[0] : 'keep the rules on holidays too');
    });
    // a city of kinds of curb (city.json `kinds`: Austin, public since 2026-12-14): the same frame, in its own terms
    if (c.kinds) it(`${id}: asks if you pay today and where, says a blank street isn't free and what a holiday stops, as FAQ data too`, () => {
      const ld = JSON.parse(page.match(/<script type="application\/ld\+json">\n([^\n]+)\n<\/script>/)[1]);
      const qs = ld['@graph'].find((x) => x['@type'] === 'FAQPage').mainEntity.map((q) => q.name);
      // (a city with no paid curb, Casey's: no "Do you pay" question nor its line for today; its rules' question first)
      const paid = JSON.parse(read(`data/${id}/segments.json`)).b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 128)));
      expect(qs.slice(0, paid ? 2 : 1)).toEqual([...(paid ? [`Do you pay to park in ${c.name} today?`] : []), `How does parking work in ${c.name}?`]);
      for (const [q] of c.words.faq || []) expect(qs).toContain(q);
      // (a City that names no holidays, Den Haag: no question about them; its holidays section says so)
      const holidays = Object.keys(c.holidays || {}).length > 0;
      expect(qs).toEqual(expect.arrayContaining(['Is a blank street free?', ...(holidays ? ['Is parking free on holidays?'] : []), 'What does a ticket cost?']));
      if (paid) expect(page).toContain('<p class="today rise d2" id="today" hidden></p>');
      else expect(page).not.toContain('id="today"');
      // (one with street sweeping bans too, Sydney's Chatswood: city.json kindFines.sweep, says so)
      expect(page).not.toMatch(c.kindFines && c.kindFines.sweep ? /rules? rule|parking rules works?\b/i : /rules? rule|parking rules works?\b|sweep/i);
    });
  }
});
