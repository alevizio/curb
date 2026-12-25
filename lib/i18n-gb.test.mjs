// lib/i18n-gb.js: the British English a British city's page shows (Camden), from the American English the page builds.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';

let gb;
beforeAll(async () => { await import('./i18n-gb.js'); gb = globalThis.CURB_GB.gb; });

describe('British English', () => {
  it('writes dates day first, the month in words: a British reader takes "12/15" for the 12th of a 15th month', () => {
    expect(gb('Tue 12/15, 8:30AM to 6PM · in 3 hr')).toBe('Tue 15 Dec, 8.30am to 6pm · in 3 hr');
    expect(gb('Mon night 12/14 → Tue 12 to 2 AM · tonight')).toBe('Mon night 14 Dec → Tue midnight to 2am · tonight');
    expect(gb('Tue Dec 15 · 8° · Tap a curb for its rules')).toBe('Tue 15 Dec · 8° · Tap a kerb for its rules');
    expect(gb('Dec 17, 2026')).toBe('17 Dec 2026');
    expect(gb('then Nov 2 and Nov 16')).toBe('then 2 Nov and 16 Nov');
    expect(gb('TUE DEC 15')).toBe('TUE 15 DEC');
  });
  it('writes the clock as UK signs do: "8.30am", "6pm", "noon", "midnight", each hour with its own am or pm', () => {
    expect(gb('Tue 8:30AM')).toBe('Tue 8.30am');
    expect(gb('Until 12AM')).toBe('Until midnight');
    // a named day's 12AM is that day's start: the night before's midnight ("Thu midnight" would read a day late)
    expect(gb('Until Thu 12AM')).toBe('Until Wed midnight');
    expect(gb('Until Sun 12AM')).toBe('Until Sat midnight');
    expect(gb('Until Mon 12AM')).toBe('Until Sun midnight');
    expect(gb('10AM to 12PM')).toBe('10am to noon');
    expect(gb('12:30PM')).toBe('12.30pm');
    expect(gb('8:30AM TO 6:30PM')).toBe('8.30am to 6.30pm');   // a sign badge
    expect(gb('8 TO 9AM')).toBe('8am to 9am');
    expect(gb('Pings you tomorrow 8 PM and Tue 12/15 8:30 AM')).toBe('Pings you tomorrow 8pm and Tue 15 Dec 8.30am');
  });
  it('uses British words and spelling, never touching the name CURB', () => {
    expect(gb('Curb colors, sweeping & alerts')).toBe('Kerb colours, rules & alerts');
    expect(gb('Camden neighborhoods')).toBe('Camden neighbourhoods');
    expect(gb('Share this block')).toBe('Share this street');
    expect(gb('Paid parking')).toBe('Pay by phone');   // what Camden's pay signs say (owner, 2026-12-15)
    expect(gb('No parking, any time')).toBe('No parking at any time');
    expect(gb('Fine')).toBe('PCN');
    expect(gb('City holiday')).toBe('Bank holiday');
    expect(gb('Customize ▸')).toBe('Customise ▸');
    expect(gb('Free & open source. CURB')).toBe('Free & open source. CURB');
    expect(gb('  Sweep alerts ')).toBe('  Parking alerts ');
  });
  it('the readable pages: full dates, a block as a "section" (the pages count streets too), tickets as PCNs, attributes too', async () => {
    const { gbHtml } = globalThis.CURB_GB;
    expect(gb('Thursday, January&nbsp;1,&nbsp;2026')).toBe('Thursday 1&nbsp;January&nbsp;2026');
    expect(gb('A ticket is £160, and on some streets the car can be towed.')).toBe('A penalty charge notice is £160, and on some streets the car can be removed.');
    // CURB's own address is never British: "curb.guide" stays, in text and in a page's links and share tags
    expect(gb('Share curb.guide/camden with a curb')).toBe('Share curb.guide/camden with a kerb');
    expect(gbHtml('<meta property="og:url" content="https://curb.guide/camden">')).toBe('<meta property="og:url" content="https://curb.guide/camden">');
    const html = gbHtml('<html lang="en"><head><title>Camden Parking Rules by Neighborhood | CURB</title><meta name="description" content="Camden parking rules, block by block"><script>var block="12/15 8AM"</script></head>'
      + '<body><p>189 blocks · 72 streets</p><span>a ticket, sometimes a tow</span><td>Friday, December&nbsp;25,&nbsp;2026</td></body></html>');
    expect(html).toBe('<html lang="en-GB"><head><title>Camden Parking Rules by Neighbourhood | CURB</title><meta name="description" content="Camden parking rules, section by section"><script>var block="12/15 8AM"</script></head>'
      + '<body><p>189 sections · 72 streets</p><span>a PCN, sometimes removal</span><td>Friday 25&nbsp;December&nbsp;2026</td></body></html>');
    expect(gbHtml('<meta content="Camden parking rules, block by block">', { sections: false })).toBe('<meta content="Camden parking rules, street by street">');
  });
  it('leaves British text as it is, so a re-render is never rewritten twice', () => {
    for (const s of ['Tue 15 Dec, 8.30am to 6.30pm', 'Bay suspended · now until 6.30pm · north side', 'midnight to 2am', '15 Dec']) expect(gb(s)).toBe(s);
  });
});

describe('Australian English (en-AU: Brisbane), a dialect of it', () => {
  it('writes the clock with a colon, "8:30am" (owner pick 2026-12-15; CLOCK_SEP), dates day first, as Britain does', () => {
    const { au, CLOCK_SEP } = globalThis.CURB_GB;
    expect(CLOCK_SEP).toEqual({ 'en-GB': '.', 'en-AU': ':' });
    expect(au('Tue 12/15, 8:30AM to 6PM · in 3 hr')).toBe('Tue 15 Dec, 8:30am to 6pm · in 3 hr');
    expect(au('7AM TO 9AM')).toBe('7am to 9am');
    expect(au('Until Thu 12AM')).toBe('Until Wed midnight');
    expect(au('Until 12AM')).toBe('Until midnight');
    expect(gb('Tue 12/15, 8:30AM to 6PM')).toBe('Tue 15 Dec, 8.30am to 6pm');   // Britain's unchanged
  });
  it('uses the words of Australian signs and councils where Britain\'s differ: meters, fines, public holidays, towing, suburbs', () => {
    const { au } = globalThis.CURB_GB;
    expect(au('Paid parking')).toBe('Metered parking');
    expect(au('PAID')).toBe('METER');
    expect(au('Paid')).toBe('Meter');
    expect(au('Fine')).toBe('Fine');
    expect(au('City holiday')).toBe('Public holiday');
    expect(au('No parking or stopping')).toBe('No stopping');
    expect(au('No parking or stopping, any time')).toBe('No stopping at any time');
    expect(au('A ticket is $518, and on some streets the car can be towed.')).toBe('A fine is $518, and on some streets the car can be towed.');
    expect(au('a ticket, sometimes a tow')).toBe('a fine, sometimes a tow');
    expect(au('the Council\'s holidays')).toBe('public holidays');
    expect(au('Brisbane neighborhoods')).toBe('Brisbane suburbs');
    expect(au('Street cleaning by neighborhood')).toBe('Parking rules by suburb');
    expect(au('Pickup')).toBe('Ute');
    expect(au('Surf wagon')).toBe('Surf wagon');
    expect(au('Share curb.guide/brisbane with a curb')).toBe('Share curb.guide/brisbane with a kerb');   // "kerb", never CURB's address
    expect(au('wins. Temporary signs & holidays override.')).toBe('wins. Temporary signs & public holidays override.');
  });
  it('the readable pages: in Australian English with the city\'s own words, and the page says en-AU', () => {
    const { gbHtml } = globalThis.CURB_GB;
    expect(gbHtml('<html lang="en"><title>Brisbane Parking Rules by Neighborhood</title><p>No parking Mon to Fri 7 AM to 9 AM</p></html>',
      { dialect: 'en-AU', phrases: [['No parking', 'Clearway']] }))
      .toBe('<html lang="en-AU"><title>Brisbane Parking Rules by Suburb</title><p>Clearway Mon to Fri 7am to 9am</p></html>');
    // and a British page after it is British again
    expect(gbHtml('<html lang="en"><p>No parking at 8:30AM</p></html>')).toBe('<html lang="en-GB"><p>No parking at 8.30am</p></html>');
  });
});

describe('older iPhones', () => {
  it('has no lookbehind: Safari before 16.4 refuses the whole file over one, and the page stays in American English', () => {
    expect(readFileSync(new URL('./i18n-gb.js', import.meta.url), 'utf8')).not.toMatch(/\(\?<[!=]/);
  });
  it('still leaves a time that follows a digit, a dot or a colon alone, and keeps the character before', () => {
    expect(gb('(8:30AM to 6PM)')).toBe('(8.30am to 6pm)');
    expect(gb('1.5PM')).toBe('1.5PM');
    expect(gb('9AM')).toBe('9am');
  });
});
