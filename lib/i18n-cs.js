/* CURB · Czech on a city page that offers it (Prague: city.json `languages`, scripts/cities/city-page.mjs), and on its
   readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs). Built like lib/i18n-it.js and lib/i18n-da.js: the page
   is built in English from index.html, and this layer translates what it shows, text and labels, once the page has drawn and
   then as it changes (a MutationObserver). Fixed strings come from EXACT, sentences inside longer text from PHRASES (the city's
   own words are added by the page), and the phrases the page builds (times, dates, countdowns, sides, prices, weeks) from RULES.
   Prague's page shows both kinds of content: TSK's block cleaning (blokové čištění: the sign "Zákaz zastavení" with the plate
   "ČIŠTĚNÍ KOMUNIKACE", rules on listed dates) and the paid zones (zóny placeného stání: modrá, fialová, oranžová), so this
   layer words everything the Italian one does (sweeps, nights, weeks of the month) and everything the Danish one does (a city
   of kinds of curb: the paid card, time limited, permit, never and free sides, and their readable pages).
   The words are the ones Prague's signs, TSK (Technická správa komunikací hl. m. Prahy) and the City use: blokové čištění,
   zákaz stání, zákaz zastavení, odtah, pokuta, státní svátky, placené stání, parkovací oprávnění, rezidenti, parkovací automat;
   formal "vy", as TSK and the City write ("Přeparkujte", "Klepněte"), and never a past tense that would say the reader's gender
   ("Auto je přeparkované", "kde stojí vaše auto"); the 24 hour clock as TSK writes it ("8:00–15:00", an end at midnight
   "24:00", "kolem 21:00"), dates day first ("út 7. 4.", "7. dubna 2026"), crowns after the amount ("40 Kč", "1 500 Kč"), and
   Czech plurals by the standard rule (1 hodina, 2 až 4 hodiny, 5 a víc hodin; 21 and 22 take the 5+ form). A window from
   midnight is named by its night, as Czech names it ("v noci ze čtvrtka na pátek"): CURB's English "Tue night 12/15 → Wed 12
   to 6 AM" is "v noci z út na st 16. 12., 0:00–6:00", the date the morning's, as the sign names it. "Prague" is Praha (a
   phrase the page passes in), declined where a rule knows the case ("v Praze", "mapa Prahy"); another place's name stays as
   written, after a word that takes the case for it ("v městské části Libuš", "ve městě Brno").
   The map's tiles and curb lines are left alone. Switching language reloads the page (the ⓘ menu's language item, or the
   link on a readable page); the choice is kept in localStorage (curbLang, shared with the other layers), else the page is in
   Czech unless the browser's first language is English (the French pages' rule, owner pick 2026-12-13). */
(function (root) {
  'use strict';
  const DOWS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // the weekdays as Czech abbreviates them (po, út, st, čt, pá, so, ne: lowercase in running text), and on the sign badges
  const DOW = { Sun: 'ne', Mon: 'po', Tue: 'út', Wed: 'st', Thu: 'čt', Fri: 'pá', Sat: 'so' };
  const DOW_UP = { SUN: 'NE', MON: 'PO', TUE: 'ÚT', WED: 'ST', THU: 'ČT', FRI: 'PÁ', SAT: 'SO' };
  // "on Tuesday" (v úterý, ve středu: "ve" before a cluster, as the whole word is said)
  const DOW_ON = { Sun: 'v neděli', Mon: 'v pondělí', Tue: 'v úterý', Wed: 've středu', Thu: 've čtvrtek', Fri: 'v pátek', Sat: 'v sobotu' };
  const DAY_LONG = { Sunday: 'neděle', Monday: 'pondělí', Tuesday: 'úterý', Wednesday: 'středa', Thursday: 'čtvrtek', Friday: 'pátek', Saturday: 'sobota' };
  const SHORT_LONG = { Sun: 'neděle', Mon: 'pondělí', Tue: 'úterý', Wed: 'středa', Thu: 'čtvrtek', Fri: 'pátek', Sat: 'sobota' };
  // "on Fridays": v pátky, ve středy (the accusative plural, as "ve všední dny"; a city on listed dates sweeps on some of them only)
  const DAYS_PL = { Sunday: 'v neděle', Monday: 'v pondělí', Tuesday: 'v úterý', Wednesday: 've středy', Thursday: 've čtvrtky', Friday: 'v pátky', Saturday: 'v soboty' };
  // "until Tuesday", after the verdict's "Parkujte do" / "Zdarma do": the genitive, the whole word (the big headline never reads
  // "do po", which says "after", nor "do ne", which says "not")
  const DOW_GEN = { Sun: 'neděle', Mon: 'pondělí', Tue: 'úterý', Wed: 'středy', Thu: 'čtvrtka', Fri: 'pátku', Sat: 'soboty' };
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // the months in the nominative (a range, "duben–listopad") and the genitive (after "do", "od" and in a date: "7. dubna 2026")
  const NOM = { January: 'leden', February: 'únor', March: 'březen', April: 'duben', May: 'květen', June: 'červen', July: 'červenec',
    August: 'srpen', September: 'září', October: 'říjen', November: 'listopad', December: 'prosinec' };
  const GEN = { January: 'ledna', February: 'února', March: 'března', April: 'dubna', May: 'května', June: 'června', July: 'července',
    August: 'srpna', September: 'září', October: 'října', November: 'listopadu', December: 'prosince' };
  const MON_NUM = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Sept: 9, Oct: 10, Nov: 11, Dec: 12 };
  // the card's short months (index.html SEASON_SHORT) as the whole month
  const SHORT_FULL = { Jan: 'January', Feb: 'February', Aug: 'August', Sept: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
  // a side by the compass ("severní strana"); the adjective is the same in "na severní stranu"
  const SIDE = { Northeast: 'severovýchodní', Northwest: 'severozápadní', Southeast: 'jihovýchodní', Southwest: 'jihozápadní', North: 'severní', South: 'jižní', East: 'východní', West: 'západní' };
  const SIDE_ABBR = { NE: 'Northeast', NW: 'Northwest', SE: 'Southeast', SW: 'Southwest' };
  // the sides by the house numbers and by hand: "lichá strana", and after "na": "na lichou stranu"
  const OEL = { Odd: ['lichá', 'lichou'], Even: ['sudá', 'sudou'], Left: ['levá', 'levou'], Right: ['pravá', 'pravou'] };
  // the year's holidays (city.json, in English) as Czechs name them (zákon č. 245/2000 Sb.), and the ones other cities list
  const HOLIDAY = { 'New Year\'s Day': 'Nový rok', 'Good Friday': 'Velký pátek', 'Easter Monday': 'Velikonoční pondělí', 'Labour Day': 'Svátek práce',
    'Victory Day': 'Den vítězství', 'Saints Cyril and Methodius Day': 'Den slovanských věrozvěstů Cyrila a Metoděje', 'Jan Hus Day': 'Den upálení mistra Jana Husa',
    'Czech Statehood Day': 'Den české státnosti', 'Independent Czechoslovak State Day': 'Den vzniku samostatného československého státu',
    'Struggle for Freedom and Democracy Day': 'Den boje za svobodu a demokracii', 'Christmas Eve': 'Štědrý den', 'Christmas Day': '1. svátek vánoční',
    'St Stephen\'s Day': '2. svátek vánoční', 'Boxing Day': '2. svátek vánoční', 'Easter Sunday': 'Velikonoční neděle', 'Maundy Thursday': 'Zelený čtvrtek',
    'Ascension Day': 'Nanebevstoupení Páně', 'Whit Sunday': 'Letnice', 'Whit Monday': 'Svatodušní pondělí' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const NB = '\u00a0';
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const hol = (h) => HOLIDAY[h] || h;
  // Czech plurals, the standard rule: 1, then 2 to 4, then 0 and 5 and more (21 and 22 too: "21 hodin", "22 hodin")
  const pl = (n, one, few, many) => { const k = +String(n).replace(/\D/g, ''); return k === 1 ? one : k >= 2 && k <= 4 ? few : many; };
  // a number as Czech writes it: "1 500" (a no-break space between thousands); money after it: "1 500 Kč", "2,50 Kč"
  const num = (n) => String(n).replace(/,/g, NB);
  const kc = (n, dec) => num(n) + (dec ? ',' + dec : '') + NB + 'Kč';
  // a date, day first: "7. 4."
  const dm = (d, m) => `${+d}.${NB}${+m}.`;
  // 8AM → 8:00, 4PM → 16:00, 9:30AM → 9:30, as TSK writes them; a window's end at midnight is 24:00, its start 0:00
  const h24 = (h, m, ap, end) => { let H = (+h % 12) + (/p/i.test(ap || '') ? 12 : 0); if (end && H === 0 && !+(m || 0)) H = 24; return H + ':' + (m ? String(m).padStart(2, '0') : '00'); };
  const win = (a, b, x, c, d, y) => h24(a, b, x) + '–' + h24(c, d, y, true);
  // one English time: "9PM", "7 AM", "midnight", "noon" → "21:00", "7:00", "24:00" (an end) or "0:00", "12:00"
  const en24 = (t, end) => (t === 'midnight' ? (end ? '24:00' : '0:00') : t === 'noon' ? '12:00'
    : t.replace(/\b(\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM)\b/, (_, h, m, ap) => h24(h, m, ap, end)));
  // "v 8:00", "ve 20:00": the preposition as the hour is said ("ve dvě", "ve dvanáct", "ve dvacet")
  const vAt = (t) => (/^(?:[234]|1[234]|2\d):/.test(t) ? 've' : 'v') + NB + t;
  // a time with its day, when it has one: "Tue 8 AM" → "v úterý v 8:00", "3:40 PM" → "v 15:40"
  const atWords = (x) => x.replace(new RegExp(`^(?:(${DOWS_EN.join('|')}) )?(\\d{1,2})(?::(\\d{2}))?[\\s\\u00a0]?(AM|PM)$`), (_, d, h, m, ap) => (d ? DOW_ON[d] + ' ' : '') + vAt(h24(h, m, ap)));
  const SIDES = 'Northeast|Northwest|Southeast|Southwest|North|South|East|West';
  const DOWS = DOWS_EN.join('|'), MONS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
  const MONTHS_RE = MONTHS_EN.join('|'), DAYS_RE = Object.keys(DAY_LONG).join('|');
  const ORD = { '1st': '1.', '2nd': '2.', '3rd': '3.', '4th': '4.', '5th': '5.' }, ORDS = '1st|2nd|3rd|4th|5th';
  const ords = (x) => x.split(/, | and | & /).map((o) => ORD[o]).join(', ').replace(/, ([^,]+)$/, ' a $1');

  // Prague in the case each sentence needs; any other place stays as written after a word that takes the case for it
  // (and its districts, the data's neighborhoods: "Praha 6" is "v Praze 6", "mapa Prahy 6")
  const CITY_CASES = { Praha: { gen: 'Prahy', acc: 'Prahu', loc: 'Praze' } };
  CITY_CASES.Prague = CITY_CASES.Praha;
  const CITY = new Proxy(CITY_CASES, { get: (o, x) => o[x] || ((m) => m && { gen: 'Prahy' + NB + m[1], acc: 'Prahu' + NB + m[1], loc: 'Praze' + NB + m[1] })(/^Praha (\d{1,2})$/.exec(String(x))) });
  const inCity = (x) => (CITY[x] ? 'v' + NB + CITY[x].loc : 've městě ' + x);          // "v Praze", "ve městě Brno"
  const inHood = (x) => { const m = /^(.+), (?:Praha|Prague)$/.exec(x); if (m && CITY[m[1]]) x = m[1];   // "Praha 6, Praha": the district alone
    return CITY[x] ? 'v' + NB + CITY[x].loc : 'v městské části ' + x; };                         // "v Praze 6", "v městské části Libuš"
  const ofCity = (x) => (CITY[x] ? CITY[x].gen : 'města ' + x);                         // "mapa Prahy", "mapa města Brno"
  const accCity = (x) => (CITY[x] ? CITY[x].acc : 'město ' + x);                        // "pokrývá Prahu"
  const placeTail = (x) => (CITY[x] ? ' v' + NB + CITY[x].loc : ': ' + x);             // "Pravidla parkování v Praze", "…: Vinohrady"
  const streetsTail = (x, a, b) => placeTail(x) + (CITY[x] ? ': ' : ', ') + `ulice ${a}–${b}`;   // "…v Praze 6: ulice A–K", "…: Vinohrady, ulice A–K"
  // where the data comes from, in a sentence ("the City's open data", "Prague's open data", or the city's own words)
  // where a car stands, its street as written: "v ulici Vodičkova"; a square or an embankment takes "na", its first word declined
  // where it is an adjective ("na Václavském náměstí", "na Karlově náměstí", "na náměstí Míru", "na Palackého náměstí")
  const onStreet = (s) => {
    const m = /^(\p{Lu}\p{Ll}+?)(é|í|ovo|ino) (náměstí|nábřeží)$/u.exec(s);
    if (m) return `na ${m[1]}${{ é: 'ém', í: 'ím', ovo: 'ově', ino: 'ině' }[m[2]]} ${m[3]}`;
    return /^[nN](?:áměstí|ábřeží) |^\p{Lu}\p{Ll}+(?:ého|ých) (?:náměstí|nábřeží)$/u.test(s) ? 'na ' + s : 'v ulici ' + s;
  };
  const srcWords = (x) => (x === 'the City\'s open data' ? 'otevřená data města'
    : /^the City of (.+)'s open data$/.test(x) ? 'otevřená data ' + ((c) => (CITY[c] ? 'hlavního města ' + CITY[c].gen : 'města ' + c))(x.replace(/^the City of (.+)'s open data$/, '$1'))
    : /^(.+)'s open data$/.test(x) ? 'otevřená data ' + ofCity(x.replace(/'s open data$/, '')) : x);

  // The night after `d` ("Tue" → "st") and the date after month/day (the English writes it month first), in the year it falls:
  // this year, or the next when that date is over two months past (the page shows dates up to about a year ahead).
  const nextDow = (d) => DOWS_EN[(DOWS_EN.indexOf(d) + 1) % 7];
  // "z út", "ze st": "ze" where the whole word starts with a cluster (ze středy, ze čtvrtka, ze soboty)
  const fromDay = (d) => (d === 'Wed' || d === 'Thu' || d === 'Sat' ? 'ze' : 'z') + NB + DOW[d];
  const nightOf = (d) => `${fromDay(d)} na${NB}${DOW[nextDow(d)]}`;
  const night = (d) => 'noc ' + nightOf(d);              // standing alone, "noc z út na st"
  const inNight = (d) => 'v' + NB + 'noci ' + nightOf(d);  // "v noci z út na st"
  function nextDate(mo, da) {
    const now = api.now(), y = now.getFullYear(), today = Date.UTC(y, now.getMonth(), now.getDate());
    let t = Date.UTC(y, mo - 1, da);
    if (t < today - 60 * 864e5) t = Date.UTC(y + 1, mo - 1, da);
    const n = new Date(t + 864e5);
    return dm(n.getUTCDate(), n.getUTCMonth() + 1);
  }

  const EXACT = {
    // menu
    'Sweep alerts': 'Upozornění', 'None on yet': 'Zatím žádná', 'How CURB works': 'Jak CURB funguje',
    'Curb colors, sweeping & alerts': 'Barvy, pravidla a upozornění', 'Neighborhoods': 'Městské části',
    'About CURB': 'O aplikaci CURB', 'What it does & data sources': 'Co umí a odkud má data', 'Share': 'Sdílet',
    'Support CURB': 'Podpořte CURB', 'Keep it free & ad-free': 'Ať zůstane zdarma a bez reklam', 'Cities': 'Města',
    'CURB in more cities, or ask for yours': 'CURB v dalších městech, nebo požádejte o to své', 'Other cities': 'Další města',
    'Rules & holidays': 'Pravidla a svátky', 'Street sweeping maps for': 'Mapy parkování pro',
    'Feedback': 'Zpětná vazba', 'Rate': 'Ohodnotit', 'Open source': 'Otevřený kód', 'Privacy': 'Soukromí',
    'Get the iOS app': 'Stáhnout aplikaci pro iOS', 'CURB on the App Store': 'CURB v App Storu',
    'Android beta': 'Beta pro Android', 'Join on Google Play': 'Zapojte se přes Google Play', 'Android beta: join on Google Play': 'Beta pro Android: zapojte se přes Google Play',
    // top bar, chips, legend, layers
    'All': 'Vše', 'Layers': 'Vrstvy', 'Map details': 'Podrobnosti mapy', 'Permit zones': 'Zóny s oprávněním', 'Loading zones': 'Místa pro zásobování',
    'Meters': 'Parkovací automaty', 'Beta': 'Beta', 'Truck routes': 'Trasy čisticích vozů', 'Permit areas': 'Oblasti s oprávněním', 'Truck route': 'Trasa čisticího vozu',
    'Clear': 'Volno', 'Soon': 'Brzy', 'Now': 'Nyní', 'Fine': 'Pokuta', 'Soon · within 24h': 'Brzy · do 24 hodin', 'Now · under 3h': 'Nyní · do 3 hodin',
    '· within 24h': '· do 24 hodin', '· under 3h': '· do 3 hodin',
    'Find your spot': 'Najděte své místo', 'Tap locate, search a street, or tap the map where you parked.': 'Klepněte na tlačítko polohy, vyhledejte ulici nebo klepněte do mapy tam, kde stojí vaše auto.',
    'New here? What CURB does →': 'Jste tu poprvé? Co CURB umí →',
    // welcome card
    'A preview': 'Náhled', 'a preview': 'náhled', ', built on the City\'s open data.': ', vytvořený z otevřených dat města.', 'clear': 'volno',
    'sweeps soon': 'brzy čištění', 'no parking soon': 'brzy zákaz stání', 'move it now': 'přeparkujte hned', 'Show me the map': 'Zobrazit mapu', 'How it works →': 'Jak to funguje →',
    'CURB also maps other cities.': 'CURB má mapy i dalších měst.', 'See them all →': 'Zobrazit všechna →',
    'Street cleaning by neighborhood': 'Pravidla podle městských částí', 'Free, no account. Built on': 'Zdarma, bez účtu. Zdroj dat:', 'Free, no account.': 'Zdarma, bez účtu.',
    // a calendar event's words (CURB_CS.text: scripts/cities/city-page.mjs)
    'Street sweeping starts now. Move your car.': 'Čištění právě začíná. Přeparkujte auto.', 'Street sweeping starts. Move your car.': 'Čištění začíná. Přeparkujte auto.',
    'Block:': 'Úsek:', 'Move your car in 30 min': 'Přeparkujte auto do 30 minut',
    '. The posted sign always wins.': '. Rozhoduje vždy značení na místě.',
    'CURB didn\'t load': 'CURB se nenačetl', 'Part of the map didn\'t download. Check your connection and try again.': 'Část mapy se nestáhla. Zkontrolujte připojení a zkuste to znovu.',
    'Try again': 'Zkusit znovu',
    // iPhone: Home Screen ("Tap the" <b>Share</b> "button" [icon] "in Safari's toolbar": the button's word comes first in Czech)
    'Get sweep alerts': 'Zapněte si upozornění', 'Get the free iPhone app': 'Stáhnout aplikaci pro iPhone zdarma',
    'Add this map to your Home Screen to get alerts on iPhone:': 'Pro upozornění na iPhonu si přidejte tuto mapu na plochu:',
    'Tap the': 'Klepněte na tlačítko', 'button': '', 'in Safari\'s toolbar': 'v nástrojové liště Safari', 'Choose': 'Zvolte', 'Add to Home Screen': 'Přidat na plochu',
    'Open CURB from its new icon, then tap': 'Otevřete CURB z nové ikony a klepněte na', '🔔 Sweep alerts': '🔔 Upozornění',
    'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.': 'Už ji máte na ploše? Otevřete ji z ikony (ne ze Safari) a zkuste to znovu.',
    'On this device': 'Na tomto zařízení', 'Add CURB to your Home Screen': 'Přidejte si CURB na plochu',
    'Safari on iPhone shows alerts only from a Home Screen web app: tap Share, then Add to Home Screen, and turn alerts on from there.':
      'Safari na iPhonu zobrazuje upozornění jen z webové aplikace na ploše: klepněte na Sdílet, pak na Přidat na plochu a upozornění zapněte odtamtud.',
    // sheet
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the truck.': 'Toto platí pro tuto stranu ulice. 🔔 Upozornění vám dá vědět asi 30 minut předem.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you ~30 min before the no parking starts.': 'Toto platí pro tuto stranu ulice. 🔔 Upozornění vám dá vědět asi 30 minut před začátkem zákazu stání.',
    'That\'s this curb\'s verdict. 🔔 Sweep alerts pings you around 9 PM the evening before it starts.': 'Toto platí pro tuto stranu ulice. 🔔 Upozornění vám dá vědět kolem 21:00 večer předem.',
    'Park until': 'Parkujte do', 'Restricted': 'Zákaz zastavení', 'Sweeping now': 'Probíhá čištění', 'Posted sign': 'Řiďte se značením',
    'Metered': 'Placené stání', 'Calendar': 'Kalendář', 'Google Calendar': 'Kalendář Google', 'Apple / .ics': 'Apple / .ics', 'Calendar file (.ics)': 'Soubor kalendáře (.ics)',
    'Turn off alerts': 'Vypnout upozornění', 'Keep them on': 'Nechat zapnutá', 'Alert style': 'Styl upozornění', 'Customize ▸': 'Upravit ▸', 'Intensity': 'Intenzita',
    'Light': 'Mírná', 'Normal': 'Běžná', 'Intense': 'Intenzivní', 'Voice': 'Tón', 'Cheeky': 'Vtipný', 'Drill': 'Vojenský', 'Deadpan': 'Suchý', 'Send me a test': 'Poslat zkušební upozornění',
    'Just the heads-up 30 min before': 'Jen upozornění 30 minut předem', 'Night before, morning of + 30 min before': 'Večer předem, ráno v den čištění + 30 minut předem',
    'Loud. Urgent. MOVE THE CAR.': 'Hlasitě. Naléhavě. PŘEPARKUJTE.', 'Dry. The receipts do the talking': 'Věcně. Mluví fakta',
    // the sheet's footer: "The posted sign wins. Temporary signs & holidays override."
    'The': '', 'posted sign': 'Značení na místě', 'wins. Temporary signs & holidays override.': 'má vždy přednost, stejně jako dočasné značky a svátky.',
    'Data notes ▸': 'Poznámky k datům ▸', 'Doesn\'t match the posted sign?': 'Neodpovídá značení na místě?', 'Report a fix →': 'Nahlásit chybu →',
    'Other side': 'Druhá strana', 'STREET CLEANING': 'ČIŠTĚNÍ KOMUNIKACE', 'see posted sign': 'viz značení', 'Odd side': 'Lichá strana', 'Even side': 'Sudá strana',
    'Left side': 'Levá strana', 'Right side': 'Pravá strana',
    'Sweep alerts are on': 'Upozornění jsou zapnutá', '✓ Alerts on': '✓ Upozornění zapnutá', 'Curbside': 'Strana ulice', 'This block': 'Tento úsek', 'Another block': 'Jiný úsek',
    // the card's facts (label over value), its schedule heading and its share button; the bottom bar's day button
    'Sweeps': 'Čištění', 'In': 'Za', 'When': 'Kdy', 'Ends in': 'Končí za', 'Other sides': 'Další strany', 'Schedule': 'Harmonogram',
    // off season: "No sweeping until" over "April"; a season the City swept past its dates: "Sweeping extended to" over "Dec 17"
    'No sweeping until': 'Bez čištění do', 'Sweeping extended to': 'Čištění prodlouženo do', 'watch for posted signs': 'sledujte dopravní značení', 'To': 'Do',
    'Share this block': 'Sdílet tento úsek', 'Any day': 'Všechny dny', 'Click for details & alerts': 'Kliknutím zobrazíte podrobnosti a upozornění',
    // a holiday's card and a listed date's badge
    // (the badge is 58px wide: two short lines, as the English "NO MORE / DATES")
    'City holiday': 'Svátek', 'No street sweeping': 'Čištění se nekoná', 'No parking rule off': 'Zákaz stání neplatí', 'NO MORE DATES': 'BEZ TERMÍNU',
    'the last date posted': 'poslední vyhlášený termín', 'Holiday schedule': 'Sváteční režim', 'Regular sweeps off': 'Pravidelné čištění se nekoná',
    'HOLIDAYS': 'SVÁTKY', 'on city holidays, when regular sweeps stop': 've svátky, kdy se pravidelně nečistí',
    // alerts panel
    'Your curbs': 'Vaše ulice', 'No alerts on yet.': 'Zatím nemáte zapnutá žádná upozornění.', 'Tap the curb where you parked, then': 'Klepněte na stranu ulice, kde stojí vaše auto, a pak na',
    '. You can have alerts on for up to 5 curbs.': '. Upozornění můžete mít zapnutá až pro 5 stran ulic.', 'Night before + 30 min before': 'Večer předem + 30 minut předem',
    'Warm, funny, on your side': 'Vlídně, vtipně, na vaší straně', 'Not getting alerts? ▸': 'Nechodí vám upozornění? ▸',
    'Allow notifications for curb.guide in this browser\'s site settings.': 'Povolte oznámení pro curb.guide v nastavení webu v tomto prohlížeči.',
    'A Focus or Do Not Disturb mode holds alerts back.': 'Upozornění může zadržet režim Soustředění nebo Nerušit.',
    'Send yourself a test above. It should arrive within a few seconds.': 'Pošlete si nahoře zkušební upozornění. Mělo by přijít během několika sekund.',
    'Show on map': 'Zobrazit na mapě', 'Turn off': 'Vypnout', 'Turn off all': 'Vypnout vše', 'No sweep coming up here.': 'Tady se zatím žádné čištění nechystá.',
    'Loading the schedule…': 'Načítám harmonogram…', 'Checking notifications…': 'Kontroluji oznámení…',
    'This browser can\'t show alerts. Use Calendar on a curb instead.': 'Tento prohlížeč neumí zobrazit upozornění. Použijte raději Kalendář u strany ulice.',
    'Alerts are off in this browser. Turn them on again from a curb.': 'Upozornění jsou v tomto prohlížeči vypnutá. Znovu je zapnete u strany ulice.',
    'Notifications are on for CURB': 'Oznámení pro CURB jsou zapnutá', 'Notifications are on in this browser': 'Oznámení jsou v tomto prohlížeči zapnutá',
    'Couldn\'t check notifications right now. Your alerts are saved.': 'Oznámení teď nejde zkontrolovat. Vaše upozornění jsou uložená.',
    'Notifications are off for CURB': 'Oznámení pro CURB jsou vypnutá', 'No alert can reach this iPhone. Turn them on in': 'Do tohoto iPhonu žádné upozornění nepřijde. Zapněte je v',
    'Settings → Notifications → CURB': 'Nastavení → Oznámení → CURB', 'Open Settings': 'Otevřít Nastavení',
    // "I moved my car" (a push's button, then the page's banner)
    'I moved my car': 'Auto je přeparkované', 'Moved your car?': 'Je auto přeparkované?', 'Saving…': 'Ukládám…', 'Undoing…': 'Vracím…', 'Undo': 'Zpět',
    'Parking spot cleared. CURB will alert you where you park next.': 'Místo parkování je smazané. CURB vás upozorní tam, kde zaparkujete příště.',
    'That sweep is over. Alerts stay on for the next one.': 'Toto čištění už skončilo. Upozornění zůstávají zapnutá na další.',
    'Alerts aren\'t on for this curb anymore.': 'Upozornění pro tuto stranu ulice už nejsou zapnutá.',
    'Couldn\'t reach CURB. Try again.': 'CURB není dostupný. Zkuste to znovu.', 'Turn notifications on for CURB in Settings, then try again.': 'Zapněte oznámení pro CURB v Nastavení a zkuste to znovu.',
    // the parking timer (lib/curb-timer.js, index.html timerHtml) and its row in the alerts panel
    'Parking timer': 'Časovač parkování', 'Start one ▸': 'Spustit ▸', 'Start a timer': 'Spustit časovač', 'Timer': 'Časovač',
    'We\'ll ping you about 10 minutes before it\u00a0ends': 'Upozorníme vás asi 10 minut před\u00a0koncem',
    'We\'ll ping you about 10 minutes before it\u00a0ends.': 'Upozorníme vás asi 10 minut před\u00a0koncem.',
    'Pings you about 10 minutes before it\u00a0ends': 'Upozorní vás asi 10 minut před\u00a0koncem',
    'Paid until': 'Zaplaceno do', 'Start': 'Spustit', 'Stop': 'Zastavit', '+30 min': '+30 min', 'Timer stopped.': 'Časovač je zastavený.',
    'Couldn\'t save the timer, try again.': 'Časovač se nepodařilo uložit, zkuste to znovu.', 'Couldn\'t stop the timer, try again.': 'Časovač se nepodařilo zastavit, zkuste to znovu.',
    'Pick the time your meter runs out.': 'Zvolte čas, kdy vám vyprší zaplacené parkování.', 'Allow notifications to get the timer\'s ping.': 'Povolte oznámení, aby vás časovač mohl upozornit.',
    'Allow notifications for CURB in Settings to get the timer\'s ping.': 'Povolte oznámení pro CURB v Nastavení, aby vás časovač mohl upozornit.',
    'All alerts off.': 'Všechna upozornění jsou vypnutá.', 'All alerts and your timer are off.': 'Všechna upozornění i časovač jsou vypnuté.',
    // map and labels
    '© OpenStreetMap contributors, © Protomaps': '© přispěvatelé OpenStreetMap, © Protomaps',
    // toasts
    'Alert style saved': 'Styl upozornění je uložený', 'Back online. Refreshing.': 'Jste zpět online. Obnovuji.', 'Found you.': 'Poloha nalezena.',
    'Link copied.': 'Odkaz je zkopírovaný.', 'Link copied. Text it to a friend.': 'Odkaz je zkopírovaný. Pošlete ho dál.', 'Link copied. Text it to whoever asked.': 'Odkaz je zkopírovaný. Pošlete ho tomu, kdo se ptal.',
    'Link copied. Send it to whoever needs the car.': 'Odkaz je zkopírovaný. Pošlete ho tomu, kdo bude auto potřebovat.', 'Share where I parked': 'Sdílet, kde stojí auto',
    'Your car': 'Vaše auto', 'The car': 'Auto', 'now': 'nyní',
    // the Sweep alerts panel's line for a sweep with no ping left, or one the car was moved for (index.html pingLine)
    'No more pings before this sweep': 'Před tímto čištěním už žádné upozornění nepřijde',
    'You moved your car: no more pings this sweep': 'Auto je přeparkované: k tomuto čištění už žádné upozornění nepřijde',
    'Bold red car': 'Výrazně červené auto', 'Pickup': 'Pick-up', 'Van': 'Dodávka', 'Taxi': 'Taxi', 'Convertible': 'Kabriolet',
    'Sports car': 'Sportovní auto', 'Surf wagon': 'Kombi s prknem',
    'Search failed. Try again.': 'Hledání se nezdařilo. Zkuste to znovu.', 'No upcoming sweep on this side to alert on.': 'Na této straně se nechystá žádné čištění, na které by šlo upozornit.',
    'Could not send a test. Try again.': 'Zkušební upozornění se nepodařilo odeslat. Zkuste to znovu.', 'Could not send a test.': 'Zkušební upozornění se nepodařilo odeslat.',
    'Allow notifications to get move-your-car alerts.': 'Povolte oznámení, aby vám chodila upozornění na přeparkování.', 'Allow notifications to feel a test.': 'Povolte oznámení, aby vám mohlo přijít zkušební upozornění.',
    'Notifications are blocked. Re-enable them in your browser settings, then retry.': 'Oznámení jsou zablokovaná. Povolte je znovu v nastavení prohlížeče a zkuste to ještě jednou.',
    'Notifications are blocked. Re-enable them to test.': 'Oznámení jsou zablokovaná. Pro zkoušku je znovu povolte.',
    'Notifications are blocked': 'Oznámení jsou zablokovaná',
    'This browser does not support push alerts. Use Calendar instead.': 'Tento prohlížeč nepodporuje push oznámení. Použijte raději Kalendář.',
    'Test sent. Check your notifications. 🔔': 'Zkušební upozornění je odeslané. Podívejte se do oznámení. 🔔', 'Sending a test. Check your lock screen. 🔔': 'Posílám zkušební upozornění. Podívejte se na zamčenou obrazovku. 🔔',
    'Reminder downloaded. Open it to add to your calendar.': 'Připomínka je stažená. Otevřete ji a přidejte si ji do kalendáře.',
    'All matching curb colors are hidden. Re-show them in the legend (bottom left).': 'Všechny odpovídající barvy jsou skryté. Znovu je zobrazíte v legendě (vlevo dole).',
    'Couldn\'t load the curbs. Pan and try again.': 'Ulice se nepodařilo načíst. Posuňte mapu a zkuste to znovu.',
    'CURB isn\'t in your city yet.': 'CURB ve vašem městě zatím není.', 'Request it, and we\'ll look at building it': 'Pošlete nám žádost a zvážíme, jestli ho přidáme',
    'Alerts are off on this device. Tap Sweep alerts on a curb to turn them back on.': 'Upozornění jsou na tomto zařízení vypnutá. Znovu je zapnete klepnutím na Upozornění u strany ulice.',
    'Alerts are off on this device. Tap Sweep alerts to turn them back on.': 'Upozornění jsou na tomto zařízení vypnutá. Znovu je zapnete klepnutím na Upozornění.',
    'No swept curb within 80 m. Tap your block on the map.': 'Do 80 m tu není žádná ulice s pravidly. Klepněte na svůj úsek v mapě.',
    // a location, notifications or a save that failed, and the Sweep alerts panel's switches
    'Allow notifications for CURB in Settings to get sweep alerts.': 'Povolte oznámení pro CURB v Nastavení, aby vám chodila upozornění.',
    'Allow notifications for curb.guide in this browser\'s site settings to get alerts.': 'Povolte oznámení pro curb.guide v nastavení webu v tomto prohlížeči, aby vám chodila upozornění.',
    'Notifications are on': 'Oznámení jsou zapnutá', 'Off in iPhone Settings': 'Vypnuto v Nastavení iPhonu',
    'Blocked in this browser': 'Zablokováno v tomto prohlížeči', 'Turn off all alerts': 'Vypnout všechna upozornění', 'Turning off…': 'Vypínám…',
    'Notifications are blocked. Allow them for curb.guide in your browser settings, then try again.': 'Oznámení jsou zablokovaná. Povolte je pro curb.guide v nastavení prohlížeče a zkuste to znovu.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB first.': 'Oznámení pro CURB jsou vypnutá. Nejdřív je zapněte v Nastavení → Oznámení → CURB.',
    'Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.': 'Oznámení pro CURB jsou vypnutá. Zapněte je v Nastavení → Oznámení → CURB a vyzkoušejte to znovu.',
    'Turn notifications back on for CURB in Settings, then turn alerts off here.': 'Znovu zapněte oznámení pro CURB v Nastavení a pak tady upozornění vypněte.',
    'Update the app from the App Store to test on iPhone. Your alerts still work.': 'Pro zkoušku na iPhonu aktualizujte aplikaci z App Storu. Upozornění fungují dál.',
    'Couldn\'t reach Apple\'s push service. Check your connection, then test again.': 'Služba push od Applu neodpovídá. Zkontrolujte připojení a vyzkoušejte to znovu.',
    'This browser can\'t show alerts, so it can\'t ping you when time\'s almost up.': 'Tento prohlížeč neumí zobrazit upozornění, takže vás před koncem nemůže upozornit.',
    'Saved. Each curb\'s alerts switch to it when you next open that curb.': 'Uloženo. Upozornění každé strany ulice se přepnou, až ji příště otevřete.',
    'Couldn\'t save, try again.': 'Uložení se nezdařilo, zkuste to znovu.',
    'Couldn\'t save your alert style, try again.': 'Styl upozornění se nepodařilo uložit, zkuste to znovu.',
    'Couldn\'t turn alerts off, try again.': 'Upozornění se nepodařilo vypnout, zkuste to znovu.',
    'Couldn\'t clear the spot, try again.': 'Místo se nepodařilo smazat, zkuste to znovu.',
    'Couldn\'t load the schedule. Its alerts still work.': 'Harmonogram se nepodařilo načíst. Upozornění fungují dál.',
    'Couldn\'t load this block\'s rules. Tap it, or pan and try again.': 'Pravidla tohoto úseku se nepodařilo načíst. Klepněte na něj, nebo posuňte mapu a zkuste to znovu.',
    'Can\'t find your location right now. Try again, or tap where you parked.': 'Vaši polohu teď nelze zjistit. Zkuste to znovu, nebo klepněte tam, kde stojí vaše auto.',
    'Couldn\'t get a fix in time. Try again, or tap where you parked.': 'Polohu se nepodařilo včas zjistit. Zkuste to znovu, nebo klepněte tam, kde stojí vaše auto.',
    'This browser can\'t share your location. Search a street, or tap where you parked.': 'Tento prohlížeč nemůže sdílet vaši polohu. Vyhledejte ulici, nebo klepněte tam, kde stojí vaše auto.',
    'Location is blocked for this site. Allow it in your browser\'s site settings, or tap where you parked.': 'Poloha je pro tento web zablokovaná. Povolte ji v nastavení webu v prohlížeči, nebo klepněte tam, kde stojí vaše auto.',
    'Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.': 'Poloha je zablokovaná. Povolte Weby Safari v Nastavení › Soukromí a zabezpečení › Polohové služby, nebo klepněte tam, kde stojí vaše auto.',
    'Location is off for CURB. Turn it on in Settings › Apps › CURB › Permissions, or tap where you parked.': 'Poloha je pro CURB vypnutá. Zapněte ji v Nastavení › Aplikace › CURB › Oprávnění, nebo klepněte tam, kde stojí vaše auto.',
    'Location is off for CURB. Turn it on in Settings › CURB › Location, or tap where you parked.': 'Poloha je pro CURB vypnutá. Zapněte ji v Nastavení › CURB › Poloha, nebo klepněte tam, kde stojí vaše auto.',
    'Precise Location is off for CURB, so this is approximate': 'Přesná poloha je pro CURB vypnutá, takže je jen přibližná',
    'CURB isn\'t in your area yet.': 'CURB ve vaší oblasti zatím není.', 'See the cities, or request yours': 'Prohlédněte si města, nebo požádejte o to své',
    'Copy this link:': 'Zkopírujte tento odkaz:',
    'Your location is approximate': 'Vaše poloha je přibližná', 'Zoom in on your block to see its rules.': 'Přibližte mapu ke svému úseku a uvidíte jeho pravidla.',
    'You\'re offline. Showing cached data; sweep times may be stale.': 'Jste offline. Zobrazují se uložená data, časy čištění nemusí být aktuální.',
    'On this iPhone': 'Na tomto iPhonu',
    'This browser can\'t do push. Use the Calendar button instead.': 'Tento prohlížeč neumí push oznámení. Použijte raději tlačítko Kalendář.', 'Download file again?': 'Stáhnout soubor znovu?',
    // ---- a city of kinds of curb (index.html KIND, paidCard, isBanRow): paid, free, never, no stopping, no parking hours ----
    'No parking': 'Zákaz stání', 'No parking now': 'Nyní zákaz stání', 'OK to park': 'Parkování povoleno', 'NO PARKING': 'ZÁKAZ STÁNÍ',
    'Tonight': 'Dnes v noci', 'Right now': 'Právě teď', 'No parking tonight': 'Dnes v noci zákaz stání', 'OK tonight': 'Dnes v noci povoleno', 'Not in effect tonight': 'Dnes v noci neplatí',
    'Paid parking': 'Placené stání', 'Paid': 'Placené', 'PAID': 'PLACENÉ', 'Mon to Sat': 'Po–so', 'Mon to Fri': 'Po–pá', 'Daily': 'Denně',
    'Saturday': 'Sobota', 'Sunday': 'Neděle', 'Monday': 'Pondělí', 'Tuesday': 'Úterý', 'Wednesday': 'Středa', 'Thursday': 'Čtvrtek', 'Friday': 'Pátek',
    'Free until': 'Zdarma do', 'Free all day': 'Zdarma celý den', 'Free parking': 'Parkování zdarma', 'Parking': 'Parkování', 'Any time': 'Kdykoli', 'All day': 'Celý den',
    'all day': 'celý den',
    'No parking, any time': 'Trvalý zákaz stání', 'No parking or stopping': 'Zákaz zastavení', 'No parking or stopping, any time': 'Trvalý zákaz zastavení',
    'No stopping': 'Zákaz zastavení', 'Never': 'Nikdy', 'Free': 'Zdarma', 'FREE': 'ZDARMA', 'NO STOPPING': 'ZÁKAZ ZASTAVENÍ', '24 H': '0–24',
    // permit holders' hours (rule flag 256): the blue zones' residents, "parkovací oprávnění"
    'Permit holders only': 'Jen s parkovacím oprávněním', 'Permit holders only, any time': 'Vždy jen s parkovacím oprávněním', 'Permit only': 'Oprávnění',
    'permit holders only': 'jen s parkovacím oprávněním', 'PERMIT HOLDERS': 'OPRÁVNĚNÍ',
    'Loading zone': 'Zásobování', 'Loading zone now': 'Nyní zásobování', 'Loading zone, any time': 'Vždy zásobování',
    // a side paid, then for permit holders only or no parking outside its paid hours (city-page.mjs's mixed view): the kicker over "po 9:00"
    'Permit holders only until': 'Jen s parkovacím oprávněním do', 'No parking until': 'Zákaz stání do', 'Loading zone until': 'Zásobování do',
    'Permit holders only now': 'Nyní jen s parkovacím oprávněním',
    // a time limited side (rule flag 512, city.json limit.name "Time limit")
    'Time limit': 'Omezená doba stání', 'TIME LIMIT': 'OMEZENÁ DOBA', 'Time limit, with a parking disc': 'Omezená doba stání, s parkovacím kotoučem', 'Parking disc': 'Parkovací kotouč',
    // the year's holidays (city.json, in English)
    ...HOLIDAY,
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs, site.js's nav and footer) ----
    'Map': 'Mapa', 'About': 'O aplikaci', 'More': 'Další', 'Holidays': 'Svátky', 'Support': 'Podpořit', 'Press kit': 'Pro média', 'Changelog': 'Novinky',
    'Explore': 'Procházet', 'Open': 'Otevřít', 'Report a bug': 'Nahlásit chybu', 'Source on GitHub': 'Kód na GitHubu', 'Instagram': 'Instagram',
    'Open the map': 'Otevřít mapu', 'Open the map →': 'Otevřít mapu →', 'The rules': 'Pravidla', 'Every street': 'Všechny ulice', 'Menu': 'Menu',
    'blocks on the map': 'úseků na mapě', 'curb sides on the map': 'stran ulic na mapě', 'curb sides with a rule': 'stran ulic s pravidlem',
    'a ticket, sometimes a tow': 'pokuta, někdy odtah', 'a ticket': 'pokuta', 'a ticket, and a tow': 'pokuta a odtah', 'a ticket, no tow': 'pokuta, bez odtahu',
    'amount not published': 'výše nezveřejněna', 'A ticket': 'Pokuta',
    'when the map\'s data was built': 'kdy vznikla data mapy', 'The rules, in plain words.': 'Pravidla v kostce.',
    'Is there street cleaning today?': 'Probíhá dnes čištění?', 'When does it apply?': 'Kdy platí?', 'Is there street cleaning on holidays?': 'Probíhá čištění i ve svátky?',
    'Is a blank street free?': 'Je parkování v ulici bez barvy zdarma?', 'Is parking free on holidays?': 'Je parkování ve svátky zdarma?',
    'What does a ticket cost?': 'Kolik stojí pokuta?', 'Can CURB remind me?': 'Může mě CURB upozornit?', 'Is CURB free?': 'Je CURB zdarma?',
    'Find your street.': 'Najděte svou ulici.', 'Street by street': 'Ulice po ulici', 'Holiday': 'Svátek', 'Date': 'Datum',
    'The receipts': 'Zdroje', 'Where the data comes from': 'Odkud jsou data', 'The posted sign always wins': 'Vždy platí značení na místě',
    'Every city': 'Všechna města', 'Open the source\u00a0↗': 'Otevřít zdroj\u00a0↗', 'Maps © OpenStreetMap contributors, © Protomaps.': 'Mapy © přispěvatelé OpenStreetMap, © Protomaps.',
    'Breadcrumb': 'Navigace', 'Pages': 'Stránky', 'next': 'další', 'License:': 'Licence:',
    'curb sides': 'stran ulic', 'blocks with a rule': 'úseků s pravidlem', 'streets': 'ulic',
    'Official publication': 'Oficiální zveřejnění', 'City page': 'Stránka města', 'Official page': 'Oficiální stránka', 'Operator page': 'Stránka provozovatele',
    'The City\'s holidays\u00a0↓': 'Svátky\u00a0↓', 'The City\'s page\u00a0↗': 'Stránka města\u00a0↗', 'The City\'s holidays.': 'Svátky.',
    'Yes. Free, with no account and no ads, and open source on': 'Ano. Zdarma, bez účtu a bez reklam, s otevřeným kódem na',
    'other streets': 'další ulice', 'Other streets': 'Další ulice', 'From the City\'s list:': 'Ze seznamu města:',
    ': temporary signs and holidays override everything here.': ': dočasné značky a svátky mají přednost přede vším, co je tu uvedeno.', ': temporary signs override everything here.': ': dočasné značky mají přednost přede vším, co je tu uvedeno.',
    'The City\'s own page on it:': 'Vlastní stránka města:', 'Every neighborhood': 'Všechny městské části', 'Every source': 'Všechny zdroje',
    'The posted sign always wins.': 'Vždy platí značení na místě.', 'Cross streets not named': 'Bez názvů příčných ulic', 'Both sides': 'Obě strany', 'Both sides:': 'Obě strany:',
    'Every block, every side.': 'Každý úsek, každá strana.', 'Nearby': 'Poblíž',
    'Open a street for its blocks: the cross streets and house numbers, then each side\'s days and hours, as the data gives them.':
      'Otevřete ulici a uvidíte její úseky: příčné ulice a čísla domů, pak dny a hodiny každé strany, jak je uvádějí data.',
    'How it works': 'Jak to funguje', 'Neighborhoods around': 'Městské části v okolí', ', with its holidays and every source.': ', se svátky a všemi zdroji.',
    'At a paid curb, in the hours it posts: tap your curb on the map for them.': 'U placeného stání v hodinách uvedených na značce: hodiny zjistíte klepnutím na svou stranu ulice v mapě.',
    // site.js's nav and footer on a city's readable page
    'Data: every city\'s sources': 'Data: zdroje všech měst', 'Get the app': 'Stáhnout aplikaci', 'iOS app': 'Aplikace pro iOS',
  };
  // every key with a no-break space also reads with a plain one (a page keeps a last word on its line with one: "it&nbsp;ends")
  for (const k of Object.keys(EXACT)) if (k.includes('\u00a0')) EXACT[k.replace(/\u00a0/g, ' ')] = EXACT[k];
  // A label of the card's facts, a narrow column (73px of a phone's four): the short word ("DRUHÁ STRANA" ran 17px past its column)
  const FACT = { 'No parking': 'Zákaz', 'Other side': 'Naproti', 'Other sides': 'Ostatní' };
  // attributes (placeholder, aria-label, title, data-tip)
  const ATTR = {
    'Map': 'Mapa', 'Zoom in': 'Přiblížit', 'Zoom out': 'Oddálit',
    'About CURB: what the colors mean': 'O aplikaci CURB: co znamenají barvy', 'Search a street…': 'Hledat ulici…',
    'Use my location': 'Použít mou polohu', 'Search suggestions': 'Návrhy hledání', 'Sweep alerts, info and other pages': 'Upozornění, informace a další stránky',
    'Alerts, guide & about': 'Upozornění, návod a informace', 'Info and pages': 'Informace a stránky', 'More actions': 'Další akce', 'Dismiss': 'Zavřít',
    'Filter by sweep day': 'Filtrovat podle dne', 'Show only today\'s sweeping': 'Zobrazit jen dnešní čištění',
    'Map layers': 'Vrstvy mapy', 'Map layers & permit areas': 'Vrstvy mapy', 'Map layers and legend': 'Vrstvy mapy a legenda', 'Close': 'Zavřít',
    'Map legend': 'Legenda mapy', 'Tap to show / hide': 'Klepnutím zobrazíte nebo skryjete', 'Welcome to CURB': 'Vítejte v CURB',
    'Street cleaning by neighborhood': 'Pravidla podle městských částí', 'Parking details for this block': 'Parkování v tomto úseku',
    'Expand details': 'Zobrazit víc', 'Share this block': 'Sdílet tento úsek', 'Center map on this block': 'Vycentrovat mapu na tento úsek',
    'Center on this block': 'Vycentrovat na tento úsek', 'Alert intensity': 'Intenzita upozornění', 'Alert voice': 'Tón upozornění',
    'A JavaScript library for interactive maps': 'Knihovna JavaScriptu pro interaktivní mapy',
    'Metered curb: pay at the meter; it shows the hours & rates': 'Placené stání: zaplaťte u parkovacího automatu, na kterém najdete hodiny i sazby',
    'Show my car': 'Zobrazit moje auto', 'Show the curbs swept on one day': 'Zobrazit ulice čištěné v jeden den', 'Change calendar type': 'Změnit typ kalendáře', 'Timer': 'Časovač',
    'Where this estimate comes from': 'Odkud tento odhad pochází', 'Menu': 'Menu', 'Pages': 'Stránky', 'Breadcrumb': 'Navigace',
    'CURB — open the map': 'CURB: otevřít mapu', 'Explore': 'Procházet', 'More': 'Další', 'Open': 'Otevřít', 'Other cities': 'Další města',
    'Jump to a letter': 'Přejít na písmeno', 'Nearby neighborhoods': 'Městské části poblíž', 'Streets by first letter': 'Ulice podle počátečního písmene',
    'Reasons': 'Důvody', 'Your car': 'Vaše auto',
  };
  // [english, czech] sentences found inside longer text; the page adds the city's words
  const PHRASES = [
    ['Free & open source.', 'Zdarma a s otevřeným kódem.'],
    [' Tap where you parked for the rules.', ' Klepněte tam, kde stojí vaše auto, a uvidíte pravidla.'],
    ['Leave your car where it is.', 'Auto můžete nechat, kde stojí.'],
    ['Regular sweeps are off; this side is swept at its posted holiday hours.', 'Pravidelné čištění se nekoná; tato strana se čistí ve vyhlášených hodinách pro svátky.'],
    ['This side\'s holiday sweep is over.', 'Sváteční čištění této strany už skončilo.'],
    ['No data for these streets. Blank doesn\'t mean free: the posted sign wins.', 'Pro tyto ulice nejsou data. Ulice bez barvy neznamená parkování zdarma: platí značení na místě.'],
    ['No curb on the map within 80 m. Blank doesn\'t mean free: the posted sign wins.', 'Do 80 m není na mapě žádná ulice. Ulice bez barvy neznamená parkování zdarma: platí značení na místě.'],
  ];

  // Money in crowns as English writes it, the sign first ("CZK 40", "CZK 1,500": city.json `fine`, the paid card) → "40 Kč", "1 500 Kč"
  const MONEY = [/\bCZK (\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?\b/g, (_, n, dec) => kc(n, dec)];
  const WHEN = { tonight: 'dnes v noci', now: 'nyní', today: 'dnes', tomorrow: 'zítra', 'tomorrow night': 'zítra v noci' };
  // what a holiday does to a city's paid curbs and no parking hours (city-pages.mjs kindsHolidays), sentence by sentence
  const holWords = (x) => x.replace(/(^| )Paid curbs are free on the (?:City|Council|County)'s holidays\./, '$1Ve svátky je placené stání zdarma.')
    .replace(/(^| )Most paid curbs are free on the (?:City|Council|County)'s holidays\./, '$1Ve svátky je většina placeného stání zdarma.')
    .replace(/(^| )Paid curbs charge on holidays too\./, '$1Placené stání se platí i ve svátky.').replace(/ No parking hours stop on them\./, ' Zákazy stání ve svátky neplatí.')
    .replace(/ No parking hours still apply on them\./, ' Zákazy stání ve svátky platí dál.').replace(/ Some no parking hours still apply on them\./, ' Některé zákazy stání ve svátky platí dál.')
    .replace(/^No parking hours stop on them\./, 'Zákazy stání ve svátky neplatí.').replace(/^No parking hours still apply on them\./, 'Zákazy stání ve svátky platí dál.')
    .replace(/^Some no parking hours still apply on them\./, 'Některé zákazy stání ve svátky platí dál.');
  // a long date, "Thursday, January 1, 2026" → "1. ledna 2026" (inside a sentence that names its own day)
  const dateOnly = (x) => x.replace(new RegExp(`^(?:(?:${DAYS_RE}), )?(${MONTHS_RE})[\\s\\u00a0](\\d{1,2}),[\\s\\u00a0](\\d{4})$`), (_, m, d, y) => `${d}.${NB}${GEN[m]}${NB}${y}`);
  // a block count and a street count: "12 úseků na 5 ulicích"
  const blocksOn = (b, n) => `${num(b)} ${pl(b, 'úsek', 'úseky', 'úseků')} na ${num(n)} ${pl(n, 'ulici', 'ulicích', 'ulicích')}`;
  // the readable pages' "what" of a list: "Every street in Praha", "Parking rules in Vinohrady, Praha", "Street cleaning in Praha"
  const leadWords = (x) => x.replace(/^Every street in (.+)$/, (_, c) => 'Všechny ulice ' + inCity(c))
    .replace(/^Streets in (.+) outside its neighborhood pages$/, (_, c) => `Ulice ${inCity(c)} mimo stránky městských částí`)
    .replace(/^Parking rules in (.+)$/, (_, c) => 'Pravidla parkování ' + inHood(c))
    .replace(/^Street (?:cleaning|sweeping) in (.+)$/, (_, c) => 'Čištění ulic ' + inHood(c));
  // a source's licence as CURB words it ("Law", "City page"; "TSK page" is "stránka TSK")
  const LICENSE = { 'not stated': 'neuvedena', 'Law': 'zákon', 'City page': 'stránka města' };
  // "the 2026 and 2027 holidays"
  const yearsWords =(x) => x.replace(/the (\d{4}) and (\d{4}) holidays/, 'svátky v letech $1 a $2').replace(/the (\d{4}) holidays/, 'svátky v roce $1');

  const RULES = [
    // ---- the readable pages: whole sentences, before any word in them changes ----
    // a long date, "Thursday, January 1, 2026" (no-break spaces between its words): "čtvrtek 1. ledna 2026"
    [new RegExp(`^(${DAYS_RE}), (${MONTHS_RE})[\\s\\u00a0](\\d{1,2}),[\\s\\u00a0](\\d{4})$`), (_, w, m, d, y) => `${DAY_LONG[w]} ${d}.${NB}${GEN[m]}${NB}${y}`],
    // a paid side on the street pages (city-hoods.mjs), paid around the clock: "Paid every day all day, also on holidays"
    [/^Paid every day (?:12 AM to 12 AM|midnight to midnight|all day)(, also on holidays)?$/, (_, h) => 'Placené stání každý den, celý den' + (h ? ', i ve svátky' : '')],
    // ---- the paid card (index.html paidCard): "CZK 20 to CZK 60 an hour · 2 hours max", "Daily, all day", "Mon to Fri, 8AM to 8PM" ----
    [/^CZK (\d+(?:,\d{3})*)(?:\.(\d{2}))? to CZK (\d+(?:,\d{3})*)(?:\.(\d{2}))? an hour\b/, (_, a, b, c, d) => `${num(a)}${b ? ',' + b : ''}–${kc(c, d)} za hodinu`],
    [/^CZK (\d+(?:,\d{3})*)(?:\.(\d{2}))? an hour\b/, (_, a, b) => `${kc(a, b)} za hodinu`],
    // a time limited side's card: "Parking disc · 3 hours max" → "Parkovací kotouč · max. 3 hodiny"
    [/^Parking disc(?= · )/, 'Parkovací kotouč'],
    [/(^| · )(\d+) hours? max$/, (_, p, h) => `${p}max. ${h} ${pl(h, 'hodina', 'hodiny', 'hodin')}`], [/(^| · )(\d+)½ hours max$/, '$1max. $2½ hodiny'], [/(^| · )(\d+) min max$/, '$1max. $2 min'],
    [/^Daily, all day$/, 'Denně, celý den'],
    [new RegExp(`(^|· )(${DOWS}) to (${DOWS})(?=, )`, 'g'), (_, pre, a, b) => pre + (pre ? DOW[a] : cap(DOW[a])) + '–' + DOW[b]],
    [new RegExp(`(^|· )(${DAYS_RE})(?=, )`, 'g'), (_, pre, d) => pre + (pre ? DAY_LONG[d] : cap(DAY_LONG[d]))],
    [/(^|· )Daily(?=, )/g, (_, pre) => pre + (pre ? 'denně' : 'Denně')],
    MONEY,
    // ---- whole sentences the page builds around a value ----
    // the alert toast: "Sweep alert set for Vodičkova, next sweep Wed 12/16. We'll ping you ~30 min before."
    [/^Sweep alert set for (.+?)(?=, next sweep |\. |$)/, 'Upozornění zapnuto: $1'],
    [/^, next sweep /, ', další čištění '], [/, next sweep /, ', další čištění '],
    [/\. Heads-up the night before, plus ~30 min before the truck\.$/, '. Upozorníme vás večer předem a asi 30 minut před začátkem.'],
    [/\. We'll ping you ~30 min before\.$/, '. Upozorníme vás asi 30 minut předem.'],
    [/\. We'll ping you shortly to move it\.$/, '. Brzy vás upozorníme, ať přeparkujete.'],
    [/\. We'll ping you ~9 PM the night before to move it\.$/, '. Večer předem kolem 21:00 vás upozorníme, ať přeparkujete.'],
    [/\. We'll ping you ~9 PM that night to move it\.$/, '. Ten večer kolem 21:00 vás upozorníme, ať přeparkujete.'],
    [/\. We'll ping you ~9 PM tonight to move it\.$/, '. Dnes kolem 21:00 vás upozorníme, ať přeparkujete.'],
    [/\. We'll ping you ~9 PM tomorrow night to move it\.$/, '. Zítra kolem 21:00 vás upozorníme, ať přeparkujete.'],
    [new RegExp(`\\. We'll ping you ~9 PM (${DOWS}) night (\\d{1,2})/(\\d{1,2}) to move it\\.$`), (_, d, mo, da) => `. ${d === 'Wed' || d === 'Thu' ? 'Ve' : 'V'} ${DOW[d]} ${dm(da, mo)} kolem 21:00 vás upozorníme, ať přeparkujete.`],
    [/^Alerts off for /, 'Upozornění vypnuta: '], [/^Could not enable alerts: /, 'Upozornění se nepodařilo zapnout: '],
    [/^No (?:swept )?street matched "(.+)"\.$/, 'Žádná ulice neodpovídá „$1“.'],
    [/^No matching (.+?) street\. Try an address like “(.+)”\.$/, (_, c, a) => `${cap(inCity(c))} taková ulice není. Zkuste zadat adresu, třeba „${a}“.`],
    [new RegExp(`^~([\\d,]+) (.+?) blocks are swept on (${DAYS_RE})s\\. The colored ones are the blocks to move off\\.$`),
      (_, n, c, d) => `Zhruba ${num(n)} ${pl(n, 'úsek', 'úseky', 'úseků')} ${inCity(c)} se čistí ${DAYS_PL[d]}. Barevné jsou ty, ze kterých je třeba přeparkovat.`],
    [/^You're in ([^.]+)\.$/, (_, c) => `Jste ${inCity(c)}.`],
    [/^No (?:street-sweeping schedule|parking rules rule) here\. This (preview|map) covers (.+)\.$/, (_, w, c) => `Tady nejsou žádná pravidla. ${w === 'map' ? 'Tato mapa' : 'Tento náhled'} pokrývá ${accCity(c)}.`],
    [/^You're outside (.+?), and this (preview|map) only covers (.+?)\.(?: Search a street or tap a curb\.)?$/,
      (_, a, w, c) => `Nejste ${inCity(a)} a ${w === 'map' ? 'tato mapa' : 'tento náhled'} pokrývá jen ${accCity(c)}. Vyhledejte ulici, nebo klepněte na stranu ulice.`],
    [/^You're outside (.+?), in (.+)\.$/, (_, a, b) => `Nejste ${inCity(a)}, ale ${inCity(b)}.`], [/^Open the (.+) map$/, (_, c) => `Otevřít mapu ${ofCity(c)}`],
    [/^In ([^.]+)\. Its next sweep shows on that map\.$/, (_, c) => `${cap(inCity(c))}. Další čištění najdete na mapě tohoto města.`],
    [/^You're on (.+?)'s map([.,])/, (_, c, p) => `Jste na mapě ${ofCity(c)}${p}`],
    [/^Street (?:cleaning|sweeping) by (.+) neighborhood$/, (_, c) => `Čištění ulic ${inCity(c)} podle městských částí`], [/^Parking rules by (.+) neighborhood$/, (_, c) => `Pravidla parkování ${inCity(c)} podle městských částí`],
    [/^(\d+) neighborhoods$/, (_, n) => `${n} ${pl(n, 'městská část', 'městské části', 'městských částí')}`], [/^(.+) neighborhoods$/, (_, c) => `Městské části ${ofCity(c)}`], [/, Czech Republic$/, ', Česko'],
    [/^(.+?)'s rules & data sources$/, (_, c) => `Pravidla ${inCity(c)} a zdroje dat`],
    [/^How parking works in (.+)$/, (_, c) => `Jak funguje parkování ${inCity(c)}`], [/^How street (?:cleaning|sweeping) works in (.+)$/, (_, c) => `Jak funguje čištění ulic ${inCity(c)}`],
    [/^(.+?) street (?:cleaning|sweeping) map: sweeping schedules by block \(a CURB preview\)$/, '$1: harmonogram čištění po úsecích (náhled CURB)'],
    [/^(.+?) street (?:cleaning|sweeping) map: the next sweep on every block, with alerts$/, '$1: další čištění v každém úseku, s upozorněními'],
    [/^(.+?) parking rules map: (.+?) by block \(a CURB preview\)$/, '$1: pravidla parkování po úsecích (náhled CURB)'],
    // a public city's heading: "Praha parking rules map: <its tagline, Czech by now> on every block, with alerts"
    [/^(.+?) parking rules map: (.+) on every block, with alerts$/, (_, c, x) => `Mapa parkování ${inCity(c)}: ${/[ěščřžýáíéůúňťď]/i.test(x) ? x : 'pravidla v každém úseku'}, s upozorněními`],
    [/^(.+?) parking map$/, (_, c) => `Mapa parkování ${inCity(c)}`],
    [/^(\d+) cities, or ask for yours$/, (_, n) => `${n} ${pl(n, 'město', 'města', 'měst')}, nebo požádejte o to své`], [/^(\d+) cities$/, (_, n) => `${n} ${pl(n, 'město', 'města', 'měst')}`],
    [/^\+(\d+) more, see all →$/, (_, n) => `+${n} ${pl(n, 'další', 'další', 'dalších')}, zobrazit vše →`], [/^see all →$/, 'zobrazit vše →'], [/^(.+), street by street →$/, '$1, ulice po ulici →'],
    // the footers: the readable pages' (site.js) whole, then the menu's, "Free & open source. Built on <the City's open data>. The
    // posted sign is always the final word.", its "Built on" read alone
    [/^The posted street sign is always the source of truth: temporary signs (?:&|and) holidays override everything here\. Free (?:&|and) open source \(MIT\), no accounts, no ads, no cookies\. Built on public data from (.+)\.$/,
      'Vždy platí dopravní značení na místě: dočasné značky a svátky mají přednost přede vším, co je tu uvedeno. Zdarma a s otevřeným kódem (MIT), bez účtů, bez reklam, bez cookies. Zdroj dat: $1.'],
    // (the page's phrases have read "Free & open source." by now; a public city's page passes its "Built on …" sentence too):
    // "Zdroj dat: …", as the welcome card says it, never a calque of "built on"
    [/\bBuilt on the City's open data\.(?= |$)/, 'Zdroj dat: otevřená data města.'], [/\bBuilt on (.+?) open data\.(?= |$)/, (_, x) => `Zdroj dat: otevřená data ${ofCity(x.replace(/'s$/, ''))}.`],
    [/\bBuilt on (.+?)\.(?= |$)/, 'Zdroj dat: $1.'],
    [/^Free & open source\. (?!Built on)/, 'Zdarma a s otevřeným kódem. '],
    [/^(.+?)\. The posted sign is always the final word\.$/, '$1. Poslední slovo má vždy značení na místě.'],
    [/ The posted sign is always the final word\.$/, ' Poslední slovo má vždy značení na místě.'],
    // ---- the readable pages (/<id>/about, /<id>/n: scripts/cities/city-pages.mjs, city-hoods.mjs) ----
    // the about page's answer for today (its script): "Today, Tuesday, December 15, is not a holiday: street cleaning runs on the
    // posted schedule. Tap your curb on the map for your side.", "Today is Christmas Day: no street cleaning."
    [new RegExp(`^Today, (${DAYS_RE}), (${MONTHS_RE}) (\\d{1,2}), is not a holiday: street (?:cleaning|sweeping) runs on the posted schedule\\. Tap your curb on the map for your side\\.$`),
      (_, d, m, n) => `Dnes, ${DAY_LONG[d]} ${n}.${NB}${GEN[m]}, není svátek: čištění probíhá podle vyhlášeného harmonogramu. Svou stranu najdete klepnutím na ulici v mapě.`],
    [/^Today is (.+), and street (?:cleaning|sweeping) runs on holidays too\.$/, (_, h) => `Dnes je ${hol(h)} a čištění probíhá i ve svátky.`],
    [/^Today is (.+): no street (?:cleaning|sweeping)\.$/, (_, h) => `Dnes je ${hol(h)}: čištění se nekoná.`],
    [/^Today is (.+): most street (?:cleaning|sweeping) stops, some overnight rules still run\.$/, (_, h) => `Dnes je ${hol(h)}: čištění se většinou nekoná, některá noční pravidla ale platí dál.`],
    [new RegExp(`^Today, (${DAYS_RE}), (${MONTHS_RE}) (\\d{1,2}): no street (?:cleaning|sweeping) is scheduled in CURB's data\\.(?: Next: (${DAYS_RE}), (${MONTHS_RE}) (\\d{1,2})\\.)?$`),
      (_, d, m, n, d2, m2, n2) => `Dnes, ${DAY_LONG[d]} ${n}.${NB}${GEN[m]}: v datech CURB není naplánované žádné čištění.${d2 ? ` Další: ${DAY_LONG[d2]} ${n2}.${NB}${GEN[m2]}.` : ''}`],
    [new RegExp(`^Today, (${DAYS_RE}), (${MONTHS_RE}) (\\d{1,2}), is outside the street (?:cleaning|sweeping) season \\((.+)\\)\\.$`),
      (_, d, m, n, s) => `Dnes, ${DAY_LONG[d]} ${n}.${NB}${GEN[m]}, je mimo sezónu čištění (${s.replace(new RegExp(`\\b(${MONTHS_RE}) to (${MONTHS_RE})\\b`), (x, a, b) => NOM[a] + '–' + NOM[b])}).`],
    [new RegExp(`^Today, (${DAYS_RE}), (${MONTHS_RE}) (\\d{1,2}): street (?:cleaning|sweeping) is scheduled on some blocks\\. Tap your curb on the map\\.$`),
      (_, d, m, n) => `Dnes, ${DAY_LONG[d]} ${n}.${NB}${GEN[m]}: v některých úsecích probíhá čištění. Klepněte na svou stranu ulice v mapě.`],
    // "Is there street cleaning today?" for any day: "It runs all year. On a day it runs, … It stops on the City's holidays."
    [/^It runs all year\. /, 'Probíhá celý rok. '],
    [new RegExp(`^It runs (${MONTHS_RE}) to (${MONTHS_RE})\\. `), (_, a, b) => `Probíhá od ${GEN[a]} do ${GEN[b]}. `],
    [/^It runs on the dates the \w+ lists for each block: in CURB's data, (.+?) to (.+?)\. /, (_, a, b) => `Probíhá v termínech, které pro každý úsek vyhlašuje město: v datech CURB od ${dateOnly(a)} do ${dateOnly(b)}. `],
    [/\bOn a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep\./,
      'Ve dny, kdy probíhá, má každá strana ulice svůj den a hodiny na značce: další čištění zjistíte klepnutím na svou stranu ulice v mapě.'],
    [/ Most of it stops on the \w+'s holidays; some overnight rules still run\.$/, ' Ve svátky se většinou nekoná, některá noční pravidla ale platí dál.'],
    [/ It stops on the \w+'s holidays\.$/, ' Ve svátky se nekoná.'], [/ It runs on holidays too\.$/, ' Probíhá i ve svátky.'],
    // a city of kinds of curb: what a holiday does to its paid curbs and no parking hours (city-pages.mjs kindsHolidays), and today's line
    [/^At a paid curb, in the hours it posts: tap your curb on the map for them\.(.*)$/, (_, rest) => 'U placeného stání v hodinách uvedených na značce: hodiny zjistíte klepnutím na svou stranu ulice v mapě.' + holWords(rest)],
    [/^((?:Most paid|Paid) curbs .+?|(?:Some no|No) parking hours .+?) CURB's colors and alerts already know\.$/, (_, x) => holWords(x) + ' Barvy a upozornění CURB s tím už počítají.'],
    [/^The (City|Council|County) names no holidays, so CURB's colors and alerts keep the rules on holidays too\. The posted sign has the final word\.$/,
      'Město neuvádí žádné svátky, takže barvy a upozornění CURB platí i ve svátky. Poslední slovo má značení na místě.'],
    [/^The (City|Council|County) names no .+? holidays, so CURB's colors and alerts keep the rules on holidays too\. The posted sign has the final word\.$/,
      'Město neuvádí žádné svátky pro čištění, takže barvy a upozornění CURB platí i ve svátky. Poslední slovo má značení na místě.'],
    [/^Every rule here runs on holidays too, so a holiday changes nothing on the map\.$/, 'Všechna pravidla tady platí i ve svátky, takže svátek na mapě nic nemění.'],
    [/^.+? rules run on holidays too, so a holiday changes nothing on the map\.$/, 'Pravidla čištění platí i ve svátky, takže svátek na mapě nic nemění.'],
    [new RegExp(`^Today, (${DAYS_RE}), (${MONTHS_RE}) (\\d{1,2}), is not a holiday: paid curbs charge in their posted hours\\. Tap your curb on the map for its hours\\.$`),
      (_, w, m, d) => `Dnes, ${DAY_LONG[w]} ${d}.${NB}${GEN[m]}, není svátek: placené stání se platí v hodinách uvedených na značce. Hodiny zjistíte klepnutím na svou stranu ulice v mapě.`],
    [/^Today is (.+?): (.+)$/, (_, h, x) => `Dnes je ${hol(h)}: ${x.replace('most paid curbs are free.', 'většina placeného stání je zdarma.').replace('paid curbs are free.', 'placené stání je zdarma.')
      .replace('paid curbs charge as usual.', 'placené stání se platí jako obvykle.').replace('No parking hours are off too.', 'Zákazy stání také neplatí.')
      .replace('No parking hours still apply.', 'Zákazy stání platí dál.').replace('Some no parking hours still apply.', 'Některé zákazy stání platí dál.')}`],
    [/^Today is (.+)\. (.+)$/, (_, h, rest) => `Dnes je ${hol(h)}. ${rest}`],
    // the readable pages' titles and descriptions (read in Czech by startI18n's `read`)
    [/^(.+) Street Parking Rules and Hours$/, (_, c) => `Pravidla a hodiny parkování ${inCity(c)}`], [/^(.+) Parking Rules by Neighborhood$/, (_, c) => `Pravidla parkování ${inCity(c)} podle městských částí`],
    [/^(.+) Parking Rules: (Other streets|Every street)(?:, (.+?) to (.+))?$/, (_, c, w, a, b) => `Pravidla parkování${placeTail(c)}: ${w === 'Other streets' ? 'další ulice' : 'všechny ulice'}${a ? `, ${a}–${b}` : ''}`],
    // a district's page in two ("Praha 6 Parking Rules, Prague: Streets O to Z"): its streets name it apart from the other
    [/^(.+) (Parking Rules|Street (?:Cleaning|Sweeping)), .+?: Streets (.+) to (.+)$/, (_, h, w, a, b) => `${/^P/.test(w) ? 'Pravidla parkování' : 'Čištění ulic'}${CITY[h] ? ` ${inHood(h)}:` : `: ${h},`} ulice ${a}–${b}`],
    [/^(.+) Parking Rules, (.+)$/, (_, h, c) => (CITY[h] ? `Pravidla parkování ${inHood(h)}` : `Pravidla parkování: ${h}, ${c}`)], [/^(.+) Parking Rules$/, (_, c) => `Pravidla parkování${placeTail(c)}`],
    [/^(.+) parking rules by neighborhood$/, (_, c) => `Pravidla parkování ${inHood(c)} podle městských částí`], [/^(.+) parking rules: streets (.+) to (.+)$/, (_, c, a, b) => `Pravidla parkování${streetsTail(c, a, b)}`],
    [/^(.+) parking rules street by street$/, (_, c) => `Pravidla parkování${placeTail(c)}, ulice po ulici`], [/^(.+) parking rules: other streets$/, (_, c) => `Pravidla parkování${placeTail(c)}: další ulice`],
    [/^(.+) parking rules, every street$/, (_, c) => `Pravidla parkování${placeTail(c)}: všechny ulice`],
    [/^(.+) parking rules, (.+)$/, (_, h, c) => (CITY[h] ? `Pravidla parkování ${inHood(h)}` : `Pravidla parkování: ${h}, ${c}`)], [/^(.+) parking rules$/, (_, c) => `Pravidla parkování${placeTail(c)}`],
    [/^(.+) Street (?:Cleaning|Sweeping): (Other streets|Every street)(?:, (.+?) to (.+))?$/, (_, c, w, a, b) => `Čištění ulic${placeTail(c)}: ${w === 'Other streets' ? 'další ulice' : 'všechny ulice'}${a ? `, ${a}–${b}` : ''}`],
    [/^(.+) street (?:cleaning|sweeping): other streets$/, (_, c) => `Čištění ulic${placeTail(c)}: další ulice`],
    [/^(.+) street (?:cleaning|sweeping) by neighborhood$/, (_, c) => `Čištění ulic ${inHood(c)} podle městských částí`], [/^(.+) street (?:cleaning|sweeping): streets (.+) to (.+)$/, (_, c, a, b) => `Čištění ulic${streetsTail(c, a, b)}`],
    [/^(.+) street (?:cleaning|sweeping) street by street$/, (_, c) => `Čištění ulic${placeTail(c)}, ulice po ulici`], [/^(.+) street (?:cleaning|sweeping), every street$/, (_, c) => `Čištění ulic${placeTail(c)}: všechny ulice`],
    [/^(.+) street (?:cleaning|sweeping)$/, (_, c) => `Čištění ulic${placeTail(c)}`],
    [/^(.+) Street (?:Cleaning|Sweeping) Schedule and Rules$/, (_, c) => `Čištění ulic ${inCity(c)}: harmonogram a pravidla`], [/^(.+) Street (?:Cleaning|Sweeping) Schedule$/, (_, c) => `Čištění ulic ${inCity(c)}: harmonogram`],
    [/^(.+) Street (?:Cleaning|Sweeping) by Neighborhood$/, (_, c) => `Čištění ulic ${inCity(c)} podle městských částí`], [/^(.+) Street (?:Cleaning|Sweeping), (.+)$/, (_, h, c) => (CITY[h] ? `Čištění ulic ${inHood(h)}` : `Čištění ulic: ${h}, ${c}`)],
    [/^(.+) Street (?:Cleaning|Sweeping)$/, (_, c) => `Čištění ulic${placeTail(c)}`],
    [/^Parking rules in (.+?), block by block: (.+?), and free alerts\.$/, (_, c, parts) => `Pravidla parkování ${inCity(c)}, úsek po úseku: ${yearsWords(parts
      .replace('free parking with a time limit', 'parkování zdarma s omezenou dobou stání').replace('where and when you pay', 'kde a kdy se platí').replace('no parking hours', 'zákazy stání').replace('fines', 'pokuty'))} a upozornění zdarma.`],
    [/^Street (?:cleaning|sweeping) in (.+?), block by block: (.+), and free alerts before it starts\.$/, (_, c, parts) => `Čištění ulic ${inCity(c)}, úsek po úseku: ${yearsWords(parts
      .replace('when your side is swept', 'kdy se čistí vaše strana').replace('when your side closes', 'kdy platí zákaz na vaší straně')
      .replace(/the ticket \((.+?)\)( and tow)?/, (m, f, t) => `pokuta (${f})${t ? ' a odtah' : ''}`).replace(/the (\S+) ticket( and tow)?/, (m, f, t) => `pokuta ${f}${t ? ' a odtah' : ''}`)
      .replace('the ticket and tow', 'pokuta a odtah'))} a upozornění zdarma předem.`],
    [/^(Parking rules|Street (?:cleaning|sweeping)) in (.+?) by neighborhood: ([\d,]+) neighborhoods, ([\d,]+) blocks, each street block by block with each side's (rule|days) and hours\. Free map with alerts\.$/,
      (_, w, c, h, b, r) => `${/^P/.test(w) ? 'Pravidla parkování' : 'Čištění ulic'} ${inCity(c)} podle městských částí: ${num(h)} ${pl(h, 'městská část', 'městské části', 'městských částí')}, ${num(b)} ${pl(b, 'úsek', 'úseky', 'úseků')}, každá ulice úsek po úseku s ${r === 'rule' ? 'pravidlem' : 'dny'} a hodinami každé strany. Mapa zdarma s upozorněními.`],
    // a street page's description: "<what>(, streets A to K): 12 blocks on 5 streets, block by block, with each side's days and hours. A ticket is …. Free map with alerts."
    [/^(Every street in .+?|Streets in .+? outside its neighborhood pages|Parking rules in .+?|Street (?:cleaning|sweeping) in .+?)(?:, streets (.+?) to (.+?))?: ([\d,]+) blocks? on ([\d,]+) streets?(, block by block)?, with each side's (?:rule|days) and hours\.(?: A ticket is (.+?)\.)?( Free map with alerts\.)?$/,
      (_, w, a, z, b, n, bb, f, free) => `${leadWords(w)}${a ? `, ulice ${a}–${z}` : ''}: ${blocksOn(b, n)}${bb ? ', úsek po úseku' : ''}, s pravidlem a hodinami každé strany.${f ? ` Pokuta je ${f}.` : ''}${free ? ' Mapa zdarma s upozorněními.' : ''}`],
    [/^Street (?:cleaning|sweeping) in (.+)$/, (_, c) => `Čištění ulic ${inHood(c)}`], [/^Parking rules in (.+)$/, (_, c) => `Pravidla parkování ${inHood(c)}`],
    [/^How it works in (.+)$/, (_, c) => `Jak to funguje ${inCity(c)}`], [/^How does street (?:cleaning|sweeping) work in (.+)\?$/, (_, c) => `Jak funguje čištění ulic ${inCity(c)}?`],
    [/^Do you pay to park in (.+) today\?$/, (_, c) => `Platí se dnes ${inCity(c)} za parkování?`], [/^How does parking work in (.+)\?$/, (_, c) => `Jak funguje parkování ${inCity(c)}?`],
    [/^Is there street (?:cleaning|sweeping) today\?$/, 'Probíhá dnes čištění?'], [/^Is there street (?:cleaning|sweeping) on holidays\?$/, 'Probíhá čištění i ve svátky?'],
    [/^No\. The map draws only the curbs in (.+?)\. A street it leaves blank is one the data leaves out\. Read its signs: the posted sign always wins\.$/,
      (_, x) => `Ne. Mapa ukazuje jen ulice, které jsou v datech (${x === 'the City\'s data' ? 'data města' : x}). Ulice bez barvy v datech chybí. Řiďte se značením na místě, má vždy přednost.`],
    [/^Yes\. Tap your curb on the map, then turn on alerts\. /, 'Ano. Klepněte na svou stranu ulice v mapě a zapněte upozornění. '],
    [/^Yes\. Tap your curb on the map, then$/, 'Ano. Klepněte na svou stranu ulice v mapě a pak na'],
    [/^: a push the evening before and 30 minutes before it starts, on (.+?) time, or put it in your calendar\. An overnight sweep gets one alert around 9 PM the evening before\./,
      ': oznámení večer předem a 30 minut před začátkem, podle místního času, nebo si ho dejte do kalendáře. Noční čištění má jedno upozornění kolem 21:00 večer předem.'],
    [/^Yes, for a side with no parking hours\. Tap your curb on the map, then turn on alerts: a push the evening before and 30 minutes before they start, on (.+?) time, or put them in your calendar\. Paid and free sides have none\./,
      'Ano, u strany se zákazem stání. Klepněte na svou stranu ulice v mapě a zapněte upozornění: oznámení večer předem a 30 minut před začátkem, podle místního času, nebo si je dejte do kalendáře. Placené stání a strany zdarma upozornění nemají.'],
    [/^Yes\. Tap your curb on the map, then turn on alerts: a push around 9 PM on the nights your side closes, on (.+?) time, or put them in your calendar\./,
      'Ano. Klepněte na svou stranu ulice v mapě a zapněte upozornění: oznámení kolem 21:00 v noci, kdy vaše strana zavírá, podle místního času, nebo si je dejte do kalendáře.'],
    [/ On iPhone, add the map to your Home Screen first\.$/, ' Na iPhonu si nejdřív přidejte mapu na plochu.'],
    [/^\. CURB started in San Francisco; the (.+?) map is built on (.+)\.$/, (_, c, x) => `. CURB vznikl v San Franciscu; zdroj dat pro mapu ${ofCity(c)}: ${srcWords(x)}.`],
    [/^The (City|Council|County)'s holidays([\u00a0 ]↓|\.)$/, (_, o, e) => `Svátky${e}`], [/^The (City|Council|County)'s page([\u00a0 ]↗)?$/, (_, o, e) => `Stránka města${e || ''}`],
    [/^The (City|Council|County)'s own page on it:$/, 'Vlastní stránka města:'], [/^From the (City|Council|County)'s list:$/, 'Ze seznamu města:'],
    [/^The (City|Council|County) hasn't posted next year's days yet\.$/, 'Město zatím nezveřejnilo dny na příští rok.'],
    [/^All (\d+) neighborhoods, A to Z$/, (_, n) => `Všech ${n} městských částí od A do Z`],
    [/^And ([\d,]+) blocks? outside these neighborhoods:$/, (_, n) => `A ${num(n)} ${pl(n, 'úsek', 'úseky', 'úseků')} mimo tyto městské části:`],
    [/^Each block (on the map|with a rule)(, by neighborhood,|,) with its cross streets and each side's (rule|days) and hours:$/,
      (_, w, h, r) => `Každý úsek ${w === 'on the map' ? 'na mapě' : 's pravidlem'}${h === ',' ? ',' : ' podle městských částí,'} s příčnými ulicemi, ${r === 'rule' ? 'pravidlem' : 'dny'} a hodinami každé strany:`],
    [/^([\d,]+) blocks?$/, (_, n) => `${num(n)} ${pl(n, 'úsek', 'úseky', 'úseků')}`], [/^(\d{1,3}(?:,\d{3})+)$/, (_, n) => num(n)],
    [/^Open the (.+) map →$/, (_, c) => `Otevřít mapu ${ofCity(c)} →`], [/^Open (.+) on the map →$/, (_, c) => (CITY[c] ? `Otevřít ${CITY[c].acc} na mapě →` : `Zobrazit na mapě: ${c} →`)],
    // (a source's licence in CURB's own words: "City page", "TSK page", "Law")
    [/^License: (.+?)(?: · (.+))?$/, (_, l, w) => `Licence: ${has(LICENSE, l) ? LICENSE[l] : l.replace(/^(\S+) page$/, 'stránka $1')}${w ? ' · ' + w : ''}`],
    [/\bfetched (?=\w{3} \d)/g, 'staženo '], [/\blast edited (?=\w{3} \d)/g, 'naposledy upraveno '],
    [/^Data: (.+?) open data$/, (_, x) => `Data: otevřená data ${x === 'the City\'s' ? 'města' : ofCity(x.replace(/'s$/, ''))}`],
    // the street pages: "Vinohrady parking rules", "699 blocks on 235 streets in Vinohrady are on the map. …", "699 blocks · 235 streets"
    [/^([\d,]+) blocks? on ([\d,]+) streets?(?: \(streets (.+?) to (.+?)\))? in (.+?) (are on the map|have an? .+? rule)\. Every one is below, street by street: the cross streets, then each side's (?:rule|days) and hours\./,
      (_, b, n, a, z, h, on) => `${on === 'are on the map' ? 'Na mapě' : 'S pravidlem'}: ${blocksOn(b, n)}${a ? ` (ulice ${a}–${z})` : ''} ${inHood(h)}. Všechny najdete níže, ulice po ulici: příčné ulice, pak ${on === 'are on the map' ? 'pravidlo' : 'dny'} a hodiny každé strany.`],
    [/^([\d,]+) blocks in (.+?) (are on the map|have an? .+? rule)\. Pick a neighborhood for every street in it, block by block, with each side's (?:rule|days) and hours\./,
      (_, b, c, on) => `${on === 'are on the map' ? 'Na mapě' : 'S pravidlem'}: ${num(b)} ${pl(b, 'úsek', 'úseky', 'úseků')} ${inCity(c)}. Vyberte městskou část a uvidíte všechny její ulice, úsek po úseku, s ${on === 'are on the map' ? 'pravidlem' : 'dny'} a hodinami každé strany.`],
    [/^These blocks (?:are on the map|have an? .+? rule) but (?:have |in )?no neighborhood page(?:: .+?)?\. Every one is below, street by street\./, 'Tyto úseky nemají stránku městské části. Všechny najdete níže, ulice po ulici.'],
    [/^([\d,]+) blocks? · ([\d,]+) streets?$/, (_, b, n) => `${num(b)} ${pl(b, 'úsek', 'úseky', 'úseků')} · ${num(n)} ${pl(n, 'ulice', 'ulice', 'ulic')}`],
    [/^Schedules from (.+?), as CURB's map has them \(built (\w{3}) (\d{1,2}), (\d{4})\)\.( Neighborhoods:)?$/,
      (_, x, m, d, y, h) => `Harmonogramy: ${srcWords(x)}, jak je má mapa CURB (sestaveno ${MON_NUM[m] ? dm(d, MON_NUM[m]) + NB + y : `${m} ${d}, ${y}`}).${h ? ' Městské části:' : ''}`],
    [/^, license: (.+?)(; each block goes to the one holding the middle of its line \(on a boundary street, either side\))?\.$/, (_, l, e) => `, licence: ${l === 'not stated' ? 'neuvedena' : l}${e ? '; každý úsek patří do té, ve které leží střed jeho linie (hraniční ulice do kterékoli z nich)' : ''}.`],
    [/^, with its holidays and every source\.$/, ', se svátky a všemi zdroji.'],
    [/^The rule in (.+)\.$/, (_, c) => `Pravidla ${inHood(c)}.`], [/^Neighborhoods around (.+)\.$/, (_, c) => `Městské části v okolí ${CITY[c] ? CITY[c].gen : 'městské části ' + c}.`],
    [/^Streets (.+) to (.+)$/, 'Ulice $1–$2'], [/: [Ss]treets (\S+) to (\S+)$/, ': ulice $1–$2'],
    [/^Nos\. (\d+) to (\d+)$/, 'Č. $1–$2'], [/^No\. (\d+)$/, 'Č. $1'],
    [new RegExp(`^(${SIDES}) side:$`), (_, s) => cap(SIDE[s]) + ' strana:'], [/^(Odd|Even|Left|Right) side:$/, (_, x) => cap(OEL[x][0]) + ' strana:'],
    [/^Know where to park in (.+?), block by block, from public open data\. CURB started in San Francisco\.$/, (_, c) => `Kde parkovat ${inCity(c)}, úsek po úseku, podle veřejných otevřených dat. CURB vznikl v San Franciscu.`],
    [/^Know where to park in (.+)$/, (_, c) => `Kde parkovat ${inCity(c)}`],
    // a ticket, wherever a sentence names it: "A ticket is CZK 1,500, and on some streets the car can be towed." (money is Czech by now)
    [/\bA ticket is (.+?)(, and on some streets the car can be towed|, and the car can be towed|, with no tow)?\.(?=\s|$)/,
      (_, f, t) => `Pokuta je ${f}${!t ? '' : /some/.test(t) ? ' a v některých ulicích může být auto odtaženo' : /no tow/.test(t) ? ', bez odtahu' : ' a auto může být odtaženo'}.`],
    [/^CURB doesn't have the amount of a ticket here yet(, but the car can be towed)?\.$/, (_, t) => `Výši pokuty tu CURB zatím nezná${t ? ', auto ale může být odtaženo' : ''}.`],
    // ---- a no parking rule and its hours (index.html isBanRow, relPhrase); before the general rules ----
    [/^around (.+)$/, (_, t) => 'kolem ' + en24(t)],
    [/^No parking now · until (.+)$/, (_, t) => 'Nyní zákaz stání · do ' + en24(t, true)],
    [/^Sweeping now · until (.+)$/, (_, t) => 'Probíhá čištění · do ' + en24(t, true)],
    [/^No parking ((?:midnight|\d{1,2}(?::\d{2})?(?: ?[AP]M)?) to [^·]+)$/, 'Zákaz stání $1'],
    [/^No parking until (.+)$/, (_, t) => 'Zákaz stání do ' + en24(t, true)],
    [/^Permit holders only until (.+)$/, (_, t) => 'Jen s parkovacím oprávněním do ' + en24(t, true)], [/^Loading zone until (.+)$/, (_, t) => 'Zásobování do ' + en24(t, true)],
    // the sheet's head while a rule is on: "Until 9AM" → "Do 9:00"; a time limited side's stay, "Until Thu 8AM" → "Do čt 8:00"
    [/^Until (\d.*|midnight|noon)$/, (_, t) => 'Do ' + en24(t, true)],
    [/^Free for (\d+) (hours?|min)$/, (_, n, u) => `Zdarma na ${n} ${u === 'min' ? 'min' : pl(n, 'hodinu', 'hodiny', 'hodin')}`],
    // (a day's 12AM is its start: "Until Sat 12AM", paid hours that run to Friday's midnight, → "Do soboty 0:00", never 24:00)
    [new RegExp(`^Until (${DOWS}) (\\d{1,2})(?::(\\d{2}))?[\\s\\u00a0]?(AM|PM)$`), (_, d, h, m, ap) => `Do ${DOW_GEN[d]} ${h24(h, m, ap)}`],
    [/^(\d+) hr limit$/, (_, n) => `limit ${n} ${pl(n, 'hodina', 'hodiny', 'hodin')}`], [/^(\d+) min limit$/, 'limit $1 min'],
    // the car pill and its label: "Move by Thu night" → "Přeparkujte do noci ze čt na pá", "Move by Tue 9AM" → "Přeparkujte do út 9:00"
    [new RegExp(`\\b([Mm])ove by (${DOWS}) night\\b`, 'g'), (_, m, d) => (m === 'M' ? 'Přeparkujte' : 'přeparkujte') + ' do noci ' + nightOf(d)],
    // "Move by Mon 8AM" → "Přeparkujte do pondělí 8:00": after "do" the day whole, in the genitive ("do po" would read "after")
    [new RegExp(`\\b([Mm])ove by (${DOWS}) (\\d{1,2})(?::(\\d{2}))?[\\s\\u00a0]?(AM|PM)\\b`, 'g'), (_, mv, d, h, mi, ap) => (mv === 'M' ? 'Přeparkujte' : 'přeparkujte') + ` do ${DOW_GEN[d]} ${h24(h, mi, ap)}`],
    [/^Move by /, 'Přeparkujte do '], [/^(Your car|The car): /, (_, w) => (w === 'Your car' ? 'Vaše auto' : 'Auto') + ': '], [/\bmove by /, 'přeparkujte do '],
    [/\. Open its side$/, '. Otevřít jeho stranu'],
    // while the side's window is on: "Your car: sweeping now. Open its side", "The car: no parking now. Open its side"
    [/\bsweeping now\b/, 'probíhá čištění'], [/\bno parking now\b/, 'nyní zákaz stání'], [/\bpermit holders only now\b/, 'nyní jen s parkovacím oprávněním'],
    [/ · no parking (.+), (tonight|now|today|tomorrow|tomorrow night)$/, (_, h, w) => ` · zákaz stání ${h}, ${WHEN[w]}`],
    [/ · both sides$/, ' · obě strany'], [/ · where you are$/, ' · tam, kde jste'], [/ · across the street$/, ' · na druhé straně ulice'],
    [new RegExp(`(^|; )No parking (?=(?:${DOWS}|\\d|midnight|from|in|on|every|while)\\b)`, 'g'), '$1Zákaz stání '],
    [/\bno parking every night\b/g, 'zákaz stání každou noc'], [/\bno parking every day\b/g, 'zákaz stání každý den'],
    [/\bpermit holders only the rest of the time\b/g, 'jinak jen s parkovacím oprávněním'],
    // the off season and a season the City swept past its dates: "No sweeping until April · next Mon 4/5", "· sweeping extended to Dec 17, watch for posted signs"
    [new RegExp(`\\b([Nn])o sweeping until (${MONTHS_RE})\\b`, 'g'), (_, n, m) => (n === 'N' ? 'Bez' : 'bez') + ' čištění do ' + GEN[m]],
    [/\b([Ss])weeping extended to\b/g, (_, s) => (s === 'S' ? 'Čištění' : 'čištění') + ' prodlouženo do'], [/\bwatch for posted signs\b/g, 'sledujte dopravní značení'],
    [new RegExp(`\\bnext (?=(?:${DOWS})\\b)`, 'g'), 'další termín: '],
    // a month alone, the verdict's ("April", after "Bez čištění do") and the facts' short one ("Nov", under "Od"): the genitive
    [new RegExp(`^(${MONTHS_RE})$`), (_, m) => GEN[m]], [/^(Jan|Feb|Aug|Sept|Oct|Nov|Dec)$/, (_, m) => GEN[SHORT_FULL[m]]],
    // a season: "Swept April to November." (lib/city.js seasonText)
    [new RegExp(`^Swept (${MONTHS_RE})(?: (\\d{1,2}))? to (${MONTHS_RE})(?: (\\d{1,2}))?\\.`), (_, a, d1, b, d2) => `Čištění od ${d1 ? d1 + '.' + NB : ''}${GEN[a]} do ${d2 ? d2 + '.' + NB : ''}${GEN[b]}.`],
    // the "I moved my car" banner (index.html movedBanner; the push's are lib/notify-core.js's): "Got it. No more alerts for Vodičkova
    // (North side) this sweep. Next sweep: Tue 1/12, 1:30 PM.", "You're set. …", "Undone. …"
    [/^Got it\. No more alerts for (.+?) this sweep\.(?= |$)/, 'Rozumím. $1: k tomuto čištění už další upozornění nepřijdou.'],
    [/^You're set\.(?= |$)/, 'Hotovo.'], [/ Next sweep: /, ' Další čištění: '],
    [/^Undone\. Alerts stay on for (.+)\.$/, (_, x) => (x === 'your block' ? 'Vráceno. Upozornění pro váš úsek zůstávají zapnutá.' : `Vráceno. Upozornění zůstávají zapnutá: ${x}.`)],
    [/\byour block\b/, 'váš úsek'], [/\bthis block\b/, 'tento úsek'],
    // the sheet's alert button and the lines under it: "5 of 5 alerts in use", "On · normal", "Also on for Vodičkova, North side side · …"
    [/^(\d+) of (\d+) alerts in use$/, 'Využito $1 z $2 upozornění'], [/^On · (light|normal|intense)$/, (_, l) => 'Zapnuto · ' + { light: 'mírná', normal: 'běžná', intense: 'intenzivní' }[l]],
    [/^(\d+) on · (Light|Normal|Intense)$/, (_, n, l) => `${n} ${pl(n, 'zapnuté', 'zapnutá', 'zapnutých')} · ${{ Light: 'mírná', Normal: 'běžná', Intense: 'intenzivní' }[l]}`],
    [/^You can have alerts on for (\d+) curbs at a time\. To add this one, open one of them and turn its alerts off\.$/,
      'Upozornění můžete mít zapnutá najednou pro $1 stran ulic. Pokud chcete přidat tuto, otevřete jednu z nich a vypněte jí upozornění.'],
    [/^Also on for /, 'Zapnuto také pro: '], [/\. Turn one of them off on its sheet to add this curb\.$/, '. Pokud chcete přidat tuto stranu, vypněte jednu z nich na její kartě.'],
    // the parking timer: "Timer set: ends 3:40 PM. We'll ping you about 10 minutes before.", "Ends 3:40 PM", "in 1 hr 12 min"
    [/^Timer (set|extended|moved here): ends (.+?)(?=\. |\.?$)/, (_, w, t) => `Časovač ${{ set: 'běží', extended: 'je prodloužený', 'moved here': 'je přesunutý sem' }[w]}: konec ${atWords(t)}`],
    [/\. We'll ping you about 10 minutes before\.$/, '. Asi 10 minut předem vás upozorníme.'],
    [/^<1 hr$/, 'méně než hodina'], [/^Timer · paid until$/, 'Časovač · zaplaceno do'], [/^Timer · /, 'Časovač · '], [/^Ends (.+)$/, (_, t) => 'Konec ' + atWords(t)],
    [/^Starting one here replaces your timer on (.+), which ends (.+)\.$/, (_, w, t) => `Spuštěním tady nahradíte časovač ${w === 'another block' ? 'v jiném úseku' : onStreet(w)}, který končí ${atWords(t)}.`],
    // the day filter's toasts: "No Wed sweeping on these blocks. Tap "All" to reset."
    [new RegExp(`^No (${DOWS}) sweeping on these blocks\\. Tap "All" to reset\\.$`), (_, d) => `V těchto úsecích se ${DOW_ON[d]} nečistí. Klepnutím na „Vše“ filtr zrušíte.`],
    [new RegExp(`^Nothing matches the (${DOWS}) filter with curb colors hidden\\. Reset the legend or tap "All"\\.$`),
      (_, d) => `Filtru „${DOW[d]}“ nic neodpovídá, když jsou barvy skryté. Obnovte legendu, nebo klepněte na „Vše“.`],
    // the bottom bar: "Wed Nov 11 · 7° · Tap a curb for its rules"
    [/ · Tap a curb for its rules$/, ' · Klepnutím na ulici zobrazíte pravidla'],
    // the alerts panel: "1 of 5", "Next sweep …", "Where you parked: …", "Pings you tomorrow 8 PM and Tue 12/22 7:30 AM"
    [/^(\d+) of (\d+)$/, '$1 z $2'], [/^Next sweep /, 'Další čištění '], [/^Where you parked: /, 'Kde stojí vaše auto: '],
    [/^Pings you (.+)$/, (_, x) => 'Upozorní vás ' + x.replace(/(\d{1,2})(?::(\d{2}))?[\s\u00a0](AM|PM)/g, (m, h, mi, ap) => vAt(h24(h, mi, ap)))
      .replace(new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (m, d, mo, da) => DOW[d] + ' ' + dm(da, mo))
      .replace(/\btonight\b/g, 'dnes večer').replace(/\btoday\b/g, 'dnes').replace(/\btomorrow\b/g, 'zítra').replace(/ and /g, ' a ')],
    // texts that leave the page (CURB_CS.text): a calendar event's title, the share texts ("Vodičkova (A to B): sweeps Thu 12AM to
    // 6AM", "I parked on Vodičkova (A to B), North side side. Next sweep Wed night 12/23 → Thu 12 to 6 AM.")
    [/^🧹 Move car: street sweeping \((.+)\)$/, '🧹 Přeparkujte auto: čištění ulice ($1)'],
    [/\(([^()]+?) to ([^()]+)\)(?=[:,.]|$)/, '($1 – $2)'], [/^I parked on this block\b/, 'Auto stojí v tomto úseku'],
    [/^I parked on (.+?)(?= \(|, |\. |\.?$)/, (_, s) => 'Auto stojí ' + onStreet(s)], [/ Next sweep /, ' Další čištění '],
    [new RegExp(`, (${SIDES}) side(?: side)?\\.`), (_, s) => `, ${SIDE[s]} strana.`], [/, (Odd|Even|Left|Right) side(?: side)?\./, (_, s) => `, ${OEL[s][0]} strana.`],
    [/, (NE|NW|SE|SW) side\./, (_, s) => `, ${SIDE[SIDE_ABBR[s]]} strana.`], [/ \(holiday schedule\)/g, ' (sváteční režim)'], [/\bholiday schedule\b/g, 'sváteční režim'],
    // the hover card's side line and the share text: "North side · sweeps TUE 9AM to 11AM" → "Severní strana · čištění út 9:00–11:00": the
    // weekday as the facts write it (the capitals "ÚT" are the sign badge's)
    [new RegExp(`\\b(sweeps|no parking|permit holders only|loading zone) (${DOWS.toUpperCase()})\\b`, 'g'),
      (_, w, d) => ({ sweeps: 'čištění', 'no parking': 'zákaz stání', 'permit holders only': 'jen s parkovacím oprávněním', 'loading zone': 'zásobování' })[w] + ' ' + DOW[d[0] + d.slice(1).toLowerCase()]],
    [new RegExp(`\\bsweeps (${MONS.toLowerCase()}) (\\d{1,2})\\b`, 'g'), (_, m, d) => 'čištění ' + dm(d, MON_NUM[cap(m)])],
    // a side whose listed dates are over (the hover card's "sweeps NO MORE DATES 8AM to 3PM", the share text's lowercase), in the
    // badge's words: the hover card never wraps, so it stays as wide as the English
    [/\bsweeps (?:NO MORE DATES|no more dates)(?: (\d[^·]*?))?(?= · |$)/g, (_, w) => (w ? `čištění ${w}, bez termínu` : 'čištění bez termínu')],
    [/\bsweeps on holidays\b/g, 'čištění ve svátky'],
    [new RegExp(`\\bsweeps (?=(?:${DOWS}|${DOWS.toUpperCase()}|${MONS.toUpperCase()})\\b)`, 'g'), 'čištění '],
    [/\bpermit holders only\b/g, 'jen s parkovacím oprávněním'], [/\bloading zone\b/g, 'zásobování'], [/\bno parking\b/g, 'zákaz stání'],
    // a side's rules on the street pages (city-hoods.mjs), as the signs say them, while their weekdays are still English: "2nd Tue
    // 1:30 to 6:30 PM" → "2. úterý v měsíci 13:30–18:30", a weekday on odd dates "Fri on odd dates" → "pátek s lichým datem"
    [new RegExp(`\\b((?:${ORDS})(?:(?:, | and | & )(?:${ORDS}))*) (${DOWS})\\b`, 'g'), (_, o, d) => `${ords(o)} ${SHORT_LONG[d]} v měsíci`],
    [new RegExp(`\\b((?:${DOWS})(?:(?:, | and | to )(?:${DOWS}))*) on (odd|even) dates\\b`, 'g'),
      (_, ds, p) => ds.replace(new RegExp(`\\b(${DOWS})\\b`, 'g'), (d) => SHORT_LONG[d]).replace(/ and /g, ' a ').replace(/ to /g, '–') + (p === 'odd' ? ' s lichým datem' : ' se sudým datem')],
    // ---- nights: a window from midnight is named by its night, "v noci z út na st" (the English "Tue night") ----
    // "Tue night 12/15 → Wed 12 to 6 AM", "Thu night 12/24 → Fri 12AM to 1PM": the night, its morning's date and its hours
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2}) → (?:${DOWS}) (\\d{1,2})(?::(\\d{2}))?(AM|PM)? to (\\d{1,2})(?::(\\d{2}))?[\\s\\u00a0]?(AM|PM)\\b`, 'g'),
      (_, d, mo, da, a, b, x, c, e, y) => `${inNight(d)} ${nextDate(+mo, +da)}, ${win(a, b, x || y, c, e, y)}`],
    [new RegExp(`\\b(${DOWS}) night (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, mo, da) => `${inNight(d)} ${nextDate(+mo, +da)}`],
    [new RegExp(`\\b(${DOWS}) night\\b`, 'g'), (_, d) => night(d)],
    // ---- the clock ----
    // a day and one time alone, the sheet's big head and the other side's fact: "Tue 9AM" → "út 9:00"
    [new RegExp(`^(${DOWS}) (\\d{1,2})(?::(\\d{2}))?[\\s\\u00a0]?(AM|PM)$`), (_, d, h, m, ap) => `${DOW[d]} ${h24(h, m, ap)}`],
    // sign badges, uppercase: "8 TO 20" (a paid badge on a 24 hour clock, as the zone's sign writes it), "8 TO 10AM", "8AM TO 3PM"
    [/^(\d{1,2}(?::\d{2})?) TO (\d{1,2}(?::\d{2})?)$/, '$1–$2'],
    [/\b(\d{1,2})(?::(\d{2}))? TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?(AM|PM) TO (\d{1,2})(?::(\d{2}))?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(SUN|MON|TUE|WED|THU|FRI|SAT)\b/g, (_, d) => DOW_UP[d]], [/\bHOLIDAYS\b/g, 'SVÁTKY'],
    // windows: "8AM to 4PM", "12 to 6 AM", the card's "9 to 11AM" (one AM or PM for both hours), "midnight to 7 AM"
    [/\b(\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM) to (\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM)\b/g, (_, a, b, x, c, d, y) => win(a, b, x, c, d, y)],
    [/\b(\d{1,2})(?::(\d{2}))? to (\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM)\b/g, (_, a, b, c, d, ap) => win(a, b, ap, c, d, ap)],
    [/\bmidnight to (\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM)\b/g, (_, c, d, ap) => '0:00–' + h24(c, d, ap, true)],
    [/\buntil midnight\b/g, 'do půlnoci'], [/\bmidnight\b/g, 'půlnoc'], [/\bnoon\b/g, 'poledne'],
    // a time alone: "~9 PM" → "kolem 21:00", "6AM" → "6:00"
    [/~(\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM)\b/g, (_, h, m, ap) => 'kolem ' + h24(h, m, ap)],
    [/\b(\d{1,2})(?::(\d{2}))?[\s\u00a0]?(AM|PM)\b/g, (_, h, m, ap) => h24(h, m, ap)],
    // ---- a season and listed dates (the street pages): "April to November" → "duben–listopad", "8 AM to 3 PM on Apr 7 and 21, 2026" ----
    // the span of a long list: "Dec 1 to Feb 28, 2027" → "1. 12. – 28. 2. 2027", "Dec 1, 2026 to Feb 28, 2027"
    [new RegExp(`\\b(${MONS}) (\\d{1,2}) to (${MONS}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, a, d1, b, d2, y) => `${dm(d1, MON_NUM[a])} – ${dm(d2, MON_NUM[b])}${NB}${y}`],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}) to (${MONTHS_RE}) (\\d{1,2})\\b`, 'g'), (_, a, d1, b, d2) => `${d1}.${NB}${GEN[a]} – ${d2}.${NB}${GEN[b]}`],
    [new RegExp(`\\b(${MONTHS_RE}) to (${MONTHS_RE})\\b`, 'g'), (_, a, b) => `${NOM[a]}–${NOM[b]}`],
    [new RegExp(`\\b(${MONS}) ((?:\\d{1,2}, )*\\d{1,2} and \\d{1,2})\\b`, 'g'), (_, m, ds) => ds.split(/, | and /).map((d) => d + '.').join(', ').replace(/, (\d+\.)$/, ' a $1') + NB + MON_NUM[m] + '.'],
    [/\bon listed dates\b/g, 've vyhlášené dny'], [/\bon listed nights\b/g, 've vyhlášené noci'],
    [new RegExp(`\\bon the ((?:\\d+(?:st|nd|rd|th))(?:(?:, | and )\\d+(?:st|nd|rd|th))*) of every month\\b`, 'g'), (_, ds) => 'vždy ' + ds.replace(/(\d+)(?:st|nd|rd|th)/g, '$1.').replace(/ and /, ' a ') + ' den v měsíci'],
    // ---- dates, day first: "Sun Oct 18" → "ne 18. 10.", "Tue 10/20" → "út 20. 10.", "DEC 21" → "21. 12.", "Dec 15, 2026" → "15. 12. 2026" ----
    [new RegExp(`\\b(${DAYS_RE}), (${MONTHS_RE})[\\s\\u00a0](\\d{1,2}),[\\s\\u00a0](\\d{4})\\b`, 'g'), (_, w, m, d, y) => `${DAY_LONG[w]} ${d}.${NB}${GEN[m]}${NB}${y}`],
    [new RegExp(`\\b(${DOWS}) (${MONS}) (\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + dm(n, MON_NUM[m])],
    [new RegExp(`\\b(${DOWS}) (\\d{1,2})/(\\d{1,2})\\b`, 'g'), (_, d, m, n) => DOW[d] + ' ' + dm(n, m)],
    [new RegExp(`\\b(${MONS}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => dm(d, MON_NUM[m]) + NB + y],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2}), (\\d{4})\\b`, 'g'), (_, m, d, y) => `${d}.${NB}${GEN[m]}${NB}${y}`],
    [new RegExp(`\\b(${MONS}) (\\d{1,2})\\b`, 'g'), (_, m, n) => dm(n, MON_NUM[m])],
    [new RegExp(`\\b(${MONS.toUpperCase()}) (\\d{1,2})\\b`, 'g'), (_, m, n) => dm(n, MON_NUM[m[0] + m.slice(1).toLowerCase()])],
    [new RegExp(`\\b(${MONTHS_RE}) (\\d{1,2})\\b`, 'g'), (_, m, d) => `${d}.${NB}${GEN[m]}`],
    // a date list's year after its last day, and a span across years: "21. a 22. 4., 2026" → "21. a 22. 4. 2026"; "2026 to 28. 2." → "2026 – 28. 2."
    [/(\d)\., (\d{4})\b/g, `$1.${NB}$2`], [/(\.[\s\u00a0](?:19|20)\d{2}) to (?=\d)/g, '$1 – '],
    [new RegExp(`\\b(${DOWS})\\b`, 'g'), (_, d) => DOW[d]],
    [/(^|[^\p{L}])(po|út|st|čt|pá|so|ne) to (po|út|st|čt|pá|so|ne)(?![\p{L}])/gu, '$1$2–$3'],
    [/\bToday\b/g, 'Dnes'],
    // the dates after a listed one, on the schedule line: "8:00–15:00 · then Apr 7 and Oct 5 · in 9 days" (already "7. 4." by now)
    [/\bthen (.+?) and (?=\d)/g, 'pak $1 a '], [/\bthen (?=\d)/g, 'pak '], [/\bthe last date posted\b/g, 'poslední vyhlášený termín'],
    // the time before a listed date: "8:00–15:00 on 7. 4. 2026" → "8:00–15:00 dne 7. 4. 2026", "ve dnech 21. a 22. 4. 2026"; a list
    // of whole dates ends on "a": "ve dnech 19. 4. a 13. 9. 2026"
    [/(\d) on (\d[^;]*)/g, (_, a, rest) => a + (/ (?:a|and) \d|, \d/.test(rest) ? ' ve dnech ' : ' dne ')
      + rest.replace(/^\d{1,2}\.\s\d{1,2}\.(?:\s\d{4})?(?:, \d{1,2}\.\s\d{1,2}\.(?:\s\d{4})?)+/, (list) => list.replace(/, (?=[^,]*$)/, ' a '))],
    // ---- countdowns and frequency ----
    [/\bin <1 hr\b/g, 'za méně než hodinu'], [/\bin under a minute\b/g, 'za méně než minutu'],
    [/\bin (\d+) hr (\d+) min\b/g, (_, n, m) => `za ${n} ${pl(n, 'hodinu', 'hodiny', 'hodin')} ${m} ${pl(m, 'minutu', 'minuty', 'minut')}`],
    [/\bin (\d+) hr\b/g, (_, n) => `za ${n} ${pl(n, 'hodinu', 'hodiny', 'hodin')}`], [/\bin (\d+) days\b/g, (_, n) => `za ${n} ${pl(n, 'den', 'dny', 'dní')}`],
    [/\bin (\d+) min\b/g, (_, n) => `za ${n} ${pl(n, 'minutu', 'minuty', 'minut')}`],
    [/\btomorrow night\b/g, 'zítra v noci'], [/\btonight\b/g, 'dnes v noci'], [/\btomorrow\b/g, 'zítra'], [/\btoday\b/g, 'dnes'],
    [/ · now$/, ' · nyní'],
    // the same countdowns alone, as the card's fact values under "Za" and "Končí za", the car pill's and the timer's: "6 dní", "21 hodin"
    [/^(\d+) hr (\d+) min$/, (_, n, m) => `${n} ${pl(n, 'hodina', 'hodiny', 'hodin')} ${m} min`], [/^(\d+) days$/, (_, n) => `${n} ${pl(n, 'den', 'dny', 'dní')}`], [/^1 day$/, '1 den'],
    [/\b(\d+) hr\b/g, (_, n) => `${n} ${pl(n, 'hodina', 'hodiny', 'hodin')}`],
    // the weeks of the month: the card's "2nd", "1st & 3rd" → "2. týden v měsíci"; the street pages' "2nd Tue" → "2. úterý v měsíci"
    [/\bevery week\b/g, 'každý týden'], [/\bevery night\b/g, 'každou noc'], [/\bevery day\b/g, 'každý den'],
    [new RegExp(`, ((?:${ORDS})(?:(?:, | and | & )(?:${ORDS}))*) weeks\\b`, 'g'), (_, o) => `, ${ords(o)} týden v měsíci`],
    [new RegExp(`\\b((?:${ORDS})(?:(?:, | and | & )(?:${ORDS}))*)\\b`, 'g'), (_, o) => `${ords(o)} týden v měsíci`],
    [/ & /g, ' a '],
    // the street pages' side words (city-hoods.mjs): "Paid Mon to Fri 8 AM to 8 PM", "Time limit …", ", also on holidays", ", tow-away"
    [/^Paid (?=\S)/, 'Placené stání '], [/^Time limit (?=\S)/, 'Omezená doba stání '], [/, also on holidays\b/g, ', i ve svátky'], [/, tow-away\b/g, ', hrozí odtah'],
    // a sweep on listed dates says what it is (Prague's block cleaning: "Blokové čištění 8:00–15:00 ve dnech 19. 4. a 13. 9. 2026")
    [/^(?=\d{1,2}:\d{2}–\d{1,2}:\d{2} (?:dne|ve dnech) \d)/, 'Blokové čištění '],
    [/^Every day /, 'Každý den '], [/; Every day\b/g, '; každý den'], [/\bEvery day\b/g, 'Každý den'], [/\ball day\b/g, 'celý den'],
    // sides: "Odd side", "Switch to the North side", "North · every week"
    [/^Switch to the (.+?) side$/, (_, s) => { const b = s.replace(/ side$/, '');
      return 'Přepnout na ' + (b === 'other' ? 'druhou stranu' : SIDE[b] ? SIDE[b] + ' stranu' : SIDE_ABBR[b] ? SIDE[SIDE_ABBR[b]] + ' stranu' : OEL[b] ? OEL[b][1] + ' stranu' : 'stranu: ' + b); }],
    [/^(Odd|Even|Left|Right) side\b/, (_, s) => cap(OEL[s][0]) + ' strana'],
    [/\((Odd|Even|Left|Right) side\)/g, (_, s) => `(${OEL[s][0]} strana)`], [new RegExp(`\\((${SIDES}) side\\)`, 'g'), (_, s) => `(${SIDE[s]} strana)`],
    [new RegExp(`\\b(${SIDES}) side(?: side)?\\b`, 'g'), (m, s, at, str) => ((at === 0 || /[·:]\s*$/.test(str.slice(0, at))) ? cap(SIDE[s]) : SIDE[s]) + ' strana'],
    [/\b(Odd|Even|Left|Right) side(?: side)?\b/g, (m, s, at, str) => ((at === 0 || /[·:]\s*$/.test(str.slice(0, at))) ? cap(OEL[s][0]) : OEL[s][0]) + ' strana'],
    [/\b(NE|NW|SE|SW) side\b/g, (m, s) => SIDE[SIDE_ABBR[s]] + ' strana'],
    [new RegExp(`^(${SIDES})( ·|$)`), (_, s, rest) => cap(SIDE[s]) + ' strana' + rest],
    [/^(.+) side:$/, '$1:'],
    // house numbers and cross streets: "12 to 40 Vodičkova", "· Jindřišská to Washingtonova"
    [/^(\d+) to (\d+)(?= |$)/, '$1–$2'], [/^· (.+) to (.+)$/, '· $1 – $2'],
    [/ and (?=\d|(?:po|út|st|čt|pá|so|ne|zítra|dnes|v\u00a0noci|noc)(?![\p{L}]))/gu, ' a '],
    // a number of blocks or neighborhoods on the readable pages ("1,234 blocks")
    [/^([\d,]+) neighborhoods?$/, (_, n) => `${num(n)} ${pl(n, 'městská část', 'městské části', 'městských částí')}`],
    // a block's cross streets on the street pages, "Jindřišská to Washingtonova": two street names, capitalized; one, "At Jindřišská"
    // (a Czech street may start in lowercase: "náměstí Jana Palacha to Široká", "At most Legií"; a sentence, which ends on its
    // period, is never two streets: "Zkuste to znovu.")
    [/^At ([\p{L}0-9'].*)$/u, 'U křižovatky: $1'], [/^([\p{L}0-9'][^·;:,]*?) to ([\p{L}0-9'](?:[^·;:,]*[^.·;:,])?)$/u, '$1 – $2'],
  ];
  // last, on every text: a date's dot and a sentence's never double ("25. 12.." → "25. 12."); a number and its unit never part at
  // the end of a line ("1 500 Kč", "5 hodin"), nor a date's day and month; a range stays whole ("8:00–15:00", "po–pá": the en dash
  // is a break point); a one letter preposition or conjunction never ends a line (Czech typesetting: "v Praze", "a pak")
  const TYPESET = [
    [/(\d)\.\./g, '$1.'],
    [/(\d) (Kč|min|hodinu|hodiny|hodina|hodin|minutu|minuty|minut|dní|dny|den|úseků|úseky|úsek|ulicích|ulici|ulic|ulice|městských|městské|městská|měst|města|město|m)(?=$|[\s.,;:)])/g, `$1${NB}$2`],
    [/(\d)\. (\d{1,2})\./g, `$1.${NB}$2.`], [new RegExp(`(\\d)\\. (${Object.values(GEN).join('|')})(?![\\p{L}])`, 'gu'), `$1.${NB}$2`],
    [/([\p{L}\d])–([\p{L}\d])/gu, '$1\u2060–\u2060$2'],
    [/(^|[\s(„])([vzksuoaiVZKSUOAI]) /g, `$1$2${NB}`],
    [/(^|[\s(„])([vzksuoaiVZKSUOAI]) /g, `$1$2${NB}`],   // again, for two in a row ("a s otevřeným kódem", "i v neděli")
  ];

  // `next`: the text beside it (the card's fact "In" over a month is "Od": "Od dubna"); `fact`: it is a fact's label (FACT first);
  // `value`: it is a fact's value, under "Za" or "Končí za" (an hour then reads in the accusative: "1 hodinu"); `until`: it is the
  // verdict's headline under "Parkujte do" / "Zdarma do", whose day takes the genitive, whole ("do čtvrtka 8:00", "do noci z út na st")
  const MONTH_LIKE = new RegExp(`^(${MONTHS_RE}|${MONS}|${Object.values(GEN).join('|')}|${Object.values(NOM).join('|')})$`, 'i');
  const DAY_AT = new RegExp(`^(${DOWS}) (\\d{1,2})(?::(\\d{2}))?[\\s\\u00a0]?(AM|PM)$`), DAY_NIGHT = new RegExp(`^(${DOWS}) night$`);
  function cs(text, next, fact, value, until) {
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    const key = core.replace(/\u00a0/g, ' ');   // the page keeps a last word on its line with a no-break space ("leave the&nbsp;car.")
    let s, m;
    if (core === 'In' && MONTH_LIKE.test(String(next || '').trim())) s = 'Od';
    else if (until && (m = DAY_AT.exec(key))) s = `${DOW_GEN[m[1]]} ${h24(m[2], m[3], m[4])}`;
    else if (until && (m = DAY_NIGHT.exec(key))) s = 'noci ' + nightOf(m[1]);
    else if (fact && has(FACT, core)) s = FACT[core];
    else if (has(EXACT, core)) s = EXACT[core];
    else if (has(EXACT, key)) s = EXACT[key];
    else {
      s = value ? key.replace(/^1 hr\b/, '1 hodinu') : key;
      for (const [en, w] of PHRASES) if (s.includes(en)) s = s.split(en).join(w);
      for (const [re, rep] of RULES) s = s.replace(re, rep);
      if (/\u00a0\S+$/.test(core)) s = s.replace(/ (\S+)$/, NB + '$1');   // its last word kept on its line, as the page had it
    }
    for (const [re, rep] of TYPESET) s = s.replace(re, rep);
    return lead + s + tail;
  }
  const skip = (el) => !el || el.closest('script,style,noscript,.leaflet-tile-pane,[data-no-i18n]');
  const done = new WeakMap();   // node → the Czech it was given, so a re-render of the same text is translated again
  function translateText(n) {
    if (skip(n.parentElement)) return;
    if (done.get(n) === n.data) return;
    const p = n.parentElement, fl = p.classList.contains('fl') && p.nextElementSibling;   // the card's fact label, and its value
    // the verdict's headline under a kicker that ends on "until" (English still, or Czech by now)
    const v = p.classList.contains('head') && p.closest('.verdict'), k = v && v.querySelector('.kicker');
    const until = !!k && /^(?:Park until|Free until|Parkujte do|Zdarma do)$/.test(k.textContent.trim());
    const t = cs(n.data, fl ? fl.textContent : '', p.classList.contains('fl'), p.classList.contains('fv'), until);
    if (t !== n.data) n.data = t;
    done.set(n, n.data);
  }
  function translateAttrs(el) {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-tip']) {
      const v = el.getAttribute(a);
      // (set only when it changes: setting an attribute to the value it has is a mutation too, which wakes the observer again)
      if (v && has(ATTR, v.trim())) { if (ATTR[v.trim()] !== v) el.setAttribute(a, ATTR[v.trim()]); }
      // labels built with a value ("Switch to the East side", "Your car: …") go through the rules; any other label is left as it is
      else if (v && /\b(side|block|curb|parked|car|Pickup|Van|Taxi|Convertible|wagon|map|Map)\b/.test(v)) { const t = cs(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  function translateTree(rootEl) {
    if (rootEl.nodeType === 3) { translateText(rootEl); return; }
    if (rootEl.nodeType !== 1) return;
    translateAttrs(rootEl);
    const w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) translateText(n); else translateAttrs(n); }
  }

  // A copy of the page in this language at its own address (/<id>/<lang>, <html data-lang-fixed>: scripts/cities/city-page-lang.mjs)
  // always shows it, whatever the device remembers or the browser speaks; its language item remembers English and opens the English
  // page (the hreflang en link) instead of reloading this one. A page without the marker is as before.
  const fixed = () => { try { return document.documentElement.getAttribute('data-lang-fixed') != null; } catch (_) { return false; } };
  function langOf() {
    if (fixed()) return 'cs';
    let v = ''; try { v = localStorage.getItem('curbLang') || ''; } catch (_) {}
    if (v === 'cs' || v === 'en') return v;
    // Czech by default, as the French pages are French (owner pick 2026-12-13): English only for a browser whose first
    // language is English. Never the IP: it says where someone is, not what they read.
    return /^en\b/i.test(navigator.language || '') ? 'en' : 'cs';
  }
  function setLang(v) {
    try { localStorage.setItem('curbLang', v); } catch (_) {}
    if (fixed()) { const a = document.querySelector('link[rel="alternate"][hreflang="en"]'); location.href = a ? new URL(a.href).pathname : '/'; return; }   // its path: the page's own origin, never curb.guide from a preview
    location.reload();
  }
  let on = false;

  // the city's own sentences, [english, czech], longest first (so a sentence wins over a word inside it)
  function addPhrases(words) {
    for (const [en, w] of words || []) if (en && w && !PHRASES.some(([e]) => e === en)) PHRASES.push([en, w]);
    PHRASES.sort((a, b) => b[0].length - a[0].length);
  }
  // `opts.read`: a readable page (/<id>/about, /<id>/n), whose language item is a link by its breadcrumb, and whose title and
  // description are read in Czech too
  function startI18n(words, opts = {}) {
    addPhrases(words);
    on = langOf() === 'cs';
    if (on) document.documentElement.lang = 'cs';
    const run = () => {
      // the ⓘ menu's language item names the other language, in that language
      const item = document.getElementById('imLang');
      if (item) {
        const b = item.querySelector('.im-tx b'), s = item.querySelector('.im-tx small');
        if (b) b.textContent = on ? 'English' : 'Čeština';
        if (s) s.textContent = on ? 'See the map in English' : 'Zobrazit mapu v\u00a0češtině';
        item.onclick = () => setLang(on ? 'en' : 'cs');
      }
      if (opts.read) {
        const crumbs = document.querySelector('.crumbs');
        if (crumbs && !document.getElementById('langLink')) {
          const a = document.createElement('a');
          a.id = 'langLink'; a.href = '#'; a.lang = on ? 'en' : 'cs'; a.setAttribute('data-no-i18n', '');
          a.textContent = on ? 'In English' : 'Česky'; a.style.marginLeft = 'auto';
          a.onclick = (e) => { e.preventDefault(); setLang(on ? 'en' : 'cs'); };
          crumbs.appendChild(a);
        }
      }
      if (!on) return;
      if (opts.read) {
        document.title = cs(document.title.replace(/ \| CURB$/, '')) + ' | CURB';
        const d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', cs(d.getAttribute('content')));
      }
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

  // The page's texts that never reach the screen's DOM (the share sheet, a calendar event), in Czech while the page is
  const text = (t) => (on ? cs(String(t)) : t);
  const api = { cs, startI18n, addPhrases, text, on: () => on, now: () => new Date() };
  Object.assign(root, { CURB_CS: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
