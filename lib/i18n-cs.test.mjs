// lib/i18n-cs.js: the Czech a city page shows (Prague), from the English the page builds, and its readable pages.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import { El, parse, words } from './fixtures/city-page-vm.mjs';

let t, raw, L;
// the words with plain spaces and no word joiners; `raw` keeps the no-break spaces and joiners that hold "1 500 Kč" and "8:00–15:00"
// on a line
beforeAll(async () => {
  await import('./i18n-cs.js');
  L = globalThis.CURB_CS;
  L.now = () => new Date('2026-12-15T12:00:00Z');
  raw = L.cs;
  t = (...a) => raw(...a).replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
});

// English a person would read, with Czech's own words left alone ("to", "by", "a", "ne" are Czech; "min" too)
const ENGLISH = /(?<![\p{L}\d])(the|and|you|your|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|parking|until|next|night|every|weeks?|days?|AM|PM|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|license|fetched|on|odd|even|dates?|paid|pay|hours?|now|tonight|tomorrow|today|sides?|hr|ping|alert|Restricted|Sweeping|Ends|Click|details|Heads-up|truck|shortly|Permit|holders|only|then|week)(?![\p{L}\d])/iu;
const NAMES = /\b[\w-]+(?:\.[\w-]+)*\.(?:cz|eu|com|org|net|guide|dk)\b|\bCURB\b|OpenStreetMap|Protomaps|GitHub|App Store|App Storu|Google Play|Google|Safari|iPhone|iPhonu|iOS|Android|Apple|curb\.guide|Instagram|\bMIT\b|San Francisc\w*|\.ics|CC BY[^ ]*/g;
const english = (x) => ENGLISH.test(x.replace(NAMES, ''));

describe('Czech', () => {
  it('translates the fixed strings, keeping the spaces around them', () => {
    expect(t('Park until')).toBe('Parkujte do');
    expect(t('  Show me the map ')).toBe('  Zobrazit mapu ');
    expect(t('Other side')).toBe('Druhá strana');
    expect(t('STREET CLEANING')).toBe('ČIŠTĚNÍ KOMUNIKACE');
    expect(t('Sweep alerts')).toBe('Upozornění');
    expect(t('Neighborhoods')).toBe('Městské části');
    expect(t('Restricted')).toBe('Zákaz zastavení');
    expect(t('Sweeping now')).toBe('Probíhá čištění');
    expect(t('Sweeps')).toBe('Čištění');
    expect(t('Posted sign')).toBe('Řiďte se značením');
    expect(t('No parking')).toBe('Zákaz stání');
    expect(t('No parking', '', true)).toBe('Zákaz');   // a fact's label, a narrow column
    expect([t('Other side', '', true), t('Other sides', '', true), t('Other side')]).toEqual(['Naproti', 'Ostatní', 'Druhá strana']);   // "DRUHÁ STRANA" ran past its column
    expect(t('No stopping')).toBe('Zákaz zastavení');
    // a key the page keeps on its line with a no-break space reads the same
    expect(t('We\'ll ping you about 10 minutes before it\u00a0ends')).toBe(t('We\'ll ping you about 10 minutes before it ends'));
  });
  it('never says the reader\'s gender: the car is moved, the car stands somewhere', () => {
    expect(t('I moved my car')).toBe('Auto je přeparkované');
    expect(t('Moved your car?')).toBe('Je auto přeparkované?');
    expect(t('Where you parked: Vodičkova')).toBe('Kde stojí vaše auto: Vodičkova');
    expect(t('Found you.')).toBe('Poloha nalezena.');
    expect(t('I parked on Vodičkova, Odd side. Next sweep Tue 4/7, 8AM to 3PM.')).toBe('Auto stojí v ulici Vodičkova, lichá strana. Další čištění út 7. 4., 8:00–15:00.');
    const all = ['I moved my car', 'You moved your car: no more pings this sweep', 'Tap the curb where you parked, then', 'Parking spot cleared. CURB will alert you where you park next.',
      'Can\'t find your location right now. Try again, or tap where you parked.', 'Share where I parked', 'Already a Home Screen app? Make sure you opened it from the icon (not Safari), then try again.']
      .map((x) => t(x)).join(' ');
    // a gendered past tense of the reader: zaparkoval/a, přeparkoval/a, otevřel/a ... jste
    expect(all).not.toMatch(/(?:par|otevř|přeparkov|přesun)\p{L}*l[ao]?\s+jste|jste\s+\p{L}+l[ao]?\b|\b\p{L}+l\/a\b/u);
  });
  it('writes the 24 hour clock as TSK does: "8:00", "8:00–15:00", an end at midnight "24:00", "kolem 21:00"', () => {
    expect(t('Fri 12 to 6AM')).toBe('pá 0:00–6:00');
    expect(t('12 TO 6AM')).toBe('0:00–6:00');
    expect(t('8AM TO 3PM')).toBe('8:00–15:00');
    expect(t('1:30PM TO 6:30PM')).toBe('13:30–18:30');
    expect(t('7PM TO 12AM')).toBe('19:00–24:00');
    expect(t('Tue 9AM')).toBe('út 9:00');
    expect(t('Tue 1:30PM')).toBe('út 13:30');
    expect(t('Until 6AM')).toBe('Do 6:00');
    expect(t('Until 12AM')).toBe('Do 24:00');
    expect(t('Sweeping now · until 3PM')).toBe('Probíhá čištění · do 15:00');
    expect(t('No parking now · until 8PM')).toBe('Nyní zákaz stání · do 20:00');
    expect(t('1:30PM to 6:30PM · 2nd · in 3 days')).toBe('13:30–18:30 · 2. týden v měsíci · za 3 dny');
    expect(t('6AM to 9:30AM · 1st & 3rd · in 5 days')).toBe('6:00–9:30 · 1. a 3. týden v měsíci · za 5 dní');
    expect(t('8AM to 4PM · every week · in 3 days')).toBe('8:00–16:00 · každý týden · za 3 dny');
    expect(t('Pings you tonight 9 PM')).toBe('Upozorní vás dnes večer ve 21:00');
    expect(t('Pings you tomorrow 8 PM and Tue 12/22 7:30 AM')).toBe('Upozorní vás zítra ve 20:00 a út 22. 12. v 7:30');
    expect(raw('8AM TO 3PM')).toBe('8:00\u2060–\u206015:00');   // a range never breaks across lines
    expect(t('8 TO 20')).toBe('8–20');   // a paid badge on the 24 hour clock, as the zone's sign writes it
  });
  it('names a window from midnight by its night: "v noci z út na st", the date the morning\'s', () => {
    expect(t('Tue night')).toBe('noc z út na st');
    expect(t('Mon night')).toBe('noc z po na út');
    expect(t('Tue night 12/15 → Wed 12 to 6 AM')).toBe('v noci z út na st 16. 12., 0:00–6:00');
    expect(t('Thu night 12/24 → Fri 12 to 6 AM · tonight')).toBe('v noci ze čt na pá 25. 12., 0:00–6:00 · dnes v noci');
    expect(t('Wed night 12/16')).toBe('v noci ze st na čt 17. 12.');
    expect(t('Sat night 12/19')).toBe('v noci ze so na ne 20. 12.');
    // across a month and a year: the night of Thursday 31 December is the night into Friday 1 January
    expect(t('Thu night 12/31 → Fri 12 to 6 AM')).toBe('v noci ze čt na pá 1. 1., 0:00–6:00');
    expect(t('Sat night 1/31')).toBe('v noci ze so na ne 1. 2.');
    expect(t('Sun night 2/27')).toBe('v noci z ne na po 28. 2.');   // 2027 is no leap year
    expect(raw('Tue night')).toBe('noc z\u00a0út na\u00a0st');   // the verdict never leaves a day alone on a line
    expect(t('Move by Thu night')).toBe('Přeparkujte do noci ze čt na pá');
  });
  it('writes dates day first, as Czech does: "út 7. 4.", "7. dubna 2026"', () => {
    expect(t('Today · Sun Oct 18')).toBe('Dnes · ne 18. 10.');
    expect(t('Tue 12/15 · in 2 days')).toBe('út 15. 12. · za 2 dny');
    expect(t('FRI')).toBe('PÁ');
    expect(t('TUE')).toBe('ÚT');
    expect(t('Wed Nov 11 · 12° · Tap a curb for its rules')).toBe('st 11. 11. · 12° · Klepnutím na ulici zobrazíte pravidla');
    expect(t('DEC 25')).toBe('25. 12.');
    expect(t('Dec 15, 2026')).toBe('15. 12. 2026');
    expect(t('Thursday, January 1, 2026')).toBe('čtvrtek 1. ledna 2026');
    expect(t('Tuesday, April\u00a07,\u00a02026')).toBe('úterý 7. dubna 2026');
    expect(raw('Tue 4/7')).toBe('út 7.\u00a04.');   // a date's day and month stay on one line
    expect(t('Mon to Fri')).toBe('Po–pá');
  });
  it('words a listed date: the badge, the dates after it, the last one, and a side with none left', () => {
    expect(t('APR 21')).toBe('21. 4.');
    expect(t('NO MORE DATES')).toBe('BEZ TERMÍNU');   // the badge's two short lines, as the English "NO MORE / DATES"
    expect(t('then Apr 7 and Oct 5')).toBe('pak 7. 4. a 5. 10.');
    expect(t('8AM to 3PM · then Apr 7 and Oct 5 · in 9 days')).toBe('8:00–15:00 · pak 7. 4. a 5. 10. · za 9 dní');
    expect(t('8AM to 3PM · then Oct 13 · now')).toBe('8:00–15:00 · pak 13. 10. · nyní');
    expect(t('8AM to 3PM · the last date posted · now')).toBe('8:00–15:00 · poslední vyhlášený termín · nyní');
    expect(t('the last date posted')).toBe('poslední vyhlášený termín');
    expect([t('Schedule'), t('Posted sign')]).toEqual(['Harmonogram', 'Řiďte se značením']);   // the verdict of a side with no date left
    expect(t('South side · sweeps APR 21 8AM to 3PM')).toBe('Jižní strana · čištění 21. 4. 8:00–15:00');
    expect(t('Vodičkova (Jindřišská to Žitná): sweeps apr 21 8AM to 3PM')).toBe('Vodičkova (Jindřišská – Žitná): čištění 21. 4. 8:00–15:00');   // the share text
    // a side whose dates are over: the hover card and the share text
    expect(t('South side · sweeps NO MORE DATES 8AM to 3PM')).toBe('Jižní strana · čištění 8:00–15:00, bez termínu');
    expect(t('Vodičkova (Jindřišská to Žitná): sweeps no more dates 8AM to 3PM')).toBe('Vodičkova (Jindřišská – Žitná): čištění 8:00–15:00, bez termínu');
  });
  it('words the off season and a season the City swept past its dates', () => {
    expect(t('No sweeping until')).toBe('Bez čištění do');
    expect(t('April')).toBe('dubna');   // under "Bez čištění do"
    expect(t('Nov')).toBe('listopadu');   // the facts' short month
    expect(t('In', 'April')).toBe('Od');   // the fact over a month: "Od dubna"
    expect(t('In', 'Nov')).toBe('Od');
    expect(t('In', '6 days')).toBe('Za');
    expect(t('No sweeping until April · next Mon 4/5')).toBe('Bez čištění do dubna · další termín: po 5. 4.');
    expect(t('1:30PM to 6:30PM · 2nd · no sweeping until November')).toBe('13:30–18:30 · 2. týden v měsíci · bez čištění do listopadu');
    expect(t('Your car: no sweeping until April, next Mon 4/5. Open its side')).toBe('Vaše auto: bez čištění do dubna, další termín: po 5. 4. Otevřít jeho stranu');
    expect(t('Sweeping extended to')).toBe('Čištění prodlouženo do');
    expect(t('watch for posted signs')).toBe('sledujte dopravní značení');
    expect(t('To')).toBe('Do');
    expect(t('Dec 17')).toBe('17. 12.');
    expect(t('Sweeping extended to Dec 17 · watch for posted signs')).toBe('Čištění prodlouženo do 17. 12. · sledujte dopravní značení');
    expect(t('9AM to 11AM · every week · sweeping extended to Dec 17, watch for posted signs')).toBe('9:00–11:00 · každý týden · čištění prodlouženo do 17. 12., sledujte dopravní značení');
    expect(t('Swept April to November.')).toBe('Čištění od dubna do listopadu.');
  });
  it('counts by Czech plurals, the standard rule: 1, 2 to 4, then 5 and up (21 and 22 too)', () => {
    expect(['1 hr', '2 hr', '4 hr', '5 hr', '21 hr', '22 hr', '25 hr'].map((x) => t(x))).toEqual(['1 hodina', '2 hodiny', '4 hodiny', '5 hodin', '21 hodin', '22 hodin', '25 hodin']);
    expect(['in 1 hr', 'in 2 hr', 'in 5 hr', 'in 21 hr', 'in 22 hr'].map((x) => t(x))).toEqual(['za 1 hodinu', 'za 2 hodiny', 'za 5 hodin', 'za 21 hodin', 'za 22 hodin']);
    expect(['in 2 days', 'in 4 days', 'in 5 days', 'in 21 days', 'in 22 days', 'in 25 days'].map((x) => t(x))).toEqual(['za 2 dny', 'za 4 dny', 'za 5 dní', 'za 21 dní', 'za 22 dní', 'za 25 dní']);
    expect(['in 1 min', 'in 2 min', 'in 5 min', 'in 21 min', 'in 22 min'].map((x) => t(x))).toEqual(['za 1 minutu', 'za 2 minuty', 'za 5 minut', 'za 21 minut', 'za 22 minut']);
    expect(['1 day', '2 days', '6 days', '21 days', '22 days'].map((x) => t(x))).toEqual(['1 den', '2 dny', '6 dní', '21 dní', '22 dní']);
    expect(['1 block', '2 blocks', '5 blocks', '21 blocks', '22 blocks', '1,234 blocks'].map((x) => t(x))).toEqual(['1 úsek', '2 úseky', '5 úseků', '21 úseků', '22 úseků', '1 234 úseků']);
    expect(['1 block · 1 street', '3 blocks · 2 streets', '634 blocks · 198 streets'].map((x) => t(x))).toEqual(['1 úsek · 1 ulice', '3 úseky · 2 ulice', '634 úseků · 198 ulic']);
    expect(['1 neighborhood', '3 neighborhoods', '28 neighborhoods'].map((x) => t(x))).toEqual(['1 městská část', '3 městské části', '28 městských částí']);
    expect(['1 cities', '3 cities', '70 cities'].map((x) => t(x))).toEqual(['1 město', '3 města', '70 měst']);
    // the card's facts: a countdown under "Za" and "Končí za" reads in the accusative, "1 hodinu"
    expect([t('1 hr', '', false, true), t('1 hr 5 min', '', false, true), t('2 hr 5 min'), t('<1 hr')]).toEqual(['1 hodinu', '1 hodinu 5 min', '2 hodiny 5 min', 'méně než hodina']);
    expect([t('in 1 hr 12 min'), t('in under a minute'), t('tonight'), t('tomorrow night'), t('tomorrow')]).toEqual(['za 1 hodinu 12 minut', 'za méně než minutu', 'dnes v noci', 'zítra v noci', 'zítra']);
    expect(raw('5 hr')).toBe('5\u00a0hodin');   // a number and its unit never part
  });
  it('writes crowns after the amount: "40 Kč", "1 500 Kč", "2,50 Kč"', () => {
    expect(t('CZK 40')).toBe('40 Kč');
    expect(t('CZK 1,500')).toBe('1 500 Kč');
    expect(raw('CZK 1,500')).toBe('1\u00a0500\u00a0Kč');
    expect(t('CZK 2.50')).toBe('2,50 Kč');
    expect(t('A ticket is CZK 1,500, and on some streets the car can be towed.')).toBe('Pokuta je 1 500 Kč a v některých ulicích může být auto odtaženo.');
    expect(t('Not paying: a fine of up to CZK 1,500 on the spot.')).toBe('Not paying: a fine of up to 1 500 Kč on the spot.');   // a city's own sentence is its phrase
  });
  it('reads the paid card: the rate an hour, the longest stay, the hours from the side\'s rules', () => {
    expect(t('Paid parking')).toBe('Placené stání');
    expect(t('Until 8PM')).toBe('Do 20:00');
    expect([t('Free until'), t('Mon 8AM')]).toEqual(['Zdarma do', 'po 8:00']);
    expect(t('CZK 40 an hour')).toBe('40 Kč za hodinu');
    expect(t('CZK 20 to CZK 60 an hour · 2 hours max')).toBe('20–60 Kč za hodinu · max. 2 hodiny');
    expect(t('CZK 60 an hour · 1 hour max')).toBe('60 Kč za hodinu · max. 1 hodina');
    expect(t('CZK 60 an hour · 3 hours max')).toBe('60 Kč za hodinu · max. 3 hodiny');
    expect(t('CZK 30 an hour · 12 hours max')).toBe('30 Kč za hodinu · max. 12 hodin');
    expect(t('CZK 30 an hour · 22 hours max')).toBe('30 Kč za hodinu · max. 22 hodin');
    expect(t('CZK 30 an hour · 90 min max')).toBe('30 Kč za hodinu · max. 90 min');
    expect(t('Daily, all day')).toBe('Denně, celý den');
    expect(t('Mon to Fri, 8AM to 8PM · Saturday, 8AM to 6PM')).toBe('Po–pá, 8:00–20:00 · sobota, 8:00–18:00');
    expect(t('Mon to Fri, 12AM to 12AM · Sunday, 8PM to 12AM')).toBe('Po–pá, 0:00–24:00 · neděle, 20:00–24:00');
    // a whole day reads "all day" on the card (city-page.mjs), Praha 5's week from Sunday 20:00 to Friday 20:00
    expect(t('Mon to Thu, all day · Friday, 12AM to 8PM · Sunday, 8PM to 12AM')).toBe('Po–čt, celý den · pátek, 0:00–20:00 · neděle, 20:00–24:00');
    // paid hours that run on past midnight end on another day: "Do pátku 20:00", "Do středy 6:00", and a day's 12AM is its start
    expect([t('Until Fri 8PM'), t('Until Wed 6AM'), t('Until Sat 12AM'), t('Until 12AM')]).toEqual(['Do pátku 20:00', 'Do středy 6:00', 'Do soboty 0:00', 'Do 24:00']);
    expect([t('Mon to Sat'), t('Daily'), t('Saturday'), t('Any time'), t('24 H'), t('PAID')]).toEqual(['Po–so', 'Denně', 'Sobota', 'Kdykoli', '0–24', 'PLACENÉ']);
    expect([t('Permit holders only'), t('Permit only'), t('Permit holders only, any time'), t('PERMIT HOLDERS')])
      .toEqual(['Jen s parkovacím oprávněním', 'Oprávnění', 'Vždy jen s parkovacím oprávněním', 'OPRÁVNĚNÍ']);
    expect([t('Free all day'), t('No parking, any time'), t('No parking or stopping, any time')]).toEqual(['Zdarma celý den', 'Trvalý zákaz stání', 'Trvalý zákaz zastavení']);
  });
  it('words a time limited side: its stay while the limit holds, the card\'s disc, the timer\'s chip', () => {
    expect([t('Time limit'), t('TIME LIMIT'), t('Parking disc')]).toEqual(['Omezená doba stání', 'OMEZENÁ DOBA', 'Parkovací kotouč']);
    expect([t('Free for 3 hours'), t('Free for 1 hour'), t('Free for 15 min')]).toEqual(['Zdarma na 3 hodiny', 'Zdarma na 1 hodinu', 'Zdarma na 15 min']);
    // after "do" a day is whole, in the genitive: "do po" would read "after", "do ne" "not"
    expect([t('Until 2:40PM'), t('Until Thu 8AM'), t('Until Mon 9:30AM')]).toEqual(['Do 14:40', 'Do čtvrtka 8:00', 'Do pondělí 9:30']);
    expect([t('Move by Mon 8AM'), t('Your car: move by Sun 8AM, in 3 days. Open its side')]).toEqual(['Přeparkujte do pondělí 8:00', 'Vaše auto: přeparkujte do neděle 8:00, za 3 dny. Otevřít jeho stranu']);
    expect(t('Parking disc · 3 hours max')).toBe('Parkovací kotouč · max. 3 hodiny');
    expect([t('3 hr limit'), t('Until 2:40 PM')]).toEqual(['limit 3 hodiny', 'Do 14:40']);
    expect(t('Time limit Mon to Fri 8 AM to 10 PM')).toBe('Omezená doba stání po–pá 8:00–22:00');   // a street page's side
  });
  it('names the sides as the data does: "Severní strana", "lichá strana", "obě strany"', () => {
    expect([t('North side'), t('Southeast side'), t('Odd side'), t('Even side'), t('Both sides')]).toEqual(['Severní strana', 'Jihovýchodní strana', 'Lichá strana', 'Sudá strana', 'Obě strany']);
    expect(t('Southeast side · every week')).toBe('Jihovýchodní strana · každý týden');
    expect([t('Switch to the West side'), t('Switch to the Odd side side'), t('Switch to the other side')]).toEqual(['Přepnout na západní stranu', 'Přepnout na lichou stranu', 'Přepnout na druhou stranu']);
    expect(t('Also on for Vodičkova, North side side · Žitná, Northeast side side')).toBe('Zapnuto také pro: Vodičkova, severní strana · Žitná, severovýchodní strana');
    expect([t('North side:'), t('Odd side:'), t('Both sides:')]).toEqual(['Severní strana:', 'Lichá strana:', 'Obě strany:']);
  });
  it('names the year\'s holidays as Czech law does', () => {
    for (const [en, cs] of [['New Year\'s Day', 'Nový rok'], ['Good Friday', 'Velký pátek'], ['Easter Monday', 'Velikonoční pondělí'], ['Labour Day', 'Svátek práce'],
      ['Victory Day', 'Den vítězství'], ['Saints Cyril and Methodius Day', 'Den slovanských věrozvěstů Cyrila a Metoděje'], ['Jan Hus Day', 'Den upálení mistra Jana Husa'],
      ['Czech Statehood Day', 'Den české státnosti'], ['Independent Czechoslovak State Day', 'Den vzniku samostatného československého státu'],
      ['Struggle for Freedom and Democracy Day', 'Den boje za svobodu a demokracii'], ['Christmas Eve', 'Štědrý den'], ['Christmas Day', '1. svátek vánoční'],
      ['St Stephen\'s Day', '2. svátek vánoční']]) expect(t(en)).toBe(cs);
    expect(t('Today is Jan Hus Day: paid curbs are free.')).toBe('Dnes je Den upálení mistra Jana Husa: placené stání je zdarma.');
  });
});

/* A side while it is being swept or its no parking hours are on, in every place sweep-window-words.test.mjs reads on Prague's page:
   the verdict, the facts, the schedule line, the other side's row and badge, the hover card, the car pill and its label, and the
   toast of turning its alerts on. The page's English for each, as index.html builds it, and none of the words that test fails on. */
describe('a side inside its window', () => {
  const WINDOW_ENGLISH = /\b(Restricted|Sweeping|sweeping|Sweeps|sweeps|sweep|now|until|Until|Ends|Other|side|Fine|Tickets?|Ticketed|every|week|then|Click|details|alerts?|Alerts?|Your|The|car|its|Open|Heads-up|night|before|truck|ping|set|Move|move|shortly|tonight|tomorrow|No|parking|Permit|holders|only|hr|AM|PM|to|and|for|in)\b/g;
  const places = {
    verdict: [['Restricted', 'Zákaz zastavení'], ['Sweeping now', 'Probíhá čištění'], ['No parking', 'Zákaz stání'], ['Until 8PM', 'Do 20:00'],
      ['Permit holders only', 'Jen s parkovacím oprávněním'], ['Until 6PM', 'Do 18:00']],
    facts: [['Sweeps', 'Čištění'], ['Tue 8AM to 3PM', 'út 8:00–15:00'], ['Tue 9 to 11AM', 'út 9:00–11:00'], ['Wed 12 to 6AM', 'st 0:00–6:00'], ['Ends in', 'Končí za'],
      ['6 hr 53 min', '6 hodin 53 min'], ['53 min', '53 min'], ['Fine', 'Pokuta'], ['CZK 1,500', '1 500 Kč'], ['Other side', 'Druhá strana'], ['Other sides', 'Další strany'],
      ['Tue 9AM', 'út 9:00'], ['Tue night', 'noc z út na st']],
    schedule: [['8AM to 3PM · then Apr 21 and Oct 13 · now', '8:00–15:00 · pak 21. 4. a 13. 10. · nyní'], ['9AM to 11AM · every week · now', '9:00–11:00 · každý týden · nyní'],
      ['Wed 12 to 6 AM · every week · now', 'st 0:00–6:00 · každý týden · nyní'], ['8AM to 8PM · no parking · now', '8:00–20:00 · zákaz stání · nyní']],
    'other side': [['APR 21', '21. 4.'], ['TUE', 'ÚT'], ['8AM TO 3PM', '8:00–15:00'], ['9 TO 11AM', '9:00–11:00'], ['12 TO 6AM', '0:00–6:00'], ['STREET CLEANING', 'ČIŠTĚNÍ KOMUNIKACE'],
      ['NO PARKING', 'ZÁKAZ STÁNÍ'], ['North side · every week', 'Severní strana · každý týden'], ['Sweeping now · until 3PM', 'Probíhá čištění · do 15:00'],
      ['No parking now · until 8PM', 'Nyní zákaz stání · do 20:00'], ['Tue 12/22 · in 7 days', 'út 22. 12. · za 7 dní'], ['Mon night 12/21 · tomorrow night', 'v noci z po na út 22. 12. · zítra v noci']],
    'hover card': [['Sweeping now', 'Probíhá čištění'], ['No parking until 8PM', 'Zákaz stání do 20:00'], ['12 to 40 Vodičkova', '12–40 Vodičkova'], ['· Jindřišská to Žitná', '· Jindřišská – Žitná'],
      ['North side · sweeps APR 21 8AM to 3PM', 'Severní strana · čištění 21. 4. 8:00–15:00'], ['North side · sweeps TUE 9AM to 11AM', 'Severní strana · čištění út 9:00–11:00'],
      ['South side · no parking TUE 8AM to 8PM', 'Jižní strana · zákaz stání út 8:00–20:00'], ['Sweeping now · until 3PM', 'Probíhá čištění · do 15:00'],
      ['Click for details & alerts', 'Kliknutím zobrazíte podrobnosti a upozornění']],
    'car pill': [['Your car', 'Vaše auto'], ['The car', 'Auto'], ['Sweeping now', 'Probíhá čištění'], ['No parking now', 'Nyní zákaz stání'], ['now', 'nyní']],
    'car pill label': [['Your car: sweeping now. Open its side', 'Vaše auto: probíhá čištění. Otevřít jeho stranu'], ['The car: no parking now. Open its side', 'Auto: nyní zákaz stání. Otevřít jeho stranu'],
      ['The car: permit holders only now. Open its side', 'Auto: nyní jen s parkovacím oprávněním. Otevřít jeho stranu']],
    toast: [['Sweep alert set for Zubatého, next sweep Tue 4/13. Heads-up the night before, plus ~30 min before the truck.', 'Upozornění zapnuto: Zubatého, další čištění út 13. 4. Upozorníme vás večer předem a asi 30 minut před začátkem.'],
      ['Sweep alert set for Zubatého, next sweep Tue 4/13. We\'ll ping you ~30 min before.', 'Upozornění zapnuto: Zubatého, další čištění út 13. 4. Upozorníme vás asi 30 minut předem.'],
      ['Sweep alert set for Zubatého, next sweep Wed night 12/16. We\'ll ping you ~9 PM that night to move it.', 'Upozornění zapnuto: Zubatého, další čištění v noci ze st na čt 17. 12. Ten večer kolem 21:00 vás upozorníme, ať přeparkujete.'],
      ['Sweep alert set for Zubatého. We\'ll ping you ~9 PM tonight to move it.', 'Upozornění zapnuto: Zubatého. Dnes kolem 21:00 vás upozorníme, ať přeparkujete.'],
      ['Sweep alert set for Zubatého. We\'ll ping you ~9 PM tomorrow night to move it.', 'Upozornění zapnuto: Zubatého. Zítra kolem 21:00 vás upozorníme, ať přeparkujete.'],
      ['Sweep alert set for Zubatého. We\'ll ping you ~9 PM Thu night 12/24 to move it.', 'Upozornění zapnuto: Zubatého. Ve čt 24. 12. kolem 21:00 vás upozorníme, ať přeparkujete.'],
      ['Sweep alert set for Zubatého. We\'ll ping you ~9 PM the night before to move it.', 'Upozornění zapnuto: Zubatého. Večer předem kolem 21:00 vás upozorníme, ať přeparkujete.'],
      ['Sweep alert set for Zubatého. We\'ll ping you shortly to move it.', 'Upozornění zapnuto: Zubatého. Brzy vás upozorníme, ať přeparkujete.']],
  };
  for (const [place, pairs] of Object.entries(places)) {
    it(place, () => {
      for (const [en, cs] of pairs) {
        const x = t(en);
        expect(x, en).toBe(cs);
        expect(x.match(WINDOW_ENGLISH), en).toBeNull();
      }
    });
  }
  it('the hover card writes a weekday as a weekday, before its hours, as the sign badge does', () => {
    for (const d of ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']) {
      const word = t(d).toLowerCase(), line = t(`North side · sweeps ${d} 9AM to 11AM`), at = line.toLowerCase().indexOf(word + ' ');
      expect(at >= 0 && at < line.search(/\d/), `${d}: ${line}`).toBe(true);
    }
  });
});

describe('the page\'s other lines', () => {
  it('reads the alerts panel, the menu and the alert button', () => {
    expect(t('Next sweep Tue 12/22, 9AM to 11AM · in 7 days')).toBe('Další čištění út 22. 12., 9:00–11:00 · za 7 dní');
    expect([t('1 of 5'), t('5 of 5 alerts in use'), t('On · normal'), t('2 on · Normal'), t('None on yet')]).toEqual(['1 z 5', 'Využito 5 z 5 upozornění', 'Zapnuto · běžná', '2 zapnutá · běžná', 'Zatím žádná']);
    expect(t('No more pings before this sweep')).toBe('Před tímto čištěním už žádné upozornění nepřijde');
    expect(t('You moved your car: no more pings this sweep')).toBe('Auto je přeparkované: k tomuto čištění už žádné upozornění nepřijde');
    expect(t('No Wed sweeping on these blocks. Tap "All" to reset.')).toBe('V těchto úsecích se ve středu nečistí. Klepnutím na „Vše“ filtr zrušíte.');
    expect(t('Open the Brno map')).toBe('Otevřít mapu města Brno');
  });
  it('reads the "I moved my car" banner\'s answers', () => {
    expect(t('Got it. No more alerts for Vodičkova (North side) this sweep. Next sweep: Tue 1/12, 1:30 PM.'))
      .toBe('Rozumím. Vodičkova (severní strana): k tomuto čištění už další upozornění nepřijdou. Další čištění: út 12. 1., 13:30.');
    expect(t('You\'re set. Next sweep: Tue 12/8, 9 AM.')).toBe('Hotovo. Další čištění: út 8. 12., 9:00.');
    expect(t('Undone. Alerts stay on for Vodičkova (Odd side).')).toBe('Vráceno. Upozornění zůstávají zapnutá: Vodičkova (lichá strana).');
    expect(t('That sweep is over. Alerts stay on for the next one.')).toBe('Toto čištění už skončilo. Upozornění zůstávají zapnutá na další.');
    expect(t('Parking spot cleared. CURB will alert you where you park\u00a0next.')).toBe('Místo parkování je smazané. CURB vás upozorní tam, kde zaparkujete příště.');
  });
  it('reads the parking timer', () => {
    expect([t('Parking timer'), t('Start a timer'), t('Paid until'), t('Stop'), t('+30 min')]).toEqual(['Časovač parkování', 'Spustit časovač', 'Zaplaceno do', 'Zastavit', '+30 min']);
    expect([t('Timer · 2 hr'), t('Timer · paid until'), t('Ends 3:40 PM'), t('Ends Tue 8 AM'), t('in 1 hr 12 min')]).toEqual(['Časovač · 2 hodiny', 'Časovač · zaplaceno do', 'Konec v 15:40', 'Konec v úterý v 8:00', 'za 1 hodinu 12 minut']);
    expect(t('Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Časovač běží: konec v 15:40. Asi 10 minut předem vás upozorníme.');
    expect(t('Timer extended: ends 8:10 PM. We\'ll ping you about 10 minutes before.')).toBe('Časovač je prodloužený: konec ve 20:10. Asi 10 minut předem vás upozorníme.');
    expect(t('Starting one here replaces your timer on Vodičkova, which ends Tue 8 AM.')).toBe('Spuštěním tady nahradíte časovač v ulici Vodičkova, který končí v úterý v 8:00.');
    expect(t('Starting one here replaces your timer on Masarykovo nábřeží, which ends 3:40 PM.')).toBe('Spuštěním tady nahradíte časovač na Masarykově nábřeží, který končí v 15:40.');
  });
  it('words the texts that leave the page: the share sheet and a calendar event', () => {
    expect(t('🧹 Move car: street sweeping (Vodičkova)')).toBe('🧹 Přeparkujte auto: čištění ulice (Vodičkova)');
    expect(t('Street sweeping starts now. Move your car.')).toBe('Čištění právě začíná. Přeparkujte auto.');
    expect([t('Block:'), t('Move your car in 30 min')]).toEqual(['Úsek:', 'Přeparkujte auto do 30 minut']);
    expect(t('Vodičkova (Jindřišská to Žitná): sweeps Thu 12AM to 6AM')).toBe('Vodičkova (Jindřišská – Žitná): čištění čt 0:00–6:00');
    expect(t('I parked on Vodičkova (Jindřišská to Žitná), North side side. Next sweep Wed night 12/23 → Thu 12 to 6 AM.'))
      .toBe('Auto stojí v ulici Vodičkova (Jindřišská – Žitná), severní strana. Další čištění v noci ze st na čt 24. 12., 0:00–6:00.');
    // a square or an embankment takes "na", its adjective declined
    expect(['Václavské náměstí', 'Karlovo náměstí', 'náměstí Míru', 'Palackého náměstí', 'Hořejší nábřeží', '17. listopadu'].map((s) => t(`I parked on ${s}, Odd side.`)))
      .toEqual(['Auto stojí na Václavském náměstí, lichá strana.', 'Auto stojí na Karlově náměstí, lichá strana.', 'Auto stojí na náměstí Míru, lichá strana.',
        'Auto stojí na Palackého náměstí, lichá strana.', 'Auto stojí na Hořejším nábřeží, lichá strana.', 'Auto stojí v ulici 17. listopadu, lichá strana.']);
    expect(L.text('Block:')).toBe('Block:');   // English while the page is English
  });
});

describe('the readable pages\' sentences', () => {
  it('declines Prague where a rule knows the case, and its districts: "v Praze", "mapa Prahy", "v Praze 6"', () => {
    L.addPhrases([['Prague', 'Praha']]);
    expect(t('Prague Street Parking Rules and Hours')).toBe('Pravidla a hodiny parkování v Praze');
    expect(t('Parking rules in Prague, block by block: where and when you pay, no parking hours, fines, the 2026 and 2027 holidays, and free alerts.'))
      .toBe('Pravidla parkování v Praze, úsek po úseku: kde a kdy se platí, zákazy stání, pokuty, svátky v letech 2026 a 2027 a upozornění zdarma.');
    expect(t('Parking rules in Prague')).toBe('Pravidla parkování v Praze');
    expect(t('Do you pay to park in Prague today?')).toBe('Platí se dnes v Praze za parkování?');
    expect(t('Open the Prague map →')).toBe('Otevřít mapu Prahy →');
    expect(t('Open Prague on the map →')).toBe('Otevřít Prahu na mapě →');
    expect(t('You\'re on Prague\'s map.')).toBe('Jste na mapě Prahy.');
    expect(t('Prague parking rules by neighborhood')).toBe('Pravidla parkování v Praze podle městských částí');
    expect(t('Prague, Czech Republic')).toBe('Praha, Česko');
    expect(t('Praha 6 parking rules')).toBe('Pravidla parkování v Praze 6');
    expect(t('Praha 6 Parking Rules, Prague')).toBe('Pravidla parkování v Praze 6');
    expect(t('Praha 6 parking rules: streets A to K')).toBe('Pravidla parkování v Praze 6: ulice A–K');
    expect(t('Praha 6 Parking Rules, Prague: Streets O to Z')).toBe('Pravidla parkování v Praze 6: ulice O–Z');   // a district's page in two: each its title
    expect(t('Prague parking rules map: dny blokového čištění a zóny placeného stání v každé ulici on every block, with alerts'))
      .toBe('Mapa parkování v Praze: dny blokového čištění a zóny placeného stání v každé ulici, s upozorněními');   // the map's heading, its tagline Czech by now
    expect(t('Parking rules in Prague by neighborhood: 28 neighborhoods, 10,762 blocks, each street block by block with each side\'s days and hours. Free map with alerts.'))
      .toBe('Pravidla parkování v Praze podle městských částí: 28 městských částí, 10 762 úseků, každá ulice úsek po úseku s dny a hodinami každé strany. Mapa zdarma s upozorněními.');
    expect(t('The rule in Prague.')).toBe('Pravidla v Praze.');
    expect(t('Open Praha 6 on the map →')).toBe('Otevřít Prahu 6 na mapě →');
    expect(t('Neighborhoods around Praha 6.')).toBe('Městské části v okolí Prahy 6.');
    expect(t('Vinohrady parking rules')).toBe('Pravidla parkování: Vinohrady');   // another place stays as written
    expect(t('You\'re outside Prague, in Brno.')).toBe('Nejste v Praze, ale ve městě Brno.');
    expect(t('You\'re outside Prague, and this map only covers Prague. Search a street or tap a curb.')).toBe('Nejste v Praze a tato mapa pokrývá jen Prahu. Vyhledejte ulici, nebo klepněte na stranu ulice.');
    expect(t('You\'re in Brno.')).toBe('Jste ve městě Brno.');
    expect(t('No matching Prague street. Try an address like “Vodičkova 20”.')).toBe('V Praze taková ulice není. Zkuste zadat adresu, třeba „Vodičkova 20“.');
  });
  it('reads the about page: today\'s answer, the questions, the holidays, the sources', () => {
    expect(t('Today, Friday, December 18, is not a holiday: paid curbs charge in their posted hours. Tap your curb on the map for its hours.'))
      .toBe('Dnes, pátek 18. prosince, není svátek: placené stání se platí v hodinách uvedených na značce. Hodiny zjistíte klepnutím na svou stranu ulice v mapě.');
    expect(t('Today is Christmas Eve: paid curbs are free. No parking hours are off too.')).toBe('Dnes je Štědrý den: placené stání je zdarma. Zákazy stání také neplatí.');
    expect(t('At a paid curb, in the hours it posts: tap your curb on the map for them. Paid curbs are free on the City\'s holidays. No parking hours stop on them.'))
      .toBe('U placeného stání v hodinách uvedených na značce: hodiny zjistíte klepnutím na svou stranu ulice v mapě. Ve svátky je placené stání zdarma. Zákazy stání ve svátky neplatí.');
    expect(t('Today, Tuesday, December 15, is not a holiday: street cleaning runs on the posted schedule. Tap your curb on the map for your side.'))
      .toBe('Dnes, úterý 15. prosince, není svátek: čištění probíhá podle vyhlášeného harmonogramu. Svou stranu najdete klepnutím na ulici v mapě.');
    expect(t('Today is Christmas Day: no street cleaning.')).toBe('Dnes je 1. svátek vánoční: čištění se nekoná.');
    expect([t('Is a blank street free?'), t('Can CURB remind me?'), t('The rules, in plain words.')]).toEqual(['Je parkování v ulici bez barvy zdarma?', 'Může mě CURB upozornit?', 'Pravidla v kostce.']);
    expect(t('Today, Friday, December 18, is outside the street cleaning season (April to November).')).toBe('Dnes, pátek 18. prosince, je mimo sezónu čištění (duben–listopad).');
    expect(t('Yes. Tap your curb on the map, then turn on alerts. Upozornění chodí večer předem. On iPhone, add the map to your Home Screen first.'))
      .toBe('Ano. Klepněte na svou stranu ulice v mapě a zapněte upozornění. Upozornění chodí večer předem. Na iPhonu si nejdřív přidejte mapu na plochu.');
    expect(t('. CURB started in San Francisco; the Prague map is built on the City of Prague\'s open data.')).toBe('. CURB vznikl v San Franciscu; zdroj dat pro mapu Prahy: otevřená data hlavního města Prahy.');
    expect(t('License: CC BY 4.0 · fetched Dec 15, 2026')).toBe('Licence: CC BY 4.0 · staženo 15. 12. 2026');
    expect(['City page', 'TSK page', 'Law'].map((l) => t(`License: ${l} · fetched Dec 18, 2026`))).toEqual(['Licence: stránka města · staženo 18. 12. 2026',
      'Licence: stránka TSK · staženo 18. 12. 2026', 'Licence: zákon · staženo 18. 12. 2026']);
    expect(t('Free & open source. Built on the City\'s open data. The posted sign is always the final word.')).toBe('Zdarma a s otevřeným kódem. Zdroj dat: otevřená data města. Poslední slovo má vždy značení na místě.');
    expect(raw('Zdarma a s otevřeným kódem.')).toBe('Zdarma a\u00a0s\u00a0otevřeným kódem.');   // two one-letter words in a row both keep their line
    expect(t('Schedules from the City of Prague\'s open data, as CURB\'s map has them (built Dec 15, 2026). Neighborhoods:'))
      .toBe('Harmonogramy: otevřená data hlavního města Prahy, jak je má mapa CURB (sestaveno 15. 12. 2026). Městské části:');
    expect(t('All 28 neighborhoods, A to Z')).toBe('Všech 28 městských částí od A do Z');
    expect(t('Each block on the map, by neighborhood, with its cross streets and each side\'s rule and hours:')).toBe('Každý úsek na mapě podle městských částí, s příčnými ulicemi, pravidlem a hodinami každé strany:');
  });
  it('reads the street pages: their lead, the cross streets, each side\'s rules as the signs say them', () => {
    expect(t('1,847 blocks on 412 streets in Praha 6 are on the map. Every one is below, street by street: the cross streets, then each side\'s rule and hours. A ticket is CZK 1,500, and on some streets the car can be towed.'))
      .toBe('Na mapě: 1 847 úseků na 412 ulicích v Praze 6. Všechny najdete níže, ulice po ulici: příčné ulice, pak pravidlo a hodiny každé strany. Pokuta je 1 500 Kč a v některých ulicích může být auto odtaženo.');
    expect(t('Parking rules in Praha 6, Prague: 1,847 blocks on 412 streets, block by block, with each side\'s days and hours. A ticket is CZK 1,500. Free map with alerts.'))
      .toBe('Pravidla parkování v Praze 6: 1 847 úseků na 412 ulicích, úsek po úseku, s pravidlem a hodinami každé strany. Pokuta je 1 500 Kč. Mapa zdarma s upozorněními.');
    expect([t('Jindřišská to Václavské náměstí'), t('At Jindřišská'), t('Nos. 1 to 20'), t('No. 5'), t('Via Ragazzi del \'99 to Via Ugo Corsi')])
      .toEqual(['Jindřišská – Václavské náměstí', 'U křižovatky: Jindřišská', 'Č. 1–20', 'Č. 5', 'Via Ragazzi del \'99 – Via Ugo Corsi']);
    // a Czech street may start in lowercase, or be one letter long; a sentence is never two streets
    expect([t('náměstí Jana Palacha to Široká'), t('At most Legií'), t('Starodejvická to w'), t('Zkuste to znovu.')])
      .toEqual(['náměstí Jana Palacha – Široká', 'U křižovatky: most Legií', 'Starodejvická – w', 'Zkuste to znovu.']);
    expect(t('Paid Mon to Fri 8 AM to 8 PM')).toBe('Placené stání po–pá 8:00–20:00');
    expect(t('Paid every day all day, also on holidays')).toBe('Placené stání každý den, celý den, i ve svátky');
    expect(t('Paid every day 12 to 6 AM; Every day 8 AM to 12 AM')).toBe('Placené stání každý den 0:00–6:00; každý den 8:00–24:00');
    expect(t('Paid Mon to Fri 9 AM to 8 PM; Sat 9 AM to 3 PM; permit holders only the rest of the time')).toBe('Placené stání po–pá 9:00–20:00; so 9:00–15:00; jinak jen s parkovacím oprávněním');
    // block cleaning on listed dates, named as it is: "dne" for one date, "ve dnech" for more, the last joined by "a"
    expect(t('8 AM to 3 PM on Apr 21, 2026, also on holidays, tow-away')).toBe('Blokové čištění 8:00–15:00 dne 21. 4. 2026, i ve svátky, hrozí odtah');
    expect(t('8 AM to 3 PM on Apr 21, Oct 13, 2026, also on holidays, tow-away')).toBe('Blokové čištění 8:00–15:00 ve dnech 21. 4. a 13. 10. 2026, i ve svátky, hrozí odtah');
    expect(t('8 AM to 3 PM on May 6 and 22, Sep 29, Oct 14, 2026')).toBe('Blokové čištění 8:00–15:00 ve dnech 6. a 22. 5., 29. 9., 14. 10. 2026');
    expect(t('No parking 8 AM to 3 PM on Apr 7 and 21, May 28 and 29, 2026')).toBe('Zákaz stání 8:00–15:00 ve dnech 7. a 21. 4., 28. a 29. 5. 2026');
    expect(t('No parking 8 AM to 3 PM on Oct 5, 2026 and Apr 6, 2027')).toBe('Zákaz stání 8:00–15:00 ve dnech 5. 10. 2026 a 6. 4. 2027');
    expect(t('No parking 8 AM to 3 PM on listed dates, Dec 1 to Feb 28, 2027')).toBe('Zákaz stání 8:00–15:00 ve vyhlášené dny, 1. 12. – 28. 2. 2027');
    // the weeks of the month and a weekday's odd or even dates, as a sweeping city's signs say them
    expect(t('2nd Tue 1:30 to 6:30 PM')).toBe('2. úterý v měsíci 13:30–18:30');
    expect(t('1st and 3rd Thu 6 to 9:30 AM')).toBe('1. a 3. čtvrtek v měsíci 6:00–9:30');
    expect(t('Fri on odd dates 12 to 6 AM, also on holidays')).toBe('pátek s lichým datem 0:00–6:00, i ve svátky');
    expect(t('Tue and Sat on even dates 12 to 6 AM')).toBe('úterý a sobota se sudým datem 0:00–6:00');
    expect(t('Every day 9 AM to 6 PM, April to November')).toBe('Každý den 9:00–18:00, duben–listopad');
    expect(t('No parking every day 7 PM to 7 AM')).toBe('Zákaz stání každý den 19:00–7:00');
  });
});

// Nothing English left in what a person reads, over a long sample of the page's own strings and every fixed string the Italian
// and Danish layers translate (this layer covers both: Prague has block cleaning and paid zones)
describe('no English left', () => {
  const keysOf = (file, name) => {
    const ctx = { globalThis: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(new URL(file, import.meta.url), 'utf8').replace(`Object.assign(root, { ${name}: api });`, `Object.assign(root, { ${name}: api, EXACT, ATTR });`), ctx);
    return { exact: Object.keys(ctx.globalThis.EXACT), attr: Object.keys(ctx.globalThis.ATTR) };
  };
  it('every fixed string and label the Italian and Danish layers translate, Czech translates too', () => {
    const cs = keysOf('./i18n-cs.js', 'CURB_CS');
    for (const other of [keysOf('./i18n-it.js', 'CURB_IT'), keysOf('./i18n-da.js', 'CURB_DA')]) {
      const it = other.exact.filter((k) => !/Liberation|Republic Day|Epiphany|Ferragosto|San Giovanni|St Francis|All Saints|Immaculate/.test(k));
      expect(it.filter((k) => !cs.exact.includes(k))).toEqual([]);
      expect(other.attr.filter((k) => !cs.attr.includes(k))).toEqual([]);
    }
    // and none of them reads English in Czech
    expect(cs.exact.map((k) => [k, t(k)]).filter(([, x]) => english(x))).toEqual([]);
  });
  it('a long sample of the strings the page builds', () => {
    const sample = ['Sweep alert set for Zubatého, next sweep Tue 4/13. Heads-up the night before, plus ~30 min before the truck.', 'Alerts off for Zubatého.',
      'No street matched "Vodičkova".', 'No matching Praha street. Try an address like “Vodičkova 20”.', '~1,150 Praha blocks are swept on Fridays. The colored ones are the blocks to move off.',
      'No street-sweeping schedule here. This map covers Praha.', 'In Brno. Its next sweep shows on that map.', 'Street cleaning by Praha neighborhood', 'Praha neighborhoods',
      'Praha\'s rules & data sources', 'How parking works in Praha', 'Praha parking map', '70 cities, or ask for yours', '+12 more, see all →', 'Praha 6, street by street →',
      'Free & open source. Built on the City\'s open data. The posted sign is always the final word.', 'Your car: move by Thu night, tonight. Open its side',
      'Your car: move by Tue 9AM, in 3 days. Open its side', 'Move by Tue 1:30PM', 'Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.',
      'You can have alerts on for 5 curbs at a time. To add this one, open one of them and turn its alerts off.', 'Also on for Zubatého, North side side · Žitná, Odd side side',
      '. Turn one of them off on its sheet to add this curb.', 'Nothing matches the Wed filter with curb colors hidden. Reset the legend or tap "All".',
      'Today · Sun Oct 18', 'Wed Nov 11 · 12° · Tap a curb for its rules', 'Next sweep Mon night 12/21 → Tue 12 to 6 AM · tomorrow night', 'Pings you tomorrow 8 PM and Tue 12/22 7:30 AM',
      'Where you parked: Zubatého', 'Undone. Alerts stay on for your block.', 'Starting one here replaces your timer on another block, which ends 3:40 PM.',
      'Swept April to November.', 'No sweeping until April · next Mon 4/5',
      'Sweeping extended to Dec 17 · watch for posted signs', 'Paid every day 8 AM to 12 AM; Sun 8 PM to 12 AM', 'Mon and Thu 8 AM to 10 AM, 1st and 3rd weeks',
      '8 AM to 12 PM on the 7th and 20th of every month', 'No parking 8 AM to 3 PM on listed dates, Apr 7, 2026 to Nov 30, 2026', 'Today, Tuesday, April 7: street cleaning is scheduled on some blocks. Tap your curb on the map.',
      'Today, Friday, December 18: no street cleaning is scheduled in CURB\'s data. Next: Tuesday, April 7.', 'It runs all year. On a day it runs, each side of the street has its own posted day and hours: tap your curb on the map for its next sweep. It stops on the City\'s holidays.',
      'Paid curbs are free on the City\'s holidays. No parking hours stop on them. CURB\'s colors and alerts already know.', 'Every rule here runs on holidays too, so a holiday changes nothing on the map.',
      'No. The map draws only the curbs in the City\'s data. A street it leaves blank is one the data leaves out. Read its signs: the posted sign always wins.',
      'Yes, for a side with no parking hours. Tap your curb on the map, then turn on alerts: a push the evening before and 30 minutes before they start, on Praha time, or put them in your calendar. Paid and free sides have none. On iPhone, add the map to your Home Screen first.',
      'These blocks are on the map but have no neighborhood page: the data places them in no neighborhood. Every one is below, street by street.',
      '5,172 blocks in Praha are on the map. Pick a neighborhood for every street in it, block by block, with each side\'s rule and hours. A ticket is CZK 1,500, and on some streets the car can be towed.',
      'Every street in Praha: 21 blocks on 22 streets, with each side\'s days and hours.', 'And 45 blocks outside these neighborhoods:', 'Data: the City\'s open data', 'Data: Praha open data',
      'Know where to park in Praha, block by block, from public open data. CURB started in San Francisco.', 'The City\'s holidays\u00a0↓', 'The City\'s page\u00a0↗', 'From the City\'s list:',
      'The posted street sign is always the source of truth: temporary signs & holidays override everything here. Free & open source (MIT), no accounts, no ads, no cookies. Built on public data from TSK.',
      ', license: CC BY 4.0; each block goes to the one holding the middle of its line (on a boundary street, either side).', 'Streets A to K', 'Praha parking rules, every street',
      'Praha Parking Rules: Other streets', 'Praha Street Cleaning Schedule and Rules', 'Praha street cleaning by neighborhood', 'Anconella street cleaning', 'How does parking work in Praha?'];
    const left = sample.map((x) => [x, t(x)]).filter(([, x]) => english(x));
    expect(left).toEqual([]);
  });
});

// The layer on a page: Czech from the browser's language, <html lang="cs">, the ⓘ menu's item naming English, a readable page's
// title, description and link by its breadcrumb, a fact's label read with its value beside it
describe('on a page', () => {
  it('starts in Czech unless the browser\'s first language is English, and switches by curbLang', () => {
    const run = (stored, language, read) => {
      const body = new El('body', {}, null);
      parse('<div class="facts"><div><span class="fl">In</span><span class="fv">April</span></div><div><span class="fl">Ends in</span><span class="fv">1 hr</span></div></div>'
        + '<div class="verdict"><span class="kicker">Restricted</span><span class="head">Sweeping now</span></div>'
        + '<div class="verdict"><span class="kicker">Park until</span><div class="headrow"><span class="head">Thu 8AM</span></div></div><button aria-label="Switch to the North side side">x</button>'
        + '<div data-no-i18n><b>Sweeping now</b></div>', body);
      const b = { textContent: '' }, s = { textContent: '' }, item = { querySelector: (q) => (q === '.im-tx b' ? b : s) };
      const kids = [], crumbs = { appendChild: (x) => kids.push(x) }, meta = { c: 'Parking rules in Prague', getAttribute() { return this.c; }, setAttribute(k, v) { this.c = v; } };
      const walk = (root) => { const out = []; const go = (n) => { for (const c of n.childNodes) { out.push(c); if (c.nodeType === 1) go(c); } }; go(root); let i = 0; return { nextNode: () => out[i++] || null }; };
      const doc = { readyState: 'complete', documentElement: { lang: 'en' }, body, title: 'Prague Street Parking Rules and Hours | CURB',
        getElementById: (id) => (id === 'imLang' ? item : null), querySelector: (q) => (q === '.crumbs' ? crumbs : q.startsWith('meta') ? meta : null),
        createElement: () => ({ style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }), createTreeWalker: walk };
      // (a browser's globals, for the layer's start: Node's own `navigator` has only a getter, so each is defined, then put back)
      const fake = { document: doc, navigator: { language }, localStorage: { getItem: () => stored }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 }, MutationObserver: class { observe() {} } };
      const before = Object.fromEntries(Object.keys(fake).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
      for (const [k, value] of Object.entries(fake)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
      try { L.startI18n([['Prague', 'Praha']], read ? { read: true } : {}); } finally {
        for (const [k, d] of Object.entries(before)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
      return { lang: doc.documentElement.lang, item: [b.textContent, s.textContent.replace(/\u00a0/g, ' ')], words: words(body).replace(/\u2060/g, ''),
        label: body.children[3].getAttribute('aria-label'), link: kids[0] && kids[0].textContent, title: doc.title.replace(/\u00a0/g, ' '), meta: meta.c.replace(/\u00a0/g, ' ') };
    };
    const en = run(null, 'en-US');
    expect([en.lang, en.item, en.words]).toEqual(['en', ['Čeština', 'Zobrazit mapu v češtině'], 'In April Ends in 1 hr Restricted Sweeping now Park until Thu 8AM x Sweeping now']);
    expect(run('en', 'cs-CZ').lang).toBe('en');   // the choice kept in curbLang wins
    expect(run('en', 'cs-CZ', true).link).toBe('Česky');   // a readable page in English links to Czech
    const cs = run(null, 'cs-CZ', true);
    expect([cs.lang, cs.item]).toEqual(['cs', ['English', 'See the map in English']]);
    // a fact's label reads with its value ("Od" over a month), a fact's value under "Končí za" in the accusative, the verdict's day
    // under "Parkujte do" whole and in the genitive ("do čtvrtka", never "do čt"); [data-no-i18n] is left alone
    expect(cs.words).toBe('Od dubna Končí za 1 hodinu Zákaz zastavení Probíhá čištění Parkujte do čtvrtka 8:00 x Sweeping now');
    expect(cs.label).toBe('Přepnout na severní stranu');
    expect([cs.link, cs.title, cs.meta]).toEqual(['In English', 'Pravidla a hodiny parkování v Praze | CURB', 'Pravidla parkování v Praze']);
    expect(L.text('Block:')).toBe('Úsek:');   // the page is Czech now: the share sheet and a calendar event too
  });
});

// The about page and the street pages of Prague, as scripts/cities/city-pages.mjs and city-hoods.mjs write them, read in Czech
// text by text as the page's layer reads them: nothing English left that a person reads
describe('Prague\'s readable pages in Czech', () => {
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((x) => x.replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  // a title is read without its " | CURB", as the layer reads document.title
  const read = (x) => (/ \| CURB$/.test(x) ? t(x.replace(/ \| CURB$/, '')) + ' | CURB' : t(x));
  it('about and every street page: every text reads Czech', async () => {
    if (!fs.existsSync(new URL('../data/prague/city.json', import.meta.url))) return;   // the data isn't built here
    const pages = await import('../scripts/cities/city-pages.mjs');
    if (!pages.czechOf || !pages.czechOf('prague')) return;   // the page doesn't offer Czech yet
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    L.addPhrases(pages.czechOf('prague'));
    const about = pages.aboutPage(pages.cityFacts('prague'));
    expect(about).toContain('/lib/i18n-cs.js?v=');   // the page loads the layer
    const left = (html) => texts(html).map(read).filter(english);
    expect(left(about)).toEqual([]);
    const files = buildCity('prague').files;
    for (const [name, html] of files) expect(left(html), name).toEqual([]);
    // a district reads declined, and block cleaning on its dates as the signs give them
    const all = [...files.values()].map((h) => texts(h).map(read).join(' ')).join(' ');
    expect(all).toMatch(/Pravidla parkování v Praze \d/);
    expect(all).toMatch(/8:00\u2060?–\u2060?15:00 (dne|ve dnech) \d/);
  }, 120000);
});
