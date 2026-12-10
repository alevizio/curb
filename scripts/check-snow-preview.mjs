// Montréal's snow loading preview (lib/snow-ui.js, owner pick 2026-12-10, "Preview map + alerts"), in a real browser against a
// LOCAL static server, never production. Hermetic for the City's data: /api/snow is answered here with states built for real
// street sides around avenue Adhémar-Mailhiot (data/montreal/snow.json), every other /api call gets a 204, and the clock is
// frozen at Thu Dec 10 2026, 4 PM in Montréal. Covers: /montreal without the flag loads nothing of it (no script, no call, no
// key, no SNOW); /montreal?neige=1 shows the key with the credit, draws the lines on a pane that ignores taps, puts the side's
// line in the card's peek (planned tonight on one side, cleared on the other), opens its details with the City's word, the
// window and the source, words it all in French on the French page, gives a watch its side's id, and ?neige=0 forgets it.
//
//   npx -y serve . -l 3241 &   node scripts/check-snow-preview.mjs http://localhost:3241 [--shots dir]
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import '../lib/snow-core.js';

const BASE = process.argv[2] || 'http://localhost:3241';
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const CHROME = process.env.CHROME_PATH
  || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].find(existsSync);
const S = globalThis.SNOW_CORE;
let failures = 0;
const check = (name, cond, detail = '') => { if (!cond) failures++; console.log(`${cond ? '✅' : '❌'} ${name}${!cond && detail ? ' — ' + JSON.stringify(detail).slice(0, 600) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NOW = Date.parse('2026-12-10T21:00:00Z');   // Thu Dec 10 2026, 4 PM in Montréal
const min = (iso) => Date.parse(iso) / 60000;

// the block: avenue Adhémar-Mailhiot (ID_TRC 1010001): its east side (R) planned tonight 7 PM to 7 AM, its west side (L) cleared;
// the sides around it get every state in turn, so the map has lines of each color
const BLOCK = '1010001', EAST = 10100011, WEST = 10100012;
const SNOW = JSON.parse(readFileSync(new URL('../data/montreal/snow.json', import.meta.url), 'utf8'));
const near = SNOW.s.filter((e) => Math.abs(e[4] / 1e5 + 73.741) < 0.012 && Math.abs(e[5] / 1e5 - 45.519) < 0.008).map((e) => e[0]);
const planned = [2, min('2026-12-11T00:00:00Z'), min('2026-12-11T12:00:00Z')];
const cycle = [planned, [5, null, null], [1, null, null], [0, null, null]];
const states = new Map(near.map((id, i) => [id, cycle[i % cycle.length]]));
states.set(EAST, planned); states.set(WEST, [1, null, null]);
const ANSWER = { at: new Date(NOW - 4 * 60000).toISOString(), since: new Date(NOW - 6 * 60000).toISOString(), g: S.encodeGroups(states) };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
async function openPage(path, { lang } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 3 : 1 });
  await page.setBypassServiceWorker(true);
  page.errors = []; page.asked = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/snow-core\.js|snow-ui\.js|\/api\/snow|montreal\/snow\.json/.test(u.pathname)) page.asked.push(u.pathname);
    if (u.origin === new URL(BASE).origin && u.pathname === '/api/snow')
      return r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(u.searchParams.get('city') === 'montreal' ? ANSWER : {}) });
    if (u.origin === new URL(BASE).origin && u.pathname.startsWith('/api/')) return r.respond({ status: 204, body: '' });
    return r.continue();
  });
  await page.evaluateOnNewDocument((target, lang) => {
    const R = Date, off = target - R.now();
    class F extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }
    globalThis.Date = F;
    try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); localStorage.setItem('curbLang', lang || 'en'); } catch (_) { /* ignore */ }
  }, NOW, lang || 'en');
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  return page;
}
const ready = (page) => page.waitForFunction(() => typeof map !== 'undefined' && typeof openSheet === 'function', { timeout: 30000 });
const openSide = (page, label) => page.evaluate(async (cnn, label) => {
  map.setView([45.519, -73.741], 17, { animate: false });
  for (let i = 0; i < 100 && !(typeof segCacheAll !== 'undefined' && segCacheAll.some((x) => String(x.group.cnn) === cnn)); i++) await new Promise((r) => setTimeout(r, 100));
  const hit = segCacheAll.find((x) => String(x.group.cnn) === cnn && x.side.blockside === label);
  if (!hit) return false;
  openSheet(hit.group, hit.side.key);
  await new Promise((r) => setTimeout(r, 200));
  return true;
}, BLOCK, label);
const card = (page) => page.evaluate(() => {
  const t = document.querySelector('#towSlot .tow'), d = document.getElementById('towDet'), b = document.getElementById('towBtn');
  const peek = document.getElementById('peekBox'), kids = peek ? [...peek.children].map((e) => e.id || e.className.split(' ')[0]) : [];
  return { kind: t ? t.className : '', line: t ? t.querySelector('.towx').textContent : '', expanded: b ? b.getAttribute('aria-expanded') : null,
    detail: d ? d.innerText.replace(/\s+/g, ' ').trim() : '', shown: !!d && !d.hidden && d.offsetHeight > 0, height: b ? b.getBoundingClientRect().height : 0, order: kids };
});

// ---- the public page, no flag ----
let page = await openPage('/montreal');
await ready(page); await sleep(2500);
check('/montreal without the flag: no snow script, call, key or SNOW', !page.asked.length && !(await page.$('.snowkey')) && await page.evaluate(() => typeof window.SNOW === 'undefined'),
  { asked: page.asked });
check('its card has no snow line', (await openSide(page, 'East')) && (await card(page)).line === '', await card(page));
check('no page errors', !page.errors.length, page.errors);
await page.close();

// ---- the preview ----
page = await openPage('/montreal?neige=1');
await ready(page);
await page.waitForFunction(() => window.SNOW && document.querySelector('.snowkey') && /updated/.test(document.querySelector('.snowkey').textContent), { timeout: 30000 });
const key = await page.evaluate(() => document.querySelector('.snowkey').innerText.replace(/\s+/g, ' ').trim());
check('the key: snow loading, preview, the four states, the City\'s credit and how fresh', /Snow loading preview/i.test(key) && /Now Planned Cleared Not yet/.test(key)
  && /Ville de Montréal · updated 4 min ago/.test(key), key);
check('the flag is remembered on the device', await page.evaluate(() => localStorage.getItem('curbNeige') === '1'));
if (SHOTS) {   // the map alone, the lines around the block
  await page.evaluate(() => map.setView([45.5192, -73.7405], 16, { animate: false }));
  await sleep(2500); await page.screenshot({ path: `${SHOTS}/snow-preview-map-en-sample.png` });
}
check('it opened the side\'s card', await openSide(page, 'East'));
await page.waitForFunction(() => document.querySelector('#towSlot .snowl'), { timeout: 30000 });
let c = await card(page);
check('the east side: planned tonight, 7 PM to 7 AM, under the block name, above the facts', c.line === 'Snow loading tonight · no parking 7 PM to 7 AM'
  && /tow snowl hrs/.test(c.kind) && c.order.indexOf('towSlot') === c.order.indexOf('where') + 1, c);
const lines = await page.evaluate(() => {
  const pane = map.getPane('snowPane'), cv = pane && pane.querySelector('canvas');
  return { pane: !!pane, events: pane && getComputedStyle(pane).pointerEvents, canvas: !!cv, z: pane && +pane.style.zIndex, curbs: map.getPane('overlayPane').style.opacity };
});
check('the lines: a canvas on a pane over the curbs that never takes a tap; the sweeping curbs dimmed', lines.pane && lines.canvas && lines.events === 'none' && lines.z > 400 && lines.curbs === '0.3', lines);
if (SHOTS) { await sleep(800); await page.screenshot({ path: `${SHOTS}/snow-preview-en-sample.png` }); }
await page.click('#towBtn'); await sleep(200);
c = await card(page);
check('its details: the City\'s word, the window, the side, how fresh, alerts, the source and the posted sign', c.expanded === 'true' && c.shown
  && /City says PLANIFIÉE/i.test(c.detail) && /No parking Thu Dec 10, 7 PM to Fri Dec 11, 7 AM/i.test(c.detail) && /Side avenue Adhémar-Mailhiot 12323 to 12335/i.test(c.detail)
  && /Turn on Sweep alerts/.test(c.detail) && /Ville de Montréal, Info-Neige \(CC BY 4\.0\)\. Open the data/.test(c.detail) && /The posted sign wins/.test(c.detail), c.detail);
check('no em or en dashes in the line or its details', !/[–—]/.test(c.line + c.detail), c.detail);
check('a 44 px target', c.height >= 44, c.height);
if (SHOTS) { await sleep(400); await page.screenshot({ path: `${SHOTS}/snow-preview-en-details-sample.png` }); }
await openSide(page, 'West');
c = await card(page);
check('the west side: cleared', c.line === 'Snow cleared on this side' && /snowdone/.test(c.kind), c);
const spot = await page.evaluate((cnn) => { const hit = segCacheAll.find((x) => String(x.group.cnn) === cnn && x.side.blockside === 'East'); return SNOW.spotExtra(hit.group, hit.side); }, BLOCK);
check('a watch turned on here names its side for the City', spot.snow === EAST, spot);
check('no page errors', !page.errors.length, page.errors);
await page.close();

// ---- in French ----
page = await openPage('/montreal', { lang: 'fr' });
await ready(page);
await page.waitForFunction(() => window.SNOW && document.querySelector('.snowkey') && /jour/.test(document.querySelector('.snowkey').textContent), { timeout: 30000 });
const keyFr = await page.evaluate(() => document.querySelector('.snowkey').innerText.replace(/\s+/g, ' ').trim());
check('remembered without the flag, and in French: the key', /Chargement de la neige aperçu/i.test(keyFr) && /En cours Planifié Déneigé Pas encore/.test(keyFr)
  && /Ville de Montréal · mis à jour il y a 4 min/.test(keyFr), keyFr);
await openSide(page, 'East');
await page.waitForFunction(() => document.querySelector('#towSlot .snowl'), { timeout: 30000 });
c = await card(page);
check('and the card', c.line === 'Chargement de la neige ce soir · stationnement interdit 19\u00a0h à 7\u00a0h', c.line);
if (SHOTS) { await sleep(800); await page.screenshot({ path: `${SHOTS}/snow-preview-fr-sample.png` }); }
check('no page errors', !page.errors.length, page.errors);
await page.close();

// ---- forgotten ----
page = await openPage('/montreal?neige=0');
await ready(page); await sleep(2000);
check('?neige=0 forgets it', !(await page.$('.snowkey')) && await page.evaluate(() => localStorage.getItem('curbNeige') === null));
await page.close();

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nall snow preview checks passed');
if (failures) process.exitCode = 1;
