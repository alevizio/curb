// Headless check of curb.guide's first visit (index.html firstVisitCity, owner 2026-10-20) on a phone screen: the page asks
// for the location once, right away; inside a public city's bounds it opens that city's map, in San Francisco it stays
// (centered on the visitor), outside every map it stays and offers the cities page; a later visit, a refusal, a crawler, an
// automated browser and the iPhone app are never sent anywhere. Also the locate button: outside San Francisco but inside a
// public city, its toast offers that city's map. And Europe (owner, 2026-12-14; Barcelona, Camden, Stockholm, Amsterdam, Den Haag,
// Gent, Valencia, Madrid, Strasbourg, Rennes, Paris, Brussels, Florence, Lisbon, Copenhagen, Malmö and Geneva public since 2026-12-15;
// then Rotterdam and Utrecht):
// zoomed out over it, Barcelona's pin sits on Europe's outlines (never fetched while no map is there: the page with all seventeen taken
// out), a first visit there opens it and one elsewhere in Europe is shown Europe's maps. And Oceania (Brisbane, public since
// 2026-12-15, Sydney, and Perth since 2026-12-16): its outlines and Brisbane's pin, a first visit in Brisbane opening /brisbane, one in
// Sydney /sydney, one in Perth /perth, one on the Gold Coast /gold-coast (and Brisbane's still /brisbane), one in Melbourne
// /melbourne (still, with Casey's map beside it), one in Darwin /darwin, one in Casey /casey, and one in Adelaide shown Oceania's maps.
// And South America (São Paulo, at its launch): a first visit in São Paulo opens /sao-paulo.
// Usage: node scripts/check-first-visit.mjs [site]   (default http://localhost:3077, `npm run dev`)
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { SAVED_RULES, watchCity } from './monitor/datasf.mjs';
const puppeteer = createRequire(import.meta.url)('puppeteer-core');
const SITE = process.argv[2] || 'http://localhost:3077';
const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const PLACES = { chicago: { latitude: 41.8818, longitude: -87.6278, accuracy: 30 }, hoboken: { latitude: 40.744, longitude: -74.0305, accuracy: 30 },
  sf: { latitude: 37.7596, longitude: -122.4148, accuracy: 20 }, miami: { latitude: 25.7617, longitude: -80.1918, accuracy: 40 },
  boston: { latitude: 42.3601, longitude: -71.0589, accuracy: 20 }, oakland: { latitude: 37.8044, longitude: -122.2712, accuracy: 25 },
  barcelona: { latitude: 41.3851, longitude: 2.1734, accuracy: 30 }, camden: { latitude: 51.5390, longitude: -0.1426, accuracy: 30 },
  stockholm: { latitude: 59.3293, longitude: 18.0686, accuracy: 30 }, amsterdam: { latitude: 52.3728, longitude: 4.8936, accuracy: 30 },
  'den-haag': { latitude: 52.0799, longitude: 4.3113, accuracy: 30 }, gent: { latitude: 51.0543, longitude: 3.7174, accuracy: 30 },
  valencia: { latitude: 39.4699, longitude: -0.3763, accuracy: 30 }, madrid: { latitude: 40.4168, longitude: -3.7038, accuracy: 30 },
  strasbourg: { latitude: 48.5833, longitude: 7.7458, accuracy: 30 }, rennes: { latitude: 48.1113, longitude: -1.68, accuracy: 30 },
  paris: { latitude: 48.8606, longitude: 2.3376, accuracy: 30 }, brussels: { latitude: 50.8467, longitude: 4.3525, accuracy: 30 },
  florence: { latitude: 43.7731, longitude: 11.256, accuracy: 30 },
  lisbon: { latitude: 38.7369, longitude: -9.1427, accuracy: 30 },
  copenhagen: { latitude: 55.6786, longitude: 12.5737, accuracy: 30 },
  malmo: { latitude: 55.605, longitude: 13.0038, accuracy: 30 },
  geneva: { latitude: 46.2044, longitude: 6.1432, accuracy: 30 },
  vienna: { latitude: 48.2082, longitude: 16.3738, accuracy: 30 },
  rotterdam: { latitude: 51.9195, longitude: 4.4772, accuracy: 30 }, utrecht: { latitude: 52.0907, longitude: 5.1186, accuracy: 30 },
  lyon: { latitude: 45.764, longitude: 4.8357, accuracy: 30 },
  brisbane: { latitude: -27.4698, longitude: 153.0251, accuracy: 30 }, sydney: { latitude: -33.8688, longitude: 151.2093, accuracy: 30 },
  melbourne: { latitude: -37.8136, longitude: 144.9631, accuracy: 30 }, perth: { latitude: -31.9523, longitude: 115.8613, accuracy: 30 },
  goldCoast: { latitude: -28.0026, longitude: 153.4310, accuracy: 30 }, adelaide: { latitude: -34.9285, longitude: 138.6007, accuracy: 30 },
  darwin: { latitude: -12.4628, longitude: 130.8418, accuracy: 30 }, casey: { latitude: -38.0362, longitude: 145.3478, accuracy: 30 },
  saoPaulo: { latitude: -23.5615, longitude: -46.656, accuracy: 30 } };

const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const origin = new URL(SITE).origin;

// One fresh visitor (a new browser context: empty storage), at a place, answering the prompt `answer`.
// Leaflet comes from cdnjs: when neither the page's tag nor its one retry gets it, the page has no map and shows its own
// "didn't load" card (check-load-guard's subject, not this one's), so that visitor is thrown away and another one visits.
async function visit(who, tries = 3) {
  const v = await visitOnce(who);
  if (!v.out.noLeaflet) return v;
  await v.ctx.close();
  if (tries > 1) return visit(who, tries - 1);
  throw new Error('Leaflet never loaded from cdnjs, in three visits: nothing to check (' + v.errors.slice(0, 2).join(' | ') + ')');
}
// `html`: the page to serve for curb.guide/ and /barcelona instead of the site's (index.html with a European city added)
async function visitOnce({ at, answer = 'allow', person = true, seen = false, app = false, path = '/', html = null }) {
  const ctx = await b.createBrowserContext();
  if (answer === 'allow') await ctx.overridePermissions(origin, ['geolocation']);
  const p = await ctx.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  const city = watchCity(p);
  // count the page's own location requests, answer them like the browser would (a refusal: code 1)
  await p.evaluateOnNewDocument((cfg) => {
    if (cfg.person) { Object.defineProperty(navigator, 'webdriver', { get: () => false }); }
    try { localStorage.setItem('curbIosHintShown', '1'); } catch (_) {}   // the iPhone install card would cover the map
    if (cfg.seen) { try { localStorage.setItem('curbOnboarded', '1'); } catch (_) {} }
    if (cfg.app) window.__curbNativeGeoInstalled = true;
    const g = navigator.geolocation, real = g.getCurrentPosition.bind(g);
    g.getCurrentPosition = (ok, no, opts) => {
      (window.__asked = window.__asked || []).push(opts || {});
      if (cfg.answer === 'deny') { setTimeout(() => no && no({ code: 1, message: 'User denied Geolocation' }), 50); return; }
      real(ok, no, opts);
    };
  }, { person, seen, app, answer });
  if (person) await p.setUserAgent(PHONE);
  if (at) await p.setGeolocation(PLACES[at]);
  // the city pages' data is big (Chicago's is 20 MB): a check of where the visit lands doesn't need it
  await p.setRequestInterception(true);
  const basemaps = [];   // the zoomed out view's outlines it fetched
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (/\/basemap\/[a-z-]+\.json$/.test(u.pathname)) basemaps.push(u.pathname + u.search);
    if (/\/data\/[a-z-]+\/segments\.json/.test(u.pathname)) return r.respond({ status: 200, contentType: 'application/json', body: '{"b":[]}' });
    if (html && r.isNavigationRequest() && u.origin === origin && ['/', '/barcelona'].includes(u.pathname)) return r.respond({ status: 200, contentType: 'text/html', body: html });
    return r.continue();
  });
  await p.goto(SITE + path, { waitUntil: 'load', timeout: 45000 });
  await new Promise((r) => setTimeout(r, 3500));
  // a visit that opens a city is a second page load: read once it has settled (on a slow runner it may still be loading)
  let out = null;
  for (let i = 0; i < 10 && !out; i++) {
    try {
      await p.waitForFunction(() => document.readyState === 'complete', { timeout: 10000 });
      out = await p.evaluate(() => ({ path: location.pathname, asked: (window.__asked || []).filter((o) => !o.curbSilent).length,
        toast: document.getElementById('toast')?.classList.contains('show') ? document.getElementById('toast').textContent : '',
        link: document.querySelector('#toast a')?.getAttribute('href') || '', stored: (() => { try { return localStorage.getItem('curbCityAsk'); } catch (_) { return 'x'; } })(),
        // `map` is the page's own const: without Leaflet its script stopped before it, and reading it would throw
        noLeaflet: !window.L, center: window.L && window.map ? [map.getCenter().lat, map.getCenter().lng] : null, zoom: window.L && window.map ? map.getZoom() : null }));
    } catch (e) { if (!/context|navigat|detached/i.test(String(e && e.message))) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  }
  return { p, ctx, out: out || {}, errors, basemaps, city };
}
// Nothing said on San Francisco's map. When the city's own data server fails, the map says it shows the saved copy: that's the
// page working, so it's a warning (owner, 2027-01-01). The same message with the server answering is a bug, and still fails.
function quiet(v) {
  const down = SAVED_RULES.test(v.out.toast) ? v.city.down() : '';
  if (down) console.log(`warn San Francisco's data server failed during this visit (${down}), so the map said it shows the saved rules`);
  return !v.out.toast || !!down;
}
const outlinePaths = (p) => p.evaluate(() => document.querySelectorAll('.leaflet-outlines-pane path').length);
const landChars = (p) => p.evaluate(() => (document.querySelector('.leaflet-outlines-pane path')?.getAttribute('d') || '').length);
const pinNamed = (p, name) => p.evaluate((n) => [...document.querySelectorAll('.cpin span')].some((s) => s.textContent === n), name);

try {
  let v = await visit({ at: 'chicago' });
  check(v.out.path === '/chicago', `a first visit in Chicago opens /chicago (landed on ${v.out.path})`);
  await v.ctx.close();

  v = await visit({ at: 'hoboken' });
  check(v.out.path === '/hoboken', `a first visit in Hoboken (inside New York City's box too) opens the smaller map, /hoboken (landed on ${v.out.path})`);
  await v.ctx.close();

  v = await visit({ at: 'sf' });
  const near = v.out.center && Math.abs(v.out.center[0] - PLACES.sf.latitude) < 0.01 && Math.abs(v.out.center[1] - PLACES.sf.longitude) < 0.01;
  check(v.out.path === '/' && quiet(v) && near, `a first visit in San Francisco stays, quietly, centered on the visitor (${v.out.path}, toast "${v.out.toast}", center ${v.out.center})`);
  check(v.out.asked === 1 && v.out.stored === '1', `it asked for the location once and remembered asking (${v.out.asked} prompting asks, curbCityAsk=${v.out.stored})`);
  // the same visitor again: no second ask
  await v.p.reload({ waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 2500));
  const again = await v.p.evaluate(() => (window.__asked || []).filter((o) => !o.curbSilent).length);
  check(again === 0, `a later visit never asks again (${again} prompting asks; the launch locate's silent one doesn't count)`);
  await v.ctx.close();

  v = await visit({ at: 'miami' });
  check(v.out.path === '/' && /isn't in your area yet/.test(v.out.toast) && v.out.link === '/cities' && v.out.zoom <= 6,
    `outside every map it zooms out to every city and offers the cities page (zoom ${v.out.zoom}, toast "${v.out.toast}", link ${v.out.link})`);
  await v.ctx.close();

  v = await visit({ at: 'boston' });
  check(v.out.path === '/boston', `a first visit in Boston opens /boston (landed on ${v.out.path})`);
  await v.ctx.close();

  v = await visit({ at: 'chicago', answer: 'deny' });
  check(v.out.path === '/' && quiet(v) && v.out.stored === '1', `a refusal stays on San Francisco, quietly, and isn't asked again (${v.out.path}, "${v.out.toast}")`);
  await v.ctx.close();

  v = await visit({ at: 'chicago', seen: true });
  check(v.out.path === '/' && v.out.asked === 0, `a visitor from before (curbOnboarded) is never asked (${v.out.asked} asks, ${v.out.path})`);
  await v.ctx.close();

  v = await visit({ at: 'chicago', person: false });
  check(v.out.path === '/' && v.out.asked === 0, `an automated browser or crawler is never asked or sent anywhere (${v.out.asked} asks)`);
  await v.ctx.close();

  v = await visit({ at: 'chicago', app: true });
  check(v.out.path === '/' && v.out.asked === 0, `the iPhone app (native location bridge) is never asked or sent anywhere (${v.out.asked} asks)`);
  // in the app the home indicator's inset can land after the first layout: the bar grows by its padding alone, and what
  // sits on the bar (the layers button) has to rise with it (2026-11-09: it sat 20px into the bar on an iPhone 18 Pro)
  await (await v.p.createCDPSession()).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
  await new Promise((r) => setTimeout(r, 500));
  const bar = await v.p.evaluate(() => ({ top: document.getElementById('mapbar').getBoundingClientRect().top,
    h: document.getElementById('mapbar').offsetHeight, layers: document.getElementById('layersBtn').getBoundingClientRect().bottom,
    barH: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--barH')) }));
  check(bar.barH === bar.h && bar.layers < bar.top, `the layers button stays above the bottom bar when the safe area lands late (bar ${bar.h}px from ${bar.top}, --barH ${bar.barH}, button ends at ${bar.layers})`);
  await v.ctx.close();

  v = await visit({ at: 'chicago', path: '/?b=13065000' });
  check(v.out.path === '/' && v.out.asked === 0, `a shared block link wins over the first visit (${v.out.asked} asks)`);
  await v.ctx.close();

  // the locate button, outside San Francisco but inside a public city: the toast offers that city's map
  v = await visit({ at: 'oakland', seen: true });
  await v.p.evaluate(() => { localStorage.setItem('curbCityAsk', '1'); });
  await v.p.click('#locate');
  await v.p.waitForFunction(() => /outside San Francisco/.test(document.getElementById('toast')?.textContent || ''), { timeout: 20000, polling: 250 }).catch(() => {});
  const loc = await v.p.evaluate(() => ({ t: document.getElementById('toast').textContent, a: document.querySelector('#toast a')?.getAttribute('href'), path: location.pathname }));
  check(/You're outside San Francisco, in Oakland\./.test(loc.t) && loc.a === '/oakland' && loc.path === '/', `locate in Oakland offers its map ("${loc.t}" → ${loc.a})`);
  await v.ctx.close();

  // the locate button where CURB has no map (Miami): the toast asks for the city, never "search a street"
  v = await visit({ at: 'miami', seen: true });
  await v.p.evaluate(() => { localStorage.setItem('curbCityAsk', '1'); });
  await v.p.click('#locate');
  await v.p.waitForFunction(() => /your city yet/.test(document.getElementById('toast')?.textContent || ''), { timeout: 20000, polling: 250 }).catch(() => {});
  const away = await v.p.evaluate(() => ({ t: document.getElementById('toast').textContent, a: document.querySelector('#toast a')?.getAttribute('href'), z: map.getZoom() }));
  check(/^CURB isn't in your city yet\./.test(away.t) && away.a === '/cities#request' && away.z <= 6, `locate outside every map zooms out to every city and asks for the city (zoom ${away.z}, "${away.t}" → ${away.a})`);
  await v.ctx.close();

  // the zoomed out view: a pin per other map, and a tap on one opens it
  v = await visit({ at: 'sf', seen: true });
  await v.p.evaluate(() => map.setView([40.2, -95], 4, { animate: false }));
  await v.p.waitForFunction(() => document.querySelectorAll('.cpin').length > 3 && document.querySelector('.leaflet-outlines-pane path'), { timeout: 15000, polling: 250 }).catch(() => {});
  const pins = await v.p.evaluate(() => ({ n: document.querySelectorAll('.cpin').length, outlines: !!document.querySelector('.leaflet-outlines-pane path') }));
  check(pins.n > 3 && pins.outlines, `zoomed out, pins for the other maps on Natural Earth's outlines (${pins.n} pins, outlines ${pins.outlines})`);
  // zoomed out to the pins no Layers button and no bottom bar, the Layers panel and the day menu closed; back at the street level
  // both again (owner, 2026-12-16)
  const layers = (c, z) => v.p.evaluate(async (c, z) => { map.setView(c, z, { animate: false }); await new Promise((r) => setTimeout(r, 300));
    const $ = (s) => document.querySelector(s), shown = (s) => getComputedStyle($(s)).display !== 'none', bottom = (s) => Math.round($(s).getBoundingClientRect().bottom);
    return { shown: shown('#layersBtn'), panel: !$('#layersPanel').hidden, bar: shown('#mapbar'), menu: !$('#dayMenu').hidden, barTop: Math.round($('#mapbar').getBoundingClientRect().top),
      stack: bottom('.layers'), attr: bottom('.leaflet-bottom'), toast: Math.round(parseFloat(getComputedStyle($('#toast')).bottom)), ih: innerHeight }; }, c, z);
  await layers([37.77, -122.42], 12); await v.p.click('#layersBtn');
  await v.p.evaluate(() => { document.getElementById('dayMenu').hidden = false; });
  const lin = await layers([37.77, -122.42], 12), lout = await layers([37.77, -122.42], 9), lback = await layers([37.77, -122.42], 10);
  check(lin.shown && lin.panel && !lout.shown && !lout.panel && lback.shown, `the Layers button at the street level, none zoomed out to the pins (its panel closed), back from zoom 10 (z12 ${JSON.stringify(lin)}, z9 ${JSON.stringify(lout)}, z10 ${JSON.stringify(lback)})`);
  // with the bar gone, what sat on it (the right-hand stack, the attribution, the toast) comes down to the screen's edge, and back on it
  check(lin.bar && lin.menu && !lout.bar && !lout.menu && lout.stack === lout.ih - 14 && lout.attr === lout.ih && lout.toast === 14
    && lback.bar && lback.stack === lback.barTop - 14 && lback.attr === lback.barTop && lback.toast === lback.ih - lback.barTop + 14,
    `the bottom bar at the street level, none zoomed out to the pins (the day menu closed, the stack, attribution and toast down to the edge), back from zoom 10 (z12 ${JSON.stringify(lin)}, z9 ${JSON.stringify(lout)}, z10 ${JSON.stringify(lback)})`);
  // the whole world as one map (owner, 2026-12-16): past the antimeridian, where CURB has no map, land on the one sea
  await v.p.evaluate(() => map.setView([30, 200], 3, { animate: false }));
  await new Promise((r) => setTimeout(r, 1000));
  const world = { sea: await v.p.evaluate(() => getComputedStyle(document.getElementById('map')).backgroundColor), land: await landChars(v.p) };
  check(world.sea === 'rgb(227, 216, 194)' && world.land > 1000, `zoomed out past the antimeridian, the world's land on one sea (sea ${world.sea}, land path ${world.land} chars)`);
  await v.p.evaluate(() => map.setView([39.75, -104.99], 8, { animate: false }));
  await v.p.waitForFunction(() => [...document.querySelectorAll('.cpin span')].some((s) => s.textContent === 'Denver'), { timeout: 10000, polling: 250 }).catch(() => {});
  const denver = await v.p.evaluateHandle(() => [...document.querySelectorAll('.cpin')].find((x) => x.querySelector('span')?.textContent === 'Denver'));
  if (denver.asElement()) {
    await Promise.all([v.p.waitForNavigation({ timeout: 15000 }).catch(() => {}), denver.asElement().click()]);
    check(new URL(v.p.url()).pathname === '/denver', `a tap on the Denver pin opens /denver (${new URL(v.p.url()).pathname})`);
  } else check(false, 'a Denver pin shows at zoom 8');
  check(!v.errors.length, 'no page errors' + (v.errors.length ? ': ' + v.errors.slice(0, 3).join(' | ') : ''));
  await v.ctx.close();

  // Europe and Oceania with no map there (their twenty-six maps taken out of CITY_MAPS): zoomed out over Europe, the world's
  // land and the Americas' outlines alone (Europe's and Oceania's never fetched; the world file draws their windows)
  const home = await (await fetch(SITE + '/')).text(), noEU = home.replace(/^\{"id":"(barcelona|camden|stockholm|amsterdam|den-haag|gent|valencia|madrid|strasbourg|rennes|paris|brussels|florence|lisbon|copenhagen|malmo|geneva|vienna|prague|rotterdam|utrecht|brisbane|sydney|perth|gold-coast|melbourne|darwin|casey)"[^\n]*\n/gm, '');
  check(home.split('\n').length - noEU.split('\n').length === 28, 'index.html lists Barcelona, Camden, Stockholm, Amsterdam, Den Haag, Gent, Valencia, Madrid, Strasbourg, Rennes, Paris, Brussels, Florence, Lisbon, Copenhagen, Malmö, Geneva, Vienna, Prague, Rotterdam, Utrecht, Brisbane, Sydney, Perth, the Gold Coast, Melbourne, Darwin and Casey in CITY_MAPS');
  v = await visit({ at: 'sf', seen: true, html: noEU });
  await v.p.evaluate(() => map.setView([46, 4], 5, { animate: false }));
  await v.p.waitForFunction(() => document.querySelector('.leaflet-outlines-pane path'), { timeout: 15000, polling: 250 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1000));
  const paths = await outlinePaths(v.p), land = await landChars(v.p);
  check(paths === 3 && land > 1000 && v.basemaps.join() === '/basemap/world.json?v=1,/basemap/north-america.json?v=2', `with no map in Europe, zoomed out over it: the world's land, and only the Americas' outlines fetched (${paths} paths, land ${land} chars, fetched ${v.basemaps.join(', ')})`);
  await v.ctx.close();

  // Barcelona, public since 2026-12-15
  v = await visit({ at: 'sf', seen: true });
  await v.p.evaluate(() => map.setView([46, 4], 5, { animate: false }));
  await v.p.waitForFunction(() => document.querySelectorAll('.leaflet-outlines-pane path').length >= 3 && [...document.querySelectorAll('.cpin span')].some((s) => s.textContent === 'Barcelona'), { timeout: 15000, polling: 250 }).catch(() => {});
  const eu = { paths: await outlinePaths(v.p), pin: await pinNamed(v.p, 'Barcelona') };
  // (the land, its coasts and borders, the state lines: every continent's file in the same 3 paths, so no seam shows)
  check(eu.paths === 3 && eu.pin && v.basemaps.includes('/basemap/europe.json?v=1') && v.basemaps.includes('/basemap/world.json?v=1'), `zoomed out over Europe: Europe's outlines and Barcelona's pin (${eu.paths} paths, pin ${eu.pin}, fetched ${v.basemaps.join(', ')})`);
  check(!v.errors.length, 'no page errors with a European city' + (v.errors.length ? ': ' + v.errors.slice(0, 3).join(' | ') : ''));
  await v.ctx.close();
  v = await visit({ at: 'barcelona' });
  check(v.out.path === '/barcelona', `a first visit in Barcelona opens /barcelona (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'camden' });
  check(v.out.path === '/camden', `a first visit in Camden opens /camden (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'stockholm' });
  check(v.out.path === '/stockholm', `a first visit in Stockholm opens /stockholm (landed on ${v.out.path})`);
  await v.ctx.close();
  for (const id of ['amsterdam', 'den-haag', 'gent', 'valencia', 'madrid', 'strasbourg', 'rennes', 'paris', 'brussels', 'florence', 'lisbon', 'copenhagen', 'malmo', 'geneva', 'vienna', 'rotterdam', 'utrecht']) {
    v = await visit({ at: id });
    check(v.out.path === '/' + id, `a first visit in ${id} opens /${id} (landed on ${v.out.path})`);
    await v.ctx.close();
  }
  v = await visit({ at: 'lyon' });
  const [lat, lng] = v.out.center || [];
  check(v.out.path === '/' && /isn't in your area yet/.test(v.out.toast) && v.out.zoom <= 6 && lat > 35 && lng > -11 && lng < 20,
    `a first visit in Lyon stays and is shown Europe's maps, not North America's (zoom ${v.out.zoom}, center ${v.out.center}, "${v.out.toast}")`);
  await v.ctx.close();

  // Oceania (Brisbane and Sydney, public since 2026-12-15): zoomed out over Australia its outlines and Brisbane's pin, a first visit
  // there opens /brisbane, one in Sydney /sydney, and one in Adelaide is shown Oceania's maps (Melbourne's, until it opened its own
  // map on 2026-12-16). (Since 2026-12-16 the Gold Coast's pin, an hour south, merges into Brisbane's at that zoom: "Brisbane +1".)
  v = await visit({ at: 'sf', seen: true });
  await v.p.evaluate(() => map.setView([-30, 148], 5, { animate: false }));
  await v.p.waitForFunction(() => [...document.querySelectorAll('.cpin span')].some((s) => /^Brisbane( \+\d+)?$/.test(s.textContent)), { timeout: 15000, polling: 250 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1000));
  const oc = { paths: await outlinePaths(v.p), pin: await pinNamed(v.p, 'Brisbane') || await pinNamed(v.p, 'Brisbane +1') };
  check(oc.paths === 3 && oc.pin && v.basemaps.includes('/basemap/oceania.json?v=1'), `zoomed out over Australia: Oceania's outlines and Brisbane's pin (${oc.paths} paths, pin ${oc.pin}, fetched ${v.basemaps.join(', ')})`);
  check(!v.errors.length, 'no page errors with an Australian city' + (v.errors.length ? ': ' + v.errors.slice(0, 3).join(' | ') : ''));
  await v.ctx.close();
  v = await visit({ at: 'brisbane' });
  check(v.out.path === '/brisbane', `a first visit in Brisbane opens /brisbane (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'sydney' });
  check(v.out.path === '/sydney', `a first visit in Sydney opens /sydney (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'perth' });
  check(v.out.path === '/perth', `a first visit in Perth opens /perth (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'goldCoast' });
  check(v.out.path === '/gold-coast', `a first visit on the Gold Coast opens /gold-coast (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'melbourne' });
  check(v.out.path === '/melbourne', `a first visit in Melbourne opens /melbourne (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'darwin' });
  check(v.out.path === '/darwin', `a first visit in Darwin opens /darwin (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'casey' });
  check(v.out.path === '/casey', `a first visit in Casey opens /casey (landed on ${v.out.path})`);
  await v.ctx.close();
  v = await visit({ at: 'adelaide' });
  const [slat, slng] = v.out.center || [];
  check(v.out.path === '/' && /isn't in your area yet/.test(v.out.toast) && v.out.zoom <= 6 && slat < -10 && slng > 110,
    `a first visit in Adelaide stays and is shown Oceania's maps (zoom ${v.out.zoom}, center ${v.out.center}, "${v.out.toast}")`);
  await v.ctx.close();

  // South America (São Paulo, at its launch): the Americas' outlines reach it, and a first visit there opens /sao-paulo
  v = await visit({ at: 'saoPaulo' });
  check(v.out.path === '/sao-paulo', `a first visit in São Paulo opens /sao-paulo (landed on ${v.out.path})`);
  await v.ctx.close();
} finally { await b.close(); }
if (fails.length) { console.error(`\n${fails.length} check(s) failed`); process.exit(1); }
console.log('\nfirst visit OK');
