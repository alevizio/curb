/* CURB · British English on a city page whose city.json `languages` lists 'en-GB' (Camden; scripts/cities/city-page.mjs).
   The page is built in American English from index.html; this layer rewrites what it shows, as it renders and then as it
   changes (a MutationObserver, like lib/i18n-fr.js): dates day first ("Tue 15 Dec", never "Tue 12/15", which a British
   reader takes for the 12th of the 15th month), the clock as UK signs write it ("8.30am to 6.30pm", "midnight", "noon"),
   British spelling and words ("kerb", "colour", "neighbourhood", "street" for a block, "bank holiday", "PCN" for the fine),
   and "Pay by phone" for a paid bay (owner, 2026-12-15: what every Camden pay sign read in Street View says; a British city
   with pay and display machines would need its own word). The name CURB, the map's tiles and its curb lines are left alone.
   No language switch: a British page is British for everyone, and every other city keeps American English.
   Australian English is a dialect over it (city.json `languages: ['en-AU']`, Brisbane; startI18n(words, { dialect: 'en-AU' }),
   gbHtml(html, { dialect: 'en-AU' })): the British page, then the words Australian signs and councils use where Britain's
   differ: the clock as CLOCK_SEP says (below), "Metered parking" for paid ("METER" on a badge), a "fine" (never a PCN),
   "public holiday", a car "towed" (never removed), "suburb" for a neighbourhood, "Ute" and "Surf wagon"; "kerb", day first
   dates and CURB's own name as the British layer has them. A city's own words (city.json words_au.phrases: Brisbane's
   "Clearway" where the page says "No parking") go in as phrases. */
(function (root) {
  'use strict';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
  const DAYS = 'Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday';
  const MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec', DOWS = 'Sun|Mon|Tue|Wed|Thu|Fri|Sat';
  const UP = (s) => s.toUpperCase();

  // Whole strings whose British isn't the rules' word for word (the rules below turn the rest: "curb", "Sweep alerts", "block")
  const EXACT = {
    // menu, welcome card, panels (a British city has parking rules, not sweeping)
    'Curb colors, sweeping & alerts': 'Kerb colours, rules & alerts', 'Customize ▸': 'Customise ▸', 'Street sweeping maps for': 'Parking maps for',
    'sweeps soon': 'restricted soon', 'Street cleaning by neighborhood': 'Parking rules by neighbourhood', 'No sweep coming up here.': 'No restriction coming up here.',
    'Pickup': 'Pick-up', 'Surf wagon': 'Surf estate',
    // the card's words for a kind of side (index.html KIND), its facts and the holiday card
    'Paid parking': 'Pay by phone', 'PAID': 'PAY BY PHONE', 'No parking, any time': 'No parking at any time', 'Any time': 'At any time',
    'No parking or stopping, any time': 'No stopping at any time', 'Fine': 'PCN', 'City holiday': 'Bank holiday', 'No parking rule off': 'Restrictions off',
    'wins. Temporary signs & holidays override.': 'wins. Suspensions & bank holidays override.',
    // toasts
    'No upcoming sweep on this side to alert on.': 'No upcoming restriction on this side to alert on.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'That\'s this kerb\'s verdict. 🔔 Parking alerts pings you ~30 min before the restriction starts.',
    // the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs, through gbHtml below)
    'What does a ticket cost?': 'What does a penalty charge notice cost?',
  };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = { 'Metered curb: pay at the meter; it shows the hours & rates': 'Pay by phone: quote the location number on the sign, which shows the hours' };
  const PHRASES = [];   // the city's own sentences, [american, british], added by the page (city.json words are British already)

  // ---- Australian English (en-AU): whole strings first, then what the British rules wrote, turned Australian ----
  const EXACT_AU = {
    'Paid parking': 'Metered parking', 'PAID': 'METER', 'Paid': 'Meter', 'Fine': 'Fine', 'City holiday': 'Public holiday',
    'No parking or stopping': 'No stopping', 'Pickup': 'Ute', 'Surf wagon': 'Surf wagon',
    'Street cleaning by neighborhood': 'Parking rules by suburb', 'What does a ticket cost?': 'What does a fine cost?',
    'wins. Temporary signs & holidays override.': 'wins. Temporary signs & public holidays override.',
  };
  const ATTR_AU = { ...ATTR, 'Metered curb: pay at the meter; it shows the hours & rates': 'Metered kerb: pay at the meter or in the app; the sign shows the hours' };
  const RULES_AU = [
    [/\bPay by phone bays\b/g, 'Metered kerbs'], [/\bpay by phone bays\b/g, 'metered kerbs'], [/\bPay by phone bay\b/g, 'Metered kerb'],
    [/\bpay by phone bay\b/g, 'metered kerb'], [/\bPay by phone\b/g, 'Metered parking'], [/\bPAY BY PHONE\b/g, 'METER'],
    [/\bA penalty charge notice\b/g, 'A fine'], [/\ba penalty charge notice\b/g, 'a fine'], [/\bpenalty charge notices?\b/g, 'fine'],
    [/\ba PCN\b/g, 'a fine'], [/\bPCN\b/g, 'Fine'], [/\bBank holiday/g, 'Public holiday'], [/\bbank holiday/g, 'public holiday'],
    [/\bsometimes removal\b/g, 'sometimes a tow'], [/\bcan be removed\b/g, 'can be towed'], [/\bSuspensions\b/g, 'Temporary signs'],
    [/\bNeighbourhood/g, 'Suburb'], [/\bneighbourhood/g, 'suburb'],
  ];
  let DIALECT = 'en-GB';   // the page's (startI18n); gbHtml names its own
  // Hours and minutes apart, by dialect: the one place for it (lib/notify-core.js reads it too). Australia's ':' (owner pick
  // 2026-12-15: "8:30am", as the federal Style Manual and Brisbane's sign data write it; a whole hour stays "8am")
  const CLOCK_SEP = { 'en-GB': '.', 'en-AU': ':' };

  // ---- the clock: "8:30AM" → "8.30am", "12AM" → "midnight", "12PM" → "noon" ----
  const clock = (h, m, a) => (+h === 12 && !+(m || 0) ? (/a/i.test(a) ? 'midnight' : 'noon') : h + (m ? CLOCK_SEP[DIALECT] + m : '') + a.toLowerCase());
  const RULES = [
    // a day's 12AM is its start, which British readers call the night before's midnight: "Until Thu 12AM" → "Until Wed
    // midnight" (a paid run Mon to Wed ends there; "Thu midnight" reads a day late)
    [new RegExp(`\\b(${DOWS}) 12 ?AM\\b`, 'g'), (_, d) => `${DOWS.split('|')[(DOWS.split('|').indexOf(d) + 6) % 7]} midnight`],
    // a window, on a sign badge ("8:30AM TO 6:30PM", "8 TO 9AM") or in a sentence sharing one AM or PM ("12 to 2 AM",
    // "8 to 11:30 AM"): each hour with its own am or pm, as UK signs write them ("8.30am to 6.30pm", "midnight to 2am")
    // (the character before is matched, not looked behind: Safari before 16.4 can't parse a lookbehind, and the whole layer failed)
    [/(^|[^\d.:])(\d{1,2})(?::(\d{2}))?(AM|PM)? (?:TO|to) (\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, p, a, b, x, c, d, y) => `${p}${clock(a, b, x || y)} to ${clock(c, d, y)}`],
    // every other time: "8:30AM", "9 PM", "12AM"
    [/(^|[^\d.:])(\d{1,2})(?::(\d{2}))? ?(AM|PM)\b/g, (_, p, a, b, x) => p + clock(a, b, x)],
    // dates, day first: "Tue 12/15" → "Tue 15 Dec", "Mon night 12/14" → "Mon night 14 Dec", "Tue Dec 15" → "Tue 15 Dec",
    // "Dec 15, 2026" → "15 Dec 2026", "Dec 15" → "15 Dec", in capitals too ("TUE DEC 15")
    [new RegExp(`\\b(${DOWS})( night)? (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, n, mo, da) => `${d}${n || ''} ${+da} ${MON[+mo - 1] || mo}`],
    [new RegExp(`\\b(${MONTHS}|${MONS}) (\\d{1,2}), (\\d{4})\\b`, 'g'), '$2 $1 $3'],
    [new RegExp(`\\b(${MONS}) (\\d{1,2})\\b(?![:.]\\d)`, 'g'), '$2 $1'],
    [new RegExp(`\\b(${UP(MONS)}) (\\d{1,2})\\b(?![:.]\\d)`, 'g'), '$2 $1'],
    // a full date on the readable pages: "Thursday, January 1, 2026" (with no-break spaces) → "Thursday 1 January 2026"
    [new RegExp(`\\b(${DAYS}), (${MONTHS})(\\s|&nbsp;|\u00a0)(\\d{1,2}),(\\s|&nbsp;|\u00a0)(\\d{4})\\b`, 'g'), '$1 $4$3$2$5$6'],
    // words
    [/\bblock by block\b/g, 'street by street'], [/\bA ticket is\b/g, 'A penalty charge notice is'], [/\ba ticket, sometimes a tow\b/g, 'a PCN, sometimes removal'],
    [/\bthe car can be towed\b/g, 'the car can be removed'], [/\blicense\b/g, 'licence'], [/\bAt a paid curb\b/g, 'At a pay by phone bay'],
    [/\bPaid curbs\b/g, 'Pay by phone bays'], [/\b[Tt]he Council's holidays\b/g, (m) => (m[0] === 'T' ? 'Bank holidays' : 'bank holidays')],
    // (never CURB's own address: "curb.guide" stays)
    [/\b([Cc])urb(s|side)?\b(?!\.\w)/g, (_, c, x) => (c === 'C' ? 'K' : 'k') + 'erb' + (x || '')], [/\b([Cc])olor(s)?\b/g, '$1olour$2'],
    [/\b([Nn])eighborhood(s)?\b/g, '$1eighbourhood$2'], [/\bCenter\b/g, 'Centre'],
    [/\bThis block\b/g, 'This street'], [/\bthis block\b/g, 'this street'], [/\bthe block\b/g, 'the street'], [/\bblocks\b/g, 'streets'],
    [/\bparking lots?\b/g, 'car park'], [/\bparking garages?\b/g, 'car park'], [/\bPaid parking\b/g, 'Pay by phone'],
    [/\ba ticket\b/g, 'a penalty charge notice'], [/\bSweep alerts\b/g, 'Parking alerts'],
    // the toast of turning alerts on: "Sweep alert set for Hampstead High Street, next sweep Tue 22 Dec. Heads-up the night before,
    // plus ~30 min before the truck." (", next sweep …" while the street's restriction is on)
    [/^Sweep alert set for /, 'Parking alert set for '], [/, next sweep (?=\S)/, ', next restriction '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Heads-up the night before, plus ~30 min before the restriction starts.'],
  ];
  // A text the page wrote, in British English. Text this layer already wrote passes through unchanged: no rule matches
  // "8.30am", "15 Dec" or "kerb" again.
  function gb(text) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    const au = DIALECT === 'en-AU', own = (t) => (au ? RULES_AU.reduce((x, [re, rep]) => x.replace(re, rep), t) : t);
    if (au && Object.prototype.hasOwnProperty.call(EXACT_AU, core)) return lead + EXACT_AU[core] + tail;
    if (Object.prototype.hasOwnProperty.call(EXACT, core)) return lead + own(EXACT[core]) + tail;
    let s = core;
    for (const [en, b] of PHRASES) if (s.includes(en)) s = s.split(en).join(b);
    for (const [re, rep] of RULES) s = s.replace(re, rep);
    return lead + own(s) + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();
  function translateText(n) {
    if (skip(n.parentElement) || done.get(n) === n.data) return;
    const t = gb(n.data);
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const A = DIALECT === 'en-AU' ? ATTR_AU : ATTR;   // (Australia's: Britain's, its own over them)
      const t = Object.prototype.hasOwnProperty.call(A, v.trim()) ? A[v.trim()] : gb(v);
      if (t !== v) el.setAttribute(a, t);
    }
  }
  function translateTree(rootEl) {
    if (rootEl.nodeType === 3) { translateText(rootEl); return; }
    if (rootEl.nodeType !== 1) return;
    translateAttrs(rootEl);
    const w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) translateText(n); else translateAttrs(n); }
  }
  function startI18n(words, { dialect } = {}) {
    if (dialect === 'en-AU') DIALECT = dialect;
    for (const [en, b] of words || []) if (en && b) PHRASES.push([en, b]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
    document.documentElement.lang = DIALECT;
    const run = () => {
      translateTree(document.body);
      new MutationObserver((list) => {
        for (const m of list) {
          if (m.type === 'characterData') translateText(m.target);
          else if (m.type === 'attributes') translateAttrs(m.target);
          else for (const n of m.addedNodes) translateTree(n);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title', 'data-tip'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }

  /* A readable page's HTML (/<id>/about, /<id>/n), in British English at build time: its text and the attributes people read go
     through gb(), scripts and styles untouched. Here a block is a "section" of a street ("189 sections · 72 streets"): the pages
     count streets too, so "street" (the map's word for a block) would say the same thing twice. */
  const SECTION = [[/\bblock by block\b/g, 'section by section'], [/\bEach block\b/g, 'Each section'], [/\bEvery block\b/g, 'Every section'],
    [/\bevery block\b/g, 'every section'], [/\bblocks\b/g, 'sections'], [/\bblock\b/g, 'section']];
  const ATTRS = /(\s(?:content|alt|title|aria-label)=")([^"]*)(")/g;
  // { sections: false } keeps the map's word for a block, "street" (the map page's head: scripts/cities/city-page.mjs);
  // { dialect: 'en-AU' } writes it in Australian English, `phrases` the city's own words (city.json words_au.phrases)
  function gbHtml(html, { sections = true, dialect = 'en-GB', phrases = [] } = {}) {
    const words = (t) => { if (sections) for (const [re, w] of SECTION) t = t.replace(re, w); return gb(t); };
    const was = DIALECT, kept = PHRASES.splice(0);
    DIALECT = dialect === 'en-AU' ? dialect : 'en-GB';
    PHRASES.push(...phrases.filter(([en, b]) => en && b).sort((a, b) => b[0].length - a[0].length));
    try {
      return String(html).replace(/<html lang="en">/, `<html lang="${DIALECT}">`)
        .split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>)/).map((part, i) => {
          if (!(i % 2)) return part.trim() ? words(part) : part;
          if (/^<(script|style)\b/i.test(part)) return part;
          return part.replace(ATTRS, (_, a, v, z) => a + words(v) + z);
        }).join('');
    } finally { DIALECT = was; PHRASES.splice(0, PHRASES.length, ...kept); }
  }

  // a text in Australian English, whatever the page's dialect (tests, build scripts)
  const au = (text) => { const was = DIALECT; DIALECT = 'en-AU'; try { return gb(text); } finally { DIALECT = was; } };

  Object.assign(root, { CURB_GB: { gb, au, gbHtml, startI18n, CLOCK_SEP } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
