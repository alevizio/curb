// A side while it is being swept, or while its no parking hours are on, on every map page shown in another language than
// English (a city.json `languages`): the verdict, the card's facts and schedule line, the other side's row, the hover card,
// the car pill and its label, the toast that turning alerts on shows, and the pushes of the watch it saves. Each page is its
// generated <id>.html run in a VM with a fake browser (its own scripts, its city's data with test blocks added), and its
// language layer (lib/i18n-*.js) translates what the page drew through a small DOM, as it does on the page. Until 2026-12-15
// a French page said "RESTRICTED / SWEEPING NOW" on a side being swept, and most layers left more of the window in English.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { renderOne } from './lib/notify-core.js';
import { cityPage, El, Text, parse, words } from './lib/fixtures/city-page-vm.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

/* What the page shows while one side of a block is inside its window (7 minutes in), translated: the sheet of that side, the
   hover card, the car pill on it, the toast of turning its alerts on, the sheet of the other side (its "Other side" row), and
   the watch it saves. */
async function windowOf(P, c, key, start) {
  const { g, els, run, clock } = P;
  g.__k = key;
  g.__b = (await run('PLACE.load()')).find((b) => String(b.c) === String(c));
  if (start == null) start = run('(() => { let n = null; PLACE.rowsOf(__b).filter((r) => sideKeyOf(r) === __k).forEach((r) => { const x = nextSweep(r); if (x && (!n || +x.start < +n.start)) n = x; }); return n && +n.start; })()');
  if (start == null) return null;
  clock.now = start + 7 * 60e3;
  run('if (__b.n) rangeCache[__b.c] = { lo: __b.n[0], hi: __b.n[1] }; drawSegments(PLACE.rowsOf(__b)); globalThis.__o = segCache.find((x) => x.side.key === __k);');
  const inWindow = run('!!__o.side.ns && Date.now() >= +__o.side.ns.start && Date.now() < +__o.side.ns.end');
  run('openSheet(__o.group, __o.side.key)');
  const sheet = els.sheetBody.innerHTML, tip = run('previewHtml(__o.group, __o.side)');
  run(`CAR.marker = {}; CAR.at = { cnn: String(__o.group.cnn), key: __o.side.key };
    Object.assign(CARINFO, { rows: __o.side.rows.filter((r) => r.weekday && !r.mix), cnn: String(__o.group.cnn), key: __o.side.key }); updateCarPill();`);
  const pill = els.carPill.hidden ? '' : els.carPill.innerHTML, label = els.carPill.hidden ? '' : els.carPill.attrs['aria-label'];
  const spot = JSON.parse(run('(() => { const a = armFor(__o.side, new Date()), s = alertSpotFor(__o.group, __o.side, a.armNs, a.armRow); if (s) armedToast(s); return JSON.stringify(s); })()'));
  const toast = els.toast.textContent;
  run('globalThis.__k2 = (__o.group.sides.find((s) => s !== __o.side) || {}).key; if (__k2) openSheet(__o.group, __k2);');
  const other = g.__k2 ? els.sheetBody.innerHTML : '';
  // on the page, as its layer translates it
  const body = new El('body', {}, null), box = (html, attrs = {}) => { const e = new El('div', attrs, body); body.childNodes.push(e); return parse(html, e); };
  const S = box(sheet), T = box(tip), C = box(pill, label ? { 'aria-label': label } : {}), O = box(''), F = box(other);
  O.childNodes.push(new Text(toast, O));
  P.translate(body);
  const at = (root, sel) => words(root.querySelector(sel));
  return {
    inWindow, lang: P.html(), spot, night: run('__o.side.ns.fromH') < 6, pill,
    places: {
      verdict: at(S, '.verdict'), facts: (S.querySelector('.facts')?.children || []).map(words).join(' ¦ '), schedule: at(S, '.asched'),
      afterpass: at(S, '.afterpass'), 'other side': at(F, '.sides'), 'hover card': T.children.map(words).join(' ¦ '),
      'car pill': words(C), 'car pill label': C.getAttribute('aria-label') || '', toast: words(O),
    },
  };
}

// The window's English: the words the page writes in those places (index.html relPhrase, previewHtml, openSheet, updateCarPill,
// armedToast; scripts/cities/city-page.mjs), less the ones that are also words of a page's language
const ENGLISH = /\b(Restricted|Sweeping|sweeping|Sweeps|sweeps|sweep|now|until|Until|Ends|Other|side|Fine|Tickets?|Ticketed|every|week|then|Click|details|alerts?|Alerts?|Your|The|car|its|Open|Heads-up|night|before|truck|ping|set|Move|move|shortly|tonight|tomorrow|No|parking|Permit|holders|only|hr|AM|PM|to|and|for|in)\b/g;
const OWN = { nl: ['in', 'Open', 'details', 'week'], da: ['side', 'for'], it: ['in', 'Fine'], de: ['in'] };
// British English (lib/i18n-gb.js) is English: its window must be in its own words, a parking rule's, never a sweep's, with the
// clock and dates as UK signs write them
const NOT_BRITISH = /\b(Sweeping|sweeping|Sweeps|sweeps|Sweep|sweep|truck)\b|\d ?(AM|PM)\b|\b\d{1,2}\/\d{1,2}\b/g;
const english = (lang, text) => [...new Set(text.match(lang === 'en-GB' ? NOT_BRITISH : ENGLISH) || [])].filter((w) => !(OWN[lang] || []).includes(w));
// Brazil's Portuguese ('pt-BR': São Paulo) is Portuguese too: its window must be in Brazil's words, never Portugal's (a "troço", a "coima",
// "rebocado", "Mude o carro", "Avisamo-lo", "esta noite" in a push: lib/i18n-pt.js BR, lib/notify-core.js COPY_PT['pt-BR'])
const PORTUGAL = /(?<!\p{L})(troços?|coimas?|lugar(es)?|rebocad[ao]s?|ecrã|Mude o carro|mude o carro|Mude-o|mude-o|Avisamo-lo|avisa-o|avisam-no|dístico|Câmara|varredora)(?!\p{L})/gu;
const portugal = (text) => [...new Set(text.match(PORTUGAL) || [])];

// Every map page in another language, in each of its languages; and the two dialects no city's page shows yet (Buenos Aires's
// Spanish, Brazil's Portuguese), on a page of their layer
const PAGE_LANG = { fr: 'fr', 'fr-FR': 'fr', 'fr-BE': 'fr', 'fr-CH': 'fr', nl: 'nl', 'nl-BE': 'nl', es: 'es', 'es-ES': 'es', sv: 'sv', it: 'it', da: 'da', cs: 'cs', 'pt-PT': 'pt', 'pt-BR': 'pt', 'en-GB': 'en-GB',
  // German: Austria's (Vienna); Switzerland's and Germany's have no city on the map yet
  de: 'de', 'de-CH': 'de', 'de-AT': 'de' };
const PAGES = readdirSync(new URL('./data/', import.meta.url)).filter((id) => existsSync(new URL(`./${id}.html`, import.meta.url)) && existsSync(new URL(`./data/${id}/city.json`, import.meta.url)))
  .flatMap((id) => { const langs = JSON.parse(read(`./data/${id}/city.json`)).languages || [];
    return [...new Set(langs.map((l) => PAGE_LANG[l]).filter(Boolean))].map((lang) => ({ id, lang, name: `${id} (${lang})`, ...(lang === 'pt' && langs.includes('pt-BR') ? { br: true } : {}) })); })
  .concat([{ id: 'barcelona', lang: 'es', name: 'Buenos Aires\'s Spanish, on barcelona', patch: [",'es-ES');", ",'es');"] },
    { id: 'lisbon', lang: 'pt', name: 'Brazil\'s Portuguese, on lisbon', patch: ['"dialect":"pt-PT"', '"dialect":"pt-BR"'], br: true }]);

/* The sides each page draws inside a window: a day sweep and a night sweep (every page but a British one, whose city has parking
   rules and no sweeping), and where the city's data has them, no parking hours and permit holders' hours, on a block of its own
   (its first block with two sides, its street and side names) tried on Tuesday Dec 15 2026; then the first side of each kind in
   the city's own data (a listed date, a winter night, a side paid, then residents only in its residents' hours). A city whose
   only such hours are those of its sides paid, then residents only (Valencia's orange zone, Lisbon's curbs paid by day: the
   page reads them by the hour, scripts/cities/city-page.mjs's mixed edits) has them read there, not on a test block */
function cases(data, lang) {
  const two = data.b.find((b) => b.d.length === 2);
  const timed = (f) => data.b.some((b) => b.d.some(([, , rules]) => !rules.some((r) => r[5] & 128) && rules.some((r) => (r[5] & f) && !(r[1] === 0 && r[2] === 24))));
  const tests = [];
  // [name, block, side, its window's start (null: the side's next), a no parking or permit rule (its car pill says its rule,
  // never a sweep: scripts/cities/city-page.mjs)]
  const add = (c, name, a, b) => { data.b.unshift({ ...two, c, d: [[two.d[0][0], two.d[0][1], [a]], [two.d[1][0], two.d[1][1], [b]]] }); tests.push([name, c, two.d[0][1], null, !!(a[5] & 32)]); };
  if (lang !== 'en-GB') { add('window-day', 'a sweep, 9 to 11 AM', [2, 9, 11, 31, 0, 0], [2, 8, 20, 31, 0, timed(32) ? 33 : 0]); add('window-night', 'a night sweep, 12 to 6 AM', [3, 0, 6, 31, 0, 0], [3, 0, 6, 31, 0, 0]); }
  if (timed(32)) add('window-ban', 'no parking, 8 AM to 8 PM', [2, 8, 20, 31, 0, 33], [2, 9, 11, 31, 0, lang === 'en-GB' ? 33 : 0]);
  if (timed(256)) add('window-permit', 'permit holders only, 9 AM to 6 PM', [2, 9, 18, 31, 0, 289], [2, 8, 20, 31, 0, 33]);
  return tests;
}

describe('a side inside its window, on every page in another language: no English', () => {
  for (const pg of PAGES) {
    it(pg.name, async () => {
      let tests = [];
      const P = cityPage(pg.id, pg.lang, { patch: pg.patch, edit: (data) => { tests = cases(data, pg.lang); } });
      // the city's own sides: the first rule of each kind with a window coming, inside that window
      const blocks = await P.run('PLACE.load()');
      P.g.__all = blocks.filter((b) => !/^window-/.test(String(b.c)));
      const own = P.run(`(() => { const out = [], seen = new Set(); for (const b of __all) { const by = {};
        PLACE.rowsOf(b).forEach((r) => (by[sideKeyOf(r)] = by[sideKeyOf(r)] || []).push(r));
        for (const k in by) { if (by[k].some((r) => r.kind)) continue;
          for (const r of by[k]) { const x = !(r.mix && r.flags & 128) && nextSweep(r); if (!x) continue;
            const t = r.flags & 256 ? 'permit holders' : r.flags & 4 ? 'a winter night' : r.flags & 32 ? 'no parking' : r.dates ? 'a listed date' : 'a sweep';
            if (!seen.has(t)) { seen.add(t); out.push(['its own ' + t, String(b.c), k, +x.start, t === 'no parking' || t === 'permit holders']); } } } } return out; })()`);
      const found = [];
      for (const [name, c, key, start, ban] of [...tests, ...own]) {
        const w = await windowOf(P, c, key, start);
        expect(w && w.inWindow, `${name}: a window to show`).toBe(true);
        if (ban && w.pill) expect(w.pill, `${name}: the car pill says the rule`).not.toMatch(/Sweeping now/);
        expect(w.lang.startsWith(pg.lang), `${name}: the page in ${pg.lang}`).toBe(true);
        for (const [place, text] of Object.entries(w.places)) { const en = english(pg.lang, text); if (en.length) found.push(`${name} · ${place}: [${en}] ${text}`);
          // (the Lisbon page patched into Brazil's dialect keeps Lisbon's own sentences, the line under the card, in Portugal's words)
          const pt = pg.br && !(pg.patch && place === 'afterpass') ? portugal(text) : []; if (pt.length) found.push(`${name} · ${place}: Portugal's [${pt}] ${text}`); }
        // the watch it saves carries the page's language, and its pushes say it
        if (pg.lang !== 'en-GB') expect(w.spot && w.spot.lang, `${name}: the watch's language`).toBe(pg.lang);
        for (const key of !w.spot ? [] : w.night ? ['tonight'] : ['eve', 'morn', 'lead']) {
          const p = renderOne(w.spot, key), en = english(pg.lang, `${p.title} ${p.body}`);
          if (en.length) found.push(`${name} · the ${key} push: [${en}] ${p.title} | ${p.body}`);
          // (the Lisbon page patched into Brazil's dialect saves a Lisbon watch, worded in Portugal's: only São Paulo's pushes are Brazil's)
          const pt = pg.br && !pg.patch ? portugal(`${p.title} ${p.body}`) : []; if (pt.length) found.push(`${name} · the ${key} push: Portugal's [${pt}] ${p.title} | ${p.body}`);
        }
      }
      expect(found).toEqual([]);
    }, 30000);
  }
});

// The car pill while the car's side is inside its no parking hours (rule flag 32), on every page whose city has them, English
// pages included (Austin, Chicago, Toronto): the rule ("No parking now", "Permit holders only now", Perth's "Loading zone now"), never "Sweeping now", as the
// verdict and the hover card say it (scripts/cities/city-page.mjs). The page's own drawCar puts the car on the city's first such
// side, 7 minutes into its window.
const CITIES = (() => { const g = {}; vm.createContext(g); vm.runInContext(read('./lib/city-configs.js'), g); return Object.keys(g.CITY_CONFIGS); })();
// (a side paid, then residents only has no car pill, as a paid side: its residents' hours read by the hour, city-page.mjs)
const BAN_PAGES = CITIES.filter((id) => existsSync(new URL(`./${id}.html`, import.meta.url))
  && JSON.parse(read(`./data/${id}/segments.json`)).b.some((b) => b.d.some(([, , rules]) => !rules.some((r) => r[5] & 128) && rules.some((r) => (r[5] & 32) && r[0] >= 0 && !(r[1] === 0 && r[2] === 24)))));

describe('the car pill says a no parking rule, on every page that has one', () => {
  it('finds the pages', () => expect(BAN_PAGES).toEqual(expect.arrayContaining(['austin', 'chicago', 'toronto', 'paris', 'camden'])));
  for (const id of BAN_PAGES) {
    it(id, async () => {
      const P = cityPage(id, 'en');
      P.g.__all = await P.run('PLACE.load()');
      // (never a side paid, then no parking or residents only: its pill is a paid side's, hidden, as BAN_PAGES picks a page by)
      const at = P.run(`(() => { for (const b of __all) for (const r of PLACE.rowsOf(b)) { if (r.kind || r.mix || !r.weekday || !isBanRow(r)) continue;
        const x = nextSweep(r); if (x) return { c: String(b.c), k: sideKeyOf(r), start: +x.start, permit: (r.flags & 256) !== 0, loading: (r.flags & 1024) !== 0 }; } return null; })()`);
      P.clock.now = at.start + 7 * 60e3;
      Object.assign(P.g, { __c: at.c, __k: at.k });
      await P.run(`(async () => { CAR.link = { cnn: __c, side: __k, style: 'd' }; CAR.on = ''; await drawCar(); })()`);
      const rule = at.permit ? 'Permit holders only' : at.loading ? 'Loading zone' : 'No parking';
      expect(P.els.carPill.hidden).toBe(false);
      expect(words(parse(P.els.carPill.innerHTML, new El('div', {}, null)))).toBe(`The car ${rule} now now`);
      expect(P.els.carPill.attrs['aria-label']).toBe(`The car: ${rule.toLowerCase()} now. Open its side`);
    }, 30000);
  }
});

// The hover card's side line, "North side · sweeps TUE 9AM to 11AM", in every language: the weekday stays a weekday before its
// hours, as the sign badge and the facts write it, never turned into a date. Until 2026-12-15 Florence's read "pulizia 9 MAR–11",
// March 9, for every Tuesday: Italian's "MAR" is both martedì and marzo.
describe('the hover card writes a weekday as a weekday, in every language', () => {
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  for (const pg of PAGES) {
    it(pg.name, async () => {
      const P = cityPage(pg.id, pg.lang, { patch: pg.patch, edit: (data) => {
        const two = data.b.find((b) => b.d.length === 2);
        DAYS.forEach((_, d) => data.b.unshift({ ...two, c: `weekday-${d}`, d: [[two.d[0][0], two.d[0][1], [[d, 9, 11, 31, 0, 0]]]] }));
      } });
      const blocks = await P.run('PLACE.load()');
      const tips = DAYS.map((_, d) => { P.g.__b = blocks.find((b) => b.c === `weekday-${d}`);
        return P.run('drawSegments(PLACE.rowsOf(__b)); previewHtml(segCache[0].group, segCache[0].side)'); });
      // the page's word for each day, as its sign badge writes it, and each hover card, translated as the page translates them
      const body = new El('body', {}, null), box = (html) => { const e = new El('div', {}, body); body.childNodes.push(e); return parse(html, e); };
      const badges = DAYS.map((day) => box(`<div class="badge"><div class="d">${day}</div></div>`)), cards = tips.map(box);
      P.translate(body);
      const wrong = DAYS.map((day, d) => {
        const word = words(badges[d]).toLowerCase(), line = words(cards[d].children[2]), at = line.toLowerCase().indexOf(word + ' ');
        return at >= 0 && at < line.search(/\d/) ? null : `${day}: "${line}" (the day reads "${word}")`;
      }).filter(Boolean);
      expect(wrong).toEqual([]);
    }, 30000);
  }
});
