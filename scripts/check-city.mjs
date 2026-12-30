// Headless check of a city's page (<id>.html, built by scripts/cities/city-page.mjs) on a phone screen: the page loads
// with no errors and no San Francisco data requests, the basemap draws from the city's vector file, the citywide view
// draws, street zoom draws curb sides, a block's sheet opens with its schedule (no "undefined", no "NaN"), an address
// search opens the right street, a shared link opens its block, the calendar carries the city's time zone, a saved
// alert carries the city and every rule, and a city with a winter rule shows it as its switch says and on an enforced night
// (a city whose City calls each night, city.json winter.nightly: each kind of night, by zone or window, in English and French).
// A city whose paid sides carry a rate (segments.json `paid`: Barcelona) shows the paid card's rate, hours and zone; a city that
// offers Spanish reads Spanish, Spain's (tú, "aparcar", "acera") where city.json lists 'es-ES'; a city in Spain finds an address
// written its way ("Carrer de Mallorca, 401"); a city in France ('fr-FR') reads France's French ("voiture", "9 h–19 h"); a city in
// Portugal ('pt-PT') reads Portugal's Portuguese ("estacionamento", "9h–19h", "0,85 €/hora"), a city in Brazil ('pt-BR': São Paulo)
// Brazil's ("R$ 6,95 por hora", "multa", "Zona Azul"); a city in Danish (Copenhagen) reads
// Danish ("6–45 kr. i timen", "Parkér til", "ons. kl. 7").
// Usage: node scripts/check-city.mjs <id> [site]   (default site http://localhost:3077, `npm run dev`)
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
const puppeteer = createRequire(import.meta.url)('puppeteer-core');
const [ID, SITE = 'http://localhost:3077'] = process.argv.slice(2);
if (!ID) { console.error('usage: node scripts/check-city.mjs <id> [site]'); process.exit(2); }
const CHROME = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const city = JSON.parse(readFileSync(new URL(`../data/${ID}/city.json`, import.meta.url), 'utf8'));

const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
try {
  const errors = [], bad = [];
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // (a per night city's page asks /api/winter first, which a local server doesn't have, then reads data/<id>/winter.json; a
  // Queensland city's asks /api/qld-events, the street's event notices, and shows none without it)
  p.on('response', (r) => { const u = r.url(); if (r.status() >= 400 && !/_vercel|favicon|api\/client-error|\/config\.js$|basemaps\.cartocdn|\/api\/(winter|qld-events)\?/.test(u)) bad.push(r.status() + ' ' + u); });
  const basemap = [];
  p.on('response', (r) => { if (/\/basemap\/cities\/[^/]+\.pmtiles/.test(r.url())) basemap.push(r.status()); });
  p.on('request', (r) => { if (/data\.sfgov\.org|data\.sf\.gov|\/data\/(enforcement|sweeps|routes|zones|overview)\.json|open-meteo\.com\/v1\/forecast\?latitude=37\.77/.test(r.url())) bad.push('SF request ' + r.url()); });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });

  const res = await p.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
  check(res.status() === 200 && await p.evaluate((id) => !!window.PLACE && window.PLACE.id === id && CITY === id, ID), `/${ID} loads with its city (PLACE, CITY)`);
  check(await p.evaluate((tz) => PLACE.core.tz === tz && sfParts === PLACE.core.parts, city.tz), `the page runs on ${city.tz}`);

  // the opening view draws curbs (the citywide view, or curb sides when the city opens at street zoom)
  await p.waitForFunction(() => (typeof OVR !== 'undefined' && OVR && OVR.length && map.hasLayer(overviewLayer)) || (!ovMode && segCache.length > 0), { timeout: 30000, polling: 250 }).catch(() => {});
  check(await p.evaluate(() => (!!OVR && OVR.length > 0 && map.hasLayer(overviewLayer)) || (!ovMode && segCache.length > 0)), `the opening view (zoom ${city.zoom}) draws curbs`);
  // the basemap: the city's vector file answers byte ranges and MapLibre draws the parchment style from it
  await p.waitForFunction(() => { let gl = null; map.eachLayer((l) => { if (l.getMaplibreMap) gl = l.getMaplibreMap(); });
    return !!gl && gl.isStyleLoaded() && gl.areTilesLoaded(); }, { timeout: 30000, polling: 250 }).catch(() => {});
  const drawn = await p.evaluate(() => { let gl = null; map.eachLayer((l) => { if (l.getMaplibreMap) gl = l.getMaplibreMap(); });
    return !!gl && gl.isStyleLoaded() && gl.areTilesLoaded() && gl.queryRenderedFeatures().length > 0; });
  check(drawn && basemap.length > 0 && basemap.every((s) => s === 206 || s === 200), `the basemap draws (${basemap.length} reads of basemap/cities/${ID}.pmtiles: ${[...new Set(basemap)].join(', ') || 'none'})`);
  // the citywide view, zoomed out
  await p.evaluate(() => map.setView(PLACE.CENTER, 12, { animate: false }));
  await p.waitForFunction(() => typeof OVR !== 'undefined' && OVR && OVR.length && map.hasLayer(overviewLayer), { timeout: 30000, polling: 250 }).catch(() => {});
  const ov = await p.evaluate(async () => ({ drawn: OVR ? OVR.length : 0, blocks: (await PLACE.load()).length }));
  check(ov.drawn > 0 && ov.drawn === ov.blocks, `the citywide view draws every block (${ov.drawn} of ${ov.blocks})`);

  // street zoom on a block that has a rule this year, then its sheet
  const pick = await p.evaluate(async () => {
    const blocks = await PLACE.load();
    const b = blocks.find((x) => PLACE.rowsOf(x).some((r) => nextSweep(r))) || blocks[0];
    const m = PLACE.midpoint(b.g); return { c: b.c, s: b.s, lat: m[1], lng: m[0] };
  });
  await p.evaluate((q) => map.setView([q.lat, q.lng], 17, { animate: false }), pick);
  await p.waitForFunction(() => !ovMode && segCache.length > 0, { timeout: 30000, polling: 250 }).catch(() => {});
  const sides = await p.evaluate(() => segCache.length);
  check(sides > 0, `street zoom draws curb sides (${sides})`);
  await p.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === String(c) && x.side.ns) || segCache.find((x) => x.side.ns) || segCache[0]; openSheet(o.group, o.side.key); }, pick.c);
  await new Promise((r) => setTimeout(r, 700));
  const sheet = await p.evaluate(() => document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim());
  check(sheet.length > 40 && !/undefined|NaN|null/.test(sheet), `the sheet opens with a schedule (${sheet.slice(0, 110)})`);
  check(!/SFMTA|DataSF|San Francisco/.test(sheet), 'the sheet never mentions San Francisco or its data');

  // off season (owner, 2026-11-30): a side whose next sweep is past a month its rules don't sweep says the season, not a
  // countdown ("No sweeping until" / "April" / "next Mon 4/5"); never on a winter page, whose view words its sides itself
  const off = await p.evaluate(async () => {
    let n = 0, first = null;
    for (const b of await PLACE.load()) {
      const by = {}; PLACE.rowsOf(b).forEach((r) => { (by[sideKeyOf(r)] = by[sideKeyOf(r)] || []).push(r); });
      for (const k in by) {
        let ns = null; by[k].forEach((r) => { const x = nextSweep(r); if (x && (!ns || +x.start < +ns.start)) ns = x; });
        if (ns && seasonFor(by[k], ns)) { n++; if (!first) first = { c: String(b.c), k, m: PLACE.midpoint(b.g) }; }
      }
    }
    return { n, first };
  });
  if (city.winter) check(off.n === 0, `a winter page never reads off season (${off.n} sides)`);
  else if (!off.first) console.log('no side is off season today');
  else {
    await p.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), off.first);
    await p.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c && x.side.key === q.k), { timeout: 30000, polling: 250 }, off.first).catch(() => {});
    const v = await p.evaluate((q) => { const o = segCache.find((x) => String(x.group.cnn) === q.c && x.side.key === q.k); if (!o) return null;
      openSheet(o.group, o.side.key); const s = seasonFor(o.side.rows, o.side.ns), el = (c) => document.querySelector('#sheetBody ' + c)?.innerText.replace(/\s+/g, ' ').trim() || '';
      return { month: s && s.month, short: s && s.short, kicker: el('.verdict .kicker'), head: el('.verdict .head'), next: el('.verdict .vnext'), facts: el('.facts'), sched: el('.asched'), peek: el('.peek'),
        tip: previewHtml(o.group, o.side).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }, off.first);
    check(!!v && /^No sweeping until$/i.test(v.kicker) && v.head.toLowerCase() === String(v.month).toLowerCase() && /^next (Sun|Mon|Tue|Wed|Thu|Fri|Sat)/i.test(v.next)
      && new RegExp(`\\bIn ${v.short}\\b`, 'i').test(v.facts) && new RegExp(`no sweeping until ${v.month}$`, 'i').test(v.sched) && !/\bin \d+ days\b/.test(v.peek)
      && new RegExp(`^No sweeping until ${v.month} `, 'i').test(v.tip),
      `off season (${off.n} sides): the sheet and hover card say the season (${v && [v.kicker, v.head, v.next].join(' ')} · ${v && v.sched})`);
  }

  // a no parking rule that is not a sweep (flag 32: Chicago's winter overnight ban, 2026-12-01) reads "no parking" on the sheet
  // and the hover card, never as a sweep nor its season; a winter page (Toronto) words its own
  // (a timed ban, not a never side, nor the residents' hours of a side paid by day, which the checks below read: `mix`, nor a side
  // with a loading zone's hours, flag 1024, which read as a loading zone: the check below)
  const ban = city.winter ? null : await p.evaluate(async () => {
    for (const b of await PLACE.load()) { const rows = PLACE.rowsOf(b), loads = new Set(rows.filter((r) => r.flags & 1024).map(sideKeyOf));
      if (rows.some((r) => (r.flags & 32) && !r.kind && !r.mix && !loads.has(sideKeyOf(r)))) return { c: String(b.c), m: PLACE.midpoint(b.g) }; }
    return null;
  });
  if (ban) {
    await p.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), ban);
    await p.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c), { timeout: 30000, polling: 250 }, ban).catch(() => {});
    const b = await p.evaluate((q) => { const o = segCache.find((x) => String(x.group.cnn) === q.c && x.side.ns && isBanRow(x.side.row) && !x.side.rows.some((r) => r.flags & 1024) && !x.side.rows[0].mix); if (!o) return null;
      openSheet(o.group, o.side.key); const el = (c) => document.querySelector('#sheetBody ' + c)?.innerText.replace(/\s+/g, ' ').trim() || '';
      return { permit: (Number(o.side.row.flags) & 256) !== 0, facts: el('.facts'), sched: el('.asched'), peek: el('.peek'), tip: previewHtml(o.group, o.side).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }, ban);
    // (a permit holders' rule, flag 256 in Camden, reads as its sign: "Permit only" in the facts, "· permit holders only")
    const word = b && b.permit ? 'permit holders' : 'no parking', fact = b && b.permit ? 'Permit only' : 'No parking';
    check(!!b && new RegExp(`\\b${fact}\\b`, 'i').test(b.facts) && !/\bSweeps\b/i.test(b.facts) && new RegExp(`· ${word}\\b`).test(b.sched) && new RegExp(`· ${word} `).test(b.tip)
      && !/No sweeping until|Sweeping now|Sweeping extended/i.test(b.peek + ' ' + b.tip), `a no parking rule reads "no parking" (${b && b.sched})`);
  }

  // a season the City swept past its posted dates (city.json extended: Chicago through Dec 17, 2026; owner pick 2026-12-14): at noon
  // on its last day a swept side whose sweeping reads as over says "Sweeping extended to" / "Dec 17" / "watch for posted signs" in
  // the verdict, "To" in the facts, on the other side's row and in the hover card; at noon the next day, the page's own words again
  if (city.extended) {
    // 18:00 UTC: midday on that date in every city CURB maps (UTC-3 to UTC-10), noon in Chicago in December
    const [Y, M, D] = city.extended.until.split('-').map(Number), noon = (d) => Date.UTC(Y, M - 1, d, 18);
    const day = new Date(Date.UTC(Y, M - 1, D)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
    const look = async (clock) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('extended: ' + e.message));
      await w.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, clock);
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      // a block of two swept sides with no no parking rule, at street zoom
      const q = await w.evaluate(async () => { const bl = (await PLACE.load()).find((x) => x.d.length === 2 && x.d.every((d) => d[2].length && d[2].every((r) => !(r[5] & 32))));
        const m = PLACE.midpoint(bl.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(bl.c); });
      await w.waitForFunction((c) => !ovMode && segCache.filter((x) => String(x.group.cnn) === c).length === 2, { timeout: 30000, polling: 250 }, q).catch(() => {});
      const v = await w.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === c); if (!o) return null;
        openSheet(o.group, o.side.key); const el = (s) => document.querySelector('#sheetBody ' + s)?.innerText.replace(/\s+/g, ' ').trim() || '';
        return { kicker: el('.verdict .kicker'), head: el('.verdict .head'), next: el('.verdict .vnext'), facts: el('.facts'), other: el('.sides'), peek: el('.peek'),
          tip: previewHtml(o.group, o.side).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }, q);
      await w.close();
      return v;
    };
    const on = await look(noon(D));
    // (innerText is as shown: the verdict's head is in capitals)
    check(!!on && /^Sweeping extended to$/i.test(on.kicker) && on.head.toLowerCase() === day.toLowerCase() && /^watch for posted signs$/i.test(on.next)
      && new RegExp(`\\bTo ${day}\\b`, 'i').test(on.facts) && new RegExp(`\\bOther side ${day}\\b`, 'i').test(on.facts)
      && new RegExp(`Sweeping extended to ${day} · watch for posted signs`, 'i').test(on.other)
      && new RegExp(`^Sweeping extended to ${day} `, 'i').test(on.tip) && /watch for posted signs/i.test(on.tip),
      `extended season, noon ${city.extended.until}: the sheet and hover card say it (${on && [on.kicker, on.head, on.next].join(' ')} · ${on && on.facts})`);
    const after = await look(noon(D + 1));
    check(!!after && !/Sweeping extended|watch for posted signs/i.test(after.peek + ' ' + after.other + ' ' + after.tip),
      `extended season, noon the day after: the page's own words again (${after && [after.kicker, after.head].join(' ')})`);
  }

  // Buenos Aires (city.json kinds): a side free all day and a side never allowed each open with their own words and color,
  // no countdown, no alerts
  if (city.kinds) {
    for (const [kind, words] of [['free', /^Free parking All day$/i], ['never', /^No parking Any time$/i], ['permit', /^Permit holders only Any time$/i],
      // (a loading zone at all times, seven all-day rules flagged 1024: Perth's, its own kind on the page)
      ['loading', /^Loading zone (At )?any time$/i],
      // (a city whose paid sides charge around the clock, Copenhagen's: "Paid parking Any time", city-page.mjs; one whose plates can
      // forbid parking at hours its data doesn't carry, São Paulo's, city.json followSign: outside the paid hours, the posted sign)
      // (paid hours that run on past midnight end on another day: Prague's, all day Monday to Thursday, "Until Fri 8PM")
      ['paid', city.followSign ? /^(Paid parking Until (?:(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?\d|Outside the paid hours Posted sign$)/i : /^(Paid parking (Until (?:(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?\d|Any time)|Free until \w+ \d)/i],
      // a time limited side (rule flag 512): Geneva's Blue Zone "Parking disc / Until 7PM"; a city whose city.json has `limit` says the
      // stay, "Free for 3 hours / Until 2PM" or "Until Thu 8AM" (city-page.mjs); outside its hours "Free until / Mon 8AM"
      ['disc', city.limit ? /^(Free for \d+ (hours?|min) Until \w|Free until \w+ \d)/i : /^(Parking disc Until \d|Free until \w+ \d)/i]]) {
      const at = await p.evaluate(async (k) => {
        // a side for permit holders at every hour (Gent's residents' streets) is a never row with flag 256 (lib/city.js), and its
        // own kind on the page (city-page.mjs's permit edits)
        const is = (r) => (k === 'permit' ? r.kind === 'never' && (r.flags & 256) : k === 'loading' ? r.kind === 'never' && (r.flags & 1024)
          : k === 'never' ? r.kind === 'never' && !(r.flags & (256 | 1024)) : r.kind === k);
        for (const b of await PLACE.load()) if (PLACE.rowsOf(b).some(is)) return { c: String(b.c), m: PLACE.midpoint(b.g) };
        return null;
      }, kind);
      // a city with no side of a kind has nothing to test for it (Mendoza and Mar del Plata draw no free side)
      if (!at) { console.log(`skip the ${kind} side check: the city has no ${kind} side`); continue; }
      await p.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), at);
      await p.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c), { timeout: 30000, polling: 250 }, at).catch(() => {});
      const v = await p.evaluate((q) => { const o = segCache.find((x) => String(x.group.cnn) === q.c && x.side.kind === q.k); if (!o) return null;
        openSheet(o.group, o.side.key); const el = (c) => document.querySelector('#sheetBody ' + c)?.innerText.replace(/\s+/g, ' ').trim() || '';
        return { verdict: el('.verdict'), color: o.side.color, alerts: !!document.getElementById('alertBtn') }; }, { c: at.c, k: kind });
      check(!!v && words.test(v.verdict) && !v.alerts, `a ${kind} side reads its own words, with no alerts (${v && v.verdict})`);
    }
  }

  // a side paid in set hours and for permit holders only outside them (owner pick 2026-12-15, "Build the view": Valencia's orange
  // zone, Lisbon's curbs paid by day and residents' at night; city-page.mjs's mixed edits), an hour into a paid window the next
  // morning's follows (a weeknight's) and an hour after it: paid, its card and line (city.json mixedAfterpass), the paid color on the
  // street and citywide, its alert armed for the residents' hours that begin as the paid ones end, its permit rules only; then
  // "Permit holders only until" the next paid hours, red, the same card and line, no window line nor holiday card, the alert again at
  // the next paid window's end; at that hour in the city's language ("Solo residentes hasta", "Só residentes até"); and in a free
  // hour, if the side has one (Lisbon's weekend days), "Park until" its residents' hours, armed for them.
  // A side paid in set hours and no parking in others (`ban`: Brisbane's meters under a clearway in the peaks, owner pick 2026-12-15),
  // inside a weekday's no parking window a paid one follows and an hour after it: the city's no parking verdict ("Clearway / Until
  // 9am") in red, the card, the fine, the city's line, the window's line, alerts for the next window; then a paid side, the paid line
  // and the city's, alerts for the next window again, its no parking rules only
  const mix = city.kinds ? await p.evaluate(async () => {
    const after = (row, t) => row.kindRules.map((r) => nextSweep(r, t)).filter(Boolean).sort((a, z) => a.start - z.start)[0];
    const on = (rs, t) => rs.some((r) => { const n = nextSweep(r, t); return n && +n.start <= +t; });
    for (const bl of await PLACE.load()) {
      const rows = PLACE.rowsOf(bl).filter((r) => r.mix && !r.mixLim); if (!rows.length) continue;
      if (!rows.some((r) => r.flags & 256)) {
        const k = sideKeyOf(rows[0]), side = rows.filter((r) => sideKeyOf(r) === k), res = side.filter((r) => !(r.flags & 128));
        for (let t = Date.now() + 864e5, i = 0; i < 40; i++) {
          const w = res.map((r) => nextSweep(r, new Date(t))).filter(Boolean).sort((a, z) => a.start - z.start)[0];
          if (!w) break;
          if (on(side[0].kindRules, new Date(+w.end + 36e5))) return { ban: true, load: res.every((r) => r.flags & 1024), c: String(bl.c), k, m: PLACE.midpoint(bl.g), peak: +w.start + Math.min(36e5, (w.end - w.start) / 2), later: +w.end + 36e5 };
          t = +w.end + 6e4;
        }
        continue;
      }
      let w = after(rows[0], new Date());
      for (let i = 0; w && i < 14; i++) { const n = after(rows[0], w.end); if (n && n.start - w.end < 18 * 36e5) break; w = n; }
      if (!w) continue;
      const res = rows.filter((r) => !(r.flags & 128));
      let free = null;
      for (let t = Math.ceil(Date.now() / 36e5) * 36e5; !free && t < Date.now() + 8 * 864e5; t += 36e5) if (!on(rows[0].kindRules, new Date(t)) && !on(res, new Date(t))) free = t + 18e5;
      return { c: String(bl.c), m: PLACE.midpoint(bl.g), day: +w.start + 36e5, night: +w.end + 36e5, free };
    }
    return null;
  }) : null;
  const same = (a, x) => String(a).replace(/\s+/g, ' ').trim() === String(x || '').replace(/\s+/g, ' ').trim();
  if (mix) {
    const look = async (clock, lang) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('mixed: ' + e.message));
      await w.evaluateOnNewDocument((t, l) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); localStorage.setItem('curbLang', l); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, clock, lang);
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), mix);
      await w.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c && x.side.rows[0].mix && (!q.k || x.side.key === q.k)), { timeout: 30000, polling: 250 }, mix).catch(() => {});
      const v = await w.evaluate((q) => { const o = segCache.find((x) => String(x.group.cnn) === q.c && x.side.rows[0].mix && (!q.k || x.side.key === q.k)); if (!o) return null;
        openSheet(o.group, o.side.key);
        const { armNs, armRow } = armFor(o.side, new Date()), sp = alertSpotFor(o.group, o.side, armNs, armRow), pn = paidNext(o.side.rows[0]), ov = overviewStyle({ rules: o.side.rows }, 2);
        return { kind: o.side.kind || null, color: o.side.color, ov: ov && ov.color, meter: getCSS('--meter'), red: getCSS('--red'), pnEnd: +pn.end, head: sweepWords(pn, new Date()).head,
          arm: sp && Date.parse(sp.nextSweepISO), flags: sp ? sp.rules.map((r) => r.flags || 0) : [], res: o.side.rows.filter((r) => !(r.flags & 128)).length,
          resNext: Math.min(...o.side.rows.filter((r) => !(r.flags & 128)).map((r) => { const n = nextSweep(r); return n ? +n.start : Infinity; })),
          // (the no parking window on now, and when the next begins: a side paid, then no parking)
          ...(() => { const res = o.side.rows.filter((r) => !(r.flags & 128)), cur = res.map((r) => nextSweep(r)).filter((n) => n && +n.start <= Date.now())[0];
            return cur ? { resHead: 'Until ' + fmtHour(cur.toH), resAfter: Math.min(...res.map((r) => { const n = nextSweep(r, cur.end); return n && +n.start >= +cur.end ? +n.start : Infinity; })) } : {}; })(),
          tip: previewHtml(o.group, o.side).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }, mix);
      await new Promise((r) => setTimeout(r, 600));   // a language layer translates as the sheet renders
      const t = await w.evaluate(() => { const el = (s) => document.querySelector('#sheetBody ' + s)?.innerText.replace(/\s+/g, ' ').trim() || '';
        return { verdict: el('.verdict'), card: el('.pcard'), after: el('.afterpass'), sched: el('.asched'), hol: el('.holcard'), alerts: !!document.getElementById('alertBtn'),
          facts: [...document.querySelectorAll('#sheetBody .facts > div')].map((d) => [...d.children].map((x) => x.textContent).join(' ')) }; });
      await w.close();
      return v && { ...v, ...t };
    };
    const alerts = (v) => v.alerts && v.arm === v.pnEnd && v.flags.length === v.res && v.flags.every((f) => (f & 288) === 288);
    if (mix.ban) {
      // (the page's no parking words, as the city's own say them: Brisbane's "Clearway", words_au.phrases; a loading zone's where they
      // are a loading zone's hours, flag 1024, with its own fine: Melbourne's)
      const word = mix.load ? 'Loading zone' : (city.words_au && city.words_au.ban) || 'No parking', armed = (v, at) => v.alerts && v.arm === at && v.flags.length === v.res && v.flags.every((f) => (f & 32) && !(f & 384));
      // (a city whose no parking hours have a fine of their own, city.json kindFines.ban: São Paulo's night Zona Azul by day)
      const fine = (mix.load && city.kindFines && city.kindFines.loading) || (city.kindFines && city.kindFines.ban) || city.fine;
      // (the card's price: a rate an hour, or a longest stay alone where a CAD's time is on its zone's line: São Paulo's night Zona Azul)
      const priced = (card) => / an hour\b|^\d+(½)? (hours?|min) max\b/.test(card);
      const peak = await look(mix.peak, 'en');
      check(!!peak && !peak.kind && peak.color === peak.red && peak.ov === peak.red && peak.verdict.toLowerCase() === `${word} ${peak.resHead}`.toLowerCase() && priced(peak.card)
        && peak.facts.includes(`Fine ${fine}`) && same(peak.after, city.mixedAfterpass) && !!peak.sched && armed(peak, peak.resAfter) && peak.tip.startsWith(mix.load ? 'Loading zone until ' : 'No parking until '),
        `paid, then ${word.toLowerCase()}: in its hours "${word} / ${peak && peak.resHead}", red, the card, its fine and line, alerts for the next (${peak && [peak.verdict, peak.facts.join(' · '), new Date(peak.arm || 0).toISOString()].join(' | ')})`);
      const later = await look(mix.later, 'en');
      // (paid hours that run on past midnight end on another day, city-page.mjs paidRunEnd: São Paulo's night Zona Azul on a Sunday
      // evening, "Until Mon 2AM")
      check(!!later && later.kind === 'paid' && later.color === later.meter && later.ov === later.meter && /^(Paid|Metered) parking Until (?:(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?\d/i.test(later.verdict) && priced(later.card)
        && same(later.after, `${city.paidAfterpass} ${city.mixedAfterpass}`) && armed(later, later.resNext) && /^Paid parking /.test(later.tip),
        `paid, then ${word.toLowerCase()}: an hour after them a paid side, its card, the paid line and the city's, alerts for the next (${later && [later.verdict, later.card, new Date(later.arm || 0).toISOString()].join(' | ')})`);
    } else {
      const day = await look(mix.day, 'en');
      check(!!day && day.kind === 'paid' && day.color === day.meter && day.ov === day.meter && /^Paid parking Until \d/i.test(day.verdict) && / an hour\b/.test(day.card)
        && same(day.after, `${city.paidAfterpass} ${city.mixedAfterpass}`) && alerts(day) && /^Paid parking /.test(day.tip),
        `paid, then residents only: in its paid hours a paid side, its card and line, alerts for the residents' hours (${day && [day.verdict, day.card, new Date(day.arm || 0).toISOString()].join(' | ')})`);
      const night = await look(mix.night, 'en');
      check(!!night && !night.kind && night.color === night.red && night.ov === night.red && night.verdict.toLowerCase() === `permit holders only until ${night.head}`.toLowerCase()
        && / an hour\b/.test(night.card) && same(night.after, city.mixedAfterpass) && !night.sched && !night.hol && alerts(night) && night.tip.startsWith(`Permit holders only until ${night.head} `),
        `paid, then residents only: after them "Permit holders only until ${night && night.head}", red, the card and line, alerts after the next paid hours (${night && night.verdict})`);
      const lang = (city.languages || []).find((l) => /^(es-ES|pt-PT)$/.test(l)), W = lang && (lang === 'es-ES' ? { l: 'es', w: 'solo residentes hasta', after: city.words_es.mixedAfterpass } : { l: 'pt', w: 'só residentes até', after: city.words_pt.mixedAfterpass });
      if (W) {
        const own = await look(mix.night, W.l);
        check(!!own && own.verdict.toLowerCase().startsWith(W.w + ' ') && !/\b(AM|PM|Mon|Tue|Wed|Thu|Fri|Sat|Sun|until|Permit)\b/i.test(own.verdict) && same(own.after.replace(/\u00a0/g, ' '), W.after),
          `paid, then residents only, in ${lang}: "${own && own.verdict}" and the city's line`);
      }
      if (mix.free) {
        const free = await look(mix.free, 'en');
        check(!!free && !free.kind && free.color !== free.meter && /^Park until \S/i.test(free.verdict) && / an hour\b/.test(free.card) && same(free.after, city.mixedAfterpass)
          && free.alerts && free.arm === free.resNext && free.flags.length === free.res,
          `paid, then residents only, in a free hour: "Park until" its residents' hours, the card and line, alerts for them (${free && free.verdict})`);
      }
    }
  }

  // A city whose plates can forbid parking at hours its data doesn't carry (city.json followSign, owner pick 2026-12-19, "Follow the
  // plate": São Paulo's): on a block of two paid sides, half an hour into an hour outside both's paid hours, a side reads "Outside the
  // paid hours" / "Posted sign" in gray, never free nor "Park until", its line gray on the street and citywide, no alerts, the hover card
  // and the other side's row "Posted sign"; in the city's language too ("Fora do horário pago" / "Siga a placa")
  if (city.followSign) {
    const at = await p.evaluate(async () => {
      const on = (r, t) => (r.kindRules || []).some((q) => { const n = nextSweep(q, new Date(t)); return n && +n.start <= t; });
      for (const bl of await PLACE.load()) {
        const rows = PLACE.rowsOf(bl);
        if (rows.length !== 2 || !rows.every((r) => r.kind === 'paid')) continue;
        for (let t = Math.ceil(Date.now() / 36e5) * 36e5 + 18e5; t < Date.now() + 7 * 864e5; t += 36e5) if (rows.every((r) => !on(r, t))) return { c: String(bl.c), m: PLACE.midpoint(bl.g), t };
      }
      return null;
    });
    if (!at) check(false, 'posted sign: a block of two paid sides to read outside their hours');
    else for (const [l, w] of [['en', { k: 'Outside the paid hours', h: 'Posted sign' }], ...((city.languages || []).includes('pt-BR') ? [['pt', { k: 'Fora do horário pago', h: 'Siga a placa' }]] : [])]) {
      const q = await b.newPage();
      await q.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await q.setBypassServiceWorker(true);
      q.on('pageerror', (e) => errors.push('posted sign: ' + e.message));
      await q.evaluateOnNewDocument((t, lang) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); localStorage.setItem('curbLang', lang); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, at.t, l);
      await q.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await q.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await q.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      const v = await q.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === c); if (!o) return null;
        openSheet(o.group, o.side.key); const ov = overviewStyle({ rules: o.side.rows }, 2);
        return { gray: getCSS('--gray'), color: o.side.color, ov: ov && ov.color, tip: previewHtml(o.group, o.side).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }, at.c);
      await new Promise((r) => setTimeout(r, 600));   // the language layer translates as the sheet renders
      const t = await q.evaluate(() => { const el = (x) => document.querySelector('#sheetBody ' + x); const tx = (x) => el(x)?.innerText.replace(/\s+/g, ' ').trim() || '';
        return { kicker: tx('.verdict .kicker'), head: tx('.verdict .head'), never: !!el('.verdict.never'), other: tx('.sides'), card: tx('.pcard'), alerts: !!document.getElementById('alertBtn') }; });
      await q.close();
      // (the hover card is the page's English, which the layer translates once shown)
      check(!!v && t.kicker.toLowerCase() === w.k.toLowerCase() && t.head.toLowerCase() === w.h.toLowerCase() && t.never && v.color === v.gray && v.ov === v.gray && !t.alerts
        && !!t.card && new RegExp(w.h, 'i').test(t.other) && !/Free|Grátis|Park until|Estacione até/i.test(`${t.kicker} ${t.head} ${t.other}`) && /^Posted sign /.test(v.tip),
        `posted sign (${l}), ${new Date(at.t).toISOString()}: "${t.kicker} / ${t.head}" in gray, the line gray, no alerts, the card, the other side "${t.other.slice(0, 60)}"`);
    }
  }

  // A side paid in set hours and free with a time limit in others (`lim`, owner pick 2026-12-16, "paid, then time limited": Perth's CBD
  // and Northbridge; city-page.mjs's mixed edits, MIX_JS `lim`), an hour into a paid window a day on, an hour into a time limited one
  // and an hour after a paid window ends where nothing else begins: a paid side (its card and line, the meter's colour); the time
  // limit kind ("Free for 1 hour / Until …", its card and line, the cerulean, the parking timer's chip); "Free until" the next paid or
  // time limited hours, green. Never alerts. A loading zone (rule flag 1024, owner pick 2026-12-16: Perth's), an hour into its hours
  // a day on: "Loading zone / Until …" in red, "Loading zone" in the facts with its own fine (city.json kindFines.loading), its limit and
  // who it is for on the schedule line, its line (city.json loadingAfterpass), alerts for it, the hover card's "Loading zone until";
  // never the city's word for its no parking hours ("Clearway"), nor "no parking".
  const at = await p.evaluate(async () => {
    const first = (rs, t) => rs.map((r) => nextSweep(r, new Date(t))).filter(Boolean).sort((a, z) => a.start - z.start)[0];
    const on = (rs, t) => rs.some((r) => { const n = nextSweep(r, new Date(t)); return n && +n.start <= t; });
    const out = {}, day = Date.now() + 864e5;
    for (const bl of await PLACE.load()) {
      const rows = PLACE.rowsOf(bl);
      const lim = rows.find((r) => r.mixLim), ld = rows.find((r) => (r.flags & 1024) && !r.kind);
      if (lim && !out.lim) {
        out.limSeen = true;
        const { mixPaid: paid, mixLim: lims } = lim;
        // (a time limited window of two hours or more, so its limit runs out inside it an hour in)
        let lw = first(lims, day);
        for (let i = 0; lw && i < 14 && lw.end - lw.start < 2 * 36e5; i++) lw = first(lims, +lw.end + 6e4);
        let free = null;
        for (let t = day, i = 0; !free && i < 14; i++) { const w = first(paid, t); if (!w) break; const f = +w.end + 36e5; if (!on(paid, f) && !on(lims, f)) free = f; t = +w.end + 6e4; }
        const pw = first(paid, day);
        if (pw && lw && free) out.lim = { c: String(bl.c), k: sideKeyOf(lim), m: PLACE.midpoint(bl.g), paid: +pw.start + 36e5, limit: +lw.start + 36e5, free };
      }
      if (ld && !out.ld) {
        const w = first(rows.filter((r) => sideKeyOf(r) === sideKeyOf(ld) && (r.flags & 1024)), day);
        if (w && w.end - w.start > 2 * 36e5) out.ld = { c: String(bl.c), k: sideKeyOf(ld), m: PLACE.midpoint(bl.g), in: +w.start + 36e5 };
      }
    }
    return out;
  });
  const lookAt = async (q, clock) => {
    const w = await b.newPage();
    await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await w.setBypassServiceWorker(true);
    w.on('pageerror', (e) => errors.push('paid, then time limited, or a loading zone: ' + e.message));
    await w.evaluateOnNewDocument((t) => {
      try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
      const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
    }, clock);
    await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await w.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), q);
    await w.waitForFunction((x) => !ovMode && segCache.some((y) => String(y.group.cnn) === x.c && y.side.key === x.k), { timeout: 30000, polling: 250 }, q).catch(() => {});
    const v = await w.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.key === x.k); if (!o) return null;
      openSheet(o.group, o.side.key); const ov = overviewStyle({ rules: o.side.rows }, 2);
      return { kind: o.side.kind || null, color: o.side.color, ov: ov && ov.color, meter: getCSS('--meter'), disc: getCSS('--disc'), green: getCSS('--green'), red: getCSS('--red'),
        chip: typeof limitChip === 'function' && !!limitChip(o.side.rows[0], Date.now()), tip: previewHtml(o.group, o.side).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }, q);
    await new Promise((r) => setTimeout(r, 600));   // a language layer words the card as it renders
    const t = await w.evaluate(() => { const el = (s) => document.querySelector('#sheetBody ' + s)?.innerText.replace(/\s+/g, ' ').trim() || '';
      return { verdict: el('.verdict'), card: el('.pcard'), after: el('.afterpass'), sched: el('.asched'), alerts: !!document.getElementById('alertBtn'),
        facts: [...document.querySelectorAll('#sheetBody .facts > div')].map((d) => [...d.children].map((x) => x.textContent).join(' ')) }; });
    await w.close();
    return v && { ...v, ...t };
  };
  if (at.lim) {
    const paid = await lookAt(at.lim, at.lim.paid);
    check(!!paid && paid.kind === 'paid' && paid.color === paid.meter && paid.ov === paid.meter && /^(Paid|Metered) parking Until \d/i.test(paid.verdict) && /an hour\b/.test(paid.card)
      && same(paid.after, city.paidAfterpass) && !paid.alerts && /^Paid parking /.test(paid.tip),
      `paid, then time limited: in its paid hours a paid side, its card and line, no alerts (${paid && [paid.verdict, paid.card].join(' | ')})`);
    const limit = await lookAt(at.lim, at.lim.limit);
    check(!!limit && limit.kind === 'disc' && limit.color === limit.disc && limit.ov === limit.disc && /^Free for \d+ (hours?|min) Until \d/i.test(limit.verdict) && /^\d+ (hours?|min) max\b/.test(limit.card)
      && same(limit.after, city.discAfterpass) && !limit.alerts && limit.chip && limit.tip.startsWith(`${(city.limit && city.limit.name) || 'Blue Zone'} `),
      `paid, then time limited: in its time limited hours the time limit kind, its card and line, the cerulean, the timer's chip (${limit && [limit.verdict, limit.card].join(' | ')})`);
    const free = await lookAt(at.lim, at.lim.free);
    check(!!free && free.color === free.green && free.ov === free.green && /^Free until \w+ \d/i.test(free.verdict) && !free.alerts && /^Free until /.test(free.tip),
      `paid, then time limited: after its paid hours "Free until" the next ones, green, no alerts (${free && free.verdict})`);
  } else if (at.limSeen) check(false, 'paid, then time limited: a side with a paid, a time limited and a free hour to read');
  // (a loading zone signed for every day, Vienna's, reads "loading zone every day, for vehicles loading")
  if (at.ld) {
    const ld = await lookAt(at.ld, at.ld.in);
    check(!!ld && /^Loading zone Until \d/i.test(ld.verdict) && ld.color === ld.red && ld.facts.some((f) => /^Loading zone \w/.test(f))
      && (!(city.kindFines && city.kindFines.loading) || ld.facts.includes(`Fine ${city.kindFines.loading}`)) && /loading zone( every (day|night))?, (\d+ min )?for vehicles loading/.test(ld.sched)
      && (!city.loadingAfterpass || same(ld.after, city.loadingAfterpass)) && ld.alerts && /^Loading zone until /.test(ld.tip) && !/clearway|no parking/i.test(`${ld.verdict} ${ld.facts[0]} ${ld.sched} ${ld.after} ${ld.tip}`),
      `a loading zone in its hours: "Loading zone", its fine, limit and line, alerts, never "${(city.words_au && city.words_au.ban) || 'No parking'}" (${ld && [ld.verdict, ld.facts.join(' · '), ld.sched].join(' | ')})`);
  }

  // calendar time zone and a saved alert: on a curb with a coming rule. A city whose every rule follows the City's
  // declaration (Calgary's and Winnipeg's snow routes) has none while it waits; its declared checks below cover both.
  let coming = await p.evaluate(() => segCache.some((x) => x.side.ns));
  // none in view: go to a block elsewhere in the city with a rule coming within nextSweep's reach. None anywhere (Saint
  // Paul between seasons) leaves nothing to test.
  if (!coming && !(city.winter && city.winter.declared)) {
    const far = await p.evaluate(async () => {
      for (const b of await PLACE.load()) if (PLACE.rowsOf(b).some((r) => !r.kind && nextSweep(r))) return { c: String(b.c), m: PLACE.midpoint(b.g) };
      return null;
    });
    if (far) {
      await p.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), far);
      await p.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c && x.side.ns), { timeout: 30000, polling: 250 }, far).catch(() => {});
      coming = true;
    }
  }
  if (!coming && city.winter && city.winter.declared) console.log('skip the calendar and alert checks: every rule waits on the City\'s declaration (checked below)');
  else if (!coming) console.log('skip the calendar and alert checks: no side in the city has a rule coming within the next 70 days');
  else {
  const gcal = await p.evaluate(() => { let u = ''; const o = window.open; window.open = (x) => { u = x; }; try { const s = segCache.find((x) => x.side.ns); if (s) openGoogleCal('Test St', 'A to B', s.side.ns); } finally { window.open = o; } return u; });
  check(gcal.includes('ctz=' + encodeURIComponent(city.tz)) || gcal.includes('ctz=' + city.tz), `the calendar link uses ${city.tz}`);

  // a saved alert carries the city and every rule of the side
  const spot = await p.evaluate(() => { const o = segCache.find((x) => x.side.ns); if (!o) return null;
    const s = alertSpotFor(o.group, o.side, o.side.ns, o.side.row); return s && { city: CITY, rules: (s.rules || []).length, sideRules: o.side.rows.length, dates: (s.rules || []).some((r) => r.dates) }; });
  check(!!spot && spot.rules >= 1 && spot.rules <= Math.max(1, spot.sideRules), `an alert carries its side's rules (${JSON.stringify(spot)})`);
  }

  // a paid side whose rules carry a rate (owner pick 2026-12-14, "Hours + price"): the card says the rate an hour and the longest
  // stay, the hours from the side's own rules and the zone, and no paid hours among the facts
  const priced = await p.evaluate(async () => { for (const b of await PLACE.load()) if (PLACE.rowsOf(b).some((r) => r.kind === 'paid' && r.kindRules.some((k) => k.paid && k.paid.rate))) return { c: String(b.c), m: PLACE.midpoint(b.g) }; return null; });
  if (priced) {
    await p.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), priced);
    await p.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c), { timeout: 30000, polling: 250 }, priced).catch(() => {});
    const v = await p.evaluate((q) => { const o = segCache.find((x) => String(x.group.cnn) === q.c && x.side.kind === 'paid' && x.side.rows[0].kindRules.some((k) => k.paid && k.paid.rate)); if (!o) return null;
      openSheet(o.group, o.side.key); const el = (c) => document.querySelector('#sheetBody ' + c)?.innerText.replace(/\s+/g, ' ').trim() || '';
      // (the price of the window on now or next, as the card says it: Melbourne's weekend and evening price is not its weekday's)
      const pn = paidNext(o.side.rows[0]), rated = (k) => k && k.paid && k.paid.rate;
      const p0 = (pn && rated(pn.rule) ? pn.rule : o.side.rows[0].kindRules.find(rated)).paid;
      return { price: el('.pcard .pprice'), hours: el('.pcard .phours'), zone: el('.pcard .pzone'), facts: el('.facts'), want: p0 }; }, priced);
    // (a city whose data leaves the longest stay or the zone out, Camden: the card says the rate alone)
    const stay = v && v.want.max > 0 ? ` · ${v.want.max > 60 && v.want.max % 60 === 30 ? Math.floor(v.want.max / 60) + '½ hours' : v.want.max % 60 ? v.want.max + ' min' : v.want.max / 60 + (v.want.max === 60 ? ' hour' : ' hours')} max` : '';
    check(!!v && v.price === `${Array.isArray(v.want.rate) ? v.want.rate.join(' to ') : v.want.rate} an hour${stay}`
      && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Daily|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b.*, (\d|all day$)/.test(v.hours) && v.zone === (v.want.zone || '')
      && !/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) to (Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/.test(v.facts),
      `a paid side with a rate shows the rate, the longest stay, its hours and zone (${v && [v.price, v.hours, v.zone].join(' | ')})`);
  } else if (city.kinds) {
    // a paid side whose rules carry its longest stay and zone but no rate (Sydney's: Waverley's 2021 fees are left out): the card
    // says the stay, the hours and the zone; else its hours stay as facts
    const stayed = await p.evaluate(async () => { for (const b of await PLACE.load()) if (PLACE.rowsOf(b).some((r) => r.kind === 'paid' && r.kindRules.some((k) => k.paid && k.paid.max && !k.paid.rate))) return { c: String(b.c), m: PLACE.midpoint(b.g) }; return null; });
    if (!stayed) console.log('no paid side carries a rate: its card keeps its hours as facts');
    else {
      await p.evaluate((q) => map.setView([q.m[1], q.m[0]], 17, { animate: false }), stayed);
      await p.waitForFunction((q) => !ovMode && segCache.some((x) => String(x.group.cnn) === q.c), { timeout: 30000, polling: 250 }, stayed).catch(() => {});
      const v = await p.evaluate((q) => { const o = segCache.find((x) => String(x.group.cnn) === q.c && x.side.kind === 'paid'); if (!o) return null;
        openSheet(o.group, o.side.key); const el = (c) => document.querySelector('#sheetBody ' + c)?.innerText.replace(/\s+/g, ' ').trim() || '';
        return { price: el('.pcard .pprice'), hours: el('.pcard .phours'), zone: el('.pcard .pzone'), want: o.side.rows[0].kindRules.find((k) => k.paid).paid }; }, stayed);
      check(!!v && /^\d+(½)? (hours?|min) max$/.test(v.price) && !/an hour/.test(v.price) && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Daily)\b.*, (\d|all day$)/.test(v.hours) && v.zone === (v.want.zone || ''),
        `a paid side with no rate shows its longest stay, its hours and zone, never a price (${v && [v.price, v.hours, v.zone].join(' | ')})`);
    }
  }

  // address search
  const addr = await p.evaluate(async () => { const b = (await PLACE.load()).find((x) => x.n && x.o); return b ? { q: (b.n[0] % 2 ? b.n[0] : b.n[0] + 1) + ' ' + b.s, s: b.s } : null; });
  if (addr) {
    await p.evaluate((q) => { document.getElementById('sheetClose').click(); document.getElementById('q').value = q; doSearch(); }, addr.q);
    await p.waitForFunction(() => document.getElementById('sheet').classList.contains('open'), { timeout: 20000, polling: 250 }).catch(() => {});
    const where = await p.evaluate(() => document.querySelector('#sheetBody .where')?.innerText || '');
    check(where.includes(addr.s), `address search "${addr.q}" opens ${addr.s} (${where.replace(/\s+/g, ' ').trim().slice(0, 80)})`);
  } else console.log('skip address search: no block with house numbers and an odd side');
  // in Spain the number comes after the street, and people leave out its words: "Mallorca 401" finds Carrer de Mallorca
  if (addr && city.region === 'Spain') {
    const n = addr.q.split(' ')[0], short = addr.s.replace(/^(Carrer|Calle|Avinguda|Avenida|Passeig|Paseo|Plaça|Plaza) (de la |de les |del |dels |de |d')?/i, '');
    for (const q of [`${addr.s}, ${n}`, `${short} ${n}`]) {
      await p.evaluate((q) => { document.getElementById('sheetClose').click(); document.getElementById('q').value = q; doSearch(); }, q);
      await p.waitForFunction(() => document.getElementById('sheet').classList.contains('open'), { timeout: 20000, polling: 250 }).catch(() => {});
      const where = await p.evaluate(() => document.querySelector('#sheetBody .where')?.innerText || '');
      check(where.includes(addr.s), `an address written as in Spain, "${q}", opens ${addr.s} (${where.replace(/\s+/g, ' ').trim().slice(0, 80)})`);
    }
  }

  // a shared link (/<id>?b=<block>&side=<side>) opens that block's sheet, ids with letters or dashes included
  const link = await p.evaluate(async () => { const bl = await PLACE.load(); const b = bl.find((x) => /[^0-9]/.test(String(x.c))) || bl[Math.floor(bl.length / 2)];
    return { c: String(b.c), s: b.s, ends: String(b.l || '').split(' - ').filter(Boolean), side: b.d[0][1] }; });
  await p.goto(`${SITE}/${ID}?b=${encodeURIComponent(link.c)}&side=${encodeURIComponent(link.side)}`, { waitUntil: 'load' });
  await p.waitForFunction(() => document.getElementById('sheet').classList.contains('open'), { timeout: 30000, polling: 250 }).catch(() => {});
  const opened = await p.evaluate(() => document.querySelector('#sheetBody .where')?.innerText || '');
  check(opened.includes(link.s) && link.ends.every((e) => opened.includes(e)), `a shared link to block ${link.c} opens ${link.s} (${opened.replace(/\s+/g, ' ').trim().slice(0, 80)})`);

  // a city that offers French: the ⓘ menu switches language, and in French the page reads French
  if ((city.languages || []).includes('fr')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('fr: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'fr'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => typeof segCache !== 'undefined' && segCache.length > 0, { timeout: 30000, polling: 250 }).catch(() => {});
    await f.evaluate(() => { const o = segCache.find((x) => x.side.ns) || segCache[0]; if (o) openSheet(o.group, o.side.key); });
    await new Promise((r) => setTimeout(r, 900));
    const fr = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      sheet: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim() }));
    check(fr.lang === 'fr' && fr.item === 'English' && /Stationnez|Nettoyage en cours|voir le panneau|Pas de nettoyage avant|Stationnement (permis|interdit)|C’est permis/i.test(fr.sheet) && !/Park until|No sweeping until|every week|\bin \d+ days\b|\bnext (Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b|OK to park|No parking/i.test(fr.sheet),
      `in French the page reads French (${fr.sheet.slice(0, 80)})`);
    await f.close();
  }

  // a city that offers Spanish: the ⓘ menu switches language, and in Spanish the page reads Spanish, in its dialect: Spain's
  // (city.json languages 'es-ES': tú, "aparcar", "acera", "coche") or Buenos Aires's (voseo, "estacionar", "cuadra", "mano")
  const langs = city.languages || [];
  if (langs.includes('es') || langs.includes('es-ES')) {
    const spain = langs.includes('es-ES');
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('es: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'es'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => typeof segCache !== 'undefined' && segCache.length > 0, { timeout: 30000, polling: 250 }).catch(() => {});
    const sheets = [];
    for (const want of ['paid', 'ban', 'never']) {
      const opened = await f.evaluate((want) => { const o = segCache.find((x) => want === 'paid' ? x.side.kind === 'paid' : want === 'never' ? x.side.kind === 'never' : !x.side.kind && x.side.ns);
        if (o) openSheet(o.group, o.side.key); return !!o; }, want);
      if (!opened) continue;
      await new Promise((r) => setTimeout(r, 400));   // the layer translates as the sheet renders
      sheets.push(await f.evaluate(() => document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim()));
    }
    const es = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' ') }));
    const all = sheets.join(' ¦ ') + ' ' + es.menu;
    const voseo = /\b(Estacioná|Tocá|Buscá|Mové|Movelo|Podés|auto|cuadra|cuadras|Mano|estacionar|feriados?)\b/;
    check(es.lang === 'es' && es.item === 'English' && /Aparca|Aparcamiento|Estacioná|Estacionamiento|Prohibido/i.test(all)
      && !/\b(Park until|Paid parking|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar)\b/.test(all)
      && (spain ? !voseo.test(all) && /Busca una calle/.test(es.search) && /\b(aparcar|Aparcamiento|Acera|acera)\b/.test(all) : /Buscá una calle/.test(es.search)),
      `in Spanish the page reads ${spain ? 'Spain\'s' : 'Buenos Aires\'s'} Spanish (${sheets.filter(Boolean).map((t) => t.slice(0, 60)).join(' ¦ ')})`);
    await f.close();
  }

  // a city in France (city.json languages 'fr-FR': Strasbourg, Rennes, Paris; Belgium's 'fr-BE', Brussels, reads it too): the ⓘ menu
  // switches language, and in French the page reads France's French ("Stationnement payant", "voiture", "9 h–19 h", "€/h"), never
  // Québec's ("auto", "stationné", "bordure")
  if (langs.includes('fr-FR') || langs.includes('fr-BE')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('fr-FR: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'fr'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => typeof segCache !== 'undefined' && segCache.length > 0, { timeout: 30000, polling: 250 }).catch(() => {});
    const sheets = [];
    for (const want of ['paid', 'ban', 'never', 'free']) {
      const opened = await f.evaluate((want) => { const o = segCache.find((x) => want === 'paid' ? x.side.kind === 'paid' : want === 'never' ? x.side.kind === 'never'
        : want === 'free' ? x.side.kind === 'free' : !x.side.kind && x.side.ns);
        if (o) openSheet(o.group, o.side.key); return !!o; }, want);
      if (!opened) continue;
      await new Promise((r) => setTimeout(r, 400));   // the layer translates as the sheet renders
      sheets.push(await f.evaluate(() => document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim()));
    }
    const fr = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' ') }));
    const all = sheets.join(' ¦ ') + ' ' + fr.menu;
    check(fr.lang === 'fr' && fr.item === 'English' && sheets.length > 0 && /Stationnement (payant|interdit|gratuit)|Gratuit/.test(all)
      && !/\b(Park until|Paid parking|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar)\b/.test(all)
      && !/\b(auto|stationné|bordures?|balai)\b/.test(all) && /Chercher une rue/.test(fr.search)
      && (!sheets.some((t) => /€/.test(t)) || /€\/h|\d €/.test(all)),
      `in French the page reads France's French (${sheets.map((t) => t.slice(0, 60)).join(' ¦ ')})`);
    await f.close();
  }

  // a city in Switzerland (city.json languages 'fr-CH': Geneva): France's words written as the Canton writes them, a paid side's card
  // in francs ("CHF 2.80 l’heure · 90 minutes maximum"), a Blue Zone side and its disc ("Zone bleue", "Disque de stationnement",
  // "1 heure maximum"), the clock "8h–19h", no space before ":" or "?", never Québec's words; the timer's save carries 'fr'
  if (langs.includes('fr-CH')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('fr-CH: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'fr'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    const sheets = [];
    for (const kind of ['paid', 'disc', 'never', 'free']) {
      const at = await f.evaluate(async (k) => { for (const bl of await PLACE.load()) if (PLACE.rowsOf(bl).some((r) => r.kind === k)) return { c: String(bl.c), m: PLACE.midpoint(bl.g) }; return null; }, kind);
      if (!at) { console.log(`skip the Swiss French ${kind} side: the city has none`); continue; }
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.kind === x.k); if (o) openSheet(o.group, o.side.key); }, { ...at, k: kind });
      await new Promise((r) => setTimeout(r, 600));   // the layer translates as the sheet renders
      sheets.push({ kind, ...(await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
        verdict: document.querySelector('#sheetBody .verdict')?.innerText.replace(/\s+/g, ' ').trim() || '',
        card: document.querySelector('#sheetBody .pcard')?.innerText.replace(/\s+/g, ' ').trim() || '' }))) });
    }
    const saved = await f.evaluate(async () => { let spot = null; window.timerSend = async (x) => { spot = x; return 'ok'; };
      const o = segCache.find((x) => x.side.kind) || segCache[0]; if (o) await setTimer({ ...o.side, cnn: o.group.cnn, corridor: o.group.corridor, limits: o.group.limits }, Date.now() + 36e5, { mins: 60 });
      return spot ? spot.lang || '' : null; });
    const ch = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' '),
      legend: document.querySelector('.legend2')?.innerText.replace(/\s+/g, ' ') || '' }));
    const all = sheets.map((x) => x.text).join(' ¦ ') + ' ' + ch.menu;
    check(ch.lang === 'fr' && ch.item === 'English' && /Chercher une rue/.test(ch.search) && sheets.length > 0
      && !/\b(Park until|Paid parking|Parking disc|Blue Zone|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar)\b/.test(all)
      && !/\b(auto|stationné|bordures?|balai)\b/.test(all),
      `in Swiss French the page reads French (${sheets.map((x) => x.text.slice(0, 60)).join(' ¦ ')})`);
    // (the texts are read with their spaces made plain: innerText keeps a no-break space, \s takes it)
    check(!/\d(:\d{2})? ?(AM|PM)\b/.test(all) && !/\d h\b/.test(all) && /\b\d{1,2}h\u2060?–\u2060?\d{1,2}h\b/.test(all) && !/ [:?!;](\s|$)/.test(all),
      'in Swiss French: the clock "8h–19h" and no space before ":" or "?"');
    const paid = sheets.find((x) => x.kind === 'paid'), disc = sheets.find((x) => x.kind === 'disc');
    if (paid) check(/^CHF \d+\.\d{2}( à CHF \d+\.\d{2})? l’heure/.test(paid.card.replace(/^De /, '')) && /^(Stationnement payant Jusqu’à \d|Gratuit jusqu’à)/i.test(paid.verdict),
      `in Swiss French: a paid side and its card's price in francs (${paid.verdict} · ${paid.card})`);
    if (disc) check(/^(Disque de stationnement Jusqu’à \d|Gratuit jusqu’à)/i.test(disc.verdict) && /1 heure maximum/.test(disc.card) && /Zone bleue/.test(disc.card + ' ' + ch.legend),
      `in Swiss French: a Blue Zone side, its disc and its hour (${disc.verdict} · ${disc.card})`);
    check(saved === 'fr', `in Swiss French: the parking timer saves the page's language, so its push is French (${JSON.stringify(saved)})`);
    await f.close();
  }

  // a British city (city.json languages ['en-GB'], Camden; lib/i18n-gb.js): the page in British English for everyone, its dates day
  // first and its clock as UK signs write it ("Tue 15 Dec", "8.30am"), pounds and Celsius (the European checks of
  // docs/multi-city/europe.md); a permit side worded as its sign ("Permit holders only") and its alert carrying the flag (256);
  // the Council's bay suspensions on the street's card (city.json suspensions), from a fixture standing in for its live data
  if ((city.languages || []).includes('en-GB')) {
    const g = await b.newPage();
    await g.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    g.on('pageerror', (e) => errors.push('en-GB: ' + e.message));
    const weather = [];
    g.on('request', (r) => { if (/open-meteo\.com/.test(r.url())) weather.push(r.url()); });
    await g.evaluateOnNewDocument(() => { try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    // a suspension on the permit side's street, on now: the Council's live data answered by a fixture (no network)
    let susp = null;
    if (city.suspensions) {
      await g.setRequestInterception(true);
      g.on('request', (r) => {
        if (!r.url().includes(`/resource/${city.suspensions.dataset}.json`) || !susp) return r.continue();
        const now = new Date(), p = (n) => String(n).padStart(2, '0'), day = (t) => `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`;
        r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Last-Modified': now.toUTCString() },
          body: JSON.stringify([{ suspension_reference: '900001', suspension_type: 'Permit Holders Only', suspension_reason: 'Domestic Removal', suspension_status: 'Suspended',
            suspension_start_date: `${day(new Date(+now - 864e5))}T00:00:00.000`, suspension_end_date: `${day(new Date(+now + 864e5))}T23:59:00.000`,
            location_description: 'Whole bay outside 10 to 14', road_name: susp.s, location_point: { type: 'Point', coordinates: susp.pt } }]) });
      });
    }
    await g.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await g.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    // a permit side with a coming permit window, a point 5 m off its line on its side (where its bays are), at street zoom
    const q = await g.evaluate(async () => {
      for (const bl of await PLACE.load()) for (const [lr, , rules] of bl.d) if (rules.some((r) => r[5] & 256) && PLACE.rowsOf(bl).some((r) => r.cnnrightleft === lr && nextSweep(r))) {
        const m = PLACE.midpoint(bl.g), i = Math.max(1, bl.g.findIndex((x) => x === bl.g.reduce((a, c) => (Math.hypot(c[0] - m[0], c[1] - m[1]) < Math.hypot(a[0] - m[0], a[1] - m[1]) ? c : a))));
        const [a, z] = [bl.g[Math.min(i, bl.g.length - 1) - 1], bl.g[Math.min(i, bl.g.length - 1)]], k = Math.cos(m[1] * Math.PI / 180);
        const dx = (z[0] - a[0]) * k, dy = z[1] - a[1], n = Math.hypot(dx, dy) || 1, s = lr === 'L' ? 1 : -1;   // the left normal (-dy, dx)
        return { c: String(bl.c), lr, s: bl.s, m, pt: [m[0] + (s * -dy / n) * 5 / 111320 / k, m[1] + (s * dx / n) * 5 / 111320] };
      }
      return null;
    });
    susp = q;
    check(!!q, 'en-GB: a permit side with a coming window exists');
    if (q) {
      await g.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), q);
      await g.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, q.c).catch(() => {});
      const spot = await g.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.rows.some((r) => r.cnnrightleft === x.lr) && y.side.ns);
        if (!o) return null; openSheet(o.group, o.side.key); const s = alertSpotFor(o.group, o.side, o.side.ns, o.side.row); return s && (s.rules || []).map((r) => r.flags || 0); }, q);
      await g.waitForFunction(() => document.querySelector('#towSlot .tow'), { timeout: 20000, polling: 250 }).catch(() => {});
      await g.evaluate(() => document.getElementById('towBtn')?.click());
      await new Promise((r) => setTimeout(r, 600));
      const v = await g.evaluate(() => ({ lang: document.documentElement.lang, item: !!document.getElementById('imLang'),
        text: document.getElementById('sheetBody').textContent.replace(/\s+/g, ' ').trim(), sched: document.querySelector('#sheetBody .asched')?.textContent || '',
        tow: document.getElementById('towSlot')?.textContent.replace(/\s+/g, ' ').trim() || '', bar: document.getElementById('barDate')?.textContent || '',
        facts: [...document.querySelectorAll('#sheetBody .facts > div')].map((d) => [...d.children].map((x) => x.textContent).join(' ')) }));
      check(v.lang === 'en-GB' && !v.item, `en-GB: the page says en-GB, with no language switch (${v.lang})`);
      check(!/\d(:\d{2})? ?(AM|PM)\b|\b\d{1,2}\/\d{1,2}\b/.test(v.text + ' ' + v.bar) && /\d(\.\d{2})?(am|pm)\b|\bnoon\b|\bmidnight\b/.test(v.text)
        && /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(v.bar),
        `en-GB: dates day first and the clock as UK signs write it (${v.bar} · ${v.sched})`);
      check(!/\bcurb|\bcolor|\bneighborhood|\bticket\b/.test(v.text) && v.facts.some((f) => /^PCN £\d/.test(f)), `en-GB: British words, the fine in pounds as a PCN (${v.facts.join(' · ')})`);
      check(/permit holders only/i.test(v.sched) && !!spot && spot.some((f) => f & 256), `en-GB: a permit side says "permit holders only" and its alert keeps the flag (${v.sched}; flags ${spot})`);
      if (city.suspensions) check(/^Bay suspended · now until (tomorrow|\w{3} \d{1,2} \w{3})\b/.test(v.tow) && /Source: Camden Council/.test(v.tow) && /Domestic Removal/.test(v.tow) && /The posted sign wins/.test(v.tow),
        `en-GB: a suspension on the street shows on its card, with its details and source (${v.tow.slice(0, 70)})`);
      check(weather.length > 0 && weather.every((u) => !/fahrenheit/.test(u)), `en-GB: the weather in Celsius (${weather.length} reads)`);
      // a paid side's kind in the signs' words ("Pay by phone"; its price is the paid card check's, above)
      const pq = await g.evaluate(async () => { for (const bl of await PLACE.load()) if (bl.d.some(([, , rules]) => rules.length && rules.every((r) => r[5] & 128))) return { c: String(bl.c), m: PLACE.midpoint(bl.g) }; return null; });
      if (pq) {
        await g.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), pq);
        await g.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c && x.side.kind === 'paid'), { timeout: 30000, polling: 250 }, pq.c).catch(() => {});
        await g.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === c && x.side.kind === 'paid'); if (o) openSheet(o.group, o.side.key); }, pq.c);
        await new Promise((r) => setTimeout(r, 400));   // the British layer words the card as it renders
        const kicker = await g.evaluate(() => document.querySelector('#sheetBody .verdict .kicker')?.textContent || '');
        check(/^(Pay by phone|Free until)$/.test(kicker), `en-GB: a paid side reads "Pay by phone" (${kicker})`);
      }
      // a side with no permit hours (a Blue Badge or car club bay at any time) reads its own line under the facts, never the
      // permit line (city.json noPermitAfterpass)
      if (city.noPermitAfterpass) {
        const nq = await g.evaluate(async () => { for (const bl of await PLACE.load()) if (PLACE.rowsOf(bl).some((r) => r.kind === 'never')) return { c: String(bl.c), m: PLACE.midpoint(bl.g) }; return null; });
        check(!!nq, 'en-GB: a no parking side exists');
        if (nq) {
          await g.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), nq);
          await g.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c && x.side.kind === 'never'), { timeout: 30000, polling: 250 }, nq.c).catch(() => {});
          await g.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === c && x.side.kind === 'never'); if (o) openSheet(o.group, o.side.key); }, nq.c);
          await new Promise((r) => setTimeout(r, 400));
          const line = await g.evaluate(() => document.querySelector('#sheetBody .afterpass')?.textContent.replace(/\s+/g, ' ').trim() || '');
          check(line === city.noPermitAfterpass, `en-GB: a no parking side reads its own line, not the permit line (${line})`);
        }
      }
    }
    await g.close();
  }

  // an Australian city (city.json languages ['en-AU'], Brisbane; lib/i18n-gb.js's dialect): the page in Australian English for everyone,
  // dates day first and the clock as Brisbane writes it ("Wed 16 Dec", "7am", "8:30am"), dollars and Celsius; a clearway side, an hour
  // into its window on a weekday, reads "Clearway / Until 9am" (city.json words_au.phrases) with its fine and tow line, a metered side
  // "Metered parking" with its price, a no stopping side "No stopping at any time" with its own fine and line (kindFines, noStopAfterpass)
  if ((city.languages || []).includes('en-AU')) {
    const pick = await p.evaluate(async () => {
      const blocks = await PLACE.load(), mid = (bl) => ({ c: String(bl.c), m: PLACE.midpoint(bl.g) });
      // (a clearway on Wednesdays from 5 to 9am: Brisbane's from 7am, Sydney's from 6am, Perth's from 7:30am, "7:30")
      const hourOf = (h) => { const m = /^(\d{1,2}):(\d\d)$/.exec(String(h)); return m ? +m[1] + m[2] / 60 : +h; };
      // (never a loading zone's hours, flag 1024, which read as a loading zone)
      const isCw = (r) => (r[5] & 32) && !(r[5] & 1024) && r[0] === 3 && hourOf(r[1]) >= 5 && hourOf(r[1]) <= 9;
      // (a clearway side: not no stopping or for permit holders at any time, not paid around its clearway; in a city whose every
      // clearway is a metered kerb's, Perth's, one paid around its clearway, read in the clearway's hours)
      const cwSide = (paid) => (bl) => bl.d.some(([, , rules]) => !rules.every((r) => r[5] & 320) && rules.some((r) => r[5] & 128) === paid && rules.some(isCw));
      const pure = blocks.find(cwSide(false)), cw = pure || blocks.find(cwSide(true));
      const paid = blocks.find((bl) => bl.d.some(([, , rules]) => rules.length && rules.every((r) => r[5] & 128)));
      const ns = blocks.find((bl) => bl.d.every(([, , rules]) => rules.length === 7 && rules.every((r) => r[5] & 64)));
      const from = cw && hourOf(cw.d.flatMap(([, , rules]) => rules).find(isCw)[1]);
      const rated = !!paid && paid.d.some(([, , rules]) => rules.some((r) => r[7] && r[7].rate));
      // (a city with no meter at all, Casey's: its Australian words read on its other sides)
      const meters = blocks.some((bl) => bl.d.some(([, , rules]) => rules.some((r) => r[5] & 128)));
      return { cw: cw && mid(cw), cwMix: !pure, from, paid: paid && mid(paid), rated, ns: ns && mid(ns), meters };
    });
    // (a city with no clearway or no stopping side, the Gold Coast's: city.json has no clearway word, words_au.ban, nor a no stopping
    // fine, kindFines.nostop; its Australian words read on its metered side, a Wednesday at 10am. The city's own word for its no
    // parking hours, words_au.ban: Brisbane's "Clearway", Casey's "No stopping")
    const needCw = !!(city.words_au && city.words_au.ban), needNs = !!(city.kindFines && city.kindFines.nostop), ban = needCw ? city.words_au.ban : 'Clearway';
    const picked = (pick.cw || !needCw) && (pick.paid || !pick.meters) && (pick.ns || !needNs) && (pick.cw || pick.paid || pick.ns);
    check(!!picked, `en-AU: ${needCw ? `a ${ban.toLowerCase()} side from ${pick.from || 7}am on Wednesdays, ` : ''}${pick.meters ? 'a metered side' : 'no meters'}${needNs ? ' and a no stopping side' : ''} exist`);
    if (picked) {
      // Wednesday an hour into the clearway in the city (8am into a 7am clearway; the next Wednesday, so no holiday)
      const wed = await p.evaluate((h) => { const t = new Date(); for (let i = 0; i < 14; i++) { const d = new Date(+t + i * 864e5), q = sfParts(d);
        if (new Date(Date.UTC(q.y, q.mo - 1, q.da)).getUTCDay() === 3 && i > 0) return +sfWallToInstant(q.y, q.mo, q.da, Math.floor(h + 1), Math.round(((h + 1) % 1) * 60)); } return null; }, pick.cw ? pick.from : 9);
      const g = await b.newPage();
      await g.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await g.setBypassServiceWorker(true);
      g.on('pageerror', (e) => errors.push('en-AU: ' + e.message));
      const weather = [];
      g.on('request', (r) => { if (/open-meteo\.com/.test(r.url())) weather.push(r.url()); });
      await g.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, wed);
      await g.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await g.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
      const sheet = async (q, pickSide) => {
        await g.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), q);
        await g.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, q.c).catch(() => {});
        // (never a side paid, then clearway: the checks above read it)
        await g.evaluate((c, k, mix) => { const o = segCache.find((x) => String(x.group.cnn) === c && (k === 'cw' && mix ? !!x.side.rows[0].mix : !x.side.rows[0].mix) && (k === 'cw' ? x.side.ns && x.side.rows.some((r) => (r.flags & 32) && !(r.flags & 1024)) : k === 'paid' ? x.side.kind === 'paid' : x.side.kind === 'nostop'));
          if (o) openSheet(o.group, o.side.key); }, q.c, pickSide, !!pick.cwMix);
        await new Promise((r) => setTimeout(r, 600));   // the layer words the card as it renders
        return g.evaluate(() => ({ lang: document.documentElement.lang, item: !!document.getElementById('imLang'), bar: document.getElementById('barDate')?.textContent || '',
          text: document.getElementById('sheetBody').textContent.replace(/\s+/g, ' ').trim(), kicker: document.querySelector('#sheetBody .verdict .kicker')?.textContent || '',
          head: document.querySelector('#sheetBody .verdict .head')?.textContent || '', pcard: document.querySelector('#sheetBody .pcard')?.textContent.replace(/\s+/g, ' ').trim() || '',
          after: document.querySelector('#sheetBody .afterpass')?.textContent.replace(/\s+/g, ' ').trim() || '',
          facts: [...document.querySelectorAll('#sheetBody .facts > div')].map((d) => [...d.children].map((x) => x.textContent).join(' ')) }));
      };
      const cw = pick.cw && await sheet(pick.cw, 'cw');
      if (cw) {
        // (its line, then where its hours come from where the city says so: city.json srcAfterpass, Sydney's 2018 data)
        check(cw.kicker === ban && /^Until \d{1,2}(:\d\d)?(am|pm)$/.test(cw.head) && cw.facts.some((f) => f === `Fine ${city.fine}`) && cw.after.startsWith(pick.cwMix ? city.mixedAfterpass : city.words.afterpass)
          && (!city.srcAfterpass || Object.values(city.srcAfterpass).some((t) => cw.after.includes(t))),
          `en-AU: a ${ban.toLowerCase()} side in its window reads "${ban} / Until …", its fine and line (${cw.kicker} ${cw.head} · ${cw.facts.join(' · ')})`);
      }
      const paid = pick.paid && await sheet(pick.paid, 'paid');
      const nsSheet = pick.ns && await sheet(pick.ns, 'ns');
      const first = cw || paid || nsSheet;
      check(first.lang === 'en-AU' && !first.item, `en-AU: the page says en-AU, with no language switch (${first.lang})`);
      check(!/\d ?(AM|PM)\b|\b\d{1,2}\/\d{1,2}\b|\d\.\d\d(am|pm)/.test(first.text + ' ' + first.bar) && /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(first.bar)
        && !/\bcurb|\bcolor|\bneighborhood|\bticket\b|\bPCN\b|bank holiday|[Nn]o parking/.test(first.text), `en-AU: Australian words, dates day first, the clock as "7am" (${first.bar})`);
      // (its price where its data has one, or a span, the Gold Coast's "$4.20 to $6.40": Sydney's carries its longest stay only; a price
      // with no longest stay runs straight into the card's hours, Darwin's Zone C: "$2.00 an hourMon to Fri, …")
      if (paid) check(/^(Metered parking|Free until)$/.test(paid.kicker) && (pick.rated ? /^\$\d+\.\d\d( to \$\d+\.\d\d)? an hour( · \d+ (hours?|min) max|$| ·|(?=[A-Z]))/ : /^\d+(½)? (hours?|min) max/).test(paid.pcard) && paid.after.startsWith(city.paidAfterpass),
        `en-AU: a metered side reads "Metered parking" and its price or its longest stay (${paid.kicker} · ${paid.pcard})`);
      if (nsSheet) {
        const ns = nsSheet;
        check(/No stopping/i.test(ns.kicker) && ns.facts.some((f) => f === `Fine ${city.kindFines.nostop}`) && ns.after.startsWith(city.noStopAfterpass),
          `en-AU: a no stopping side reads "No stopping", its own fine and line (${ns.kicker} ${ns.head} · ${ns.facts.join(' · ')})`);
      }
      check(weather.length > 0 && weather.every((u) => !/fahrenheit/.test(u)), `en-AU: the weather in Celsius (${weather.length} reads)`);
      await g.close();
    }
  }

  // QLDTraffic's event notices on a street's card (city.json suspensions.script 'qld-events': Brisbane, the Gold Coast;
  // lib/qld-events.js reads /api/qld-events, which a local server doesn't have: a fixture answers it): an event along one street,
  // on now, shows the amber line in Australian English, its details in the event's own words (never Brisbane's "Clearway" for
  // its "No parking"), the credit TMR asks for and the sign line; a street a kilometre and more away shows none; one read for both
  if (city.suspensions && city.suspensions.script === 'qld-events') {
    const g = await b.newPage();
    await g.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await g.setBypassServiceWorker(true);
    g.on('pageerror', (e) => errors.push('qld-events: ' + e.message));
    await g.evaluateOnNewDocument(() => { try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    let along = null;
    const asked = [];
    await g.setRequestInterception(true);
    g.on('request', (r) => {
      if (!/\/api\/qld-events\?/.test(r.url())) return r.continue();
      asked.push(r.url());
      const iso = (t) => new Date(t).toISOString(), now = Date.now();
      r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ city: ID, at: iso(now), events: along ? [{
        id: 900001, kind: 'event', type: 'Special event', impact: 'Lane or lanes reduced', title: 'At the stadium 15 minute parking restrictions apply on match day',
        advice: 'Allow extra travel time', info: 'No parking on the event route.', alert: '', road: along.s, place: '', start: iso(now - 36e5), end: iso(now + 5 * 36e5),
        days: [], times: [], updated: iso(now - 2 * 36e5), link: '', g: [along.line], restrictions: true }] : [] }) });
    });
    await g.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await g.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    // a street with a rule, the event's road 8 m north of its line; another 1.5 km or more from it
    const q = await g.evaluate(async () => {
      const blocks = await PLACE.load(), bl = blocks.find((x) => x.g.length >= 2 && PLACE.rowsOf(x).some((r) => nextSweep(r))) || blocks[0], m = PLACE.midpoint(bl.g);
      const k = Math.cos(m[1] * Math.PI / 180), far = blocks.find((x) => { const n = PLACE.midpoint(x.g); return Math.hypot((n[0] - m[0]) * k, n[1] - m[1]) * 111320 > 1500; });
      return { c: String(bl.c), s: bl.s, m, line: bl.g.map(([lo, la]) => [lo, la + 8 / 111250]), far: far && { c: String(far.c), m: PLACE.midpoint(far.g) } };
    });
    along = q;
    const open = async (x, wait) => {
      await g.evaluate((y) => map.setView([y.m[1], y.m[0]], 17, { animate: false }), x);
      await g.waitForFunction((c) => !ovMode && segCache.some((y) => String(y.group.cnn) === c), { timeout: 30000, polling: 250 }, x.c).catch(() => {});
      await g.evaluate((c) => { const o = segCache.find((y) => String(y.group.cnn) === c); if (o) openSheet(o.group, o.side.key); }, x.c);
      if (wait) await g.waitForFunction(() => document.querySelector('#towSlot .tow'), { timeout: 20000, polling: 250 }).catch(() => {});
      await new Promise((r) => setTimeout(r, wait ? 300 : 1500));
    };
    await open(q, true);
    await g.evaluate(() => document.getElementById('towBtn')?.click());
    await new Promise((r) => setTimeout(r, 600));
    const v = await g.evaluate(() => ({ line: document.querySelector('#towSlot .towx')?.textContent.replace(/\s+/g, ' ').trim() || '',
      amber: !!document.querySelector('#towSlot .tow.hrs .twarn'), open: !document.getElementById('towDet')?.hidden,
      det: document.getElementById('towDet')?.textContent.replace(/\s+/g, ' ').trim() || '' }));
    check(/^Special event · now until ([A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, )?(\d{1,2}(:\d\d)?(am|pm)|noon|midnight) · parking restrictions$/.test(v.line) && v.amber,
      `qld-events: an event along the street shows the amber line in Australian English (${v.line})`);
    check(v.open && v.det.includes('No parking on the event route.') && !/Clearway on the event route/i.test(v.det) && v.det.includes('Allow extra travel time')
      && v.det.includes('QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)')
      && /The posted sign wins\. Check it before you leave the\s?car\./.test(v.det),
      `qld-events: its details, the event's words as written, the credit and the sign line (${v.det.slice(0, 90)})`);
    check(!!q.far, 'qld-events: a street far from the event exists');
    if (q.far) {
      await open(q.far, false);
      const none = await g.evaluate(() => !document.querySelector('#towSlot .tow'));
      check(none, 'qld-events: a street 1.5 km and more from the event shows no line');
    }
    check(asked.length === 1 && asked.every((u) => u.endsWith(`/api/qld-events?city=${ID}`)), `qld-events: one read of the map's events (${asked.length}: ${asked[0] || 'none'})`);
    await g.close();
  }

  // a city that offers Swedish (Stockholm): the ⓘ menu switches language; in Swedish a night side and a day side read Swedish, a
  // night by its night ("natten mot ons"), the 24 hour clock, and a saved alert carries the language its pushes are worded in.
  // A city whose rules are all on listed dates (Malmö's day of the month) has its day side read; one with its own word for the
  // rule (city.json words_sv.terms: Malmö's miljöparkering) reads that word, never Stockholm's servicetid
  if (langs.includes('sv')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('sv: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'sv'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    const sheets = [];
    let nights = 0;
    for (const night of [true, false]) {
      const q = await f.evaluate(async (n) => { const bl = await PLACE.load(); const x = bl.find((y) => y.d.some((d) => d[2].some((r) => r[0] >= 0 && !r[4] && (n ? r[1] === 0 : r[1] >= 8))))
        || (!n && bl.find((y) => y.d.some((d) => d[2].some((r) => r[0] === -1 && r[1] >= 8))));
        if (!x) return null; const m = PLACE.midpoint(x.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(x.c); }, night);
      if (!q) continue;
      if (night) nights++;
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c && x.side.ns), { timeout: 30000, polling: 250 }, q).catch(() => {});
      sheets.push(await f.evaluate(async (c) => { const o = segCache.find((x) => String(x.group.cnn) === c && x.side.ns); if (!o) return '';
        openSheet(o.group, o.side.key); await new Promise((r) => setTimeout(r, 500));
        const s = alertSpotFor(o.group, o.side, o.side.ns, o.side.row);
        return document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim() + ` [lang=${s && s.lang}]`; }, q));
    }
    const sv = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' ') }));
    const all = sheets.join(' ¦ ') + ' ' + sv.menu, terms = (city.words_sv && city.words_sv.terms) || null, term = (terms && terms.servicetid) || 'servicetid';
    check(sv.lang === 'sv' && sv.item === 'English' && sheets.length === nights + 1 && (!nights || /natten mot (mån|tis|ons|tors|fre)/i.test(sheets[0]))
      && new RegExp(`Parkera till|${term}`, 'i').test(all) && (!terms || (new RegExp(term, 'i').test(all) && !/servicetid/i.test(all)))
      && /Sök en gata/.test(sv.search) && sheets.every((t) => /\[lang=sv\]$/.test(t))
      && !/\b(Park until|No sweeping until|every week|Other side|Sweep alerts|Calendar|Sweeps|tonight|tomorrow|AM|PM)\b|\bin \d+ (days|hr)\b/.test(all),
      `in Swedish the page reads Swedish (${sheets.map((t) => t.slice(0, 70)).join(' ¦ ')})`);
    await f.close();
  }

  // a city that offers Dutch (city.json languages 'nl', or 'nl-BE' for a Flemish one: Amsterdam, Den Haag, Gent; lib/i18n-nl.js): the ⓘ
  // menu switches language, and in Dutch a paid, a loading or permit and a never side read Dutch, with the European checks of
  // docs/multi-city/europe.md: dates day first ("di 15 dec"), the 24 hour clock ("9:00–19:00"), euros as Dutch writes them ("€ 6,98
  // per uur" on the paid card), Celsius; Belgium's words on a Flemish page ("betalend parkeren", "alleen bewoners"); a permit side's
  // alert keeping its flag (256); and a city with its City's temporary bans (city.json suspensions: Gent) shows one on the street's
  // card, from a fixture standing in for the live data
  // a city that offers Italian (Florence): the same, in Italian: a night by its night ("notte tra gio e ven"), the 24 hour clock,
  // "Cerca una strada", and a saved alert carries the language its pushes are worded in
  if (langs.includes('it')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('it: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'it'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    const sheets = [];
    for (const night of [true, false]) {
      const q = await f.evaluate(async (n) => { const bl = await PLACE.load(); const x = bl.find((y) => y.d.some((d) => d[2].some((r) => r[0] >= 0 && !r[4] && (n ? r[1] === 0 : r[1] >= 8))));
        if (!x) return null; const m = PLACE.midpoint(x.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(x.c); }, night);
      if (!q) continue;
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c && x.side.ns), { timeout: 30000, polling: 250 }, q).catch(() => {});
      sheets.push(await f.evaluate(async (c) => { const o = segCache.find((x) => String(x.group.cnn) === c && x.side.ns); if (!o) return '';
        openSheet(o.group, o.side.key); await new Promise((r) => setTimeout(r, 500));
        const s = alertSpotFor(o.group, o.side, o.side.ns, o.side.row);
        return document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim() + ` [lang=${s && s.lang}]`; }, q));
    }
    const it = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' ') }));
    const all = sheets.join(' ¦ ') + ' ' + it.menu;
    check(it.lang === 'it' && it.item === 'English' && sheets.length === 2 && /notte tra (lun|mar|mer|gio|ven|sab|dom) e (lun|mar|mer|gio|ven|sab|dom)/i.test(sheets[0]) && /Parcheggia fino a|Pulizia/i.test(all)
      && /Cerca una strada/.test(it.search) && sheets.every((t) => /\[lang=it\]$/.test(t))
      && !/\b(Park until|No sweeping until|every week|Other side|Sweep alerts|Calendar|Sweeps|tonight|tomorrow|then|AM|PM|1st|2nd|3rd|4th|5th)\b|\bin \d+ (days|hr)\b/.test(all),
      `in Italian the page reads Italian (${sheets.map((t) => t.slice(0, 70)).join(' ¦ ')})`);
    await f.close();
  }

  // a city whose time limited sides say the stay (city.json limit: Copenhagen's 3 hour zones, Brussels's blue zones): in each of its
  // languages a side opens with "Free for 3 hours" over the stay's end while the limit holds ("Free until" outside its hours), its card
  // says the disc and the limit, and it is drawn in the cerulean (the parking timer's chip: time-limit.test.mjs)
  if (city.limit) {
    const LIMIT_WORDS = {
      en: [/^(Free for \d+ (hours?|min) Until \w|Free until \w+ \d)/i, /^(Parking disc · )?\d+ (hours?|min) max$/],
      da: [/^(Gratis i \d+ (timer|time|min\.) Til |Gratis til )/i, /^P-skive · maks\. \d+ (timer|time|min\.)$/],
      fr: [/^(Gratuit pendant \d+ heures Jusqu’à |Gratuit jusqu’à )/i, /^Disque de stationnement · \d+ h maximum$/],
      nl: [/^(\d+ uur gratis Tot |Gratis tot )/i, /^Parkeerschijf · max\. \d+ uur$/],
    };
    for (const lang of [...new Set(['en', ...langs.map((l) => l.slice(0, 2))])].filter((l) => LIMIT_WORDS[l])) {
      const f = await b.newPage();
      await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      f.on('pageerror', (e) => errors.push(`limit ${lang}: ${e.message}`));
      await f.evaluateOnNewDocument((l) => { try { localStorage.setItem('curbLang', l); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} }, lang);
      await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
      const at = await f.evaluate(async () => { for (const bl of await PLACE.load()) if (PLACE.rowsOf(bl).some((r) => r.kind === 'disc')) return { c: String(bl.c), m: PLACE.midpoint(bl.g) }; return null; });
      if (!at) { check(false, `a time limited side to open (${lang})`); await f.close(); continue; }
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      const v = await f.evaluate(async (c) => {
        const o = segCache.find((y) => String(y.group.cnn) === c && y.side.kind === 'disc'); if (!o) return null;
        openSheet(o.group, o.side.key);
        await new Promise((r) => setTimeout(r, 600));   // the layer translates as the sheet renders
        const el = (sel) => document.querySelector(sel)?.innerText.replace(/[\s\u00a0\u202f]+/g, ' ').replace(/\u2060/g, '').trim() || '';
        const pn = paidNext(o.side.rows[0]), on = !!pn && Date.now() >= +pn.start && Date.now() < +pn.end;
        return { verdict: el('#sheetBody .verdict'), price: el('#sheetBody .pcard .pprice'), on, color: o.side.color, disc: o.side.rows[0].kindRules.some((k) => k.paid && k.paid.disc) };
      }, at.c);
      const [verdict, price] = LIMIT_WORDS[lang];
      // (the disc on the card where its entry has one, never where it hasn't: Sydney's time limits)
      check(!!v && verdict.test(v.verdict) && price.test(v.price) && (lang !== 'en' || /^Parking disc/.test(v.price) === v.disc) && (!v.on || /^(Free for|Gratis i|Gratuit pendant|\d+ uur gratis)/i.test(v.verdict)),
        `a time limited side in ${lang}: the stay while the limit holds, the disc and the limit on its card (${v && [v.verdict, v.price].join(' · ')})`);
      check(!!v && /#0b8fcf/i.test(v.color), `a time limited side in ${lang} is drawn in the cerulean, #0B8FCF (${v && v.color})`);
      await f.close();
    }
  }

  // a city that offers Danish (Copenhagen): a paid side's card in kroner ("6–45 kr. i timen", "Alle dage, hele døgnet", the zone and its
  // residents' licence), a side with no parking hours on the 24 hour clock ("Parkér til" / "ons. kl. 7") whose saved alert carries
  // the language its pushes are worded in, a never side, dates day first, and the menu in Danish
  if (langs.includes('da')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('da: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'da'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    const spots = [];
    for (const want of ['paid', 'ban', 'never']) {
      const at = await f.evaluate(async (want) => { for (const bl of await PLACE.load()) for (const [lr, , rules] of bl.d) {
        const never = rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 1) && (r[5] & 32));
        const paid = rules.length && rules.every((r) => r[5] & 128) && rules.some((r) => r[7]), ban = !never && rules.some((r) => r[5] & 32);
        if (want === 'paid' ? paid : want === 'ban' ? ban : never) return { c: String(bl.c), lr, m: PLACE.midpoint(bl.g) }; } return null; }, want);
      if (!at) continue;
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      const v = await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.rows.some((r) => r.cnnrightleft === x.lr)); if (!o) return null;
        openSheet(o.group, o.side.key); const sp = o.side.ns ? alertSpotFor(o.group, o.side, o.side.ns, o.side.row) : null;
        return { lang: sp ? sp.lang : null }; }, at);
      await new Promise((r) => setTimeout(r, 500));
      spots.push({ want, ...v, ...(await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
        card: document.querySelector('#sheetBody .pcard')?.innerText.replace(/\s+/g, ' ').trim() || '',
        verdict: document.querySelector('#sheetBody .verdict')?.innerText.replace(/\s+/g, ' ').trim() || '' }))) });
    }
    const da = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' '),
      bar: document.getElementById('barDate')?.textContent || '' }));
    const all = spots.map((x) => x.text).join(' ¦ ') + ' ' + da.menu, paid = spots.find((x) => x.want === 'paid'), ban = spots.find((x) => x.want === 'ban');
    check(da.lang === 'da' && da.item === 'English' && da.search === 'Søg efter en gade…' && spots.length === 3
      && !/\b(Park until|Paid parking|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar|any time|Schedule|now|until|tomorrow|tonight|today|posted sign|final word|no account|Odd side|Even side)\b/.test(all),
      `in Danish the page reads Danish (${spots.map((x) => x.text.slice(0, 50)).join(' ¦ ')})`);
    check(!/\d(:\d{2})? ?(AM|PM)\b|\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/.test(all + ' ' + da.bar) && /\b(man|tirs|ons|tors|fre|lør|søn)\. \d{1,2}\. (jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec)/.test(da.bar),
      `in Danish: dates day first and the 24 hour clock (${da.bar})`);
    if (paid) check(/^\d+[–\u2060]+\d+\s?kr\. i timen/.test(paid.card.replace(/\u2060/g, '')) && /Alle dage, hele døgnet/.test(paid.card) && /zone/.test(paid.card) && /^BETALINGSPARKERING HELE DØGNET/i.test(paid.verdict),
      `in Danish: the paid card in kroner, every hour of every day, the zone (${paid.verdict} ¦ ${paid.card.slice(0, 90)})`);
    if (ban) check(/Parkér til|Parkering forbudt/i.test(ban.verdict) && /\bkl\. \d/i.test(ban.text) && ban.lang === 'da',
      `in Danish: a side with no parking hours, its alert saved in Danish (${ban.verdict}; lang ${ban.lang})`);
    await f.close();
  }

  // a city that offers Czech (Prague): a paid side's card in koruny ("60 Kč za hodinu", the longest stay, the zone), a block cleaning
  // side in Czech (TSK's dates; while none is posted, "Řiďte se značením"), a saved alert carrying the language its pushes are worded
  // in where a cleaning date is coming, dates day first, the 24 hour clock, and the menu in Czech
  if (langs.includes('cs')) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('cs: ' + e.message));
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'cs'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    const spots = [];
    for (const want of ['paid', 'clean']) {
      const at = await f.evaluate(async (want) => { for (const bl of await PLACE.load()) for (const [lr, , rules] of bl.d) {
        const paid = rules.length && rules.every((r) => r[5] & 128) && rules.some((r) => r[7]), clean = rules.length && rules.every((r) => r[0] === -1);
        if (want === 'paid' ? paid : clean) return { c: String(bl.c), lr, m: PLACE.midpoint(bl.g) }; } return null; }, want);
      if (!at) continue;
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      const v = await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.rows.some((r) => r.cnnrightleft === x.lr)); if (!o) return null;
        openSheet(o.group, o.side.key); const sp = o.side.ns ? alertSpotFor(o.group, o.side, o.side.ns, o.side.row) : null;
        return { lang: sp ? sp.lang : null, armed: !!sp }; }, at);
      await new Promise((r) => setTimeout(r, 500));
      spots.push({ want, ...v, ...(await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
        card: document.querySelector('#sheetBody .pcard')?.innerText.replace(/\s+/g, ' ').trim() || '',
        verdict: document.querySelector('#sheetBody .verdict')?.innerText.replace(/\s+/g, ' ').trim() || '' }))) });
    }
    const cs = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' '),
      bar: document.getElementById('barDate')?.textContent || '' }));
    const all = spots.map((x) => x.text).join(' ¦ ') + ' ' + cs.menu, paid = spots.find((x) => x.want === 'paid'), clean = spots.find((x) => x.want === 'clean');
    check(cs.lang === 'cs' && cs.item === 'English' && /ulic/i.test(cs.search) && spots.length === 2
      && !/\b(Park until|Paid parking|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar|any time|Schedule|now|until|tomorrow|tonight|today|posted sign|Posted sign|final word|no account|Odd side|Even side|NO MORE DATES)\b/.test(all),
      `in Czech the page reads Czech (${spots.map((x) => x.text.slice(0, 50)).join(' ¦ ')})`);
    check(!/\d(:\d{2})? ?(AM|PM)\b|\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/.test(all + ' ' + cs.bar) && /\b(po|út|st|čt|pá|so|ne) \d{1,2}\.\s?(\d{1,2}\.|[a-zěščřžýáíéůú]+)/i.test(cs.bar),
      `in Czech: dates day first and the 24 hour clock (${cs.bar})`);
    if (paid) check(/\d+\s?Kč za hodinu/.test(paid.card) && /zóna/i.test(paid.card) && /^(PLACENÉ STÁNÍ|ZDARMA DO)/i.test(paid.verdict),
      `in Czech: the paid card in koruny, with its zone (${paid.verdict} ¦ ${paid.card.slice(0, 90)})`);
    if (clean) check(/Řiďte se značením|Bez čištění|Parkujte do|Probíhá čištění|Zákaz zastavení/i.test(clean.verdict) && (!clean.armed || clean.lang === 'cs'),
      `in Czech: a block cleaning side, its alert saved in Czech where a date is coming (${clean.verdict}; lang ${clean.lang})`);
    await f.close();
  }

  if (langs.some((l) => /^nl\b/.test(l))) {
    const be = langs.includes('nl-BE');
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('nl: ' + e.message));
    const weather = [];
    f.on('request', (r) => { if (/open-meteo\.com/.test(r.url())) weather.push(r.url()); });
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'nl'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    // a ban on the paid side's street, on now (lib/gent-bans.js reads the City's records near the street): answered by a fixture
    let banOn = null;
    if (city.suspensions) {
      await f.setRequestInterception(true);
      f.on('request', (r) => {
        if (!r.url().includes(`/datasets/${city.suspensions.dataset}/records`) || !banOn) return r.continue();
        const d = (t) => { const x = new Date(t); return `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}/${x.getUTCFullYear()}`; };
        const [lo, la] = banOn.pt, box = [[lo - 0.00004, la - 0.00002], [lo + 0.00004, la - 0.00002], [lo + 0.00004, la + 0.00002], [lo - 0.00004, la + 0.00002], [lo - 0.00004, la - 0.00002]];
        r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ total_count: 1, results: [{
          dossierid: 900001, status: 'Vergund', sdatum: d(Date.now() - 864e5), startuur: '07:00', edatum: d(Date.now() + 2 * 864e5), einduur: '17:00', type: 'werfwagen',
          geometry: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [box] }, properties: {} } }] }) });
      });
    }
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    // a paid side with a priced rule, and a point 5 m off its line on its side (the fixture's ban), at street zoom
    const q = await f.evaluate(async () => {
      for (const bl of await PLACE.load()) for (const [lr, , rules] of bl.d) if (rules.length && rules.every((r) => r[5] & 128) && rules.some((r) => r[7])) {
        const m = PLACE.midpoint(bl.g), i = Math.max(1, Math.min(bl.g.length - 1, Math.floor(bl.g.length / 2))), a = bl.g[i - 1], z = bl.g[i], k = Math.cos(m[1] * Math.PI / 180);
        const dx = (z[0] - a[0]) * k, dy = z[1] - a[1], n = Math.hypot(dx, dy) || 1, s = lr === 'L' ? 1 : -1;
        return { c: String(bl.c), lr, m, pt: [m[0] + (s * -dy / n) * 5 / 111320 / k, m[1] + (s * dx / n) * 5 / 111320] };
      }
      return null;
    });
    banOn = q;
    const sheets = [];
    if (q) {
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), q);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, q.c).catch(() => {});
      await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.kind === 'paid') || segCache.find((y) => y.side.kind === 'paid'); if (o) openSheet(o.group, o.side.key); }, q);
      if (city.suspensions) await f.waitForFunction(() => document.querySelector('#towSlot .tow'), { timeout: 20000, polling: 250 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 500));
      sheets.push(await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(), card: document.querySelector('#sheetBody .pcard')?.innerText.replace(/\s+/g, ' ').trim() || '',
        tow: document.getElementById('towSlot')?.textContent.replace(/\s+/g, ' ').trim() || '' })));
    }
    // a side with no parking or permit hours, a never side, and one for permit holders at every hour (Gent's residents' streets)
    const spots = [];
    for (const want of ['ban', 'never', 'always']) {
      const at = await f.evaluate(async (want) => { for (const bl of await PLACE.load()) for (const [lr, , rules] of bl.d) {
        const never = rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 1)), ban = !never && rules.some((r) => r[5] & 32);
        const always = never && rules.every((r) => r[5] & 256);
        if (want === 'ban' ? ban : want === 'always' ? always : never && !always) return { c: String(bl.c), lr, m: PLACE.midpoint(bl.g) }; } return null; }, want);
      if (!at) continue;
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      const v = await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.rows.some((r) => r.cnnrightleft === x.lr)); if (!o) return null;
        openSheet(o.group, o.side.key); const sp = o.side.ns ? alertSpotFor(o.group, o.side, o.side.ns, o.side.row) : null;
        return { flags: sp ? (sp.rules || []).map((r) => r.flags || 0) : [] }; }, at);
      await new Promise((r) => setTimeout(r, 500));
      spots.push({ want, ...v, ...(await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
        verdict: document.querySelector('#sheetBody .verdict')?.innerText.replace(/\s+/g, ' ').trim() || '' }))) });
    }
    const nl = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' '),
      bar: document.getElementById('barDate')?.textContent || '' }));
    const all = [...sheets.map((x) => x.text), ...spots.map((x) => x.text)].join(' ¦ ') + ' ' + nl.menu;
    check(nl.lang === (be ? 'nl-BE' : 'nl') && nl.item === 'English' && nl.search === 'Zoek een straat…'
      && !/\b(Park until|Paid parking|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar|Permit holders|any time|Schedule|now|until|tomorrow|tonight|today|posted sign|final word|no account)\b/.test(all),
      `in Dutch the page reads Dutch (${[...sheets.map((x) => x.text), ...spots.map((x) => x.text)].map((t) => t.slice(0, 50)).join(' ¦ ')})`);
    check(!/\d(:\d{2})? ?(AM|PM)\b|\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/.test(all + ' ' + nl.bar) && /\b\d{1,2}:\d{2}\b/.test(all)
      && /\b(ma|di|wo|do|vr|za|zo) \d{1,2} (jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)\b/.test(nl.bar),
      `in Dutch: dates day first and the 24 hour clock (${nl.bar})`);
    if (sheets.length) check(/^€\s\d+,\d{2}( tot €\s\d+,\d{2})? per uur/.test(sheets[0].card) && (be ? /Betalend parkeren|Gratis tot/i.test(sheets[0].text) : /Betaald parkeren|Gratis tot/i.test(sheets[0].text)),
      `in Dutch: the paid card's price as Dutch writes euros (${sheets[0].card})`);
    const permit = spots.find((x) => x.want === 'ban' && x.flags.some((fl) => fl & 256));
    if (permit) check(new RegExp(be ? 'alleen bewoners|Alleen bewoners' : 'alleen vergunninghouders|Alleen vergunninghouders').test(permit.text), `in Dutch: a permit side says ${be ? '"alleen bewoners"' : '"alleen vergunninghouders"'} and its alert keeps the flag (flags ${permit.flags})`);
    const always = spots.find((x) => x.want === 'always');
    if (always) check(new RegExp(`^alleen ${be ? 'bewoners' : 'vergunninghouders'} altijd$`, 'i').test(always.verdict),
      `in Dutch: a side for permit holders at every hour reads as theirs at every hour, not as no parking (${always.verdict})`);
    if (city.suspensions && sheets.length) check(/^Tijdelijk parkeerverbod · nu tot (ma|di|wo|do|vr|za|zo) \d{1,2} \w{3} · 7:00–17:00/.test(sheets[0].tow) && /Bron: Stad Gent/.test(sheets[0].tow) && /Het bord op straat gaat voor/.test(sheets[0].tow),
      `in Dutch: a temporary parking ban on the street shows on its card, with its details and source (${sheets[0].tow.slice(0, 80)})`);
    check(weather.length > 0 && weather.every((u) => !/fahrenheit/.test(u)), `in Dutch: the weather in Celsius (${weather.length} reads)`);
    await f.close();
  }

  // a city that offers German (city.json languages 'de-CH': Basel; lib/i18n-de.js): the ⓘ menu switches language; in German a paid and a
  // Blue Zone side read German, in Switzerland's words ("Gebührenpflichtig", "Blaue Zone", "Parkscheibe", "Busse", ss for ß), with the
  // European checks of docs/multi-city/europe.md: dates day first ("Mi 16. Dez."), the 24 hour clock ("8–19 Uhr"), francs as the Canton
  // writes them ("CHF 3.00 pro Stunde" on the paid card), Celsius; and the parking timer's save carries lang 'de', so its push is German.
  // In Austria's words (city.json languages 'de-AT': Vienna): "Kurzparkzone" for a paid side, its card in euros as the HANDYPARKEN app's
  // tariff writes them ("€ 3,40 pro Stunde"), its Parkpickerl line, the fine named "Organstrafverfügung", "Jänner", ß, a loading zone's
  // "Ladezone", and "Sie" (never "du")
  if (langs.some((l) => /^de\b/.test(l))) {
    const swiss = langs.includes('de-CH'), austrian = langs.includes('de-AT');
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('de: ' + e.message));
    const weather = [];
    f.on('request', (r) => { if (/open-meteo\.com/.test(r.url())) weather.push(r.url()); });
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'de'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    const sheets = [];
    // (a loading zone, Vienna's: a side whose rules are a loading zone's windows alone, flag 1024, no kind of its own)
    for (const kind of ['paid', 'disc', ...(austrian ? ['loading'] : [])]) {
      const at = await f.evaluate(async (k) => { const is = k === 'loading' ? (r) => !r.kind && (r.flags & 1024) && !(r.flags & 128) && r.fromhour !== '0' : (r) => r.kind === k;
        for (const bl of await PLACE.load()) { const rs = PLACE.rowsOf(bl); const side = rs.find(is); if (side && rs.filter((r) => r.cnnrightleft === side.cnnrightleft).every((r) => k !== 'loading' || is(r))) return { c: String(bl.c), m: PLACE.midpoint(bl.g), lr: side.cnnrightleft }; } return null; }, kind);
      if (!at) { console.log(`skip the German ${kind} side: the city has none`); continue; }
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && (x.k === 'loading' ? y.side.key && y.side.rows && y.side.rows[0] && y.side.rows[0].cnnrightleft === x.lr : y.side.kind === x.k)); if (o) openSheet(o.group, o.side.key); }, { ...at, k: kind });
      await new Promise((r) => setTimeout(r, 600));
      sheets.push({ kind, ...(await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
        verdict: document.querySelector('#sheetBody .verdict')?.innerText.replace(/\s+/g, ' ').trim() || '',
        card: document.querySelector('#sheetBody .pcard')?.innerText.replace(/\s+/g, ' ').trim() || '' }))) });
    }
    // the parking timer from a sheet, its send stubbed: what it saves
    const saved = await f.evaluate(async () => { let spot = null; window.timerSend = async (x) => { spot = x; return 'ok'; };
      const o = segCache.find((x) => x.side.kind) || segCache[0]; if (o) await setTimer({ ...o.side, cnn: o.group.cnn, corridor: o.group.corridor, limits: o.group.limits }, Date.now() + 36e5, { mins: 60 });
      return spot ? spot.lang || '' : null; });
    const de = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' '),
      legend: document.querySelector('.legend2')?.innerText.replace(/\s+/g, ' ') || '', bar: document.getElementById('barDate')?.textContent || '' }));
    const all = sheets.map((x) => x.text).join(' ¦ ') + ' ' + de.menu;
    check(de.lang === (swiss ? 'de-CH' : austrian ? 'de-AT' : 'de') && de.item === 'English' && de.search === (swiss ? 'Strasse suchen…' : 'Straße suchen…')
      && !/\b(Park until|Paid parking|Parking disc|Blue Zone|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar|Permit holders|any time|Schedule|now|until|tomorrow|tonight|today|posted sign|final word|no account)\b/.test(all),
      `in German the page reads German (${sheets.map((x) => x.text.slice(0, 60)).join(' ¦ ')})`);
    check(!/\d(:\d{2})? ?(AM|PM)\b|\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/.test(all + ' ' + de.bar) && /\b\d{1,2}\u2060?–\u2060?\d{1,2}\s?Uhr\b/.test(all)
      && /\b(Mo|Di|Mi|Do|Fr|Sa|So) \d{1,2}\. (Jän\.|Jan\.|Feb\.|März|Apr\.|Mai|Juni|Juli|Aug\.|Sept\.|Okt\.|Nov\.|Dez\.)/.test(de.bar) && !(austrian && /\bJan(uar|\.)/.test(de.bar)),
      `in German: dates day first and the 24 hour clock (${de.bar})`);
    if (swiss) check(!/ß/.test(all + ' ' + de.legend), 'in German: Switzerland writes ss, never ß');
    const paid = sheets.find((x) => x.kind === 'paid'), disc = sheets.find((x) => x.kind === 'disc');
    if (paid && !austrian) check(/^CHF \d+\.\d{2}( bis CHF \d+\.\d{2})? pro Stunde/.test(paid.card) && /^(Gebührenpflichtig Bis \d|Gratis bis)/i.test(paid.verdict),
      `in German: a paid side and its card's price in francs (${paid.verdict} · ${paid.card})`);
    if (paid && austrian) check(/^€ \d+,\d{2} pro Stunde · max\. \d+(,5)? Std\./.test(paid.card) && /^(Kurzparkzone Bis \d|Gratis bis)/i.test(paid.verdict)
      && /Parkpickerl|Geschäftsstraße|Kurzparkzone/.test(paid.card) && /Organstrafverfügung/.test(paid.text) && /Kurzparkzone/.test(de.legend),
      `in Austria's German: a paid side is the Kurzparkzone, its card in euros with its Parkpickerl line, the fine an Organstrafverfügung (${paid.verdict} · ${paid.card})`);
    const DU = /(?<![\p{L}])(du|Du|dich|dir|[Dd]ein(?:e[nmrs]?)?)(?![\p{L}])/u;
    if (austrian) check(!DU.test(all + ' ' + de.legend + ' ' + de.bar),
      `in Austria's German: the page says "Sie", as the City's pages and apps do, never "du" (${(new RegExp(`[^.]*${DU.source}[^.]*`, 'u').exec(all) || [''])[0].slice(0, 80)})`);
    const load = sheets.find((x) => x.kind === 'loading');
    if (austrian && load) check(/Ladezone/.test(load.verdict + ' ' + load.text) && !/Loading zone/i.test(load.text),
      `in Austria's German: a loading zone says "Ladezone" (${load.verdict} · ${load.text.slice(0, 120)})`);
    if (disc) check(/^(Parkscheibe Bis \d|Gratis bis)/i.test(disc.verdict) && /max\. 1 Std\./.test(disc.card) && /Blaue Zone/.test(disc.card + ' ' + de.legend),
      `in German: a Blue Zone side, its disc and its hour (${disc.verdict} · ${disc.card})`);
    check(saved === 'de', `in German: the parking timer saves the page's language, so its push is German (${JSON.stringify(saved)})`);
    check(weather.length > 0 && weather.every((u) => !/fahrenheit/.test(u)), `in German: the weather in Celsius (${weather.length} reads)`);
    await f.close();
  }

  // a city in French, Dutch and English (Brussels: city.json languages ['fr-BE', 'nl-BE', 'en']): the browser's first language picks the
  // page's (Dutch for nl-BE, English for en-US, else French), the menu offers the other two, and a save (here the parking timer's,
  // its send stubbed) carries the page's language, so its pushes are worded in it
  if (langs.some((l) => /^fr\b/.test(l)) && langs.some((l) => /^nl\b/.test(l))) {
    for (const [nav, want] of [['nl-BE', 'nl'], ['en-US', 'en'], ['de-DE', 'fr']]) {
      const f = await b.newPage();
      await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      f.on('pageerror', (e) => errors.push(`${want}: ${e.message}`));
      await f.evaluateOnNewDocument((n) => { Object.defineProperty(navigator, 'language', { get: () => n }); try { localStorage.removeItem('curbLang'); localStorage.setItem('curbOnboarded', '1'); } catch (_) {} }, nav);   // no choice kept from the checks above
      await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined' && segCache.length > 0, { timeout: 30000, polling: 250 }).catch(() => {});
      const v = await f.evaluate(async () => {
        const shown = ['imLangFr', 'imLangNl', 'imLang'].filter((id) => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none'; });
        let spot = null; window.timerSend = async (x) => { spot = x; return 'ok'; };
        const o = segCache.find((x) => x.side.kind === 'paid') || segCache[0];
        if (o) await setTimer({ ...o.side, cnn: o.group.cnn, corridor: o.group.corridor, limits: o.group.limits }, Date.now() + 36e5, { mins: 60 });
        return { lang: window.CURB_LANG, html: document.documentElement.lang, shown, saved: spot ? spot.lang || '' : null };
      });
      const items = { fr: ['imLangNl', 'imLang'], nl: ['imLangFr', 'imLang'], en: ['imLangFr', 'imLangNl'] }[want];
      check(v.lang === want && v.html.startsWith(want) && JSON.stringify(v.shown) === JSON.stringify(items) && v.saved === (want === 'en' ? '' : want),
        `three languages: a ${nav} browser reads ${want}, the menu offers the other two, a save carries ${JSON.stringify(v.saved)} (${v.html}, ${v.shown.join(' ')})`);
      await f.close();
    }
  }

  // a city that offers Portuguese (city.json languages 'pt-PT': Lisbon; lib/i18n-pt.js): the ⓘ menu switches language, and in
  // Portuguese a paid side and a residents' side read Portugal's words (estacionamento, residentes, coima), dates day first ("ter. 15
  // dez."), the 24 hour clock as the signs write it ("9h–19h", "até às 19h"), euros after the amount ("0,85 €/hora"), Celsius; the
  // page saves lang 'pt' with what it saves, so the pushes are Portuguese too
  const ptDialect = langs.find((l) => /^pt-(PT|BR)$/.test(l));
  if (ptDialect) {
    const f = await b.newPage();
    await f.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    f.on('pageerror', (e) => errors.push('pt: ' + e.message));
    const weather = [];
    f.on('request', (r) => { if (/open-meteo\.com/.test(r.url())) weather.push(r.url()); });
    await f.evaluateOnNewDocument(() => { try { localStorage.setItem('curbLang', 'pt'); localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {} });
    await f.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
    await f.waitForFunction(() => window.PLACE && typeof segCache !== 'undefined', { timeout: 30000, polling: 250 }).catch(() => {});
    const sheets = {};
    for (const want of ['paid', 'residents']) {
      const at = await f.evaluate(async (want) => { for (const bl of await PLACE.load()) for (const [lr, , rules] of bl.d) {
        const paid = rules.length && rules.every((r) => r[5] & 128) && rules.some((r) => r[7]), res = rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 256));
        if (want === 'paid' ? paid : res) return { c: String(bl.c), lr, m: PLACE.midpoint(bl.g) }; } return null; }, want);
      if (!at) continue;
      await f.evaluate((x) => map.setView([x.m[1], x.m[0]], 17, { animate: false }), at);
      await f.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, at.c).catch(() => {});
      await f.evaluate((x) => { const o = segCache.find((y) => String(y.group.cnn) === x.c && y.side.rows.some((r) => r.cnnrightleft === x.lr)); if (o) openSheet(o.group, o.side.key); }, at);
      await new Promise((r) => setTimeout(r, 500));
      sheets[want] = await f.evaluate(() => ({ text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
        verdict: document.querySelector('#sheetBody .verdict')?.innerText.replace(/\s+/g, ' ').trim() || '', card: document.querySelector('#sheetBody .pcard')?.innerText.replace(/\s+/g, ' ').trim() || '' }));
    }
    const pt = await f.evaluate(() => ({ lang: document.documentElement.lang, item: document.querySelector('#imLang .im-tx b')?.textContent,
      search: document.getElementById('q').getAttribute('placeholder'), menu: document.getElementById('infoMenu').innerText.replace(/\s+/g, ' '),
      bar: document.getElementById('barDate')?.textContent || '',
      // what a watch saved from this page carries: the save's own expression, as the page runs it
      saves: /^pt\b/.test(document.documentElement.lang) && document.documentElement.outerHTML.includes("{lang:'pt'}") }));
    const all = Object.values(sheets).map((x) => x.text).join(' ¦ ') + ' ' + pt.menu;
    check(pt.lang === ptDialect && pt.item === 'English' && pt.search === 'Pesquisar uma rua…' && pt.saves
      && !/\b(Park until|Paid parking|No parking|Other side|Free until|an hour|hours max|Sweep alerts|Calendar|Permit holders|any time|Schedule|until|tomorrow|tonight|today|posted sign|final word|no account|tariff|zone)\b/.test(all),
      `in Portuguese the page reads Portuguese and saves lang 'pt' (${Object.values(sheets).map((x) => x.text.slice(0, 60)).join(' ¦ ')})`);
    check(!/\d(:\d{2})? ?(AM|PM)\b|\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/.test(all + ' ' + pt.bar) && /\b\d{1,2}h\b/.test(all)
      && /\b(dom|seg|ter|qua|qui|sex|sáb)\. \d{1,2} (jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\./.test(pt.bar),
      `in Portuguese: dates day first and the 24 hour clock (${pt.bar})`);
    // (Brazil's, São Paulo's: reais as Brazil writes them, "R$ 6,95 por hora", the Zona Azul, and none of Portugal's words)
    if (sheets.paid && ptDialect === 'pt-BR') check(/^(R\$\s\d+,\d{2} por hora · máximo|Máximo) \d+ horas/.test(sheets.paid.card) && /Zona Azul/.test(sheets.paid.card) && (city.followSign ? /Estacionamento pago|Siga a placa/i : /Estacionamento pago|Grátis até/i).test(sheets.paid.verdict)
      && /multa de R\$\s\d+,\d{2}/.test(sheets.paid.text) && !/\b(coima|troço|lugar|rebocad|ecrã|Mude o carro)/i.test(all),
      `in Brazil's Portuguese: the paid card's price, hours and zone, and the fine, as Brazil writes them (${sheets.paid.card})`);
    else if (sheets.paid) check(/^(De )?\d+,\d{2}( a \d+,\d{2})?\s€\/hora|bilhete diário/.test(sheets.paid.card) && /Estacionamento pago|Gratuito até/i.test(sheets.paid.verdict) && /Tarifa (verde|amarela|vermelha|castanha)/.test(sheets.paid.card),
      `in Portuguese: the paid card's price, hours and tariff as Portugal writes them (${sheets.paid.card})`);
    if (sheets.residents) check(/^só residentes sempre$/i.test(sheets.residents.verdict) && /coima de \d+\s€ a \d+\s€/i.test(sheets.residents.text),
      `in Portuguese: a residents' side reads as theirs at every hour, with its fine (${sheets.residents.verdict})`);
    check(weather.length > 0 && weather.every((u) => !/fahrenheit/.test(u)), `in Portuguese: the weather in Celsius (${weather.length} reads)`);
    await f.close();
  }

  // a city with a winter rule (city.json winter: Madison): as the City's switch says today, then on an enforced night (a weekly
  // rule, Duluth's, is checked below)
  if (city.winter && !city.winter.declared && !city.winter.weekly && !city.winter.daily && !city.winter.semiweekly) {
    const sw = JSON.parse(readFileSync(new URL(`../data/${ID}/winter.json`, import.meta.url), 'utf8'));
    const winterPage = async (clock, status) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('winter: ' + e.message));
      await w.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        if (t) { const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD; }
      }, clock || 0);
      if (status) {
        await w.setRequestInterception(true);
        w.on('request', (r) => (r.url().includes(`/data/${ID}/winter.json`) ? r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(status) }) : r.continue()));
      }
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.waitForFunction(() => window.WINTER && !document.getElementById('wPlate').hidden, { timeout: 30000, polling: 250 }).catch(() => {});
      // a block whose two sides switch (each its own list, one rule a side), at street zoom, and its sheet
      const q = await w.evaluate(async () => { const b = (await PLACE.load()).find((x) => x.n && x.d.length === 2 && x.d.every((d) => d[2].length === 1 && d[2][0][5] & 4 && !(d[2][0][5] & 8))
          && x.d[0][2][0][6] !== x.d[1][2][0][6]);
        const m = PLACE.midpoint(b.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(b.c); });
      await w.waitForFunction((c) => !ovMode && segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, q).catch(() => {});
      return { w, q };
    };
    const sheetOf = (w, q) => w.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === c); openSheet(o.group, o.side.key);
      return { text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(), cal: !!document.getElementById('calBtn'), alert: !!document.getElementById('alertBtn'),
        spot: sheetSpot && { next: sheetSpot.nextSweepISO, winter: (sheetSpot.rules || []).filter((r) => r.flags & 4 && Array.isArray(r.dates) && r.dates.length > 20).length } }; }, q);
    const plate = (w) => w.evaluate(() => document.getElementById('wPlate').innerText.replace(/\s+/g, ' ').trim());
    if (sw.state !== 'on') {
      const { w, q } = await winterPage();
      const lines = await w.evaluate((c) => segCache.filter((x) => String(x.group.cnn) === c).map((x) => !x.side.ns && x.side.color), q);
      check(/not in effect yet|paused|starts/i.test(await plate(w)) && lines.length === 2 && lines.every(Boolean), `winter (${sw.state}): the plate says it isn't on, and both sides wait (${(await plate(w)).slice(0, 60)})`);
      const s1 = await sheetOf(w, q);
      check(/Winter rule/i.test(s1.text) && s1.alert && !s1.cal && s1.spot && s1.spot.winter === 1, `winter (${sw.state}): the sheet says so, alerts can be on, no calendar (${s1.text.slice(0, 70)})`);
      await w.close();
    }
    // Dec 1 of the season at 8 PM Central (9 PM Eastern; no Sunday or holiday morning ahead), switched on from that night: a
    // time outside every winter window (Madison 1 to 7 AM, Milwaukee 2 to 6 AM, Grand Rapids 1 AM to 6 PM, where 4 PM was
    // inside the ban); which side tonight is the page's own answer (the morning's date in Madison, the evening's in Milwaukee)
    const y = city.winter.from.slice(0, 4), clock = Date.parse(`${y}-12-02T02:00:00Z`);
    const { w, q } = await winterPage(clock, { state: 'on', from: `${y}-12-01`, at: `${y}-11-30T22:00:00Z` });
    const colors = await w.evaluate((c) => segCache.filter((x) => String(x.group.cnn) === c).map((x) => x.side.color), q);
    const red = await w.evaluate(() => getCSS('--red')), green = await w.evaluate(() => getCSS('--green'));
    const park = await w.evaluate(() => PLACE.winterNight().park);
    check(new RegExp(`Park on the ${park} side`, 'i').test(await plate(w)) && colors.length === 2 && colors.includes(red) && colors.includes(green),
      `winter on: the plate says tonight's side (${park}) and the block has one red and one green side (${(await plate(w)).slice(0, 60)})`);
    const s2 = await sheetOf(w, q);
    check(/Move by|Park until/i.test(s2.text) && /where you are/i.test(s2.text) && s2.cal && s2.spot && Date.parse(s2.spot.next) > clock,
      `winter on: the sheet says when to move, both sides tonight, alerts and calendar (${s2.text.slice(0, 70)})`);
    await w.close();
  }

  // a side closed for the week the City's calendar names (city.json winter.weekly: Duluth): a Wednesday at 10 AM and the Sunday
  // changeover at 5 PM of the second week of December listed, on a block whose two sides switch, as the plate, the colors, the
  // sheet and the alert say them; which side is the page's own answer (PLACE.weekAt, from the calendar's lists)
  if (city.winter && city.winter.weekly) {
    const K = city.winter.weekly, y = city.winter.from.slice(0, 4);
    const sun = [...K.odd, ...K.even].sort().filter((d) => d >= `${y}-12-01`)[1];   // a switch Sunday: its week runs Monday to the next Sunday
    const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    // the city's wall clock → an instant (Node's time zone data)
    const wall = (iso, h) => { const [Y, M, Dd] = iso.split('-').map(Number), want = Date.UTC(Y, M - 1, Dd, h); let t = want;
      for (let i = 0; i < 2; i++) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(t)).map((x) => [x.type, x.value])); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); } return t; };
    const weekPage = async (clock) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('weekly: ' + e.message));
      await w.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, clock);
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.waitForFunction(() => window.WINTER && !document.getElementById('wPlate').hidden, { timeout: 30000, polling: 250 }).catch(() => {});
      const plate = await w.evaluate(() => document.getElementById('wPlate').innerText.replace(/\s+/g, ' ').trim());
      // a block whose two sides each have the weekly rule, on different lists, at street zoom
      const q = await w.evaluate(async () => { const bl = (await PLACE.load()).find((x) => x.n && x.d.length === 2 && x.d.every((d) => d[2].length === 1 && d[2][0][5] & 4) && x.d[0][2][0][6] !== x.d[1][2][0][6]);
        const m = PLACE.midpoint(bl.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(bl.c); });
      await w.waitForFunction((c) => !ovMode && segCache.filter((x) => String(x.group.cnn) === c).length === 2, { timeout: 30000, polling: 250 }, q).catch(() => {});
      const v = await w.evaluate((c) => {
        const name = { [getCSS('--red')]: 'red', [getCSS('--amber')]: 'amber', [getCSS('--green')]: 'green' }, wk = PLACE.weekAt();
        return { week: wk, sides: segCache.filter((x) => String(x.group.cnn) === c).map((x) => {
          openSheet(x.group, x.side.key);
          return { parity: PLACE.winterSide(x.side.rows).parity, color: name[x.side.color] || x.side.color, text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
            cal: !!document.getElementById('calBtn'), alert: !!document.getElementById('alertBtn'), next: sheetSpot && sheetSpot.nextSweepISO, rules: sheetSpot && (sheetSpot.rules || []).length };
        }) };
      }, q);
      await w.close();
      return { plate, ...v };
    };
    // Wednesday at 10 AM: this week's side on the plate, the closed side red "No parking until Sun 4 PM", the open one green "Park
    // until Sun 8 PM", both with alerts and a calendar armed at the next 8 PM switch that closes them
    const wed = await weekPage(wall(shift(sun, 3), 10));
    const shut = wed.sides.find((s) => s.parity !== wed.week.park), open = wed.sides.find((s) => s.parity === wed.week.park);
    check(wed.week.state === 'week' && new RegExp(`This week: park on the ${wed.week.park} side`, 'i').test(wed.plate) && /Switch Sun [A-Z][a-z]{2} \d+, 4 to 8 PM/i.test(wed.plate)
      && !!shut && !!open && shut.color === 'red' && open.color === 'green',
      `weekly, a Wednesday: the plate says this week's side (${wed.week.park}) and the switch, one side red and one green (${wed.plate.slice(0, 80)})`);
    check(!!shut && /No parking until Sun 4 PM/i.test(shut.text) && !!open && /Park until Sun 8 PM/i.test(open.text) && /where you are/i.test(open.text)
      && [shut, open].every((s) => s.alert && s.cal && s.rules === 1 && Date.parse(s.next) > wall(shift(sun, 3), 10)) && Date.parse(open.next) === wall(shift(sun, 7), 20),
      `weekly, a Wednesday: the sheets say until Sunday 4 PM and 8 PM, alerts and calendar arm the next switch (${open && open.text.slice(0, 60)})`);
    // the Sunday changeover at 5 PM: either side until 8 PM and the coming week's side on the plate; the closing side amber "Move by 8 PM tonight"
    const chg = await weekPage(wall(shift(sun, 7), 17));
    const closing = chg.sides.find((s) => s.parity === chg.week.park), coming = chg.sides.find((s) => s.parity !== chg.week.park);
    check(chg.week.state === 'change' && /Either side until 8 PM/i.test(chg.plate) && new RegExp(`From 8 PM: park on the ${chg.week.next.park} side`, 'i').test(chg.plate)
      && !!closing && closing.color === 'amber' && /Move by 8 PM tonight/i.test(closing.text) && !!coming && coming.color === 'green' && /Park until next Sun 8 PM/i.test(coming.text),
      `weekly, the Sunday changeover: either side until 8 PM, the closing side amber, the coming week's side named (${chg.plate.slice(0, 80)})`);
  }

  // a side closed for the day from 6 PM by the date (city.json winter.daily: Syracuse): an odd date and an even date at 10 AM, the
  // 6 PM switch and the 31st (odd, before the 1st, odd too), on a block whose two sides switch all year, as the plate, the colors,
  // the sheets and the alert say them; which side is the page's own answer (PLACE.weekAt)
  if (city.winter && city.winter.daily) {
    const at = city.winter.daily.at, y = city.winter.from.slice(0, 4), H = (h) => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
    const wall = (iso, h, mi = 0) => { const [Y, M, Dd] = iso.split('-').map(Number), want = Date.UTC(Y, M - 1, Dd, h, mi); let t = want;
      for (let i = 0; i < 2; i++) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(t)).map((x) => [x.type, x.value])); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); } return t; };
    const dayPage = async (clock) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('daily: ' + e.message));
      await w.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, clock);
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.waitForFunction(() => window.WINTER && !document.getElementById('wPlate').hidden, { timeout: 30000, polling: 250 }).catch(() => {});
      const plate = await w.evaluate(() => document.getElementById('wPlate').innerText.replace(/\s+/g, ' ').trim());
      // a block whose two sides each have the daily rule all year (a list of about 200 dates, a seasonal one under 100), on
      // different lists, at street zoom
      const q = await w.evaluate(async () => { const bl = (await PLACE.load()).find((x) => x.n && x.d.length === 2 && x.d.every((d) => d[2].length === 1 && d[2][0][5] & 4 && d[2][0][6].length > 150) && x.d[0][2][0][6] !== x.d[1][2][0][6]);
        const m = PLACE.midpoint(bl.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(bl.c); });
      await w.waitForFunction((c) => !ovMode && segCache.filter((x) => String(x.group.cnn) === c).length === 2, { timeout: 30000, polling: 250 }, q).catch(() => {});
      const v = await w.evaluate((c) => {
        const name = { [getCSS('--red')]: 'red', [getCSS('--amber')]: 'amber', [getCSS('--green')]: 'green' }, wk = PLACE.weekAt();
        return { week: wk, sides: segCache.filter((x) => String(x.group.cnn) === c).map((x) => {
          openSheet(x.group, x.side.key);
          return { parity: PLACE.winterSide(x.side.rows).parity, color: name[x.side.color] || x.side.color, text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
            cal: !!document.getElementById('calBtn'), alert: !!document.getElementById('alertBtn'), next: sheetSpot && sheetSpot.nextSweepISO, rules: sheetSpot && (sheetSpot.rules || []).length };
        }) };
      }, q);
      await w.close();
      return { plate, ...v };
    };
    const other = (p) => (p === 'odd' ? 'even' : 'odd');
    // 10 AM on an odd date (the 15th) and an even one (the 16th): "Today until 6 PM: park on the <side>", "From 6 PM: the <other>";
    // the closed side red "No parking until 6 PM", the open one green "Park until 6 PM", alerts and calendar armed at 6 PM today
    for (const iso of [`${y}-12-15`, `${y}-12-16`]) {
      const v = await dayPage(wall(iso, 10)), park = +iso.slice(8, 10) % 2 ? 'even' : 'odd';
      const shut = v.sides.find((s) => s.parity !== park), open = v.sides.find((s) => s.parity === park);
      check(v.week.state === 'week' && v.week.park === park && new RegExp(`Today until ${H(at)}: park on the ${park} side`, 'i').test(v.plate)
        && new RegExp(`From ${H(at)}: the ${other(park)} side`, 'i').test(v.plate) && !!shut && shut.color === 'red' && !!open && open.color === 'green',
        `daily, 10 AM ${iso} (${+iso.slice(8, 10) % 2 ? 'odd' : 'even'}): the plate says today's side (${park}) and the switch, one side red and one green (${v.plate.slice(0, 80)})`);
      check(!!shut && new RegExp(`No parking until ${H(at)}`, 'i').test(shut.text) && !!open && new RegExp(`Park until ${H(at)}`, 'i').test(open.text)
        && [shut, open].every((s) => s.alert && s.cal && s.rules === 1) && Date.parse(open.next) === wall(iso, at),
        `daily, 10 AM ${iso}: "No parking until 6 PM" and "Park until 6 PM", alerts and calendar arm the open side's 6 PM (${open && open.text.slice(0, 60)})`);
    }
    // 6:05 PM on the 16th (even): the even side's period to 6 PM tomorrow; the odd side closed until then (the 17th's weekday,
    // "Thu 6 PM", in the sheet's big head)
    const sw = await dayPage(wall(`${y}-12-16`, at, 5));
    const shut2 = sw.sides.find((s) => s.parity === 'odd'), open2 = sw.sides.find((s) => s.parity === 'even');
    check(sw.week.park === 'even' && new RegExp(`Until ${H(at)} tomorrow: park on the even side`, 'i').test(sw.plate) && new RegExp(`From ${H(at)} tomorrow: the odd side`, 'i').test(sw.plate)
      && !!shut2 && shut2.color === 'red' && new RegExp(`No parking until ${new Date(Date.UTC(+y, 11, 17)).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} ${H(at)}`, 'i').test(shut2.text)
      && !!open2 && open2.color === 'green',
      `daily, the 6 PM switch: the plate turns to tomorrow's 6 PM, the odd side red until then (${sw.plate.slice(0, 80)})`);
    // the 31st at 8 PM: odd, and so is the 1st: the odd side until 6 PM on the 2nd, the even side closed as long
    const fool = await dayPage(wall(`${y}-12-31`, 20));
    const shut3 = fool.sides.find((s) => s.parity === 'even'), day2 = new RegExp(`[A-Z][a-z]{2} ${H(at)}`).source;
    check(new RegExp(`Until ${day2}: park on the odd side`, 'i').test(fool.plate) && new RegExp(`From ${day2}: the even side`, 'i').test(fool.plate)
      && !!shut3 && shut3.color === 'red' && new RegExp(`No parking until ${day2}`, 'i').test(shut3.text),
      `daily, the 31st: odd until the 2nd, the even side closed two days (${fool.plate.slice(0, 80)} · ${shut3 && shut3.text.slice(0, 40)})`);
  }

  // half weeks, the side by block (city.json winter.semiweekly: Buffalo): a Tuesday at 10 AM and the Thursday 6 PM switch on a
  // block whose two sides each have alternate parking only, and a bus route side with both rules (Berkshire Ave), as the plate,
  // the colors, the sheets and the alert say them
  if (city.winter && city.winter.semiweekly) {
    const K = city.winter.semiweekly, y = city.winter.from.slice(0, 4), H = (h) => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'), at = H(K.at);
    const wall = (iso, h, mi = 0) => { const [Y, M, Dd] = iso.split('-').map(Number), want = Date.UTC(Y, M - 1, Dd, h, mi); let t = want;
      for (let i = 0; i < 2; i++) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(t)).map((x) => [x.type, x.value])); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); } return t; };
    // the page at `clock` on a block `pick` finds (run in the page), each side's color, sheet words and alert
    const halfPage = async (clock, pick) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('half weeks: ' + e.message));
      await w.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD;
      }, clock);
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.waitForFunction(() => window.WINTER && !document.getElementById('wPlate').hidden, { timeout: 30000, polling: 250 }).catch(() => {});
      const plate = await w.evaluate(() => document.getElementById('wPlate').innerText.replace(/\s+/g, ' ').trim());
      // 'both': a bus route side with alternate parking too; else a block whose two sides have alternate parking only, on different lists
      const q = await w.evaluate(async (kind) => { const bl = (await PLACE.load()).find(kind === 'both'
        ? (x) => x.d.some((d) => d[2].some((r) => r[5] & 4) && d[2].some((r) => !(r[5] & 4)))
        : (x) => x.n && x.d.length === 2 && x.d.every((d) => d[2].length === 1 && d[2][0][5] & 4) && x.d[0][2][0][6] !== x.d[1][2][0][6]);
        const m = PLACE.midpoint(bl.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(bl.c); }, pick);
      await w.waitForFunction((c) => !ovMode && segCache.filter((x) => String(x.group.cnn) === c).length === 2, { timeout: 30000, polling: 250 }, q).catch(() => {});
      const v = await w.evaluate((c) => {
        const name = { [getCSS('--red')]: 'red', [getCSS('--amber')]: 'amber', [getCSS('--green')]: 'green' };
        return segCache.filter((x) => String(x.group.cnn) === c).map((x) => {
          openSheet(x.group, x.side.key);
          return { key: x.side.key, parity: (PLACE.winterSide(x.side.rows) || {}).parity, both: x.side.rows.some((r) => !PLACE.isWinterRule(r)),
            color: name[x.side.color] || x.side.color, text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(),
            cal: !!document.getElementById('calBtn'), alert: !!document.getElementById('alertBtn'), next: sheetSpot && sheetSpot.nextSweepISO };
        });
      }, q);
      await w.close();
      return { plate, sides: v };
    };
    const ALT = 'alt', BOTH = 'both';
    const days = K.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(' and ');
    // Tuesday 10 AM: "Sides switch Mon and Thu at 6 PM" / "Next switch: Thu 6 PM"; the side closed from Monday red "No parking until
    // Thu 6 PM", the other green "Park until Thu 6 PM", alerts and calendar armed on the open side's Thursday 6 PM
    const tue = await halfPage(wall(`${y}-12-15`, 10), ALT);
    const shut = tue.sides.find((s) => s.color === 'red'), open = tue.sides.find((s) => s.color === 'green');
    check(new RegExp(`Sides switch ${days} at ${at}`, 'i').test(tue.plate) && new RegExp(`Next switch: Thu ${at}`, 'i').test(tue.plate) && !!shut && !!open,
      `half weeks, a Tuesday: the plate says the switch days and the next switch, one side red and one green (${tue.plate.slice(0, 90)})`);
    check(!!shut && new RegExp(`No parking until Thu ${at}`, 'i').test(shut.text) && /Side read from the City's tickets\. The sign on your block wins\./.test(shut.text)
      && !!open && new RegExp(`Park until Thu ${at}`, 'i').test(open.text) && [shut, open].every((s) => s.alert && s.cal) && Date.parse(open.next) === wall(`${y}-12-17`, K.at),
      `half weeks, a Tuesday: "No parking until Thu 6 PM" and "Park until Thu 6 PM", the approved line, alerts and calendar arm the open side's Thursday 6 PM (${open && open.text.slice(0, 60)})`);
    // Thursday 5:55 PM and 6:05 PM: the sides trade at 6 PM, and the plate names Monday
    const pre = await halfPage(wall(`${y}-12-17`, K.at - 1, 55), ALT), post = await halfPage(wall(`${y}-12-17`, K.at, 5), ALT);
    const was = (v, k) => v.sides.find((s) => s.key === k) || {};
    check(!!shut && was(pre, shut.key).color === 'red' && new RegExp(`Next switch: ${at} today`, 'i').test(pre.plate)
      && was(post, shut.key).color === 'green' && was(post, open.key).color === 'red' && new RegExp(`Next switch: Mon ${at}`, 'i').test(post.plate)
      && new RegExp(`No parking until Mon ${at}`, 'i').test(was(post, open.key).text || ''),
      `half weeks, the Thursday 6 PM switch: red until 6 PM, then the other side red until Monday 6 PM (${post.plate.slice(0, 90)})`);
    // a bus route side with alternate parking (Berkshire Ave): Thursday 7 PM it is closed until Monday (red, both lines); Tuesday
    // 10 AM the night ban comes first, the page's own verdict, the stricter color, with the alternate line under it
    const bt = (await halfPage(wall(`${y}-12-17`, 19), BOTH)).sides.find((s) => s.both), bu = (await halfPage(wall(`${y}-12-15`, 10), BOTH)).sides.find((s) => s.both);
    check(!!bt && bt.color === 'red' && new RegExp(`No parking until Mon ${at}`, 'i').test(bt.text) && /1:30 to 7 ?AM/i.test(bt.text)
      && !!bu && bu.color !== 'green' && new RegExp(`OK until Thu Dec 17, ${at}`, 'i').test(bu.text) && !/No parking until Thu/i.test(bu.text),
      `half weeks, a bus route side with both rules: the stricter one red, both lines on the sheet (${bt && bt.text.slice(0, 60)} · ${bu && bu.color})`);
  }

  // a declared rule (city.json winter.declared: Toronto's snow routes, both sides at all hours while the City's declaration
  // lasts): as the switch says today, then on a declared day (a per night city is checked below)
  if (city.winter && city.winter.declared && !city.winter.nightly) {
    // the city's own word for its streets (city.json winter.route / routes: Edmonton's Phase 1 roads), else snow routes
    const route = city.winter.route || 'snow route', routes = city.winter.routes || 'snow routes';
    const sw = JSON.parse(readFileSync(new URL(`../data/${ID}/winter.json`, import.meta.url), 'utf8'));
    const declaredPage = async (clock, status, own) => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('declared: ' + e.message));
      await w.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); } catch (_) {}
        if (t) { const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD; }
      }, clock || 0);
      if (status) {
        await w.setRequestInterception(true);
        w.on('request', (r) => (r.url().includes(`/data/${ID}/winter.json`) ? r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(status) }) : r.continue()));
      }
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.waitForFunction(() => window.WINTER && !document.getElementById('wPlate').hidden, { timeout: 30000, polling: 250 }).catch(() => {});
      // a block whose only rule is the declared one, in the city's window (not a rule with its own hours: Calgary's night
      // routes, checked below), on both sides, at street zoom
      const q = await w.evaluate(async (own) => { const W = PLACE.winter, cityWin = (r) => toHours(r[1]) === toHours(W.start) && toHours(r[2]) === toHours(W.end);
        const b = (await PLACE.load()).find((x) => x.d.length === 2 && x.d.every((d) => d[2].length && d[2].every((r) => r[5] & 4 && r[5] & 8 && cityWin(r) !== own)));
        if (!b) return null;
        const m = PLACE.midpoint(b.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(b.c); }, !!own);
      if (!q) return { w, q };
      await w.waitForFunction((c) => !ovMode && segCache.filter((x) => String(x.group.cnn) === c).length === 2, { timeout: 30000, polling: 250 }, q).catch(() => {});
      return { w, q };
    };
    const sheetOf = (w, q) => w.evaluate((c) => { const o = segCache.find((x) => String(x.group.cnn) === c); openSheet(o.group, o.side.key);
      return { text: document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim(), cal: !!document.getElementById('calBtn'), alert: !!document.getElementById('alertBtn'),
        spot: sheetSpot && { next: sheetSpot.nextSweepISO, declared: (sheetSpot.rules || []).filter((r) => r.flags & 4 && Array.isArray(r.dates) && r.dates.length > 20).length } }; }, q);
    // what Share sends from its two buttons, and the report form's field: the rule in the city's words, never a sweep
    const sharesOf = (w, q) => w.evaluate(async (c) => { const o = segCache.find((x) => String(x.group.cnn) === c), sent = [], $ = (id) => document.getElementById(id); openSheet(o.group, o.side.key);
      Object.defineProperty(navigator, 'share', { value: async (x) => { sent.push(x.text); }, configurable: true });
      for (const id of ['shareBlockBtn', 'parkShareBtn']) { $('shareBtn').click(); $(id).click(); await new Promise((r) => setTimeout(r, 20)); }
      return [...sent, new URL($('signfixLink').href).searchParams.get('app')]; }, q);
    const saysRule = (texts, words) => texts.length === 3 && texts.every((t) => t.toLowerCase().includes(`${route}: `.toLowerCase()) && t.includes(words) && !/sweep|no more dates/i.test(t));
    // the sheet's facts and the pill of a car parked there: "No parking", never a sweep; no end time for a rule at all hours, nor
    // "Move by" while the side is closed
    const factsOf = (w, q) => w.evaluate(async (c) => { const o = segCache.find((x) => String(x.group.cnn) === c), t = (e) => e.innerText.replace(/\s+/g, ' ').trim().toLowerCase(); openSheet(o.group, o.side.key);
      CAR.link = { cnn: c, side: o.side.key, style: 'd' }; CAR.on = ''; await drawCar(); const pill = document.getElementById('carPill');
      return { facts: t(document.querySelector('#sheetBody .facts')), pill: pill.hidden ? '' : t(pill) }; }, q);
    const plate = (w) => w.evaluate(() => document.getElementById('wPlate').innerText.replace(/\s+/g, ' ').trim());
    const sideColors = (w, q) => w.evaluate((c) => segCache.filter((x) => String(x.group.cnn) === c).map((x) => x.side.color), q);
    if (sw.state !== 'on') {
      const { w, q } = await declaredPage();
      const dash = await w.evaluate(() => getCSS('--winter-dash')), colors = await sideColors(w, q);
      check(/not declared|paused|from|not in season/i.test(await plate(w)) && colors.length === 2 && colors.every((x) => x === dash),
        `declared rule (${sw.state}): the plate says none is declared, and both sides of a ${route} are dashed (${(await plate(w)).slice(0, 60)})`);
      const s1 = await sheetOf(w, q);
      check(s1.text.toLowerCase().includes(route.toLowerCase()) && s1.alert && !s1.cal && s1.spot && s1.spot.declared >= 1,
        `declared rule (${sw.state}): the sheet says so, alerts can be on, no calendar (${s1.text.slice(0, 70)})`);
      const t1 = await sharesOf(w, q);
      check(saysRule(t1, 'no parking'), `declared rule (${sw.state}): Share and the report prefill say the rule (${t1[0]})`);
      // a side with only a night ban (Toronto's North York): Share says it, with its next night, never "sweeps"
      const ban = await w.evaluate(async () => { const b = (await PLACE.load()).find((x) => x.d.length && x.d.every((d) => d[2].length && d[2].every((r) => r[5] & 32 && !(r[5] & 4))));
        if (!b) return null;
        const m = PLACE.midpoint(b.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(b.c); });
      if (ban) {
        await w.waitForFunction((c) => segCache.some((x) => String(x.group.cnn) === c), { timeout: 30000, polling: 250 }, ban).catch(() => {});
        const t = await sharesOf(w, ban);
        check(t.length === 3 && t.every((x) => /No parking \d.* to \d/.test(x) && !/sweep/i.test(x)) && /(Next: |Now, until )/.test(t[1]), `a side with only a night ban: Share and the report prefill say it (${t[1]})`);
      }
      await w.close();
    }
    // a day of the season, 4 PM, declared that day
    const y = city.winter.from.slice(0, 4), clock = Date.parse(`${y}-12-01T21:00:00Z`);
    const { w, q } = await declaredPage(clock, { state: 'on', from: `${y}-12-01`, at: `${y}-12-01T20:00:00Z`, reason: `${city.name} declared a Major Snowstorm Condition.` });
    const red = await w.evaluate(() => getCSS('--red')), colors = await sideColors(w, q);
    check((await plate(w)).toLowerCase().includes(`no parking on ${routes}`.toLowerCase()) && colors.length === 2 && colors.every((x) => x === red),
      `declared rule on: the plate says no parking on ${routes} and both sides are red (${(await plate(w)).slice(0, 60)})`);
    const s2 = await sheetOf(w, q);
    check(/No parking/i.test(s2.text) && /until the City ends/i.test(s2.text) && s2.alert && !s2.cal && s2.spot && Date.parse(s2.spot.next) > clock,
      `declared rule on: the sheet says no parking until the City ends it, and alerts arm the next day (${s2.text.slice(0, 70)})`);
    const t2 = await sharesOf(w, q);
    check(saysRule(t2, 'until the City ends it'), `declared rule on: Share and the report prefill say so (${t2[1]})`);
    const f2 = await factsOf(w, q), allDay = !city.winter.start && city.winter.end === 24;
    check(allDay ? /^no parking all day fine/.test(f2.facts) && /no parking now$/.test(f2.pill) : /^no parking \w{3} .* when tonight/.test(f2.facts) && /move by/.test(f2.pill),
      `declared rule on: the facts and the car pill say no parking${allDay ? ' all day, with no end time' : ', its hours and when'} (${f2.facts.slice(0, 50)} · ${f2.pill})`);
    await w.close();
    // a declared rule with its own hours (Calgary's downtown and business area routes, 9 PM to 6 AM during a ban): on the same
    // declared day, open 6 hours before its night (amber) and closed an hour into it (red), in its words
    const seg = JSON.parse(readFileSync(new URL(`../data/${ID}/segments.json`, import.meta.url), 'utf8'));
    const toH = (v) => (typeof v === 'number' ? v : +String(v).split(':')[0] + (+String(v).split(':')[1] || 0) / 60);
    const ownRule = seg.b.flatMap((x) => x.d.flatMap((d) => d[2])).find((r) => r[5] & 4 && !(toH(r[1]) === toH(city.winter.start) && toH(r[2]) === toH(city.winter.end)));
    if (ownRule) {
      const ON = { state: 'on', from: `${y}-12-01`, at: `${y}-12-01T15:00:00Z`, reason: `${city.name} declared a ${city.winter.name || 'ban'}.` };
      // the city's wall clock → an instant, as lib/sweep-core.js wallToInstant (Node's time zone data; the page's own says
      // when its window starts)
      const wall = (h) => { let t = Date.UTC(+y, 11, 1, h); for (let i = 0; i < 2; i++) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false })
        .formatToParts(new Date(t)).map((x) => [x.type, x.value])); t += Date.UTC(+y, 11, 1, h) - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24); } return t; };
      const before = await declaredPage(wall(toH(ownRule[1]) - 6), ON, true), words = await before.w.evaluate((r) => hoursText(r[1], r[2]), ownRule);
      const amber = await before.w.evaluate(() => getCSS('--amber')), c1 = await sideColors(before.w, before.q), s3 = await sheetOf(before.w, before.q);
      check(c1.length === 2 && c1.every((x) => x === amber) && s3.text.toLowerCase().includes(`no parking on either side ${words} until the city ends`.toLowerCase()) && s3.cal
        && s3.spot && Date.parse(s3.spot.next) === await before.w.evaluate((y, h) => +PLACE.core.wallToInstant(+y, 12, 1, h), y, toH(ownRule[1])),
        `declared rule with its own hours (${words}), 6 hours before its night: both sides amber, the sheet says its hours, alerts and calendar arm that night (${s3.text.slice(0, 80)})`);
      await before.w.close();
      const during = await declaredPage(wall(toH(ownRule[1]) + 1), ON, true);
      const red2 = await during.w.evaluate(() => getCSS('--red')), c2 = await sideColors(during.w, during.q), s4 = await sheetOf(during.w, during.q);
      check(c2.length === 2 && c2.every((x) => x === red2) && /No parking/i.test(s4.text) && /Until \d+ AM/i.test(s4.text),
        `declared rule with its own hours, an hour into its night: both sides red, the sheet says no parking until morning (${s4.text.slice(0, 60)})`);
      const f4 = await factsOf(during.w, during.q);
      check(/^no parking \w{3} .* ends in \d+ hr/.test(f4.facts) && /no parking now$/.test(f4.pill), `declared rule with its own hours: the facts keep them and their end, the car pill says no parking (${f4.facts.slice(0, 50)} · ${f4.pill})`);
      await during.w.close();
      // before any declaration the same block waits, dashed, in its own hours
      const wait = await declaredPage(wall(toH(ownRule[1]) + 1), { state: 'waiting' }, true);
      const dash2 = await wait.w.evaluate(() => getCSS('--winter-dash')), c3 = await sideColors(wait.w, wait.q), s5 = await sheetOf(wait.w, wait.q);
      check(c3.length === 2 && c3.every((x) => x === dash2) && s5.text.toLowerCase().includes(`no parking on either side ${words} while`.toLowerCase()),
        `declared rule with its own hours, not declared: dashed, the sheet says its hours (${s5.text.slice(0, 60)})`);
      await wait.w.close();
    }
  }

  // a rule the City calls night by night (city.json winter.nightly: Ottawa's declared windows, Sherbrooke's ban unless lifted,
  // Trois-Rivières's closures by zone): as winter.json says today, then each kind of night at a fixed clock, on a block of one
  // zone, a Wednesday's window in December (named by the date it starts on: Tuesday night into Wednesday after midnight, or
  // Wednesday evening for Ottawa's 7 PM to 7 AM)
  if (city.winter && city.winter.nightly) {
    const N = city.winter.nightly, y = city.winter.from.slice(0, 4), D = `${y}-12-16`, E = `${y}-12-15`;
    // the city's wall clock → an instant (Node's time zone data)
    const wall = (iso, h) => { const [Y, M, Dd] = iso.split('-').map(Number), want = Date.UTC(Y, M - 1, Dd, Math.floor(h), Math.round((h % 1) * 60)); let t = want;
      for (let i = 0; i < 2; i++) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: city.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(t)).map((x) => [x.type, x.value])); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); } return t; };
    const win = N.windows ? N.windows.overnight : [city.winter.start, city.winter.end];   // Ottawa's overnight ban, else the city's window
    const clk = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
    const hrs = win[0] === 0 ? `midnight to ${clk(win[1])}` : (win[0] < 12) === (win[1] < 12) ? `${win[0] % 12 || 12} to ${clk(win[1])}` : `${clk(win[0])} to ${clk(win[1])}`;
    const start = wall(D, win[0]), zone = N.zones ? N.zones[0] : '';
    const called = new Date(wall(E, 15.5)).toISOString();
    const nights = (o) => JSON.stringify({ nights: o });
    const nightlyPage = async (clock, status, lang = 'en') => {
      const w = await b.newPage();
      await w.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await w.setBypassServiceWorker(true);
      w.on('pageerror', (e) => errors.push('nightly: ' + e.message));
      await w.evaluateOnNewDocument((t, l) => {
        try { localStorage.setItem('curbOnboarded', '1'); localStorage.setItem('curbFirstSheet', '1'); localStorage.setItem('curbLang', l); } catch (_) {}
        if (t) { const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } } window.Date = FD; }
      }, clock || 0, lang);
      if (status) {
        await w.setRequestInterception(true);
        w.on('request', (r) => (r.url().includes(`/data/${ID}/winter.json`) || r.url().includes('/api/winter?') ? r.respond({ status: 200, contentType: 'application/json', body: status }) : r.continue()));
      }
      await w.goto(`${SITE}/${ID}`, { waitUntil: 'load' });
      await w.waitForFunction(() => window.WINTER && !document.getElementById('wPlate').hidden, { timeout: 30000, polling: 250 }).catch(() => {});
      // a block whose two sides carry only the per night rule, in one zone (Trois-Rivières: the first zone), at street zoom
      const q = await w.evaluate(async (z) => { const bl = (await PLACE.load()).find((x) => x.d.length === 2 && x.d.every((d) => d[2].length && d[2].every((r) => r[5] & 4)) && (!z || x.z === z));
        if (!bl) return null; const m = PLACE.midpoint(bl.g); map.setView([m[1], m[0]], 17, { animate: false }); return String(bl.c); }, zone);
      if (q) await w.waitForFunction((c) => !ovMode && segCache.filter((x) => String(x.group.cnn) === c).length === 2, { timeout: 30000, polling: 250 }, q).catch(() => {});
      return { w, q };
    };
    const look = async (clock, status, lang) => {
      const { w, q } = await nightlyPage(clock, status, lang);
      await new Promise((r) => setTimeout(r, lang === 'fr' ? 900 : 0));   // French is applied as the page changes
      const plate = await w.evaluate(() => document.getElementById('wPlate').innerText.replace(/\s+/g, ' ').trim());   // before the sheet hides it
      const v = q && await w.evaluate((c) => {
        const name = { [getCSS('--red')]: 'red', [getCSS('--amber')]: 'amber', [getCSS('--winter-dash')]: 'dash' };
        const sides = segCache.filter((x) => String(x.group.cnn) === c), o = sides[0];
        openSheet(o.group, o.side.key);
        return { colors: sides.map((x) => name[x.side.color] || x.side.color), cal: !!document.getElementById('calBtn'), alert: !!document.getElementById('alertBtn'),
          next: sheetSpot && sheetSpot.nextSweepISO, zones: sheetSpot ? [...new Set((sheetSpot.rules || []).map((r) => r.zone || ''))] : [] };
      }, q);
      await new Promise((r) => setTimeout(r, lang === 'fr' ? 900 : 300));
      const sheet = await w.evaluate(() => document.getElementById('sheetBody').innerText.replace(/\s+/g, ' ').trim());
      await w.close();
      return { q, ...v, plate, sheet };
    };
    const ON = N.windows ? /Overnight ban/i : N.zones ? new RegExp(`Zone ${zone} is closed`, 'i') : /Ban in effect/i;
    const s0 = await look(0, null);
    check(!!s0.q && s0.plate.length > 10 && !/undefined|NaN|null/.test(s0.plate + s0.sheet) && s0.colors.length === 2 && s0.alert,
      `per night (as winter.json says today): the plate says tonight's call, the sheet opens, alerts can be on (${s0.plate.slice(0, 70)})`);
    // called on, 6 hours before its window: amber both sides, the plate and the sheet say it with its hours, alerts and calendar arm it
    const on = { [D]: { state: 'on', at: called, ...(N.zones ? { zones: [zone] } : {}), ...(N.windows ? { windows: ['overnight'] } : {}) } };
    const s1 = await look(start - 6 * 36e5, nights(on));
    check(ON.test(s1.plate) && s1.colors.every((c) => c === 'amber') && s1.sheet.toLowerCase().includes(`no parking ${hrs}`.toLowerCase()) && s1.cal && s1.alert
      && Date.parse(s1.next) === start && (!N.zones || (s1.zones.length === 1 && s1.zones[0] === zone)),
      `per night, called on, 6 hours before (${hrs}): amber, the plate and sheet say it, alerts and calendar arm it${N.zones ? ', each rule with its zone' : ''} (${s1.plate.slice(0, 60)} · ${s1.sheet.slice(0, 60)})`);
    // an hour into it: red, no parking until the window ends
    const s2 = await look(start + 36e5, nights(on));
    check(s2.colors.every((c) => c === 'red') && /No parking/i.test(s2.sheet) && /Until \d+ AM/i.test(s2.sheet) && /^Now · /i.test(s2.plate),
      `per night, an hour into it: red, "No parking, until" its end (${s2.plate.slice(0, 50)} · ${s2.sheet.slice(0, 50)})`);
    // nothing for this street: dashed, the plate says why, OK to park, alerts can still be on, no calendar
    const off = N.default === 'on' ? { [D]: { state: 'lifted', at: called } } : N.zones ? { [D]: { state: 'on', at: called, zones: N.zones.filter((z) => z !== zone) } } : {};
    const OFF = N.default === 'on' ? /Lifted tonight/i : N.zones ? /closed/i : /Not in effect/i;
    const s3 = await look(start - 6 * 36e5, nights(off));
    check(OFF.test(s3.plate) && s3.colors.every((c) => c === 'dash') && /OK to park/i.test(s3.sheet) && s3.alert && !s3.cal,
      `per night, nothing for this street (${N.default === 'on' ? 'lifted' : N.zones ? 'another zone closed' : 'none declared'}): dashed, OK to park, alerts can be on (${s3.plate.slice(0, 60)})`);
    // Sherbrooke: no word yet at 2 PM: the ban stands (amber), the plate says the City decides around 4 PM
    if (N.default === 'on') {
      const s4 = await look(wall(E, 14), nights({}));
      check(/Decision around 4 PM/i.test(s4.plate) && s4.colors.every((c) => c === 'amber'), `per night, pending: shown in effect, "Decision around 4 PM" (${s4.plate.slice(0, 60)})`);
    }
    // Ottawa: each window on its own: a daytime ban tomorrow colors the curb and names itself; an overnight ban never shows the daytime hours
    if (N.windows) {
      const s5 = await look(wall(E, 17), nights({ [D]: { state: 'on', at: called, windows: ['daytime'] } }));
      check(/Daytime ban/i.test(s5.plate) && /tomorrow/i.test(s5.plate) && s5.colors.every((c) => c === 'amber') && /no parking 10 AM to 7 PM/i.test(s5.sheet) && !/7 PM to 7 AM/.test(s5.sheet),
        `per night, a daytime ban tomorrow: amber, its own hours only (${s5.plate.slice(0, 60)})`);
      check(!/10 AM to 7 PM/.test(s1.sheet), 'per night, an overnight ban: the sheet never shows the daytime hours');
    }
    // in French (a city with languages fr): the plate and the sheet of a night called on, in the City's terms
    if ((city.languages || []).includes('fr')) {
      const f1 = await look(start - 6 * 36e5, nights(on), 'fr');
      check(/INTERDICTION|FERMÉE|en vigueur|fermée/i.test(f1.plate) && /Stationnement interdit|Stationnez/i.test(f1.sheet)
        && !/\b(Tonight|tonight|closed|Ban in effect|No parking|OK to park|where you are|across the street)\b/.test(f1.plate + ' ' + f1.sheet),
        `per night, in French: the plate and the sheet (${f1.plate.slice(0, 60)})`);
      const f3 = await look(start - 6 * 36e5, nights(off), 'fr');
      check(/Levée|fermée|Aucune/i.test(f3.plate) && /C’est permis/i.test(f3.sheet) && !/\b(Lifted|tonight|OK to park|open)\b/.test(f3.plate + ' ' + f3.sheet),
        `per night, in French, nothing for this street (${f3.plate.slice(0, 60)})`);
    }
  }

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  check(!bad.length, 'no failed or San Francisco requests' + (bad.length ? ': ' + bad.slice(0, 4).join(' | ') : ''));
} finally { await b.close(); }
if (fails.length) { console.error(`\n${ID}: ${fails.length} check(s) failed`); process.exit(1); }
console.log(`\n${ID} page OK`);
