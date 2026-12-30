#!/usr/bin/env node
// Builds each city's page (<id>.html, served at curb.guide/<id>) from index.html, for every city built by
// docs/multi-city/city-build.md (data/<id>/city.json + segments.json). The same checked edits as Boston's page
// (scripts/cities/boston-page.mjs), with the city's names, data and words filled in; Boston's own extras (the Curb
// Lab layers, its pages next to the map) are left out. Each edit must match exactly where it expects to (the build
// fails otherwise). Time and data come from lib/city.js with the city's entry in lib/city-configs.js.
//
// Not on these pages yet: meters, permits and other layers, ticket times, block and neighborhood pages, the iPhone
// app (alerts come from a Home Screen web app, as in Boston). The basemap is the parchment style drawn live from the
// city's vector file (scripts/cities/basemap-city.mjs), not PNG tiles.
//
// A public city (scripts/cities/public.mjs) is indexed: a real title and description from its facts, a canonical URL, its
// share card and a small JSON-LD block, and its welcome card and menu link to its readable page (/<id>/about,
// scripts/cities/city-pages.mjs). Every other city stays a preview: noindex and "(preview)" in its title.
//
// Also writes manifest-<id>.json and the page's rewrite in vercel.json (/<id> → /<id>.html), and, for a public city that offers a
// language, the page's copy in it at /<id>/<lang> (scripts/cities/city-page-lang.mjs), the two linked by hreflang.
// Run after a city's data changes: node scripts/cities/configs.mjs && node scripts/cities/city-page.mjs [id ...]
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import '../../lib/sweep-core.js';
import '../../lib/city-configs.js';
import '../../lib/city.js';
import '../../lib/i18n-gb.js';
import { isPublic, seoWords, jsonLd, fahrenheit } from './public.mjs';
import { copiesOf, alternates, writeLangCopy } from './city-page-lang.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const src = fs.readFileSync(ROOT + 'index.html', 'utf8');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const js = (s) => JSON.stringify(String(s ?? ''));   // a JS string literal
const sq = (s) => `'${String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;   // a JS string literal in single quotes, as index.html's
const tpl = (s) => esc(s).replace(/`/g, '&#96;').replace(/\$\{/g, '$&#123;');   // inside the page's template strings
const cap1 = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
// The scripts' ?v= follows their content: the service worker serves a cached copy of the same URL first, which would
// miss a city added since (or lib/city.js's last change).
const ver = (f) => createHash('sha1').update(fs.readFileSync(ROOT + f)).digest('hex').slice(0, 8);
const CONFIGS_V = ver('lib/city-configs.js'), CITY_V = ver('lib/city.js'), FR_V = ver('lib/i18n-fr.js'), WINTER_V = ver('lib/winter-ui.js');
const ES_V = fs.existsSync(ROOT + 'lib/i18n-es.js') ? ver('lib/i18n-es.js') : '';
const GB_V = ver('lib/i18n-gb.js');
const SV_V = ver('lib/i18n-sv.js');
const NL_V = ver('lib/i18n-nl.js');
const IT_V = ver('lib/i18n-it.js');
const PT_V = ver('lib/i18n-pt.js');
const DA_V = ver('lib/i18n-da.js');
const DE_V = ver('lib/i18n-de.js');
const CS_V = fs.existsSync(ROOT + 'lib/i18n-cs.js') ? ver('lib/i18n-cs.js') : '';
const SNOW_V = ver('lib/snow-ui.js') + ver('lib/snow-core.js').slice(0, 4);
// The basemap (scripts/cities/basemap-city.mjs): the parchment style, drawn live by MapLibre from the city's one vector file.
const BASEMAPS = fs.existsSync(ROOT + 'basemap/cities/index.json') ? JSON.parse(fs.readFileSync(ROOT + 'basemap/cities/index.json', 'utf8')) : {};
const STYLE_V = fs.existsSync(ROOT + 'basemap/cities/style.json') ? ver('basemap/cities/style.json') : '';
const MAPLIBRE = 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.24.0/maplibre-gl.js';
const PMTILES = 'https://cdn.jsdelivr.net/npm/pmtiles@4.5.0/dist/pmtiles.js';
const MAPLIBRE_LEAFLET = 'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js';

// A side paid in set hours and for permit holders only outside them (the mixed edits below): the page's code for it, after the
// paid card's (paidNext, paidHours, paidCard, paidBadge). markMix gives each row of such a side, from lib/city.js (its rules one by
// one), the side's paid rules as kindRules, which the paid card's code reads, and `mix`, the side's rows. mixNow reads the side at
// an hour: `on` in a paid window (`pn`, now or next); else `cur`, the residents' window it is in, run on through the ones that begin
// as it ends to `until` (a night into the morning, Valencia's weekend day by day), or neither: a free hour (Lisbon's weekend days).
// `arm` is the residents' window its alerts warn before: the one after the paid hours while they run, after these residents' hours
// while they run, else the next. null for any other side, or one with no paid hours ahead.
// The rule outside the paid hours is a permit rule (MIX_PERMIT: flag 256, Valencia's and Lisbon's residents), or a no parking one
// (MIX_BAN: flag 32 without 256, Brisbane's meters under a clearway in the peaks, "Clearway" by its words_au.phrases): its rows' test
// and the words the page says it in.
// A side paid in set hours and free with a time limit in others (`lim`: rules flagged 512 without 128, owner pick 2026-12-16, "paid,
// then time limited": Perth's CBD and Northbridge, its weekdays paid, its weekends or Sunday afternoons free for 3 hours or 1) is the
// same view: markMix keeps its paid rules (mixPaid) and its time limited ones (mixLim); mixNow adds `ln`, the time limited window now or
// next, and `lon` while it runs; mixKind gives the kind the side reads as at the hour, paid in its paid hours, the time limit kind in
// its time limited ones and, in a free hour (mixFree), whichever comes first, its rows reading that kind's rules (kindRules), so the
// paid card's code and the time limit's stay read it as they read a side of that kind. A page without such a side keeps its code.
const MIX_PERMIT = { test: (f) => (f & 256) && !(f & 128), what: 'for permit holders only outside them', res: '(r.flags&256)&&!(r.flags&128)', until: 'Permit holders only until', fact: 'Permit only' };
const MIX_BAN = { test: (f) => (f & 32) && !(f & 384), what: 'no parking in others', res: '(r.flags&32)&&!(r.flags&384)', until: 'No parking until', fact: 'No parking' };
const MIX_LIM = { test: (f) => (f & 512) && !(f & 128), res: '(r.flags&512)&&!(r.flags&128)' };
const MIX_JS = (m, lim, load, sign) => `// a side paid in set hours and ${[m && m.what, lim && 'free with a time limit in others'].filter(Boolean).join(', or ')} (scripts/cities/city-page.mjs MIX_JS)
function markMix(rows){
  const by={};
  for(const r of rows)if(!r.kind){const k=r.cnn+'|'+sideKeyOf(r);(by[k]=by[k]||[]).push(r);}
  for(const k in by){const s=by[k],paid=s.filter(r=>r.flags&128)${lim ? `,lim=s.filter(r=>${MIX_LIM.res})` : ''};
    ${lim ? `if(paid.length&&(lim.length${m ? `||s.some(r=>${m.res})` : ''}))s.forEach(r=>{r.kindRules=paid;r.mix=s;if(lim.length){r.mixPaid=paid;r.mixLim=lim;}});}`
    : `if(paid.length&&s.some(r=>${m.res}))s.forEach(r=>{r.kindRules=paid;r.mix=s;});}`}
  return rows;
}
if(window.PLACE){const ro=PLACE.rowsOf,ri=PLACE.rowsIn,ov=PLACE.overview;
  PLACE.rowsOf=b=>markMix(ro(b));PLACE.rowsIn=(...a)=>markMix(ri(...a));PLACE.overview=bs=>{const o=ov(bs);o.forEach(x=>markMix(x.rules));return o;};}
function mixNow(rows,now=new Date()){
  const r0=rows&&rows[0],pn=r0&&r0.mix&&paidNext(${lim ? 'r0.mixPaid?{kindRules:r0.mixPaid}:r0' : 'r0'}); if(!pn)return null;
  const on=now>=pn.start&&now<pn.end,res=rows.filter(r=>!(r.flags&${lim ? 640 : 128}));
  // the residents' window that ends first after t (the one on at t, else the next), and its row
  const next=t=>{let w=null,row=null;for(const r of res){const n=nextSweep(r,t);if(n&&(!w||+n.start<+w.start)){w=n;row=r;}}return w&&{w,row};};
  const c0=on?null:next(now),cur=c0&&+c0.w.start<=+now?c0:null;
  let until=cur&&cur.w;
  for(let i=0;until&&i<40;i++){const x=next(until.end);if(!x||+x.w.start>+until.end)break;until=x.w;}
  const a=next(on?pn.end:until?until.end:now);
${lim ? `  // a side free with a time limit in some hours: its time limited window now or next (ln), whether it runs now (lon), and whichever
  // of it and the paid one comes first (nx)
  const ln=r0.mixLim?paidNext({kindRules:r0.mixLim}):null,lon=!!ln&&!on&&now>=ln.start&&now<ln.end,nx=ln&&+ln.start<+pn.start?ln:pn;
  return {on,pn,cur,until,arm:a&&a.w,armRow:a?a.row:res[0],lim:!!r0.mixLim,ln,lon,nx};
}
// a free hour of a side time limited in some: not paid, time limited or no parking now, and no no parking hours before its next
// paid or time limited ones
const mixFree=m=>!!m&&m.lim&&!m.on&&!m.cur&&!m.lon&&!(m.arm&&+m.arm.start<+m.nx.start);
// what such a side reads as at the hour, its rows reading that kind's rules: paid, the time limit, or in a free hour whichever comes
// first; null in its no parking hours, or a free hour before them (a side with no time limited hours: always null)
function mixKind(rows,m){if(!m||!m.lim)return null;
  const k=m.on?'paid':m.lon?'disc':mixFree(m)?(m.nx===m.ln?'disc':'paid'):null;
  rows.forEach(r=>{r.kindRules=k==='disc'?r.mixLim:r.mixPaid;});return k;}
` : `  return {on,pn,cur,until,arm:a&&a.w,armRow:a?a.row:res[0]};
}
`}// outside its paid hours: "Permit holders only until Mon 9AM" in its residents' hours, to when they end (the verdict says it in
// two lines); else "Park until Sat 7PM", when they begin (the other side's row, the hover card)${lim ? `; a side time limited in some
// hours, the time limit's name in them, "Free until Sun 12PM" in a free hour` : ''}${sign ? `; in a city whose plates can forbid
// parking at hours its data doesn't carry (city.json followSign), "Posted sign"` : ''}
const mixEnd=m=>sweepWords({...m.until,fromH:m.until.toH,start:m.until.end},new Date()).head;
const mixUntil=m=>${lim ? "m.lon?KIND.disc.v:mixFree(m)?'Free until '+sweepWords(m.nx,new Date()).head:" : ''}m.cur?${load ? `(m.cur.row&&(m.cur.row.flags&1024)?'Loading zone until ':'${(m || MIX_BAN).until} ')` : `'${(m || MIX_BAN).until} '`}+mixEnd(m):${sign ? "'Posted sign'" : "'Park until'+(m.arm?' '+sweepWords(m.arm,new Date()).head:'')"};
const mixRes=rows=>{const m=mixNow(rows);return !!(m&&m.cur);};
// its color in the citywide view, from any of its rows: paid in its hours, red in the residents', else by the residents' hours
// ahead, as any side's (worked out once a minute a side)${lim ? '; the time limit\'s in its time limited hours, green in a free hour' : ''}${sign ? '; gray\n// in its other hours, the posted sign\'s (city.json followSign)' : ''}
function mixStatus(r){const P=r.kindRules,t=Math.floor(Date.now()/6e4);
  if(P._t!==t){const m=mixNow(r.mix);P._t=t;P._st=!m?statusFor(null):m.on?{rank:KIND.paid.rank,color:kindColor('paid')}:m.cur?{rank:5,color:getCSS('--red')}:${lim ? "m.lon?{rank:KIND.disc.rank,color:kindColor('disc')}:mixFree(m)?{rank:2,color:getCSS('--green')}:" : ''}${sign ? "{rank:1,color:getCSS('--gray')}" : 'statusFor(m.arm)'};}
  return P._st;}`;

// The welcome card's key on a page with no sweeping: the rows the bottom bar's legend shows there (index.html initMapBar, with the
// mixed and Blue Zone edits below), in its order, words and colors: the colors the city's curbs take, then the kinds it draws. The
// rows are lib/city.js's, a side markMix (MIX_JS) marks as paid beside other hours read as the page reads it. → [[color, words, true]]
function legendKey(c, data, { MIX, mixLim, disc, limitName }) {
  const place = globalThis.makeCity(c), has = new Set();
  for (const b of data.b) {
    const rows = place.rowsOf(b), sides = new Map(), mix = new Map();   // (a mixed side's row → whether its side has time limited hours)
    for (const r of rows) if (!r.kind) { const k = r.cnn + '|' + (r.blockside || r.cnnrightleft || 'C'); sides.set(k, [...(sides.get(k) || []), r]); }
    for (const s of sides.values()) {
      const lim = mixLim && s.some((r) => MIX_LIM.test(r.flags));
      if (s.some((r) => r.flags & 128) && (lim || (MIX && s.some((r) => MIX.test(r.flags))))) for (const r of s) mix.set(r, lim);
    }
    for (const r of rows) has.add(r.kind || (!mix.has(r) ? 'timed' : mix.get(r) && (r.flags & 512) ? (has.add('disc'), 'free') : mix.get(r) && (r.flags & 128) ? 'paid' : 'mix'));
  }
  // (a city whose plates forbid parking outside the paid hours, city.json followSign: the legend's "Posted sign" after "Paid", São Paulo's)
  return [['--green', 'Clear', has.has('free') || has.has('timed')], ['--amber', 'Soon', has.has('timed')], ['--red', 'Now', has.has('timed') || has.has('mix')],
    ['--meter', 'Paid', has.has('paid')], ['--gray', 'Posted sign', !!c.followSign && has.has('paid')], ...(disc ? [['--disc', limitName, has.has('disc')]] : []),
    ['--gray', 'Never', has.has('never')], ['--ink', 'No stopping', has.has('nostop')]].filter(([, , on]) => on);
}

// The French of a winter rule's own words, as phrases: [english, french] from city.json winter and words_fr.winter
function winterFr(c) {
  const W = c.winter || {}, F = (c.words_fr && c.words_fr.winter) || {}, N = W.nightly || {}, NF = F.nightly || {};
  return [[W.name, F.name], ...['call', 'why', 'lifted', 'none', 'offDays'].map((k) => [N[k], NF[k]])];
}

function cityPage(id) {
  const c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8'));
  const data = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/segments.json`, 'utf8'));
  // "<City> open data" links to a page a person can read: city.json's portal, else the first source with a page (not an
  // API address like a FeatureServer), else the City's sweeping page
  const readable = (u) => typeof u === 'string' && /^https:/.test(u) && !/\/rest\/services\/|FeatureServer|MapServer|\/resource\/|\/api\/|\.(json|csv|zip|pdf)(\?|$)/i.test(u);
  const name = c.name, url = 'https://curb.guide/' + id,
    portal = c.portal || (c.sources || []).flatMap((x) => [x.page, x.url]).find(readable) || c.scheduleUrl || '';
  const words = c.words || {};
  // each source's line under a side's facts (city.json srcAfterpass: Sydney's, by segments.json d[3]), as a JS object literal
  const srcLines = c.srcAfterpass ? JSON.stringify(Object.fromEntries(Object.entries(c.srcAfterpass).map(([k, v]) => [k, esc(v)]))).replace(/</g, '\\u003c').replace(/`/g, '\\u0060').replace(/\$\{/g, '$\\u007b') : '';
  // what the city calls its neighborhoods, in English (words.hood: Brussels's 19 communes), for the menu and the welcome card
  const hood = words.hood || 'neighborhood';
  // Where the schedule comes from, when it is not the City's open data (city.json words.source: Lodi's "the Borough's
  // parking code"): the page, its descriptions and its manifest say that instead, like the share card (og-city.mjs).
  const source = words.source ? esc(words.source) : '';
  const bm = BASEMAPS[id];   // its vector basemap, if built
  const pub = isPublic(id);   // a public city (scripts/cities/public.mjs), else a preview
  // A city that offers French (city.json languages + words_fr): lib/i18n-fr.js translates the page, and the ⓘ menu
  // switches language. The city's own sentences go in as phrases, the way the page composes them.
  // A city in France lists 'fr-FR' (Strasbourg, Rennes, Paris) and gets France's French, the layer's other dialect ("voiture",
  // "garé", "stationnement payant"), with its own words as Spain's Spanish has (the paid card's zones and notes, the credit). A city
  // in Belgium lists 'fr-BE' (Brussels): France's French too, with Belgium's words where its signs differ ("réservé aux riverains",
  // "redevance forfaitaire") as its own phrases (words_fr.phrases), first, so they win over the ones below. A city in Switzerland
  // lists 'fr-CH' (Geneva) and gets the layer's Swiss dialect: France's words, Switzerland's way of writing them ("8h–19h", no
  // space before ":" or "?", francs as "CHF 2.80"), the Blue Zone and its disc.
  const france = (c.languages || []).some((l) => l === 'fr-FR' || l === 'fr-BE' || l === 'fr-CH');
  const swiss = (c.languages || []).includes('fr-CH');
  const french = ((c.languages || []).includes('fr') || france) && c.words_fr;
  const F = c.words_fr || {};
  const frWords = french && france ? [...(F.phrases || []), [words.rule, F.rule], [' Tap where you parked for the rules.', ' Touchez la rue où vous êtes garé pour voir ses règles.'],
    [`You're on ${c.name}'s map.`, `Vous êtes sur la carte de ${c.name}.`], [`${c.name} neighborhoods`, `Les quartiers de ${c.name}`],
    ...(pub ? [[' Built on the City\'s open data.', ' Fait avec les données ouvertes de la Ville.']] : []),
    [words.afterpass, F.afterpass], [words.dataNotes, F.dataNotes], [c.paidNote, F.paidNote], [c.paidAfterpass, F.paidAfterpass], [c.discAfterpass, F.discAfterpass], [c.freeAfterpass, F.freeAfterpass],
    [words.alerts, F.alerts], [words.tagline, F.tagline], [c.credit, F.credit], [c.fineNote, F.fineNote], [c.datedAfterpass, F.datedAfterpass],
    ...Object.entries(F.zones || {}),
    ...(c.paidFacts || []).flatMap((f, i) => f.map((en, j) => [en, ((F.paidFacts || [])[i] || [])[j]]))].filter(([en, f]) => en && f)
  : french ? [[words.rule, c.words_fr.rule], [' Tap where you parked for the rules.', ' Touchez la bordure où vous êtes stationné pour voir les règles.'],
    [`You're on ${c.name}'s map.`, `Vous êtes sur la carte de ${c.name}.`], [`${c.name} neighborhoods`, `Les arrondissements de ${c.name}`],
    ...(pub ? [[' Built on the City\'s open data.', ' Fait avec les données ouvertes de la Ville.']] : []),
    [words.afterpass, c.words_fr.afterpass], [words.dataNotes, c.words_fr.dataNotes], [words.tagline, c.words_fr.tagline],
    // a winter rule's own words (city.json winter, words_fr.winter): its name, and a per night rule's sentences (lib/winter-ui.js)
    ...winterFr(c)].filter(([en, f]) => en && f) : [];
  // A British city (city.json languages: ['en-GB'], Camden): lib/i18n-gb.js rewrites the page in British English as it renders
  // (dates day first, "8.30am", "kerb", "Pay by phone"), for everyone: no language switch. Its own words are British already.
  // Australian English (city.json languages: ['en-AU'], Brisbane) is its dialect: the British page, in Australia's words, with the
  // city's own (city.json words_au.phrases: Brisbane's "Clearway" where the page says "No parking")
  const aussie = (c.languages || []).includes('en-AU'), british = aussie || (c.languages || []).includes('en-GB');
  const gbOpts = aussie ? { dialect: 'en-AU', phrases: (c.words_au && c.words_au.phrases) || [] } : {};
  // A city whose Council publishes its parking bay suspensions (city.json `suspensions`, Camden), or its City its temporary parking
  // bans (Gent, with the script that reads them: `suspensions.script`), or a Queensland city QLDTraffic's event notices (Brisbane,
  // the Gold Coast: 'qld-events'): its card shows them where San Francisco's shows its temporary no-parking signs
  // (lib/camden-suspensions.js, lib/gent-bans.js, lib/qld-events.js: read live per street like lib/tow.js).
  const susp = c.suspensions ? c.suspensions.script || 'camden-suspensions' : '';
  // A city with permit holders' hours (rule flag 256, Camden): its no parking words are the sign's, "Permit holders only"
  const permits = data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 256)));
  // A free, time limited side (rule flag 512 on every rule of a side: free up to a longest stay in its hours, unlimited outside them;
  // Geneva's Blue Zone, an hour with the parking disc, Monday to Saturday 8 to 19, was the first): a kind of its own, like a paid
  // side, its hours as its kindRules (lib/city.js 'disc'). Its name is the city's (city.json limit.name: Copenhagen's "Time limit",
  // Brussels's "Blue zone"), "Blue Zone" without one.
  const discSides = data.b.flatMap((b) => b.d.map(([, , rules]) => rules)).filter((rules) => rules.length && rules.every((r) => r[5] & 512));
  // ...and a side paid in set hours and free with a time limit in others (owner pick 2026-12-16, "paid, then time limited": Perth's
  // weekdays paid, weekends free for 3 hours), whose time limited hours read as that kind (the mixed edits, MIX_JS `lim`)
  const limMixes = c.kinds ? data.b.flatMap((b) => b.d.map(([, , rules]) => rules)).filter((rules) => rules.some((r) => r[5] & 128) && rules.some((r) => MIX_LIM.test(r[5]))) : [];
  const mixLim = limMixes.length > 0;
  const disc = discSides.length > 0 || mixLim;
  const limitName = (c.limit && c.limit.name) || 'Blue Zone';
  // (the other side's line and the hover card add the disc where every such side's entry asks for one: Geneva's says it as before)
  const withDisc = !c.limit || [...discSides, ...limMixes.map((rules) => rules.filter((r) => MIX_LIM.test(r[5])))].every((rules) => rules.every((r) => data.paid?.[r[7]]?.disc));
  const limitV = withDisc ? `${limitName}, with a parking disc` : limitName;
  // ...and a side for permit holders at every hour (seven all-day rules flagged 256: Gent's residents' streets), a kind of its own
  const permitKind = permits && data.b.some((b) => b.d.some(([, , rules]) => rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 256))));
  // A loading zone (rule flag 1024 on a no parking rule, owner pick 2026-12-16: Perth's): no parking for other cars in its hours, as
  // Paris's delivery bays are, worded as its sign ("Loading zone", its limit, for vehicles loading) wherever the page says "no
  // parking" for it, so a city's own word for its no parking hours (Perth's "Clearway") never names it; one at all times is a kind of
  // its own, as a permit side's (its seven all-day rules a never row to lib/city.js)
  const loading = data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 1024)));
  const loadingKind = loading && data.b.some((b) => b.d.some(([, , rules]) => rules.length === 7 && rules.every((r) => r[1] === 0 && r[2] === 24 && (r[5] & 1024))));
  // ...and a side paid in set hours and for permit holders only outside them (owner pick 2026-12-15, "Build the view":
  // Valencia's orange zone, Lisbon's curbs paid by day and residents' at night): its paid rules (flag 128) beside permit ones; else
  // a side paid in set hours and no parking in others (owner pick 2026-12-15, "paid, then clearway": Brisbane's meters under a
  // clearway in the peaks), its paid rules beside no parking ones (flag 32 without 256), the same view
  const MIX = (c.kinds && [MIX_PERMIT, MIX_BAN].find((m) => data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 128) && rules.some((r) => m.test(r[5])))))) || null;
  const mixed = !!MIX || mixLim;
  // ...and a side paid, then a loading zone (MIX_BAN whose no parking rules are a loading zone's, flag 1024: Melbourne's kerbs, a
  // loading zone on weekdays to 4pm and metered after), its loading hours "Loading zone until" in the other side's row and the hover
  // card, "Loading zone" in the other side's fact, as its verdict already is (banWord)
  const loadMix = MIX === MIX_BAN && loading && data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 128) && rules.some((r) => r[5] & 1024)));
  // A city that offers Spanish (city.json languages + words_es: Buenos Aires), the same way through lib/i18n-es.js; a city in
  // Spain lists 'es-ES' (Barcelona) and gets Spain's Spanish, the layer's other dialect (tú, "coche", "aparcar").
  const spain = !french && (c.languages || []).includes('es-ES');
  const spanish = !french && ((c.languages || []).includes('es') || spain) && c.words_es && ES_V;
  const esWords = spanish ? [[words.rule, c.words_es.rule],
    [' Tap where you parked for the rules.', spain ? ' Toca el tramo donde aparcaste para ver sus reglas.' : ' Tocá la cuadra donde estacionaste para ver las reglas.'],
    [`You're on ${c.name}'s map.`, `Estás en el mapa de ${c.name}.`], [`${c.name} neighborhoods`, `Barrios de ${c.name}`],
    ...(pub ? [[' Built on the City\'s open data.', spain ? ' Hecho con los datos abiertos del Ayuntamiento.' : ' Hecho con los datos abiertos de la Ciudad.']] : []),
    [words.afterpass, c.words_es.afterpass], [words.dataNotes, c.words_es.dataNotes], [c.paidNote, c.words_es.paidNote], [c.paidAfterpass, c.words_es.paidAfterpass],
    [c.mixedAfterpass, c.words_es.mixedAfterpass],
    [words.alerts, c.words_es.alerts], [words.tagline, c.words_es.tagline], [c.credit, c.words_es.credit],
    // the paid card's zones (segments.json `paid`: "Àrea Blava (visitors)"), in the City's own names
    ...Object.entries(c.words_es.zones || {}),
    // the paid card's season facts, label and hours pair by pair
    ...(c.paidFacts || []).flatMap((f, i) => f.map((en, j) => [en, ((c.words_es.paidFacts || [])[i] || [])[j]])),
    // the page's own words the city says its way (words_es.phrases: Valencia's "Solo residentes hasta" for the permit words)
    ...(c.words_es.phrases || [])].filter(([en, e]) => en && e) : [];
  // A city that offers Swedish (city.json languages + words_sv: Stockholm), the same way through lib/i18n-sv.js; its share texts
  // and calendar events are Swedish too (CURB_SV.text, the edits below)
  const swedish = !french && !spanish && (c.languages || []).includes('sv') && c.words_sv;
  const sv = c.words_sv || {}, credit0 = (c.credit || '').replace(/\.$/, '');
  const svWords = swedish ? [[words.rule, sv.rule], [' Tap where you parked for the rules.', ' Tryck på gatukanten där du parkerade för att se reglerna.'],
    [`You're on ${c.name}'s map.`, `Du är på kartan över ${c.name}.`], [`You're on ${c.name}'s map,`, `Du är på kartan över ${c.name},`],
    [`${c.name} neighborhoods`, `Stadsdelar i ${c.name}`],
    ...(pub ? [[' Built on the City\'s open data.', ' Byggd på stadens öppna data.']] : []),
    [words.afterpass, sv.afterpass], [words.dataNotes, sv.dataNotes], [words.alerts, sv.alerts], [credit0, (sv.credit || '').replace(/\.$/, '')],
    [words.source && `Built on ${words.source}.`, sv.source && `Byggd på ${sv.source}.`], [words.source && cap1(words.source), sv.source && cap1(sv.source)], [words.source, sv.source],
    [c.fineNote, sv.fineNote],
    [`${c.name} street sweeping, block by block: every swept curb colored by its next sweep.`, `${c.name}: servicetider, sträcka för sträcka, varje gatukant färgad efter sin nästa servicetid.`]]
    .filter(([en, s]) => en && s) : [];
  // A city that offers Italian (city.json languages + words_it: Florence), the same way through lib/i18n-it.js; its share texts
  // and calendar events are Italian too (CURB_IT.text, the edits below)
  const italian = !french && !spanish && !swedish && (c.languages || []).includes('it') && c.words_it;
  const itw = c.words_it || {};
  const itWords = italian ? [[words.rule, itw.rule], [' Tap where you parked for the rules.', ' Tocca la strada dove hai parcheggiato per vederne le regole.'],
    [`You're on ${c.name}'s map.`, `Sei sulla mappa di ${itw.name || c.name}.`], [`You're on ${c.name}'s map,`, `Sei sulla mappa di ${itw.name || c.name},`],
    [`${c.name} neighborhoods`, `Rioni di ${itw.name || c.name}`],
    ...(pub ? [[' Built on the City\'s open data.', ' Fatta con gli open data del Comune.']] : []),
    [words.afterpass, itw.afterpass], [words.dataNotes, itw.dataNotes], [words.alerts, itw.alerts], [credit0, (itw.credit || '').replace(/\.$/, '')],
    [words.source && `Built on ${words.source}.`, itw.source && `Fatta con ${itw.source}.`], [words.source && cap1(words.source), itw.source && cap1(itw.source)], [words.source, itw.source],
    [c.fineNote, itw.fineNote],
    [`${c.name} street sweeping, block by block: every swept curb colored by its next sweep.`, `${itw.name || c.name}: pulizia strade, tratto per tratto: ogni lato colorato secondo la sua prossima pulizia.`],
    // the city's own name, wherever the page writes it (the welcome card, the menu, the toasts): Firenze
    [c.name, itw.name]]
    .filter(([en, x]) => en && x) : [];
  // A city that offers Danish (city.json languages + words_da: Copenhagen), the same way through lib/i18n-da.js; its share texts
  // and calendar events are Danish too (CURB_DA.text, the edits below); a paid card's zone line in the Kommune's words (words_da.zones)
  const danish = !french && !spanish && !swedish && !italian && (c.languages || []).includes('da') && c.words_da;
  const daw = c.words_da || {};
  const daWords = danish ? [[words.rule, daw.rule], [' Tap where you parked for the rules.', ' Tryk, hvor du parkerede, for at se reglerne.'],
    [`You're on ${c.name}'s map.`, `Du er på kortet over ${daw.name || c.name}.`], [`You're on ${c.name}'s map,`, `Du er på kortet over ${daw.name || c.name},`],
    [`${c.name} neighborhoods`, `Bydele i ${daw.name || c.name}`],
    ...(pub ? [[' Built on the City\'s open data.', ' Bygget på kommunens åbne data.']] : []),
    [words.afterpass, daw.afterpass], [words.dataNotes, daw.dataNotes], [words.alerts, daw.alerts], [words.tagline, daw.tagline], [credit0, (daw.credit || '').replace(/\.$/, '')],
    [c.credit, daw.credit], [c.paidNote, daw.paidNote], [c.paidAfterpass, daw.paidAfterpass], [c.discAfterpass, daw.discAfterpass],
    [words.source && `Built on ${words.source}.`, daw.source && `Bygget på ${daw.source}.`], [words.source && cap1(words.source), daw.source && cap1(daw.source)], [words.source, daw.source],
    [c.fineNote, daw.fineNote], ...Object.entries(daw.zones || {}),
    // the city's own name, wherever the page writes it (the welcome card, the menu, the toasts): København
    [c.name, daw.name]]
    .filter(([en, x]) => en && x) : [];
  // A city that offers Czech (city.json languages + words_cs: Prague), the same way through lib/i18n-cs.js; its share texts and
  // calendar events are Czech too (CURB_CS.text, the edits below); a paid card's zone line in the City's words (words_cs.zones). Czech
  // declines the city's name: words_cs.nameGen is its genitive ("mapa Prahy")
  const czech = !french && !spanish && !swedish && !italian && !danish && (c.languages || []).includes('cs') && c.words_cs && CS_V;
  const csw = c.words_cs || {}, csOf = csw.nameGen || csw.name || c.name;
  const csWords = czech ? [[words.rule, csw.rule], [' Tap where you parked for the rules.', ' Klepněte na místo, kde stojí vaše auto, a uvidíte pravidla.'],
    [`You're on ${c.name}'s map.`, `Jste na mapě ${csOf}.`], [`You're on ${c.name}'s map,`, `Jste na mapě ${csOf},`],
    [`${c.name} neighborhoods`, `Městské části ${csOf}`],
    ...(pub ? [[' Built on the City\'s open data.', ' Zdroj dat: otevřená data města.']] : []),
    [words.afterpass, csw.afterpass], [words.dataNotes, csw.dataNotes], [words.alerts, csw.alerts], [words.tagline, csw.tagline], [credit0, (csw.credit || '').replace(/\.$/, '')],
    [c.credit, csw.credit], [c.paidNote, csw.paidNote], [c.paidAfterpass, csw.paidAfterpass],
    [words.source && `Built on ${words.source}.`, csw.source && `Zdroj dat: ${csw.source}.`], [words.source && cap1(words.source), csw.source && cap1(csw.source)], [words.source, csw.source],
    [c.fineNote, csw.fineNote], ...Object.entries(csw.zones || {}),
    // the city's own name, wherever the page writes it (the welcome card, the menu, the toasts): Praha
    [c.name, csw.name]]
    .filter(([en, x]) => en && x) : [];
  // A rule whose season starts or ends inside a month (segments.json's 9th element, Stockholm's "11-01/05-15"): its days ride
  // in the sheet's season words and in a saved alert's rules (lib/city.js, api/_spot.js)
  const seasonDays = data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => typeof r[8] === 'string')));
  // A city that offers Dutch (city.json languages 'nl' or 'nl-BE' + words_nl: Amsterdam, Den Haag, Gent), the same way through
  // lib/i18n-nl.js; a Flemish city's page (nl-BE: Gent) with Belgium's words. A bilingual city offers French and Dutch beside English
  // (Brussels: ['fr-BE', 'nl-BE', 'en']): both layers load, the page picks one (`threeLangs`, below) and starts only that one.
  const dutchToo = (c.languages || []).some((l) => /^nl\b/.test(l)) && c.words_nl;
  const threeLangs = !!(french && dutchToo);
  const dutch = (!french || threeLangs) && !spanish && dutchToo;
  const flemish = !!dutch && (c.languages || []).includes('nl-BE');
  // the layer's options: Belgium's words, and the city's word for its neighborhoods (Den Haag's "wijk"; else the layer's own)
  const nlOpts = dutch ? JSON.stringify({ ...(flemish ? { be: true } : {}), ...(c.words_nl.hood ? { hood: c.words_nl.hood } : {}) }) : '';
  const nlWords = dutch ? [...(c.words_nl.phrases || []), [words.rule, c.words_nl.rule], [' Tap where you parked for the rules.', ' Tik waar je geparkeerd staat voor de regels.'],
    [`You're on ${c.name}'s map.`, `Je bent op de kaart van ${c.name}.`],
    ...(pub ? [[' Built on the City\'s open data.', ' Gemaakt met de open data van de gemeente.']] : []),
    [words.afterpass, c.words_nl.afterpass], [words.dataNotes, c.words_nl.dataNotes], [words.alerts, c.words_nl.alerts], [words.tagline, c.words_nl.tagline],
    // the credit: in the menu with its period ("…. The posted sign is always the final word."), on the welcome card without
    [c.paidNote, c.words_nl.paidNote], [c.paidAfterpass, c.words_nl.paidAfterpass], [c.discAfterpass, c.words_nl.discAfterpass], [c.credit, c.words_nl.credit],
    [c.credit && c.credit.replace(/\.$/, ''), c.words_nl.credit && c.words_nl.credit.replace(/\.$/, '')],
    // the paid card's zones (segments.json `paid`: Gent's "Red zone"), as the City's signs name them
    ...Object.entries(c.words_nl.zones || {})].filter(([en, t]) => en && t) : [];
  // A city that offers Portuguese (city.json languages 'pt-PT', or Brazil's 'pt-BR', + words_pt: Lisbon), the same way through
  // lib/i18n-pt.js in its dialect; its share texts and calendar events are Portuguese too (CURB_PT.text, the edits below). The paid
  // card's tariffs and zones ("Green tariff · zone 007") are the layer's own rules.
  const ptDialect = (c.languages || []).find((l) => /^pt-(PT|BR)$/.test(l));
  const portuguese = !french && !spanish && !swedish && !dutch && !!ptDialect && c.words_pt;
  const P = c.words_pt || {};
  const ptOpts = portuguese ? JSON.stringify({ dialect: ptDialect, ...(P.hood ? { hood: P.hood } : {}) }) : '';
  const ptWords = portuguese ? [[words.rule, P.rule], [' Tap where you parked for the rules.', ptDialect === 'pt-BR' ? ' Toque onde você estacionou para ver as regras.' : ' Toque onde estacionou para ver as regras.'],
    [`You're on ${c.name}'s map.`, `Está no mapa de ${P.name || c.name}.`], [`You're on ${c.name}'s map,`, `Está no mapa de ${P.name || c.name},`],
    ...(pub ? [[' Built on the City\'s open data.', ' Feito com os dados abertos da Câmara.']] : []),
    [words.afterpass, P.afterpass], [words.dataNotes, P.dataNotes], [words.alerts, P.alerts], [words.tagline, P.tagline],
    [c.paidNote, P.paidNote], [c.paidAfterpass, P.paidAfterpass], [c.mixedAfterpass, P.mixedAfterpass], [c.fineNote, P.fineNote], [c.credit, P.credit], [credit0, (P.credit || '').replace(/\.$/, '')],
    [words.source && `Built on ${words.source}.`, P.source && `Feito com ${P.source}.`], [words.source && cap1(words.source), P.source && cap1(P.source)], [words.source, P.source],
    // the paid card's zones (segments.json `paid`: São Paulo's "Zona Azul by the park: …"), as the City's signs name them
    ...Object.entries(P.zones || {}),
    // the city's own name, wherever the page writes it (the welcome card, the menu, the toasts): Lisboa
    [c.name, P.name]].filter(([en, x]) => en && x) : [];
  // A city that offers German (city.json languages 'de-CH' + words_de: Basel), the same way through lib/i18n-de.js, in Switzerland's
  // words for a Swiss city (the layer's 'de-CH' dialect; 'de-AT', Austria's, for an Austrian city, Vienna; 'de', Germany's, for a city in
  // Germany); its share texts and calendar events are German too (CURB_DE.text, the edits below)
  const german = !french && !spanish && !dutch && (c.languages || []).some((l) => /^de\b/.test(l)) && c.words_de;
  const deDialect = (c.languages || []).find((l) => /^de-(CH|AT)$/.test(l)) || 'de';
  const D = c.words_de || {};
  const deWords = german ? [...(D.phrases || []), [words.rule, D.rule], [`You're on ${c.name}'s map.`, `Du bist auf der Karte von ${D.name || c.name}.`],
    [`You're on ${c.name}'s map,`, `Du bist auf der Karte von ${D.name || c.name},`],
    ...(pub ? [[' Built on the City\'s open data.', D.built || ' Mit den offenen Daten der Stadt.']] : []),
    [words.afterpass, D.afterpass], [words.dataNotes, D.dataNotes], [words.alerts, D.alerts], [words.tagline, D.tagline],
    [c.paidNote, D.paidNote], [c.paidAfterpass, D.paidAfterpass], [c.discAfterpass, D.discAfterpass], [c.fineNote, D.fineNote],
    // (a loading zone's line, and a side paid, then a loading zone's: Vienna's)
    [c.loadingAfterpass, D.loadingAfterpass], [c.mixedAfterpass, D.mixedAfterpass],
    [c.credit, D.credit], [c.credit && c.credit.replace(/\.$/, ''), D.credit && D.credit.replace(/\.$/, '')],
    [words.what && words.tagline && `${c.name} ${words.what}, block by block: ${words.tagline}.`, D.share],
    [words.source && `Built on ${words.source}.`, D.source && `Mit ${D.source}.`], [words.source, D.source],
    // the paid card's zones (segments.json `paid`: Basel's tariff areas and its Blue Zone, Vienna's Parkpickerl lines), as the City names them
    ...Object.entries(D.zones || {}),
    // the city's own name, wherever the page writes it (the welcome card, the menu, the toasts): Wien
    [c.name, D.name]].filter(([en, t]) => en && t) : [];
  // A public city that offers a language also gets a copy of this page in it, at /<id>/<lang> (owner pick 2026-12-26; scripts/cities/
  // city-page-lang.mjs, run below): its title, description and text in the HTML itself, for search engines, which render as en-US
  // and so read these pages in English only. This page stays as it is but for the alternate links both carry (hreflang: en and
  // x-default here, the city's full tag there). A copy's layer must be one this page starts.
  const copies = pub ? copiesOf(c) : [];
  const started = { fr: french, es: spanish, sv: swedish, it: italian, da: danish, cs: czech, nl: dutch, pt: portuguese, de: german };
  for (const { lang } of copies) if (!started[lang]) throw new Error(`city-page ${id}: city.json lists ${lang} but the page does not start lib/i18n-${lang}.js`);
  // A city with a winter rule (city.json `winter`: Madison) gets lib/winter-ui.js: the plate under the day chips, tonight's
  // sides on the map and in the sheet, and alerts that can be on before the City turns the rule on (design A, 2026-10-18).
  const winter = !!c.winter;
  // Montréal's snow loading (data/<id>/snow.json, scripts/cities/montreal-snow.mjs; owner pick 2026-12-10, "Preview map +
  // alerts"): a PREVIEW. The page carries a dormant loader that fetches lib/snow-core.js and lib/snow-ui.js only after
  // /<id>?neige=1 (remembered on the device; ?neige=0 forgets it), and two hooks that do nothing without them (window.SNOW):
  // the card's line in the towSlot and the side's id in a watch's spot. Without the flag the page behaves as before.
  const snow = fs.existsSync(`${ROOT}data/${id}/snow.json`);
  const snowData = snow ? ver(`data/${id}/snow.json`) : '';
  // Blocks swept per weekday, for the day-chip heads-up (weekly rules by weekday; listed dates by their weekday). A winter
  // rule (flag 4) is not a sweep: it closes a side every other night.
  const perDay = [0, 1, 2, 3, 4, 5, 6].map((d) => data.b.filter((b) => b.d.some(([, , rules]) => rules.some((r) => !(r[5] & 4) && (
    r[0] === d || (r[0] === -1 && Array.isArray(r[6]) && r[6].some((iso) => new Date(iso + 'T12:00:00Z').getUTCDay() === d)))))).length);
  // The welcome card's neighborhood list: city.json's, else framed from the blocks' neighborhoods (2nd to 98th percentile)
  // when most blocks name one (a list of the few a partial layer covers would read as the whole city).
  let hoods = c.neighborhoods || null;
  if (!hoods && data.b.filter((b) => b.h).length < 0.8 * data.b.length) hoods = [];
  if (!hoods) {
    const by = data.b.reduce((m, b) => { if (b.h) (m[b.h] ||= []).push(...b.g); return m; }, {});
    hoods = Object.entries(by).filter(([, pts]) => pts.length >= 20).sort(([a], [b]) => a.localeCompare(b)).map(([n, pts]) => {
      const sorted = (k) => pts.map((p) => p[k]).sort((a, b) => a - b), at = (v, q) => v[Math.floor(q * (v.length - 1))];
      const lo = sorted(0), la = sorted(1);
      return { name: n, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
    });
  }
  // An example address for the search hint: a numbered block of the street with the most blocks. Spain, Italy, Denmark and Switzerland
  // write the number after the street ("Carrer de Mallorca, 401", "Via Guelfa, 20", "Istedgade 20", "Rue de Lausanne 12"): a city there
  // takes both orders in its search, and street words left out (lib/city.js looseKey) when the street as typed finds nothing.
  const numberLast = c.region === 'Spain' || c.region === 'Italy' || c.region === 'Denmark' || c.region === 'Switzerland' || c.region === 'Czech Republic';
  const count = data.b.reduce((m, b) => (b.n ? m.set(b.s, (m.get(b.s) || 0) + 1) : m), new Map());
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  const ex = top ? data.b.find((b) => b.s === top[0] && b.n) : null;
  const exNum = ex && (ex.n[0] % 2 ? ex.n[0] : ex.n[0] + 1);
  const example = ex ? (numberLast ? `${ex.s}, ${exNum}` : `${exNum} ${ex.s}`) : (data.b[0] && data.b[0].s) || 'Main St';
  // the search's address forms ("214 Steiner St"; in Spain also "Mallorca 401", "Carrer de Mallorca, 401") as [_, number, street];
  // where no block carries house numbers (Florence) the number is dropped: it can't name a block, so the search shows the street
  const addrForms = numberLast ? 'v.match(/^(\\d{1,5})\\s+(.+)$/)||((x)=>x&&[x[0],x[2],x[1]])(v.match(/^(.+?)[\\s,]+(\\d{1,5})$/))' : 'v.match(/^(\\d{1,5})\\s+(.+)$/)';
  const addrMatch = ex ? addrForms : `((x)=>x&&[x[0],'',x[2]])(${addrForms})`;
  const addrText = numberLast ? "hit.block.s+', '+m[1]" : "m[1]+' '+hit.block.s";
  // the streets a typed name finds: the key as typed, else (Spain) the looser key
  const streetHits = (list, x, key) => numberLast
    ? `((q,lq)=>{const a=${list}.filter(${x}=>PLACE.streetKey(${key}).includes(q));return a.length||!lq?a:${list}.filter(${x}=>PLACE.looseKey(${key}).includes(lq));})(q,PLACE.looseKey(m?m[2]:v))`
    : `${list}.filter(${x}=>PLACE.streetKey(${key}).includes(q))`;
  const rule = words.rule || `Every swept curb in ${name}, colored by its next street sweep.`;
  // What the map is about: street sweeping (every city so far) or another rule (Milwaukee: "night parking", city.json
  // words.what), for the title, descriptions, share text and the words for an empty area. A city with no sweeping has no day
  // chips: they filter sweeps by weekday.
  const what = words.what || 'street sweeping', sweeps = what === 'street sweeping';
  const What = what.replace(/\b\w/g, (ch) => ch.toUpperCase()), Cap = what.charAt(0).toUpperCase() + what.slice(1);
  // A public city: indexed, with its own title, description and JSON-LD; a preview says so.
  const seo = seoWords(c), mapWord = pub ? 'map' : 'preview';
  // The words for an empty area. A city of kinds of curb (city.json `kinds`: Austin) draws only the curbs its data lists, so
  // a blank street there is one the data leaves out, never a free one.
  const empty = c.kinds ? 'No data for these streets. Blank doesn\'t mean free: the posted sign wins.'
    : `${sweeps ? 'No street-sweeping schedule here' : `No ${what} rule here`}. This ${mapWord} covers ${name}.`;
  const ld = { '@context': 'https://schema.org', '@type': 'WebApplication', name: `CURB ${name}`, url,
    applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any (web browser)',
    offers: { '@type': 'Offer', price: '0', priceCurrency: c.currency || 'USD' }, isAccessibleForFree: true,   // city.json currency: EUR in Spain
    description: seo.description, image: `https://curb.guide/og-${id}.png?v=1`,
    areaServed: { '@type': 'City', name: c.region ? `${name}, ${c.region}` : name },
    publisher: { '@type': 'Organization', name: 'CURB', url: 'https://curb.guide/' } };

  // What a map without sweeping shows of each curb (Milwaukee: tonight's side), or the city's own words for it (Toronto:
  // words.tagline, "snow routes and ...")
  const shows = words.tagline || "tonight's side of every curb", showsShort = words.tagline || "tonight's side";
  const alertsWord = words.tagline ? 'with alerts' : 'with an alert the night your side closes';
  // the share card's texts, plain (the card edits below escape them)
  const ogDesc = `${sweeps ? 'Street sweeping block by block, with alerts before the sweeper comes' : `${Cap} block by block, ${alertsWord}`}. From ${words.source || `${name} open data`}.`;
  const twDesc = `${name} ${sweeps ? 'street sweeping block by block, with alerts before the sweeper comes' : `${what} block by block, ${alertsWord}`}.`;
  // The head of the page's copy in the city's language (scripts/cities/city-page-lang.mjs): its title, description and share texts
  // as whole sentences, [english, in the language], the city's own words inside the language's sentence (its name as the language
  // writes it, its tagline, its source: words_<xx>), given to the layer with the city's words. A sentence left in English fails
  // scripts/cities/city-page-lang.test.mjs. Only a public city has a copy.
  const title0 = seo.title.replace(/ \| CURB$/, ''), know = `Know where to park in ${name}`;
  const headPairs = (T) => (pub ? [[title0, T.title], [seo.description, T.description], [ogDesc, T.card], [twDesc, T.tweet], [know, T.know]].filter(([en, x]) => en && x) : []);
  if (french) {
    const nm = F.name || name, topic = sweeps ? 'Nettoyage des rues' : c.kinds ? 'Stationnement' : cap1(F.what || 'stationnement'), topicAt = sweeps ? `${topic} de ${nm}` : `${topic} à ${nm}`;
    // "the City's open data" / "<City> open data", or the city's words for its source (words_fr.source: Brussels's, Geneva's)
    const src = F.source || 'les données ouvertes de la Ville', cardSrc = F.source || `les données ouvertes de ${nm}`, balai = sweeps ? ' avant le passage de la balayeuse' : '';
    frWords.push(...headPairs({
      title: sweeps ? `Carte du nettoyage des rues de ${nm} : les horaires par tronçon` : `Carte du ${c.kinds ? 'stationnement' : F.what || 'stationnement'} à ${nm}`,
      description: `${topicAt}, tronçon par tronçon : ${sweeps ? 'chaque bordure colorée selon son prochain nettoyage' : F.tagline || shows}. Gratuit, avec alertes, à partir ${src.replace(/^les /, 'des ')}.`,
      card: `${topic} tronçon par tronçon, avec alertes${balai}. ${cap1(cardSrc.replace(/^les /, ''))}.`,
      tweet: `${topicAt}, tronçon par tronçon, avec alertes${balai}.`,
      know: `Savoir où ${france ? 'se garer' : 'stationner'} à ${nm}`,
    }));
  }
  if (spanish) {
    const E = c.words_es, blk = spain ? 'tramo a tramo' : 'cuadra por cuadra', park = spain ? 'aparcamiento' : 'estacionamiento';
    const src = E.source || `los datos abiertos ${spain ? 'del Ayuntamiento' : 'de la Ciudad'}`, cardSrc = E.source || `datos abiertos de ${name}`;
    esWords.push(...headPairs({
      title: `Mapa de ${park} de ${name}`,
      description: `Normas de ${park} en ${name}, ${blk}: ${E.tagline || shows}. Gratis, con alertas, a partir de ${src}.`,
      card: `Normas de ${park} ${blk}, con alertas. ${cap1(cardSrc)}.`,
      tweet: `Normas de ${park} en ${name}, ${blk}, con alertas.`,
      know: `Dónde ${spain ? 'aparcar' : 'estacionar'} en ${name}`,
    }));
  }
  if (swedish) {
    const src = sv.source || 'stadens öppna data';
    svWords.push(...headPairs({
      title: `Servicetider i ${name}: karta, sträcka för sträcka`,
      description: `${name}: servicetider, sträcka för sträcka, varje gatukant färgad efter sin nästa servicetid.${c.fine && !words.tagline ? ` En missad servicetid kostar ${c.fine}.` : ''} Gratis, med aviseringar, från ${src}.`,
      card: `Servicetider sträcka för sträcka, med aviseringar innan sopmaskinen kommer. Från ${src}.`,
      tweet: `${name}: servicetider, sträcka för sträcka, med aviseringar innan sopmaskinen kommer.`,
      know: `Vet var du kan parkera i ${name}`,
    }));
  }
  if (italian) {
    const nm = itw.name || name, src = itw.source || 'gli open data del Comune', da = src.replace(/^gli /, 'dagli ').replace(/^(?!dagli )/, 'da ');
    itWords.push(...headPairs({
      title: `Pulizia strade a ${nm}: la mappa, tratto per tratto`,
      description: `${nm}: pulizia strade, tratto per tratto, ogni lato colorato secondo la sua prossima pulizia.${c.fine && !words.tagline ? ` Una pulizia mancata è una multa da ${c.fine}.` : ''} Gratis, con avvisi, ${da}.`,
      card: `Pulizia strade tratto per tratto, con avvisi prima che passi la spazzatrice. ${cap1(da)}.`,
      tweet: `${nm}: pulizia strade, tratto per tratto, con avvisi prima che passi la spazzatrice.`,
      know: `Sai dove parcheggiare a ${nm}`,
    }));
  }
  if (danish) {
    const nm = daw.name || name, src = daw.source || 'kommunens åbne data';
    daWords.push(...headPairs({
      title: `Parkeringsregler i ${nm}: kort, strækning for strækning`,
      description: `Parkeringsregler i ${nm}, strækning for strækning: ${daw.tagline || shows}. Gratis, med påmindelser, fra ${src}.`,
      card: `Parkeringsregler strækning for strækning, med påmindelser. Fra ${src}.`,
      tweet: `Parkeringsregler i ${nm}, strækning for strækning, med påmindelser.`,
      know: `Ved, hvor du må parkere i ${nm}`,
    }));
  }
  if (czech) {
    // Czech declines the city's name: "v Praze" (words_cs.nameLoc); the source stays in the nominative after "Zdroj dat:", as the layer says it
    const csIn = csw.nameLoc ? `v ${csw.nameLoc}` : `ve městě ${csw.name || name}`, src = csw.source || 'otevřená data města';
    csWords.push(...headPairs({
      title: `Mapa pravidel parkování ${csIn}`,
      description: `Pravidla parkování ${csIn}, úsek po úseku: ${csw.tagline || shows}. Zdarma, s upozorněními. Zdroj dat: ${src}.`,
      card: `Pravidla parkování úsek po úseku, s upozorněními. Zdroj dat: ${src}.`,
      tweet: `Pravidla parkování ${csIn}, úsek po úseku, s upozorněními.`,
      know: `Kde parkovat ${csIn}`,
    }));
  }
  if (dutch) {
    const N = c.words_nl, nm = N.name || name, owned = /^(.+?)'s open data$/.exec(words.source || '');   // "Amsterdam's open data" → "de open data van Amsterdam"
    const src = N.source || (owned ? `de open data van ${owned[1]}` : 'de open data van de gemeente');
    nlWords.push(...headPairs({
      title: `Parkeerregels in ${nm}: kaart, straat voor straat`,
      description: `Parkeerregels in ${nm}, straat voor straat: ${N.tagline || shows}. Gratis, met meldingen, uit ${src}.`,
      card: `Parkeerregels straat voor straat, met meldingen. Uit ${src}.`,
      tweet: `Parkeerregels in ${nm}, straat voor straat, met meldingen.`,
      know: `Weet waar je kunt parkeren in ${nm}`,
    }));
  }
  if (portuguese) {
    const nm = P.name || name, br = ptDialect === 'pt-BR', blk = br ? 'quadra por quadra' : 'troço a troço';
    const src = P.source || `os dados abertos da ${br ? 'Prefeitura' : 'Câmara'}`, dos = src.replace(/^os /, 'dos ').replace(/^as /, 'das ');   // "a partir dos dados abertos da EMEL"
    ptWords.push(...headPairs({
      title: `Regras de estacionamento em ${nm}: mapa ${blk}`,
      description: `Regras de estacionamento em ${nm}, ${blk}: ${P.tagline || shows}. Grátis, com alertas, a partir ${dos}.`,
      card: `Regras de estacionamento ${blk}, com alertas. Feito com ${src}.`,
      tweet: `Regras de estacionamento em ${nm}, ${blk}, com alertas.`,
      know: `Saiba onde estacionar em ${nm}`,
    }));
  }
  if (german) {
    const nm = D.name || name, CH = deDialect === 'de-CH', AT = deDialect === 'de-AT', rules = CH ? 'Parkierregeln' : 'Parkregeln', src = D.source || 'den offenen Daten der Stadt';
    deWords.push(...headPairs({
      title: `${rules} in ${nm}: Karte, Abschnitt für Abschnitt`,
      description: `${rules} in ${nm}, Abschnitt für Abschnitt: ${D.tagline || shows}. Gratis, mit Benachrichtigungen, aus ${src}.`,
      card: `${rules} Abschnitt für Abschnitt, mit Benachrichtigungen. Aus ${src}.`,
      tweet: `${rules} in ${nm}, Abschnitt für Abschnitt, mit Benachrichtigungen.`,
      know: AT ? `Wissen, wo Sie in ${nm} parken können` : `Wissen, wo du in ${nm} ${CH ? 'parkieren' : 'parken'} kannst`,
    }));
  }
  // A city with no parking rules that are not sweeps (flag 32: Toronto's North York night ban): its alerts keep the flag,
  // and the page says "no parking" where it would say swept
  const bans = data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => r[5] & 32))), flagMask = (bans ? 61 : 29) | (permits ? 256 : 0) | (loading ? 1024 : 0);
  const zones = !!(c.winter && c.winter.nightly && c.winter.nightly.zones);   // closures by zone (Trois-Rivières)
  // no sweeping at all, only no parking and declared rules (Toronto; not Chicago, whose winter ban sits beside its sweeps)
  const onlyBans = (bans || !!(c.winter && c.winter.declared)) && data.b.every((b) => b.d.every(([, , rules]) => rules.every((r) => r[5] & 36)));
  // no sweeping at all in a city of kinds of curb: its rules are paid, time limited or no parking hours (Lisbon, Barcelona, Paris,
  // Amsterdam; not Sydney, whose Chatswood has sweeping bans)
  const sweepless = !!c.kinds && !data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => !(r[5] & (4 | 32 | 128 | 512)))));
  // The credit line a City asks for (Toronto: its Open Government Licence), in the menu and the welcome card
  const credit = c.credit || '';

  // the menu's heading, the city's name: on a page in three languages, its name in each (words_fr.name, words_nl.name: "Bruxelles",
  // "Brussel"), the page's own shown by the style below
  const cityHead = threeLangs && F.name && c.words_nl.name ? [['en', name], ['fr', F.name], ['nl', c.words_nl.name]].map(([l, n]) => `<span lang="${l}" data-no-i18n>${esc(n)}</span>`).join('') : esc(name);
  // the ⓘ menu's language items: each names its language in that language. A page in three languages lists all three, French, Dutch,
  // English, its own hidden (the style above, by <html lang>); the started layer names English (#imLang) as before
  const langItem = (lid, attr, tx) => `        <button class="im-item" id="${lid}" role="menuitem" data-no-i18n${attr}>
          <span class="im-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/></svg></span>
          <span class="im-tx">${tx}</span>
        </button>
`;
  const langItems = threeLangs ? langItem('imLangFr', ' data-lang="fr"', '<b>Français</b><small>Voir la carte en français</small>')
    + langItem('imLangNl', ' data-lang="nl"', '<b>Nederlands</b><small>Bekijk de kaart in het Nederlands</small>')
    + langItem('imLang', ' data-lang="en"', '<b>English</b><small>See the map in English</small>') : '';

  const edits = [
    // ---- head --------------------------------------------------------------------------------------
    ['title + noindex', '<title>SF Street Cleaning Map: When Tickets Actually Land | CURB</title>', pub ? `<title>${esc(seo.title)}</title>`
      : `<title>${esc(name)} ${sweeps ? 'Street Cleaning' : esc(What)} Map (preview) | CURB</title>\n<meta name="robots" content="noindex">`],
    ['description', /<meta name="description" content="[^"]*">/, pub ? `<meta name="description" content="${esc(seo.description)}">`
      : `<meta name="description" content="${esc(name)} ${sweeps ? 'street sweeping, block by block: every swept curb colored by its next sweep' : `${esc(what)}, block by block: ${esc(shows)}`}, from ${source || "the City's open data"}. A CURB preview.">`],
    ['canonical', '<link rel="canonical" href="https://curb.guide/">', `<link rel="canonical" href="${url}">${copies.length ? '\n' + alternates(id, copies) : ''}`],
    ['no SF app schema', /<script type="application\/ld\+json">[\s\S]*?<\/script>\n/, pub ? `<script type="application/ld+json">\n${jsonLd(ld)}\n</script>\n` : ''],
    // Safari's App Store banner offers the San Francisco app: not on a city's page (its links are hidden below too)
    ['no SF app banner', '<meta name="apple-itunes-app" content="app-id=6780998238">\n', ''],
    ['card titles', 'Know where to park in SF', `Know where to park in ${esc(name)}`, 2],
    ['card description', '<meta property="og:description" content="Street parking rules block by block: sweeping schedules, permit zones & move-your-car alerts. From SF open data.">',
      `<meta property="og:description" content="${esc(ogDesc)}">`],
    ['card description (X)', '<meta name="twitter:description" content="Street parking rules block by block: sweeping schedules, permit zones & move-your-car alerts.">',
      `<meta name="twitter:description" content="${esc(twDesc)}">`],
    ['card url', '<meta property="og:url" content="https://curb.guide/">', `<meta property="og:url" content="${url}">`],
    ['card image', '<meta property="og:image" content="https://curb.guide/og.png?v=3">', `<meta property="og:image" content="https://curb.guide/og-${id}.png?v=1">`],
    ['card image words', '<meta property="og:image:alt" content="CURB: SF street parking map with green, amber and red curb lines showing sweeping status">',
      `<meta property="og:image:alt" content="CURB ${esc(name)}: Know where to park in ${esc(name)}">`],
    ['card image (X)', '<meta name="twitter:image" content="https://curb.guide/og.png?v=3">', `<meta name="twitter:image" content="https://curb.guide/og-${id}.png?v=1">`],
    ['card image words (X)', '<meta name="twitter:image:alt" content="CURB: SF street parking map with colored curb lines">',
      `<meta name="twitter:image:alt" content="CURB ${esc(name)}: Know where to park in ${esc(name)}">`],
    ['info button words', 'data-tip="Alerts, guide, tickets &amp; about"', 'data-tip="Alerts, guide &amp; about"'],
    // ---- body: words and menus ---------------------------------------------------------------------
    ['h1', /<h1 class="srh">[^<]*<\/h1>/, pub ? `<h1 class="srh">${esc(name)} ${esc(seo.term)} map: ${sweeps ? 'the next sweep' : esc(showsShort)} on every block, with alerts</h1>`
      : `<h1 class="srh">${esc(name)} ${sweeps ? 'street cleaning map: sweeping schedules' : `${esc(what)} map: ${esc(showsShort)}`} by block (a CURB preview)</h1>`],
    ['map label', '<main id="map" aria-label="San Francisco parking map">', `<main id="map" aria-label="${esc(name)} parking map">`],
    // SF's group (owner, 2026-11-30, "Cities up, SF grouped"): here the city's own, its rules page and its neighborhood list
    ['SF pages → the city\'s', /<div class="im-sec" role="presentation">San Francisco<\/div>[\s\S]*?<a class="im-item" href="\/tickets" role="menuitem">[\s\S]*?<\/a>/,
      `<div class="im-sec" role="presentation">${cityHead}</div>` + (pub ? `
        <a class="im-item" href="/${id}/about" role="menuitem">
          <span class="im-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg></span>
          <span class="im-tx"><b>Rules &amp; holidays</b><small>How ${esc(c.kinds ? 'parking' : seo.term)} works in ${esc(name)}</small></span>
        </a>` : '') + (hoods.length ? `
        <button class="im-item" id="imHoods" role="menuitem">
          <span class="im-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-5.2-7-11a7 7 0 0 1 14 0c0 5.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg></span>
          <span class="im-tx"><b>${esc(cap1(hood))}s</b><small>${sweeps ? 'Street cleaning' : esc(Cap)} by ${esc(name)} ${esc(hood)}</small></span>
        </button>` : '')],
    ['menu footer link', '<a href="https://datasf.org" target="_blank" rel="noopener">SF open data</a>', `<a href="${esc(portal)}" target="_blank" rel="noopener">${source ? source.charAt(0).toUpperCase() + source.slice(1) : `${esc(name)} open data`}</a>`],
    ['menu footer', 'Built on SF open data (DataSF). The posted sign is always the final word.',
      `${credit ? esc(credit.replace(/\.?$/, '.')) : `Built on ${source || `${esc(name)} open data`}.`} The posted sign is always the final word.`],
    // no layers yet: SF's four tiles and its permit areas are hidden (their handlers are SF code), and so is the button
    // that opens them, which would open an empty panel (2026-11-11). The button over it for the saved car stays.
    ['no layers button', '<button class="layersbtn" id="layersBtn" aria-expanded="false"', '<button class="layersbtn" id="layersBtn" style="display:none" aria-expanded="false"'],
    ['no permit tile', '<button class="ltile" id="rppToggle" aria-pressed="false">', '<button class="ltile" id="rppToggle" aria-pressed="false" style="display:none">'],
    ['no loading tile', '<button class="ltile" id="loadToggle" aria-pressed="false">', '<button class="ltile" id="loadToggle" aria-pressed="false" style="display:none">'],
    ['no meter tile', '<button class="ltile" id="meterToggle" aria-pressed="false">', '<button class="ltile" id="meterToggle" aria-pressed="false" style="display:none">'],
    ['no truck routes', '<button class="ltile" id="routeToggle" aria-pressed="false">', '<button class="ltile" id="routeToggle" aria-pressed="false" style="display:none">'],
    ['no layer tiles heading', '<div class="lp-sec">Map details</div>', '<div class="lp-sec" style="display:none">Map details</div>'],
    ['no permit areas', '<div class="lp-sec">Permit areas</div>\n    <div class="arearow">', '<div class="lp-sec" style="display:none">Permit areas</div>\n    <div class="arearow" style="display:none">'],
    ['welcome', /<p>You're on San Francisco's map:[\s\S]*?<\/p>/, pub ? `<p>You're on ${esc(name)}'s map. ${esc(rule)} Tap where you parked for the rules.</p>`
      : `<p>You're on ${esc(name)}'s map, <b>a preview</b>. ${esc(rule)} Tap where you parked for the rules.</p>`],
    // folded (owner, 2026-11-30: the welcome card shouldn't list every neighborhood); the menu's Neighborhoods opens it
    // a public city's street pages (scripts/cities/city-hoods.mjs, /<id>/n) are linked from here too
    ['neighborhoods', /<!-- hoods:start[\s\S]*?<!-- hoods:end -->/, (hoods.length ? `<details class="whoods"><summary>${esc(name)} ${esc(hood)}s</summary><ul>`
      + hoods.map((h) => `<li><a href="/${id}?bbox=${h.bbox}" data-bbox="${h.bbox}">${esc(h.name)}</a></li>`).join('') + '</ul></details>' : '')
      + (pub ? `<a class="whoodlink" href="/${id}/n">${esc(name)}, street by street →</a>` : '')],
    ['neighborhood links frame the map', "  if(!EMBED&&!onboarded())setTimeout(()=>{try{localStorage.setItem('curbOnboarded','1');}catch(_){}},0);\n})();\n", `  if(!EMBED&&!onboarded())setTimeout(()=>{try{localStorage.setItem('curbOnboarded','1');}catch(_){}},0);
})();
${hoods.length ? `document.getElementById('imHoods').onclick=()=>{ closeInfoMenu(); showWelcome(); const d=document.querySelector('.whoods'); if(d){ d.open=true; d.scrollIntoView({block:'nearest'}); } };
document.querySelector('.whoods')?.addEventListener('click',e=>{
  const a=e.target.closest('a[data-bbox]'); if(!a)return;
  e.preventDefault(); markOnboarded(); userPicked();
  const [w,s,ea,n]=a.dataset.bbox.split(',').map(Number); map.fitBounds([[s,w],[n,ea]],{padding:[18,18]});
});
` : ''}`],
    ['welcome footer', /<p class="wfoot">[\s\S]*?<\/p>/,
      credit ? `<p class="wfoot">Free, no account. <a href="${esc(c.creditUrl || portal)}" target="_blank" rel="noopener">${esc(credit.replace(/\.$/, ''))}</a>. The posted sign always wins.</p>`
        : `<p class="wfoot">Free, no account. Built on <a href="${esc(portal)}" target="_blank" rel="noopener">${source || `${esc(name)}'s open data`}</a>. The posted sign always wins.</p>`],
    // ---- scripts: the city's time core and data (lib/city.js) -----------------------------------------
    ['load the city', '<script src="/lib/sweep-core.js?v=9"></script>',
      `<script src="/lib/sweep-core.js?v=9"></script>\n<script>window.CURB_CITY=${js(id)};</script>\n<script src="/lib/city-configs.js?v=${CONFIGS_V}"></script>\n<script src="/lib/city.js?v=${CITY_V}"></script>`
      + (winter ? `\n<script src="/lib/winter-ui.js?v=${WINTER_V}"></script>` : '')
      // a page in French, Dutch and English (Brussels): the stored choice (localStorage curbLang), else the browser's first language
      // when it is Dutch or English, else French; each layer's own pick agrees, so only the page's language's layer is started
      + (threeLangs ? `\n<script>window.CURB_LANG=(function(){var v='';try{v=localStorage.getItem('curbLang')||'';}catch(_){}if(v==='fr'||v==='nl'||v==='en')return v;var n=String(navigator.language||'');return /^nl\\b/i.test(n)?'nl':/^en\\b/i.test(n)?'en':'fr';})();`
        + `document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-lang]');if(!b)return;try{localStorage.setItem('curbLang',b.getAttribute('data-lang'));}catch(_){}location.reload();});</script>`
        + `\n<style>html[lang="fr"] #imLangFr,html[lang^="nl"] #imLangNl,html[lang^="en"] #imLang,.im-sec>[lang]{display:none}`
        + `html[lang^="en"] .im-sec>[lang="en"],html[lang="fr"] .im-sec>[lang="fr"],html[lang^="nl"] .im-sec>[lang="nl"]{display:inline}</style>` : '')
      + (french ? `\n<script src="/lib/i18n-fr.js?v=${FR_V}"></script>\n<script>window.CURB_FR&&${threeLangs ? "CURB_LANG==='fr'&&" : ''}CURB_FR.startI18n(${JSON.stringify(frWords).replace(/</g, '\\u003c')}${swiss ? ",'fr-CH'" : france ? ",'fr-FR'" : ''});</script>` : '')
      + (spanish ? `\n<script src="/lib/i18n-es.js?v=${ES_V}"></script>\n<script>window.CURB_ES&&CURB_ES.startI18n(${JSON.stringify(esWords).replace(/</g, '\\u003c')}${spain ? ",'es-ES'" : ''});</script>` : '')
      + (british ? `\n<script src="/lib/i18n-gb.js?v=${GB_V}"></script>\n<script>window.CURB_GB&&CURB_GB.startI18n(${aussie ? JSON.stringify(gbOpts.phrases).replace(/</g, '\\u003c') + ",{dialect:'en-AU'}" : '[]'});</script>` : '')
      // (the City's own word for its rule, city.json words_sv.terms: Malmö's miljöparkering where the layer says servicetid, and
      // words_sv.fact, the card's short label for it)
      + (swedish ? `\n<script src="/lib/i18n-sv.js?v=${SV_V}"></script>\n<script>window.CURB_SV&&CURB_SV.startI18n(${JSON.stringify(svWords).replace(/</g, '\\u003c')}${sv.terms ? ',' + JSON.stringify({ terms: sv.terms, fact: sv.fact }) : ''});</script>` : '')
      + (dutch ? `\n<script src="/lib/i18n-nl.js?v=${NL_V}"></script>\n<script>window.CURB_NL&&${threeLangs ? "CURB_LANG==='nl'&&" : ''}CURB_NL.startI18n(${JSON.stringify(nlWords).replace(/</g, '\\u003c')},${nlOpts});</script>` : '')
      + (italian ? `\n<script src="/lib/i18n-it.js?v=${IT_V}"></script>\n<script>window.CURB_IT&&CURB_IT.startI18n(${JSON.stringify(itWords).replace(/</g, '\\u003c')});</script>` : '')
      + (portuguese ? `\n<script src="/lib/i18n-pt.js?v=${PT_V}"></script>\n<script>window.CURB_PT&&CURB_PT.startI18n(${JSON.stringify(ptWords).replace(/</g, '\\u003c')},${ptOpts});</script>` : '')
      + (danish ? `\n<script src="/lib/i18n-da.js?v=${DA_V}"></script>\n<script>window.CURB_DA&&CURB_DA.startI18n(${JSON.stringify(daWords).replace(/</g, '\\u003c')});</script>` : '')
      + (german ? `\n<script src="/lib/i18n-de.js?v=${DE_V}"></script>\n<script>window.CURB_DE&&CURB_DE.startI18n(${JSON.stringify(deWords).replace(/</g, '\\u003c')},'${deDialect}');</script>` : '')
      + (czech ? `\n<script src="/lib/i18n-cs.js?v=${CS_V}"></script>\n<script>window.CURB_CS&&CURB_CS.startI18n(${JSON.stringify(csWords).replace(/</g, '\\u003c')});</script>` : '')
      + (snow ? `\n<script>(function(){var q=new URLSearchParams(location.search).get('neige'),on;try{if(q==='1')localStorage.setItem('curbNeige','1');if(q==='0')localStorage.removeItem('curbNeige');on=localStorage.getItem('curbNeige')==='1';}catch(_){on=q==='1';}`
        + `if(!on)return;window.SNOW_DATA_V=${js(snowData)};['/lib/snow-core.js?v=${SNOW_V}','/lib/snow-ui.js?v=${SNOW_V}'].forEach(function(s){var e=document.createElement('script');e.src=s;e.async=false;document.head.appendChild(e);});})();</script>` : '')],
    ['the language item', '        <button class="im-item" id="imAlerts" role="menuitem">', (threeLangs ? langItems
      : french || spanish || swedish || dutch || italian || portuguese || danish || german || czech ? langItem('imLang', '', french ? '<b>Français</b><small>Voir la carte en français</small>' : swedish ? '<b>Svenska</b><small>Se kartan på svenska</small>'
        : italian ? '<b>Italiano</b><small>Vedi la mappa in italiano</small>' : dutch ? '<b>Nederlands</b><small>Bekijk de kaart in het Nederlands</small>'
        : danish ? '<b>Dansk</b><small>Se kortet på dansk</small>' : czech ? '<b>Čeština</b><small>Zobrazit mapu v češtině</small>' : portuguese ? '<b>Português</b><small>Ver o mapa em português</small>' : german ? '<b>Deutsch</b><small>Karte auf Deutsch ansehen</small>' : '<b>Español</b><small>Ver el mapa en español</small>') : '') + '        <button class="im-item" id="imAlerts" role="menuitem">'],
    ['retry it like the time core', "if(!window.nextSweep)again('script[src^=\"/lib/sweep-core.js\"]');}",
      "if(!window.nextSweep)again('script[src^=\"/lib/sweep-core.js\"]');\nif(window.nextSweep&&!window.CITY_CONFIGS)again('script[src^=\"/lib/city-configs.js\"]');\nif(window.nextSweep&&!window.PLACE)again('script[src^=\"/lib/city.js\"]');}"],
    ['fail without it', 'if(!window.L||!window.nextSweep){', 'if(!window.L||!window.nextSweep||!window.PLACE){'],
    // ---- basemap: no PNG tiles (thousands of files a city) and never CARTO (its keyless tiles say "API KEY REQUIRED") --
    ['basemap: no raster tiles', "const SELF_BASEMAP='/basemap/parchment/{z}/{x}/{y}.png';", "const SELF_BASEMAP='';  // this city has no PNG tiles: addCityBasemap draws its vector file"],
    ['basemap: drawn live', '(async function initBasemap(){\n  if(SELF_BASEMAP){ addSelfBasemap(); return; } // self-hosted parchment raster ($0)',
      `// The city's basemap: the parchment style SF's tiles are baked from (basemap/cities/style.json), drawn live by MapLibre
// from the city's one vector file (scripts/cities/basemap-city.mjs). It loads after the curbs; without WebGL or the
// libraries the map keeps its paper and the curbs.
const CITY_BASEMAP=${js(bm ? `/basemap/cities/${id}.pmtiles?v=${bm.build}${bm.rev ? '-' + bm.rev : ''}` : '')};
function addCityBasemap(){
  const load=(src)=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('could not load '+src));document.head.appendChild(s);});
  return load(${js(MAPLIBRE)})
    .then(()=>Promise.all([load(${js(PMTILES)}),load(${js(MAPLIBRE_LEAFLET)}),fetch('/basemap/cities/style.json?v=${STYLE_V}').then(r=>r.json())]))
    .then(([,,style])=>{
      const protocol=new pmtiles.Protocol();maplibregl.addProtocol('pmtiles',protocol.tile);
      style.sources.protomaps.url='pmtiles://'+new URL(CITY_BASEMAP,location.href).href;
      L.maplibreGL({style,interactive:false,attribution:'&copy; OpenStreetMap &copy; Protomaps'}).addTo(map);
    }).catch(e=>console.warn('basemap:',e&&e.message));
}
(async function initBasemap(){
  if(CITY_BASEMAP)addCityBasemap();
  return; // never the Google/CARTO path below`],
    ['basemap origins', '<link rel="preconnect" href="https://a.basemaps.cartocdn.com" crossorigin>', '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>'],
    ['basemap origins, 2', '<link rel="preconnect" href="https://a.basemaps.cartocdn.com">', '<link rel="preconnect" href="https://protomaps.github.io" crossorigin>'],
    ['start in the city', '.setView([37.7749,-122.4194],15);', '.setView(PLACE.CENTER,PLACE.ZOOM);'],
    ['blocks from the static file', /async function loadViewport\(\)\{[\s\S]*?\n\}\n(?=\n\/\* ---------- citywide overview)/, `async function loadViewport(){
  const z=map.getZoom(), hint=document.getElementById('hint');
  if(z<MIN_ZOOM_DATA){enterOverviewMode(true);return;}
  const b=map.getBounds().pad(0.15);
  const my=++fetchTok;
  // The city's blocks are one static file (docs/multi-city/city-build.md), filtered here instead of a DataSF query.
  let blocks;
  try{ blocks=await PLACE.load(); }
  catch(e){ if(my===fetchTok){ toast("Couldn't load the curbs. Pan and try again."); curbReport('data-load', String((e&&e.message)||e)); } return; }
  if(my!==fetchTok)return;
  if(!placeRanges){ placeRanges=true; blocks.forEach(x=>{ if(x.n)rangeCache[x.c]={lo:x.n[0],hi:x.n[1]}; }); }
  const data=PLACE.rowsIn(blocks,b.getWest(),b.getSouth(),b.getEast(),b.getNorth());
  if(placeSides(data)>SEG_CAP){enterOverviewMode(false);return;}  // SF's cap, in curb sides: a wide z15 window stays on the overview
  ovMode=false;
  if(map.hasLayer(overviewLayer)){ovrDrawTok++;map.removeLayer(overviewLayer);}
  hint.style.opacity='0';hint.style.visibility='hidden';
  lastRows=data; segBounds=b;
  if(!data.length&&!noCovToasted){noCovToasted=true; toast(${js(empty)});}
  drawSegments(data);
  tryPendingOpen();
}
let placeRanges=false;
// SF's cap counts rows, about one per curb side there; a city with several rules a side counts sides.
const placeSides=rows=>new Set(rows.map(r=>r.cnn+r.cnnrightleft)).size;
`],
    ['overview from the same file', /async function ensureOverview\(\)\{[\s\S]*?return OVR;\n\}/, `async function ensureOverview(){
  if(OVR)return OVR;
  OVR=PLACE.overview(await PLACE.load());
  return OVR;
}`],
    ['overview draws real lines', 'L.polyline([b.a,b.z],{renderer:overviewRenderer,', 'L.polyline(b.g,{renderer:overviewRenderer,'],
    ['house numbers from the file', /async function fillRange\(cnn\)\{[\s\S]*?\n\}\n/, `async function fillRange(cnn){
  const el=document.getElementById('rangeSlot');
  if(el&&cnn&&rangeCache[cnn])el.textContent=fmtRange(cnn);
}
`],
    ['no SF ticket, sweeper or route files', /loadEnforcement\(\);[^\n]*\nloadSweeps\(\);[^\n]*\nloadRoutes\(\);[^\n]*\n/, ''],
    ['no SF hill file', /loadGrades\(\);[^\n]*\n/, ''],
    ['no SF hill words', '<script src="/lib/hill.js?v=3"></script>\n', ''],
    // the temporary no-parking line: DataSF, SF only; a city with its Council's suspensions (Camden) or its City's temporary bans
    // (Gent) reads those instead
    ['no SF tow words', '<script src="/lib/tow.js?v=2"></script>\n', susp ? `<script src="/lib/${susp}.js?v=${ver(`lib/${susp}.js`)}"></script>\n` : ''],
    ['no SF tow permits', '  loadTow(group.cnn);\n', susp ? '  loadTow(group.cnn);\n' : ''],
    ['no SF ticket history words', '<script src="/lib/tickets.js?v=1"></script>\n', ''],
    ['no SF schedule fixes', '<script src="/lib/sf-fixes.js?v=3"></script>\n', ''],
    ['no SF meter or permit lookups in the sheet', '  loadMeterBlock(active.latlngs, group.cnn);\n  loadRppBlock(active.latlngs, active.mid, group.cnn);\n', ''],
    ['no SF permit-area list', "buildAreaDrop(document.getElementById('areaDropPanel'),'Browse an area…');", ''],
    ['no SF permit-area fetch', /  \(async\(\)=>\{\n    try\{\n      const r=await fetch\(RPP\+`\?\$select=rpparea1,count\(\*\) as n[\s\S]*?\}\)\(\);\n/, ''],
    // ---- rules on listed dates (Chicago, Saint Paul, Norfolk…): the next date where SF shows the weekday ---------
    ['a listed date in the badge', "function dayTag(r){return isHolidayRow(r)?'HOLIDAYS':",
      "function dayTag(r){if(Array.isArray(r.dates)){const n=nextSweep(r);return n?(MONLBL[n.mo-1]+' '+n.da).toUpperCase():'NO MORE DATES';}return isHolidayRow(r)?'HOLIDAYS':"],
    ['no week boxes for listed dates', "${allW||hol?'':`<div class=\"weeks\">${wkHtml}</div>`}", "${allW||hol||r.dates?'':`<div class=\"weeks\">${wkHtml}</div>`}"],
    ['the dates after the next one', "${ns.holiday?'holiday schedule':_ban?_banWords:freqLabel(_aw)}", "${ns.holiday?'holiday schedule':_ban?_banWords:_ar.dates?datesAfter(_ar,ns):freqLabel(_aw)}"],
    ['dates after: words', 'function freqLabel(weeks){', `// the city's date today ("YYYY-MM-DD"): an alert carries a listed rule's dates from today on, a year of them fits
function todayISO(){const p=sfTodayParts();return p.y+'-'+String(p.mo).padStart(2,'0')+'-'+String(p.da).padStart(2,'0');}
// a rule on listed dates: the dates after this one ("then Nov 2 and Nov 16"), or that it is the last
function datesAfter(r,ns){const iso=ns.y+'-'+String(ns.mo).padStart(2,'0')+'-'+String(ns.da).padStart(2,'0');
  const later=r.dates.filter(d=>d>iso).slice(0,2).map(d=>MONLBL[+d.slice(5,7)-1]+' '+(+d.slice(8,10)));
  return later.length?'then '+later.join(' and '):'the last date posted';}
function freqLabel(weeks){`],
    // (a city whose closures go by zone, Trois-Rivières: each rule carries its block's zone, row.zone, so the alert server knows
    // which nights are this street's: lib/city.js nightApplies)
    ['alerts carry dates and the holiday flag', "holidays:r.holidays||'0',...(r.months?{months:r.months}:{})});",
      `holidays:r.holidays||'0',...(r.months?{months:r.months}:{}),...(r.dates?{dates:r.dates.filter(d=>d>=todayISO())}:{}),...(r.flags&${flagMask}?{flags:r.flags&${flagMask}}:{})${zones ? ',...(r.zone?{zone:r.zone}:{})' : ''}${seasonDays ? ',...(r.season?{season:r.season}:{})' : ''}});`],
    // ---- the block sheet ----------------------------------------------------------------------------
    ['season and fine instead of the SF re-park rule',
      "${_soon?`<div class=\"afterpass\">Once the sweeper has passed, you can re-park here, even before the posted window ends. <a href=\"https://www.sfmta.com/getting-around/drive-park/how-avoid-parking-tickets\" target=\"_blank\" rel=\"noopener\">SFMTA rule ↗</a></div>`:''}",
      (bans ? '<div class="afterpass">' : seasonDays ? "<div class=\"afterpass\">${PLACE.seasonText(_ar&&_ar.months,_ar&&_ar.season)?'Swept '+PLACE.seasonText(_ar.months,_ar.season)+'. ':''}"
        : "<div class=\"afterpass\">${PLACE.seasonText(_ar&&_ar.months)?'Swept '+PLACE.seasonText(_ar.months)+'. ':''}")
        // a city with paid sides can give them their own line (city.json paidAfterpass: Mar del Plata's fine for not
        // paying), so its no parking sides don't read about paying; one whose line is its permit hours' can give the other sides
        // theirs (noPermitAfterpass: Camden's Blue Badge, car club and loading bays, and its sides for permit holders at every
        // hour, which have no "outside the hours"); a side paid, then for permit holders only (`_mix`, the mixed edits) reads its
        // own (city.json mixedAfterpass), after the paid line in its paid hours
        // (a city with no paid sides and lines of its own for its other kinds, Casey's no stopping, time limited and loading zone sides,
        // reads them the same way, with no paid line)
        + (c.paidAfterpass || c.discAfterpass || c.noStopAfterpass || (loading && c.loadingAfterpass) ? "${" + (mixed && c.mixedAfterpass ? "_mix?`${_kind==='paid'?`" + tpl(c.paidAfterpass) + " `:''}" + tpl(c.mixedAfterpass) + '`:' : '')
          + (c.paidAfterpass ? "_kind==='paid'?`" + tpl(c.paidAfterpass) + '`:' : '')
          // a Blue Zone side's own line (city.json discAfterpass: Basel's disc and its fine)
          + (c.discAfterpass ? "_kind==='disc'?`" + tpl(c.discAfterpass) + '`:' : '')
          // a free side's own line (city.json freeAfterpass: Geneva's, whose words.afterpass is its yellow boxes')
          + (c.freeAfterpass ? "_kind==='free'?`" + tpl(c.freeAfterpass) + '`:' : '')
          // a no stopping side's own line (city.json noStopAfterpass: Brisbane's yellow lines, whose words.afterpass is its clearways')
          + (c.noStopAfterpass ? "_kind==='nostop'?`" + tpl(c.noStopAfterpass) + '`:' : '')
          // a loading zone's own line while its rule is the side's (city.json loadingAfterpass: Perth's, whose words.afterpass is its
          // clearways')
          + (loading && c.loadingAfterpass ? "isLoadingRow(active.row)?`" + tpl(c.loadingAfterpass) + '`:' : '')
          // a side whose rules are all sweeps gets its own line (city.json sweepAfterpass: Sydney's Chatswood sweeping bans, whose
          // words.afterpass is its clearways')
          + (c.sweepAfterpass ? "!_kind&&!active.rows.some(r=>r.flags&32)?`" + tpl(c.sweepAfterpass) + '`:' : '')
          // a side whose rules list dates gets the city's line for them (city.json datedAfterpass: Strasbourg's Christmas market)
          + (c.datedAfterpass ? "active.rows.some(r=>r.dates)?`" + tpl(c.datedAfterpass) + '`:' : '')
          + (c.noPermitAfterpass ? "_kind||!active.rows.some(r=>r.flags&256)?`" + tpl(c.noPermitAfterpass) + '`:' : '') + '`' + tpl(words.afterpass || '') + '`}'
          // a city with a side-switching rule beside another (city.json words.winterAfterpass: Buffalo's alternate parking beside
          // its bus route ban): each side reads its own rule's line, a side with both reads both
          : words.winterAfterpass ? "${active.rows.some(PLACE.isWinterRule)?`" + tpl(words.winterAfterpass) + "`:''}"
            + "${active.rows.some(PLACE.isWinterRule)&&active.rows.some(r=>!PLACE.isWinterRule(r))?' ':''}"
            + "${active.rows.some(r=>!PLACE.isWinterRule(r))?`" + tpl(words.afterpass || '') + "`:''}"
          : tpl(words.afterpass || (c.fine ? `Usually a ${c.fine} ticket.` : '')))
        // where the side's rules come from, and how old they are (city.json srcAfterpass, by the side's sources, segments.json d[3]:
        // Sydney's "Clearway hours from Transport for NSW's 2018 data: the sign on the street wins.")
        + (c.srcAfterpass ? "${((active.rows.find(r=>r.src)||{}).src||[]).map(k=>' '+(" + srcLines + "[k]||'')).join('')}" : '')
        + '</div>'],
    ['data notes', /<p>\$\{ae\?'"Ticketed" times[\s\S]*?Schedules live from DataSF\.<\/p>/,
      `<p>${tpl(words.dataNotes || `Sweeping schedules come from ${name}'s open data.`)} ${words.alerts ? tpl(words.alerts) : `${sweeps ? 'Sweep alerts' : 'Alerts'} and calendar reminders run on ${tpl(name)} time: ${sweeps ? 'an overnight sweep gets' : 'a night your side closes gets'} one alert around 9 PM the evening before.`}</p>`],
    // ---- sweep alerts: the shared sender, each spot with its city (lib/cities.js) --------------------------------
    ['this page is the city', "const CITY='sf', WATCH_AGES={boston:165*864e5}, CITY_NAME={sf:'San Francisco',boston:'Boston'}, CITY_PAGE={sf:'/',boston:'/boston'};",
      `const CITY=${js(id)}, WATCH_AGES={boston:165*864e5,[${js(id)}]:165*864e5}, CITY_NAME={sf:'San Francisco',boston:'Boston',[${js(id)}]:${js(name)}}, CITY_PAGE={sf:'/',boston:'/boston',[${js(id)}]:${js('/' + id)}};`],
    // ---- block ids: a city's own ids can carry letters and dashes (San Diego "SS-018818"), SF's are digits ------------
    ['alert curbs: the city\'s ids', "const cnns=[...new Set(list.map(a=>a.cnn).filter(c=>/^\\d{1,12}$/.test(c)))];",
      "const cnns=[...new Set(list.map(a=>String(a.cnn||'')).filter(c=>/^[A-Za-z0-9_.:-]{1,40}$/.test(c)))];"],
    ['show on map: the city\'s ids', "if(!/^\\d{1,12}$/.test(a.cnn))return;", "if(!/^[A-Za-z0-9_.:-]{1,40}$/.test(String(a.cnn||'')))return;"],
    ['shared links: the city\'s ids', "const m=location.search.match(/[?&]b=(\\d+)/); if(!m)return;\n  openCurb(m[1],QS.get('side')||'');",
      "const b=QS.get('b'); if(!b||!/^[A-Za-z0-9_.:-]{1,40}$/.test(b))return;\n  openCurb(b,QS.get('side')||'');"],
    ['alert curbs from the file', /  const where=`cnn in\(\$\{cnns\.map[\s\S]*?const rows=\(window\.applySweepFixes\|\|\(x=>x\)\)\(await r\.json\(\)\), now=new Date\(\), out=\{\};/,
      '  const rows=(await PLACE.load()).filter(b=>cnns.includes(String(b.c))).flatMap(PLACE.rowsOf), now=new Date(), out={};'],
    ['no SF ticket file for the alerts panel', "    await loadEnforcement();  // the ticket-time tip rides in each spot, as from a sheet\n", ''],
    ['iPhone: Home Screen alerts', '<p style="font-size:13.5px;color:var(--ink-soft);line-height:1.45">The free CURB app for iPhone turns on alerts with one tap.</p>\n    <a class="btn ios-get" id="iosGet" href="https://apps.apple.com/app/id6780998238" target="_blank" rel="noopener">Get the free iPhone app</a>\n    <a class="ios-play" id="iosPlay" href="/android">Android beta: join on Google Play</a>\n    <p class="ios-or">Or add this site to your Home Screen:</p>',
      '<a class="btn ios-get" id="iosGet" href="https://apps.apple.com/app/id6780998238" hidden>Get the free iPhone app</a>\n    <p class="ios-or">Add this map to your Home Screen to get alerts on iPhone:</p>'],
    ['iPhone panel card: Home Screen', "Alerts need the app</b><p>Safari on iPhone can't show CURB's alerts. Get the free app, or add this site to your Home Screen.</p><a class=\"btn ios-get\" href=\"https://apps.apple.com/app/id6780998238\" target=\"_blank\" rel=\"noopener\">Get the free iPhone app</a><a class=\"ios-play\" href=\"/android\">Android beta: join on Google Play</a></div>`;",
      "Add CURB to your Home Screen</b><p>Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.</p></div>`;"],
    ['web app', '<link rel="manifest" href="manifest.json">', `<link rel="manifest" href="manifest-${id}.json">`],
    ['report: city link', "(group.cnn?'  ·  curb.guide/b/'+group.cnn:'')", `(group.cnn?'  ·  curb.guide/${id}?b='+group.cnn:'')`],
    ['report: say the city', "const _repBlock = (group.corridor||'')", `const _repBlock = ${js(name + ': ')}+(group.corridor||'')`],
    ['calendar place name', "group.corridor||'SF'", `group.corridor||${js(name)}`, 2],
    ['share: city link', "const url=location.origin+'/b/'+group.cnn+(active.blockside?'?side='+encodeURIComponent(active.blockside):'');",
      `const url=location.origin+'/${id}?b='+group.cnn+(active.blockside?'&side='+encodeURIComponent(active.blockside):'');`],
    ['share: a listed date', "sweeps ${isHolidayRow(r0)?'on holidays':DAYLBL[normDay(r0.weekday)]||r0.weekday}",
      "sweeps ${isHolidayRow(r0)?'on holidays':r0.dates?dayTag(r0).toLowerCase():DAYLBL[normDay(r0.weekday)]||r0.weekday}"],
    ['calendar time zone', "'&ctz=America/Los_Angeles'", `'&ctz=${c.tz}'`],
    ['calendar id', "'PRODID:-//CURB//SF Sweeping//EN'", `'PRODID:-//CURB//${name.replace(/[^A-Za-z ]/g, '')} Sweeping//EN'`],
    // ---- links, search, locate ------------------------------------------------------------------------
    ['open a block from the file', /async function openCurb\(cnn,side\)\{[\s\S]*?\n\}\n/, `async function openCurb(cnn,side){
  try{
    const b=(await PLACE.load()).find(x=>String(x.c)===String(cnn)); if(!b)return;
    const mid=PLACE.midpoint(b.g);
    map.setView([mid[1],mid[0]],17);
    openWhenLoaded(mid[1],mid[0],cnn,700,side);
  }catch(_){}
}
`],
    ['the little car from the file', /async function carRows\(cnn\)\{[\s\S]*?\n\}\n/,
      'async function carRows(cnn){\n  return (await PLACE.load()).filter(b=>String(b.c)===String(cnn)).flatMap(PLACE.rowsOf);\n}\n'],
    ['the little car: the city\'s ids', "if(!/^(1|[a-k])$/.test(v||'')||!b||!/^\\d{1,12}$/.test(b))return;", "if(!/^(1|[a-k])$/.test(v||'')||!b||!/^[A-Za-z0-9_.:-]{1,40}$/.test(b))return;"],
    ['outside the city', "'No street-sweeping data here. CURB covers San Francisco.'", js(empty)],
    // a kinds city has no swept curbs, and its blank curb near a drawn one is just as unknown
    ...(c.kinds ? [['no drawn curb near', "'No swept curb within 80 m. Tap your block on the map.'", js('No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.')]] : []),
    ['the city is the city', 'L.latLngBounds([[37.685,-122.56],[37.84,-122.34]])', 'L.latLngBounds(PLACE.BOUNDS)'],
    ['outside words', "You're outside San Francisco, and this map only covers San Francisco.", `You're outside ${name}, and this ${mapWord} only covers ${name}.`],
    ['one tap opens a block', "map.on('click',e=>{ userPicked(); if(ovMode){map.flyTo(e.latlng,17,{duration:.6});return;} placeYou(e.latlng.lat,e.latlng.lng,false);});",
      "map.on('click',e=>{ userPicked(); placeYou(e.latlng.lat,e.latlng.lng,ovMode);});"
      + `\nconst ovSide=o=>{ const by={}; let side=null; (o.rules||[]).forEach(r=>{(by[sideKeyOf(r)]=by[sideKeyOf(r)]||[]).push(r);});
  for(const k in by){ const {best,bestRow}=sideNext(by[k]); if(best&&(!side||+best.start<+side.ns.start))side={key:k,blockside:by[k][0].blockside,rows:by[k],row:bestRow,ns:best,mid:o.a}; }
  return side; };
if(CAN_HOVER){
  let ovTip=null, ovOn=null, ovT=0;
  const hideOvTip=()=>{ if(ovTip){map.removeLayer(ovTip);ovTip=null;ovOn=null;} };
  map.on('mousemove',e=>{
    if(!ovMode||!ovrLines){hideOvTip();return;}
    const t=Date.now(); if(t-ovT<40)return; ovT=t;
    const p=e.containerPoint, sw=map.containerPointToLatLng([p.x-8,p.y+8]), ne=map.containerPointToLatLng([p.x+8,p.y-8]);
    let best=null, bd=64;
    for(const {b:o,ln} of ovrLines){ const q=o.bb; if(!ln.options.opacity||q[2]<sw.lng||q[0]>ne.lng||q[3]<sw.lat||q[1]>ne.lat)continue;
      for(let i=1;i<o.g.length;i++){ const a=map.latLngToContainerPoint(o.g[i-1]), z=map.latLngToContainerPoint(o.g[i]), dx=z.x-a.x, dy=z.y-a.y, l2=dx*dx+dy*dy;
        const u=l2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l2)):0, d=(p.x-a.x-u*dx)**2+(p.y-a.y-u*dy)**2;
        if(d<bd){bd=d;best=o;} } }
    const side=best&&ovSide(best); if(!side){hideOvTip();return;}
    if(!ovTip)ovTip=L.tooltip({direction:'top',offset:[0,-12],opacity:1,className:'curbtip'}).setLatLng(e.latlng).addTo(map);
    ovTip.setLatLng(e.latlng);
    if(ovOn!==best){ ovOn=best; const r0=best.rules[0]; ovTip.setContent(previewHtml({cnn:r0.cnn,corridor:r0.corridor,limits:r0.limits},side));
      const el=ovTip.getElement(); if(el){el.classList.remove('now','soon','ok');el.classList.add(verdictClass(side.ns));} }
  });
  map.on('mouseout movestart zoomstart',hideOvTip);
}`],
    ['street list from the file', /async function ensureCorridors\(\)\{[\s\S]*?\n\}\n/, `async function ensureCorridors(){
  if(corridors)return;
  try{ corridors=PLACE.streets(await PLACE.load()); }catch(_){corridors=null;}
}
`],
    ['no match words', 'No matching SF street. Try an address like “214 Steiner St”.', `No matching ${name} street. Try an address like “${example}”.`],
    ['suggestions: city addresses', /async function updateSug\(\)\{[\s\S]*?\n\}\n(?=document\.getElementById\('q'\)\.addEventListener\('keydown')/, `async function updateSug(){
  const v=document.getElementById('q').value.trim();
  if(v.length<2){hideSug();return;}
  await ensureCorridors();
  const items=[], m=${addrMatch};
  if(m){ try{ const hit=PLACE.findAddress(await PLACE.load(),m[1],m[2]);
    if(hit){ const mid=hit.at;
      items.push({t:${addrText},kind:'addr',d:{latitude:mid[1],longitude:mid[0],cnn:hit.block.c,side:hit.side}}); } }catch(_){} }
  if(v===document.getElementById('q').value.trim()){  // drop stale async results
    const q=PLACE.streetKey(m?m[2]:v);
    ${streetHits('(corridors||[])', 'c', 'c')}.slice(0,items.length?3:6).forEach(c=>items.push({t:c,kind:'street'}));
    sugItems=items; sugIdx=-1;
    renderSug(!items.length&&v.length>=3&&corridors!==null);
  }
}
`],
    ['an address opens its side', "if(it.kind==='addr'&&it.d&&it.d.latitude){placeYou(+it.d.latitude,+it.d.longitude,true,it.d.cnn);}",
      "if(it.kind==='addr'&&it.d&&it.d.latitude){placeYou(+it.d.latitude,+it.d.longitude,true,it.d.cnn);if(it.d.side&&pendingOpen)pendingOpen.sideHint=it.d.side;}"],
    ['search the file', /async function doSearch\(\)\{[\s\S]*?\n\}\n(?=\n\/\* ---------- misc)/, `async function doSearch(){
  const v=document.getElementById('q').value.trim(); if(v.length<2)return;
  track('search_used');
  userPicked();
  let blocks; try{ blocks=await PLACE.load(); }catch(e){ toast('Search failed. Try again.'); return; }
  const m=${addrMatch};
  if(m){ const hit=PLACE.findAddress(blocks,m[1],m[2]);
    if(hit){ const mid=hit.at;
      document.getElementById('q').value=${addrText};
      placeYou(mid[1],mid[0],true,hit.block.c); if(hit.side&&pendingOpen)pendingOpen.sideHint=hit.side; return; } }
  const q=PLACE.streetKey(m?m[2]:v), exact=blocks.filter(b=>PLACE.streetKey(b.s)===q);
  const pool=exact.length?exact:${streetHits('blocks', 'b', 'b.s')};
  if(!pool.length){toast('No ${sweeps ? 'swept ' : ''}street matched "'+v+'".');return;}
  const all=pool.filter(b=>b.s===pool[0].s);
  map.flyToBounds(L.latLngBounds(all.flatMap(b=>b.g.map(([lo,la])=>[la,lo]))),{maxZoom:17,padding:[40,40],duration:.8});
}
`],
    ['weather', 'latitude=37.7749&longitude=-122.4194', `latitude=${c.center[0]}&longitude=${c.center[1]}`],
    // Fahrenheit in the US, Celsius everywhere else (public.mjs fahrenheit): the weather service's unit when none is asked for
    ...(fahrenheit(c) ? [] : [['Celsius', '&temperature_unit=fahrenheit', '']]),
    ['blocks per weekday', /const DAY_BLOCKS=\[[^\]]*\];/, `const DAY_BLOCKS=${JSON.stringify(perDay)};`],
    ['day heads-up words', /function dayHeadsUp\(v\)\{[\s\S]*?\n\}\n/, `function dayHeadsUp(v){
  const n=DAY_BLOCKS[v]; if(n==null||!n)return;
  const approx=n>=1000?Math.round(n/100)*100:n;
  toast(\`~\${approx.toLocaleString()} ${name.replace(/[`$\\]/g, '')} blocks are swept on \${FULLDAY[v]}s. The colored ones are the blocks to move off.\`);
}
`],
    ['no iPhone app prompt', '(function maybeIosHint(){', '(function maybeIosHint(){ return;  // the iPhone app is San Francisco only'],
    ['no App Store links', "const rate=document.getElementById('imRate'), get=document.getElementById('imGet');", 'const rate=null, get=null;  // the iPhone app is San Francisco only'],
    ['share words', "text:'Free SF street-parking map: every block colored by its next street sweep, plus when tickets actually land.',url:'https://curb.guide'",
      `text:${js(sweeps ? `${name} street sweeping, block by block: every swept curb colored by its next sweep.` : `${name} ${what}, block by block: ${shows}.`)},url:${js(url)}`],
  ];

  // Swedish (lib/i18n-sv.js): a watch turned on from the Swedish page says so (its pushes are Swedish, lib/notify-core.js), and the
  // texts that leave the page (the share sheet, a calendar event) are Swedish while the page is
  if (swedish) edits.push(
    // (a watch, its test push, the parking timer and "I moved my car")
    ['Swedish: the page\'s language in what it saves', "['fr','es'].includes(document.documentElement?.lang)", "['fr','es','sv'].includes(document.documentElement?.lang)", 4],
    ['Swedish: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_SV)text=CURB_SV.text(text);\n  try{'],
    ['Swedish: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_svt('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_svt('Street sweeping starts now. Move your car.')+' '+_svt('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_svt('Move your car in 30 min'),'END:VALARM',"],
    ['Swedish: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_svt('🧹 Move car: street sweeping ('+street+')'))"],
    ['Swedish: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_svt('Street sweeping starts. Move your car.')+'\\n'+_svt('Block:')+' '+block);"],
    ['Swedish: the words helper', 'function downloadICS(street,block,ns){', "const _svt=t=>window.CURB_SV?CURB_SV.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // Portuguese (lib/i18n-pt.js): a watch, a test push, the parking timer and "I moved my car" saved from the Portuguese page say so
  // (lang 'pt', whatever the page's dialect: lib/notify-core.js words them from the city's), and the texts that leave the page (the
  // share sheet, a calendar event) are Portuguese while the page is, as Stockholm's are Swedish
  if (portuguese) edits.push(
    ['Portuguese: the page\'s language in what it saves', "...(['fr','es'].includes(document.documentElement?.lang)?{lang:document.documentElement.lang}:{})",
      "...(['fr','es'].includes(document.documentElement?.lang)?{lang:document.documentElement.lang}:/^pt\\b/.test(document.documentElement?.lang||'')?{lang:'pt'}:{})", 4],
    ['Portuguese: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_PT)text=CURB_PT.text(text);\n  try{'],
    ['Portuguese: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_ptt('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_ptt('Street sweeping starts now. Move your car.')+' '+_ptt('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_ptt('Move your car in 30 min'),'END:VALARM',"],
    ['Portuguese: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_ptt('🧹 Move car: street sweeping ('+street+')'))"],
    ['Portuguese: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_ptt('Street sweeping starts. Move your car.')+'\\n'+_ptt('Block:')+' '+block);"],
    ['Portuguese: the words helper', 'function downloadICS(street,block,ns){', "const _ptt=t=>window.CURB_PT?CURB_PT.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // France's French (lib/i18n-fr.js, 'fr-FR'): the texts that leave the page (the share sheet, a calendar event) are French
  // while the page is (CURB_FR.text), as Stockholm's are Swedish; Montréal's stay as they were
  if (french && france) edits.push(
    ['France: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_FR&&CURB_FR.text)text=CURB_FR.text(text);\n  try{'],
    ['France: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_frt('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_frt('Street sweeping starts now. Move your car.')+' '+_frt('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_frt('Move your car in 30 min'),'END:VALARM',"],
    ['France: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_frt('🧹 Move car: street sweeping ('+street+')'))"],
    ['France: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_frt('Street sweeping starts. Move your car.')+'\\n'+_frt('Block:')+' '+block);"],
    ['France: the words helper', 'function downloadICS(street,block,ns){', "const _frt=t=>window.CURB_FR&&CURB_FR.text?CURB_FR.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // A page shown in a language other than English (French, Spanish, Swedish, Dutch, Italian, Portuguese, Danish, German: the layer sets
  // <html lang>): the verdict headline gets room above an accented capital ("JUSQU’À", "MÅN", "ATÉ ÀS"), whose mark rose into the
  // kicker over it at Anton's line height. English pages carry no such rule, so they stay as they were (owner, 2026-12-15).
  if (french || spanish || swedish || dutch || italian || portuguese || danish || german || czech) edits.push(['room above accented capitals', '</head>', '<style>html:not([lang^="en"]) .verdict .head{padding-top:.2em}</style>\n</head>']);
  // A page whose city has no parking hours (rule flag 32: Chicago's winter nights, Toronto's North York nights, Austin's, Paris's
  // delivery bays, Camden's permit holders' hours): while they are on, the car pill and its label say the rule the car is under,
  // "No parking now" ("Permit holders only now" for permit holders' hours), as the verdict, the hover card and the other side's row
  // do, and a page's layer words it as the sign does; "Sweeping now" is left to a sweep. Pages with no such rule keep their pill.
  if (bans) edits.push(
    ['car pill: the rule it is under', '  let ns=null; if(on&&CARINFO.rows)CARINFO.rows.forEach(r=>{const n=nextSweep(r);if(n&&(!ns||n.start<ns.start))ns=n;});',
      '  let ns=null,nr=null; if(on&&CARINFO.rows)CARINFO.rows.forEach(r=>{const n=nextSweep(r);if(n&&(!ns||n.start<ns.start)){ns=n;nr=r;}});'],
    ['car pill: its words while the rule is on', '  const h=hillFor(CARINFO.cnn,CARINFO.lr);',
      `  const h=hillFor(CARINFO.cnn,CARINFO.lr), nowW=isBanRow(nr)?${permits || loading ? "banWord(nr)+' now'" : "'No parking now'"}:'Sweeping now';`],
    ['car pill: its label\'s words', "(sw?'sweeping now':", '(sw?nowW.toLowerCase():'],
    ['car pill: the words', "${sw?'Sweeping now':", '${sw?nowW:'],
  );
  // a paid side that charges around the clock, every hour of every day (Copenhagen's four zones, 716 of Amsterdam's paid sides, two
  // of Austin's): the head says so, "Any time", not the midnight its day's window ends at ("Until 12AM", "Tot 24:00" read as free
  // after midnight), and the card's hours "Daily, all day". Where every paid side does (Copenhagen), every paid head says it; in a
  // city with other paid hours too, only the heads of the sides whose hours read "Daily" (paidHours, below). A city with no such
  // side keeps its page as it was.
  const paidSides = data.b.flatMap((b) => b.d.map(([, , rules]) => rules)).filter((rules) => rules.length && rules.every((r) => r[5] & 128));
  const roundClock = paidSides.filter((rules) => [0, 1, 2, 3, 4, 5, 6].every((d) => rules.some((r) => r[0] === d && +r[1] === 0 && +r[2] === 24))).length;
  if (roundClock) edits.push(
    ['paid around the clock: the head', "if(pn&&now>=pn.start&&now<pn.end){kicker='Paid parking';head='Until '+fmtHour(pn.toH);}",
      "if(pn&&now>=pn.start&&now<pn.end){kicker='Paid parking';head="
        + (roundClock === paidSides.length ? "'Any time'" : "(paidHours(active.rows[0])[0]||[])[0]==='Daily'?'Any time':'Until '+fmtHour(pn.toH)") + ';}'],
    ['paid around the clock: the hours', "  return out.map(g=>[g.from===g.to?WEEKDAY_LONG[g.from]:WK3[g.from]+' to '+WK3[g.to],g.w]);",
      "  if(out.length===1&&out[0].to===(out[0].from+6)%7&&out[0].w===fmtHour(0)+' to '+fmtHour(24))return [['Daily','all day']];\n  return out.map(g=>[g.from===g.to?WEEKDAY_LONG[g.from]:WK3[g.from]+' to '+WK3[g.to],g.w]);"]);
  // a paid side whose paid hours run on past midnight into the next day's, the rest of the week not around the clock (Prague's: its
  // blue zones from 8:00 to 6:00 the next morning, Praha 5's from Sunday 20:00 to Friday 20:00; one of Camden's): the head says where
  // they end, through the windows that meet it, "Until Wed 6AM", "Until Fri 8PM" ("Do středy 6:00", "Do pátku 20:00"), not the
  // midnight the day's window ends at ("Until 12AM", "Do 24:00", read as free after midnight), and the card a whole day "all day",
  // not "12AM to 12AM". A city with no such side keeps its page as it was.
  const notRound = paidSides.filter((rules) => ![0, 1, 2, 3, 4, 5, 6].every((d) => rules.some((r) => r[0] === d && +r[1] === 0 && +r[2] === 24)));
  const runOn = notRound.filter((rules) => rules.some((r) => +r[2] === 24 && rules.some((q) => q[0] === (r[0] + 1) % 7 && +q[1] === 0))).length;
  const wholeDay = notRound.filter((rules) => rules.some((r) => r[0] >= 0 && +r[1] === 0 && +r[2] === 24)).length;
  // a paid window past midnight, cut there as a page reads a weekly rule from its own day (scripts/cities/sao-paulo.mjs paidRules:
  // the evening to 12 AM, the morning from 12 AM the next day; São Paulo's night Zona Azul, 6 PM to 2 AM; Prague's blue zones, 8:00 to
  // 6:00): the head runs on through paidRunEnd above ("Until Tue 2AM", "Até ter. 2h"); the card's hours read the evening and the
  // morning as one ("Daily, 6PM to 2AM", "Mon to Fri, 8AM to 6AM"), that morning left out of the next day, and a whole day "all day"
  // as above (one edit for both, below: the two rewrite the same line). A city with no such side keeps its page as it was.
  const hr = (v) => { const [h, m] = String(v).split(':'); return +h + (+m || 0) / 60; };
  const pastMidnight = data.b.some((b) => b.d.some(([, , rules]) => { const p = rules.filter((r) => r[5] & 128 && r[0] >= 0);
    return p.some((r) => hr(r[2]) === 24 && hr(r[1]) > 0 && p.some((q) => q[0] === (r[0] + 1) % 7 && hr(q[1]) === 0 && hr(q[2]) < 24)); }));
  if (runOn) edits.push(
    ['paid hours that run on: the head', "'Until '+fmtHour(pn.toH);}", "'Until '+paidRunEnd(active.rows[0],pn,now);}"],
    ['paid hours that run on: their end', 'function paidBadge(row){', `// A paid side's paid hours from the window it is in, run on through the windows that meet it (a day's paid hours to midnight and
// the next day's from it, never past a holiday they stop on): their end, "6AM", "Wed 6AM", "Fri 8PM"; the window's own end where
// none meets it, as before
function paidRunEnd(row,pn,now){
  const rules=(row&&row.kindRules)||[];let end=+pn.end;
  for(let i=0;i<14;i++){const nx=rules.map(r=>nextSweep(r,new Date(end))).filter(n=>n&&+n.start<=end&&+n.end>end).sort((a,b)=>b.end-a.end)[0];if(!nx)break;end=+nx.end;}
  if(end===+pn.end)return fmtHour(pn.toH);
  const p=sfParts(new Date(end)),n=sfParts(now),h=fmtHour(p.h+p.mi/60);
  return p.y===n.y&&p.mo===n.mo&&p.da===n.da?h:DAYLBL[new Date(Date.UTC(p.y,p.mo-1,p.da)).getUTCDay()]+' '+h;
}
function paidBadge(row){`]);
  if (wholeDay && !pastMidnight) edits.push(['paid hours: a whole day', "map(r=>fmtHour(r.fromhour)+' to '+fmtHour(r.tohour)).join(', ')",
    "map(r=>+r.fromhour===0&&+r.tohour===24?'all day':fmtHour(r.fromhour)+' to '+fmtHour(r.tohour)).join(', ')"]);
  if (wholeDay && roundClock) edits.push(['paid hours: a whole day, around the clock', "out[0].w===fmtHour(0)+' to '+fmtHour(24)", "out[0].w==='all day'"]);
  if (pastMidnight) edits.push(['paid past midnight: the card\'s hours', "  const by=[1,2,3,4,5,6,0].map(d=>[d,rules.filter(r=>normDay(r.weekday)===d).map(r=>fmtHour(r.fromhour)+' to '+fmtHour(r.tohour)).join(', ')]).filter(([,w])=>w);",
    "  const W=[0,1,2,3,4,5,6].map(d=>rules.filter(r=>normDay(r.weekday)===d).map(r=>[r.fromhour,r.tohour]).sort((a,b)=>toHours(a[0])-toHours(b[0])));\n"
    + "  // (a window cut at midnight with the next day's from 12 AM: \"6PM to 2AM\", that morning left out of the next day; a whole day \"all day\")\n"
    + "  for(let d=0;d<7;d++){const n=(d+1)%7,e=W[d].find(w=>toHours(w[1])===24&&toHours(w[0])>0),m=W[n].find(w=>toHours(w[0])===0&&toHours(w[1])<24);if(e&&m){e[1]=m[1];W[n]=W[n].filter(w=>w!==m);}}\n"
    + "  const by=[1,2,3,4,5,6,0].map(d=>[d,W[d].map(([f,t])=>toHours(f)===0&&toHours(t)===24?'all day':fmtHour(f)+' to '+fmtHour(t)).join(', ')]).filter(([,w])=>w);"]);
  // paid hours that meet within a day where the price or the longest stay changes (Melbourne's 7am to 7pm, then to 10pm at the
  // evening's price; Brisbane's the same; Sydney's 30 minutes to noon, then 2 hours; Brussels's red zone to 6 PM, then the green
  // zone's price to 9): the head says where the day's paid hours end, "Until 10PM", not where the terms change ("Until 7PM", read as
  // free after it), the card what follows, "From 7PM · $4.20 an hour · 2 hours max", and the hours as one, "7AM to 10PM", as the
  // other side's badge does. A city with no such side keeps its page as it was.
  const meetInDay = data.b.some((b) => b.d.some(([, , rules]) => { const p = rules.filter((r) => r[5] & 128 && r[0] >= 0);
    return p.some((r) => p.some((q) => q !== r && q[0] === r[0] && hr(q[1]) === hr(r[2]))); }));
  if (meetInDay) edits.push(
    ...(runOn ? [] : [['paid hours that meet: the head', "'Until '+fmtHour(pn.toH);}", "'Until '+fmtHour(paidDay(active.rows[0],pn).pop().toH);}"]]),
    ['paid hours that meet: the hours', 'rules.filter(r=>normDay(r.weekday)===d).map(', 'joinHours(rules.filter(r=>normDay(r.weekday)===d)).map('],
    ['paid hours that meet: joined', 'function paidHours(row){', `// a day's windows that meet, as one (7AM to 7PM and 7PM to 10PM: "7AM to 10PM")
const joinHours=rs=>rs.map(r=>({fromhour:r.fromhour,tohour:r.tohour})).sort((a,b)=>toHours(a.fromhour)-toHours(b.fromhour))
  .reduce((o,r)=>{const l=o[o.length-1];if(l&&toHours(l.tohour)===toHours(r.fromhour))l.tohour=r.tohour;else o.push(r);return o;},[]);
function paidHours(row){`],
    ['paid hours that meet: the terms of a window', "  const rate=Array.isArray(p.rate)?", "  const terms=p=>{if(!p)return '';\n  const rate=Array.isArray(p.rate)?"],
    ['paid hours that meet: the terms that follow', "  const hours=paidHours(row)",
      "  return price;};\n"
      + "  // the day's next terms, where the price or the longest stay changes: \"From 7PM · $4.20 an hour · 2 hours max\"\n"
      + "  const price=terms(p),then=(pn?paidDay(row,pn):[]).map((w,i,a)=>{const t=i?terms(w.rule.paid):'';\n"
      + "    return t&&t!==terms(a[i-1].rule.paid)?`<div class=\"pthen\"><span>From ${fmtHour(w.fromH)}</span> · <span>${t}</span></div>`:'';}).join('');\n  const hours=paidHours(row)"],
    ['paid hours that meet: the card', '${hours?`<div class="phours">', '${then}${hours?`<div class="phours">'],
    ['paid hours that meet: the card\'s style', '  .pcard .phours{', '  .pcard .pthen{font-size:13.5px;font-weight:700;line-height:1.35;color:var(--meter)}\n  .pcard .phours{'],
    ['paid hours that meet: the day\'s windows', 'function paidBadge(row){', `// A paid side's windows from \`pn\` on that day, each beginning as the one before it ends (paid 7AM to 7PM, then to 10PM)
function paidDay(row,pn){
  const out=[pn];
  for(let w=pn;w&&w.toH<24&&out.length<9;){
    w=row.kindRules.map(r=>{const n=nextSweep(r,new Date(+w.end));return n&&Object.assign(n,{rule:r});}).find(n=>n&&+n.start===+w.end);
    if(w)out.push(w);
  }
  return out;
}
function paidBadge(row){`],
  );
  // a no parking window every day from the small hours into the afternoon (São Paulo's night Zona Azul's other hours, 2 AM to 6 PM):
  // "no parking every day" on the schedule line, not the "every night" of a ban that starts before 6 AM (Chicago's 3 to 7 AM). A city
  // with no such rule keeps its page as it was.
  if (data.b.some((b) => b.d.some(([, , rules]) => rules.some((r) => (r[5] & 32) && r[0] >= 0 && hr(r[1]) > 0 && hr(r[1]) < 6 && hr(r[2]) > 12))))
    edits.push(['a no parking day from the small hours', "(_banRows.every(r=>toHours(r.fromhour)>=6)?' every day':' every night')",
      "(_banRows.every(r=>toHours(r.fromhour)>=6||toHours(r.tohour)>12)?' every day':' every night')"]);
  // a longest stay of hours and a half on the paid card (Brussels's grey zone, 4 h 30): "4½ hours max", not "270 min max"
  if (Object.values(data.paid || {}).some((p) => p.max > 60 && p.max % 60 === 30)) edits.push(['the longest stay in hours and a half', "(p.max%60?p.max+' min':",
    "(p.max>60&&p.max%60===30?Math.floor(p.max/60)+'½ hours':p.max%60?p.max+' min':"]);
  // Dutch (lib/i18n-nl.js sets <html lang> "nl", or "nl-BE" in Belgium): a watch, its test push, the parking timer and "I moved my
  // car" carry 'nl', so lib/notify-core.js words their pushes in Dutch, as the French, Spanish and Swedish pages' do; a page in three
  // languages (Brussels) carries 'fr' in French. English carries none, as on every page.
  if (dutch) edits.push(['Dutch: the page\'s language in what it saves', "['fr','es'].includes(document.documentElement?.lang)?{lang:document.documentElement.lang}:{}",
    "((l)=>['fr','es','nl'].includes(l)?{lang:l}:{})((document.documentElement?.lang||'').slice(0,2))", 4]);
  // Italian (lib/i18n-it.js), as Swedish: a watch turned on from the Italian page says so (its pushes are Italian,
  // lib/notify-core.js), and the share sheet and a calendar event are Italian while the page is
  if (italian) edits.push(
    // (a watch, its test push, the parking timer and "I moved my car")
    ['Italian: the page\'s language in what it saves', "['fr','es'].includes(document.documentElement?.lang)", "['fr','es','it'].includes(document.documentElement?.lang)", 4],
    ['Italian: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_IT)text=CURB_IT.text(text);\n  try{'],
    ['Italian: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_itt('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_itt('Street sweeping starts now. Move your car.')+' '+_itt('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_itt('Move your car in 30 min'),'END:VALARM',"],
    ['Italian: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_itt('🧹 Move car: street sweeping ('+street+')'))"],
    ['Italian: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_itt('Street sweeping starts. Move your car.')+'\\n'+_itt('Block:')+' '+block);"],
    ['Italian: the words helper', 'function downloadICS(street,block,ns){', "const _itt=t=>window.CURB_IT?CURB_IT.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // Danish (lib/i18n-da.js), as Italian: a watch turned on from the Danish page says so (its pushes are Danish, lib/notify-core.js),
  // and the share sheet and a calendar event are Danish while the page is
  if (danish) edits.push(
    // (a watch, its test push, the parking timer and "I moved my car")
    ['Danish: the page\'s language in what it saves', "['fr','es'].includes(document.documentElement?.lang)", "['fr','es','da'].includes(document.documentElement?.lang)", 4],
    ['Danish: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_DA)text=CURB_DA.text(text);\n  try{'],
    ['Danish: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_dat('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_dat('Street sweeping starts now. Move your car.')+' '+_dat('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_dat('Move your car in 30 min'),'END:VALARM',"],
    ['Danish: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_dat('🧹 Move car: street sweeping ('+street+')'))"],
    ['Danish: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_dat('Street sweeping starts. Move your car.')+'\\n'+_dat('Block:')+' '+block);"],
    ['Danish: the words helper', 'function downloadICS(street,block,ns){', "const _dat=t=>window.CURB_DA?CURB_DA.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // German (lib/i18n-de.js, <html lang="de-CH"> in Basel): a watch, its test push, the parking timer and "I moved my car" save 'de', so
  // its pushes are German (lib/notify-core.js, in its city's dialect); the texts that leave the page (the share sheet, a calendar event)
  // are German while the page is
  if (german) edits.push(
    ['German: the page\'s language in what it saves', "['fr','es'].includes(document.documentElement?.lang)?{lang:document.documentElement.lang}:{}",
      "((l)=>['fr','es','de'].includes(l)?{lang:l}:{})((document.documentElement?.lang||'').slice(0,2))", 4],
    ['German: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_DE)text=CURB_DE.text(text);\n  try{'],
    ['German: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_det('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_det('Street sweeping starts now. Move your car.')+' '+_det('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_det('Move your car in 30 min'),'END:VALARM',"],
    ['German: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_det('🧹 Move car: street sweeping ('+street+')'))"],
    ['German: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_det('Street sweeping starts. Move your car.')+'\\n'+_det('Block:')+' '+block);"],
    ['German: the words helper', 'function downloadICS(street,block,ns){', "const _det=t=>window.CURB_DE?CURB_DE.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // Czech (lib/i18n-cs.js), as Danish: a watch turned on from the Czech page says so (its pushes are Czech, lib/notify-core.js), and
  // the share sheet and a calendar event are Czech while the page is
  if (czech) edits.push(
    // (a watch, its test push, the parking timer and "I moved my car")
    ['Czech: the page\'s language in what it saves', "['fr','es'].includes(document.documentElement?.lang)", "['fr','es','cs'].includes(document.documentElement?.lang)", 4],
    ['Czech: the share text', 'async function shareOut(text,url,copied,event){\n  try{', 'async function shareOut(text,url,copied,event){\n  if(window.CURB_CS)text=CURB_CS.text(text);\n  try{'],
    ['Czech: the calendar file', "    'SUMMARY:🧹 Move car: street sweeping ('+street+')','LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Move your car in 30 min','END:VALARM',",
      "    'SUMMARY:'+_cst('🧹 Move car: street sweeping ('+street+')'),'LOCATION:'+street+(block?' · '+block:''),\n    'DESCRIPTION:'+_cst('Street sweeping starts now. Move your car.')+' '+_cst('Block:')+' '+block,\n    'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:'+_cst('Move your car in 30 min'),'END:VALARM',"],
    ['Czech: the Google calendar', "    +'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "    +'&text='+encodeURIComponent(_cst('🧹 Move car: street sweeping ('+street+')'))"],
    ['Czech: the Google calendar words', "    +'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block);",
      "    +'&details='+encodeURIComponent(_cst('Street sweeping starts. Move your car.')+'\\n'+_cst('Block:')+' '+block);"],
    ['Czech: the words helper', 'function downloadICS(street,block,ns){', "const _cst=t=>window.CURB_CS?CURB_CS.text(t):t;\nfunction downloadICS(street,block,ns){"],
  );
  // a city whose rules are no parking, not sweeps (Toronto, Calgary): the welcome card's key says so
  // a kind of side with a fine of its own (city.json kindFines: Brisbane's no stopping sides, "$345 to $518", a yellow line's or a
  // clearway's at all times, where its fine, $518, is a clearway's in its hours)
  // (kindFines.sweep: a side whose rules are all sweeps, none a no parking window: Sydney's Chatswood sweeping bans, $144, where
  // city.fine is a clearway's, $339; kindFines.ban: a side in its no parking hours, São Paulo's night Zona Azul by day, R$130.16,
  // where city.fine is the Zona Azul's, R$195.23)
  if (c.kindFines) edits.push(['a kind\'s own fine', "else if(_cfg&&_cfg.fine&&_kind!=='free')_facts.push(['Fine',_cfg.fine,'']);",
    `else if(_cfg&&_cfg.fine&&_kind!=='free')_facts.push(['Fine',(_kind&&${JSON.stringify(c.kindFines).replace(/</g, '\\u003c')}[_kind])${c.kindFines.sweep ? `||(!_kind&&!active.rows.some(r=>r.flags&32)&&${js(c.kindFines.sweep)})` : ''}${loading && c.kindFines.loading ? `||(isLoadingRow(active.row)&&${js(c.kindFines.loading)})` : ''}${c.kindFines.ban ? `||(!_kind&&isBanRow(active.row)&&${js(c.kindFines.ban)})` : ''}||_cfg.fine,'']);`]);
  if (onlyBans && !sweepless) edits.push(['welcome key: no parking', '<i style="background:var(--amber)"></i>sweeps soon</span>', '<i style="background:var(--amber)"></i>no parking soon</span>']);
  // a city with no sweeping (paid, time limited and no parking hours: Lisbon, Barcelona, Paris, Amsterdam): the welcome card's key
  // is the bottom bar's legend on that page, its words and colors (legendKey), never "sweeps soon" ("limpeza em breve" in Lisbon)
  if (sweepless) edits.push(['welcome key: the legend\'s rows', '    <span class="k"><i style="background:var(--green)"></i>clear</span>\n'
    + '    <span class="k"><i style="background:var(--amber)"></i>sweeps soon</span>\n    <span class="k"><i style="background:var(--red)"></i>move it now</span>',
    legendKey(c, data, { MIX, mixLim, disc, limitName }).map(([color, words]) => `    <span class="k"><i style="background:var(${color})"></i>${esc(words)}</span>`).join('\n')]);
  // British English (lib/i18n-gb.js): the page says so before it renders, for screen readers and search engines
  if (british) edits.push(['British English', '<html lang="en">', `<html lang="${aussie ? 'en-AU' : 'en-GB'}">`]);
  // permit holders' hours (rule flag 256: Camden; Amsterdam's vergunninghouders, Gent's residents): a no parking rule for a car
  // without the zone's permit, worded as its sign is ("Permit holders only"; lib/i18n-nl.js says "Alleen vergunninghouders", in
  // Gent "Alleen bewoners") wherever the page says "no parking" for it: the verdict, the facts ("Permit only", the column is narrow), the schedule line, the other
  // side's badge and line, the hover card. `ban` becomes the rule's words; its other rules keep "No parking".
  // A loading zone's rule (flag 1024, `loading`) the same way, "Loading zone" ("Loading zone" in the facts too), its schedule line
  // with its limit and who it is for, "loading zone, 30 min for vehicles loading" (its rule's `paid` entry's max).
  if (permits || loading) edits.push(
    ['permit: words', 'const sideKind=rows=>(rows&&rows[0]&&rows[0].kind)||null;',
      (loading ? "const isPermitRow=r=>!!r&&(Number(r.flags)&256)!==0, isLoadingRow=r=>!!r&&(Number(r.flags)&1024)!==0, banWord=r=>isPermitRow(r)?'Permit holders only':isLoadingRow(r)?'Loading zone':'No parking';"
        : "const isPermitRow=r=>!!r&&(Number(r.flags)&256)!==0, banWord=r=>isPermitRow(r)?'Permit holders only':'No parking';") + "\nconst sideKind=rows=>(rows&&rows[0]&&rows[0].kind)||null;"],
    ['permit: the verdict', "if(_ban){kicker='No parking';head='Until '+fmtHour(ns.toH);}", "if(_ban){kicker=banWord(active.row);head='Until '+fmtHour(ns.toH);}"],
    ['permit: the fact', "_facts.push([_ban?'No parking':'Sweeps',", `_facts.push([_ban?(isPermitRow(active.row)?'Permit only':${loading ? "isLoadingRow(active.row)?'Loading zone':" : ''}'No parking'):'Sweeps',`],
    ['permit: the schedule line', "const _banWords=!_ban?'':'no parking'+", "const _banWords=!_ban?'':banWord(_ar).toLowerCase()+"],
    ...(loading ? [['loading: its limit, for vehicles loading', "+(_banSeason?', '+_banSeason:'');",
      "+(_banSeason?', '+_banSeason:'')+(isLoadingRow(_ar)?', '+(_ar.paid&&_ar.paid.max?_ar.paid.max+' min ':'')+'for vehicles loading':'');"]] : []),
    ['permit: the other side', 'const r=s.row||s.rows[0]; const ban=isBanRow(r);', 'const r=s.row||s.rows[0]; const ban=isBanRow(r)&&banWord(r);'],
    ['permit: the hover card', '  const ban=isBanRow(r);\n', '  const ban=isBanRow(r)&&banWord(r);\n'],
    ['permit: "now" words', "const t=(ban?'No parking now':'Sweeping now')+' · until '+fmtHour(ns.toH);",
      "const t=(ban?(ban===true?'No parking':ban)+' now':'Sweeping now')+' · until '+fmtHour(ns.toH);"],
    ['permit: the hover head', "(ban?'No parking until '+fmtHour(ns.toH):'Sweeping now')", "(ban?(ban===true?'No parking':ban)+' until '+fmtHour(ns.toH):'Sweeping now')"],
    ['permit: the hover line', "${ban?'no parking':'sweeps'}", "${ban?(ban===true?'no parking':ban.toLowerCase()):'sweeps'}"],
    ['permit: the other side\'s badge', "${ban?'NO PARKING':'STREET CLEANING'}", `\${ban?(ban===true||!isPermitRow(r)?${loading ? "(isLoadingRow(r)?'LOADING ZONE':'NO PARKING')" : "'NO PARKING'"}:'PERMIT HOLDERS'):'STREET CLEANING'}`],
  );
  // (a loading zone at all times, seven all-day rules flagged 1 | 32 | 1024, the same way: "Loading zone" / "Any time", gray)
  const kindLoading = loadingKind ? ",\n  loading:{rank:1,head:'Any time',kicker:'Loading zone',v:'Loading zone, any time',badge:'LOADING ZONE',fact:'Loading zone',cls:'never'}" : '';
  if (permitKind || loadingKind) edits.push(
    // a side for permit holders at every hour (seven all-day rules flagged 1 | 32 | 256: Gent's residents' streets) is a never row
    // to lib/city.js; the page makes it its own kind, worded as its sign ("Permit holders only" / "Any time") and gray like a never
    // side, so a resident isn't told "No parking". A never side without the flag (a reserved bay) stays no parking.
    ['permit: a side for permit holders at every hour', 'const sideKind=rows=>(rows&&rows[0]&&rows[0].kind)||null;',
      `const sideKind=rows=>{const k=(rows&&rows[0]&&rows[0].kind)||null;return ${permitKind ? "k==='never'&&isPermitRow(rows[0])?'permit':" : ''}${loadingKind ? "k==='never'&&isLoadingRow(rows[0])?'loading':" : ''}k;};`],
    ['permit: its words', "paid:{rank:2,head:'',kicker:'Paid parking',v:'Paid parking',badge:'PAID',fact:'Paid',cls:'paid'}};",
      "paid:{rank:2,head:'',kicker:'Paid parking',v:'Paid parking',badge:'PAID',fact:'Paid',cls:'paid'}"
      + (permitKind ? ",\n  permit:{rank:1,head:'Any time',kicker:'Permit holders only',v:'Permit holders only, any time',badge:'PERMIT HOLDERS',fact:'Permit only',cls:'never'}" : '') + kindLoading + '};'],
    ['permit: its color', "k==='never'?'--gray'", `k==='never'${permitKind ? "||k==='permit'" : ''}${loadingKind ? "||k==='loading'" : ''}?'--gray'`],
  );
  // The free, time limited kind (rule flag 512: Basel's design, Geneva's Blue Zone first): worded and drawn like a paid side, "Free
  // until / Mon 8AM" outside its hours, the paid card with its longest stay and hours, the other side's badge "8 TO 19", in its own
  // blue (a cerulean, apart from the paid curbs' meter blue, for every city), its line under the facts (city.json discAfterpass).
  // (After the permit kind's words, which end the KIND table it adds to.) While the limit holds, Geneva, which has no city.json
  // `limit`, keeps its words byte for byte (owner, 2026-12-15): "Parking disc / Until 7PM", the disc's hours. A city with `limit`
  // says the stay instead (owner pick 2026-12-15, "Build it next"): "Free for 3 hours / Until 2:40PM", now plus the limit (the shorter
  // where the next hours' limit is: one window after another), or the hours' next start when the stay outlasts them, "Until Wed
  // 8AM", when the limit holds again; the card's "Parking disc · 3 hours max" where its entry has the disc; and the parking timer's
  // first chip at that time ("3 hr limit"), the timer that was already there.
  if (disc) edits.push(
    ['Blue Zone: its words', "paid:{rank:2,head:'',kicker:'Paid parking',v:'Paid parking',badge:'PAID',fact:'Paid',cls:'paid'}",
      `paid:{rank:2,head:'',kicker:'Paid parking',v:'Paid parking',badge:'PAID',fact:'Paid',cls:'paid'},\n  disc:{rank:2,head:'',kicker:${sq(limitName)},v:${sq(limitV)},badge:${sq(limitName.toUpperCase())},fact:${sq(limitName)},cls:'disc'}`],
    ['Blue Zone: its color', "k==='paid'?'--meter'", "k==='paid'?'--meter':k==='disc'?'--disc'"],
    ['Blue Zone: its color on the page', '</head>', '<style>:root{--disc:#0B8FCF}.verdict.disc .head{color:var(--disc)}.curbtip.disc .tip-head{color:var(--disc)}</style>\n</head>'],
    ['Blue Zone: the verdict', "  if(_kind==='paid'){const pn=paidNext(active.rows[0]);\n    if(pn&&now>=pn.start&&now<pn.end){kicker='Paid parking';",
      c.limit ? "  if(_kind==='paid'||_kind==='disc'){const pn=paidNext(active.rows[0]);\n    if(pn&&now>=pn.start&&now<pn.end&&_kind==='disc'){const st=limitStay(active.rows[0],pn,now);kicker=st.kicker;head=st.head;}\n    else if(pn&&now>=pn.start&&now<pn.end){kicker='Paid parking';"
        : "  if(_kind==='paid'||_kind==='disc'){const pn=paidNext(active.rows[0]);\n    if(pn&&now>=pn.start&&now<pn.end){kicker=_kind==='disc'?'Parking disc':'Paid parking';"],
    ['Blue Zone: the other side\'s badge', "${k==='paid'?paidBadge(s.rows[0]):'24 H'}", "${k==='paid'||k==='disc'?paidBadge(s.rows[0]):'24 H'}"],
    ['Blue Zone: the card', "const _pcard=_kind==='paid'?paidCard(", "const _pcard=_kind==='paid'||_kind==='disc'?paidCard("],
    ['Blue Zone: its facts', "else if(_kind==='paid'){if(!_pcard)", "else if(_kind==='paid'||_kind==='disc'){if(!_pcard)"],
    ['Blue Zone: the legend', '<span class="lst on" data-kind="paid"><i style="background:var(--meter)"></i>Paid</span>',
      `<span class="lst on" data-kind="paid"><i style="background:var(--meter)"></i>Paid</span><span class="lst on" data-kind="disc"><i style="background:var(--disc)"></i>${esc(limitName)}</span>`],
    ['Blue Zone: the hover card\'s color', "el.classList.remove('now','soon','ok','never','nostop','paid')", "el.classList.remove('now','soon','ok','never','nostop','paid','disc')"],
  );
  if (disc && c.limit) edits.push(
    ['time limit: the stay', 'function paidBadge(row){', `// A time limited side's stay if parked now (city.json limit): now plus the limit while it runs out inside its hours (or the next
// hours' shorter limit, one window after another), else the hours' next start, when the limit holds again; and its words, "Free for
// 3 hours" over "Until 2:40PM" ("Until Wed 8AM")
const limitMins=m=>m%60?m+' min':m/60+(m===60?' hour':' hours');
const stayAt=(t,now)=>{const p=sfParts(new Date(t)),n=sfParts(now),h=fmtHour(p.h+p.mi/60);
  return p.y===n.y&&p.mo===n.mo&&p.da===n.da?h:DAYLBL[new Date(Date.UTC(p.y,p.mo-1,p.da)).getUTCDay()]+' '+h;};
function limitStay(row,pn,now){
  const rules=(row&&row.kindRules)||[],maxOf=w=>+((w.rule&&w.rule.paid&&w.rule.paid.max)||0),m=maxOf(pn);let w=pn,end=+pn.end;
  for(let i=0;i<21;i++){const t=+now+maxOf(w)*6e4;
    if(t<+w.end){end=Math.max(t,+w.start);break;}
    const nx=rules.map(r=>{const n=nextSweep(r,w.end);return n&&Object.assign(n,{rule:r});}).filter(n=>n&&+n.start>=+w.end).sort((a,b)=>a.start-b.start)[0];
    if(!nx){end=+w.end;break;}
    if(+nx.start>+w.end){end=+nx.start;break;}
    w=nx;}
${mixLim ? `  // (a side paid in other hours, mixKind: never past their start)
  for(const r of (row&&row.mixPaid)||[]){const n=nextSweep(r,now);if(n&&+n.start>+now&&+n.start<end)end=+n.start;}
` : ''}  return {mins:m,at:end,kicker:m?'Free for '+limitMins(m):KIND.disc.kicker,head:'Until '+stayAt(end,now)};
}
// the parking timer's first chip on a time limited side in its hours: the stay's end, where the limit runs out within them
function limitChip(row,now){const pn=row&&paidNext(row);if(!pn||now<+pn.start||now>=+pn.end)return null;
  const st=limitStay(row,pn,new Date(now));return st.mins&&st.at===now+st.mins*6e4?{at:st.at,mins:st.mins,why:curbTimer.limitWords(st.mins)+' limit'}:null;}
function paidBadge(row){`],
    ['time limit: the card says the disc', "const price=[rate&&rate+' an hour',max].filter(Boolean).join(' · ');", "const price=[rate&&rate+' an hour',p.disc&&'Parking disc',max].filter(Boolean).join(' · ');"],
    ['time limit: the timer knows the side', "lr:(_ar&&_ar.cnnrightleft)||'',sweep:_tsw&&+_tsw.start>Date.now()?+_tsw.start:null};",
      "lr:(_ar&&_ar.cnnrightleft)||'',sweep:_tsw&&+_tsw.start>Date.now()?+_tsw.start:null,kindRow:_kind==='disc'?active.rows[0]:null};"],
    ['time limit: the timer offers the limit', "const stop=CITY==='sf'&&LIMITS?curbTimer.hardStop(x,now,s.sweep):null;",
      "const stop=CITY==='sf'&&LIMITS?curbTimer.hardStop(x,now,s.sweep):limitChip(s.kindRow,now);"],
  );
  // a side paid in set hours and for permit holders only outside them (owner pick 2026-12-15, "Build the view": Valencia's orange
  // zone, every other hour; Lisbon's curbs paid by day and residents' at night, every night): lib/city.js gives each of its rules a
  // row, the paid ones (flag 128, their rate at rule[7]) and the residents' hours (flag 1 | 32 | 256, the permit rules, day by day,
  // and on the holidays' dates). The page reads the side by the hour (MIX_JS): in a paid window it is a paid side (the verdict, the
  // card, the color, no Fine), its alerts armed for the residents' hours after it; in the residents' hours, "Permit holders only
  // until" they end, red, the card under it; in a free hour (Lisbon's weekend days), "Park until" they begin, as any side's. All
  // read the city's line (mixedAfterpass); its residents' windows never show one by one (facts, schedule line, holiday card), as a
  // window's end isn't theirs (Saturday's 3 PM to midnight runs on to Monday 9 AM). The car pill and the citywide hover card leave
  // it out, as they do a paid side.
  // A side paid, then no parking (MIX_BAN: Brisbane's clearways in the peaks) reads its no parking hours as any no parking side's:
  // the page's own verdict ("No parking / Until 9AM", "Clearway" by the city's words), the window's facts, line and holiday card, as
  // a clearway's window is its own (never cut at midnight); "No parking until" in the other side's row and the hover card ("Loading
  // zone until" in a loading zone's hours, `loadMix`: Melbourne's).
  // A side paid, then time limited (`mixLim`, MIX_JS `lim`: Perth's CBD and Northbridge) reads each hour as the kind mixKind gives it,
  // as a side of that kind does: paid (its card, the paid line), the time limit kind in its time limited hours ("Free for 3 hours /
  // Until 3PM", the cerulean, the parking timer's chip, the time limit's line), and in a free hour "Free until" whichever comes first,
  // green; never alerts (neither kind has them) and never a time limited rule in a watch.
  const permitMix = MIX === MIX_PERMIT;
  if (mixed) edits.push(
    ['mixed: the rows and the hour', "function paidBadge(row){const pn=paidNext(row); return pn?h24(pn.fromH)+' TO '+h24(pn.toH):'PAID';}",
      "function paidBadge(row){const pn=paidNext(row); return pn?h24(pn.fromH)+' TO '+h24(pn.toH):'PAID';}\n" + MIX_JS(MIX, mixLim, loadMix, !!c.followSign)],
    ['mixed: its color and alerts by the hour', '  const kind=sideKind(rows); if(kind)return {best:null,bestRow:rows[0],rank:KIND[kind].rank,color:kindColor(kind),kind};',
      (mixLim ? "  const mx=mixNow(rows); if(mx){const mk=mixKind(rows,mx);return mx.on?{best:mx.arm,bestRow:mx.armRow,rank:KIND.paid.rank,color:kindColor('paid'),kind:'paid'}"
        : "  const mx=mixNow(rows); if(mx)return mx.on?{best:mx.arm,bestRow:mx.armRow,rank:KIND.paid.rank,color:kindColor('paid'),kind:'paid'}")
      + ":mx.cur?{best:{...mx.cur.w,end:mx.until.end},bestRow:mx.cur.row,rank:5,color:getCSS('--red')}"
      + (mixLim ? ":mk?{best:mx.arm,bestRow:mx.armRow,...(mx.lon?{rank:KIND.disc.rank,color:kindColor('disc')}:{rank:2,color:getCSS('--green')}),kind:mk}:{best:mx.arm,bestRow:mx.armRow,...statusFor(mx.arm)};}\n"
        : ":{best:mx.arm,bestRow:mx.armRow,...statusFor(mx.arm)};\n")
      + '  const kind=sideKind(rows); if(kind)return {best:null,bestRow:rows[0],rank:KIND[kind].rank,color:kindColor(kind),kind};'],
    ['mixed: alerts arm the residents\' hours', 'function armFor(side, now){', "function armFor(side, now){\n  const mx=mixNow(side.rows,now); if(mx)return {armNs:mx.arm,armRow:mx.armRow,sweepingNow:false};"],
    ['mixed: an alert carries the residents\' rules', 'rules:(side.rows||[r0]).map(ruleOf)', `rules:(side.rows||[r0]).filter(r=>!r.mix||!(r.flags&${mixLim ? 640 : 128})).map(ruleOf)`],
    ['mixed: the verdict outside the paid hours', '\n\n  // the active side IS the verdict at the top',
      (permitMix ? "\n  // a side paid, then for permit holders only (mixNow): in its residents' hours, theirs until they end; a free hour reads as\n"
        + "  // any side's before its next rule, \"Park until\" the residents' hours\n"
        : "\n  // a side paid, then no parking (mixNow): outside its paid hours, its no parking hours read as any no parking side's\n")
      // (a side paid, then time limited is a side of the kind it reads as: `_kind`)
      + (!mixLim ? "  const _mix=!!(active.rows[0]&&active.rows[0].mix);\n" : MIX ? `  const _mix=!!(active.rows[0]&&active.rows[0].mix&&active.rows[0].mix.some(r=>${MIX.res}));\n` : '  const _mix=false;\n')
      + (permitMix ? "  if(_mix&&!_kind){const m=mixNow(active.rows,now);if(m&&m.cur){kicker='Permit holders only until';head=mixEnd(m);vClass='now';}}\n" : '')
      + '\n  // the active side IS the verdict at the top'],
    // (after the time limit kind's card where the page has both: Perth's)
    ['mixed: the card in both', `  const _pcard=_kind==='paid'${disc ? "||_kind==='disc'" : ''}?paidCard(`, `  const _pcard=_kind==='paid'${disc ? "||_kind==='disc'" : ''}||_mix?paidCard(`],
    ...(permitMix ? [
      ['mixed: no window facts', '  if(ns){\n    _facts.push([', '  if(ns&&!_mix){\n    _facts.push(['],
      ['mixed: no window line', '  const aSched=ns?', '  const aSched=ns&&!_mix?'],
      ['mixed: no holiday card', "  const _hol=typeof holidayNote==='function'?holidayNote(", "  const _hol=typeof holidayNote==='function'&&!_mix?holidayNote("],
      ['mixed: no empty schedule', "${ns||others.length?'<h2 class=\"secl\">Schedule</h2>':''}", "${(ns&&!_mix)||others.length?'<h2 class=\"secl\">Schedule</h2>':''}"]] : []),
    ['mixed: the other side', '    const k=s.kind||sideKind(s.rows);', "    const k=s.kind||sideKind(s.rows)||(s.rows[0]&&s.rows[0].mix?'paid':null), mo=k==='paid'&&!s.kind&&s.rows[0].mix&&mixNow(s.rows);"],
    ['mixed: the other side\'s words', "<div class=\"nx ${k==='free'?'green':''}\">${KIND[k].v}</div>", "<div class=\"nx ${k==='free'?'green':mo&&mo.cur?'red':''}\">${mo?mixUntil(mo):KIND[k].v}</div>"],
    ['mixed: the other side\'s fact', '  const _other=others.filter(o=>o.ns).sort(', '  const _other=others.filter(o=>o.ns&&!o.kind&&!mixRes(o.rows)).sort('],
    ['mixed: the other side\'s fact, residents', '  const _otherKind=!_other&&others.map(o=>o.kind||sideKind(o.rows)).find(Boolean);',
      "  const _otherKind=!_other&&others.map(o=>o.kind||sideKind(o.rows)||(mixRes(o.rows)?'mix':null)).find(Boolean);"],
    ['mixed: the other side\'s fact, its words', "KIND[_otherKind].fact,_otherKind==='free'?'green':'']);",
      `_otherKind==='mix'?${loadMix ? "(o=>{const m=o&&mixNow(o.rows);return m&&m.cur&&m.cur.row&&(m.cur.row.flags&1024)?'Loading zone':'No parking';})(others.find(o=>mixRes(o.rows)))" : `'${(MIX || MIX_BAN).fact}'`}:KIND[_otherKind].fact,_otherKind==='free'?'green':_otherKind==='mix'?'red':'']);`],
    ['mixed: the hover card', 'function previewHtml(group, side){',
      'function previewHtml(group, side){\n  {const mx=mixNow(side.rows);if(mx)return `<div class="tip-head">${mx.on?KIND.paid.v:mixUntil(mx)}</div>\n'
      + '    <div class="tip-where">${fmtRange(group.cnn)}${group.corridor||\'This block\'}${blkHtml(group.limits)}</div>\n'
      + '    <div class="tip-side">${side.blockside||\'Curbside\'}</div>`;}'],
    ['mixed: the citywide color', 'const st=r.kind?{rank:KIND[r.kind].rank,color:kindColor(r.kind)}:statusFor(nextSweep(r));',
      'const st=r.kind?{rank:KIND[r.kind].rank,color:kindColor(r.kind)}:r.mix?mixStatus(r):statusFor(nextSweep(r));'],
    ['mixed: no citywide hover card', 'if(best&&(!side||+best.start<+side.ns.start))side=', 'if(best&&!by[k][0].mix&&(!side||+best.start<+side.ns.start))side='],
    ['mixed: the legend', "has.add(r.kind||'timed');", mixLim ? "has.add(r.kind||(r.mix?(r.mixLim&&(r.flags&512)?(has.add('disc'),'free'):r.mixLim&&(r.flags&128)?'paid':'mix'):'timed'));"
      : "has.add(r.kind||(r.mix?'mix':'timed'));"],
    ['mixed: the legend\'s red', "red:has.has('timed')};", "red:has.has('timed')||has.has('mix')};"],
    ['mixed: no car pill', 'rows:rows.filter(r=>sideKeyOf(r)===s.key&&r.weekday)', 'rows:rows.filter(r=>sideKeyOf(r)===s.key&&r.weekday&&!r.mix)'],
    // (a side paid, then time limited in a free hour: its hover card's head green, as its line; and no holiday card, as a paid or a
    // time limited side has none: its line says a public holiday stops a sign that names its days, and its next hours skip them)
    ...(mixLim ? [['mixed: a free hour\'s hover card', 'const tipCls=()=>kind?KIND[kind].cls:verdictClass(side.ns);',
      "const tipCls=()=>mixFree(s.rows[0].mixLim&&mixNow(s.rows))?'ok':kind?KIND[kind].cls:verdictClass(side.ns);"],
    ['mixed: no holiday card for a side paid, then time limited', "  const _hol=typeof holidayNote==='function'" + (permitMix ? "&&!_mix" : '') + '?holidayNote(',
      "  const _hol=typeof holidayNote==='function'" + (permitMix ? "&&!_mix" : '') + "&&!(active.rows[0]&&active.rows[0].mixLim&&!_mix)?holidayNote("]] : []),
  );
  // A city whose plates can forbid parking at hours its data doesn't carry (city.json followSign, owner pick 2026-12-19, "Follow the
  // plate": São Paulo's Zona Azul plates add "Proibido 2ª a 6ª 07-21h", "Proibido 2ª a 6ª 06-09h"): outside a paid side's paid hours,
  // and outside a side's no parking hours where it has them (the mixed view), the side never reads free nor "Park until", but "Posted
  // sign", in gray, with no countdown: the verdict ("Outside the paid hours" / "Posted sign"), the other side's row and fact, the hover
  // card and the line's color, street and citywide, and the legend names that gray. Inside the paid hours, and in no parking hours, as
  // before: the paid card, its hours and its price stay at every hour. No alert arms for those hours (they are no rule). A city
  // without it keeps its page as it was.
  // (its no parking hours read through the mixed view: São Paulo's night Zona Azul and bus lanes; a city without it needs these edits
  // extended)
  if (c.followSign && !mixed) throw new Error(`city-page ${id}: followSign reads a side's no parking hours through the mixed view, which this city has none of`);
  if (c.followSign) edits.push(
    ['posted sign: the paid window now', "function paidBadge(row){const pn=paidNext(row); return pn?h24(pn.fromH)+' TO '+h24(pn.toH):'PAID';}",
      "function paidBadge(row){const pn=paidNext(row); return pn?h24(pn.fromH)+' TO '+h24(pn.toH):'PAID';}\n"
      + "// a paid side's paid window now (city.json followSign: outside it, the posted sign), and its color, worked out once a minute a side\n"
      + "const paidOn=row=>{const pn=paidNext(row),t=Date.now();return !!pn&&t>=+pn.start&&t<+pn.end;};\n"
      + "function paidStatus(r){const P=r.kindRules||[],t=Math.floor(Date.now()/6e4);\n"
      + "  if(P._f!==t){P._f=t;P._fs=paidOn(r)?{rank:KIND.paid.rank,color:kindColor('paid')}:{rank:1,color:getCSS('--gray')};}\n"
      + '  return P._fs;}'],
    ['posted sign: the verdict outside the paid hours', "else if(pn){kicker='Free until';head=sweepWords(pn,now).head;vClass='ok';}else head=paidDays(active.rows[0]);}",
      "else{kicker='Outside the paid hours';head='Posted sign';vClass='never';}}"],
    ['posted sign: the verdict outside the paid and no parking hours', '\n\n  // the active side IS the verdict at the top',
      "\n  if(_mix&&!_kind&&!(ns&&now>=ns.start&&now<ns.end)){kicker='Outside the paid hours';head='Posted sign';vClass='never';}\n\n  // the active side IS the verdict at the top"],
    // (and under it the next no parking hours' countdown in no green: the facts and schedule line never read clear before them)
    ['posted sign: no green countdown under it', '  const _arp=relPhrase(ns);', "  const _arp=(r=>vClass==='never'&&r.cls==='green'?{...r,cls:''}:r)(relPhrase(ns));"],
    ['posted sign: the street color outside them', ":{best:mx.arm,bestRow:mx.armRow,...statusFor(mx.arm)};\n", ":{best:mx.arm,bestRow:mx.armRow,rank:1,color:getCSS('--gray')};\n"],
    ['posted sign: the street color', '  const kind=sideKind(rows); if(kind)return {best:null,bestRow:rows[0],rank:KIND[kind].rank,color:kindColor(kind),kind};',
      "  const kind=sideKind(rows); if(kind==='paid'&&!paidOn(rows[0]))return {best:null,bestRow:rows[0],rank:1,color:getCSS('--gray'),kind};\n"
      + '  if(kind)return {best:null,bestRow:rows[0],rank:KIND[kind].rank,color:kindColor(kind),kind};'],
    ['posted sign: the citywide color', 'const st=r.kind?{rank:KIND[r.kind].rank,color:kindColor(r.kind)}:', "const st=r.kind==='paid'?paidStatus(r):r.kind?{rank:KIND[r.kind].rank,color:kindColor(r.kind)}:"],
    ['posted sign: the other side\'s row', 'KIND[k].v}', "k==='paid'&&!paidOn(s.rows[0])?'Posted sign':KIND[k].v}"],
    ['posted sign: the other side\'s fact, not a time', '  const _other=others.filter(o=>o.ns&&!o.kind&&!mixRes(o.rows)).sort(',
      '  const _other=others.filter(o=>o.ns&&!o.kind&&!mixRes(o.rows)&&!(o.rows[0]&&o.rows[0].mix)).sort('],
    ['posted sign: the other side\'s fact', "others.map(o=>o.kind||sideKind(o.rows)||(mixRes(o.rows)?'mix':null)).find(Boolean);",
      "others.map(o=>{const k=o.kind||sideKind(o.rows)||(mixRes(o.rows)?'mix':o.rows[0]&&o.rows[0].mix?'sign':null);return k==='paid'&&!paidOn(o.rows[0])?'sign':k;}).find(Boolean);"],
    ['posted sign: the other side\'s fact, its words', "KIND[_otherKind].fact,_otherKind==='free'", "_otherKind==='sign'?'Posted sign':KIND[_otherKind].fact,_otherKind==='free'"],
    ['posted sign: the hover card', '  if(side.kind)return `<div class="tip-head">${KIND[side.kind].v}</div>',
      "  if(side.kind)return `<div class=\"tip-head\">${side.kind==='paid'&&!paidOn(side.rows[0])?'Posted sign':KIND[side.kind].v}</div>"],
    ['posted sign: the hover card\'s gray', 'const tipCls=()=>kind?KIND[kind].cls:verdictClass(side.ns);',
      "const tipCls=()=>kind==='paid'&&!paidOn(s.rows[0])?'never':kind?KIND[kind].cls:s.rows[0]&&s.rows[0].mix&&!(side.ns&&Date.now()>=+side.ns.start&&Date.now()<+side.ns.end)?'never':verdictClass(side.ns);"],
    ['posted sign: the legend', '<span class="lst on" data-kind="paid"><i style="background:var(--meter)"></i>Paid</span>',
      '<span class="lst on" data-kind="paid"><i style="background:var(--meter)"></i>Paid</span><span class="lst on" data-kind="paid"><i style="background:var(--gray)"></i>Posted sign</span>'],
  );
  // a declared rule (Toronto's snow routes) or one that switches on a cycle (Duluth's weeks, Syracuse's days): the toast when its
  // alerts turn on says what they do
  if (winter && (c.winter.declared || c.winter.weekly || c.winter.daily || c.winter.semiweekly)) edits.push(['declared: the alerts toast', 'function armedToast(spot){', 'function armedToast(spot){\n  if(window.WINTER){const t=WINTER.armedToast(spot);if(t)return toast(t);}']);
  // a rule the City calls night by night (city.json winter.nightly: Ottawa, Sherbrooke, Trois-Rivières) is a no parking rule,
  // not a sweep: the sheet's facts, its verdict during a window and its other side say "no parking", like flag 32
  if (winter && c.winter.nightly) edits.push(['per night: no parking words', 'const isBanRow=r=>!!r&&(Number(r.flags)&32)!==0;',
    'const isBanRow=r=>!!r&&((Number(r.flags)&32)!==0||(Number(r.flags)&4)!==0);']);
  // a side-switching rule (Madison, Milwaukee, Grand Rapids) or a declared one (Toronto) is no sweep either: the sheet's first fact
  // says "No parking", the word lib/winter-ui.js gives the rest of its sheet
  const declared = winter && c.winter.declared && !c.winter.nightly;
  if (winter && !c.winter.nightly) edits.push(['side-switching: the no parking fact', "_facts.push([_ban?'No parking':'Sweeps',",
    "_facts.push([_ban||PLACE.isWinterRule(active.row)?'No parking':'Sweeps',"]);
  // ...and lib/winter-ui.js gives a declared rule at all hours its own facts: "All day", with no end time
  if (declared) edits.push(['declared: the first facts', '  if(ns){\n    _facts.push([', '  if(ns&&WS&&WS.facts)_facts.push(...WS.facts);\n  else if(ns){\n    _facts.push([']);
  // ...and a winter rule's first sheet's tip says when its alerts come, never "before the truck"
  if (winter) edits.push(['winter: the first sheet\'s tip', 'toast(tip); },800);', 'toast(window.WINTER&&WINTER.alertTip(active)||tip); },800);']);
  if (snow) edits.push(
    ['snow: the card\'s line', '${towHtml(group.cnn,active.blockside)||signTowHtml(active.rows)}',
      '${(window.SNOW&&SNOW.line(group,active))||towHtml(group.cnn,active.blockside)||signTowHtml(active.rows)}'],
    ['snow: the watch names its side', "cnn:String(group.cnn||''), sideKey:String(side.key||'')}:{}),",
      "cnn:String(group.cnn||''), sideKey:String(side.key||''), ...(window.SNOW?SNOW.spotExtra(group,side):{})}:{}),"],
  );
  if (!sweeps || perDay.every((n) => !n)) edits.push(['no day chips without sweeping', '<div class="dayrow" aria-label="Filter by sweep day">', '<div class="dayrow" aria-label="Filter by sweep day" style="display:none">']);
  // A public city has its own readable page (scripts/cities/city-pages.mjs): the welcome card and the menu's About open it.
  // A preview has none: its welcome card opens CURB's About, not San Francisco's landing page (index.html's link).
  edits.push(['welcome: the city\'s how it works', '<a class="wabout" href="/san-francisco">How it works →</a>', `<a class="wabout" href="${pub ? `/${id}/about` : '/about'}">How it works →</a>`]);
  // ---- winter alternate side parking (lib/winter-ui.js): hooks where the page decides colors, the sheet and alerts ----
  if (winter) edits.push(
    ['winter: map status', 'rows.forEach(r=>{const ns=nextSweep(r);const st=statusFor(ns);', 'rows.forEach(r=>{const ns=nextSweep(r);const st=window.WINTER?WINTER.statusFor(r,ns):statusFor(ns);'],
    ['winter: dashed until enforced', "const vis=L.polyline(ll,{color,weight:5,opacity:.95,lineCap:'round'}).on('click',click).addTo(segLayer);",
      "const vis=L.polyline(ll,{color,weight:5,opacity:.95,lineCap:'round',...(window.WINTER&&WINTER.lineStyle(s.rows,rank))}).on('click',click).addTo(segLayer);"],
    ['winter: citywide lines', '  if(dayFilter!=null){rules=rules.filter(r=>sweepsOnDay(r,dayFilter));if(!rules.length)return null;}',
      '  if(dayFilter!=null){rules=rules.filter(r=>sweepsOnDay(r,dayFilter));if(!rules.length)return null;}\n  if(window.WINTER){const w=WINTER.ovStyle(rules,ow);if(w!==undefined)return w;}'],
    ['winter: hover card', 'function previewHtml(group, side){', 'function previewHtml(group, side){\n  if(window.WINTER){const w=WINTER.tip(group,side);if(w)return w;}'],
    ['winter: arm a night not yet enforced', '  const {armNs,armRow,sweepingNow}=armFor(active,now);',
      '  const {armNs,armRow,sweepingNow}=(window.WINTER&&WINTER.arm(active,now))||armFor(active,now);\n  const WS=window.WINTER?WINTER.sheet(group,active):null;'],
    ['winter: the verdict', '  else{head=sweepWords(ns,now).head;}  // "Tue 9AM", or "Mon night" for a sweep starting before 6 AM',
      '  else{head=sweepWords(ns,now).head;}  // "Tue 9AM", or "Mon night" for a sweep starting before 6 AM\n  if(WS&&WS.head){vClass=WS.vClass;kicker=WS.kicker;head=WS.head;}'],
    ['winter: the schedule line', '  const aSched=ns?', '  const aSched=WS&&WS.sched!=null?WS.sched:ns?'],
    ['winter: tonight\'s sides', '  const sidesBlock=others.length?', '  const sidesBlock=WS&&WS.sides!=null?WS.sides:others.length?'],
    ['winter: the note', '    ${aSched}\n    ${_holRow}', "    ${aSched}\n    ${WS&&WS.note?WS.note:''}\n    ${_holRow}"],
    ['winter: no calendar before it starts', '${canRemind?`<button class="btn alt" id="calBtn">', '${canRemind&&!(WS&&WS.noCal)?`<button class="btn alt" id="calBtn">'],
    ['winter: calendar button may be absent', "    document.getElementById('calBtn').onclick=()=>{", "    if(document.getElementById('calBtn'))document.getElementById('calBtn').onclick=()=>{"],
    ['winter: calendar title', "'SUMMARY:🧹 Move car: street sweeping ('+street+')'", "'SUMMARY:'+((window.WINTER&&WINTER.calTitle(street))||'🧹 Move car: street sweeping ('+street+')')"],
    ['winter: calendar words', "'DESCRIPTION:Street sweeping starts now. Move your car. Block: '+block",
      "'DESCRIPTION:'+((window.WINTER&&WINTER.calDesc())||'Street sweeping starts now. Move your car.')+' Block: '+block"],
    ['winter: Google calendar title', "'&text='+encodeURIComponent('🧹 Move car: street sweeping ('+street+')')",
      "'&text='+encodeURIComponent((window.WINTER&&WINTER.calTitle(street))||'🧹 Move car: street sweeping ('+street+')')"],
    ['winter: Google calendar words', "'&details='+encodeURIComponent('Street sweeping starts. Move your car.\\nBlock: '+block)",
      "'&details='+encodeURIComponent(((window.WINTER&&WINTER.calDesc())||'Street sweeping starts. Move your car.')+'\\nBlock: '+block)"],
    ['winter: alerts panel arms it too', '    const {armNs,armRow}=armFor(side,now);', '    const {armNs,armRow}=(window.WINTER&&WINTER.arm(side,now))||armFor(side,now);'],
    ['winter: alerts panel keeps the rows', '    out[alertId(a)]={armNs,spot:alertSpotFor(', '    out[alertId(a)]={armNs,rows:mine,spot:alertSpotFor('],
    ['winter: alerts panel line', '  else if(x&&x.armNs){const rp=relPhrase(x.armNs);', '  else if(x&&window.WINTER&&(when=WINTER.apNext(x,level))){}\n  else if(x&&x.armNs){const rp=relPhrase(x.armNs);'],
    ['winter: the plate', '    <button class="dchip" data-day="0">Sun</button>\n  </div>\n</div>',
      '    <button class="dchip" data-day="0">Sun</button>\n  </div>\n  <div class="wplate" id="wPlate" hidden></div>\n</div>'],
  );
  // a side closed from one switch to the next (city.json winter.weekly: Duluth's weeks; winter.daily: Syracuse's days from
  // 6 PM): lib/winter-ui.js also words the
  // sheet's facts and gives the hover card's color. The page's own words would read one evening's window.
  if (winter && (c.winter.weekly || c.winter.daily || c.winter.semiweekly)) edits.push(
    ['weekly: the facts', '  const factsHtml=_pcard+(_facts.length?', '  if(WS&&WS.facts)_facts.splice(0,_facts.length,...WS.facts);\n  const factsHtml=_pcard+(_facts.length?'],
    ['weekly: the hover card\'s color', 'const tipCls=()=>kind?KIND[kind].cls:verdictClass(side.ns);', 'const tipCls=()=>kind?KIND[kind].cls:(window.WINTER&&WINTER.tipClass(side))||verdictClass(side.ns);'],
    ['weekly: the citywide hover card\'s color', 'el.classList.add(verdictClass(side.ns));', 'el.classList.add((window.WINTER&&WINTER.tipClass(side))||verdictClass(side.ns));'],
  );
  // ...and the Share texts and the report prefill, every winter rule's: the page's say "sweeps", with a date or "no more dates"
  if (winter) edits.push(
    ['winter: share this block', "    const text=`${group.corridor||'This block'}${group.limits?` (${fmtLimits(group.limits)})`:''}: sweeps ",
      "    const text=window.WINTER&&WINTER.shareText(group,active)||`${group.corridor||'This block'}${group.limits?` (${fmtLimits(group.limits)})`:''}: sweeps "],
    ['winter: share where I parked', "      +(armNs?` Next sweep ${sweepWords(armNs,new Date()).when}${armNs.holiday?' (holiday schedule)':''}.`:'');",
      "      +((window.WINTER&&WINTER.shareText(group,active,'parked'))||(armNs?` Next sweep ${sweepWords(armNs,new Date()).when}${armNs.holiday?' (holiday schedule)':''}.`:''));"],
    ['winter: the report prefill', '  const _repSched = ns ? ', "  const _repSched = window.WINTER&&WINTER.shareText(group,active,'report') ? WINTER.shareText(group,active,'report') : ns ? "],
  );
  // Share on a side whose rule isn't a sweep (until 2026-12-29 Madrid's paid sides were shared as "sweeps  12AM to 12AM", a no parking
  // window as "Next sweep"): the page's own words for it, in its language where its Share has one. After the winter edits, which
  // word a winter rule's; a declared city's are all theirs. A side that is swept keeps the page's text.
  const [block, armed] = ["`${group.corridor||'This block'}${group.limits?` (${fmtLimits(group.limits)})`:''}: sweeps ", "(armNs?` Next sweep ${sweepWords(armNs,new Date()).when}${armNs.holiday?' (holiday schedule)':''}.`:'')"];
  const inPage = british ? 'window.CURB_GB?CURB_GB.gb(t):t' : `${french && france ? '_frt' : danish ? '_dat' : german ? '_det' : portuguese ? '_ptt' : czech ? '_cst' : ''}(t)`;
  const byDate = winter && !(c.winter.weekly || c.winter.daily || c.winter.semiweekly || c.winter.declared);   // Madison, Milwaukee: a side by the date
  if (byDate || ((bans || c.kinds) && !(winter && c.winter.declared))) edits.push(
    ['share: a rule that isn\'t a sweep', 'async function shareOut(text,url,copied,event){', `// What Share says of a side whose rule isn't a sweep: its kind in the report's words, a paid or time limited one with its card's
// hours, and a no parking rule in the hover card's, with the day and hours a sweep would get ("Share this block"), or its next
// window (\`arm\`: "Share where I parked"). '' for a sweep: the page's own text.
function shareRule(group,side,arm){
  const say=t=>${inPage}, r0=side.rows[0], row=arm?arm.row:side.row||r0, k=side.kind||sideKind(side.rows)||(r0.mix?'paid':null);
  const hours=k==='paid'||k==='disc'?paidHours(r0).map(([d,w])=>d+', '+w).join(' · '):'', season=row&&PLACE.seasonText(row.months);
  const when=!isBanRow(row)${byDate ? '&&!PLACE.isWinterRule(row)' : ''}?'':arm?arm.ns&&sweepWords(arm.ns,new Date()).when
    :side.ns&&dayTag(row).replace(/\\B[A-Z]+/g,x=>x.toLowerCase())+' '+fmtHour(row.fromhour)+' to '+fmtHour(row.tohour)+(season?', '+season:'');
  const rule=[k&&[KIND[k].v,hours].filter(Boolean).map(say).join(' · '),when&&say(${permits || loading ? 'banWord(row).toLowerCase()' : "'no parking'"}+' '+when)].filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join('. ');
  const street=(group.corridor||'This block')+(group.limits?\` (\${fmtLimits(group.limits)})\`:'');
  return rule&&(arm?' '+rule+'.':${french && france ? "say(street+': sweeps @').replace(/(sweeps )?@$/,()=>rule)" : "street+': '+rule"});
}
async function shareOut(text,url,copied,event){`],
    ['share: this block', block, 'shareRule(group,active)||' + block],
    ['share: where I parked', armed, `(shareRule(group,active,{ns:armNs,row:armRow})||${armed})`],
  );
  // a side whose name has the word (Brisbane's "East side"): once, as the report says it
  if (data.b.some((b) => b.d.some(([, side]) => / side$/i.test(side || '')))) edits.push(['share: the side, once', "(SIDE_ABBR[active.blockside]||active.blockside)+' side'", "(SIDE_ABBR[active.blockside]||active.blockside).replace(/ side$/i,'')+' side'"]);
  // ...and the car pill, a declared rule's too: it now reads the car's side's winter rule (listed dates carry no weekday, so the pill
  // skipped them)
  if (winter && (c.winter.weekly || c.winter.daily || c.winter.semiweekly || declared)) edits.push(
    ['weekly: the car pill reads the weekly rule', 'rows:rows.filter(r=>sideKeyOf(r)===s.key&&r.weekday)', 'rows:rows.filter(r=>sideKeyOf(r)===s.key&&(r.weekday||PLACE.isWinterRule(r)))'],
    ['weekly: the car pill', '  if(!on||!ns){pill.hidden=true;return;}',
      "  const _wp=on&&CARINFO.rows&&window.WINTER&&WINTER.carPill(CARINFO.rows);\n"
      + "  if(_wp){pill.setAttribute('aria-label',(CAR.link?'The car':'Your car')+': '+_wp.t.toLowerCase()+', '+_wp.c+'. Open its side');\n"
      + "    pill.innerHTML=`<span class=\"cp-main\">${carTop(0,carStyle())}<span class=\"cp-k\">${CAR.link?'The car':'Your car'}</span><span class=\"cp-t\">${_wp.t}</span><span class=\"cp-c ${_wp.cls}\">${_wp.c}</span></span>`;pill.hidden=false;return;}\n"
      + '  if(!on||!ns){pill.hidden=true;return;}'],
  );
  // QLDTraffic's event notices (lib/qld-events.js, Brisbane and the Gold Coast): their details are the event's own words, left as
  // written (never "No parking" turned into Brisbane's "Clearway" by lib/i18n-gb.js's phrases); the line is Australian already
  if (susp === 'qld-events') edits.push(['the event\'s own words, as written', '<div class="towdet" id="towDet" hidden>', '<div class="towdet" id="towDet" data-no-i18n hidden>']);

  // the badge of paid hours that meet within a day (above), after the mixed and posted sign edits, which read its line as it was
  if (meetInDay) edits.push(['paid hours that meet: the badge', "h24(pn.fromH)+' TO '+h24(pn.toH)", "h24(pn.fromH)+' TO '+h24(paidDay(row,pn).pop().toH)"]);

  let out = src;
  for (const [what, find, rep, count = 1] of edits) {
    const n = typeof find === 'string' ? out.split(find).length - 1 : (out.match(new RegExp(find.source, find.flags.includes('g') ? find.flags : find.flags + 'g')) || []).length;
    if (n !== count) throw new Error(`city-page ${id}: "${what}" matched ${n} times, expected ${count}. index.html changed: update scripts/cities/city-page.mjs.`);
    out = typeof find === 'string' ? out.split(find).join(rep) : out.replace(find, () => rep);
  }
  // a British city: its head (title, descriptions, share card words) in British English for search engines and shares; the
  // body is rewritten as it renders (lib/i18n-gb.js)
  if (british) out = out.replace(/<head>[\s\S]*?<\/head>/, (h) => globalThis.CURB_GB.gbHtml(h, { sections: false, ...gbOpts }));
  const banner = `<!-- GENERATED by scripts/cities/city-page.mjs from index.html and data/${id}/. Do not edit: change index.html, the edits there or the city's data. -->\n`;
  out = out.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n' + banner);
  fs.writeFileSync(`${ROOT}${id}.html`, out);
  // the city's Home Screen web app (iPhone alerts)
  const manifest = JSON.parse(fs.readFileSync(ROOT + 'manifest-boston.json', 'utf8'));
  Object.assign(manifest, { name: pub ? `CURB ${name}` : `CURB ${name} (preview)`, short_name: `CURB ${name}`.slice(0, 12),
    description: pub ? `${name} ${seo.term}, block by block, from ${words.source || "the City's open data"}.` : `${name} ${what}, block by block. A preview on ${words.source || "the City's open data"}.`,
    start_url: `/${id}`, scope: '/', id: `/${id}` });
  fs.writeFileSync(`${ROOT}manifest-${id}.json`, JSON.stringify(manifest, null, 2) + '\n');
  // curb.guide/<id> serves the page: its rewrite in vercel.json, next to Boston's
  const vercel = JSON.parse(fs.readFileSync(ROOT + 'vercel.json', 'utf8'));
  if (!vercel.rewrites.some((r) => r.source === '/' + id)) {
    const at = vercel.rewrites.findIndex((r) => r.source === '/tickets');
    vercel.rewrites.splice(at < 0 ? vercel.rewrites.length : at, 0, { source: '/' + id, destination: `/${id}.html` });
    fs.writeFileSync(ROOT + 'vercel.json', JSON.stringify(vercel, null, 2) + '\n');
  }
  // ...and the page's copy in each of the city's languages, <id>/<lang>.html with its own rewrite (scripts/cities/city-page-lang.mjs)
  const written = copies.map((copy) => writeLangCopy({ id, html: out, ...copy }));
  return { id, edits: edits.length, kb: Math.round(out.length / 1024), blocks: data.b.length, hoods: hoods.length, copies: written.map((w) => `${w.path} (${w.texts} texts)`) };
}

const all = Object.keys(globalThis.CITY_CONFIGS);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
for (const id of ids) {
  if (!all.includes(id)) throw new Error(`${id} is not in lib/city-configs.js: run node scripts/cities/configs.mjs first`);
  const r = cityPage(id);
  console.error(`[city-page] wrote ${id}.html (${r.edits} edits, ${r.kb} KB, ${r.blocks} blocks, ${r.hoods} neighborhoods), manifest-${id}.json and its route${r.copies.length ? `, and ${r.copies.join(', ')}` : ''}`);
}
