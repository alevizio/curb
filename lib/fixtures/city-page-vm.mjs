// A city's generated map page (<id>.html) run in a VM with a fake browser, for tests: its own scripts in order (lib/*.js and the
// inline ones), its city's data (`edit` may add to it), a clock the test sets, and a small DOM through which its language layer
// (lib/i18n-*.js) translates what the page drew, as it does on the page (`translate`, the layer's start at DOMContentLoaded).
// Elements the page writes to by id are records of what it wrote (innerHTML, textContent, hidden, attributes); anything else
// the page calls is a stand-in that takes any call. Used by sweep-window-words.test.mjs and paid-around-the-clock.test.mjs.
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

// ---- a small DOM: what the language layers read and write ----
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] !== '#' ? ENT[e] ?? m : String.fromCodePoint(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1))));
export class Text { constructor(data, parent) { this.nodeType = 3; this.data = data; this.parentElement = parent; } get textContent() { return this.data; } }
export class El {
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
export function parse(html, root) {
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
// (also the build's: scripts/cities/city-page-lang.mjs translates a city page's copy through the same DOM)
export const treeWalker = (root, mask) => { const it = walk(root); return { nextNode() { for (;;) { const r = it.next(); if (r.done) return null; if ((r.value.nodeType === 3 && mask & 4) || (r.value.nodeType === 1 && mask & 1)) return r.value; } } }; };
// an element's words, one text node after the other
export const words = (e) => (e ? [...walk(e)].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ').replace(/\s+/g, ' ').trim() : '');

// ---- a page in a VM: its scripts as the browser runs them, everything else a stand-in that takes any call ----
const ANY = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : ANY()),
  apply: () => ANY(), construct: () => ANY(), set: () => true, has: () => false,
});
export function cityPage(id, lang, { patch, edit } = {}) {
  let html = read(`./${id}.html`);
  if (patch) html = html.split(patch[0]).join(patch[1]);
  const els = {}, store = { curbLang: lang, curbOnboarded: '1', curbFirstSheet: '1' }, clock = { now: Date.parse('2026-12-15T12:00:00Z') };
  const el = (eid) => els[eid] || (els[eid] = new Proxy({ innerHTML: '', textContent: '', hidden: false, attrs: {} }, {
    get: (t, k) => (k in t ? t[k] : k === 'setAttribute' ? (a, v) => { t.attrs[a] = String(v); } : k === 'getAttribute' ? (a) => t.attrs[a] ?? null : ANY()),
    set: (t, k, v) => { t[k] = v; return true; },
  }));
  const data = JSON.parse(read(`./data/${id}/segments.json`));
  if (edit) edit(data);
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
      if (!/^(data|lib|basemap)\//.test(p) || !existsSync(new URL(`./${p}`, ROOT))) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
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
