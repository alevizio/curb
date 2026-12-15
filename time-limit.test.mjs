// A free, time limited side (rule flag 512 on every rule: scripts/cities/city-page.mjs's kind, lib/city.js 'disc'), free up to a
// longest stay in its hours and without a limit outside them. A city whose city.json has `limit` (Copenhagen's 3 hour zones,
// Brussels's blue zones) says the stay while the limit holds, "Free for 3 hours" over "Until 2PM" (now plus the limit), or the
// hours' next start when the stay outlasts them, "Until Thu 8AM"; its card says the disc and the limit; the parking timer offers
// the limit as its first chip. Geneva, which has no `limit`, keeps its Blue Zone's words ("Parking disc / Until 7PM"). Each page is
// its generated <id>.html in a VM (lib/fixtures/city-page-vm.mjs), at a wall time of its city.
import { describe, it, expect } from 'vitest';
import { cityPage, El, parse, words } from './lib/fixtures/city-page-vm.mjs';

// The sheet of the first side `pick` takes (its rules, and the file's `paid` entry of its first rule), opened at `at` (an ISO time
// with the city's offset), in the page's language, with the parking timer's first chip
async function limitSheet(id, lang, pick, at) {
  const P = cityPage(id, lang);
  P.g.__all = await P.run('PLACE.load()');
  P.g.__pick = pick;
  const found = P.run(`(() => { for (const b of __all) for (const [, k, rules] of b.d) if (__pick(rules, b)) return { c: String(b.c), k }; return null; })()`);
  if (!found) throw new Error(`${id}: no side to pick`);
  P.clock.now = Date.parse(at);
  Object.assign(P.g, { __c: found.c, __k: found.k });
  P.run('drawSegments(PLACE.rowsOf(__all.find((b) => String(b.c) === __c))); const o = segCache.find((x) => String(x.group.cnn) === __c && x.side.key === __k); openSheet(o.group, o.side.key);');
  const body = new El('body', {}, null), sheet = parse(P.els.sheetBody.innerHTML, new El('div', {}, body));
  const timer = parse(P.run('timerHtml(TMR.sheet, null, Date.now())'), new El('div', {}, body));
  body.childNodes.push(sheet, timer);
  if (lang !== 'en') P.translate(body);
  const text = (root, sel) => words(root.querySelector(sel));
  const chip = timer.querySelector('.tsug');
  return { verdict: text(sheet, '.verdict'), price: text(sheet, '.pprice'), hours: text(sheet, '.phours'), zone: text(sheet, '.pzone'),
    chip: chip ? { text: words(chip), min: chip.getAttribute('data-min') } : null, side: found };
}

// Copenhagen: a 3 hour zone side, Monday to Friday 8 to 22, three hours (Sundbyvester's, as on Tingvej); one whose sign has a
// shorter limit in the day ("1 time 9-18, 3 timer 8-22"); Brussels: a blue zone side, Monday to Saturday 9 to 18, two hours
const weekday8to22 = (rules) => rules.length === 5 && rules.every((r, i) => r[0] === i + 1 && r[1] === 8 && r[2] === 22 && r[5] === 512);
const chained = (rules) => rules.some((r) => r[1] === 9 && r[2] === 18) && rules.some((r) => r[1] === 8 && r[2] === 9) && rules.every((r) => r[5] === 512);
const blue9to18 = (rules) => rules.length === 6 && rules.every((r, i) => r[0] === i + 1 && r[1] === 9 && r[2] === 18 && r[5] === 512);
const blueZone = 'Blue zone (no limit with a residents\' card)';

describe('a time limited side in its hours says the stay: "Free for 3 hours" until now plus the limit', () => {
  it('Copenhagen, in English: the stay, the disc and the limit, the hours, the zone, and the timer\'s chip at the limit', async () => {
    const s = await limitSheet('copenhagen', 'en', weekday8to22, '2026-12-16T11:00:00+01:00');
    expect(s.verdict).toBe('Free for 3 hours Until 2PM');
    expect(s.price).toBe('Parking disc · 3 hours max');
    expect(s.hours).toBe('Mon to Fri, 8AM to 10PM');
    expect(s.zone).toMatch(/^Zone .+ \([A-ZÆØÅ]{2}\): no time limit with the zone's residents' licence$/);
    expect(s.chip).toEqual({ text: 'Until 2 PM 3 hr limit', min: '180' });
  });
  it('Copenhagen, in Danish', async () => {
    const s = await limitSheet('copenhagen', 'da', weekday8to22, '2026-12-16T11:00:00+01:00');
    expect(s.verdict).toBe('Gratis i 3 timer Til kl. 14');
    expect(s.price.replace(/[\u00a0\u2060]/g, ' ')).toBe('P-skive · maks. 3 timer');
    expect(s.hours.replace(/\u2060/g, '')).toBe('man.–fre., 8–22');
    expect(s.zone).toMatch(/^Zone .+ \([A-ZÆØÅ]{2}\): ingen tidsbegrænsning med zonens beboerlicens$/);
    expect(s.chip.text.replace(/\u00a0/g, ' ')).toBe('Til kl. 14 tidsgrænse 3 t.');
  });
  it('Brussels, in French, Dutch and English: two hours with the disc', async () => {
    const at = '2026-12-16T11:10:00+01:00';
    const fr = await limitSheet('brussels', 'fr', blue9to18, at), nl = await limitSheet('brussels', 'nl', blue9to18, at), en = await limitSheet('brussels', 'en', blue9to18, at);
    const plain = (x) => x.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2060/g, '');
    expect(plain(fr.verdict)).toBe('Gratuit pendant 2 heures Jusqu’à 13 h 10');
    expect(plain(fr.price)).toBe('Disque de stationnement · 2 h maximum');
    expect(plain(fr.hours)).toBe('Du lun. au sam., 9 h–18 h');
    expect(fr.zone).toBe('Zone bleue (sans limite avec une carte de riverain)');
    expect(plain(nl.verdict)).toBe('2 uur gratis Tot 13:10');
    expect(plain(nl.price)).toBe('Parkeerschijf · max. 2 uur');
    expect(nl.zone).toBe('Blauwe zone (zonder limiet met een bewonerskaart)');
    expect(en).toMatchObject({ verdict: 'Free for 2 hours Until 1:10PM', price: 'Parking disc · 2 hours max', hours: 'Mon to Sat, 9AM to 6PM', zone: blueZone });
    expect(en.chip).toEqual({ text: 'Until 1:10 PM 2 hr limit', min: '120' });
  });
});

describe('a stay that outlasts the hours lasts until they start again, and outside them parking is free without a limit', () => {
  it('in the hours\' last 3 hours: until the next weekday\'s start, and no timer chip (the limit doesn\'t run out today)', async () => {
    const s = await limitSheet('copenhagen', 'en', weekday8to22, '2026-12-16T20:30:00+01:00');
    expect(s.verdict).toBe('Free for 3 hours Until Thu 8AM');
    expect(s.chip).toBeNull();
    expect((await limitSheet('copenhagen', 'da', weekday8to22, '2026-12-16T20:30:00+01:00')).verdict).toBe('Gratis i 3 timer Til tors. kl. 8');
    // a Friday evening's stay runs to Monday; Christmas Eve's past Christmas and Boxing Day, Denmark's holidays (no limit on them)
    expect((await limitSheet('copenhagen', 'en', weekday8to22, '2026-12-18T20:30:00+01:00')).verdict).toBe('Free for 3 hours Until Mon 8AM');
    expect((await limitSheet('copenhagen', 'en', weekday8to22, '2026-12-24T20:30:00+01:00')).verdict).toBe('Free for 3 hours Until Mon 8AM');
    const fr = await limitSheet('brussels', 'fr', blue9to18, '2026-12-16T17:00:00+01:00');
    expect(fr.verdict.replace(/[\u00a0\u202f\u2060]/g, ' ')).toBe('Gratuit pendant 2 heures Jusqu’à jeu. 9 h');
    expect((await limitSheet('brussels', 'nl', blue9to18, '2026-12-16T17:00:00+01:00')).verdict.replace(/\u00a0/g, ' ')).toBe('2 uur gratis Tot do 9:00');
  });
  it('outside the hours: free until they start, the Blue Zone\'s words, in each language', async () => {
    expect((await limitSheet('copenhagen', 'en', weekday8to22, '2026-12-19T12:00:00+01:00')).verdict).toBe('Free until Mon 8AM');
    expect((await limitSheet('copenhagen', 'da', weekday8to22, '2026-12-19T12:00:00+01:00')).verdict).toBe('Gratis til man. kl. 8');
    expect((await limitSheet('brussels', 'en', blue9to18, '2026-12-20T12:00:00+01:00')).verdict).toBe('Free until Mon 9AM');
  });
  it('where the sign\'s limit is shorter in the day, the stay is the shorter one\'s, one window after another', async () => {
    expect((await limitSheet('copenhagen', 'en', chained, '2026-12-16T08:30:00+01:00')).verdict).toBe('Free for 3 hours Until 9:30AM');
    expect((await limitSheet('copenhagen', 'en', chained, '2026-12-16T12:00:00+01:00')).verdict).toBe('Free for 1 hour Until 1PM');
  });
});

describe('Geneva keeps its Blue Zone\'s words', () => {
  it('"Parking disc / Until 7PM" in the hours, and no stay counted on its page', async () => {
    const disc = (rules) => rules.length === 6 && rules.every((r) => r[5] === 512 && r[1] === 8 && r[2] === 19);
    const s = await limitSheet('geneva', 'en', disc, '2026-12-16T11:00:00+01:00');
    expect(s.verdict).toBe('Parking disc Until 7PM');
    expect(s.price).toBe('1 hour max');
    expect(s.chip).toBeNull();
  });
});
