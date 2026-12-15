// lib/i18n-sv.js: the Swedish a city page shows (Stockholm), from the English the page builds, and its readable pages.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';

let sv, raw;
// the words with plain spaces and no word joiners; `raw` keeps the no-break spaces and joiners that hold "1 100 kr" and "0–6" on a line
beforeAll(async () => {
  await import('./i18n-sv.js');
  globalThis.CURB_SV.now = () => new Date('2026-12-15T12:00:00Z');
  raw = globalThis.CURB_SV.sv;
  sv = (...a) => raw(...a).replace(/ /g, ' ').replace(/⁠/g, '');
});

describe('Swedish', () => {
  it('translates the fixed strings, keeping the spaces around them', () => {
    expect(sv('Park until')).toBe('Parkera till');
    expect(sv('  Show me the map ')).toBe('  Visa kartan ');
    expect(sv('Other side')).toBe('Andra sidan');
    expect(sv('STREET CLEANING')).toBe('SERVICETID');
    expect(sv('Sweep alerts')).toBe('Aviseringar');
  });
  it('names a window from midnight by its night, as CURB\'s English names it by the night before ("Tue night" → natten mot ons)', () => {
    expect(sv('Tue night')).toBe('natten mot ons');
    expect(sv('Tue night 12/15 → Wed 12 to 6 AM · tonight')).toBe('natten mot ons 16/12, kl. 0–6 · i natt');
    expect(sv('Wed night 12/16')).toBe('natten mot tors 17/12');
    // across a month and a year: the night of Thursday 31 December is the night into Friday 1 January
    expect(sv('Thu night 12/31 → Fri 12 to 6 AM')).toBe('natten mot fre 1/1, kl. 0–6');
    expect(sv('Sun night 2/27')).toBe('natten mot mån 28/2');   // 2027 is no leap year
    expect(sv('Mon night 2/28')).toBe('natten mot tis 1/3');
    expect(raw('Tue night')).toBe('natten mot ons');   // the verdict wraps "NATTEN / MOT ONS", never leaving the day alone
  });
  it('writes the 24 hour clock as the signs do: "0–6", "8–16", "kl. 9"', () => {
    expect(sv('Wed 12 to 6AM')).toBe('ons 0–6');
    expect(sv('12 TO 6AM')).toBe('0–6');
    expect(sv('8AM TO 4PM')).toBe('8–16');
    expect(sv('8AM to 4PM · every week · in 3 days')).toBe('8–16 · varje vecka · om 3 dagar');
    expect(sv('Tue 9AM')).toBe('tis kl. 9');
    expect(sv('Until 6AM')).toBe('Till kl. 6');
    expect(sv('Sweeping now · until 4PM')).toBe('Servicetid nu · till kl. 16');
    expect(sv('7PM TO 12AM')).toBe('19–24');
    expect(raw('Wed 12 to 6AM')).toBe('ons 0⁠–⁠6');   // a range never breaks across lines
  });
  it('writes dates day first, and the days and months in Swedish', () => {
    expect(sv('Today · Sun Oct 18')).toBe('I dag · sön 18 okt');
    expect(sv('Tue 12/15 · in 2 days')).toBe('tis 15/12 · om 2 dagar');
    expect(sv('WED')).toBe('ONSD');   // a sign badge, as the signs abbreviate it ("Onsd 0-6")
    expect(sv('Wed Nov 11 · 35° · Tap a curb for its rules')).toBe('ons 11 nov · 35° · Tryck på en gatukant för dess regler');
    expect(sv('then Jun 3 and Jun 17')).toBe('sedan 3 juni och 17 juni');
  });
  it('says the season, with its days: "Swept November 1 to May 15." and off season "No sweeping until November"', () => {
    expect(sv('Swept November 1 to May 15. ')).toBe('Servicetid 1 november–15 maj. ');
    expect(sv('No sweeping until')).toBe('Ingen servicetid förrän');
    expect(sv('November')).toBe('november');
    expect(sv('No sweeping until November · next Tue 11/3')).toBe('Ingen servicetid förrän november · nästa: tis 3/11');
    expect(sv('8AM to 4PM · every week · no sweeping until November')).toBe('8–16 · varje vecka · ingen servicetid förrän november');
  });
  it('reads the card\'s facts and countdowns', () => {
    for (const [en, s] of [['Sweeps', 'Servicetid'], ['When', 'När'], ['Ends in', 'Slutar om'], ['Fine', 'Avgift'], ['6 days', '6 dagar'],
      ['21 hr', '21 tim'], ['<1 hr', 'under 1 tim'], ['2 hr 5 min', '2 tim 5 min'], ['tonight', 'i natt'], ['tomorrow night', 'i morgon natt']]) expect(sv(en)).toBe(s);
    expect(sv('In', 'May')).toBe('I');
    expect(sv('SEK 1,100')).toBe('1 100 kr');
    expect(raw('SEK 1,100')).toBe('1 100 kr');
    // the City's sentences write the thousands with a space: they never part at the end of a line either
    expect(raw('En parkerad bil får en felparkeringsavgift på 1 100 kr och kan flyttas.')).toContain('1\u00a0100\u00a0kr');
    expect(raw('från 2 750 kr, 3 450 kr')).toBe('från 2\u00a0750\u00a0kr, 3\u00a0450\u00a0kr');
  });
  it('reads the car pill, its label, and a window under way', () => {
    expect(sv('Your car')).toBe('Din bil');
    expect(sv('Move by Tue night')).toBe('Flytta före natten mot ons');
    expect(sv('Move by Tue 9AM')).toBe('Flytta före tis kl. 9');
    expect(sv('now')).toBe('nu');
    expect(sv('Your car: move by Tue night, tonight. Open its side')).toBe('Din bil: flytta före natten mot ons, i natt. Öppna dess sida');
    expect(sv('The car: sweeping now. Open its side')).toBe('Bilen: servicetid nu. Öppna dess sida');
    expect(sv('8AM to 4PM · every week · now')).toBe('8–16 · varje vecka · nu');
  });
  it('reads the "I moved my car" answers and the alert lines, as the pushes word them', () => {
    expect(sv('Got it. No more alerts for Götgatan (North side) this sweep. Next sweep: Tue 12/22, 8 AM.'))
      .toBe('Uppfattat. Inga fler aviseringar för Götgatan (norra sidan) den här gången. Nästa servicetid: tis 22/12, kl. 8.');
    expect(sv("You're set.")).toBe('Klart.');
    expect(sv('Undone. Alerts stay on for Götgatan (North side).')).toBe('Ångrat. Aviseringarna är kvar för Götgatan (norra sidan).');
    expect(sv('You moved your car: no more pings this sweep')).toBe('Du har flyttat bilen: inga fler påminnelser den här gången');
    expect(sv('5 of 5 alerts in use')).toBe('5 av 5 aviseringar används');
    expect(sv('On · intense')).toBe('På · intensiv');
    // a Stockholm side is named "North side", so the page's own " side" doubles it
    expect(sv('Also on for Götgatan, North side side · Hornsgatan, Northeast side side'))
      .toBe('Även på för Götgatan, norra sidan · Hornsgatan, nordöstra sidan');
  });
  it('says what went wrong in Swedish too: a location, notifications, a save, the timer', () => {
    expect(sv("Couldn't save, try again.")).toBe('Kunde inte spara, försök igen.');
    expect(sv('Location is blocked. Allow Safari Websites in Settings › Privacy › Location Services, or tap where you parked.'))
      .toBe('Platsen är blockerad. Tillåt Safari-webbplatser i Inställningar › Integritet och säkerhet › Platstjänster, eller tryck där du parkerade.');
    expect(sv('Notifications are off for CURB. Turn them on in Settings → Notifications → CURB, then test again.'))
      .toBe('Notiser är avstängda för CURB. Slå på dem i Inställningar → Notiser → CURB och testa igen.');
    expect(sv("Timer set: ends 3:40 PM. We'll ping you about 10 minutes before.")).toBe('Timern är satt: slutar kl. 15.40. Vi påminner dig ungefär 10 minuter innan.');
    expect(sv('Night before, morning of + 30 min before')).toBe('Kvällen före, samma morgon + 30 min före');
    expect(sv('No Wed sweeping on these blocks. Tap "All" to reset.')).toBe('Ingen servicetid på ons på de här sträckorna. Tryck på ”Alla” för att återställa.');
  });
  it('names the sides as Stockholm does: "norra sidan"', () => {
    expect(sv('North side')).toBe('Norra sidan');
    expect(sv('Southeast side · every week')).toBe('Sydöstra sidan · varje vecka');
    expect(sv('Switch to the West side')).toBe('Byt till västra sidan');
    expect(sv('North side · sweeps WED 12AM to 6AM')).toBe('Norra sidan · servicetid ONSD 0–6');
  });
  it('reads the toasts the page builds', () => {
    expect(sv('Sweep alert set for Götgatan, next sweep Wed night 12/16. We\'ll ping you ~9 PM that night to move it.'))
      .toBe('Avisering på för Götgatan, nästa servicetid natten mot tors 17/12. Vi påminner dig runt kl. 21 den kvällen om att flytta bilen.');
    expect(sv('Sweep alert set for Götgatan. We\'ll ping you ~9 PM tonight to move it.')).toBe('Avisering på för Götgatan. Vi påminner dig runt kl. 21 i kväll om att flytta bilen.');
    expect(sv('Sweep alert set for Götgatan. Heads-up the night before, plus ~30 min before the truck.')).toBe('Avisering på för Götgatan. En påminnelse kvällen före, och ~30 min innan servicetiden.');
    expect(sv('~4,500 Stockholm blocks are swept on Wednesdays. The colored ones are the blocks to move off.'))
      .toBe('~4 500 sträckor i Stockholm har servicetid på onsdagar. De färgade är de du ska flytta från.');
    expect(sv('No street-sweeping schedule here. This preview covers Stockholm.')).toBe('Inga servicetider här. Den här förhandsversionen täcker Stockholm.');
    expect(sv('Timer stopped.')).toBe('Timern är stoppad.');
    expect(sv('Ends 3:40 PM')).toBe('Slutar kl. 15.40');
  });
  it('words the texts that leave the page: the share sheet and a calendar event', () => {
    expect(sv('🧹 Move car: street sweeping (Götgatan)')).toBe('🧹 Flytta bilen: servicetid (Götgatan)');
    expect(sv('Götgatan (Folkungagatan to Åsögatan): sweeps Wed 12AM to 6AM')).toBe('Götgatan (Folkungagatan – Åsögatan): servicetid ons 0–6');
    expect(sv('I parked on Götgatan (Folkungagatan to Åsögatan), North side side. Next sweep Tue night 12/15 → Wed 12 to 6 AM.'))
      .toBe('Jag parkerade på Götgatan (Folkungagatan – Åsögatan), norra sidan. Nästa servicetid natten mot ons 16/12, kl. 0–6.');
    expect(globalThis.CURB_SV.text('Block:')).toBe('Block:');   // English while the page is English
  });
  it('reads the readable pages: the answer for today, the street list, the dates', () => {
    expect(sv('Today, Tuesday, December 15, is not a holiday: street cleaning runs on the posted schedule. Tap your curb on the map for your side.'))
      .toBe('I dag, tisdag 15 december, är ingen helgdag: servicetiden gäller enligt skyltarna. Tryck på din gatukant på kartan för din sida.');
    expect(sv('Today is Juldagen, and street cleaning runs on holidays too.')).toBe('I dag är det Juldagen, och servicetiden gäller även på helgdagar.');
    expect(sv('Thursday, January 1, 2026')).toBe('torsdag 1 januari 2026');
    expect(sv('Thu 9 AM to 2 PM, November to April; 9 AM to 2 PM on May 5 and 19, Jun 2, 16 and 30, 2027'))
      .toBe('tors 9–14, november–april; 9–14 den 5 och 19 maj, 2, 16 och 30 juni, 2027');
    expect(sv('Tue and Wed 8 AM to 4 PM, November 1 to May 15')).toBe('tis och ons 8–16, 1 november–15 maj');
    expect(sv('Helgagatan to Helgalunden')).toBe('Helgagatan – Helgalunden');
    expect(sv('Both sides:')).toBe('Båda sidor:');
    expect(sv('7,544')).toBe('7 544');
  });
});

// The whole about page and a street page of Stockholm, as scripts/cities/city-pages.mjs and city-hoods.mjs write them at launch,
// read in Swedish text by text as the page's layer reads them: nothing English left that a person reads
const ENGLISH = /\b(the|and|you|your|to|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|until|next|night|every|weeks?|days?|AM|PM|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|by|license|fetched)\b/i;
const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|ODbL 1\.0|GitHub|In English|MIT|San Francisco)$/;
const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
  .map((t) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
// a title is read without its " | CURB", as the layer reads document.title; the name CURB is no English word
const read = (t) => (/ \| CURB$/.test(t) ? sv(t.replace(/ \| CURB$/, '')) + ' | CURB' : sv(t));
const leftoversOf = (html) => texts(html).map(read).filter((t) => ENGLISH.test(t.replace(/\bCURB\b/g, '')) && !ALLOWED.test(t));
describe('Stockholm\'s readable pages in Swedish', () => {
  const leftovers = leftoversOf;
  it('about and a street page: every text reads Swedish', async () => {
    if (!fs.existsSync(new URL('../data/stockholm/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, swedishOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    globalThis.CURB_SV.addPhrases(swedishOf('stockholm'));
    const about = aboutPage(cityFacts('stockholm'));
    expect(about).toContain('/lib/i18n-sv.js?v=');   // the page loads the layer
    expect(leftovers(about)).toEqual([]);
    const pages = buildCity('stockholm').files;
    expect(leftovers(pages.get('index.html'))).toEqual([]);
    expect(leftovers(pages.get('sodermalm.html'))).toEqual([]);
  });
});

// Malmö (city.json words_sv.terms): the City calls its rule miljöparkering, a ban a few hours once a month, on a day of the month
describe('Malmö\'s words', () => {
  const TERMS = { servicetid: 'miljöparkering', servicetiden: 'miljöparkeringen', servicetider: 'miljöparkeringar', servicetiderna: 'miljöparkeringen', servicedag: 'städdag' };
  beforeAll(() => globalThis.CURB_SV.setTerms(TERMS, 'Städning'));
  afterAll(() => globalThis.CURB_SV.setTerms(null));
  it('says miljöparkering where Stockholm says servicetid, in the case the layer writes it', () => {
    expect(sv('STREET CLEANING')).toBe('MILJÖPARKERING');
    expect(sv('Sweeping now · until 12PM')).toBe('Miljöparkering nu · till kl. 12');
    expect(sv('No sweep coming up here.')).toBe('Ingen miljöparkering på gång här.');
    expect(sv('Street sweeping starts now. Move your car.')).toBe('Miljöparkeringen börjar nu. Flytta bilen.');
    expect(sv('Sweeps', '', true)).toBe('Städning');   // the card's narrow fact label: a short word
    expect(sv('Sweeps')).toBe('Miljöparkering');
    expect(sv('Got it. No more alerts for Kungsgatan (Northwest side) this sweep. Next sweep: Sat 12/26, 6 PM.'))
      .toBe('Uppfattat. Inga fler aviseringar för Kungsgatan (nordvästra sidan) den här gången. Nästa miljöparkering: lör 26/12, kl. 18.');
  });
  it('writes a day of the month as the signs do ("8-12 Gäller den 24:e varje månad")', () => {
    expect(sv('8 AM to 12 PM on the 24th of every month')).toBe('8–12 den 24:e varje månad');
    expect(sv('6 to 10 PM on the 21st and 22nd of every month')).toBe('18–22 den 21:a och 22:a varje månad');
    expect(sv('12 to 4 PM on the 1st, 12th and 30th of every month')).toBe('12–16 den 1:a, 12:e och 30:e varje månad');
  });
  it('reads a listed date\'s badge and the dates after it day first', () => {
    expect(sv('DEC 20')).toBe('20 DEC');
    expect(sv('then Jan 20 and Feb 20')).toBe('sedan 20 jan och 20 feb');
  });
  it('about and a street page: every text reads Swedish, and miljöparkering never servicetid', async () => {
    if (!fs.existsSync(new URL('../data/malmo/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, swedishOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    globalThis.CURB_SV.addPhrases(swedishOf('malmo'));
    const about = aboutPage(cityFacts('malmo'));
    expect(about).toContain('terms:{"servicetid":"miljöparkering"');   // the page hands the layer Malmö's words
    const pages = buildCity('malmo').files, street = pages.get('mollevangen.html');
    expect(street).toMatch(/\d (AM|PM) on the \d{1,2}(st|nd|rd|th) of every month/);
    for (const html of [about, pages.get('index.html'), street]) {
      expect(leftoversOf(html)).toEqual([]);
      expect(texts(html).map(sv).join(' ')).not.toMatch(/servicetid/i);
    }
  });
});
