// scripts/cities/city-page-lang.mjs: every public city that offers a language has a copy of its map page in it at /<id>/<lang>
// (owner pick 2026-12-26: "/prague stays in English and keeps its current rankings. Each city also gets a copy in its own language
// at its own URL, with the title, description and text in the HTML itself. The two copies point to each other with hreflang tags.
// Nothing that's indexed today moves."). The copy says its language before any script runs; the English page changes in nothing but
// the alternate links; both are routed and in the sitemap. The layers (lib/i18n-*.js) show a fixed page's language whatever the device
// remembers or the browser speaks, and their language item opens the English page.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { PUBLIC } from './public.mjs';
import { copiesOf, alternates, localeOf, langCopy } from './city-page-lang.mjs';
import { El } from '../../lib/fixtures/city-page-vm.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const json = (p) => JSON.parse(read(p));
const vercel = json('vercel.json'), sitemap = read('sitemap.xml');
const head = (html) => html.slice(0, html.indexOf('</head>'));
const lines = (html) => head(html).split('\n');
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/ /g, ' ');
const meta = (html, re) => { const m = html.match(re); return m ? decode(m[1]) : null; };
const LANGS = ['fr', 'es', 'sv', 'it', 'da', 'cs', 'nl', 'pt', 'de'];
const COPIES = PUBLIC.flatMap((id) => copiesOf(json(`data/${id}/city.json`)).map((c) => ({ id, ...c })));
const dataDate = (id) => String(json(`data/${id}/segments.json`)._meta.generated).slice(0, 10);

// English a person would read in a title or description, less each language's own words that are spelled the same ("a", "in",
// "data" in "open data", Danish's "for"), and the names that stay as they are
const ENGLISH = /(?<!\p{L})(the|and|with|from|every|free|block|blocks|street|streets|parking|rules|rule|map|alerts?|where|know|park|your|side|curbs?|sweeps?|sweeping|cleaning|schedules?|tonight|night|overnight|paid|zones?|spaces?|bays?|spots?|of|by|on|in|to|a|an|is|are|for|at|its|next|colored|open|data|city|ticket|missed|before|comes|sweeper|reserved|residents|permit|loading|hours|days)(?!\p{L})/giu;
const NAMES = /\b(CURB|SITG|ORA|SER|EMEL|GeoSampa|TSK)\b/g;
const OWN = { it: ['a', 'in', 'open', 'data'], nl: ['in', 'open', 'data', 'zone', 'zones'], da: ['for', 'data'], sv: ['data'], cs: ['a', 'data'], pt: ['a'], es: ['a'], de: ['in'], fr: ['a', 'zone', 'zones'] };   // (French's "a"; Trois-Rivières's zones A, B and C)
const english = (lang, text) => [...new Set((text.replace(NAMES, '').match(ENGLISH) || []).map((w) => w.toLowerCase()))].filter((w) => !OWN[lang].includes(w));

describe('the copies', () => {
  it('are one per language of each public city that offers one: 25 (owner, 2026-12-26; Rotterdam and Utrecht from 2027-01-01)', () => {
    expect(COPIES.map((c) => `${c.id}/${c.lang}`).sort()).toEqual([
      'amsterdam/nl', 'barcelona/es', 'brussels/fr', 'brussels/nl', 'copenhagen/da', 'den-haag/nl', 'florence/it', 'geneva/fr', 'gent/nl',
      'lisbon/pt', 'madrid/es', 'malmo/sv', 'montreal/fr', 'paris/fr', 'prague/cs', 'rennes/fr', 'rotterdam/nl', 'sao-paulo/pt', 'sherbrooke/fr',
      'stockholm/sv', 'strasbourg/fr', 'trois-rivieres/fr', 'utrecht/nl', 'valencia/es', 'vienna/de']);
    for (const { id, lang } of COPIES) expect(existsSync(new URL(`${id}/${lang}.html`, ROOT)), `${id}/${lang}.html`).toBe(true);
    // ...and no other: a city without a language, a preview, keeps none
    const built = readdirSync(ROOT).filter((f) => f.endsWith('.html') && existsSync(new URL(`data/${f.slice(0, -5)}/city.json`, ROOT))).map((f) => f.slice(0, -5));
    for (const id of built) {
      const have = existsSync(new URL(`${id}/`, ROOT)) ? readdirSync(new URL(`${id}/`, ROOT)).filter((f) => LANGS.includes(f.replace(/\.html$/, ''))).map((f) => f.slice(0, -5)).sort() : [];
      expect(have, id).toEqual(COPIES.filter((c) => c.id === id).map((c) => c.lang).sort());
    }
  });
  it('carry each language\'s tag: the full one a city lists (fr-CH, pt-BR, nl-BE) and the base code in the path', () => {
    expect(COPIES.find((c) => c.id === 'geneva')).toEqual({ id: 'geneva', lang: 'fr', tag: 'fr-CH' });
    expect(COPIES.find((c) => c.id === 'sao-paulo')).toEqual({ id: 'sao-paulo', lang: 'pt', tag: 'pt-BR' });
    expect(COPIES.filter((c) => c.id === 'brussels').map((c) => c.tag).sort()).toEqual(['fr-BE', 'nl-BE']);
    expect(COPIES.find((c) => c.id === 'vienna').tag).toBe('de-AT');
    expect(COPIES.find((c) => c.id === 'montreal').tag).toBe('fr');
    // (a British or Australian page is English: no copy)
    expect(copiesOf({ languages: ['en-GB'] })).toEqual([]);
    expect(copiesOf({ languages: ['cs', 'en'] })).toEqual([]);   // a language without the city's words
    for (const [tag, loc] of [['fr', 'fr_CA'], ['fr-CH', 'fr_CH'], ['pt-BR', 'pt_BR'], ['nl-BE', 'nl_BE'], ['cs', 'cs_CZ'], ['es-ES', 'es_ES'], ['de-AT', 'de_AT']]) expect(localeOf(tag)).toBe(loc);
  });
});

describe.each(COPIES)('$id/$lang', ({ id, lang, tag }) => {
  const c = json(`data/${id}/city.json`), copies = copiesOf(c);
  const en = read(`${id}.html`), copy = read(`${id}/${lang}.html`);
  const alt = alternates(id, copies).split('\n');

  it('says its language before any script runs, fixed, and the English page stays English', () => {
    expect(copy).toContain(`<html lang="${tag}" data-lang-fixed>`);
    expect(en).toContain('<html lang="en">');
    expect(en).not.toContain('data-lang-fixed');
  });
  it('points to itself: canonical and og:url, og:locale set, the city\'s own share image', () => {
    expect(head(copy)).toContain(`<link rel="canonical" href="https://curb.guide/${id}/${lang}">`);
    expect(head(copy)).toContain(`<meta property="og:url" content="https://curb.guide/${id}/${lang}">`);
    expect(head(copy)).toContain(`<meta property="og:locale" content="${localeOf(tag)}">`);
    expect(head(copy)).toContain(`<meta property="og:image" content="https://curb.guide/og-${id}.png?v=1">`);
    expect(head(en)).toContain(`<link rel="canonical" href="https://curb.guide/${id}">`);
    expect(head(en)).toContain(`<meta property="og:url" content="https://curb.guide/${id}">`);
  });
  it('and the English page carry the same alternate links, reciprocal and complete: en and x-default to /<id>, each tag to its copy', () => {
    const links = (html) => lines(html).filter((l) => /rel="alternate" hreflang=/.test(l));
    expect(links(copy)).toEqual(alt);
    expect(links(en)).toEqual(alt);
    expect(alt).toContain(`<link rel="alternate" hreflang="en" href="https://curb.guide/${id}">`);
    expect(alt).toContain(`<link rel="alternate" hreflang="x-default" href="https://curb.guide/${id}">`);
    expect(alt).toContain(`<link rel="alternate" hreflang="${tag}" href="https://curb.guide/${id}/${lang}">`);
    expect(alt.length).toBe(copies.length + 2);
  });
  it('has its title, description and share texts in the language, with no English left', () => {
    const texts = { title: meta(copy, /<title>([^<]*)<\/title>/), description: meta(copy, /<meta name="description" content="([^"]*)">/),
      'og:title': meta(copy, /<meta property="og:title" content="([^"]*)">/), 'og:description': meta(copy, /<meta property="og:description" content="([^"]*)">/),
      'twitter:title': meta(copy, /<meta name="twitter:title" content="([^"]*)">/), 'twitter:description': meta(copy, /<meta name="twitter:description" content="([^"]*)">/) };
    for (const [what, t] of Object.entries(texts)) {
      expect(t, what).toBeTruthy();
      expect(english(lang, what === 'title' ? t.replace(/ \| CURB$/, '') : t), `${what}: ${t}`).toEqual([]);
    }
    expect(texts.title).toMatch(/ \| CURB$/);
    expect(texts.title).not.toBe(meta(en, /<title>([^<]*)<\/title>/));
    expect(texts.description).not.toBe(meta(en, /<meta name="description" content="([^"]*)">/));
  });
  it('carries the language in its body too: the heading, the search field, the menu, in the HTML itself', () => {
    const h1 = (html) => meta(html, /<h1 class="srh">([^<]*)<\/h1>/), q = (html) => meta(html, /<input id="q"[^>]* placeholder="([^"]*)"/);
    expect(h1(copy)).not.toBe(h1(en));
    expect(english(lang, h1(copy)), h1(copy)).toEqual([]);
    expect(q(copy)).not.toBe(q(en));
    expect(copy).not.toContain(`<p>You're on ${c.name}'s map.`);
    // the ⓘ menu's language item names English, the other page's language (a page in three languages keeps its three items)
    if (copies.length === 1) expect(copy).toMatch(/id="imLang"[^>]*>[\s\S]*?<span class="im-tx"><b>English<\/b><small>See the map in English<\/small>/);
  });
  it('leaves the English page\'s head as it was but for the alternate links', () => {
    const enHead = lines(en).filter((l) => !alt.includes(l)), copyHead = lines(copy).filter((l) => !alt.includes(l) && !/property="og:locale"/.test(l));
    expect(enHead.length).toBe(copyHead.length);
    expect(head(en)).not.toMatch(/og:locale|data-lang-fixed/);
    expect(enHead.join('\n')).not.toContain(`/${id}/${lang}`);
    // the lines that differ are the copy's own: its language, title, descriptions, canonical, card url, and the three URLs made root-absolute
    const own = [/^<!-- GENERATED by scripts\/cities\/city-page\.mjs/, /^<html lang=/, /^<title>/, /name="description"/, /rel="canonical"/, /property="og:title"/, /property="og:description"/, /property="og:url"/, /name="twitter:title"/, /name="twitter:description"/, /rel="manifest"/, /src="config\.js"/];
    const differ = enHead.map((l, i) => [l, copyHead[i]]).filter(([a, b]) => a !== b);
    for (const [a] of differ) expect(own.some((re) => re.test(a)), a).toBe(true);
    expect(differ.length).toBeGreaterThanOrEqual(9);
  });
  it('keeps every script byte for byte (its code is the page\'s), but the service worker\'s path, root-absolute one level deeper', () => {
    const scripts = (html) => [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const a = scripts(en), b = scripts(copy);
    expect(b.length).toBe(a.length);
    const differ = a.map((s, i) => [s, b[i]]).filter(([x, y]) => x !== y);
    for (const [x, y] of differ) {
      if (x.includes("navigator.serviceWorker.register('sw.js')")) expect(y).toBe(x.replace("navigator.serviceWorker.register('sw.js')", "navigator.serviceWorker.register('/sw.js')"));
      else { expect(x).toMatch(/^window\.CURB_LANG=\(function/); expect(y).toMatch(new RegExp(`^window\\.CURB_LANG="${lang}";`)); expect(y).toContain('link[rel="alternate"][hreflang^="'); expect(y).not.toContain('location.reload()'); }
    }
    expect(differ.length).toBe(copies.length > 1 ? 2 : 1);
    expect(copy).toContain(`<link rel="manifest" href="/manifest-${id}.json">`);
    expect(copy).toContain('<script src="/config.js"></script>');
  });
  it('is routed and in the sitemap next to its city page, dated by the city\'s data', () => {
    expect(vercel.rewrites).toContainEqual({ source: `/${id}/${lang}`, destination: `/${id}/${lang}.html` });
    expect(sitemap).toMatch(new RegExp(`<loc>https://curb.guide/${id}/${lang}</loc>\\s*<lastmod>${dataDate(id)}</lastmod>`));
  });
});

// A page with the marker (<html data-lang-fixed>): the layer shows its language whatever the device remembers (curbLang 'en') or the
// browser speaks (en-US), and its language item remembers English and opens the English page, the hreflang en link; without the
// marker the same device and browser get English, as before.
describe.each(LANGS)('lib/i18n-%s.js on a fixed page', (lang) => {
  const start = { fr: "startI18n([], 'fr-FR')", es: "startI18n([], 'es-ES')", de: "startI18n([], 'de-AT')", nl: 'startI18n([], {})', pt: "startI18n([], { dialect: 'pt-PT' })" }[lang] || 'startI18n([])';
  const page = (fixed) => {
    const store = { curbLang: 'en' }, item = { tx: { b: { textContent: '' }, small: { textContent: '' } }, onclick: null };
    item.querySelector = (sel) => (/\bb$/.test(sel) ? item.tx.b : item.tx.small);
    const doc = { readyState: 'complete', documentElement: { lang: 'en', getAttribute: (a) => (a === 'data-lang-fixed' && fixed ? '' : null) },
      body: new El('body', {}, null), getElementById: (eid) => (eid === 'imLang' ? item : null),
      querySelector: (sel) => (/hreflang="en"/.test(sel) ? { href: 'https://curb.guide/prague' } : null),
      createTreeWalker: () => ({ nextNode: () => null }), addEventListener() {} };
    const g = { console, URL, setTimeout: () => 0, document: doc, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
      navigator: { language: 'en-US', languages: ['en-US'], userAgent: 'node' }, location: { href: '', pathname: '/prague/cs', search: '', reloaded: 0, reload() { this.reloaded++; } },
      MutationObserver: class { observe() {} disconnect() {} }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 } };
    g.window = g; g.globalThis = g;
    vm.createContext(g);
    vm.runInContext(read(`lib/i18n-${lang}.js`), g, { filename: `lib/i18n-${lang}.js` });
    vm.runInContext(`CURB_${lang.toUpperCase()}.${start}`, g);
    return { g, doc, store, item };
  };
  it('shows its language for an en-US browser that remembers English, and its item opens the English page on this origin', () => {
    const { g, doc, store, item } = page(true);
    expect(doc.documentElement.lang.startsWith(lang), doc.documentElement.lang).toBe(true);
    expect(item.tx.b.textContent).toBe('English');
    item.onclick();
    expect(store.curbLang).toBe('en');
    expect(g.location.href).toBe('/prague');   // the link's path: the page's own origin, never curb.guide from a preview
    expect(g.location.reloaded).toBe(0);
  });
  it('without the marker, the same browser gets English and the item reloads in place, as before', () => {
    const { g, doc, store, item } = page(false);
    expect(doc.documentElement.lang).toBe('en');
    expect(item.tx.b.textContent).not.toBe('English');
    item.onclick();
    expect(store.curbLang).toBe(lang);
    expect(g.location.reloaded).toBe(1);
    expect(g.location.href).toBe('');
  });
});

describe('a head sentence', () => {
  it('is written as text, a "$1", "$&" or "$$" in it too (an Argentine price reads "$1.500"), never as a replacement pattern', () => {
    const html = read('prague.html'), cs = '"Mapa pravidel parkování v Praze"';
    expect(html.split(cs).length - 1).toBe(1);   // the title's pair in the page's words
    const r = langCopy({ id: 'prague', html: html.split(cs).join('"Mapa za $1 $& $$ v Praze"'), lang: 'cs', tag: 'cs' });
    expect(r.heads.title).toContain('Mapa za $1 $& $$ v');
    expect(r.html).toMatch(/<title>Mapa za \$1 \$&amp; \$\$ v/);
    expect(r.html).not.toContain('Prague Parking Rules Map | CURB');
  });
});
