// lib/i18n-de.js: the German Basel's map and readable pages show, in Switzerland's words ('de-CH'), and the dialect a city in Germany
// would get ('de').
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import './i18n-de.js';

const raw = globalThis.CURB_DE.de;
const NB = '\u00a0';
// what a person reads: no-break spaces and word joiners (they keep a number with its unit, a window whole) as plain text
const plain = (s) => s.replace(/\u2060/g, '').replace(/\u00a0/g, ' ');
const de = (t, o) => plain(raw(t, o));
const germany = (t) => de(t, { dialect: 'de' });

describe('German on Basel\'s page (Switzerland\'s words)', () => {
  it('says the paid, Blue Zone and no parking kinds as Basel\'s signs and the Canton do', () => {
    expect(de('Paid parking')).toBe('Gebührenpflichtig');
    expect(de('Free until')).toBe('Gratis bis');
    expect(de('Blue Zone, with a parking disc')).toBe('Blaue Zone, mit Parkscheibe');
    expect(de('Parking disc')).toBe('Parkscheibe');
    expect(de('BLUE ZONE')).toBe('BLAUE ZONE');
    expect(de('No parking, any time')).toBe('Parkverbot, jederzeit');
    expect(de('No parking', { fact: true })).toBe('Verbot');
    expect(de('Fine')).toBe('Busse');
    expect(de('Park until')).toBe('Parkieren bis');
    expect(de('Permit holders only')).toBe('Nur mit Parkkarte');
  });
  it('writes the 24 hour clock as Swiss signs do: "8–19 Uhr", minutes with a dot, a window ending at midnight at 24', () => {
    expect(de('Until 7PM')).toBe('Bis 19 Uhr');
    expect(de('Until 6:30PM')).toBe('Bis 18.30 Uhr');
    expect(de('Mon 8AM')).toBe('Mo 8 Uhr');
    expect(de('8AM to 7PM')).toBe('8–19 Uhr');
    expect(de('8 TO 19')).toBe('8–19 UHR');   // the other side's badge (index.html paidBadge)
    expect(de('Daily, 12AM to 12AM')).toBe('Täglich, 0–24 Uhr');
    expect(de('MON 8 TO 9AM')).toBe('MO 8–9 UHR');
    expect(raw('8AM to 7PM')).toBe('8\u2060–\u206019' + NB + 'Uhr');   // a window never breaks across lines
  });
  it('writes dates day first, and German weekdays and months', () => {
    expect(de('Wed Dec 16 · 4° · Tap a curb for its rules')).toBe('Mi 16. Dez. · 4° · Tippe auf eine Strassenseite für ihre Regeln');
    expect(de('Next sweep Tue 12/8, 9 AM')).toBe('Nächster Termin: Di 8.12., 9 Uhr');
    expect(de('Thursday, January 1, 2026')).toBe('Donnerstag, 1. Januar 2026');
    expect(de('Mon to Sat')).toBe('Mo–Sa');
    expect(de('Tue to Sat')).toBe('Di–Sa');
  });
  it('counts down in German', () => {
    expect(de('in 3 days')).toBe('in 3 Tagen');
    expect(de('21 hr')).toBe('21 Std.');
    expect(de('2 hr 5 min')).toBe('2 Std. 5 Min.');
    expect(de('tomorrow')).toBe('morgen');
    expect(raw('21 hr')).toBe('21' + NB + 'Std.');   // a number and its unit never part at a line's end
  });
  it('says the paid card\'s price, longest stay and hours (index.html paidCard), in francs as the Canton writes them', () => {
    expect(de('CHF 3.00 an hour · 90 min max')).toBe('CHF 3.00 pro Stunde · max. 90 Min.');
    expect(de('CHF 2.00 an hour · 3 hours max')).toBe('CHF 2.00 pro Stunde · max. 3 Std.');
    expect(de('1 hour max')).toBe('max. 1 Std.');   // the Blue Zone's card: no rate
    expect(de('Mon to Sat, 8AM to 7PM')).toBe('Mo–Sa, 8–19 Uhr');
    expect(de('Mon to Fri, 6:30PM to 12AM · Sunday, 8AM to 12AM')).toBe('Mo–Fr, 18.30–24 Uhr · Sonntag, 8–24 Uhr');
    expect(de('CHF 40')).toBe('CHF 40');
  });
  it('names sides, cross streets, neighborhoods and Basel-Stadt\'s holidays in German', () => {
    expect(de('North side')).toBe('Nordseite');
    expect(de('Southeast side · every week')).toBe('Südostseite · jede Woche');
    expect(de('Switch to the Northeast side side')).toBe('Zur Nordostseite wechseln');
    expect(de('· Steinenberg to Barfüsserplatz')).toBe('· zwischen Steinenberg und Barfüsserplatz');
    expect(de('Neighborhoods')).toBe('Quartiere');
    expect(de('Basel neighborhoods')).toBe('Quartiere von Basel');
    for (const [en, d] of [['New Year\'s Day', 'Neujahrstag'], ['Good Friday', 'Karfreitag'], ['Easter Monday', 'Ostermontag'], ['Labour Day', 'Tag der Arbeit'],
      ['Ascension Day', 'Auffahrt'], ['Whit Monday', 'Pfingstmontag'], ['Swiss National Day', 'Nationalfeiertag'], ['Christmas Day', 'Weihnachtstag'],
      ['St. Stephen\'s Day', 'Stephanstag']]) expect(de(en), en).toBe(d);
  });
  it('says the page\'s sentences with Basel in them, and its toasts', () => {
    expect(de('You\'re on Basel\'s map, ')).toBe('Du bist auf der Karte von Basel, ');
    expect(de('Parking rules by Basel neighborhood')).toBe('Parkierregeln in Basel nach Quartier');
    expect(de('Basel parking map')).toBe('Parkierkarte von Basel');
    expect(de('No data for these streets. Blank doesn\'t mean free: the posted sign wins.')).toBe('Keine Daten für diese Strassen. Leer heisst nicht gratis: Das Signal vor Ort gilt.');
    expect(de('Ends 3:40 PM')).toBe('Endet um 15.40 Uhr');
    expect(de('Timer · 2 hr')).toBe('Timer · 2 Std.');
    expect(de('Starting one here replaces your timer on Steinenvorstadt, which ends 3:40 PM.')).toBe('Ein neuer Timer hier ersetzt deinen Timer (Steinenvorstadt), der um 15.40 Uhr endet.');
    expect(de('Link copied.')).toBe('Link kopiert.');
  });
  it('writes ss for ß, as Switzerland does, and counts with an apostrophe', () => {
    expect(de('Close', {})).toBe('Close');   // an attribute's word (ATTR), not text
    expect(raw('1,234 blocks')).toBe("1'234 Abschnitte");
    for (const t of ['Sweep alerts', 'Zoom in', 'Search a street…', 'No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Fine'])
      expect(raw(t)).not.toMatch(/ß/);
  });
  it('words the texts that leave the page (the share sheet, a calendar event), and keeps English while the page is English', () => {
    expect(de('🧹 Move car: street sweeping (Steinenvorstadt)')).toBe('🧹 Auto wegfahren: Strassenreinigung (Steinenvorstadt)');
    expect(de('Steinenvorstadt (Steinenberg to Barfüsserplatz): sweeps Wed 8AM to 7PM')).toBe('Steinenvorstadt (Steinenberg – Barfüsserplatz): Reinigung Mi 8–19 Uhr');
    expect(globalThis.CURB_DE.text('Block:')).toBe('Block:');
  });
});

describe('Germany\'s German (the dialect a city in Germany would start the layer with, \'de\')', () => {
  it('says Germany\'s words, ß, its clock, numbers and money', () => {
    expect(germany('Fine')).toBe('Bußgeld');
    expect(germany('Neighborhoods')).toBe('Stadtteile');
    expect(germany('Ascension Day')).toBe('Christi Himmelfahrt');
    expect(germany('Until 6:30PM')).toBe('Bis 18:30 Uhr');
    expect(germany('Tap locate, search a street, or tap the map where you parked.')).toBe('Nutze deinen Standort, suche eine Straße oder tippe auf der Karte, wo du geparkt hast.');
    expect(germany('€2.50 an hour · 2 hours max')).toBe('2,50 € pro Stunde · max. 2 Std.');
    expect(germany('1,234 blocks')).toBe('1.234 Abschnitte');
  });
});

const austria = (t, o = {}) => de(t, { dialect: 'de-AT', ...o });
describe('Austria\'s German (\'de-AT\', Vienna): the words of the City of Vienna\'s pages and signs', () => {
  it('says the kinds of kerb as Vienna\'s signs do: the Kurzparkzone, the Ladezone, the Parkpickerl, the Halte- und Parkverbot', () => {
    expect(austria('Paid parking')).toBe('Kurzparkzone');
    expect(austria('Paid')).toBe('Kurzparkzone');   // the legend
    expect(austria('Paid', { fact: true })).toBe('Gebühr');   // a fact's narrow label
    expect(austria('PAID')).toBe('GEBÜHR');
    expect(austria('Loading zone')).toBe('Ladezone');
    expect(austria('Loading zone, any time')).toBe('Ladezone, jederzeit');
    expect(austria('Loading zone until 5PM')).toBe('Ladezone bis 17 Uhr');
    expect(austria('Loading zone now · until 7:30PM')).toBe('Jetzt Ladezone · bis 19.30 Uhr');
    expect(austria('8AM to 7:30PM · loading zone every day, for vehicles loading · now')).toBe('8–19.30 Uhr · Ladezone jeden Tag, ausgenommen Ladetätigkeit · jetzt');
    expect(austria('Permit holders only')).toBe('Nur mit Parkpickerl');
    expect(austria('Permit holders only, any time')).toBe('Nur mit Parkpickerl, jederzeit');
    expect(austria('PERMIT HOLDERS')).toBe('PARKPICKERL');
    expect(austria('No parking or stopping')).toBe('Halte- und Parkverbot');
    expect(austria('Park until')).toBe('Parken bis');
    expect(austria('Free parking')).toBe('Gratis parken');
    expect(austria('Paid Mon to Fri 9 AM to 10 PM; Loading zone Mon to Fri 7 AM to 5 PM')).toBe('Kurzparkzone Mo–Fr 9–22 Uhr; Ladezone Mo–Fr 7–17 Uhr');
  });
  it('names a fine as Vienna does: a Strafe, the ticket an Organstrafverfügung', () => {
    expect(austria('Fine')).toBe('Strafe');
    expect(austria('a ticket, sometimes a tow')).toBe('Organstrafverfügung, manchmal abgeschleppt');
    expect(austria('What does a ticket cost?')).toBe('Was kostet ein Strafzettel?');
    expect(austria('12 blocks on 3 streets in Neubau are on the map. Every one is below, street by street: the cross streets, then each side\'s rule and hours. A ticket is €50, and on some streets the car can be towed.'))
      .toBe('12 Abschnitte in 3 Straßen in Neubau sind auf der Karte. Alle stehen unten, Straße für Straße: die Querstraßen, dann die Regel und die Zeiten jeder Seite. Eine Organstrafverfügung kostet 50 Euro, und an manchen Straßen kann das Auto abgeschleppt werden.');
  });
  it('writes ß, "Jänner", the clock with a dot as wien.gv.at does, and euros after the amount', () => {
    expect(austria('Until 6:30PM')).toBe('Bis 18.30 Uhr');
    expect(austria('8 TO 19:30')).toBe('8–19.30 UHR');
    expect(austria('Thursday, January 1, 2026')).toBe('Donnerstag, 1. Jänner 2026');
    expect(austria('Wed Jan 6 · 4° · Tap a curb for its rules')).toBe('Mi 6. Jän. · 4° · Tippe auf eine Straßenseite für ihre Regeln');
    expect(austria('€3.40 an hour · 2 hours max')).toBe('3,40 Euro pro Stunde · max. 2 Std.');
    expect(austria('1½ hours max')).toBe('max. 1,5 Std.');
    expect(austria('€50')).toBe('50 Euro');
    expect(austria('1,234 blocks')).toBe('1.234 Abschnitte');
    expect(austria('No data for these streets. Blank doesn\'t mean free: the posted sign wins.')).toBe('Keine Daten für diese Straßen. Leer heißt nicht gratis: Das Schild vor Ort gilt.');
    expect(austria('Close')).toBe('Close');   // an attribute's word, not text
  });
  it('names Austria\'s public holidays and its districts', () => {
    for (const [en, d] of [['New Year\'s Day', 'Neujahr'], ['Epiphany', 'Heilige Drei Könige'], ['Easter Monday', 'Ostermontag'], ['Labour Day', 'Staatsfeiertag'],
      ['Ascension Day', 'Christi Himmelfahrt'], ['Whit Monday', 'Pfingstmontag'], ['Corpus Christi', 'Fronleichnam'], ['Assumption Day', 'Mariä Himmelfahrt'],
      ['Austrian National Day', 'Nationalfeiertag'], ['All Saints\' Day', 'Allerheiligen'], ['Immaculate Conception', 'Mariä Empfängnis'], ['Christmas Day', 'Christtag'],
      ['St. Stephen\'s Day', 'Stefanitag'], ['City holiday', 'Feiertag']]) expect(austria(en), en).toBe(d);
    expect(austria('Neighborhoods')).toBe('Bezirke');
    expect(austria('Every neighborhood')).toBe('Alle Bezirke');
  });
  it('says the car pill and the alerts toast in a window', () => {
    expect(austria('Your car: sweeping now. Open its side')).toBe('Dein Auto: jetzt Reinigung. Seite öffnen');
    expect(austria('Your car: loading zone now. Open its side')).toBe('Dein Auto: jetzt Ladezone. Seite öffnen');
    expect(austria('Sweep alert set for Abelegasse, next sweep Tue night 12/29. We\'ll ping you ~9 PM that night to move it.'))
      .toBe('Benachrichtigung an für Abelegasse, nächster Termin Nacht auf Mi 30.12. Wir erinnern dich an diesem Abend gegen 21 Uhr ans Wegfahren.');
  });
});

describe('Switzerland\'s and Germany\'s words don\'t change with Austria\'s dialect', () => {
  // the layer's words before 'de-AT' joined it (lib/i18n-de.js at the German layer's cherry-pick onto main), where Austria says otherwise
  const BEFORE = {
    'de-CH': [['Paid parking', 'Gebührenpflichtig'], ['Paid', 'Gebühr'], ['Fine', 'Busse'], ['Neighborhoods', 'Quartiere'], ['Permit holders only', 'Nur mit Parkkarte'],
      ['Christmas Day', 'Weihnachtstag'], ['Labour Day', 'Tag der Arbeit'], ['St. Stephen\'s Day', 'Stephanstag'], ['Thursday, January 1, 2026', 'Donnerstag, 1. Januar 2026'],
      ['Wed Jan 6 · 4° · Tap a curb for its rules', 'Mi 6. Jan. · 4° · Tippe auf eine Strassenseite für ihre Regeln'], ['€3.40 an hour · 2 hours max', '3,40 € pro Stunde · max. 2 Std.'],
      ['Until 6:30PM', 'Bis 18.30 Uhr'], ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Keine Daten für diese Strassen. Leer heisst nicht gratis: Das Signal vor Ort gilt.']],
    de: [['Paid parking', 'Gebührenpflichtig'], ['Fine', 'Bußgeld'], ['Neighborhoods', 'Stadtteile'], ['Permit holders only', 'Nur mit Parkkarte'], ['Christmas Day', 'Weihnachtstag'],
      ['Thursday, January 1, 2026', 'Donnerstag, 1. Januar 2026'], ['€3.40 an hour · 2 hours max', '3,40 € pro Stunde · max. 2 Std.'], ['Until 6:30PM', 'Bis 18:30 Uhr'],
      ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Keine Daten für diese Straßen. Leer heißt nicht gratis: Das Schild vor Ort gilt.']],
  };
  for (const [dialect, pairs] of Object.entries(BEFORE)) it(dialect, () => { for (const [en, want] of pairs) expect(de(en, { dialect }), en).toBe(want); });
});

// Vienna's about page and street pages, as city-pages.mjs and city-hoods.mjs write them at its launch, read in Austria's German text by
// text as the page's layer reads them: nothing English left that a person reads
describe('Vienna\'s readable pages in Austria\'s German', () => {
  // (word edges that know letters like ä: "Käthe-Odwody-Gasse" holds no "the")
  const ENGLISH = /(?<![\p{L}\p{N}])(the|and|you|your|to|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|until|next|night|every|weeks?|days?|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|by|license|fetched|paid|loading)(?![\p{L}\p{N}])/iu;
  const english = (t) => /\b(AM|PM)\b/.test(t) || ENGLISH.test(t.replace(/\bCURB\b|\bOpen Source\b|\bCC BY\b|\bHANDYPARKEN\b|\bPark-Timer\b/g, ''));
  const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|ODbL 1\.0|GitHub|In English|MIT|San Francisco|CC BY 4\.0.*)$/;
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((t) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  const read = (t) => (/ \| CURB$/.test(t) ? raw(t.replace(/ \| CURB$/, ''), { dialect: 'de-AT' }) + ' | CURB' : raw(t, { dialect: 'de-AT' }));
  // (the City's street names stay as they are, an English-looking word among them: "Am-Hans-Moser-Park")
  let streets = [];
  const named = (t) => streets.reduce((x, n) => x.split(n).join(''), t);
  const leftovers = (html) => texts(html).map(read).filter((t) => english(named(t)) && !ALLOWED.test(t));
  it('about and the street pages: every text reads German, in Austria\'s words', async () => {
    if (!fs.existsSync(new URL('../data/vienna/city.json', import.meta.url))) return;   // the data isn't built here
    const seg = JSON.parse(fs.readFileSync(new URL('../data/vienna/segments.json', import.meta.url), 'utf8'));
    streets = [...new Set(seg.b.flatMap((b) => [b.s, ...String(b.l || '').split(' - ')]))].filter((n) => n && english(n)).sort((x, y) => y.length - x.length);
    const { cityFacts, aboutPage, germanOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    globalThis.CURB_DE.addPhrases(germanOf('vienna').words);
    const about = aboutPage(cityFacts('vienna'));
    expect(about).toContain('/lib/i18n-de.js?v=');   // the page loads the layer, in Austria's words
    expect(about).toContain('"de-AT",{read:true}');
    expect(leftovers(about)).toEqual([]);
    const all = texts(about).map(read).join(' ');
    expect(all).toMatch(/Organstrafverfügung/);
    expect(all).not.toMatch(/\bBusse\b|parkier|Strasse\b/);
    const pages = buildCity('vienna').files;
    expect(leftovers(pages.get('index.html'))).toEqual([]);
    let n = 0;
    for (const [file, html] of pages) if (file.endsWith('.html') && n++ < 400) expect(leftovers(html), file).toEqual([]);   // the street pages, 400 of them
  }, 120000);
});

// Basel's about page and street pages, as scripts/cities/city-pages.mjs and city-hoods.mjs would write them at its launch, read in
// German text by text as the page's layer reads them: nothing English left that a person reads
describe('Basel\'s readable pages in German', () => {
  // English words a German text never has ("am", "Open Source" and "CC BY" are German too: AM and PM count in capitals only)
  const ENGLISH = /\b(the|and|you|your|to|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|until|next|night|every|weeks?|days?|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|by|license|fetched|paid)\b/i;
  const english = (t) => /\b(AM|PM)\b/.test(t) || ENGLISH.test(t.replace(/\bCURB\b|\bOpen Source\b|\bCC BY\b/g, ''));
  const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|ODbL 1\.0|GitHub|In English|MIT|San Francisco|CC BY 4\.0.*)$/;
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((t) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  const read = (t) => (/ \| CURB$/.test(t) ? raw(t.replace(/ \| CURB$/, '')) + ' | CURB' : raw(t));
  const leftovers = (html) => texts(html).map(read).filter((t) => english(t) && !ALLOWED.test(t));
  it('about and the street pages: every text reads German', async () => {
    if (!fs.existsSync(new URL('../data/basel/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, germanOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    globalThis.CURB_DE.addPhrases(germanOf('basel').words);
    const about = aboutPage(cityFacts('basel'));
    expect(about).toContain('/lib/i18n-de.js?v=');   // the page loads the layer, in Switzerland's words
    expect(about).toContain('"de-CH",{read:true}');
    expect(leftovers(about)).toEqual([]);
    const pages = buildCity('basel').files;
    expect(leftovers(pages.get('index.html'))).toEqual([]);
    for (const [file, html] of pages) if (file.endsWith('.html')) expect(leftovers(html), file).toEqual([]);   // every street page
  }, 60000);
});
