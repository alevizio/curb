// A city page's copy in the city's own language, at /<id>/<lang> (owner pick 2026-12-26: "/prague stays in English and keeps its
// current rankings. Each city also gets a copy in its own language at its own URL, with the title, description and text in the HTML
// itself. The two copies point to each other with hreflang tags. Nothing that's indexed today moves.")
//
// Every city page is built in English (scripts/cities/city-page.mjs) and its language layer (lib/i18n-<xx>.js) translates it in the
// browser, so a search engine, which renders as en-US, only ever read these pages in English (Search Console: Prague's queries were
// all English, none Czech). The copy carries the language in the HTML before any script runs: this module runs the page's own layer,
// started with the page's own words (the startI18n script the page carries), over the page's static DOM at build time, through the
// small DOM the tests translate a page with (lib/fixtures/city-page-vm.mjs), and writes each translated text node and attribute back
// into the HTML where it was, byte for byte everywhere else. Its head says the language (<html lang="<tag>" data-lang-fixed>), the
// title, description and share texts in it, its canonical and og:url point to itself, and the three URLs a page writes relative
// (manifest, config.js, sw.js) are root-absolute, one level deeper. Both pages carry the alternate links (`alternates`): en and
// x-default to /<id>, the city's full tag (fr-CH, pt-BR, nl-BE) to the copy. On a page with data-lang-fixed the layer always shows
// its language and its language item opens the English page (lib/i18n-*.js langOf, setLang).
//
// Written by city-page.mjs after each city's page, as <id>/<lang>.html with its rewrite in vercel.json (the /<id>/about pattern);
// sitemap.xml lists each copy next to its city page (scripts/build-hood-pages.mjs).
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { El, Text, treeWalker } from '../../lib/fixtures/city-page-vm.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = 'https://curb.guide';
// the layers a page may start, each the base code of a city.json language tag (fr-CH → fr, pt-BR → pt, de-AT → de)
const LAYERS = ['fr', 'es', 'sv', 'it', 'da', 'cs', 'nl', 'pt', 'de'];

/** The copies a city gets, from its city.json: [{ lang, tag }], a layer's language it lists with its words (words_<lang>). */
export function copiesOf(c) {
  const langs = c.languages || [];
  return LAYERS.map((lang) => {
    const tag = langs.find((l) => l === lang || l.startsWith(lang + '-'));
    return tag && c[`words_${lang}`] ? { lang, tag } : null;
  }).filter(Boolean);
}

/** The alternate links both pages carry: en and x-default to the English page, each copy by the city's full tag. */
export const alternates = (id, copies) => [`<link rel="alternate" hreflang="en" href="${SITE}/${id}">`,
  ...copies.map(({ lang, tag }) => `<link rel="alternate" hreflang="${tag}" href="${SITE}/${id}/${lang}">`),
  `<link rel="alternate" hreflang="x-default" href="${SITE}/${id}">`].join('\n');

// og:locale by the page's tag; a bare code is the layer's home dialect (Québec's French, Argentina's Spanish)
const LOCALE = { fr: 'fr_CA', es: 'es_AR', nl: 'nl_NL', sv: 'sv_SE', it: 'it_IT', da: 'da_DK', cs: 'cs_CZ', de: 'de_DE', pt: 'pt_PT' };
export const localeOf = (tag) => LOCALE[tag] || tag.replace('-', '_');

// ---- the page's HTML as a DOM that remembers where each text and attribute came from ----
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'noscript']);   // their text is code, read to its closing tag, never translated
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] !== '#' ? ENT[e] ?? m : String.fromCodePoint(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1))));
const encText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
const encAttr = (s) => encText(s).replace(/"/g, '&quot;');
const ATTRS = ['placeholder', 'aria-label', 'title', 'data-tip'];   // the attributes the layers translate

/** html[from, to) as an El tree under `root`: each Text knows its source range (`src`) and its original words (`orig`); each El
 *  the range of each double-quoted attribute value (`srcAttr`) and its original attributes (`orig`). */
function parseAt(html, from, to, root) {
  let cur = root;
  const re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|(<)/g;
  re.lastIndex = from;
  let m;
  while (re.lastIndex < to && (m = re.exec(html)) && m.index < to) {
    if (m[5] != null || m[6] != null) {
      const t = new Text(decode(m[0]), cur); t.src = [m.index, m.index + m[0].length]; t.orig = t.data; cur.childNodes.push(t);
    } else if (m[2]) {
      const tag = m[2].toLowerCase(), attrs = {}, srcAttr = {}, base = m.index + 1 + m[2].length;
      for (const a of m[3].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
        attrs[a[1]] = decode(a[2] ?? a[3] ?? a[4] ?? '');
        if (a[2] != null) { const end = base + a.index + a[0].length - 1; srcAttr[a[1]] = [end - a[2].length, end]; }
      }
      const e = new El(m[2], attrs, cur); e.srcAttr = srcAttr; e.orig = { ...attrs }; cur.childNodes.push(e);
      if (m[4] || VOID.has(tag)) continue;
      if (RAW.has(tag)) {   // code: to its closing tag, as one text the layers skip
        const close = new RegExp(`</${tag}\\s*>`, 'ig'); close.lastIndex = re.lastIndex;
        const c = close.exec(html), end = c ? c.index : to;
        e.childNodes.push(new Text(html.slice(re.lastIndex, end), e));
        re.lastIndex = c ? c.index + c[0].length : to;
        continue;
      }
      cur = e;
    } else if (m[1]) for (let e = cur; e && e !== root; e = e.parentElement) if (e.tagName === m[1].toUpperCase()) { cur = e.parentElement; break; }
  }
  return root;
}
function* walk(root) { for (const n of root.childNodes) { yield n; if (n.nodeType === 1) yield* walk(n); } }
// the first element under `root` matching the layers' selectors (El.matches: a tag, classes, attributes)
const find = (root, sel) => { const last = sel.trim().split(/\s+/).pop(); for (const n of walk(root)) if (n.nodeType === 1 && n.matches(last)) return n; return null; };

/** The page's body translated by its layer, as on the page (the layer's startI18n, with the page's words), through a VM with a
 *  browser of stand-ins whose language is English (navigator.language en-US, nothing remembered): the copy's data-lang-fixed alone
 *  makes the layer show the language, as it will for a visitor. Returns the changed text nodes and attributes as splices into the
 *  HTML, and the head's texts (`heads`, [english]) translated the same way. */
function translate(html, { id, lang, tag, heads }) {
  const from = html.indexOf('<body'), to = html.lastIndexOf('</body>');
  if (from < 0 || to < 0) throw new Error(`city-page-lang ${id}/${lang}: no <body>`);
  const root = new El('#root', {}, null);
  parseAt(html, from, to, root);
  const body = root.children[0];
  if (!body || body.tagName !== 'BODY') throw new Error(`city-page-lang ${id}/${lang}: the body did not parse`);
  // the head's texts ride along as text under the body, translated as any sentence of the page
  const headBox = new El('div', { 'data-head': '' }, body); body.childNodes.push(headBox);
  const headTexts = heads.map((t) => { const n = new Text(t, headBox); headBox.childNodes.push(n); return n; });
  // the layer, and the page's own start of it (the words of the city, its dialect); a page in three languages (Brussels) starts the
  // layer CURB_LANG names
  const layer = `CURB_${lang.toUpperCase()}`;
  const starts = [...html.matchAll(/<script>(window\.CURB_[A-Z]{2}&&[\s\S]*?\.startI18n\([\s\S]*?\);)<\/script>/g)].map((m) => m[1]).filter((s) => s.startsWith(`window.${layer}&&`));
  if (starts.length !== 1) throw new Error(`city-page-lang ${id}/${lang}: the page starts ${layer} ${starts.length} times, expected once`);
  const htmlEl = new El('html', { lang: tag, 'data-lang-fixed': '' }, null);
  const doc = { readyState: 'complete', documentElement: htmlEl, body, head: {}, title: '',
    getElementById: () => null, querySelector: (sel) => find(body, sel), querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute() {} }),
    createTreeWalker: treeWalker, addEventListener() {} };
  const g = { console, setTimeout: () => 0, clearTimeout() {}, CURB_LANG: lang, document: doc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent: 'node', language: 'en-US', languages: ['en-US'] },
    location: { href: '', pathname: `/${id}/${lang}`, search: '', origin: SITE, reload() {} },
    MutationObserver: class { observe() {} disconnect() {} }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 } };
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(fs.readFileSync(`${ROOT}lib/i18n-${lang}.js`, 'utf8'), g, { filename: `lib/i18n-${lang}.js` });
  vm.runInContext(starts[0], g, { filename: `${id}.html` });
  if (!String(htmlEl.lang || '').startsWith(lang)) throw new Error(`city-page-lang ${id}/${lang}: the layer did not start in ${lang} on a fixed page (lib/i18n-${lang}.js langOf)`);
  const splices = [];
  for (const n of walk(body)) {
    if (n === headBox) break;
    if (n.nodeType === 3) { if (n.src && n.data !== n.orig) splices.push([...n.src, encText(n.data)]); } else for (const a of ATTRS) if (n.srcAttr && n.srcAttr[a] && n.attrs[a] !== n.orig[a]) splices.push([...n.srcAttr[a], encAttr(n.attrs[a])]);
  }
  return { splices, heads: headTexts.map((n) => n.data) };
}

// the head's texts a copy says in its language, each matched once
const HEAD = [['title', /<title>([^<]*) \| CURB<\/title>/, (t) => `<title>${t} | CURB</title>`],
  ['description', /<meta name="description" content="([^"]*)">/, (t) => `<meta name="description" content="${t}">`],
  ['og:title', /<meta property="og:title" content="([^"]*)">/, (t) => `<meta property="og:title" content="${t}">`],
  ['og:description', /<meta property="og:description" content="([^"]*)">/, (t) => `<meta property="og:description" content="${t}">`],
  ['twitter:title', /<meta name="twitter:title" content="([^"]*)">/, (t) => `<meta name="twitter:title" content="${t}">`],
  ['twitter:description', /<meta name="twitter:description" content="([^"]*)">/, (t) => `<meta name="twitter:description" content="${t}">`]];

/** The copy of a city's English page (`html`, with its alternate links) in `lang`, its <html lang> the city's full `tag`. */
export function langCopy({ id, html, lang, tag }) {
  const url = `${SITE}/${id}/${lang}`;
  const edits = [
    ['generated by', /<!-- GENERATED by scripts\/cities\/city-page\.mjs from index\.html and data\/[^/]+\/\. Do not edit: [^\n]*-->\n/,
      `<!-- GENERATED by scripts/cities/city-page-lang.mjs from ${id}.html (scripts/cities/city-page.mjs) and lib/i18n-${lang}.js. Do not edit: change index.html, the edits there, the city's data or the layer. -->\n`],
    // the page's language, fixed: the layer always shows it here (lib/i18n-*.js langOf), and its language item opens the English page
    ['the language', '<html lang="en">', `<html lang="${tag}" data-lang-fixed>`],
    ['canonical', `<link rel="canonical" href="${SITE}/${id}">`, `<link rel="canonical" href="${url}">`],
    ['card url', `<meta property="og:url" content="${SITE}/${id}">`, `<meta property="og:url" content="${url}">`],
    ['card locale', '<meta property="og:site_name" content="CURB">', `<meta property="og:site_name" content="CURB">\n<meta property="og:locale" content="${localeOf(tag)}">`],
    // one level deeper, the page's three relative URLs would miss (/<id>/manifest-<id>.json): root-absolute here
    ['web app', `<link rel="manifest" href="manifest-${id}.json">`, `<link rel="manifest" href="/manifest-${id}.json">`],
    ['local key', '<script src="config.js"></script>', '<script src="/config.js"></script>'],
    ['service worker', "navigator.serviceWorker.register('sw.js')", "navigator.serviceWorker.register('/sw.js')"],
  ];
  // the ⓘ menu's language item names English here from the start (the layer names it as the page renders; the item is data-no-i18n)
  if (!html.includes('window.CURB_LANG=')) edits.push(['the language item', /(<button class="im-item" id="imLang"[^>]*>[\s\S]*?<span class="im-tx">)<b>[^<]*<\/b><small>[^<]*<\/small>/, '$1<b>English</b><small>See the map in English</small>']);
  // a page in three languages (Brussels): this copy's language, whatever the device remembers or the browser speaks, and its language
  // items open the page in that language (the alternate links), never a reload of this one
  else edits.push(['three languages: this one', /window\.CURB_LANG=\(function\(\)\{.*?\}\)\(\);/, `window.CURB_LANG=${JSON.stringify(lang)};`],
    // (the link's path, on the page's own origin: a preview deployment must never send anyone to curb.guide)
    ['three languages: the items', "}catch(_){}location.reload();});</script>", "}catch(_){}var l=document.querySelector('link[rel=\"alternate\"][hreflang^=\"'+b.getAttribute('data-lang')+'\"]');location.href=l?new URL(l.href).pathname:'/';});</script>"]);
  let out = html;
  for (const [what, findIt, rep] of edits) {
    const n = typeof findIt === 'string' ? out.split(findIt).length - 1 : (out.match(new RegExp(findIt.source, findIt.flags.includes('g') ? findIt.flags : findIt.flags + 'g')) || []).length;
    if (n !== 1) throw new Error(`city-page-lang ${id}/${lang}: "${what}" matched ${n} times, expected 1. The city page changed: update scripts/cities/city-page-lang.mjs.`);
    out = typeof findIt === 'string' ? out.split(findIt).join(rep) : out.replace(findIt, rep);
  }
  // the head's texts, then the body, through the layer
  const heads = HEAD.map(([what, re]) => { const m = out.match(re); if (!m) throw new Error(`city-page-lang ${id}/${lang}: no ${what} in the head`); return decode(m[1]); });
  const t = translate(out, { id, lang, tag, heads });
  if (!t.splices.length) throw new Error(`city-page-lang ${id}/${lang}: the layer translated nothing`);
  for (const [a, b, s] of t.splices.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + s + out.slice(b);
  // (through a function: a sentence's "$1" or "$&", say an Argentine price, is text, never a replacement pattern)
  HEAD.forEach(([, re, put], i) => { out = out.replace(re, () => put(encAttr(t.heads[i]))); });
  return { html: out, texts: t.splices.length, heads: Object.fromEntries(HEAD.map(([what], i) => [what, t.heads[i]])) };
}

/** Writes <id>/<lang>.html and its rewrite in vercel.json, next to the city's own (/<id>, written by city-page.mjs). */
export function writeLangCopy({ id, html, lang, tag }) {
  const r = langCopy({ id, html, lang, tag });
  fs.mkdirSync(`${ROOT}${id}`, { recursive: true });
  fs.writeFileSync(`${ROOT}${id}/${lang}.html`, r.html);
  const vercel = JSON.parse(fs.readFileSync(ROOT + 'vercel.json', 'utf8'));
  if (!vercel.rewrites.some((x) => x.source === `/${id}/${lang}`)) {
    const at = vercel.rewrites.findIndex((x) => x.source === '/' + id);
    vercel.rewrites.splice(at < 0 ? vercel.rewrites.length : at + 1, 0, { source: `/${id}/${lang}`, destination: `/${id}/${lang}.html` });
    fs.writeFileSync(ROOT + 'vercel.json', JSON.stringify(vercel, null, 2) + '\n');
  }
  return { path: `${id}/${lang}.html`, kb: Math.round(r.html.length / 1024), texts: r.texts, heads: r.heads };
}
