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

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ---- a small DOM: what the language layers read and write ----
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] !== '#' ? ENT[e] ?? m : String.fromCodePoint(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1))));
class Text { constructor(data, parent) { this.nodeType = 3; this.data = data; this.parentElement = parent; } get textContent() { return this.data; } }
class El {
  constructor(tag, attrs, parent) { this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = attrs; this.childNodes = []; this.parentElement = parent; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get classList() { const c = String(this.attrs.class || '').split(/\s+/); return { contains: (x) => c.includes(x) }; }
  getAttribute(a) { return Object.prototype.hasOwnProperty.call(this.attrs, a) ? this.attrs[a] : null; }
  setAttribute(a, v) { this.attrs[a] = String(v); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  get nextElementSibling() { const k = this.parentElement ? this.parentElement.children : []; return k[k.indexOf(this) + 1] || null; }
  // the selectors the layers use: a tag, classes and attributes, in a list
  matches(sel) {
    return sel.split(',').some((one) => {
      const m = one.trim().match(/^([\w-]*)((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/);
      return !!m && (!m[1] || m[1].toUpperCase() === this.tagName) && (!m[2] || m[2].slice(1).split('.').every((c) => this.classList.contains(c)))
        && (m[3].match(/\[[^\]]+\]/g) || []).every((a) => { const [, k, v] = a.match(/^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/); return this.getAttribute(k) != null && (v == null || this.getAttribute(k) === v); });
    });
  }
  closest(sel) { for (let e = this; e; e = e.parentElement) if (e.matches(sel)) return e; return null; }
  querySelector(sel) { const last = sel.trim().split(/\s+/).pop(); for (const n of walk(this)) if (n.nodeType === 1 && n.matches(last)) return n; return null; }
}
function* walk(root) { for (const n of root.childNodes) { yield n; if (n.nodeType === 1) yield* walk(n); } }
function parse(html, root) {
  let cur = root;
  for (const m of String(html).matchAll(/<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g)) {
    if (m[5] != null) cur.childNodes.push(new Text(decode(m[5]), cur));
    else if (m[2]) {
      const attrs = {};
      for (const a of m[3].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1]] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const e = new El(m[2], attrs, cur); cur.childNodes.push(e);
      if (!m[4] && !VOID.has(m[2].toLowerCase())) cur = e;
    } else if (m[1]) for (let e = cur; e && e !== root; e = e.parentElement) if (e.tagName === m[1].toUpperCase()) { cur = e.parentElement; break; }
  }
  return root;
}
const treeWalker = (root, mask) => { const it = walk(root); return { nextNode() { for (;;) { const r = it.next(); if (r.done) return null; if ((r.value.nodeType === 3 && mask & 4) || (r.value.nodeType === 1 && mask & 1)) return r.value; } } }; };
// an element's words, one text node after the other
const words = (e) => (e ? [...walk(e)].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ').replace(/\s+/g, ' ').trim() : '');

// ---- a page in a VM: its scripts as the browser runs them, everything else a stand-in that takes any call ----
const ANY = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : ANY()),
  apply: () => ANY(), construct: () => ANY(), set: () => true, has: () => false,
});
function cityPage(id, lang, { patch, edit } = {}) {
  let html = read(`./${id}.html`);
  if (patch) html = html.split(patch[0]).join(patch[1]);
  const els = {}, store = { curbLang: lang, curbOnboarded: '1', curbFirstSheet: '1' }, clock = { now: Date.parse('2026-12-15T12:00:00Z') };
  const el = (eid) => els[eid] || (els[eid] = new Proxy({ innerHTML: '', textContent: '', hidden: false, attrs: {} }, {
    get: (t, k) => (k in t ? t[k] : k === 'setAttribute' ? (a, v) => { t.attrs[a] = String(v); } : k === 'getAttribute' ? (a) => t.attrs[a] ?? null : ANY()),
    set: (t, k, v) => { t[k] = v; return true; },
  }));
  const data = JSON.parse(read(`./data/${id}/segments.json`));
  edit(data);
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  let start = null;   // the language layer's start, which waits for the page (DOMContentLoaded)
  const doc = { readyState: 'loading', referrer: '', documentElement: { lang: 'en', style: ANY(), classList: ANY() }, body: ANY(), head: ANY(),
    getElementById: el, querySelector: () => null, querySelectorAll: () => [], createElement: () => ANY(), write() {}, createTreeWalker: treeWalker,
    addEventListener: (ev, fn) => { if (ev === 'DOMContentLoaded') start = fn; } };
  const g = {
    console, Date: FakeDate, Math, JSON, Promise, URLSearchParams, URL, Intl, Set, Map, WeakMap, Array, Object, String, Number, RegExp, Error, Symbol,
    encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isFinite, isNaN,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    location: { search: '', pathname: '/' + id, origin: 'http://localhost', hostname: 'localhost', href: 'http://localhost/' + id, reload() {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent: 'node', language: 'en-US', languages: ['en-US'] },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), getComputedStyle: () => ({ getPropertyValue: () => '', paddingBottom: '0' }),
    innerHeight: 844, innerWidth: 390, devicePixelRatio: 2, addEventListener() {}, removeEventListener() {},
    fetch: async (u) => {
      const p = String(u).replace(/^\//, '').split('?')[0];
      if (p === `data/${id}/segments.json`) return { ok: true, status: 200, json: async () => data };
      if (!/^(data|lib|basemap)\//.test(p) || !existsSync(new URL(`./${p}`, import.meta.url))) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
      const t = read(`./${p}`); return { ok: true, status: 200, json: async () => JSON.parse(t), text: async () => t };
    },
    MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
    IntersectionObserver: class { observe() {} disconnect() {} }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 },
    L: ANY(), maplibregl: ANY(), pmtiles: ANY(), CSS: { supports: () => false },
    document: new Proxy(doc, { get: (t, k) => (k in t ? t[k] : ANY()), set: (t, k, v) => { t[k] = v; return true; } }),
  };
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g);
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = (m[1].match(/src="([^"]+)"/) || [])[1];
    if (/ld\+json/.test(m[1]) || (src && !src.startsWith('/lib/'))) continue;
    vm.runInContext(src ? read('.' + src.split('?')[0]) : m[2], g, { filename: src || `${id}.html` });
  }
  const run = (code) => vm.runInContext(code, g);
  return { g, els, run, clock, html: () => doc.documentElement.lang, translate: (body) => { doc.body = body; start(); } };
}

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
    Object.assign(CARINFO, { rows: __o.side.rows.filter((r) => r.weekday), cnn: String(__o.group.cnn), key: __o.side.key }); updateCarPill();`);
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
const OWN = { nl: ['in', 'Open', 'details', 'week'], da: ['side', 'for'], it: ['in', 'Fine'] };
// British English (lib/i18n-gb.js) is English: its window must be in its own words, a parking rule's, never a sweep's, with the
// clock and dates as UK signs write them
const NOT_BRITISH = /\b(Sweeping|sweeping|Sweeps|sweeps|Sweep|sweep|truck)\b|\d ?(AM|PM)\b|\b\d{1,2}\/\d{1,2}\b/g;
const english = (lang, text) => [...new Set(text.match(lang === 'en-GB' ? NOT_BRITISH : ENGLISH) || [])].filter((w) => !(OWN[lang] || []).includes(w));

// Every map page in another language, in each of its languages; and the two dialects no city's page shows yet (Buenos Aires's
// Spanish, Brazil's Portuguese), on a page of their layer
const PAGE_LANG = { fr: 'fr', 'fr-FR': 'fr', 'fr-BE': 'fr', 'fr-CH': 'fr', nl: 'nl', 'nl-BE': 'nl', es: 'es', 'es-ES': 'es', sv: 'sv', it: 'it', da: 'da', 'pt-PT': 'pt', 'pt-BR': 'pt', 'en-GB': 'en-GB' };
const PAGES = readdirSync(new URL('./data/', import.meta.url)).filter((id) => existsSync(new URL(`./${id}.html`, import.meta.url)) && existsSync(new URL(`./data/${id}/city.json`, import.meta.url)))
  .flatMap((id) => [...new Set((JSON.parse(read(`./data/${id}/city.json`)).languages || []).map((l) => PAGE_LANG[l]).filter(Boolean))].map((lang) => ({ id, lang, name: `${id} (${lang})` })))
  .concat([{ id: 'barcelona', lang: 'es', name: 'Buenos Aires\'s Spanish, on barcelona', patch: [",'es-ES');", ",'es');"] },
    { id: 'lisbon', lang: 'pt', name: 'Brazil\'s Portuguese, on lisbon', patch: ['"dialect":"pt-PT"', '"dialect":"pt-BR"'] }]);

/* The sides each page draws inside a window: a day sweep and a night sweep (every page but a British one, whose city has parking
   rules and no sweeping), and where the city's data has them, no parking hours and permit holders' hours, on a block of its own
   (its first block with two sides, its street and side names) tried on Tuesday Dec 15 2026; then the first side of each kind in
   the city's own data (a listed date, a winter night) */
function cases(data, lang) {
  const two = data.b.find((b) => b.d.length === 2);
  const timed = (f) => data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => (r[5] & f) && !(r[5] & 128) && !(r[1] === 0 && r[2] === 24))));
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
          for (const r of by[k]) { const x = nextSweep(r); if (!x) continue;
            const t = r.flags & 256 ? 'permit holders' : r.flags & 4 ? 'a winter night' : r.flags & 32 ? 'no parking' : r.dates ? 'a listed date' : 'a sweep';
            if (!seen.has(t)) { seen.add(t); out.push(['its own ' + t, String(b.c), k, +x.start, t === 'no parking' || t === 'permit holders']); } } } } return out; })()`);
      const found = [];
      for (const [name, c, key, start, ban] of [...tests, ...own]) {
        const w = await windowOf(P, c, key, start);
        expect(w && w.inWindow, `${name}: a window to show`).toBe(true);
        if (ban && w.pill) expect(w.pill, `${name}: the car pill says the rule`).not.toMatch(/Sweeping now/);
        expect(w.lang.startsWith(pg.lang), `${name}: the page in ${pg.lang}`).toBe(true);
        for (const [place, text] of Object.entries(w.places)) { const en = english(pg.lang, text); if (en.length) found.push(`${name} · ${place}: [${en}] ${text}`); }
        // the watch it saves carries the page's language, and its pushes say it
        if (pg.lang !== 'en-GB') expect(w.spot && w.spot.lang, `${name}: the watch's language`).toBe(pg.lang);
        for (const key of !w.spot ? [] : w.night ? ['tonight'] : ['eve', 'morn', 'lead']) {
          const p = renderOne(w.spot, key), en = english(pg.lang, `${p.title} ${p.body}`);
          if (en.length) found.push(`${name} · the ${key} push: [${en}] ${p.title} | ${p.body}`);
        }
      }
      expect(found).toEqual([]);
    }, 30000);
  }
});
