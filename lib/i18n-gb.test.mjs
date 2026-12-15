// lib/i18n-gb.js: the British English a British city's page shows (Camden), from the American English the page builds.
import { describe, it, expect, beforeAll } from 'vitest';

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
