#!/usr/bin/env node
// Generate san-francisco.html (/san-francisco): San Francisco's landing page, built like every city's /<id>/about
// (scripts/cities/city-pages.mjs, the same frame, sections and order; owner, 2026-11-30: "a landing page per city ... same
// structure for all cities"): the rule in plain words and today's answer, the rules as questions (FAQPage), the neighborhood
// pages (lib/hoods.js pagedHoods, their blocks from data/schedules.json), the next sweeping holidays (the holiday tables in
// lib/sweep-core.js, as /holidays), then San Francisco's own: when tickets land (the research on /about) and its sources.
// SF's other pages keep their addresses (/holidays, /n/, /tickets, /b/) and sit under it in the nav and breadcrumbs.
// Never hand-edit the page. build-hood-pages.mjs writes it too (the monthly data refresh runs that); after a change to
// this file, the holiday tables, site.js or site.css: npm run build:sf. scripts/build-sf-page.test.mjs fails while the
// committed page differs from a fresh build.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../lib/sweep-core.js';   // HOL_DAY / HOL_NIGHT / HOL_NAMES on globalThis
import { slug, pagedHoods } from '../lib/hoods.js';
import { holidayRows, SFMTA_URL, HOLIDAY_SCHEDULE_BLOCKS } from './build-holidays-page.mjs';
import { page, hoodSection, faqLd, dateCell, LANDING_CSS, SF } from './cities/city-pages.mjs';
import { jsonLd } from './cities/public.mjs';

const ROOT = new URL('../', import.meta.url);
const readJSON = (f) => JSON.parse(readFileSync(new URL(f, ROOT), 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => Number(n).toLocaleString('en-US');
const andList = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

export const PATH = '/san-francisco';
export const FINE = 105;      // the street cleaning fine (2026), as on the /n/ pages
export const NEXT = 6;        // holidays the table shows: the next ones, with every date on /holidays
const TZ = 'America/Los_Angeles';
const APP = 'https://apps.apple.com/us/app/curb-sf-street-parking/id6780998238';
const SFMTA_AFTER = 'https://www.sfmta.com/getting-around/drive-park/how-avoid-parking-tickets';

// SF's own rows (in a city's page, its city.json words)
const RULE = 'Each side of each block has its own posted day and window, every week or on some weeks of the month, most often two hours (like Tuesday 9 to 11 AM); many commercial corridors are swept overnight.';

const STYLE = `
  .tbl td small{display:block;margin-top:2px;font-size:12.5px;font-weight:700;color:var(--ink-soft)}
`;

// Today's answer, in San Francisco's time, from the same tables the map uses: regular sweeping stops on every holiday;
// blocks with a posted holiday schedule are swept, except on HOL_NIGHT. The holiday table shows the next NEXT dates.
const pageScript = (names, nights) => `<script>
(function(){
  var H=${jsonLd(names)}, N=${jsonLd(nights)}, tz=${JSON.stringify(TZ)}, now=new Date();
  var iso=now.toLocaleDateString('en-CA',{timeZone:tz});
  var day=function(d){return d.toLocaleDateString('en-US',{timeZone:tz,weekday:'long',month:'long',day:'numeric'});};
  var e=document.getElementById('today'), s;
  if(H[iso])s=N.indexOf(iso)>=0?'Today is '+H[iso]+': no street sweeping at all, holiday schedules included.'
    :'Today is '+H[iso]+': regular sweeping stops. Blocks with a posted holiday schedule are swept at those hours.';
  else s='Today, '+day(now)+', is not a holiday: street sweeping runs on the posted schedule. Tap your curb on the map for your side.';
  if(e){e.textContent=s; e.hidden=false;}
  // the past drops out, the next ${NEXT} stay, the first is marked
  var shown=0;
  document.querySelectorAll('#holtbl tr[data-iso]').forEach(function(r){
    if(r.dataset.iso<iso||shown>=${NEXT}){r.hidden=true;return;}
    if(!shown++)r.classList.add('next');
  });
  if(!shown){var t=document.getElementById('holtbl'); if(t)t.hidden=true;}
})();
</script>`;

/** The whole page, from the holiday tables and SF's data files. */
export function renderSfPage() {
  const stats = readJSON('data/stats.json'), sched = readJSON('data/schedules.json');
  const entries = Object.values(sched.b);
  const sides = entries.reduce((n, e) => n + new Set(e[4].map((r) => r[0])).size, 0);
  // each neighborhood page (the /n/ build's rule) with its swept blocks
  const perHood = new Map();
  for (const e of entries) { const h = sched.hoods[e[3]]; if (h) perHood.set(h[1], (perHood.get(h[1]) || 0) + 1); }
  const hoods = pagedHoods(stats).map((h) => ({ name: h.hood, path: `/n/${slug(h.hood)}`, blocks: perHood.get(slug(h.hood)) || 0 }));
  const rows = holidayRows(), last = rows[rows.length - 1];
  const nights = rows.filter((r) => r.night).map((r) => r.name);
  const bigThree = andList([...new Set(nights)]);

  const title = 'San Francisco Street Sweeping Schedule and Rules | CURB';
  const description = `Street sweeping in San Francisco, block by block: when your side is swept, the $${FINE} ticket, the holidays, when tickets land, and free alerts before it starts.`;
  const url = `https://curb.guide${PATH}`;
  const holidays = `Regular sweeping stops on the City's holidays, overnight routes included. About ${HOLIDAY_SCHEDULE_BLOCKS} blocks post a holiday schedule on their sign, like HOLIDAYS 4 TO 6AM, and are swept at those hours, except on ${bigThree}, when nothing is swept.`;
  const qas = [
    ['Is there street sweeping today?', esc(`It runs all year. On a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep. ${holidays}`)],
    ['How does street sweeping work in San Francisco?', `${esc(RULE)} Every block has its own schedule: CURB shows the exact rule for any curb when you tap it on the map.`],
    ['When does it apply?', `All year. A $${FINE} ticket. Once the sweeper has physically swept your side of the street, SFMTA's rules let you park there again, even before the posted hours end; before it passes, you can still be ticketed. <a href="${SFMTA_AFTER}" rel="noopener">SFMTA's page&nbsp;↗</a>`],
    ['Is there street sweeping on holidays?', `${esc(holidays)} <a href="#holidays">The City's holidays&nbsp;↓</a>`],
    ['What does a ticket cost?', `A ticket is $${FINE} (2026). A towed car goes to AutoReturn at 450 7th Street, open 24/7.`],
    ['Can CURB remind me?', `Yes. Tap your curb on the map, then <b>Sweep alerts</b>: a push the evening before and 30 minutes before it starts, on San Francisco time, or put it in your calendar. An overnight sweep gets one alert around 9 PM the evening before. On iPhone, get the <a href="${APP}" rel="noopener">CURB app</a>; on Android, <a href="/android">join the beta</a>.`],
    ['Is CURB free?', 'Yes. Free, with no account and no ads, and open source on <a href="https://github.com/alevizio/curb" rel="noopener">GitHub</a>. CURB started here, built on San Francisco\'s open data (DataSF) and the City\'s own records.'],
  ];
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'CURB', item: 'https://curb.guide/' },
      { '@type': 'ListItem', position: 2, name: 'Cities', item: 'https://curb.guide/cities' },
      { '@type': 'ListItem', position: 3, name: SF.name, item: url },
    ] },
    faqLd(qas),
  ] };
  const holidayRowsHtml = rows.map((r) => `<tr data-iso="${r.iso}"><td><b>${esc(r.name)}</b>${r.night ? '<small>No sweeping at all</small>' : ''}</td><td>${dateCell(r.iso)}</td></tr>`).join('\n        ');
  const sources = SF.sources.map((s) => `<div class="src"><div class="sh">${esc(s.name)}</div><p><a href="${esc(s.url)}" rel="noopener">Open the source&nbsp;↗</a><span class="lic">License: ${esc(s.license)}</span></p></div>`).join('\n      ');

  const body = `  <section class="wrap hero" style="grid-template-columns:1fr">
    <div>
      <nav class="crumbs rise d1" aria-label="Breadcrumb"><a href="/cities">Cities</a><span aria-hidden="true">›</span><span>${SF.name}, ${SF.region}</span></nav>
      <h1 class="rise d1" style="margin-top:12px">Street sweeping&nbsp;in San&nbsp;Francisco<span class="dot">.</span></h1>
      <p class="sub rise d2" style="max-width:40em">${esc(RULE)}</p>
      <p class="today rise d2" id="today" hidden></p>
      <div class="ctas rise d3">
        <a class="btn" href="/">Open the map →</a>
        <a class="btn ghost" href="#rules">The rules</a>
      </div>
    </div>
  </section>

  <section class="wrap">
    <div class="stats">
      <div class="stat"><b>${num(entries.length)}</b><span>blocks on the map</span></div>
      <div class="stat"><b>${num(sides)}</b><span>curb sides with a sweep</span></div>
      <div class="stat"><b>$${FINE}</b><span>a ticket (2026)</span></div>
      <div class="stat"><b>Live</b><span>the schedules, from DataSF as the map loads</span></div>
    </div>
  </section>

  <section class="wrap faq" id="rules">
    <div class="k">How it works in ${SF.name}</div>
    <h2>The rules, in plain words.</h2>
    <div class="steps" style="margin-top:26px">
      ${qas.map(([q, a]) => `<div class="qa">
        <h3>${esc(q)}</h3>
        <p>${a}</p>
      </div>`).join('\n      ')}
    </div>
  </section>

  ${hoodSection({ hoods, rest: null }, 'Each swept block, by neighborhood, with its cross streets and posted days and hours, and what the ticket record shows: <a href="/n/">San Francisco street cleaning by neighborhood</a>.')}

  <section class="wrap sec" id="holidays">
    <div class="k">Holidays</div>
    <h2>The City's holidays.</h2>
    <p class="lede">${esc(holidays)} The map and its alerts already skip them.</p>
    <table class="tbl" id="holtbl">
      <thead><tr><th>Holiday</th><th>Date</th></tr></thead>
      <tbody>
        ${holidayRowsHtml}
      </tbody>
    </table>
    <p class="note">Every date through ${esc(last.name)} ${last.y}, and what each one means: <a href="/holidays">San Francisco street sweeping holidays</a>. From <a href="${SFMTA_URL}" rel="noopener">SFMTA's holiday enforcement schedule&nbsp;↗</a></p>
  </section>

  <section class="wrap sec" id="research">
    <div class="k">The research</div>
    <h2>When tickets actually land.</h2>
    <p class="lede">The sign gives a two hour window, but most of a block's tickets land in about 20 minutes, a median of about
      19 minutes after the sweeper passes. CURB rebuilt each block's ticket times from about 1.35 million GPS located SFMTA
      citations, and the map shows them when you tap a curb.</p>
    <div class="stats" style="margin-top:20px">
      <div class="stat"><b>2 hours</b><span>the window on a typical SF sweeping sign</span></div>
      <div class="stat"><b>~20 min</b><span>when most of a block's tickets land</span></div>
      <div class="stat"><b>~19 min</b><span>from the sweeper passing to the median ticket</span></div>
      <div class="stat"><b>1.35M</b><span>GPS located tickets read, 2024 to mid 2026</span></div>
    </div>
    <div class="ctas" style="margin-top:26px"><a class="btn" href="/tickets">The ticket economy →</a><a class="btn ghost" href="/about#sf">Where it started</a></div>
  </section>

  <section class="wrap data" id="data">
    <div class="k">The receipts</div>
    <h2>Where the data comes from</h2>
    <p class="dlede">San Francisco's own public open data, plus two public records requests: the street cleaning tickets with
      their GPS, and the sweepers' own GPS. <a href="/about#method">How the ticket times are built</a>. <b>The posted sign always wins</b>: temporary signs and holidays override everything here.</p>
    <div class="srcs">
      ${sources}
    </div>
    <div class="ctas" style="margin-top:26px"><a class="btn" href="/">Open the ${SF.name} map →</a><a class="btn ghost" href="/cities">Every city</a></div>
  </section>`;
  return page({ path: PATH, title, description, image: 'https://curb.guide/og.png?v=3', body, ld, style: LANDING_CSS + STYLE,
    script: pageScript(Object.fromEntries(rows.map((r) => [r.iso, r.name])), rows.filter((r) => r.night).map((r) => r.iso)),
    generator: 'scripts/build-sf-page.mjs' });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(new URL('san-francisco.html', ROOT), renderSfPage());
  console.log('san-francisco: written to san-francisco.html');
}
