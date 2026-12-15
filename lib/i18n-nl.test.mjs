// lib/i18n-nl.js: the Dutch the page shows on Amsterdam's, Den Haag's and Gent's maps, and Belgium's words on Gent's.
import { describe, it, expect } from 'vitest';
import './i18n-nl.js';

const { nl } = globalThis.CURB_NL;
const be = (t) => nl(t, { be: true });

describe('Dutch on the page', () => {
  it('says the paid and no parking kinds as Dutch signs do', () => {
    expect(nl('Paid parking')).toBe('Betaald parkeren');
    expect(nl('Free until')).toBe('Gratis tot');
    expect(nl('No parking, any time')).toBe('Altijd parkeerverbod');
    expect(nl('No stopping')).toBe('Stopverbod');
    expect(nl('No parking', { fact: true })).toBe('Verbod');
    expect(nl('Permit holders only')).toBe('Alleen vergunninghouders');
    expect(nl('Permit holders only, any time')).toBe('Altijd alleen vergunninghouders');
  });
  it('writes the 24 hour clock, windows with a dash, a window ending at midnight at 24:00', () => {
    expect(nl('Until 9PM')).toBe('Tot 21:00');
    expect(nl('9AM to 7PM')).toBe('9:00–19:00');
    expect(nl('8 TO 24')).toBe('8–24 UUR');
    expect(nl('No parking until midnight')).toBe('Parkeerverbod tot 24:00');
    expect(nl('MON 8 TO 9AM')).toBe('MA 8:00–9:00');
  });
  it('writes dates day first and Dutch weekdays and months', () => {
    expect(nl('Wed Nov 11 · 7° · Tap a curb for its rules')).toBe('wo 11 nov · 7° · Tik op een straatkant voor de regels');
    expect(nl('Next sweep Tue 12/8, 9 AM')).toBe('Volgende keer: di 8/12, 9:00');
    expect(nl('Mon to Sat')).toBe('ma t/m za');
    expect(nl('Tue to Sat')).toBe('di t/m za');
  });
  it('counts down in Dutch', () => {
    expect(nl('in 3 days')).toBe('over 3 dagen');
    expect(nl('21 hr')).toBe('21\u00a0uur');   // a number and its unit never part at a line's end
    expect(nl('tomorrow')).toBe('morgen');
  });
  it('writes euros with the sign first and a decimal comma', () => {
    expect(nl('€75.70')).toBe('€\u00a075,70');
    expect(nl('€2.50 an hour')).toBe('€\u00a02,50 per uur');
  });
  it('says the paid card\'s price and hours (index.html paidCard), a span where the rate varies', () => {
    expect(nl('€2.20 to €4.60 an hour · 5 hours max')).toBe('€\u00a02,20 tot €\u00a04,60 per uur · max. 5\u00a0uur');
    expect(nl('€2.75 an hour · 2 hours max')).toBe('€\u00a02,75 per uur · max. 2\u00a0uur');
    expect(nl('€6.98 an hour')).toBe('€\u00a06,98 per uur');
    expect(nl('Mon to Sat, 9AM to 12AM · Sunday, 12PM to 12AM')).toBe('ma t/m za, 9:00–24:00 · zondag, 12:00–24:00');
    expect(nl('Daily, 9AM to 11PM')).toBe('Elke dag, 9:00–23:00');
    expect(nl('Saturday, 9AM to 5PM')).toBe('Zaterdag, 9:00–17:00');
  });
  it('says the menu\'s and the welcome card\'s credit lines around a city\'s own credit', () => {
    expect(nl('Free, no account.')).toBe('Gratis, zonder account.');
    expect(nl('Parkeerdata: Gemeente Amsterdam en RDW (CC0). The posted sign is always the final word.'))
      .toBe('Parkeerdata: Gemeente Amsterdam en RDW (CC0). Het bord op straat heeft altijd het laatste woord.');
  });
  it('says a window that is on now, and matches a line whose last word the page keeps with a no-break space', () => {
    expect(nl('9AM to 7PM · no parking · now')).toBe('9:00–19:00 · parkeerverbod · nu');
    expect(nl('The posted sign wins. Check it before you leave the\u00a0car.')).toBe('Het bord op straat gaat voor. Kijk ernaar voor je de auto achterlaat.');
  });
  it('names sides and holidays in Dutch', () => {
    expect(nl('North side · 9AM to 6:30PM · permit holders only · tomorrow')).toBe('Noordkant · 9:00–18:30 · alleen vergunninghouders · morgen');
    expect(nl('Switch to the Southeast side side')).toBe('Naar de zuidoostkant');
    expect(nl('· Leidsestraat to Spiegelstraat')).toBe('· tussen Leidsestraat en Spiegelstraat');
    expect(nl('King\'s Day')).toBe('Koningsdag');
    expect(nl('Christmas Day')).toBe('Eerste kerstdag');
  });
  it('says a temporary parking ban (lib/gent-bans.js) in Dutch', () => {
    expect(nl('Temporary no parking · now until Fri Dec 18 · 7 AM to 5 PM · north side')).toBe('Tijdelijk parkeerverbod · nu tot vr 18 dec · 7:00–17:00 · noordkant');
    expect(nl('Temporary no parking · Wed Dec 16 to Fri Dec 18 · all day')).toBe('Tijdelijk parkeerverbod · wo 16 dec t/m vr 18 dec · hele dag');
  });
});

describe('Belgium\'s words on a Flemish page (Gent)', () => {
  it('says its residents\' bays and holidays as Belgium does', () => {
    expect(be('Permit holders only')).toBe('Alleen bewoners');
    expect(be('Permit holders only, any time')).toBe('Altijd alleen bewoners');
    expect(be('PERMIT HOLDERS')).toBe('BEWONERS');
    expect(be('North side · 9AM to 6:30PM · permit holders only · tomorrow')).toBe('Noordkant · 9:00–18:30 · alleen bewoners · morgen');
    expect(be('Christmas Day')).toBe('Kerstmis');
    expect(be('Whit Monday')).toBe('Pinkstermaandag');
    expect(be('Neighborhoods')).toBe('Wijken');
    expect(be('Paid parking')).toBe('Betalend parkeren');
    expect(be('Mon to Fri, 9AM to 2PM')).toBe('ma t.e.m. vr, 9:00–14:00');
    expect(be('The posted sign wins. Check it before you leave the\u00a0car.')).toBe('Het bord op straat gaat voor. Kijk ernaar voor je de wagen achterlaat.');
    expect(be('Tue to Sat')).toBe('di t.e.m. za');
    expect(be('Flemish Community Day')).toBe('Feest van de Vlaamse Gemeenschap');
  });
  it('keeps the Netherlands\' words everywhere else', () => {
    expect(nl('Permit holders only')).toBe('Alleen vergunninghouders');
    expect(nl('Paid parking')).toBe('Betaald parkeren');
  });
});

describe('the readable pages (scripts/cities/city-pages.mjs, site.js) in Dutch', () => {
  it('answers today\'s question before the word rules reach "today"', () => {
    expect(nl('Do you pay to park in Amsterdam today?')).toBe('Betaal je vandaag voor parkeren in Amsterdam?');
    expect(nl('Today, Tuesday, December 15, is not a holiday: paid curbs charge in their posted hours. Tap your curb on the map for its hours.'))
      .toBe('Vandaag, dinsdag 15 december, is geen feestdag: betaald parkeren geldt in de tijden op het bord. Tik op je straatkant op de kaart voor die tijden.');
    expect(be('Today is Christmas Day: most paid curbs are free. Some no parking hours still apply.'))
      .toBe('Vandaag is het Kerstmis: op de meeste plekken is betaald parkeren gratis. Sommige parkeerverboden blijven gelden.');
  });
  it('says what a holiday does, by the city\'s rules, and a city with no holidays', () => {
    expect(nl('At a paid curb, in the hours it posts: tap your curb on the map for them. Paid curbs charge on holidays too. No parking hours still apply on them.'))
      .toBe('Aan een betaalde straatkant, in de tijden op het bord: tik op je straatkant op de kaart voor die tijden. Ook op feestdagen geldt betaald parkeren. Parkeerverboden blijven dan gelden.');
    expect(be('At a paid curb, in the hours it posts: tap your curb on the map for them. Most paid curbs are free on the City\'s holidays.')).toMatch(/Op de feestdagen van de stad is betaald parkeren op de meeste plekken gratis\.$/);
    expect(nl('The City names no holidays, so CURB\'s colors and alerts keep the rules on holidays too. The posted sign has the final word.')).toMatch(/^De gemeente kent geen feestdagen voor parkeren/);
  });
  it('says the footer, its data link and the menu\'s credit line', () => {
    expect(nl('Know where to park in Gent, block by block, from public open data. CURB started in San Francisco.'))
      .toBe('Weet waar je kunt parkeren in Gent, straat voor straat, met open data van de overheid. CURB begon in San Francisco.');
    expect(nl('Data: Amsterdam open data')).toBe('Data: open data van Amsterdam');
    expect(nl('The posted street sign is always the source of truth: temporary signs & holidays override everything here. Free & open source (MIT), no accounts, no ads, no cookies. Built on public data from Den Haag.'))
      .toMatch(/^Het bord op straat is altijd de maatstaf: .+ Gemaakt met openbare data van Den Haag\.$/);
    expect(nl('Free & open source. Parkeerdata: Stad Gent. The posted sign is always the final word.')).toBe('Gratis en open source. Parkeerdata: Stad Gent. Het bord op straat heeft altijd het laatste woord.');
  });
  it('names neighborhoods with the city\'s word: Amsterdam\'s stadsdelen, Gent\'s and Den Haag\'s wijken', () => {
    expect(nl('Neighborhoods')).toBe('Stadsdelen');
    expect(be('Neighborhoods')).toBe('Wijken');
    expect(nl('Neighborhoods', { hood: 'wijk' })).toBe('Wijken');
    expect(nl('48 neighborhoods', { hood: 'wijk' })).toBe('48 wijken');
    expect(nl('Parking rules by Amsterdam neighborhood')).toBe('Parkeerregels per stadsdeel in Amsterdam');
    expect(nl('Den Haag neighborhoods', { hood: 'wijk' })).toBe('Wijken van Den Haag');
    expect(nl('All 26 neighborhoods, A to Z', { hood: 'wijk' })).toBe('Alle 26 wijken, van A tot Z');
    expect(nl('And 28 blocks outside these neighborhoods:', { hood: 'wijk' })).toBe('En 28 straatdelen buiten deze wijken:');
    expect(nl('The City\'s holidays\u00a0↓')).toBe('De feestdagen van de gemeente\u00a0↓');
  });
});

describe('the street pages (scripts/cities/city-hoods.mjs) in Dutch', () => {
  it('says a block\'s rule, its house numbers and its cross streets', () => {
    expect(nl('Paid every day all day; all day on Jan 1, Apr 6, May 5, 14 and 25, Dec 25 and 26, 2026 and Jan 1, Mar 29, 2027, also on holidays'))
      .toBe('Betaald elke dag hele dag; hele dag op 1 jan, 6 apr, 5, 14 en 25 mei, 25 en 26 dec 2026 en 1 jan, 29 mrt 2027, ook op feestdagen');
    expect(nl('Paid Mon to Sat 9 AM to 12 AM; Sun 12 PM to 12 AM')).toBe('Betaald ma t/m za 9:00–24:00; zo 12:00–24:00');
    expect(be('Paid Mon to Sat 9 AM to 7 PM')).toBe('Betalend ma t.e.m. za 9:00–19:00');
    expect(be('Permit holders only, any time')).toBe('Altijd alleen bewoners');
    expect(nl('Nos. 2 to 10')).toBe('Nrs. 2 t/m 10');
    expect(nl('Groenburgwal to Halvemaansbrug 0221')).toBe('tussen Groenburgwal en Halvemaansbrug 0221');
    expect(nl('At Prinsengracht')).toBe('Bij Prinsengracht');
    expect(nl('Southeast side:')).toBe('Zuidoostkant:');
  });
  it('says the pages\' sentences, with the city\'s ticket and tow', () => {
    expect(nl('699 blocks on 235 streets in Centrum are on the map. Every one is below, street by street: the cross streets, then each side\'s rule and hours. A ticket is €139, and on some streets the car can be towed.'))
      .toBe('699 straatdelen in 235 straten in Centrum staan op de kaart. Ze staan hieronder allemaal, straat voor straat: de zijstraten, dan de regel en tijden van elke kant. Een boete is €\u00a0139, en in sommige straten kan de auto worden weggesleept.');
    expect(be('9 blocks in Gent are on the map. Pick a neighborhood for every street in it, block by block, with each side\'s rule and hours. A ticket is €108, and on some streets the car can be towed.'))
      .toMatch(/^9 straatdelen in Gent staan op de kaart\. Kies een wijk .+ kan de wagen getakeld worden\.$/);
    expect(nl('Schedules from Amsterdam\'s open data, as CURB\'s map has them (built Dec 15, 2026).')).toBe('De regels uit de open data van Amsterdam, zoals de kaart van CURB ze heeft (gemaakt op 15 dec 2026).');
    expect(nl('Centrum parking rules')).toBe('Parkeerregels in Centrum');
    expect(be('Gent parking rules: streets A to K')).toBe('Parkeerregels in Gent: straten A tot K');
    expect(be('1,088 blocks on 448 streets (streets A to K) in Gent are on the map. Every one is below, street by street: the cross streets, then each side\'s rule and hours.'))
      .toBe('1.088 straatdelen in 448 straten (straten A tot K) in Gent staan op de kaart. Ze staan hieronder allemaal, straat voor straat: de zijstraten, dan de regel en tijden van elke kant.');
    expect(nl('Every neighborhood', { hood: 'wijk' })).toBe('Alle wijken');
  });
});
