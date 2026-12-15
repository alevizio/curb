// lib/i18n-da.js: the Danish a city page shows (Copenhagen), from the English the page builds, and its readable pages.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';

let t, raw;
// the words with plain spaces and no word joiners; `raw` keeps the no-break spaces and joiners that hold "510 kr." and "7–9" on a line
beforeAll(async () => {
  await import('./i18n-da.js');
  globalThis.CURB_DA.now = () => new Date('2026-12-15T12:00:00Z');
  raw = globalThis.CURB_DA.da;
  t = (...a) => raw(...a).replace(/ /g, ' ').replace(/⁠/g, '');
});

describe('Danish', () => {
  it('translates the fixed strings, keeping the spaces around them', () => {
    expect(t('Park until')).toBe('Parkér til');
    expect(t('  Show me the map ')).toBe('  Vis mig kortet ');
    expect(t('Other side')).toBe('Anden side');
    expect(t('Sweep alerts')).toBe('Påmindelser');
    expect(t('Neighborhoods')).toBe('Bydele');
    expect(t('I moved my car')).toBe('Jeg har flyttet bilen');
  });
  it('words a city of paid zones as the Kommune does: betalingsparkering, parkering forbudt, standsning forbudt', () => {
    expect(t('Paid parking')).toBe('Betalingsparkering');
    expect(t('Any time')).toBe('Hele døgnet');
    expect(t('Free all day')).toBe('Gratis hele døgnet');
    expect(t('No parking, any time')).toBe('Parkering altid forbudt');
    expect(t('No parking or stopping')).toBe('Standsning og parkering forbudt');
    expect(t('NO PARKING')).toBe('PARKERING FORBUDT');
    expect(t('No parking', '', true)).toBe('Forbud');   // a fact's label, a narrow column
  });
  it('words a time limited side (the 3 hour zones): its kind, the stay while the limit holds, the card\'s disc, the timer\'s chip', () => {
    expect([t('Time limit'), t('TIME LIMIT'), t('Time limit, with a parking disc')]).toEqual(['Tidsbegrænset', 'TIDSBEGRÆNSET', 'Tidsbegrænset, med P-skive']);
    expect([t('Free for 3 hours'), t('Free for 1 hour'), t('Free for 15 min')]).toEqual(['Gratis i 3 timer', 'Gratis i 1 time', 'Gratis i 15 min.']);
    expect([t('Until 2:40PM'), t('Until Thu 8AM'), t('Until Mon 9:30AM')]).toEqual(['Til kl. 14.40', 'Til tors. kl. 8', 'Til man. kl. 9.30']);
    expect(t('Parking disc · 3 hours max')).toBe('P-skive · maks. 3 timer');
    expect([t('3 hr limit'), t('Until 2:40 PM')]).toEqual(['tidsgrænse 3 t.', 'Til kl. 14.40']);
    expect(t('Time limit Mon to Fri 8 AM to 10 PM')).toBe('Tidsbegrænset man.–fre. 8–22');   // a street page's side
  });
  it('reads the paid card: the price an hour after the amount, its hours, its longest stay', () => {
    expect(t('DKK 6 to DKK 45 an hour')).toBe('6–45 kr. i timen');
    expect(t('DKK 17 an hour · 2 hours max')).toBe('17 kr. i timen · maks. 2 timer');
    expect(t('DKK 26 an hour · 30 min max')).toBe('26 kr. i timen · maks. 30 min.');
    expect(t('Daily, all day')).toBe('Alle dage, hele døgnet');
    expect(t('Mon to Fri, 8AM to 6PM · Saturday, 8AM to 5PM')).toBe('man.–fre., 8–18 · lørdag, 8–17');
    expect(raw('DKK 1,020')).toBe('1.020 kr.');
    expect(t('Not paying: a DKK 510 parking fine.')).toBe('Not paying: a 510 kr. parking fine.');   // a city's own sentence is its phrase
  });
  it('writes the 24 hour clock as the signs do: "7–9", "7.30–8.30", "kl. 7"', () => {
    expect(t('7AM to 9AM · no parking · in 3 days')).toBe('7–9 · parkering forbudt · om 3 dage');
    expect(t('7:30AM to 8:30AM · no parking · now')).toBe('7.30–8.30 · parkering forbudt · nu');
    expect(t('Wed 7AM')).toBe('ons. kl. 7');
    expect(t('Until 9AM')).toBe('Til kl. 9');
    expect(t('No parking now · until 6PM')).toBe('Parkering forbudt nu · til kl. 18');
    expect(t('7 TO 9AM')).toBe('7–9');
    expect(t('0 TO 24')).toBe('0–24');
    expect(t('MON')).toBe('MAN');
  });
  it('names a window from midnight by its night: "natten til ons."', () => {
    expect(t('Tue night')).toBe('natten til ons.');
    expect(t('Tue night 12/15 → Wed 12 to 6 AM · tonight')).toBe('natten til ons. 16/12, kl. 0–6 · i nat');
    expect(t('Thu night 12/31 → Fri 12 to 6 AM')).toBe('natten til fre. 1/1, kl. 0–6');
  });
  it('writes dates day first, and the days and months in Danish', () => {
    expect(t('Tue Dec 15')).toBe('tirs. 15. dec.');
    expect(t('Tue 12/15')).toBe('tirs. 15/12');
    expect(t('Wed Nov 11 · 7° · Tap a curb for its rules')).toBe('ons. 11. nov. · 7° · Tryk på en side af gaden for at se reglerne');
    expect(t('Dec 15, 2026')).toBe('15. dec. 2026');
    expect(t('Thursday, January 1, 2026')).toBe('torsdag d. 1. januar 2026');
  });
  it('reads the card\'s facts, countdowns and the car pill', () => {
    expect(t('6 days')).toBe('6 dage');
    expect(t('21 hr')).toBe('21 t.');
    expect(t('2 hr 5 min')).toBe('2 t. 5 min.');
    expect(t('Move by Wed 7AM')).toBe('Flyt før ons. kl. 7');
    expect(t('Your car: move by Wed 7AM, in 3 days. Open its side')).toBe('Din bil: flyt før ons. kl. 7, om 3 dage. Åbn den side');
  });
  it('names the sides as the Kommune\'s data does: "Ulige side", "Lige side", and by the compass', () => {
    expect(t('Odd side')).toBe('Ulige side');
    expect(t('Even side')).toBe('Lige side');
    expect(t('North side')).toBe('Nordsiden');
    expect(t('Switch to the Odd side side')).toBe('Skift til den ulige side');
    expect(t('Switch to the Northwest side side')).toBe('Skift til nordvestsiden');
  });
  it('reads the toasts and alert lines the page builds', () => {
    expect(t('Sweep alert set for Islevhusvej, next sweep Wed 12/16. We\'ll ping you ~30 min before.'))
      .toBe('Påmindelser er slået til for Islevhusvej, næste forbud ons. 16/12. Vi giver dig besked ca. 30 min. før.');
    expect(t('Got it. No more alerts for Islevhusvej (Odd side) this sweep. Next sweep: Thu 12/17, 7 AM.'))
      .toBe('Modtaget. Ikke flere påmindelser for Islevhusvej (ulige side) denne gang. Næste forbud: tors. 17/12, kl. 7.');
    expect(t('5 of 5 alerts in use')).toBe('5 af 5 påmindelser i brug');
    expect(t('Timer set: ends 3:40 PM. We\'ll ping you about 10 minutes before.')).toBe('Uret er sat: udløber kl. 15.40. Vi giver dig besked ca. 10 minutter før.');
  });
  it('words the texts that leave the page: the share sheet and a calendar event', () => {
    expect(t('🧹 Move car: street sweeping (Islevhusvej)')).toBe('🚗 Flyt bilen: parkeringsforbud (Islevhusvej)');
    expect(t('Street sweeping starts now. Move your car.')).toBe('Forbuddet begynder nu. Flyt bilen.');
    expect(t('I parked on Gothersgade (Adelgade to Borgergade), Odd side. Next sweep Mon 12/21, 7 AM.'))
      .toBe('Jeg parkerede på Gothersgade (Adelgade – Borgergade), den ulige side. Næste forbud man. 21/12, kl. 7.');
  });
  it('names the holidays as Denmark does', () => {
    expect(t('Maundy Thursday')).toBe('Skærtorsdag');
    expect(t('Whit Monday')).toBe('2. pinsedag');
    expect(t('Boxing Day')).toBe('2. juledag');
  });
});

// The about page and the street pages of Copenhagen, as scripts/cities/city-pages.mjs and city-hoods.mjs write them at launch, read
// in Danish text by text as the page's layer reads them: nothing English left that a person reads
describe('Copenhagen\'s readable pages in Danish', () => {
  const ENGLISH = /\b(the|and|you|your|to|of|with|street|streets|sweeps?|sweeping|curbs?|blocks?|alerts?|map|tap|park|parking|until|next|night|every|weeks?|days?|AM|PM|open|free|not|holidays?|ticket|move|car|rules?|neighborhoods?|cities|built|other|this|that|is|are|paid|pay|hours?|Odd|Even|Denmark)\b/i;
  const ALLOWED = /^(CURB|OpenStreetMap|Protomaps|GitHub|In English|MIT|San Francisco|Instagram)$/;
  const texts = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').split(/<[^>]+>/)
    .map((x) => x.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t\r\n]+/g, ' ').trim()).filter(Boolean);
  // a title is read without its " | CURB", as the layer reads document.title; CURB, the licences' names and the data's own names
  // ("Parkeringspladser", "Ulige side" is Danish) are no English words
  const read = (x) => (/ \| CURB$/.test(x) ? t(x.replace(/ \| CURB$/, '')) + ' | CURB' : t(x));
  const leftovers = (html) => texts(html).map(read).filter((x) => ENGLISH.test(x.replace(/\bCURBs?\b|\bCC BY 4\.0\b|data\.kk\.dk|borger\.dk|kk\.dk/g, '')) && !ALLOWED.test(x));
  it('about and every street page: every text reads Danish', async () => {
    if (!fs.existsSync(new URL('../data/copenhagen/city.json', import.meta.url))) return;   // the data isn't built here
    const { cityFacts, aboutPage, danishOf } = await import('../scripts/cities/city-pages.mjs');
    const { buildCity } = await import('../scripts/cities/city-hoods.mjs');
    globalThis.CURB_DA.addPhrases(danishOf('copenhagen'));
    const about = aboutPage(cityFacts('copenhagen'));
    expect(about).toContain('/lib/i18n-da.js?v=');   // the page loads the layer
    expect(leftovers(about)).toEqual([]);
    const pages = buildCity('copenhagen').files;
    for (const [name, html] of pages) expect(leftovers(html), name).toEqual([]);
    // a paid side reads as the zones work, every hour of every day; a timed side as its sign
    const all = [...pages.values()].map((h) => texts(h).map(read).join(' ')).join(' ');
    expect(all).toMatch(/Betaling hele døgnet, alle dage, også på helligdage/);
    expect(all).toMatch(/Parkering forbudt man\.–fre\. 7–9/);
  }, 60000);
});
