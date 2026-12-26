// Headless check of a city page's copy in the city's language (<id>/<lang>.html, built by scripts/cities/city-page-lang.mjs) on a
// phone screen, in a browser that speaks English (en-US) and remembers English (localStorage curbLang 'en'): the copy still shows its
// language (<html lang>, the title, the search field, the menu, a block's sheet), the map draws from the city's vector file, no request
// fails (the page's relative URLs, one level deeper) and none goes to San Francisco, and the ⓘ menu's language item opens the English
// page at /<id> (the hreflang en link), where the page then reads English.
// Usage: node scripts/check-city-lang.mjs <id> <lang> [site]   (default site http://localhost:3077, `npm run dev`)
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
const puppeteer = createRequire(import.meta.url)('puppeteer-core');
const [ID, LANG, SITE = 'http://localhost:3077'] = process.argv.slice(2);
if (!ID || !LANG) { console.error('usage: node scripts/check-city-lang.mjs <id> <lang> [site]'); process.exit(2); }
const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const html = readFileSync(new URL(`../${ID}/${LANG}.html`, import.meta.url), 'utf8');
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
const title = decode(html.match(/<title>([^<]*)<\/title>/)[1]), tag = html.match(/<html lang="([^"]+)" data-lang-fixed>/)[1];
const placeholder = decode(html.match(/<input id="q"[^>]* placeholder="([^"]*)"/)[1]);
// the English the page builds its sheet from (index.html), which the layer must have reworded
const ENGLISH = /\b(Park until|No parking|Paid parking|Free until|Sweeping now|Permit holders only|Posted sign|OK to park|Sweeps|Other side|every week|No sweeping until)\b/;

const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--lang=en-US'] });
try {
  const errors = [], bad = [];
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  p.on('response', (r) => { const u = r.url(); if (r.status() >= 400 && !/_vercel|favicon|api\/client-error|\/config\.js$|\/api\/(winter|qld-events)\?/.test(u)) bad.push(r.status() + ' ' + u); });
  const basemap = [];
  p.on('response', (r) => { if (/\/basemap\/cities\/[^/]+\.pmtiles/.test(r.url())) basemap.push(r.status()); });
  p.on('request', (r) => { if (/data\.sfgov\.org|data\.sf\.gov|\/data\/(enforcement|sweeps|routes|zones|overview)\.json|open-meteo\.com\/v1\/forecast\?latitude=37\.77/.test(r.url())) bad.push('SF request ' + r.url()); });
  // a device that remembers English: the copy ignores it
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); localStorage.setItem('curbLang', 'en'); } catch (_) {} });

  const res = await p.goto(`${SITE}/${ID}/${LANG}`, { waitUntil: 'load' });
  check(res.status() === 200 && await p.evaluate((id) => !!window.PLACE && window.PLACE.id === id && CITY === id, ID), `/${ID}/${LANG} loads with its city (PLACE, CITY)`);
  const shown = await p.evaluate(() => ({ lang: document.documentElement.lang, fixed: document.documentElement.hasAttribute('data-lang-fixed'), browser: navigator.language, title: document.title,
    q: document.getElementById('q').placeholder, alerts: document.querySelector('#imAlerts .im-tx b')?.textContent || '', item: document.querySelector('#imLang .im-tx b')?.textContent || '',
    en: document.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute('href') || '' }));
  check(shown.browser === 'en-US', `the browser speaks English (${shown.browser})`);
  check(shown.fixed && shown.lang.startsWith(LANG) && (shown.lang === tag || shown.lang === LANG), `the page says ${LANG} (<html lang="${shown.lang}" data-lang-fixed>, built as "${tag}")`);
  check(shown.title === title && shown.title.includes(' | CURB'), `the title is the copy's own (${shown.title})`);
  check(shown.q === placeholder && shown.q !== 'Search a street…', `the search field reads ${LANG} (${shown.q})`);
  check(shown.alerts && !/^(Sweep alerts|Alerts)$/.test(shown.alerts), `the menu reads ${LANG} (${shown.alerts})`);
  check(shown.item === 'English', `the language item offers English (${shown.item})`);
  check(shown.en === `https://curb.guide/${ID}`, `the hreflang en link is the English page (${shown.en})`);

  // the map: the opening view draws curbs, the basemap draws from the city's vector file
  await p.waitForFunction(() => (typeof OVR !== 'undefined' && OVR && OVR.length && map.hasLayer(overviewLayer)) || (!ovMode && segCache.length > 0), { timeout: 30000, polling: 250 }).catch(() => {});
  check(await p.evaluate(() => (!!OVR && OVR.length > 0 && map.hasLayer(overviewLayer)) || (!ovMode && segCache.length > 0)), 'the opening view draws curbs');
  await p.waitForFunction(() => { let gl = null; map.eachLayer((l) => { if (l.getMaplibreMap) gl = l.getMaplibreMap(); }); return !!gl && gl.isStyleLoaded() && gl.areTilesLoaded(); }, { timeout: 30000, polling: 250 }).catch(() => {});
  const drawn = await p.evaluate(() => { let gl = null; map.eachLayer((l) => { if (l.getMaplibreMap) gl = l.getMaplibreMap(); }); return !!gl && gl.isStyleLoaded() && gl.areTilesLoaded() && gl.queryRenderedFeatures().length > 0; });
  check(drawn && basemap.length > 0 && basemap.every((s) => s === 206 || s === 200), `the basemap draws (${basemap.length} reads of basemap/cities/${ID}.pmtiles: ${[...new Set(basemap)].join(', ') || 'none'})`);

  // a block's sheet, in the language
  const pick = await p.evaluate(async () => { const blocks = await PLACE.load(); const bl = blocks.find((x) => PLACE.rowsOf(x).some((r) => nextSweep(r))) || blocks[0]; const m = PLACE.midpoint(bl.g); return { c: bl.c, lat: m[1], lng: m[0] }; });
  await p.evaluate((q) => map.setView([q.lat, q.lng], 17, { animate: false }), pick);
  await p.waitForFunction(() => !ovMode && segCache.length > 0, { timeout: 30000, polling: 250 }).catch(() => {});
  await p.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === String(c) && x.side.ns) || segCache.find((x) => x.side.ns) || segCache[0]; openSheet(o.group, o.side.key); }, pick.c);
  await new Promise((r) => setTimeout(r, 900));
  const sheet = await p.evaluate(() => document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim());
  check(sheet.length > 40 && !/undefined|NaN|null/.test(sheet) && !ENGLISH.test(sheet), `the sheet opens in ${LANG} (${sheet.slice(0, 100)})`);

  // the ⓘ menu's language item: English, at the English page, where the page then reads English
  await Promise.all([p.waitForNavigation({ waitUntil: 'load', timeout: 30000 }), p.evaluate(() => document.getElementById('imLang').click())]);
  const after = await p.evaluate(() => ({ origin: location.origin, path: location.pathname, lang: document.documentElement.lang, fixed: document.documentElement.hasAttribute('data-lang-fixed'), stored: localStorage.getItem('curbLang'), q: document.getElementById('q').placeholder }));
  check(after.origin === new URL(SITE).origin && after.path === `/${ID}` && !after.fixed, `the language item leads to /${ID} on this site, never curb.guide (${after.origin}${after.path})`);
  check(after.stored === 'en' && after.lang === 'en' && after.q === 'Search a street…', `...where the page reads English, remembered (lang ${after.lang}, curbLang ${after.stored})`);
  // a page in three languages (Brussels): its other language's item opens that copy
  const other = await p.evaluate((l) => { const b = [...document.querySelectorAll('[data-lang]')].find((x) => x.getAttribute('data-lang') !== 'en' && x.getAttribute('data-lang') !== l); return b ? b.getAttribute('data-lang') : null; }, LANG);
  if (other) {
    await p.goto(`${SITE}/${ID}/${LANG}`, { waitUntil: 'load' });
    await Promise.all([p.waitForNavigation({ waitUntil: 'load', timeout: 30000 }), p.evaluate((l) => document.querySelector(`[data-lang="${l}"]`).click(), other)]);
    const o = await p.evaluate(() => ({ origin: location.origin, path: location.pathname, lang: document.documentElement.lang }));
    check(o.origin === new URL(SITE).origin && o.path === `/${ID}/${other}` && o.lang.startsWith(other), `the ${other} item leads to /${ID}/${other}, in ${other} (${o.path}, lang ${o.lang})`);
  }

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  check(!bad.length, 'no failed or San Francisco requests' + (bad.length ? ': ' + bad.slice(0, 4).join(' | ') : ''));
} finally { await b.close(); }
if (fails.length) { console.error(`\n${ID}/${LANG}: ${fails.length} check(s) failed`); process.exit(1); }
console.log(`\n${ID}/${LANG} page OK`);
