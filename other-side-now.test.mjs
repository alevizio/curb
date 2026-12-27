// The card's "Other side" fact while the rule across the street is already on: "now", in red, in the page's language, on every
// city's map page, never the start of the window it is in. Until 2026-12-26 it read the window's start (sweepWords' head): a
// Paris delivery bay, no parking 7 to 20, read "lun. 7 h" at Monday 6 PM (index.html openSheet, `_otherOn`). Each page is its
// generated <id>.html run in a VM (lib/fixtures/city-page-vm.mjs), with a test block added: one side inside its window (a
// sweep, and a no parking rule where the city has them), the other side swept on Thursdays, whose card is read.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CITIES = (() => { const g = {}; vm.createContext(g); vm.runInContext(read('./lib/city-configs.js'), g); return Object.keys(g.CITY_CONFIGS); })()
  .filter((id) => existsSync(new URL(`./${id}.html`, import.meta.url)) && existsSync(new URL(`./data/${id}/segments.json`, import.meta.url)));
// the language each page is read in: its city's first language with a layer of its own, else English (British and Australian
// pages are always in theirs)
const LAYERED = /^(fr|nl|es|sv|it|da|cs|pt|de)\b/;
const langOf = (id) => (JSON.parse(read(`./data/${id}/city.json`)).languages || []).find((l) => LAYERED.test(l))?.split('-')[0] || 'en';

// the city has no parking hours of its own (rule flag 32, not around the clock, on a side that isn't paid)
const hasBans = (data) => data.b.some((b) => b.d.some(([, , rules]) => !rules.some((r) => r[5] & 128) && rules.some((r) => (r[5] & 32) && !(r[1] === 0 && r[2] === 24))));
const RULES = { sweep: [2, 9, 11, 31, 0, 0], 'no parking': [2, 8, 20, 31, 0, 33] };
const THURSDAY = [4, 9, 11, 31, 0, 0];

describe('the "Other side" fact while the rule across the street is on: "now", never its start', () => {
  it('finds the pages', () => expect(CITIES).toEqual(expect.arrayContaining(['paris', 'austin', 'florence', 'brisbane', 'sao-paulo'])));
  for (const id of CITIES) {
    it(id, async () => {
      const lang = langOf(id), kinds = [];
      let keys = null;
      const P = cityPage(id, lang, { edit: (data) => {
        const two = data.b.find((b) => b.d.length === 2);
        if (!two) return;
        keys = [two.d[0][1], two.d[1][1]];
        for (const [kind, rule] of Object.entries(RULES)) {
          if (kind === 'no parking' && !hasBans(data)) continue;
          kinds.push(kind);
          data.b.unshift({ ...two, c: `other-on-${kind.replace(' ', '-')}`, d: [[two.d[0][0], two.d[0][1], [rule]], [two.d[1][0], two.d[1][1], [THURSDAY]]] });
        }
      } });
      expect(keys, 'a block with two sides').not.toBe(null);
      const blocks = await P.run('PLACE.load()');
      const layered = /\/lib\/i18n-/.test(read(`./${id}.html`));
      for (const kind of kinds) {
        Object.assign(P.g, { __b: blocks.find((b) => b.c === `other-on-${kind.replace(' ', '-')}`), __ka: keys[0], __kb: keys[1] });
        const start = P.run('(() => { let n = null; PLACE.rowsOf(__b).filter((r) => sideKeyOf(r) === __ka).forEach((r) => { const x = nextSweep(r); if (x && (!n || +x.start < +n.start)) n = x; }); return n && +n.start; })()');
        expect(start, `${kind}: a window coming`).toBeTruthy();
        P.clock.now = start + 7 * 60e3;
        P.run('if (__b.n) rangeCache[__b.c] = { lo: __b.n[0], hi: __b.n[1] }; drawSegments(PLACE.rowsOf(__b)); globalThis.__o = segCache.find((x) => x.side.key === __kb);');
        expect(P.run('(() => { const a = __o.group.sides.find((s) => s.key === __ka); return !!a.ns && Date.now() >= +a.ns.start && Date.now() < +a.ns.end; })()'), `${kind}: the other side inside its window`).toBe(true);
        P.run('openSheet(__o.group, __kb)');
        // the card as the page shows it, translated by its layer, beside the page's own word for "now" in the same place
        const body = new El('body', {}, null), box = (html) => { const e = new El('div', {}, body); body.childNodes.push(e); return parse(html, e); };
        const card = box(P.els.sheetBody.innerHTML), own = box('<div class="facts"><div><span class="fl">Other side</span><span class="fv red">now</span></div></div>');
        const facts = card.querySelector('.facts').children, at = facts.findIndex((f) => words(f.children[0]) === 'Other side');
        expect(at, `${kind}: the card has an Other side fact`).toBeGreaterThanOrEqual(0);
        const cell = facts[at].children[1];
        expect(cell.classList.contains('red'), `${kind}: in red`).toBe(true);
        if (layered) P.translate(body);
        const now = words(own.querySelector('.fv'));
        if (lang !== 'en') expect(now, `${kind}: "now" in ${lang}`).not.toBe('now');
        expect(words(cell), `${kind}: the Other side fact`).toBe(now);
        // (a quarter of the card at 390 px holds about 8 letters of a fact: French's "maintenant", 10, ran 7 px past it)
        expect(Math.max(...now.split(' ').map((w) => w.length)), `${kind}: "${now}" fits a narrow column`).toBeLessThanOrEqual(8);
      }
    }, 30000);
  }
});
