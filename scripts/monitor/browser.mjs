// Nightly real-browser check of curb.guide (headless Chrome, phone-sized), run by monitor.yml.
// Walks the core user path and returns { name, status, detail } results like smoke.mjs:
//   map loads → basemap tiles render → curb lines draw at street zoom → ONE tap on "use my location"
//   finds you → tapping a block opens its sheet → street search finds a street → a location outside SF keeps the
//   map on SF → no script errors along the way.
// It never taps "Sweep alerts" (that would create a real push subscription in production).
//
//   node scripts/monitor/browser.mjs [--out results.json] [--shots dir] [--strict]
// --strict (the verify workflow): a failing check fails the job, but San Francisco's own server errors are only a warning
// (datasf.mjs).
// Env: MONITOR_SITE (default https://curb.guide), CHROME_PATH (default: macOS Chrome / google-chrome).
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { cityDown, cityDownLine } from './datasf.mjs';

const SITE = process.env.MONITOR_SITE || 'https://curb.guide';
// A local copy (CI, the on-call routine) has no /config.js (on Vercel a rewrite to /api/config) and no
// /_vercel/ analytics scripts, so their 404s are expected there.
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(SITE);
const localOnly = (url) => { const u = String(url || '').split('?')[0]; return LOCAL && (u.endsWith('/config.js') || u.includes('/_vercel/')); };
const CHROME = process.env.CHROME_PATH
  || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].find(existsSync);
const HERE = { latitude: 37.7596, longitude: -122.4148, accuracy: 20 }; // Mission, a dense swept area
const TAP = [37.7597, -122.4216];                                       // Valencia St at 19th

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const strict = args.includes('--strict');
if (shots) mkdirSync(shots, { recursive: true });

const results = [];
const ok = (name, detail = '') => results.push({ name, status: 'ok', detail });
const fail = (name, detail) => results.push({ name, status: 'fail', detail });
const errors = [], cityErrors = [];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
try {
  const origin = new URL(SITE).origin;
  await browser.defaultBrowserContext().overridePermissions(origin, ['geolocation']);
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.setGeolocation(HERE);
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    const u = m.location()?.url;
    if (m.type() === 'error' && !localOnly(u)) (strict && cityDownLine(m.text(), u) ? cityErrors : errors).push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    const u = r.url();
    if (r.status() >= 400 && (u.startsWith(origin) || u.includes('data.sf.gov')) && !u.includes('/_vercel/') && !localOnly(u)) (strict && cityDown(u, r.status()) ? cityErrors : errors).push(`HTTP ${r.status()} ${u.split('?')[0]}`);
  });
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` }).catch(() => {});
  const waitFor = (fn, ms, ...a) => page.waitForFunction(fn, { timeout: ms, polling: 250 }, ...a).then(() => true, () => false);

  await page.goto(SITE + '/', { waitUntil: 'load', timeout: 45000 });
  // A first-time visitor lands on the map: no welcome card opens by itself (2026-10-18).
  await new Promise((r) => setTimeout(r, 1500));
  (await page.evaluate(() => !document.getElementById('welcome').classList.contains('open')))
    ? ok('browser: a first visit opens on the map, no welcome card')
    : fail('browser: a first visit opens on the map, no welcome card', 'the welcome card opened by itself');

  (await waitFor(() => document.querySelectorAll('.leaflet-tile-loaded').length >= 8, 25000))
    ? ok('browser: basemap renders')
    : fail('browser: basemap renders', 'fewer than 8 map tiles loaded within 25s');

  await page.evaluate(() => map.setView([37.7596, -122.4148], 17, { animate: false }));
  const lines = await waitFor(() => document.querySelectorAll('.leaflet-overlay-pane path').length > 100, 30000);
  const n = await page.evaluate(() => document.querySelectorAll('.leaflet-overlay-pane path').length);
  lines ? ok('browser: curb lines draw', `${n} curb lines at street zoom`) : fail('browser: curb lines draw', `only ${n} curb lines after 30s (DataSF or rendering is failing)`);
  await shot('1-map');

  // ONE tap must find you (the "needs two taps" bug). Start far away so a move is unambiguous.
  await page.evaluate(() => map.setView([37.79, -122.46], 15, { animate: false }));
  await page.click('#locate');
  const found = await waitFor((lat, lng) => {
    const c = map.getCenter();
    return Math.abs(c.lat - lat) < 0.003 && Math.abs(c.lng - lng) < 0.003;
  }, 15000, HERE.latitude, HERE.longitude);
  found ? ok('browser: location works on first tap') : fail('browser: location works on first tap', 'the map did not move to the user within 15s of ONE tap on "use my location"');
  await shot('2-locate');

  // Tap a block → its parking sheet opens.
  await page.evaluate(() => { const s = document.getElementById('sheet'); if (s) s.classList.remove('open'); });
  await page.evaluate((ll) => map.setView(ll, 17, { animate: false }), TAP);
  await waitFor(() => document.querySelectorAll('.leaflet-overlay-pane path').length > 100, 20000);
  const pt = await page.evaluate((ll) => { const p = map.latLngToContainerPoint(ll); const r = document.getElementById('map').getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, TAP);
  await page.mouse.click(pt.x, pt.y);
  (await waitFor(() => document.getElementById('sheet')?.classList.contains('open'), 10000))
    ? ok('browser: tapping a block opens its sheet')
    : fail('browser: tapping a block opens its sheet', 'no parking sheet within 10s of tapping Valencia St');
  await shot('3-sheet');

  // Street search finds a street (Sep 2026: every search sent DataSF an unencoded % wildcard, got HTTP 400
  // and said "No street matched"; the mocked check-locate never noticed). Real DataSF, real page.
  await page.evaluate(() => { document.getElementById('sheet')?.classList.remove('open'); map.setView([37.79, -122.46], 15, { animate: false }); });
  await page.click('#q');
  await page.type('#q', 'Valencia');
  await page.keyboard.press('Enter');
  (await waitFor(() => { const c = map.getCenter(); return c.lng > -122.426 && c.lng < -122.417 && c.lat > 37.74 && c.lat < 37.78; }, 15000))
    ? ok('browser: street search finds Valencia St')
    : fail('browser: street search finds Valencia St', `the map did not move to Valencia St within 15s (toast: ${await page.evaluate(() => document.getElementById('toast')?.textContent || 'none')})`);
  await shot('4-search');

  // Location allowed on curb.guide by someone outside SF (Boston folks who used /boston, say): flying to them
  // showed an empty map. A launch stays on SF, and the locate button says why. Reload first: a locate reuses a fix
  // under 30 s old, and the walk's last one was in the Mission.
  const inSF = () => page.evaluate(() => { const c = map.getCenter(); return c.lat > 37.6 && c.lat < 37.9 && c.lng > -122.6 && c.lng < -122.3; });
  await page.setGeolocation({ latitude: 42.3601, longitude: -71.0589, accuracy: 20 });   // Boston City Hall
  await page.reload({ waitUntil: 'load', timeout: 45000 });
  await new Promise((r) => setTimeout(r, 4000));
  (await inSF()) ? ok('browser: opening from outside SF stays on SF') : fail('browser: opening from outside SF stays on SF', 'the launch flew the map to the visitor, off SF');
  await page.click('#locate');
  const said = await waitFor(() => /outside San Francisco/.test(document.getElementById('toast')?.textContent || ''), 15000);
  (said && await inSF())
    ? ok('browser: locate from outside SF keeps the map on SF')
    : fail('browser: locate from outside SF keeps the map on SF', `toast: ${await page.evaluate(() => document.getElementById('toast')?.textContent || 'none')}; map on SF: ${await inSF()}`);
} catch (e) {
  fail('browser: run', `crashed: ${e.message}`);
} finally {
  await browser.close();
}
const listed = (list) => [...new Set(list)].slice(0, 8).join(' · ');
errors.length ? fail('browser: no script or network errors', listed(errors)) : ok('browser: no script or network errors');
if (cityErrors.length) results.push({ name: "browser: San Francisco's data server failed during the walk, not a bug of ours", status: 'warn', detail: listed(cityErrors) });

for (const r of results) console.log(`${{ ok: '✅', warn: '⚠️' }[r.status] || '❌'} ${r.name}${r.detail ? ' — ' + r.detail : ''}`);
if (out) writeFileSync(out, JSON.stringify(results, null, 2));
if (strict && results.some((r) => r.status === 'fail')) process.exitCode = 1;
