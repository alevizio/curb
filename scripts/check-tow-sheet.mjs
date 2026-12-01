// The temporary no-parking line on SF's block sheet (lib/tow.js, owner pick 2026-12-01), in a real browser against a LOCAL static
// server, never production. Hermetic for data: every DataSF query is answered here (synthetic sweeping rows, a sign posting, Clariti
// permits and the EAS address groups they join through), every /api call gets a 204, and the clock is frozen at Mon Nov 30 2026,
// 12 PM in San Francisco. Covers: the amber line with its day, hours and side under the block name; the ⓘ row opening and closing
// its details (mouse and keyboard, aria-expanded), with the source, its update date, "+1 more" and the posted-sign sentence; a
// 44 px target; the other side keeps the block's line; the dashed line for a construction permit; a block with no permit and a
// feed that fails show nothing; another city's page never asks for the feeds or the script.
//
//   npx -y serve . -l 3219 &   node scripts/check-tow-sheet.mjs http://localhost:3219 [--shots dir]
import { existsSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = process.argv[2] || 'http://localhost:3219';
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const CHROME = process.env.CHROME_PATH
  || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].find(existsSync);
let failures = 0;
const check = (name, cond, detail = '') => { if (!cond) failures++; console.log(`${cond ? '✅' : '❌'} ${name}${!cond && detail ? ' \u2014 ' + JSON.stringify(detail) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NOW = Date.UTC(2026, 10, 30, 20);   // Mon Nov 30 2026, 12 PM PST

// four blocks side by side: A has a night posting on its east side (and a construction permit), B only a construction permit,
// C nothing, D a sign feed that fails
const wk = { week1: '1', week2: '1', week3: '1', week4: '1', week5: '1', holidays: '0' };
const ln = (lng) => ({ type: 'LineString', coordinates: [[lng, 37.7652], [lng, 37.7641]] });
const BLOCKS = { A: ['9000001', 'Church St', -122.4035], B: ['9000002', 'Grove St', -122.4085], C: ['9000003', 'Kansas St', -122.4135], D: ['9000004', 'Vermont St', -122.4185] };
const ROWS = Object.values(BLOCKS).flatMap(([cnn, corridor, lng]) => [
  { cnn, corridor, limits: '15th St - 16th St', blockside: 'East', cnnrightleft: 'R', weekday: 'Thu', fromhour: '9', tohour: '11', ...wk, line: ln(lng) },
  { cnn, corridor, limits: '15th St - 16th St', blockside: 'West', cnnrightleft: 'L', weekday: 'Fri', fromhour: '9', tohour: '11', ...wk, line: ln(lng) },
]);
const SIGNS = { '9000001': [{ permitnumber: 'SSR-0001', category: 'Construction - City Agency', source: 'Web Page', signtype: 'BSM Construction', numberofsigns: '6',
  startdate: '11/25/2026', enddate: '12/02/2026', starttime: '19:00', endtime: '4:00', notes: '7:00PM - 4:00AM - Wed Only', _24hourenforcement: 'N', sideofstreet: 'E',
  location_1: 'CHURCH ST: 15TH ST to 16TH ST (300 - 399)', streetfrontagefeet: '100', datetimeposted: '2026-11-27T00:00:00.000' }] };
const GROUPS = { '9000001': [{ street_name: 'CHURCH', street_type: 'ST', lo: '300', hi: '398' }], '9000002': [{ street_name: 'GROVE', street_type: 'ST', lo: '1300', hi: '1398' }],
  '9000003': [{ street_name: 'KANSAS', street_type: 'ST', lo: '100', hi: '198' }] };
const permit = (no, address, street, phase, start, end, purpose) => ({ permit_number: no, permit_type: 'Street Space', permit_purpose: purpose, phase,
  permit_start_date: start, permit_end_date: end, permit_address: address, street_name: street });
const CLARITI = [permit('SSP-26-00001', '340 CHURCH  ST', 'CHURCH', 'Tow Sign Photo', '2026-12-01', '2026-12-30', 'Scaffolding'),
  permit('SSP-26-00002', '1356 GROVE  ST', 'GROVE', 'Active', '2026-12-02', '2027-01-06', 'Re-Roof'),
  permit('SSP-26-00003', '1290 GROVE  ST', 'GROVE', 'Active', '2026-11-20', '2027-01-06', 'Re-Roof'),        // the block before B
  permit('SSP-26-00004', '150 KANSAS  ST', 'KANSAS', 'Payment', '2026-11-20', '2027-01-06', 'Re-Roof')];    // not on the street yet

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
async function openPage(path = '/') {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 3 : 1 });
  await page.setBypassServiceWorker(true);
  page.errors = []; page.asked = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.setRequestInterception(true);
  const json = (r, body, status = 200) => r.respond({ status, contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'last-modified': 'Mon, 30 Nov 2026 14:10:47 GMT' }, body: JSON.stringify(body) });
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/sftu-nd43|8x25-yybr|fxfq-npa9|lib\/tow\.js/.test(u.href)) page.asked.push(u.pathname);
    if (u.hostname === 'data.sf.gov') {
      const sel = u.searchParams.get('$select') || '', where = u.searchParams.get('$where') || '', cnn = (where.match(/cnn='(\d+)'/) || [])[1];
      if (u.pathname.endsWith('/yhqp-riqs.json')) {
        if (sel.includes('count(*)')) return json(r, [{ count: String(ROWS.length) }]);
        if (where.includes('intersects(line')) return json(r, ROWS);
        return json(r, cnn ? ROWS.filter((x) => x.cnn === cnn) : []);
      }
      if (u.pathname.endsWith('/sftu-nd43.json')) return cnn === '9000004' ? json(r, { error: 'boom' }, 500) : json(r, SIGNS[cnn] || []);
      if (u.pathname.endsWith('/3mea-di5p.json')) return json(r, u.searchParams.get('$group') ? GROUPS[cnn] || [] : cnn === '9000001' ? [{ lo: '300', hi: '398' }] : []);
      if (u.pathname.endsWith('/fxfq-npa9.json')) { const names = [...where.matchAll(/'([A-Z ]+)'/g)].map((m) => m[1]); return json(r, CLARITI.filter((x) => names.includes(x.street_name))); }
      return json(r, []);
    }
    if (u.origin === new URL(BASE).origin && u.pathname.startsWith('/api/')) return r.respond({ status: 204, body: '' });
    return r.continue();
  });
  await page.evaluateOnNewDocument((target) => {
    const R = Date, off = target - R.now();
    class F extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }
    globalThis.Date = F;
    try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) { /* ignore */ }
  }, NOW);
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 45000 });
  return page;
}

const page = await openPage('/');
await page.waitForFunction(() => typeof map !== 'undefined' && typeof openSheet === 'function', { timeout: 20000 });
await page.evaluate(() => map.setView([37.76465, -122.411], 17, { animate: false }));
await page.waitForFunction(() => typeof segCacheAll !== 'undefined' && ['9000001', '9000002', '9000003', '9000004'].every((c) => segCacheAll.some((x) => String(x.group.cnn) === c)), { timeout: 30000 });
// open a side, then wait for its feeds to settle
const open = (cnn, side) => page.evaluate(async (cnn, side) => {
  const hit = segCacheAll.find((x) => String(x.group.cnn) === cnn && x.side.blockside === side);
  openSheet(hit.group, hit.side.key);
  for (let i = 0; i < 40 && (!TOW[cnn] || TOW[cnn].busy); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 150));
}, cnn, side);
const state = () => page.evaluate(() => {
  const t = document.querySelector('#towSlot .tow'), b = document.getElementById('towBtn'), d = document.getElementById('towDet');
  const peek = document.getElementById('peekBox'), kids = [...peek.children].map((e) => e.id || e.className.split(' ')[0]);
  return { kind: t ? t.className : '', line: t ? t.querySelector('.towx').textContent : '', name: b ? b.textContent.replace(/\s+/g, ' ').trim() : '',
    expanded: b ? b.getAttribute('aria-expanded') : null, detailShown: !!d && !d.hidden && d.offsetHeight > 0, detail: d ? d.innerText.replace(/\s+/g, ' ').trim() : '',
    height: b ? b.getBoundingClientRect().height : 0, order: kids, slot: document.getElementById('towSlot')?.innerHTML ?? null, sheet: document.getElementById('sheetBody').innerText };
});

await open('9000001', 'East');
let s = await state();
check('amber line under the block name, above the facts, with the day, hours and side', s.kind === 'tow hrs' && s.line === 'Temporary no parking · Wed Dec 2, 7 PM to 4 AM · east\u00a0side'
  && s.order.indexOf('towSlot') === s.order.indexOf('where') + 1 && s.order.indexOf('towSlot') < s.order.indexOf('facts'), s);
check('the ⓘ row is a closed button named for its details, 44 px tall or more', s.expanded === 'false' && !s.detailShown && /Details and source$/.test(s.name) && s.height >= 44, s);
if (SHOTS) { await sleep(500); await page.screenshot({ path: `${SHOTS}/tow-amber.png` }); }
await page.click('#towBtn'); await sleep(150);
s = await state();
check('a tap opens who, when, side, length, signs posted, the source and its date, the other permit and the posted sign', s.expanded === 'true' && s.detailShown
  && /WHO Public Works crew/i.test(s.detail) && /When Nov 25 to Dec 2 · Wed · 7 PM to 4 AM/i.test(s.detail) && /Side east side/i.test(s.detail) && /Length 100 ft, 6 signs/i.test(s.detail)
  && /Signs posted Nov 27/i.test(s.detail) && /\+1 more on this block Construction permit here, Dec 1 to Dec 30 · tow-away signs may be posted/.test(s.detail)
  && /Source: SF Public Works via DataSF \(Parking Signs \/ Street Space Permits\), updated Nov 30\. Open the data/.test(s.detail)
  && /The posted sign wins\. Check it before you leave the car\.$/.test(s.detail), s.detail);
check('no em or en dashes in the line or its details', !/[\u2013\u2014]/.test(s.line + s.detail), s.detail);
if (SHOTS) { await sleep(400); await page.screenshot({ path: `${SHOTS}/tow-amber-open.png` }); }
await page.focus('#towBtn'); await page.keyboard.press('Enter'); await sleep(100);
const closed = await state();
await page.keyboard.press('Space'); await sleep(100);
const reopened = await state();
check('the keyboard closes and opens it (Enter, Space), focus stays on the row', closed.expanded === 'false' && !closed.detailShown && reopened.expanded === 'true' && reopened.detailShown
  && await page.evaluate(() => document.activeElement && document.activeElement.id === 'towBtn'), { closed: closed.expanded, reopened: reopened.expanded });

await open('9000001', 'West');
s = await state();
check('the other side keeps the block\'s line, naming the east side, closed again', s.line.endsWith('east\u00a0side') && s.expanded === 'false', s.line);

await open('9000002', 'East');
s = await state();
check('a construction permit gets the dashed line, without the warning sign, and its credit', s.kind === 'tow soft' && s.line === 'Construction permit here, Dec 2 to Jan 6 · tow-away signs may be\u00a0posted'
  && !(await page.$('#towSlot .twarn')), s);
if (SHOTS) { await sleep(500); await page.screenshot({ path: `${SHOTS}/tow-soft.png` }); }
await page.click('#towBtn'); await sleep(150);
s = await state();
check('its details: the permit, the address and side, no hours, verified, and the ODC-BY credit; not the block before', /Permit SSP-26-00002/i.test(s.detail) && /Where 1356 Grove St, even side/i.test(s.detail)
  && /hours not listed/.test(s.detail) && /Signs verified by Public Works/i.test(s.detail) && /Source: SF Public Works via DataSF \(Public Works Permits issued by Clariti, ODC-BY\)/.test(s.detail)
  && !/SSP-26-00003|more on this block/.test(s.detail), s.detail);

await open('9000003', 'East');
s = await state();
check('a block with no permit (one still in payment) has no line, and nothing says it is clear', s.slot === '' && !/temporary|tow-away|no permit|clear/i.test(s.sheet.replace(/Temporary signs & holidays override\./, '')), s.slot);
await open('9000004', 'East');
s = await state();
check('a feed that fails shows nothing', s.slot === '', s.slot);
check('no page errors', !page.errors.length, page.errors);
await page.close();

const ny = await openPage('/new-york.html');
await sleep(2500);
check("another city's page never asks for the feeds or lib/tow.js", !ny.asked.length && !ny.errors.length, { asked: ny.asked, errors: ny.errors });
await ny.close();

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nall tow checks passed');
if (failures) process.exitCode = 1;
