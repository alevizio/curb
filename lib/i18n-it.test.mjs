// lib/i18n-it.js: the Italian a city page shows (Florence), from the English the page builds, and its readable pages.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';

let t, raw;
// the words with plain spaces and no word joiners; `raw` keeps the no-break spaces and joiners that hold "42 €" and "0–6" on a line
beforeAll(async () => {
  await import('./i18n-it.js');
  globalThis.CURB_IT.now = () => new Date('2026-12-15T12:00:00Z');
  raw = globalThis.CURB_IT.it;
  t = (...a) => raw(...a).replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
});

describe('Italian', () => {
  it('translates the fixed strings, keeping the spaces around them', () => {
    expect(t('Park until')).toBe('Parcheggia fino a');
    expect(t('  Show me the map ')).toBe('  Mostrami la mappa ');
    expect(t('Other side')).toBe('Altro lato');
    expect(t('STREET CLEANING')).toBe('PULIZIA STRADA');
    expect(t('Sweep alerts')).toBe('Avvisi');
    expect(t('Neighborhoods')).toBe('Rioni');
  });
  it('names a window from midnight by its night, as the Comune does ("nella notte tra il 1° ed il 2 maggio")', () => {
    expect(t('Thu night')).toBe('notte tra gio e ven');
    expect(t('Thu night 12/24 → Fri 12 to 6 AM · tonight')).toBe('notte tra gio e ven 25/12, ore 0–6 · stanotte');
    expect(t('Wed night 12/16')).toBe('notte tra mer e gio 17/12');
    // across a month and a year: the night of Thursday 31 December is the night into Friday 1 January
    expect(t('Thu night 12/31 → Fri 12 to 6 AM')).toBe('notte tra gio e ven 1/1, ore 0–6');
    expect(t('Sun night 2/27')).toBe('notte tra dom e lun 28/2');   // 2027 is no leap year
    expect(raw('Thu night')).toBe('notte tra\u00a0gio e\u00a0ven');   // the verdict never leaves a day alone on a line
  });
  it('writes the 24 hour clock as the signs do: "0–6", "13.30–18.30", "ore 9"', () => {
    expect(t('Fri 12 to 6AM')).toBe('ven 0–6');
    expect(t('12 TO 6AM')).toBe('0–6');
    expect(t('1:30PM TO 6:30PM')).toBe('13.30–18.30');
    expect(t('1:30PM to 6:30PM · 2nd · in 3 days')).toBe('13.30–18.30 · 2° del mese · tra 3 giorni');
    expect(t('6AM to 9:30AM · 1st & 3rd · in 5 days')).toBe('6–9.30 · 1° e 3° del mese · tra 5 giorni');
    expect(t('8AM to 4PM · every week · in 3 days')).toBe('8–16 · ogni settimana · tra 3 giorni');
    expect(t('Tue 9AM')).toBe('mar ore 9');
    expect(t('Tue 1:30PM')).toBe('mar ore 13.30');
    expect(t('Until 6AM')).toBe('Fino alle ore 6');
    expect(t('Sweeping now · until 6:30PM')).toBe('Pulizia in corso · fino alle ore 18.30');
    expect(t('7PM TO 12AM')).toBe('19–24');
    expect(raw('Fri 12 to 6AM')).toBe('ven 0\u2060–\u20606');   // a range never breaks across lines
  });
  it('writes dates day first, and the days and months in Italian', () => {
    expect(t('Today · Sun Oct 18')).toBe('Oggi · dom 18 ott');
    expect(t('Tue 12/15 · in 2 days')).toBe('mar 15/12 · tra 2 giorni');
    expect(t('FRI')).toBe('VEN');
    expect(t('Wed Nov 11 · 12° · Tap a curb for its rules')).toBe('mer 11 nov · 12° · Tocca una strada per le sue regole');
    expect(t('then Jan 1 and Jan 15')).toBe('poi 1 gen e 15 gen');
    expect(t('Fri 12 to 6AM · then Jan 1 and Jan 15 · in 9 days')).toBe('ven 0–6 · poi 1 gen e 15 gen · tra 9 giorni');
    expect(t('Fri 12 to 6AM · the last date posted · in 9 days')).toBe('ven 0–6 · l\'ultima data indicata · tra 9 giorni');
    expect(t('DEC 25')).toBe('25 DIC');
  });
  it('reads the card\'s facts and countdowns', () => {
    for (const [en, s] of [['Sweeps', 'Pulizia'], ['When', 'Quando'], ['Ends in', 'Finisce tra'], ['Fine', 'Multa'], ['6 days', '6 giorni'],
      ['21 hr', '21 ore'], ['1 hr', '1 ora'], ['<1 hr', 'meno di 1 ora'], ['2 hr 5 min', '2 ore 5 min'], ['tonight', 'stanotte'], ['tomorrow night', 'domani notte']]) expect(t(en)).toBe(s);
    expect(t('In', 'May')).toBe('A');
    expect(t('In', '6 days')).toBe('Tra');
    expect(t('€42')).toBe('42 €');
    expect(raw('€42')).toBe('42\u00a0€');
    expect(t('€29.40 if paid within 5 days')).toBe('29,40 € if paid within 5 days');
  });
  it('reads the car pill, its label, and a window under way', () => {
    expect(t('Your car')).toBe('La tua auto');
    expect(t('Move by Thu night')).toBe('Spostala entro notte tra gio e ven');
    expect(t('Move by Tue 1:30PM')).toBe('Spostala entro mar ore 13.30');
    expect(t('Your car: move by Thu night, tonight. Open its side')).toBe('La tua auto: spostala entro notte tra gio e ven, stanotte. Apri il suo lato');
    expect(t('The car: sweeping now. Open its side')).toBe('L\'auto: pulizia in corso. Apri il suo lato');
  });
  it('reads the "I moved my car" answers and the alert lines, as the pushes word them', () => {
    expect(t('Got it. No more alerts for Via del Perugino (North side) this sweep. Next sweep: Tue 1/12, 1:30 PM.'))
      .toBe('Ricevuto. Niente più avvisi per Via del Perugino (lato nord) per questa pulizia. Prossima pulizia: mar 12/1, ore 13.30.');
    expect(t("You're set.")).toBe('Fatto.');
    expect(t('Undone. Alerts stay on for Via del Perugino (North side).')).toBe('Annullato. Gli avvisi restano attivi per Via del Perugino (lato nord).');
    expect(t('5 of 5 alerts in use')).toBe('5 di 5 avvisi in uso');
    expect(t('Also on for Via Guelfa, North side side · Via Faenza, Northeast side side')).toBe('Attivi anche per Via Guelfa, lato nord · Via Faenza, lato nord-est');
  });
  it('names the sides as Florence does: "lato nord", "lato dispari"', () => {
    expect(t('North side')).toBe('Lato nord');
    expect(t('Odd side')).toBe('Lato dispari');
    expect(t('Southeast side · every week')).toBe('Lato sud-est · ogni settimana');
    expect(t('Switch to the West side')).toBe('Passa al lato ovest');
    expect(t('North side · sweeps FRI 12AM to 6AM')).toBe('Lato nord · pulizia ven 0–6');
    expect(t('North side · sweeps TUE 9AM to 11AM')).toBe('Lato nord · pulizia mar 9–11');   // a Tuesday, never March 9 ("9 MAR–11")
    expect(t('South side · no parking TUE 8AM to 8PM')).toBe('Lato sud · divieto di sosta mar 8–20');
  });
  it('reads the toasts the page builds', () => {
    expect(t('Sweep alert set for Via Guelfa, next sweep Wed night 12/16. We\'ll ping you ~9 PM that night to move it.'))
      .toBe('Avvisi attivi per Via Guelfa, prossima pulizia notte tra mer e gio 17/12. Ti avvisiamo verso le 21 di quella sera di spostare l\'auto.');
    expect(t('Sweep alert set for Via Guelfa. We\'ll ping you ~9 PM tonight to move it.')).toBe('Avvisi attivi per Via Guelfa. Ti avvisiamo verso le 21 di stasera di spostare l\'auto.');
    expect(t('~1,150 Florence blocks are swept on Fridays. The colored ones are the blocks to move off.'))
      .toBe('~1.150 tratti a Florence si puliscono il venerdì. Quelli colorati sono i tratti da lasciare liberi.');
    expect(t('No street-sweeping schedule here. This preview covers Florence.')).toBe('Qui non ci sono orari di pulizia. Questa anteprima copre Florence.');
    expect(t('Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Timer impostato: scade ore 15.40. Ti avvisiamo circa 10 minuti prima.');
    expect(t('No Wed sweeping on these blocks. Tap "All" to reset.')).toBe('Niente pulizia di mer in questi tratti. Tocca «Tutti» per azzerare.');
  });
  it('words the texts that leave the page: the share sheet and a calendar event', () => {
    expect(t('🧹 Move car: street sweeping (Via Guelfa)')).toBe('🧹 Sposta l\'auto: pulizia strada (Via Guelfa)');
    expect(t('Via Guelfa (Via Nazionale to Via Faenza): sweeps Thu 12AM to 6AM')).toBe('Via Guelfa (Via Nazionale – Via Faenza): pulizia gio 0–6');
    expect(t('I parked on Via Guelfa (Via Nazionale to Via Faenza), North side side. Next sweep Wed night 12/23 → Thu 12 to 6 AM.'))
      .toBe('Ho parcheggiato in Via Guelfa (Via Nazionale – Via Faenza), lato nord. Prossima pulizia notte tra mer e gio 24/12, ore 0–6.');
    expect(globalThis.CURB_IT.text('Block:')).toBe('Block:');   // English while the page is English
  });
  it('names the holidays in Italian', () => {
    expect(t('Christmas Day')).toBe('Natale');
    expect(t('St Stephen\'s Day')).toBe('Santo Stefano');
    expect(t('San Giovanni, Florence\'s patron day')).toBe('San Giovanni, patrono di Firenze');
  });
  it('reads the readable pages: the answer for today, the street list, the dates', () => {
    expect(t('Today, Tuesday, December 15, is not a holiday: street cleaning runs on the posted schedule. Tap your curb on the map for your side.'))
      .toBe('Oggi, martedì 15 dicembre, non è un giorno festivo: la pulizia strade segue i cartelli. Tocca il tuo lato sulla mappa.');
    expect(t('Thursday, January 1, 2026')).toBe('giovedì 1 gennaio 2026');
    expect(t('Via Guelfa to Via Chiara')).toBe('Via Guelfa – Via Chiara');
    expect(t('Both sides:')).toBe('Entrambi i lati:');
    expect(t('5,574')).toBe('5.574');
    // a side's rules on the street pages, as the signs say them
    expect(t('2nd Tue 1:30 to 6:30 PM')).toBe('2° martedì del mese 13.30–18.30');
    expect(t('1st & 3rd Thu 6 to 9:30 AM')).toBe('1° e 3° giovedì del mese 6–9.30');
    expect(t('Fri on odd dates 12 to 6 AM, also on holidays')).toBe('venerdì dispari 0–6, anche nei festivi');
    expect(t('Tue and Sat on even dates 12 to 6 AM')).toBe('martedì e sabato pari 0–6');
    expect(t('4th Fri 12 to 6 AM, also on holidays; 2nd Tue 7:30 to 10 AM')).toBe('4° venerdì del mese 0–6, anche nei festivi; 2° martedì del mese 7.30–10');
  });
});

// The about page and the street pages of Florence, as scripts/cities/city-pages.mjs and city-hoods.mjs write them at launch, read in
// Italian text by text as the page's layer reads them: nothing English left that a person reads
describe('Florence\'s readable pages in Italian', () => {
  const ENGLISH = /\b(the|and|you|your|to|of|for|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|until|next|night|every|weeks?|days?|AM|PM|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|here|when|where|what|how|is|are|it|from|by|license|fetched|on|odd|even|dates?)\b/i;
  const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|GitHub|In English|MIT|San Francisco)$/;
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((x) => x.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  // a title is read without its " | CURB", as the layer reads document.title; CURB, the licences' names and Italian's own "open
  // source" and "open data" are no English words
  const read = (x) => (/ \| CURB$/.test(x) ? t(x.replace(/ \| CURB$/, '')) + ' | CURB' : t(x));
  const leftovers = (html) => texts(html).map(read).filter((x) => ENGLISH.test(x.replace(/\bCURB\b|\bCC BY(-NC-SA)?\b|\bopen (source|data)\b/g, '')) && !ALLOWED.test(x));
  it('about and every street page: every text reads Italian', async () => {
    if (!fs.existsSync(new URL('../data/florence/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, italianOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    globalThis.CURB_IT.addPhrases(italianOf('florence'));
    const about = aboutPage(cityFacts('florence'));
    expect(about).toContain('/lib/i18n-it.js?v=');   // the page loads the layer
    expect(leftovers(about)).toEqual([]);
    const pages = buildCity('florence').files;
    for (const [name, html] of pages) expect(leftovers(html), name).toEqual([]);
    // a weekday on odd dates reads as the sign: "venerdì dispari 0–6"
    expect(texts(pages.get('santissima-annunziata.html')).map(read).join(' ')).toMatch(/venerdì dispari 0–6/);
  });
});
