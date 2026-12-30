#!/usr/bin/env node
// The readable pages next to the public city maps, GENERATED (never hand-edit them):
//   <id>/about.html  (/<id>/about)  How the rule works in that city, in plain words: the City's rule, when it applies,
//                                    the fine and towing, the holidays, where the data comes from (each source with its
//                                    license and fetch date, and the agency's own page) and the way to the map. One per
//                                    public city (scripts/cities/public.mjs), from data/<id>/city.json and segments.json.
//   cities.html      (/cities)       Every city CURB maps: a map of North America with a pin per city
//                                    (basemap/north-america.svg, scripts/cities/hub-map.mjs), the cities by state or province
//                                    with what each covers, when its data was built and its sources, then Europe's map and
//                                    its cities by country (basemap/europe.svg; only once a city there is public: owner,
//                                    2026-12-14, "/cities gets a map per continent"), the cities in progress, and the form
//                                    to request a city (POST /api/city-request).
// Both take the About page's styles (about.html), as the Boston pages do, and site.js's nav and footer (a city page's
// body names its city, so site.js shows that city's links). Also writes their rewrites in vercel.json.
// A city's /<id>/about is its landing page (owner, 2026-11-30: "a landing page per city ... same structure for all cities"):
// the rule, today, the rules in plain words, its neighborhoods (scripts/cities/city-hoods.mjs hoodLinks), its holidays and
// its sources, in that order on every city; San Francisco's (/san-francisco, scripts/build-sf-page.mjs) follows it.
// Run after configs.mjs and city-page.mjs: node scripts/cities/city-pages.mjs
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import '../../lib/sweep-core.js';
import '../../lib/city.js';
import '../../lib/i18n-gb.js';
import { PUBLIC, IN_PROGRESS, BOSTON, ruleTerm, sweepsIn, seoWords, jsonLd, signFirst, wholeBlocks } from './public.mjs';
import { W as MAP_W, CONTINENTS, PICTURES, pictureOf } from './hub-map.mjs';
// city-hoods.mjs imports this file's page frame too; neither reads the other's exports until a page is built
import { hoodLinks } from './city-hoods.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => JSON.parse(fs.readFileSync(ROOT + f, 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => Number(n).toLocaleString('en-US');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const longDay = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
// a holiday table's date: "Friday," may wrap, "December 25, 2026" stays on one line
export const dateCell = (iso) => esc(longDay(iso)).replace(/ (?=\d)/g, '&nbsp;');
const ver = (f) => createHash('sha1').update(fs.readFileSync(ROOT + f)).digest('hex').slice(0, 8);
// A source's link a person can open: its page, else its address
const linkOf = (s) => (typeof s.page === 'string' && /^https:/.test(s.page) ? s.page : typeof s.url === 'string' && /^https?:/.test(s.url) ? s.url : '');
const WINTER_MONTHS = (1 << 10) | (1 << 11) | 1 | 2 | 4 | 8;   // November to April
const slug = (s) => 'in-' + String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- each public city's facts, from its build ----------------------------------------------------------------------------
export function cityFacts(id) {
  const c = read(`data/${id}/city.json`), seg = read(`data/${id}/segments.json`), blocks = wholeBlocks(seg.b);
  // for the "today" answer: season = the months a weekly or monthly rule runs (4095 = all year, 0 = no such rule); listed =
  // every date a rule on listed dates runs (Chicago's sweeps, Norfolk's, Saint Paul's fall sweep)
  let sides = 0, nonWinter = 0, flagged = 0, winterish = false, season = 0;
  const listed = new Set();
  for (const b of blocks) {
    sides += b.d.length;
    for (const [, , rules] of b.d) {
      const winterHours = new Set();
      for (const r of rules) {
        if (r[5] & 4) { winterish = true; continue; }          // a side-switching winter rule (Madison, Milwaukee)
        nonWinter++;
        if (r[5] & 1) flagged++;                               // runs on holidays too
        if (r[5] & 8 || (r[4] && !(r[4] & ~WINTER_MONTHS))) { winterish = true; winterHours.add(r[1] + '-' + r[2]); continue; }   // a rule only in winter (Chicago's overnight ban)
        if (r[0] !== -1) season |= r[4] || 4095;
      }
      // dates at a winter rule's hours on the same side are that rule too (Chicago's ban lists its last morning, April 1)
      for (const r of rules) if (r[0] === -1 && !(r[5] & 4) && !winterHours.has(r[1] + '-' + r[2]))
        for (const d of Array.isArray(r[6]) ? r[6] : (seg.dates || {})[r[6]] || []) listed.add(d);
    }
  }
  const term = ruleTerm(c), sweeps = sweepsIn(c);
  // not twice (Toronto's winter parking), and not for a rule that switches on a cycle all year (Duluth's alternate side parking,
  // Syracuse's odd/even)
  // (a city that covers only some of its streets names them instead, city.json covers: Sydney's Waverley, Chatswood and New Year's Eve)
  const covers = c.covers || [cap(term), ...((winterish || c.winter) && !/winter/i.test(term) && !(c.winter && (c.winter.weekly || c.winter.daily)) ? ['Winter rules'] : [])];   // Buffalo's half weeks keep it: its bus route ban
  return { id, c, name: c.name, region: c.region || '', blocks: blocks.length, sides, generated: String(seg._meta.generated).slice(0, 10),
    term, sweeps, covers, nonWinter, flagged, season, listed: [...listed].sort(), path: '/' + id, about: `/${id}/about`,
    kinds: c.kinds ? kindsOf(c, seg) : null };
}

// A city of kinds of curb (city.json `kinds`: Austin): its sides by kind as its map reads them (lib/city.js), paid in its hours,
// time limited (free up to a longest stay in its hours: Geneva's Blue Zone, Copenhagen's 3 hour zones), no parking at set hours,
// never open, or free, and whether its paid and its no parking rules stop on holidays ('stop', 'run' or 'mixed'; null without
// such rules). Paid curbs whose holidays are priced as Sundays are 'sunday' (Amsterdam, "Op feestdagen gelden dezelfde
// parkeertarieven en tijden als op zondagen": every paid rule that runs on holidays is on a list of them at its side's Sunday hours
// and rate; `sundays` those dates, `freeDays` the other holidays' names, free: King's Day), and mixed ones where most paid sides
// charge on holidays 'mostRun' (Sydney's every-day signs).
function kindsOf(c, seg) {
  const place = globalThis.makeCity(c), n = { paid: 0, disc: 0, hours: 0, never: 0, free: 0 }, hol = { paid: new Set(), ban: new Set() };
  const H = c.holidays || {}, win = (r) => [r[1], r[2], r[7] ?? ''].join('|'), sundays = new Set();
  let paidSides = 0, freeSides = 0, sundayPriced = true;
  for (const b of wholeBlocks(seg.b)) {
    const kind = new Map(place.rowsOf(b).map((r) => [r.cnnrightleft, r.kind]));
    for (const [side, , rules] of b.d) {
      const k = kind.get(side);
      n[k === 'nostop' ? 'never' : k || 'hours']++;
      for (const r of rules) if (r[5] & 128) hol.paid.add(!!(r[5] & 1)); else if (r[5] & 32) hol.ban.add(!!(r[5] & 1));
      // its paid hours on holidays: none (free then), or the side's Sunday hours on a list of holidays
      const paid = rules.filter((r) => r[5] & 128), onHol = paid.filter((r) => r[5] & 1);
      if (!paid.length) continue;
      paidSides++;
      if (!onHol.length) { freeSides++; continue; }
      const sun = new Set(paid.filter((r) => r[0] === 0 && !(r[5] & 1)).map(win));
      for (const r of onHol) {
        const days = r[0] === -1 ? (Array.isArray(r[6]) ? r[6] : (seg.dates || {})[r[6]]) || [] : [];
        if (!days.length || !days.every((d) => H[d]) || !sun.has(win(r))) sundayPriced = false;
        days.forEach((d) => sundays.add(d));
      }
      if ([...sun].some((w) => !onHol.some((r) => win(r) === w))) sundayPriced = false;
    }
  }
  const mode = (s) => (!s.size ? null : s.size > 1 ? 'mixed' : s.has(true) ? 'run' : 'stop');
  const paidMode = mode(hol.paid), paidHol = paidMode !== 'mixed' ? paidMode : sundayPriced ? 'sunday' : freeSides * 2 < paidSides ? 'mostRun' : 'mixed';
  return { ...n, paidHol, banHol: mode(hol.ban), ...(paidHol === 'sunday' ? { sundays: [...sundays].sort(),
    freeDays: [...new Set(Object.keys(H).sort().filter((d) => !sundays.has(d)).map((d) => H[d]))] } : {}) };
}

// Boston's entry on the hub. Built by hand (boston-page.mjs, boston-pages.mjs), it has no city.json: its place and name come
// from public.mjs's BOSTON, its sources, size and date from its data. Its page at /boston/about is boston-pages.mjs's.
function bostonFacts() {
  const seg = read('data/boston/segments.json');
  return { ...BOSTON, c: { center: BOSTON.center, sources: seg._meta.sources }, blocks: seg.b.length,
    generated: String(seg._meta.generated).slice(0, 10), covers: ['Street cleaning', 'Paid and permit curbs'], path: '/boston', about: '/boston/about' };
}

// San Francisco's entry on the hub: its own data (DataSF, live) and pages
export const SF = { id: 'sf', name: 'San Francisco', region: 'California', path: '/', about: '/san-francisco', center: [37.7749, -122.4194],
  covers: ['Street sweeping', 'Ticket times', 'Permits, meters and loading zones'], live: true,
  sources: [
    { name: 'Street Sweeping Schedule (DataSF)', url: 'https://data.sf.gov/d/yhqp-riqs', license: 'ODC PDDL' },
    { name: 'Parking Citations (DataSF), and SFMTA records request #26-5453', url: 'https://data.sf.gov/d/ab4h-6ztd', license: 'ODC PDDL' },
    { name: 'Residential parking permit areas (DataSF)', url: 'https://data.sf.gov/d/hi6h-neyh', license: 'ODC PDDL' },
    { name: 'Parking meters (DataSF)', url: 'https://data.sf.gov/d/8vzz-qzz9', license: 'ODC PDDL' },
  ] };

// ---- the page frame, like the Boston pages: the About page's styles, site.js's nav and footer ----------------------------
const about = fs.readFileSync(ROOT + 'about.html', 'utf8');
const aboutStyle = /<style>([\s\S]*?)<\/style>/.exec(about)[1];
const EXTRA = `
  .k{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-soft)}
  .sec{padding-top:clamp(44px,7vh,76px)}
  .sec h2{font-family:'Anton',sans-serif;font-size:clamp(30px,4.6vw,48px);text-transform:uppercase;line-height:.96;margin:6px 0 0}
  .lede{margin-top:12px;color:var(--ink-soft);font-weight:600;max-width:46em}
  .lede b{color:var(--ink)}
  .lede a,.qa p a,.note a{color:var(--ink);font-weight:800;text-underline-offset:3px}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-top:8px}
  .stat{border:3px solid var(--ink);border-radius:14px;background:var(--sign);box-shadow:5px 5px 0 var(--ink);padding:14px 16px}
  .stat b{display:block;font-family:'Anton',sans-serif;font-size:clamp(26px,4vw,38px);line-height:1;overflow-wrap:anywhere}
  .stat span{display:block;margin-top:6px;font-size:13.5px;font-weight:700;color:var(--ink-soft);line-height:1.35}
  .tbl{width:100%;border-collapse:collapse;margin-top:22px;font-size:14.5px}
  .tbl th{text-align:left;font-size:11.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-soft);padding:0 10px 8px 0}
  .tbl td{padding:11px 10px 11px 0;border-top:2px solid rgba(23,21,15,.2);vertical-align:top;font-weight:600;color:var(--ink-soft)}
  .tbl td b{color:var(--ink);font-weight:800}
  .tbl tr.past td{opacity:.45}
  .tbl tr.next td{background:rgba(31,158,90,.12)}
  .tbl tr.next td:first-child b::after{content:'next';margin-left:8px;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;background:var(--green);color:#fff;border-radius:999px;padding:2px 7px;vertical-align:1px}
  .note{margin-top:14px;font-size:13.5px;font-weight:600;color:var(--ink-soft);max-width:52em}
  .srcs .src .sh{overflow-wrap:anywhere}
  .srcs .src p .lic{display:block;font-size:12.5px;font-weight:700;color:var(--ink-soft);margin-top:2px}
  .crumbs{font-size:13px;font-weight:700;color:var(--ink-soft);display:flex;flex-wrap:wrap;gap:6px}
  .crumbs a{color:var(--ink-soft);text-underline-offset:3px}
  .attrib{margin-top:26px;font-size:12px;font-weight:600;color:var(--ink-soft)}
  .today{margin:16px 0 10px;max-width:40em;display:inline-block;font-size:15px;font-weight:800;line-height:1.4;background:var(--sign);border:2.5px solid var(--ink);border-radius:14px;box-shadow:3px 3px 0 var(--ink);padding:9px 14px;text-wrap:pretty}
`;

// A Swedish city's readable pages (city.json languages 'sv' and words_sv: Stockholm) read in Swedish, as its map does: lib/i18n-sv.js
// translates them as they render, by the same rule (Swedish unless the reader picked English, or the browser's first language is
// English), with a link by the breadcrumb to switch; the city's own sentences go in as phrases (city.json words and words_sv)
export function swedishOf(id) {
  let c = null; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return null; }
  if (!c || !(c.languages || []).includes('sv') || !c.words_sv) return null;
  const w = c.words || {}, sv = c.words_sv;
  return [[w.rule, sv.rule], [w.when, sv.when], [w.afterpass, sv.afterpass], [w.dataNotes, sv.dataNotes], [w.alerts, sv.alerts], [w.holidays, sv.holidays],
    [c.fineNote, sv.fineNote], [w.source, sv.source], [(c.credit || '').replace(/\.$/, ''), (sv.credit || '').replace(/\.$/, '')],
    ...Object.entries(sv.pages || {})].filter(([en, x]) => en && x);
}
// (the City's own word for its rule, city.json words_sv.terms: Malmö's miljöparkering where the layer says servicetid)
const swedishTerms = (id) => { try { return JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')).words_sv?.terms || null; } catch { return null; } };
const swedishScript = (words, terms) => `<script src="/lib/i18n-sv.js?v=${ver('lib/i18n-sv.js')}"></script>
<script>window.CURB_SV&&CURB_SV.startI18n(${jsonLd(words)},{read:true${terms ? ',terms:' + jsonLd(terms) : ''}});</script>`;
// An Italian city's readable pages (city.json languages 'it' and words_it: Florence) read in Italian, as its map does: lib/i18n-it.js
// translates them as they render, by the same rule as Swedish, with a link by the breadcrumb to switch; the city's own sentences
// go in as phrases (city.json words and words_it), its name last ("Florence" is Firenze)
export function italianOf(id) {
  let c = null; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return null; }
  if (!c || !(c.languages || []).includes('it') || !c.words_it) return null;
  const w = c.words || {}, it = c.words_it;
  return [[w.rule, it.rule], [w.when, it.when], [w.afterpass, it.afterpass], [w.dataNotes, it.dataNotes], [w.alerts, it.alerts], [w.holidays, it.holidays],
    [c.fineNote, it.fineNote], [w.source, it.source], [(c.credit || '').replace(/\.$/, ''), (it.credit || '').replace(/\.$/, '')],
    ...Object.entries(it.pages || {}), [c.name, it.name]].filter(([en, x]) => en && x);
}
const italianScript = (words) => `<script src="/lib/i18n-it.js?v=${ver('lib/i18n-it.js')}"></script>
<script>window.CURB_IT&&CURB_IT.startI18n(${jsonLd(words)},{read:true});</script>`;
// A Portuguese-language city's readable pages (city.json languages 'pt-PT' or 'pt-BR' and words_pt: Lisbon) read in Portuguese, as its
// map does: lib/i18n-pt.js translates them as they render, by the same rule as Swedish, with a link by the breadcrumb to switch; the
// city's own sentences go in as phrases (city.json words and words_pt), its sources' names and licences (words_pt.pages), its name
// last ("Lisbon" is Lisboa)
export function portugueseOf(id) {
  let c = null; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return null; }
  const dialect = c && (c.languages || []).find((l) => /^pt-(PT|BR)$/.test(l));
  if (!dialect || !c.words_pt) return null;
  const w = c.words || {}, p = c.words_pt, cut = (x) => String(x || '').replace(/\.$/, '');
  return { dialect, hood: p.hood, words: [[w.rule, p.rule], [w.afterpass, p.afterpass], [w.dataNotes, p.dataNotes], [w.alerts, p.alerts], [w.holidays, p.holidays],
    [c.fineNote && cut(c.fineNote) + '.', p.fineNote && cut(p.fineNote) + '.'], [w.source, p.source], [cut(c.credit), cut(p.credit)],
    ...Object.entries(p.pages || {}), [c.name, p.name]].filter(([en, x]) => en && x) };
}
const portugueseScript = ({ words, dialect, hood }) => `<script src="/lib/i18n-pt.js?v=${ver('lib/i18n-pt.js')}"></script>
<script>window.CURB_PT&&CURB_PT.startI18n(${jsonLd(words)},${jsonLd({ dialect, ...(hood ? { hood } : {}), read: true })});</script>`;
// A Danish city's readable pages (city.json languages 'da' and words_da: Copenhagen) read in Danish, as its map does: lib/i18n-da.js
// translates them as they render, by the same rule as Swedish, with a link by the breadcrumb to switch; the city's own sentences
// go in as phrases (city.json words and words_da: its sources' names in `pages`, the paid card's zones), its name last
// ("Copenhagen" is København)
export function danishOf(id) {
  let c = null; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return null; }
  if (!c || !(c.languages || []).includes('da') || !c.words_da) return null;
  const w = c.words || {}, da = c.words_da, cut = (x) => String(x || '').replace(/\.$/, '');
  return [[w.rule, da.rule], [w.when, da.when], [w.afterpass, da.afterpass], [w.dataNotes, da.dataNotes], [w.alerts, da.alerts], [w.holidays, da.holidays],
    [c.fineNote && cut(c.fineNote) + '.', da.fineNote && cut(da.fineNote) + '.'], [c.fineNote, da.fineNote], [w.source, da.source], [cut(c.credit), cut(da.credit)],
    [c.agency, da.agency], ...Object.entries(da.pages || {}), [c.name, da.name]].filter(([en, x]) => en && x);
}
const danishScript = (words) => `<script src="/lib/i18n-da.js?v=${ver('lib/i18n-da.js')}"></script>
<script>window.CURB_DA&&CURB_DA.startI18n(${jsonLd(words)},{read:true});</script>`;
// A German city's readable pages (city.json languages 'de-CH', 'de-AT' or 'de' and words_de: Basel, Vienna) read in German, as its map does: lib/i18n-de.js
// translates them as they render, by the same rule (German unless the reader picked English, or the browser's first language is
// English), with a link by the breadcrumb to switch; the city's own sentences go in as phrases, in Switzerland's words for a Swiss city
export function germanOf(id) {
  let c = null; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return null; }
  if (!c || !(c.languages || []).some((l) => /^de\b/.test(l)) || !c.words_de) return null;
  const w = c.words || {}, d = c.words_de, cut = (x) => String(x || '').replace(/\.$/, '');
  return { dialect: c.languages.find((l) => /^de-(CH|AT)$/.test(l)) || 'de',
    words: [[w.rule, d.rule], [w.afterpass, d.afterpass], [w.dataNotes, d.dataNotes], [w.alerts, d.alerts], [w.holidays, d.holidays],
      [c.fineNote && cut(c.fineNote) + '.', d.fineNote && cut(d.fineNote) + '.'], [c.fineNote, d.fineNote], [cut(c.credit), cut(d.credit)],
      // (its own questions and answers, words.faq and words_de.faq; its sources' wording, and its name last: Vienna's "the City of
      // Vienna's open data", "Wien")
      ...(w.faq || []).flatMap(([q, x], i) => [[q, ((d.faq || [])[i] || [])[0]], [x, ((d.faq || [])[i] || [])[1]]]),
      [w.source, d.source], ...Object.entries(d.pages || {}), [c.name, d.name]].filter(([en, x]) => en && x) };
}
const germanScript = (g) => `<script src="/lib/i18n-de.js?v=${ver('lib/i18n-de.js')}"></script>
<script>window.CURB_DE&&CURB_DE.startI18n(${jsonLd(g.words)},${JSON.stringify(g.dialect)},{read:true});</script>`;
// A Czech city's readable pages (city.json languages 'cs' and words_cs: Prague) read in Czech, as its map does: lib/i18n-cs.js
// translates them as they render, by the same rule as Danish, with a link by the breadcrumb to switch; the city's own sentences go
// in as phrases (city.json words and words_cs: its sources' names in `pages`, the paid card's zones), its name last ("Prague" is Praha)
export function czechOf(id) {
  let c = null; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return null; }
  if (!c || !(c.languages || []).includes('cs') || !c.words_cs) return null;
  const w = c.words || {}, cs = c.words_cs, cut = (x) => String(x || '').replace(/\.$/, '');
  return [[w.rule, cs.rule], [w.when, cs.when], [w.afterpass, cs.afterpass], [w.dataNotes, cs.dataNotes], [w.alerts, cs.alerts], [w.holidays, cs.holidays],
    [c.fineNote && cut(c.fineNote) + '.', cs.fineNote && cut(cs.fineNote) + '.'], [c.fineNote, cs.fineNote], [w.source, cs.source], [cut(c.credit), cut(cs.credit)],
    [c.agency, cs.agency], ...Object.entries(cs.zones || {}), ...Object.entries(cs.pages || {}), [c.name, cs.name]].filter(([en, x]) => en && x);
}
const czechScript = (words) => `<script src="/lib/i18n-cs.js?v=${ver('lib/i18n-cs.js')}"></script>
<script>window.CURB_CS&&CURB_CS.startI18n(${jsonLd(words)},{read:true});</script>`;
// A Dutch-language city's readable pages (city.json words_nl: Amsterdam, Den Haag, Gent) in Dutch as they render, like its map
// (lib/i18n-nl.js: Dutch unless the browser's first language is English, the map's choice kept on the device), its own sentences
// as phrases, Gent's in Belgium's words
function dutchLayer(id) {
  let c; try { c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')); } catch { return ''; }
  const w = c.words || {}, n = c.words_nl, cut = (x) => String(x || '').replace(/\.$/, '');
  // a city in French and Dutch (Brussels) keeps its readable pages in English, as France's are: this layer alone would greet a
  // French-speaking visitor in Dutch
  if (!n || (c.languages || []).some((l) => /^fr\b/.test(l))) return '';
  const pairs = [[w.rule, n.rule], [w.afterpass, n.afterpass], [w.alerts, n.alerts], [w.dataNotes, n.dataNotes], [w.holidays, n.holidays], [c.fineNote && cut(c.fineNote) + '.', n.fineNote && cut(n.fineNote) + '.'],
    [c.agency, n.agency], ...(w.faq || []).flatMap(([q, a], i) => [[q, ((n.faq || [])[i] || [])[0]], [a, ((n.faq || [])[i] || [])[1]]]),
    ...(c.sources || []).map((x, i) => [x.name, ((n.sources || [])[i])])].filter(([en, t]) => en && t);
  return `\n<script src="/lib/i18n-nl.js?v=${ver('lib/i18n-nl.js')}"></script>\n<script>window.CURB_NL&&CURB_NL.startI18n(${JSON.stringify(pairs).replace(/</g, '\\u003c')},${JSON.stringify({ ...((c.languages || []).includes('nl-BE') ? { be: true } : {}), ...(n.hood ? { hood: n.hood } : {}) })});</script>`;
}
// A British city's readable pages (city.json languages 'en-GB': Camden) in British English, as its map is: the text and the
// attributes people read go through lib/i18n-gb.js (gbHtml) as the page is written
// (an Australian city's, 'en-AU': Brisbane, in its dialect, with its own words, city.json words_au.phrases)
export const britishOf = (id) => { try { const c = JSON.parse(fs.readFileSync(`${ROOT}data/${id}/city.json`, 'utf8')), l = c.languages || [];
  return l.includes('en-AU') ? { dialect: 'en-AU', phrases: (c.words_au && c.words_au.phrases) || [] } : l.includes('en-GB') ? {} : null; } catch { return null; } };
export function page(o) {
  const html = pageHtml(o), gb = o.city && britishOf(o.city.id);
  return gb ? globalThis.CURB_GB.gbHtml(html, gb) : html;
}
function pageHtml({ path, title, description, image, body, ld, city = null, script = '', style = '', generator = 'scripts/cities/city-pages.mjs' }) {
  const sv = city && swedishOf(city.id);
  if (sv) script = swedishScript(sv, swedishTerms(city.id)) + (script ? '\n' + script : '');
  const itw = city && italianOf(city.id);
  if (itw) script = italianScript(itw) + (script ? '\n' + script : '');
  const ptw = city && portugueseOf(city.id);
  if (ptw) script = portugueseScript(ptw) + (script ? '\n' + script : '');
  const daw = city && danishOf(city.id);
  if (daw) script = danishScript(daw) + (script ? '\n' + script : '');
  const de = city && germanOf(city.id);
  if (de) script = germanScript(de) + (script ? '\n' + script : '');
  const csw = city && czechOf(city.id);
  if (csw) script = czechScript(csw) + (script ? '\n' + script : '');
  return `<!DOCTYPE html>
<!-- GENERATED by ${generator}. Do not edit: change the script (or the city's data) and rerun it. -->
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="https://curb.guide${path}">
<script type="application/ld+json">
${jsonLd(ld)}
</script>
<meta property="og:type" content="website">
<meta property="og:site_name" content="CURB">
<meta property="og:title" content="${esc(title.replace(/ \| CURB$/, ''))}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="https://curb.guide${path}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${image}">
<link rel="icon" type="image/svg+xml" href="/icons/favicon.svg">
<link rel="icon" sizes="any" href="/favicon.ico">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Hanken+Grotesk:wght@500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/site.css?v=${ver('site.css')}">
<script src="/site.js?v=${ver('site.js')}" defer></script>
<style>${aboutStyle}</style>
<style>${EXTRA}</style>${style ? `\n<style>${style}</style>` : ''}
</head>
<body${city ? ` data-city="${esc(city.id)}" data-city-name="${esc(city.name)}"${city.data ? ` data-city-data="${esc(city.data)}"` : ''}${city.hoods === false ? ' data-city-hoods="0"' : ''}` : ''}>

<!-- nav injected by /site.js -->

<main>
${body}
</main>
${script}${city ? dutchLayer(city.id) : ''}
</body>
</html>
`;
}

// ---- /<id>/about ----------------------------------------------------------------------------------------------------------
export const TOW = { yes: 'and the car can be towed', sometimes: 'and on some streets the car can be towed', no: 'with no tow' };
function holidayLine(f) {
  if (!f.sweeps || !f.nonWinter) return '';
  if (!f.flagged) return `${cap(f.term)} stops on these holidays, and CURB's colors and alerts skip them.`;
  if (f.flagged === f.nonWinter) return 'CURB keeps the rules on these days too, to be safe. The posted sign has the final word.';
  return 'Most rules stop on these holidays. Rules that run anyway, like some overnight ones, stay on: CURB\'s colors and alerts already know which.';
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// a season in words: "April to November" (one run of months, wrapping past December), else the months one by one
function monthsWords(mask) {
  const on = (m) => (mask >> ((m + 12) % 12)) & 1;
  const start = MONTHS.findIndex((_, m) => on(m) && !on(m - 1));
  if (start < 0) return '';
  let end = start; while (on(end + 1) && end - start < 11) end++;
  const run = MONTHS.every((_, m) => !!on(m) === ((m - start + 12) % 12 <= end - start));
  return run ? `${MONTHS[start]} to ${MONTHS[end % 12]}` : MONTHS.filter((_, m) => on(m)).join(', ');
}
// "Is there street sweeping today?": the answer for any day (the page is static), and the facts the page's script reads to
// answer for today, in the city's time. Sweeping cities only: a winter or night rule (Milwaukee, Toronto) runs by its own switch.
function todayFacts(f, owner) {
  // a City that names no holidays has none to stop on (Everett, Revere): CURB keeps its rules on, as the page's holidays section says
  const listsHolidays = Object.keys(f.c.holidays || {}).length > 0;
  const holidays = !listsHolidays || f.flagged === f.nonWinter ? 'run' : f.flagged ? 'mixed' : 'stop';   // called only with rules (f.nonWinter)
  const when = f.season === 4095 ? 'It runs all year.'
    : f.season ? `It runs ${monthsWords(f.season)}.`
    : f.listed.length ? `It runs on the dates the ${owner} lists for each block: in CURB's data, ${longDay(f.listed[0])} to ${longDay(f.listed[f.listed.length - 1])}.` : '';
  const hol = { stop: `It stops on the ${owner}'s holidays.`, run: 'It runs on holidays too.', mixed: `Most of it stops on the ${owner}'s holidays; some overnight rules still run.` }[holidays];
  const answer = `${when} On a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep. ${hol}`.trim();
  return { answer, data: { holidays, season: f.season, seasonWords: monthsWords(f.season), listed: f.listed, term: f.term } };
}
const TODAY_SCRIPT = (tz, hol, t) => `<script>
(function(){
  var e=document.getElementById('today'); if(!e)return;
  var H=${jsonLd(hol)}, T=${jsonLd(t)}, tz=${JSON.stringify(tz)}, now=new Date();
  var iso=now.toLocaleDateString('en-CA',{timeZone:tz}), m=+iso.slice(5,7)-1;
  var day=function(d){return d.toLocaleDateString('en-US',{timeZone:tz,weekday:'long',month:'long',day:'numeric'});};
  // the season first (a holiday out of season changes nothing), then the holiday, then the posted schedule
  var today='Today, '+day(now), s, listedToday=T.listed.indexOf(iso)>=0;
  if(!listedToday&&!T.season){var n=T.listed.filter(function(d){return d>iso;})[0];
    s=today+': no '+T.term+' is scheduled in CURB\\'s data.'+(n?' Next: '+day(new Date(n+'T12:00:00Z'))+'.':'');}
  else if(!listedToday&&T.season!==4095&&!(T.season>>m&1))s=today+', is outside the '+T.term+' season ('+T.seasonWords+').';
  else if(H[iso])s=T.holidays==='run'?'Today is '+H[iso]+', and '+T.term+' runs on holidays too.'
    :T.holidays==='mixed'?'Today is '+H[iso]+': most '+T.term+' stops, some overnight rules still run.'
    :'Today is '+H[iso]+': no '+T.term+'.';
  else if(listedToday)s=today+': '+T.term+' is scheduled on some blocks. Tap your curb on the map.';
  else s=today+', is not a holiday: '+T.term+' runs on the posted schedule. Tap your curb on the map for your side.';
  e.textContent=s; e.hidden=false;
})();
</script>`;
// A city of kinds of curb: what a holiday stops, from its rules' flags (city.json words.holidays says it in the City's terms
// instead), and "Do you pay to park today?" for any day, with the words the page's script says for today.
// (holidays priced as Sundays: the ones free instead by name, Amsterdam's "King's Day")
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const kindsHolidays = (K, owner) => [
  { stop: `Paid curbs are free on the ${owner}'s holidays.`, run: 'Paid curbs charge on holidays too.', mixed: `Most paid curbs are free on the ${owner}'s holidays.`,
    mostRun: 'Most paid curbs charge on holidays too.',
    sunday: `On the ${owner}'s holidays paid curbs charge as on a Sunday${K.freeDays && K.freeDays.length ? `, and on ${andList(K.freeDays)} they are free` : ''}.` }[K.paidHol],
  { stop: 'No parking hours stop on them.', run: 'No parking hours still apply on them.', mixed: 'Some no parking hours still apply on them.' }[K.banHol]].filter(Boolean).join(' ');
const kindsHolidayLine = (K, owner) => `${kindsHolidays(K, owner)} CURB's colors and alerts already know.`.trim();
function kindsToday(K, owner) {
  const ban = { stop: 'No parking hours are off too.', run: 'No parking hours still apply.', mixed: 'Some no parking hours still apply.' }[K.banHol];
  const today = (paid) => [paid, ban].filter(Boolean).join(' ');
  const holiday = today({ stop: 'paid curbs are free.', run: 'paid curbs charge as usual.', mixed: 'most paid curbs are free.', mostRun: 'most paid curbs charge as usual.',
    sunday: 'paid curbs charge as on a Sunday.' }[K.paidHol]);
  // (a holiday priced as a Sunday, or free when it is none of them: Amsterdam's King's Day)
  return { answer: `At a paid curb, in the hours it posts: tap your curb on the map for them. ${kindsHolidays(K, owner)}`,
    data: { holiday, day: 'paid curbs charge in their posted hours. Tap your curb on the map for its hours.', ...(K.sundays ? { sundays: K.sundays, free: today('paid curbs are free.') } : {}) } };
}
const KINDS_TODAY_SCRIPT = (tz, hol, t) => `<script>
(function(){
  var e=document.getElementById('today'); if(!e)return;
  var H=${jsonLd(hol)}, T=${jsonLd(t)}, tz=${JSON.stringify(tz)}, now=new Date(), iso=now.toLocaleDateString('en-CA',{timeZone:tz});
  e.textContent=H[iso]?'Today is '+H[iso]+': '+${t.sundays ? '(T.sundays.indexOf(iso)<0?T.free:T.holiday)' : 'T.holiday'}:'Today, '+now.toLocaleDateString('en-US',{timeZone:tz,weekday:'long',month:'long',day:'numeric'})+', is not a holiday: '+T.day;
  e.hidden=false;
})();
</script>`;
// ---- the landing page's neighborhoods (every city's, and San Francisco's) -----------------------------------------------------
// The ones with the most blocks as cards, then every one A to Z behind a toggle: a city has up to 258 (Calgary), and a phone
// shouldn't scroll through all of them to reach the holidays. All of them stay linked from the page.
export const GRID = 12;
export const LANDING_CSS = `
  .hgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:12px;margin-top:22px}
  @media (min-width:640px){.hgrid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}}
  .hgrid a{display:flex;flex-direction:column;gap:3px;border:2.5px solid var(--ink);border-radius:13px;background:var(--sign);box-shadow:3px 3px 0 var(--ink);padding:11px 14px;text-decoration:none;color:var(--ink);min-width:0}
  .hgrid a:hover{transform:translateY(-1px)}
  .hgrid a:active{transform:translate(2px,2px);box-shadow:none}
  .hgrid a b{font-weight:800;font-size:16px;line-height:1.2;overflow-wrap:break-word;text-wrap:balance}
  .hgrid a span{font-size:13px;font-weight:700;color:var(--ink-soft)}
  .hall{margin-top:16px}
  .hall summary{display:inline-flex;align-items:center;min-height:44px;padding:9px 15px;border:2.5px solid var(--ink);border-radius:12px;font-weight:800;font-size:14.5px;cursor:pointer;list-style:none;background:transparent}
  .hall summary::-webkit-details-marker{display:none}
  .hall summary::after{content:'';width:8px;height:8px;margin-left:10px;border:solid var(--ink);border-width:0 2.5px 2.5px 0;transform:translateY(-2px) rotate(45deg);transition:transform .15s}
  .hall[open] summary::after{transform:translateY(2px) rotate(-135deg)}
  .hall summary:hover{background:rgba(23,21,15,.06)}
  .hall ul{list-style:none;margin:16px 0 0;padding:0;columns:3 220px;column-gap:28px}
  .hall li{break-inside:avoid;display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:7px 0;border-bottom:2px solid rgba(23,21,15,.14);font-size:14.5px}
  .hall li a{font-weight:800;color:var(--ink);text-underline-offset:3px;min-width:0;overflow-wrap:anywhere}
  .hall li span{flex:none;font-size:12.5px;font-weight:700;color:var(--ink-soft)}
  .sub,.lede,.note,.dlede,.qa p,.today,.tbl td{text-wrap:pretty}   /* no one-word last lines */
`;
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
/** The Neighborhoods section: links = { hoods: [{ name, path, blocks }], rest: { name, path, blocks } | null } (city-hoods.mjs
    hoodLinks, or San Francisco's /n/ pages), lede = the sentence that links the index page. */
export function hoodSection({ hoods, rest }, lede) {
  const card = (h) => `<a href="${h.path}"><b>${esc(h.name).replace(/\//g, '/<wbr>')}</b><span>${plural(h.blocks, 'block')}</span></a>`;   // "Oceanview/Merced/Ingleside" breaks at a slash
  const top = hoods.length ? [...hoods].sort((a, b) => b.blocks - a.blocks || a.name.localeCompare(b.name)).slice(0, GRID) : rest ? [rest] : [];
  const az = [...hoods].sort((a, b) => a.name.localeCompare(b.name));
  return `<section class="wrap sec" id="neighborhoods">
    <div class="k">${hoods.length ? plural(hoods.length, 'neighborhood') : 'Street by street'}</div>
    <h2>Find your street.</h2>
    <p class="lede">${lede}</p>
    <div class="hgrid">
      ${top.map(card).join('\n      ')}
    </div>
    ${hoods.length > GRID ? `<details class="hall"><summary>All ${hoods.length} neighborhoods, A to Z</summary><ul>
      ${az.map((h) => `<li><a href="${h.path}">${esc(h.name)}</a><span>${plural(h.blocks, 'block')}</span></li>`).join('\n      ')}
    </ul></details>` : ''}
    ${hoods.length && rest ? `<p class="note">And ${plural(rest.blocks, 'block')} outside these neighborhoods: <a href="${rest.path}">other streets</a>.</p>` : ''}
  </section>`;
}

// the questions people ask, as FAQ structured data (search and AI answers read it): [question, answer html]
const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s*[↗↓]$/, '').trim();
export const faqLd = (qas) => ({ '@type': 'FAQPage', mainEntity: qas.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) });

// the City's open data for the footer: city.json's portal, else the first source a person can read
const readable = (u) => typeof u === 'string' && /^https:/.test(u) && !/\/rest\/services\/|FeatureServer|MapServer|\/resource\/|\/api\/|\.(json|csv|zip|pdf)(\?|$)/i.test(u);
// a source's licence, linked where city.json gives its page (licenseUrl: QLDTraffic's credit, which links CC BY 4.0)
const licenseOf = (s) => (s.licenseUrl ? `<a href="${esc(s.licenseUrl)}" rel="noopener">${esc(s.license)}</a>` : esc(s.license || 'not stated'));
export const portalOf = (c) => c.portal || (c.sources || []).flatMap((x) => [x.page, x.url]).find(readable) || c.scheduleUrl || '';

export function aboutPage(f) {
  // K: a city of kinds of curb (paid, no parking hours, never, free: Austin), whose page says where and when you pay, what a
  // holiday stops and that a blank street isn't free, in the same frame and order
  const { c, name, term, sweeps, kinds: K } = f, words = c.words || {};
  const Term = cap(term), url = `https://curb.guide${f.about}`;
  const fine = c.fine ? `A ticket is ${c.fine}${TOW[c.tow] ? ', ' + TOW[c.tow] : ''}.` : `CURB doesn't have the amount of a ticket here yet${c.tow === 'yes' ? ', but the car can be towed' : ''}.`;
  // whose rules: the City's, the County's, the Borough's, or the word city.json gives (words.owner: Camden's "Council")
  const owner = words.owner || (/\bCounty\b/.test(name) ? 'County' : /^Borough of\b/.test(c.agency || '') ? 'Borough' : 'City');
  const holidays = Object.entries(c.holidays || {}).sort(([a], [b]) => a.localeCompare(b));
  const holidayRows = holidays.map(([iso, n]) => `<tr data-iso="${iso}"><td><b>${esc(n)}</b></td><td>${dateCell(iso)}</td></tr>`).join('\n        ');
  const sources = (c.sources || []).map((s) => {
    const href = linkOf(s);
    const when = [s.fetched ? `fetched ${day(s.fetched)}` : '', s.edited ? `last edited ${day(s.edited)}` : ''].filter(Boolean).join(', ');
    return `<div class="src"><div class="sh">${esc(s.name)}</div><p>${href ? `<a href="${esc(href)}" rel="noopener">Open the source&nbsp;↗</a>` : ''}`
      + `<span class="lic">License: ${licenseOf(s)}${when ? ` · ${esc(when)}` : ''}</span></p></div>`;
  }).join('\n      ');
  const remind = words.alerts
    ? `Yes. Tap your curb on the map, then turn on alerts. ${esc(words.alerts)} On iPhone, add the map to your Home Screen first.`
    : sweeps
    ? `Yes. Tap your curb on the map, then <b>Sweep alerts</b>: a push the evening before and 30 minutes before it starts, on ${esc(name)} time, or put it in your calendar. An overnight sweep gets one alert around 9 PM the evening before. On iPhone, add the map to your Home Screen first.`
    : K
    ? `Yes, for a side with no parking hours. Tap your curb on the map, then turn on alerts: a push the evening before and 30 minutes before they start, on ${esc(name)} time, or put them in your calendar. Paid and free sides have none. On iPhone, add the map to your Home Screen first.`
    : `Yes. Tap your curb on the map, then turn on alerts: a push around 9 PM on the nights your side closes, on ${esc(name)} time, or put them in your calendar. On iPhone, add the map to your Home Screen first.`;
  const seo = seoWords(c);
  // a holiday changes nothing where every rule runs on holidays too (Toronto's winter rules): no holiday table there
  const showHolidays = holidays.length > 0 && (f.sweeps || !f.nonWinter || f.flagged < f.nonWinter);
  // what people search: "<city> street sweeping schedule" (Search Console, Oct 23 to Nov 29 2026: these pages showed up
  // thousands of times at about position 8 and were clicked about 1% of the time under "<City> <Term>: Rules, Fines...")
  const title = (K ? [`${name} Street Parking Rules and Hours | CURB`, `${name} Parking Rules | CURB`]
    : [`${name} ${seo.Term} Schedule and Rules | CURB`, `${name} ${seo.Term} Schedule | CURB`, `${name} ${seo.Term} | CURB`])
    .find((t) => t.length <= 60) || `${name} | CURB`;
  const years = [...new Set(holidays.map(([iso]) => iso.slice(0, 4)))].join(' and ');
  const tow = c.tow === 'yes' ? ' and tow' : '';
  const ticket = c.fine ? (signFirst(c.fine) ? `the ${c.fine} ticket` : `the ticket (${c.fine})`) + tow : tow && 'the ticket and tow';
  const parts = [...(K ? [K.disc && ((c.limit && c.limit.about) || 'the Blue Zone'), K.paid && 'where and when you pay', (K.hours || K.never) && 'no parking hours', 'fines'] : [`when your side ${sweeps ? 'is swept' : 'closes'}`, ticket]),
    showHolidays && years && `the ${years} holidays`].filter(Boolean);
  const description = `${cap(term)} in ${name}, block by block: ${parts.join(', ')}, and free alerts${K ? '' : ' before it starts'}.`;
  // city.json words.holidays says it in the City's terms (Austin's, Barcelona's paid curbs; Stockholm's service time, which the City
  // says holds on holidays too)
  const line = words.holidays || (K ? kindsHolidayLine(K, owner) : holidayLine(f));
  const today = sweeps && f.nonWinter ? todayFacts(f, owner) : K && K.paid ? kindsToday(K, owner) : null;
  // a kinds city's fineNote is its whole list of fines (Austin: meters, no parking and permits, who tows), not a footnote
  const fines = K && c.fineNote ? `${c.fineNote}.` : `${fine}${c.fineNote ? ` ${c.fineNote}.` : ''}`;
  // the questions people ask, answered on the page and as FAQ structured data (search and AI answers read it). A kinds city
  // asks its own too (city.json words.faq: [question, answer] pairs in the City's terms), after how it works.
  const qas = [
    today && [K ? `Do you pay to park in ${name} today?` : `Is there ${term} today?`, esc(today.answer)],
    [`How does ${K ? 'parking' : term} work in ${name}?`, esc(words.rule || '')],
    ...(K ? [...(words.faq || []).map(([q, a]) => [q, esc(a)]),
      ['Is a blank street free?', `No. The map draws only the curbs in ${words.source ? esc(words.source) : `the ${owner}'s data`}. A street it leaves blank is one the data leaves out. Read its signs: the posted sign always wins.`]]
      // words.when: a city whose sheet line (afterpass) is one rule's of two (Buffalo's bus route ban beside its alternate parking)
      : [['When does it apply?', esc(words.when || words.afterpass || '')], ...(words.faq || []).map(([q, a]) => [q, esc(a)])]),
    (showHolidays || words.holidays) && line && [K ? 'Is parking free on holidays?' : `Is there ${term} on holidays?`, `${esc(line)} <a href="#holidays">The ${owner}'s holidays&nbsp;↓</a>`],
    ['What does a ticket cost?', `${esc(fines)}${c.fineSource ? ` <a href="${esc(c.fineSource)}" rel="noopener">The ${owner}'s page&nbsp;↗</a>` : ''}`],
    ['Can CURB remind me?', remind],
    ['Is CURB free?', `Yes. Free, with no account and no ads, and open source on <a href="https://github.com/alevizio/curb" rel="noopener">GitHub</a>. CURB started in San Francisco; the ${esc(name)} map is built on ${words.source ? esc(words.source) : `the ${owner}'s open data`}.`],
  ].filter((q) => q && q[1]);
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'CURB', item: 'https://curb.guide/' },
      { '@type': 'ListItem', position: 2, name: 'Cities', item: 'https://curb.guide/cities' },
      { '@type': 'ListItem', position: 3, name, item: url },
    ] },
    faqLd(qas),
  ] };
  const links = hoodLinks(f.id), hoods = links.hoods.length > 0;
  // a city where a holiday changes nothing, or with no holiday list, says so, in its own words when it has them (Utrecht, which charges
  // on every holiday): every landing page has the section
  const noTable = words.holidays || (holidays.length ? `${K ? 'Every rule here runs' : `${cap(term)} rules run`} on holidays too, so a holiday changes nothing on the map.`
    : `The ${owner} names no ${K ? '' : term + ' '}holidays, so CURB's colors and alerts keep the rules on holidays too. The posted sign has the final word.`);
  const body = `  <section class="wrap hero" style="grid-template-columns:1fr">
    <div>
      <nav class="crumbs rise d1" aria-label="Breadcrumb"><a href="/cities">Cities</a><span aria-hidden="true">›</span><span>${esc(name)}${f.region ? ', ' + esc(f.region) : ''}</span></nav>
      <h1 class="rise d1" style="margin-top:12px">${esc(Term)} in ${esc(name)}<span class="dot">.</span></h1>
      <p class="sub rise d2" style="max-width:40em">${esc(words.rule || seo.description)}</p>
      ${today ? '<p class="today rise d2" id="today" hidden></p>' : ''}
      <div class="ctas rise d3">
        <a class="btn" href="${f.path}">Open the map →</a>
        <a class="btn ghost" href="#rules">The rules</a>
      </div>
    </div>
  </section>

  <section class="wrap">
    <div class="stats">
      <div class="stat"><b>${num(f.blocks)}</b><span>blocks on the map</span></div>
      <div class="stat"><b>${num(f.sides)}</b><span>curb sides ${K ? 'on the map' : 'with a rule'}</span></div>
      <div class="stat"><b>${esc(c.fine || 'A ticket')}</b><span>${c.fine ? 'a ticket' : 'amount not published'}${c.tow === 'yes' ? ', and a tow' : c.tow === 'sometimes' ? ', sometimes a tow' : c.tow === 'no' ? ', no tow' : ''}</span></div>
      <div class="stat"><b>${esc(day(f.generated))}</b><span>when the map's data was built</span></div>
    </div>
  </section>

  <section class="wrap faq" id="rules">
    <div class="k">How it works in ${esc(name)}</div>
    <h2>The rules, in plain words.</h2>
    <div class="steps" style="margin-top:26px">
      ${qas.map(([q, a]) => `<div class="qa">
        <h3>${esc(q)}</h3>
        <p>${a}</p>
      </div>`).join('\n      ')}
    </div>
  </section>

  ${hoodSection(links, `Each block ${K ? 'on the map' : 'with a rule'}${hoods ? ', by neighborhood,' : ','} with its cross streets and each side's ${K ? 'rule and hours' : 'days and hours'}: <a href="/${f.id}/n">${esc(name)} ${esc(term)} ${hoods ? 'by neighborhood' : 'street by street'}</a>.`)}

  <section class="wrap sec" id="holidays">
    <div class="k">Holidays</div>
    <h2>The ${owner}'s holidays.</h2>
    ${showHolidays ? `${line ? `<p class="lede">${esc(line)}</p>` : ''}
    <table class="tbl" id="holtbl">
      <thead><tr><th>Holiday</th><th>Date</th></tr></thead>
      <tbody>
        ${holidayRows}
      </tbody>
    </table>
    ${c.holidaysMissing ? `<p class="note">The ${owner} hasn't posted next year's days yet.</p>` : ''}
    ${c.holidaysSource ? `<p class="note">From the ${owner}'s list: <a href="${esc(c.holidaysSource)}" rel="noopener">${esc(c.agency || 'the ' + owner)}&nbsp;↗</a></p>` : ''}` : `<p class="lede">${esc(noTable)}</p>`}
  </section>

  <section class="wrap data" id="data">
    <div class="k">The receipts</div>
    <h2>Where the data comes from</h2>
    <p class="dlede">${esc(words.dataNotes || '')} <b>The posted sign always wins</b>: temporary signs${showHolidays ? ' and holidays' : ''} override everything here.</p>
    <div class="srcs">
      ${sources}
    </div>
    ${c.scheduleUrl ? `<p class="note">The ${owner}'s own page on it: <a href="${esc(c.scheduleUrl)}" rel="noopener">${esc(c.agency || name)}&nbsp;↗</a></p>` : ''}
    <div class="ctas" style="margin-top:26px"><a class="btn" href="${f.path}">Open the ${esc(name)} map →</a><a class="btn ghost" href="/cities">Every city</a></div>
    <p class="attrib">Maps © OpenStreetMap contributors, © Protomaps.</p>
  </section>`;
  // past holidays fade, the next one is marked (the page is static; the date is the reader's, in the city)
  const script = `<script>
(function(){
  var t=new Date().toLocaleDateString('en-CA',{timeZone:${JSON.stringify(c.tz)}}), next=null;
  document.querySelectorAll('#holtbl tr[data-iso]').forEach(function(r){
    if(r.dataset.iso<t)r.classList.add('past'); else if(!next){next=r;r.classList.add('next');}
  });
})();
</script>${today ? '\n' + (K ? KINDS_TODAY_SCRIPT : TODAY_SCRIPT)(c.tz, Object.fromEntries(holidays), today.data) : ''}`;
  return page({ path: f.about, title, description, image: `https://curb.guide/og-${f.id}.png?v=1`, body, ld, script, style: LANDING_CSS,
    city: { id: f.id, name, data: portalOf(c), hoods } });
}

// ---- /cities --------------------------------------------------------------------------------------------------------------
const HUB_CSS = `
  .hero .k{margin-bottom:12px}
  .namap{position:relative;margin-top:8px;border:3px solid var(--ink);border-radius:16px;box-shadow:5px 5px 0 var(--ink);background:#E3D8C2}
  .namap img{display:block;width:100%;height:auto;border-radius:13px}
  .pin{position:absolute;display:flex;align-items:center;gap:6px;transform:translate(-8px,-8px);text-decoration:none;color:var(--ink);z-index:2;white-space:nowrap}
  .pin i{flex:none;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--sign);border:3px solid var(--ink);box-shadow:2px 2px 0 var(--ink)}
  .pin.home i{background:var(--red)}
  .pin span,.pinmany span{font-size:12px;font-weight:800;line-height:1.2;background:rgba(253,250,242,.94);border-radius:6px;padding:2px 6px;box-shadow:0 0 0 1.5px rgba(23,21,15,.25)}
  .pin.nolbl span,.pinmany.nolbl span{display:none}
  .pin:hover span,.pin:focus-visible span,.pinmany:hover span,.pinmany:focus-visible span{display:inline;box-shadow:0 0 0 2px var(--ink)}
  .pin:focus-visible,.pinmany:focus-visible{outline:none}
  .pin:focus-visible i,.pinmany:focus-visible b{outline:3px solid var(--meter);outline-offset:2px}
  .pinmany{position:absolute;display:flex;align-items:center;gap:6px;transform:translate(-13px,-13px);border:0;background:none;padding:0;cursor:pointer;color:var(--ink);font:inherit;z-index:3;white-space:nowrap}
  .pinmany b{flex:none;min-width:26px;height:26px;padding:0 6px;border-radius:13px;corner-shape:round;display:grid;place-items:center;background:var(--ink);color:var(--paper);
    font-family:'Anton',sans-serif;font-weight:400;font-size:14px;line-height:1;border:2px solid var(--sign);box-shadow:2px 2px 0 rgba(23,21,15,.35)}
  .pinpop{position:absolute;z-index:6;background:var(--sign);border:2.5px solid var(--ink);border-radius:13px;box-shadow:4px 4px 0 var(--ink);padding:6px;min-width:190px;max-width:calc(100% - 16px)}
  .pinpop ul{list-style:none;margin:0;padding:0}
  .pinpop a{display:flex;align-items:center;min-height:40px;padding:6px 10px;border-radius:8px;font-weight:800;font-size:14.5px;color:var(--ink);text-decoration:none}
  .pinpop a:hover,.pinpop a:focus-visible{background:rgba(23,21,15,.07)}
  .pinpop .x{position:absolute;top:4px;right:4px;width:30px;height:30px;border:0;background:none;font-size:20px;font-weight:800;cursor:pointer;color:var(--ink-soft)}
  .pinpop .t{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-soft);padding:6px 36px 4px 10px}
  .mapnote{margin-top:12px;font-size:12px;font-weight:600;color:var(--ink-soft)}
  .jump{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}
  .jump a{font-size:13px;font-weight:800;color:var(--ink);text-decoration:none;border:2px solid var(--ink);border-radius:999px;padding:6px 12px;background:var(--sign);min-height:36px;display:inline-flex;align-items:center}
  .jump a:hover{background:var(--ink);color:var(--paper)}
  .region{margin-top:34px;scroll-margin-top:90px}
  .region h3{font-family:'Anton',sans-serif;font-weight:400;font-size:clamp(22px,2.8vw,28px);text-transform:uppercase;line-height:1;padding-bottom:10px;border-bottom:3px solid var(--ink)}
  .cgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:16px;margin-top:16px}
  .ccard{border:3px solid var(--ink);border-radius:14px;background:var(--sign);box-shadow:4px 4px 0 var(--ink);padding:13px 15px 12px;display:flex;flex-direction:column;gap:8px;scroll-margin-top:90px}
  .chead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px}
  .ccard h4{font-family:'Anton',sans-serif;font-weight:400;font-size:23px;text-transform:uppercase;line-height:1}
  .ccard h4 a{color:inherit;text-decoration:none}
  .ccard h4 a:hover{text-decoration:underline;text-underline-offset:4px}
  .go{display:inline-flex;align-items:center;min-height:38px;padding:7px 13px;border:2.5px solid var(--ink);border-radius:11px;background:var(--ink);color:var(--paper);
    font-weight:800;font-size:13.5px;text-decoration:none;box-shadow:3px 3px 0 rgba(23,21,15,.25);white-space:nowrap}
  .go:active{transform:translate(2px,2px);box-shadow:none}
  .tags{display:flex;flex-wrap:wrap;gap:6px}
  .tags span{font-size:12px;font-weight:800;border:2px solid var(--ink);border-radius:999px;padding:2px 9px;background:var(--paper)}
  .upd{font-size:13px;font-weight:700;color:var(--ink-soft)}
  .upd a{color:var(--ink);font-weight:800;text-underline-offset:3px}
  .ccard details{font-size:13.5px;font-weight:600;color:var(--ink-soft)}
  .ccard summary{cursor:pointer;font-weight:800;color:var(--ink);padding:3px 0;min-height:28px}
  .ccard details ul{margin:4px 0 2px;padding-left:18px;display:grid;gap:6px}
  .ccard details a{color:var(--ink);font-weight:800;text-underline-offset:3px}
  .nextlist{list-style:none;margin:22px 0 0;padding:0;display:grid;gap:0;max-width:52em}
  .nextlist li{display:grid;grid-template-columns:minmax(0,12em) minmax(0,1fr);gap:14px;padding:14px 0;border-top:2px solid rgba(23,21,15,.2);font-weight:600;color:var(--ink-soft)}
  .nextlist li:last-child{border-bottom:2px solid rgba(23,21,15,.2)}
  .nextlist b{color:var(--ink);font-weight:800}
  @media (max-width:560px){.nextlist li{grid-template-columns:minmax(0,1fr);gap:2px}}
  .reqform{margin-top:24px;border:3px solid var(--ink);border-radius:16px;background:var(--sign);box-shadow:5px 5px 0 var(--ink);padding:clamp(18px,3vw,28px);display:grid;gap:18px;max-width:640px}
  .frow{display:grid;gap:7px;border:0;margin:0;padding:0;min-width:0}
  .frow label,.frow legend{font-weight:800;font-size:15px;color:var(--ink);padding:0}
  .frow .opt,.frow .req{font-size:12px;font-weight:700;color:var(--ink-soft);margin-left:4px}
  .frow input[type=text],.frow input[type=url],.frow input[type=email]{width:100%;font:inherit;font-size:16px;font-weight:600;color:var(--ink);background:var(--paper);
    border:2.5px solid var(--ink);border-radius:11px;padding:11px 13px;min-height:48px}
  .frow input:focus-visible{outline:3px solid var(--meter);outline-offset:2px}
  .frow input[aria-invalid=true]{border-color:var(--red)}
  .opts{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
  .opts label{display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:15px;border:2.5px solid var(--ink);border-radius:999px;padding:9px 15px;cursor:pointer;background:var(--paper);min-height:44px}
  .opts label:has(input:checked){background:var(--ink);color:var(--paper)}
  .opts input{accent-color:var(--ink);width:16px;height:16px;margin:0}
  .fhint{font-size:13px;font-weight:600;color:var(--ink-soft)}
  .ferr{font-size:13px;font-weight:800;color:var(--red-text)}
  .ferr:empty{display:none}
  .hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
  .reqform .btn{justify-self:start;cursor:pointer;font-family:inherit}
  .reqform .btn[disabled]{opacity:.6;cursor:wait}
  .fnote{font-size:13px;font-weight:600;color:var(--ink-soft);line-height:1.45}
  .fnote a{color:var(--ink);font-weight:800;text-underline-offset:3px}
  .fmsg{font-weight:800;font-size:15px;border-radius:11px;padding:12px 14px}
  .fmsg:empty{display:none}
  .fmsg a{display:block;margin-top:4px;color:inherit;text-underline-offset:3px}
  .fmsg.ok{background:rgba(31,158,90,.14);color:var(--green-text);border:2px solid var(--green)}
  .fmsg.bad{background:rgba(193,18,31,.07);color:var(--red-text);border:2px solid var(--red)}
`;

// The pins of one map on the page (#namap, North America's; #eumap, Europe's; #ocmap, Oceania's; #samap, South America's)
const PIN_SCRIPT = (id) => `(function(){
  var box=document.getElementById('${id}'); if(!box)return;
  var pins=[].slice.call(box.querySelectorAll('a.pin')), GAP=30, pop=null;
  function closePop(back){ if(pop){ pop.remove(); pop=null; if(back)back.focus(); } }
  function openPop(btn,list){
    closePop();
    pop=document.createElement('div'); pop.className='pinpop'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-label',btn.getAttribute('aria-label'));
    var t=document.createElement('div'); t.className='t'; t.textContent=list.length+' cities here'; pop.appendChild(t);
    var x=document.createElement('button'); x.className='x'; x.type='button'; x.setAttribute('aria-label','Close'); x.textContent='×';
    x.onclick=function(){closePop(btn);}; pop.appendChild(x);
    var ul=document.createElement('ul');
    list.forEach(function(p){ var li=document.createElement('li'), a=document.createElement('a'); a.href=p.getAttribute('href'); a.textContent=p.dataset.name+' map'; li.appendChild(a); ul.appendChild(li); });
    pop.appendChild(ul); box.appendChild(pop);
    var bx=box.clientWidth, w=pop.offsetWidth;
    var left=Math.max(8,Math.min(bx-w-8,btn.offsetLeft-w/2)), top=btn.offsetTop+18;   // below the pin, past the map's edge if it must
    pop.style.left=left+'px'; pop.style.top=top+'px';
    ul.querySelector('a').focus();
  }
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&pop)closePop(box.querySelector('.pinmany[aria-expanded=true]')); });
  document.addEventListener('click',function(e){ if(pop&&!pop.contains(e.target)&&!e.target.closest('.pinmany'))closePop(); });
  function layout(){
    closePop();
    [].slice.call(box.querySelectorAll('.pinmany')).forEach(function(x){x.remove();});
    var w=box.clientWidth, h=box.clientHeight, groups=[];
    pins.forEach(function(p){
      p.hidden=false; p.classList.remove('nolbl');
      var x=parseFloat(p.style.left)/100*w, y=parseFloat(p.style.top)/100*h, g=null;
      for(var i=0;i<groups.length;i++){ var d=Math.hypot(groups[i].x-x,groups[i].y-y); if(d<GAP){g=groups[i];break;} }
      if(g)g.list.push(p); else groups.push({x:x,y:y,list:[p]});
    });
    var boxes=groups.map(function(g){return [g.x-15,g.y-15,g.x+15,g.y+15];});
    var hit=function(a,b){return a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];};
    groups.forEach(function(g,i){
      var one=g.list.length===1, label=one?g.list[0].dataset.name:g.list[0].dataset.name+' +'+(g.list.length-1);
      var lb=[g.x+12,g.y-11,g.x+20+label.length*7.4,g.y+11], fits=lb[2]<w-4&&!boxes.some(function(b,j){return j!==i&&hit(lb,b);});
      if(fits)boxes.push(lb);
      if(one){ g.list[0].classList.toggle('nolbl',!fits); return; }
      g.list.forEach(function(p){p.hidden=true;});
      var b=document.createElement('button'); b.type='button'; b.className='pinmany'+(fits?'':' nolbl');
      b.style.left=(g.x/w*100)+'%'; b.style.top=(g.y/h*100)+'%';
      b.setAttribute('aria-label',g.list.map(function(p){return p.dataset.name;}).join(', ')); b.setAttribute('aria-expanded','false');
      b.innerHTML='<b></b><span></span>'; b.querySelector('b').textContent=g.list.length; b.querySelector('span').textContent=label;
      b.onclick=function(e){ e.stopPropagation(); var open=b.getAttribute('aria-expanded')==='true'; box.querySelectorAll('.pinmany').forEach(function(x){x.setAttribute('aria-expanded','false');});
        if(open){closePop();return;} b.setAttribute('aria-expanded','true'); openPop(b,g.list); };
      box.appendChild(b);
    });
  }
  var t=0; window.addEventListener('resize',function(){clearTimeout(t);t=setTimeout(layout,120);});
  var img=box.querySelector('img'); if(img.complete)layout(); else img.addEventListener('load',layout);
})();
`;
const hubScript = (maps) => `<script>
/* The map's pins: a tap opens the city's map. Pins closer than a thumb merge into a numbered one that lists them; a pin's
   name shows where it fits. Without this script every pin still works, some on top of others. */
${maps.map(PIN_SCRIPT).join('')}
/* Request a city: POST /api/city-request. The server checks everything again. */
(function(){
  var f=document.getElementById('reqform'); if(!f)return;
  var msg=document.getElementById('rq-msg'), btn=f.querySelector('button[type=submit]');
  var NAME=/^[\\p{L}\\p{M}][\\p{L}\\p{M} .,'’()-]*$/u;
  function err(id,text){ var el=document.getElementById(id), e=document.getElementById(id+'-err'); el.setAttribute('aria-invalid',text?'true':'false'); e.textContent=text||''; return !text; }
  function say(text,ok){ msg.textContent=text; msg.className='fmsg '+(ok?'ok':'bad'); }
  /* the city already has a map, or (c.map) is a community on one: say so and link it; the form keeps what was typed */
  function sayLive(c){ var a=document.createElement('a'); a.href=/^\\/[a-z-]*$/.test(c.url)?c.url:'/cities'; a.textContent='Open the '+(c.map||c.name)+' map';
    say(c.map?c.name+' is on CURB\\'s '+c.map+' map.':c.name+' is already on CURB.',true); msg.appendChild(a); }
  f.addEventListener('submit',function(e){
    e.preventDefault(); msg.textContent=''; msg.className='fmsg';
    var city=f.city.value.trim(), region=f.region.value.trim(), link=f.link.value.trim(), email=f.email.value.trim();
    var good=[
      err('rq-city',!city?'Which city?':city.length<2||city.length>60||!NAME.test(city)?'Letters and spaces only, up to 60.':''),
      err('rq-region',region&&(region.length>60||!NAME.test(region))?'Letters and spaces only, up to 60.':''),
      err('rq-link',link&&!/^https:\\/\\/[^\\s/?#]+\\.[^\\s]+$/i.test(link)?'A link that starts with https://':''),
      err('rq-email',email&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)?'That email doesn\\'t look right.':''),
    ].every(Boolean);
    if(!good){ f.querySelector('[aria-invalid=true]').focus(); return; }
    var pub=f.querySelector('input[name=publishes]:checked');
    btn.disabled=true;
    fetch('/api/city-request',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({city:city,region:region,publishes:pub?pub.value:'unsure',link:link,email:email,website:f.website.value})})
      .then(function(r){ return r.json().catch(function(){return {};}).then(function(d){return {r:r,d:d};}); })
      .then(function(x){
        if(x.r.ok&&x.d&&x.d.live){ sayLive(x.d.live); return; }
        if(x.r.ok){ f.reset(); say('Thanks. Your request is in, and it shows up on GitHub within a few hours.',true); return; }
        if(x.d&&x.d.field&&document.getElementById('rq-'+x.d.field)){ err('rq-'+x.d.field,x.d.message||'Check this one.'); document.getElementById('rq-'+x.d.field).focus(); return; }
        say(x.r.status===429?'One request a minute, please. Try again soon.':(x.d&&x.d.message)||'Couldn\\'t send it. Try again.',false);
      })
      .catch(function(){ say('Couldn\\'t send it. Check your connection and try again.',false); })
      .then(function(){ btn.disabled=false; });
  });
})();
</script>`;

export function hubPage(facts) {
  const built = [...facts, bostonFacts()];
  const all = [{ ...SF, generated: null }, ...built];
  const count = all.length;
  // the pins: San Francisco first (CURB's first city), then the biggest maps, so a merged pin is named after the biggest
  const order = [all[0], ...built.sort((a, b) => b.blocks - a.blocks || a.name.localeCompare(b.name))];
  // each city on its continent's picture (hub-map.mjs CONTINENTS, and PICTURES: South America's), North America's unless it is in
  // Europe, Oceania or South America
  const centerOf = (x) => (x.id === 'sf' ? SF.center : x.c.center);
  const on = (k) => (x) => pictureOf(centerOf(x)[1], centerOf(x)[0]) === k;
  const mapOf = (k) => (CONTINENTS[k] || PICTURES[k]);
  const pinsOn = (k) => {
    const { H: h, project } = mapOf(k).map;
    return order.filter(on(k)).map((x) => {
      const [lat, lng] = centerOf(x), [px, py] = project(lng, lat);
      return `<a class="pin${x.id === 'sf' ? ' home' : ''}" href="${x.path}" style="left:${(px / MAP_W * 100).toFixed(2)}%;top:${(py / h * 100).toFixed(2)}%" data-name="${esc(x.name)}" aria-label="${esc(x.name)}${x.region ? ', ' + esc(x.region) : ''}: open the map"><i></i><span>${esc(x.name)}</span></a>`;
    }).join('\n      ');
  };
  const eu = all.filter(on('europe')), oc = all.filter(on('oceania')), sa = all.filter(on('south-america'));
  const card = (x) => {
    const srcs = x.id === 'sf' ? SF.sources : x.c.sources || [];
    const list = srcs.map((s) => { const href = linkOf(s);
      return `<li>${href ? `<a href="${esc(href)}" rel="noopener">${esc(s.name)}</a>` : esc(s.name)} · License: ${licenseOf(s)}</li>`; }).join('');
    return `<article class="ccard" id="${x.id}">
          <div class="chead"><h4><a href="${x.path}">${esc(x.name)}</a></h4><a class="go" href="${x.path}" aria-label="Open the ${esc(x.name)} map">Open the map →</a></div>
          <div class="tags">${x.covers.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
          <p class="upd">${x.live ? 'Sweeping schedules live from DataSF' : `Data built ${esc(day(x.generated))}`}${x.c && x.c.cardNote ? ` · ${esc(x.c.cardNote)}` : ''} · <a href="${x.about}">How it works</a></p>
          <details><summary>Sources (${srcs.length})</summary><ul>${list}</ul></details>
        </article>`;
  };
  // the cards by state or province (in Europe by country): [region, its cities], A to Z
  const regionsOf = (list) => {
    const by = list.reduce((m, x) => { (m[x.region] ||= []).push(x); return m; }, {});
    return Object.keys(by).sort((a, b) => a.localeCompare(b)).map((r) => [r, by[r]]);
  };
  const listOf = (regions) => regions.map(([r, xs]) => `<div class="region" id="${slug(r)}">
      <h3>${esc(r)}</h3>
      <div class="cgrid">
        ${xs.sort((a, b) => (a.id === 'sf' ? -1 : b.id === 'sf' ? 1 : a.name.localeCompare(b.name))).map(card).join('\n        ')}
      </div>
    </div>`).join('\n    ');
  const regions = regionsOf(all.filter(on('north-america')));
  // a continent's own section after North America's (Europe's, Oceania's), once a city there is public; none before (no
  // placeholder: owner, 2026-12-14). Its map is as tall as North America's at full width.
  const continent = (k, id, label, list) => (list.length ? `
  <section class="wrap sec" id="${k}">
    <div class="k">${label}</div>
    <h2>By country.</h2>
    <div class="namap" id="${id}" style="margin-top:22px;max-width:680px">
      <img src="/basemap/${k}.svg?v=${ver(`basemap/${k}.svg`)}" width="${MAP_W}" height="${mapOf(k).map.H}" alt="${esc(mapOf(k).alt)}">
      ${pinsOn(k)}
    </div>
    <p class="mapnote">Map outlines: Natural Earth (public domain).</p>
    ${listOf(regionsOf(list))}
  </section>
` : '');
  const continents = continent('europe', 'eumap', 'Europe', eu) + continent('oceania', 'ocmap', 'Oceania', oc) + continent('south-america', 'samap', 'South America', sa);
  const next = IN_PROGRESS.filter((x) => !PUBLIC.includes(x.id));
  const title = `Street Sweeping Maps for ${count} Cities | CURB`;
  const description = `Street sweeping and parking rules for ${count} cities, block by block: San Francisco, Los Angeles, New York, Chicago, Montréal and more. Free, from the schedules each city publishes.`;
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Cities on CURB', numberOfItems: count,
    itemListElement: all.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: `${x.name}${x.region ? ', ' + x.region : ''}`, url: `https://curb.guide${x.path}` })) };
  const body = `  <section class="wrap hero" style="grid-template-columns:1fr">
    <div>
      <div class="k rise d1">CURB cities</div>
      <h1 class="rise d1">Know where to park in ${count} cities<span class="dot">.</span></h1>
      <p class="sub rise d2" style="max-width:38em">Street sweeping and parking rules, block by block, built on the schedules each city publishes.
        Free, no account. Tap a pin, or find your city below. <b>The posted sign always wins.</b></p>
      <div class="ctas rise d3"><a class="btn" href="#list">Find your city</a><a class="btn ghost" href="#request">Request a city</a></div>
    </div>
  </section>

  <section class="wrap">
    <div class="namap" id="namap">
      <img src="/basemap/north-america.svg?v=${ver('basemap/north-america.svg')}" width="${MAP_W}" height="${CONTINENTS['north-america'].map.H}" alt="${esc(CONTINENTS['north-america'].alt)}">
      ${pinsOn('north-america')}
    </div>
    <p class="mapnote">Map outlines: Natural Earth (public domain).</p>
  </section>

  <section class="wrap sec" id="list">
    <div class="k">Every city</div>
    <h2>By state and province.</h2>
    <p class="lede">Each map shows every curb with a rule, colored by what's next, with alerts before it starts. Its sources are
      under each city, and its page says how the rule works there.</p>
    <nav class="jump" aria-label="States and provinces">${regions.map(([r]) => `<a href="#${slug(r)}">${esc(r)}</a>`).join('')}${eu.length ? '<a href="#europe">Europe</a>' : ''}${oc.length ? '<a href="#oceania">Oceania</a>' : ''}${sa.length ? '<a href="#south-america">South America</a>' : ''}</nav>
    ${listOf(regions)}
  </section>
${continents}${next.length ? `
  <section class="wrap sec" id="next">
    <div class="k">In progress</div>
    <h2>Coming next.</h2>
    <ul class="nextlist">
      ${next.map((x) => `<li><b>${esc(x.name)}, ${esc(x.region)}</b><span>${esc(x.note)}</span></li>`).join('\n      ')}
    </ul>
  </section>
` : ''}
  <section class="wrap sec" id="request">
    <div class="k">Request a city</div>
    <h2>Want CURB where you park?</h2>
    <p class="lede">Tell us the city. A city that publishes its street sweeping or parking schedule as open data is the
      quickest to map.</p>
    <form class="reqform" id="reqform" action="/api/city-request" method="post" novalidate>
      <div class="frow">
        <label for="rq-city">City <span class="req">required</span></label>
        <input type="text" id="rq-city" name="city" required maxlength="60" autocomplete="address-level2" aria-describedby="rq-city-err">
        <p class="ferr" id="rq-city-err"></p>
      </div>
      <div class="frow">
        <label for="rq-region">State, province or country</label>
        <input type="text" id="rq-region" name="region" maxlength="60" autocomplete="address-level1" aria-describedby="rq-region-err">
        <p class="ferr" id="rq-region-err"></p>
      </div>
      <fieldset class="frow">
        <legend>Does your city publish its street sweeping or parking schedule?</legend>
        <div class="opts">
          <label><input type="radio" name="publishes" value="yes"> Yes</label>
          <label><input type="radio" name="publishes" value="no"> No</label>
          <label><input type="radio" name="publishes" value="unsure" checked> Not sure</label>
        </div>
      </fieldset>
      <div class="frow">
        <label for="rq-link">A link to that data <span class="opt">optional</span></label>
        <input type="url" id="rq-link" name="link" maxlength="300" inputmode="url" placeholder="https://" aria-describedby="rq-link-err">
        <p class="ferr" id="rq-link-err"></p>
      </div>
      <div class="frow">
        <label for="rq-email">Your email <span class="opt">optional</span></label>
        <input type="email" id="rq-email" name="email" maxlength="254" autocomplete="email" aria-describedby="rq-email-hint rq-email-err">
        <p class="fhint" id="rq-email-hint">Only to tell you when it's live. Never published.</p>
        <p class="ferr" id="rq-email-err"></p>
      </div>
      <div class="hp" aria-hidden="true"><label for="rq-website">Leave this empty</label><input type="text" id="rq-website" name="website" tabindex="-1" autocomplete="off"></div>
      <button class="btn" type="submit">Request my city</button>
      <p class="fmsg" id="rq-msg" role="status" aria-live="polite"></p>
      <p class="fnote">Each request becomes a public issue on <a href="https://github.com/alevizio/curb/issues?q=label%3A%22city+request%22" rel="noopener">GitHub</a>
        with the city, the region, your answer and the link. Your email never does. <a href="/privacy">Privacy</a></p>
      <noscript><p class="fnote">The form needs JavaScript. Or open an issue on <a href="https://github.com/alevizio/curb/issues" rel="noopener">GitHub</a>.</p></noscript>
    </form>
  </section>`;
  return page({ path: '/cities', title, description, image: 'https://curb.guide/og.png?v=3', body, ld, script: hubScript(['namap', ...(eu.length ? ['eumap'] : []), ...(oc.length ? ['ocmap'] : []), ...(sa.length ? ['samap'] : [])]), style: HUB_CSS });
}

// ---- write ----------------------------------------------------------------------------------------------------------------
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const facts = PUBLIC.map(cityFacts);
  for (const f of facts) {
    fs.mkdirSync(`${ROOT}${f.id}`, { recursive: true });
    fs.writeFileSync(`${ROOT}${f.id}/about.html`, aboutPage(f));
  }
  fs.writeFileSync(ROOT + 'cities.html', hubPage(facts));
  // their routes, next to the cities' own (scripts/cities/city-page.mjs writes /<id>)
  const vercel = read('vercel.json');
  const want = [{ source: '/cities', destination: '/cities.html' }, ...facts.map((f) => ({ source: `/${f.id}/about`, destination: `/${f.id}/about.html` }))];
  let changed = false;
  for (const r of want) if (!vercel.rewrites.some((x) => x.source === r.source)) {
    const at = vercel.rewrites.findIndex((x) => x.source === '/tickets');
    vercel.rewrites.splice(at < 0 ? vercel.rewrites.length : at, 0, r); changed = true;
  }
  if (changed) fs.writeFileSync(ROOT + 'vercel.json', JSON.stringify(vercel, null, 2) + '\n');
  console.error(`[city-pages] wrote cities.html and ${facts.length} about pages (${facts.map((f) => f.id + '/about.html').join(', ')})`);
}
